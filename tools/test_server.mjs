// The team server (server/src/index.js) without a Cloudflare account: the platform is replaced by a few lines, the clock is ours.
// node tools/test_server.mjs
import {readFileSync} from 'node:fs';
import v8 from "node:v8";
import assert from 'node:assert/strict';
const v8size=x=>v8.serialize(x).length;let now=1.8e12;Date.now=()=>now;
class Sock{constructor(){this.got=[];this.closed=null;}accept(){}send(x){this.got.push(new Uint8Array(x));}serializeAttachment(v){const c=structuredClone(v);assert(v8size(c)<16384);this.att=c;}deserializeAttachment(){return structuredClone(this.att??null);}close(c,r){this.closed=[c,r];}}
globalThis.WebSocketPair=class{constructor(){this[0]=new Sock();this[1]=new Sock();}};
globalThis.WebSocketRequestResponsePair=class{};
const R0=globalThis.Response;globalThis.Response=class extends R0{constructor(b,o={}){super(b,o.status===101?{status:200}:o);if(o.status===101){Object.defineProperty(this,'status',{value:101});this.webSocket=o.webSocket;}}};
const src=readFileSync(new URL('../server/src/index.js',import.meta.url),'utf8').replace('import { DurableObject } from "cloudflare:workers";','class DurableObject{constructor(ctx,env){this.ctx=ctx;this.env=env;}}');
const {default:worker,Room}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
let n=0;const ok=(c,m)=>{assert(c,m);n++;console.log('  ✓ '+m);};
const disk=()=>{const m=new Map();return {m,alarm:null,puts:0,async list({prefix}){return new Map([...m].filter(([k])=>k.startsWith(prefix)));},async put(k,v){this.puts++;m.set(k,structuredClone(v));},async delete(k){[].concat(k).forEach(x=>m.delete(x));},async deleteAll(){m.clear();},async setAlarm(t){this.alarm=t;},async getAlarm(){return this.alarm;}};};
const mk=async(st,env={})=>{let p;const ctx={storage:st,ws:[],setWebSocketAutoResponse(){},blockConcurrencyWhile(f){p=f();return p;},acceptWebSocket(w){this.ws.push(w);},getWebSockets(){return this.ws.filter(w=>!w.closed);}};const r=new Room(ctx,env);await p;return r;};
const te=new TextEncoder(),rec=(type,flags,topic,p)=>{p=typeof p==='string'?te.encode(p):p;const t=te.encode(topic),b=new Uint8Array(8+t.length+p.length),d=new DataView(b.buffer);b[0]=type;b[1]=flags;d.setUint16(2,t.length);d.setUint32(4,p.length);b.set(t,8);b.set(p,8+t.length);return b;};
const cat=(...a)=>{const b=new Uint8Array(a.reduce((x,y)=>x+y.length,0));let o=0;a.forEach(x=>{b.set(x,o);o+=x.length;});return b;};
const read=w=>w.got.flatMap(b=>{const d=new DataView(b.buffer),o=[];for(let i=0;i+8<=b.length;){const tl=d.getUint16(i+2),pl=d.getUint32(i+4);o.push([new TextDecoder().decode(b.subarray(i+8,i+8+tl)),new TextDecoder().decode(b.subarray(i+8+tl,i+8+tl+pl)),b[i+1]]);i+=8+tl+pl;}return o;});
const join=async(r,sub='all')=>{const x=await r.fetch(new Request('https://x/ws?room=stanza1&sub='+sub));return x.status===101?r.ctx.ws.at(-1):x;};
const say=(r,w,...a)=>r.webSocketMessage(w,cat(...a).buffer);const T=k=>'de/stanza1/p1/'+k,H=3600e3;

{const st=disk(),r=await mk(st),a=await join(r),b=await join(r),g=await join(r,'regia');
  await say(r,a,rec(1,1,T('laps'),'giri'),rec(1,0,T('car'),'auto'),rec(1,1,'de/stanza1/regia/ovc','ordine'));
  ok(read(b).length===3&&!read(a).length,'i messaggi arrivano agli altri, non a chi li manda');ok(read(g).map(x=>x[0]).join()==='de/stanza1/regia/ovc','il bridge riceve solo gli ordini del muretto');
  const c=await join(r);ok(read(c).map(x=>x[1]).sort().join()==='giri,ordine'&&read(c).every(x=>x[2]===1),'chi arriva dopo riceve le ultime copie, segnate come copie');
  await say(r,a,rec(1,1,'de/altra/p1/laps','x'),rec(1,1,'de/stanza1/laps','x'));ok(read(b).length===3,'un messaggio per un\'altra stanza o con un nome sbagliato non passa');
  await say(r,a,rec(3,1,T('hi'),'spento'));r.webSocketClose(a,1006,'',false);ok(read(b).at(-1).slice(0,2).join()===T('hi')+',spento','caduta la linea, gli altri sanno che il pilota è spento');
  const k=read(b).length;r.webSocketError(a);ok(read(b).length===k,'una volta sola');}
{const st=disk(),r=await mk(st),a=await join(r);await say(r,a,rec(1,1,T('laps'),'vecchio'));ok(st.m.size===1&&st.alarm===now+48*H,'la copia sul disco ha la data e una scadenza a 48 ore');
  now+=47*H;await say(r,a,rec(1,1,T('ev'),'nuovo'));now+=2*H;const b=await join(r);ok(read(b).map(x=>x[1]).join()==='nuovo','una copia di 49 ore fa non viene più data a nessuno');
  await r.alarm();ok([...st.m.keys()].length===1&&st.alarm===now+46*H,'alla scadenza la copia vecchia si cancella dal disco e la sveglia passa alla prossima');
  r.ctx.ws.forEach(w=>w.closed=[1000,'']);now+=47*H;await r.alarm();ok(st.m.size===0,'stanza vuota e scaduta: sul server non resta niente');
  const st2=disk(),q=await mk(st2),w=await join(q);await say(q,w,rec(1,1,T('laps'),'uno'));now+=49*H;const q2=await mk(st2),z=await join(q2);ok(!read(z).length,'dopo un riavvio del server le copie scadute non tornano');}
{const r=await mk(disk());let last;for(let i=0;i<60;i++)last=await join(r);ok(last instanceof Sock,'60 collegamenti per squadra');const x=await join(r);ok(x.status===429,'il sessantunesimo viene rifiutato');}
{const r=await mk(disk()),a=await join(r),b=await join(r),big=new Uint8Array(3e5);
  for(let i=0;i<1200;i++){now+=100;await say(r,a,rec(1,0,T('car'),'x'));}ok(read(b).length===1200&&!a.closed,'dieci messaggi al secondo per due minuti: nessuno perso');
  b.got=[];for(let i=0;i<30;i++)await say(r,a,rec(1,0,T('sc'),big));const got=read(b).length;ok(got>0&&got<30&&!a.closed,`una raffica troppo grande viene tagliata (${got} su 30)`);
  now+=60e3;b.got=[];await say(r,a,rec(1,0,T('car'),'x'));ok(read(b).length===1,'dopo una pausa riprende');
  for(let i=0;i<3000&&!a.closed;i++)await say(r,a,rec(1,0,T('car'),'x'));ok(a.closed?.[0]===1008,'chi insiste viene scollegato');}
{const r=await mk(disk()),a=await join(r);for(let i=0;i<500;i++){now+=1000;await say(r,a,rec(1,1,'de/stanza1/p'+i+'/laps','x'));}ok(r.ret.size===300,'non più di 300 copie per squadra');
  const r2=await mk(disk()),w=await join(r2);for(let i=0;i<60;i++){now+=20e3;await say(r2,w,rec(1,1,'de/stanza1/p'+i+'/laps',new Uint8Array(6e5)));}ok([...r2.ret.values()].reduce((s,x)=>s+x.p.length,0)<=16<<20,'non più di 16 MB di copie per squadra');
  await say(r2,w,rec(3,1,T('hi'),new Uint8Array(9e3)));ok(!r2.ctx.ws[0].att.will,'un avviso di uscita troppo grande viene ignorato');}
{const calls=[],env={ROOMS:{idFromName:x=>x,get:x=>({fetch:async()=>new Response('stanza '+x)})},JOIN:{limit:async({key})=>{calls.push(key);return {success:calls.length<3};}}},q=(p,o={})=>worker.fetch(new Request('https://x'+p,o),env),up={headers:{Upgrade:'websocket','cf-connecting-ip':'1.2.3.4'}};
  const h=await q('/health');ok(h.status===200&&/relay: ok/.test(await h.text())&&h.headers.get('access-control-allow-origin')==='*','la pagina può controllare se il server risponde');
  ok((await q('/ws?room=stanza1')).status===426&&(await q('/altro')).status===404&&(await q('/ws?room=a b',up)).status===400,'richieste sbagliate rifiutate');
  const s=[];for(let i=0;i<3;i++)s.push((await q('/ws?room=stanza1',up)).status);ok(s.join()==='200,200,429'&&calls.every(k=>k==='1.2.3.4'),'troppi collegamenti dallo stesso indirizzo: 429');
  delete env.JOIN;ok((await q('/ws?room=stanza1',up)).status===200,'senza quel limite nel piano il server funziona lo stesso');}
console.log(`\n${n} controlli del server superati`);
