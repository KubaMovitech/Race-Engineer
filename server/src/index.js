// Data Engineer relay: one room per team, WebSocket, end-to-end encrypted payloads.
// The relay never sees the data (AES-256-GCM with the key inside the team code):
// it only forwards bytes between the team's bridges and viewers and keeps the last
// copy of each "retained" topic for whoever connects later.
//
// Frame (binary) = one or more records:
//   u8 type · u8 flags · u16 topic length · u32 payload length · topic · payload
//   type 1 PUB  client→relay (flags bit0 = retain)
//   type 2 MSG  relay→client (flags bit0 = replayed retained copy)
//   type 3 WILL client→relay: published (retained) if the connection drops
// Text frame "ping" is answered "pong" by the platform without waking the room.
import { DurableObject } from "cloudflare:workers";

const MAX_FRAME = 1 << 20;
// Expiry: a copy nobody refreshes for 48 hours is neither handed out nor kept on disk (a 24-hour race fits twice).
const KEEP = 48 * 3600e3;
// Ceilings of a team room, and pace of one connection (a bridge with 12 cars on track sends 5 frames and 3.5 kB a second).
const MAX_CLIENTS = 60, MAX_TOPICS = 300, MAX_KEPT = 16 << 20, MAX_WILL = 4096;
const RATE = { frames: 40, bytes: 256e3, burst: 10, strikes: 300 };
const ROOM_RE = /^[A-Za-z0-9_-]{6,40}$/;

export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    if (u.pathname === "/" || u.pathname === "/health") return new Response("Data Engineer relay: ok\n", { headers: { "content-type": "text/plain", "access-control-allow-origin": "*" } });
    if (u.pathname !== "/ws") return new Response("not found", { status: 404 });
    if ((req.headers.get("Upgrade") || "").toLowerCase() !== "websocket") return new Response("websocket only", { status: 426 });
    const room = u.searchParams.get("room") || "";
    if (!ROOM_RE.test(room)) return new Response("bad room", { status: 400 });
    // connections per minute from one address (binding JOIN in wrangler.toml)
    if (env.JOIN) {
      const { success } = await env.JOIN.limit({ key: req.headers.get("cf-connecting-ip") || "?" });
      if (!success) return new Response("too many connections, retry in a minute", { status: 429 });
    }
    return env.ROOMS.get(env.ROOMS.idFromName(room)).fetch(req);
  },
};

function parse(buf) {
  const b = new Uint8Array(buf), dv = new DataView(b.buffer, b.byteOffset, b.byteLength), out = [];
  let o = 0;
  while (o + 8 <= b.length) {
    const type = b[o], flags = b[o + 1], tl = dv.getUint16(o + 2), pl = dv.getUint32(o + 4);
    o += 8;
    if (o + tl + pl > b.length) break;
    const topic = new TextDecoder().decode(b.subarray(o, o + tl));
    const payload = b.slice(o + tl, o + tl + pl);
    o += tl + pl;
    out.push({ type, flags, topic, payload });
  }
  return out;
}
function build(recs) {
  const te = new TextEncoder();
  const parts = recs.map((r) => [r, te.encode(r.topic)]);
  const size = parts.reduce((a, [r, t]) => a + 8 + t.length + r.payload.length, 0);
  const b = new Uint8Array(size), dv = new DataView(b.buffer);
  let o = 0;
  for (const [r, t] of parts) {
    b[o] = r.type; b[o + 1] = r.flags; dv.setUint16(o + 2, t.length); dv.setUint32(o + 4, r.payload.length);
    b.set(t, o + 8); b.set(r.payload, o + 8 + t.length); o += 8 + t.length + r.payload.length;
  }
  return b;
}
// split into frames below the platform's message size limit
function frames(recs) {
  const out = []; let cur = [], size = 0;
  for (const r of recs) {
    const n = 8 + r.topic.length * 3 + r.payload.length;
    if (n > MAX_FRAME - 1024) continue;
    if (size + n > MAX_FRAME - 1024 && cur.length) { out.push(build(cur)); cur = []; size = 0; }
    cur.push(r); size += n;
  }
  if (cur.length) out.push(build(cur));
  return out;
}
const kindOf = (t) => t.slice(t.lastIndexOf("/") + 1);
const wants = (sub, topic) => sub === "all" || (sub === "regia" && topic.endsWith("/regia/ovc"));
// high-rate topics are kept in memory only; the others are also saved (throttled) so a
// viewer who connects after a quiet period still gets the last state
const HOT = new Set(["sc", "car", "rst"]);

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.ret = new Map();     // topic -> { at, p }, the oldest first
    this.saved = new Map();
    this.pace = new Map();
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
    this.ctx.blockConcurrencyWhile(async () => {
      const all = [...(await this.ctx.storage.list({ prefix: "r:" }))].sort((a, b) => a[1].at - b[1].at);
      for (const [k, v] of all) if (!this.old(v)) this.ret.set(k.slice(2), { at: v.at, p: new Uint8Array(v.p) });
      this.alarmed = (await this.ctx.storage.getAlarm()) !== null;
    });
  }
  old(v) { return !(v.at > Date.now() - KEEP); }
  // wakes when the oldest copy on disk expires; an empty room leaves nothing behind
  async alarm() {
    this.alarmed = false;
    for (const [t, v] of this.ret) if (this.old(v)) this.ret.delete(t);
    const gone = [];
    let first = Infinity;
    for (const [k, v] of await this.ctx.storage.list({ prefix: "r:" })) this.old(v) ? gone.push(k) : (first = Math.min(first, v.at));
    if (first === Infinity) return this.ctx.storage.deleteAll();
    for (let i = 0; i < gone.length; i += 128) await this.ctx.storage.delete(gone.slice(i, i + 128));
    this.alarmed = true;
    await this.ctx.storage.setAlarm(first + KEEP);
  }
  // false = this frame is over the pace of the connection and is dropped; one that keeps going is closed
  allowed(ws, size) {
    const now = Date.now();
    let b = this.pace.get(ws);
    if (!b) this.pace.set(ws, (b = { at: now, f: RATE.frames * RATE.burst, b: RATE.bytes * RATE.burst * 1.6, bad: 0 }));
    const s = (now - b.at) / 1000;
    b.at = now;
    b.f = Math.min(RATE.frames * RATE.burst, b.f + s * RATE.frames);
    b.b = Math.min(RATE.bytes * RATE.burst * 1.6, b.b + s * RATE.bytes);
    b.bad = Math.max(0, b.bad - s * 5);
    if (b.f >= 1 && b.b >= size) { b.f--; b.b -= size; return true; }
    if (++b.bad > RATE.strikes) { this.pace.delete(ws); this.gone(ws); try { ws.close(1008, "too many messages"); } catch (e) {} }
    return false;
  }
  async fetch(req) {
    const u = new URL(req.url);
    const room = u.searchParams.get("room");
    const sub = u.searchParams.get("sub") === "regia" ? "regia" : "all";
    if (this.ctx.getWebSockets().length >= MAX_CLIENTS) return new Response("room full", { status: 429 });
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ room, sub, will: null });
    const recs = [];
    for (const [topic, v] of this.ret) if (wants(sub, topic) && !this.old(v)) recs.push({ type: 2, flags: 1, topic, payload: v.p });
    for (const f of frames(recs)) server.send(f);
    return new Response(null, { status: 101, webSocket: client });
  }
  remember(topic, payload) {
    const now = Date.now();
    this.ret.delete(topic);
    this.ret.set(topic, { at: now, p: payload });
    let kept = 0;
    for (const v of this.ret.values()) kept += v.p.length;
    for (const [t, v] of this.ret) {
      if (this.ret.size <= MAX_TOPICS && kept <= MAX_KEPT) break;
      this.ret.delete(t); kept -= v.p.length;
      if (this.saved.delete(t)) this.ctx.storage.delete("r:" + t).catch(() => {});
    }
    const last = this.saved.get(topic) || 0;
    const gap = HOT.has(kindOf(topic)) ? 300e3 : 60e3;
    if (now - last > gap && payload.length < 120e3) {
      this.saved.set(topic, now);
      this.ctx.storage.put("r:" + topic, { at: now, p: payload }).catch(() => {});
      if (!this.alarmed) { this.alarmed = true; this.ctx.storage.setAlarm(now + KEEP).catch(() => {}); }
    }
  }
  broadcast(from, recs) {
    if (!recs.length) return;
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === from) continue;
      let att; try { att = ws.deserializeAttachment() || {}; } catch (e) { att = {}; }
      const mine = recs.filter((r) => wants(att.sub || "all", r.topic));
      if (!mine.length) continue;
      try { for (const f of frames(mine)) ws.send(f); } catch (e) {}
    }
  }
  async webSocketMessage(ws, msg) {
    if (typeof msg === "string" || !this.allowed(ws, msg.byteLength)) return;
    const att = ws.deserializeAttachment() || {};
    const prefix = "de/" + att.room + "/";
    const out = [];
    for (const r of parse(msg)) {
      if (!r.topic.startsWith(prefix) || r.topic.length > 200 || r.topic.split("/").length !== 4) continue;
      if (r.type === 1) {
        if (r.flags & 1) this.remember(r.topic, r.payload);
        out.push({ type: 2, flags: 0, topic: r.topic, payload: r.payload });
      } else if (r.type === 3 && r.payload.length <= MAX_WILL) {
        att.will = { topic: r.topic, payload: r.payload };
        ws.serializeAttachment(att);
      }
    }
    this.broadcast(ws, out);
  }
  async webSocketClose(ws, code, reason, clean) { this.gone(ws); try { ws.close(code, "bye"); } catch (e) {} }
  async webSocketError(ws) { this.gone(ws); }
  gone(ws) {
    this.pace.delete(ws);
    let att; try { att = ws.deserializeAttachment() || {}; } catch (e) { return; }
    if (!att.will || att.done) return;
    att.done = true; try { ws.serializeAttachment(att); } catch (e) {}
    const p = new Uint8Array(att.will.payload);
    this.remember(att.will.topic, p);
    this.broadcast(ws, [{ type: 2, flags: 0, topic: att.will.topic, payload: p }]);
  }
}
