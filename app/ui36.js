// ================= SESSIONE: the carbon dashboard on top of the session =================
// Best lap with LED sectors and the ideal lap, the circuit drawn like a blueprint with a callout per corner,
// the four tyres around the car, the telemetry of the best lap, the laps and the energy. Everything else of the
// session view stays below it.
function dashData(S){const k='dash';if(S.cache.has(k))return S.cache.get(k);const B=S.best;if(!B)return null;
  const L=S.laps.filter(l=>l.complete);const g=lapGrid(S,B,5);const la=g.get('GPS Latitude'),lo=g.get('GPS Longitude');
  let xy=null;if(la&&lo){const c=Math.cos(la[0]*Math.PI/180);xy=Array.from(la,(v,i)=>[(lo[i]-lo[0])*c*111320,(v-la[0])*110574]);}
  const sec=L.map(l=>typeof twLapSectors==='function'?twLapSectors(S,l):null);const okSec=sec.filter(Boolean);
  const best3=okSec.length?[0,1,2].map(k=>Math.min(...okSec.map(s=>s[k]))):null;
  const st=lapStats(S,B);const cor=detectCorners(g);
  const d={car:carTopOf(S),B,L,g,xy,sec,best3,st,cor,bsec:typeof twLapSectors==='function'?twLapSectors(S,B):null,speed:g.get('Ground Speed'),thr:g.get('Throttle Pos'),brk:g.get('Brake Pos')};S.cache.set(k,d);return d;}
function dashFit(xy,w,h,pad){const xs=xy.map(p=>p[0]),ys=xy.map(p=>p[1]);let x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
  const rot=(x1-x0)<(y1-y0)*0.8&&w>h;const P=rot?xy.map(([x,y])=>[y,x]):xy.map(([x,y])=>[x,-y]);
  const X=P.map(p=>p[0]),Y=P.map(p=>p[1]);x0=Math.min(...X);x1=Math.max(...X);y0=Math.min(...Y);y1=Math.max(...Y);const k=Math.min((w-2*pad)/(x1-x0),(h-2*pad)/(y1-y0));const ox=(w-(x1-x0)*k)/2,oy=(h-(y1-y0)*k)/2;
  return P.map(([x,y])=>[ox+(x-x0)*k,oy+(y-y0)*k]);}
const dPath=(P,a=0,b=P.length-1)=>'M'+P.slice(a,b+1).map(p=>p[0].toFixed(1)+' '+p[1].toFixed(1)).join('L');
const dTc=t=>!Number.isFinite(t)?'#333':t<70?'#5B8DEF':t<78?'#4FB3C8':t<92?'#4CC38A':t<102?'#F2C230':'#E5484D';
// where a label of w × h goes near a point: outside the circuit first, never on the track nor on another label.
// placed = boxes already there [x0,y0,x1,y1]; returns the centre of the label (the least bad one when nothing is free)
function dashSpot(P,placed,p,dir,w,h,rs,W,H){const a0=Math.atan2(dir[1],dir[0]);let best=null;
  for(const r of rs)for(const da of [0,.4,-.4,.8,-.8,1.2,-1.2,1.6,-1.6,2.2,-2.2,Math.PI]){const a=a0+da,x=p[0]+Math.cos(a)*(r+w/2*Math.abs(Math.cos(a))),y=p[1]+Math.sin(a)*(r+h/2*Math.abs(Math.sin(a)));const b=[x-w/2,y-h/2,x+w/2,y+h/2];
    if(b[0]<4||b[1]<4||b[2]>W-4||b[3]>H-4)continue;let bad=0;for(const q of P)if(q[0]>b[0]-8&&q[0]<b[2]+8&&q[1]>b[1]-8&&q[1]<b[3]+8)bad++;for(const q of placed)if(b[0]<q[2]+4&&b[2]>q[0]-4&&b[1]<q[3]+3&&b[3]>q[1]-3)bad+=50;
    if(!bad){placed.push(b);return [x,y];}if(!best||bad<best.bad)best={bad,x,y,b};}
  if(best){placed.push(best.b);return [best.x,best.y];}return p;}
const dashFree=(P,x,y,[w,h],W,H)=>x-w/2>4&&y-h/2>4&&x+w/2<W-4&&y+h/2<H-4&&!P.some(q=>q[0]>x-w/2-8&&q[0]<x+w/2+8&&q[1]>y-h/2-8&&q[1]<y+h/2+8);
function dashMap(d,W,H){if(!d.xy)return `<text x="20" y="40" fill="#958f88">${tr('Questa telemetria non ha la posizione GPS: la mappa non è disponibile')}</text>`;
  const P=dashFit(d.xy,W,H,Math.min(110,W*0.12));let m=`<defs><pattern id="dgr" width="30" height="30" patternUnits="userSpaceOnUse"><path d="M30 0H0V30" fill="none" stroke="rgba(255,255,255,.05)"/></pattern>
    <pattern id="dck" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="2" height="2" fill="#fff"/><rect x="2" y="2" width="2" height="2" fill="#fff"/></pattern></defs><rect width="${W}" height="${H}" fill="url(#dgr)"/>
    <path d="${dPath(P)}Z" fill="none" stroke="rgba(255,255,255,.9)" stroke-width="16" stroke-linejoin="round"/><path d="${dPath(P)}Z" fill="none" stroke="#110f0c" stroke-width="13" stroke-linejoin="round"/>`;
  // racing line by inputs, grouped in runs of the same colour
  const cs=P.map((_,i)=>d.brk[i]>5?'#E5484D':d.thr[i]>95?'#f8f3ee':'#958f88');let i=0;while(i<P.length-1){let j=i+1;while(j<P.length-1&&cs[j]===cs[i])j++;m+=`<path d="${dPath(P,i,j)}" stroke="${cs[i]}" stroke-width="3" fill="none"/>`;i=j;}
  const cx=P.reduce((s,q)=>s+q[0],0)/P.length,cy=P.reduce((s,q)=>s+q[1],0)/P.length;const placed=[];const bw=150,bh=52;
  const out=p=>{const dx=p[0]-cx,dy=p[1]-cy,L=Math.hypot(dx,dy)||1;return [dx/L,dy/L];};
  // the corners with the least free room choose first
  const sz=W<600?[56,14]:[bw,bh],rs=W<600?[14,20,28,38,50]:[34,55,80,110,150,190,240,300],room=c=>{const p=P[c.apex];if(!p)return 99;let n=0;for(const r of rs.slice(0,5))for(let a=0;a<6.2;a+=.4)if(dashFree(P,p[0]+Math.cos(a)*(r+sz[0]/2*Math.abs(Math.cos(a))),p[1]+Math.sin(a)*(r+sz[1]/2*Math.abs(Math.sin(a))),sz,W,H-26))n++;return n;};
  const order=d.cor.map(c=>[c,room(c)]).sort((a,b)=>a[1]-b[1]).map(x=>x[0]);
  if(W<600)order.forEach(c=>{const p=P[c.apex];if(!p)return;const t=`T${c.k} ${Math.round(c.vMin)}`,[x,y]=dashSpot(P,placed,p,out(p),t.length*7.4+4,14,rs,W,H-26);
      m+=`<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="#E5484D"/><text x="${x.toFixed(1)}" y="${(y+4).toFixed(1)}" text-anchor="middle" font-size="12" font-weight="600" fill="#EDC37C">T${c.k}<tspan fill="#fff" font-weight="600"> ${Math.round(c.vMin)}</tspan></text>`;});
  else order.forEach(c=>{const p=P[c.apex];if(!p)return;const [x,y]=dashSpot(P,placed,p,out(p),bw,bh,rs,W,H-32);const bx=x-bw/2,by=y-bh/2;
    m+=`<line x1="${p[0]}" y1="${p[1]}" x2="${bx+bw/2}" y2="${by+bh/2}" stroke="rgba(255,255,255,.45)"/><circle cx="${p[0]}" cy="${p[1]}" r="5" fill="#E5484D"/>
     <polygon points="${bx+8},${by} ${bx+bw},${by} ${bx+bw},${by+bh-8} ${bx+bw-8},${by+bh} ${bx},${by+bh} ${bx},${by+8}" fill="rgba(14,12,9,.92)" stroke="rgba(255,255,255,.35)"/>
     <text x="${bx+10}" y="${by+20}" fill="#EDC37C" font-weight="600" font-size="14">T${c.k}</text><text x="${bx+42}" y="${by+20}" fill="#fff" font-weight="600" font-size="15">${Math.round(c.vMin)} km/h</text>
     <text x="${bx+10}" y="${by+40}" fill="#958f88" font-size="12">${c.brake!=null?tr('frenata')+' '+Math.round(c.brake)+' m':tr('senza frenata')}${c.gear>0?' · '+Math.round(c.gear)+'ª':''}</text>`;});
  const s0=P[0];m+=`<rect x="${s0[0]-11}" y="${s0[1]-4}" width="22" height="8" fill="url(#dck)"/>
    <g transform="translate(20,${H-18})" font-size="12" fill="#958f88"><rect width="14" height="3" y="-4" fill="#f8f3ee"/><text x="20">${tr('gas pieno')}</text><rect x="110" width="14" height="3" y="-4" fill="#E5484D"/><text x="130">${tr('freno')}</text><rect x="190" width="14" height="3" y="-4" fill="#958f88"/><text x="210">${tr('parziale')}</text></g>`;
  return m;}
// the four tyres around the car, as seen from above: outer, centre, inner on the left side, the other way on the right
function dashCar(d){const w=d.st.w,row=(l,v,c='')=>`<div><span>${l}</span><b${c?` style="color:${c}"`:''}>${v}</b></div>`;
  const tyre=k=>{const t=w[k],o=k[1]==='L'?[t.O,t.C,t.I]:[t.I,t.C,t.O];return `<div class="dty"><h4>${{FL:'Ant. sinistra',FR:'Ant. destra',RL:'Post. sinistra',RR:'Post. destra'}[k]}</h4><div class="dtb">${o.map(v=>`<i style="--c:${dTc(v)}">${fx(v,0)}</i>`).join('')}</div>
    ${row('Carcassa',fx(t.carc,0)+' °C')}${row('Pressione',fx(t.p,0)+' kPa')}${row('Freno max',fx(t.bMax,0)+' °C',t.bMax>(+cfg().bmax||600)?'var(--warn)':'')}${row('Usura',fx(t.wear,2)+' %')}</div>`;};
  return `<div class="dtys">${tyre('FL')}${carTopSVG({cls:'dtcar',model:d.car,wheelFill:k=>carTopBands(k,w[k].I,w[k].C,w[k].O,dTc)})}${tyre('FR')}${tyre('RL')}${tyre('RR')}</div>`;}
function dashStrip(d,Wt){const n=d.speed.length;const tr_=(a,h,lo,hi,dy)=>Array.from(a,(v,i)=>`${(i/(n-1)*Wt).toFixed(1)},${(dy+h-(v-lo)/(hi-lo)*h).toFixed(1)}`).join(' ');
  let lo=Infinity,hi=-Infinity;for(const v of d.speed){lo=Math.min(lo,v);hi=Math.max(hi,v);}
  let t=`<g stroke="rgba(255,255,255,.06)">${[0,1,2,3].map(i=>`<line x1="0" x2="${Wt}" y1="${i*36+2}" y2="${i*36+2}"/>`).join('')}</g><polyline points="${tr_(d.speed,110,lo-10,hi+5,0)}" fill="none" stroke="#fff" stroke-width="1.8"/>
    <polyline points="${tr_(d.thr,34,0,100,124)}" fill="none" stroke="#4CC38A" stroke-width="1.4"/><polyline points="${tr_(d.brk,34,0,100,164)}" fill="none" stroke="#E5484D" stroke-width="1.4"/>`;
  d.cor.forEach(c=>{const x=c.apex/(n-1)*Wt;t+=`<line x1="${x}" x2="${x}" y1="0" y2="200" stroke="rgba(170,132,64,.35)" stroke-dasharray="3 4"/><text x="${x+4}" y="210" fill="#958f88" font-size="11">T${c.k}</text>`;});
  return t;}
const dLeds=(f,c,n=22)=>`<div class="leds">${Array.from({length:n},(_,i)=>`<i style="${i<Math.round(Math.max(0,Math.min(1,f))*n)?`background:${c};box-shadow:0 0 6px ${c}`:''}"></i>`).join('')}</div>`;
function dashHTML(S){const d=dashData(S);if(!d)return '';const B=d.B,st=d.st;const col={p:'var(--best)',g:'var(--good)',y:'var(--warn)'};
  const cls=k=>{if(!d.best3||!d.bsec)return 'y';const v=d.bsec[k],b=d.best3[k];return Math.abs(v-b)<1e-4?'p':v-b<0.15?'g':'y';};
  const ideal=d.best3?d.best3.reduce((a,b)=>a+b,0):null;
  const secs=d.bsec?d.bsec.map((s,k)=>{const c=cls(k);return `<div><div class="dl">${tr('Settore')} ${k+1}</div><div class="dv" style="color:${col[c]}">${s.toFixed(3)}</div>${dLeds(1-(s-d.best3[k])*4,col[c],12)}</div>`;}).join(''):'';
  const fuel=st.fuel,bat=st.batEnd;const vmax=st.vmax;
  return `<div class="dash">
   <div class="panel dmap"><div class="dt">${tr('Circuito')} · <b>${esc(S.meta?.venue||'')}</b> · ${Math.round(S.trackLen||0)} m</div><svg id="dashMap" preserveAspectRatio="xMidYMid meet"></svg></div>
   <div class="dside"><div class="panel dbest"><div class="dt">${tr('Miglior giro')} · <b>${tr('G')}${B.num}</b> · ${esc(S.meta?.driver||'')}</div><div class="dbig">${fmtLap(B.time)}</div><div class="dred"></div>
      <div class="dsecs">${secs}</div>${ideal?`<div class="dideal"><span>${tr('Ideale')} <b style="color:var(--best)">${fmtLap(ideal)}</b></span><span>${tr('Potenziale')} <b style="color:var(--good)">−${(B.time-ideal).toFixed(3)}</b></span><span>${tr('Giri')} <b>${d.L.length}</b></span></div>`:''}</div>
     <div class="panel dcar"><div class="dt">${tr('Gomme')} · <b>temperature viste dall'alto</b></div>${dashCar(d)}</div></div>
   <div class="panel dtel"><div class="dt">${tr('Telemetria')} · <b>${tr('G')}${B.num}</b> · ${tr('velocità / gas / freno')}</div><svg id="dashTel" viewBox="0 0 900 214" preserveAspectRatio="none"></svg></div>
   <div class="panel dlaps"><div class="dt">${tr('Giri')}</div><div class="dll">${d.L.map(l=>`<div class="kvr"><span>${tr('Giro')} ${l.num}</span><b style="color:${l===B?'var(--best)':l.invalid?'var(--bad)':'#fff'}">${fmtLap(l.time)}</b></div>`).join('')}</div></div>
   <div class="panel den"><div class="dt">${tr('Energia')}</div>
     ${Number.isFinite(fuel)?`<div class="kvr"><span>${tr('Carburante / giro')}</span><b>${fx(fuel,2)}<small> L</small></b></div>${dLeds(fuel/4,'#F2C230')}`:''}
     ${Number.isFinite(bat)?`<div class="kvr"><span>${tr('Batteria fine giro')}</span><b>${fx(bat,0)}<small> %</small></b></div>${dLeds(bat/100,'#4CC38A')}`:''}
     <div class="kvr"><span>${tr('Velocità max')}</span><b>${fx(vmax,0)}<small> km/h</small></b></div>${dLeds(vmax/340,'#f8f3ee')}</div></div>`;}
function dashDraw(S){const d=dashData(S);const m=$('#dashMap');if(m){const r=m.getBoundingClientRect();const W=Math.max(300,Math.round(r.width)),H=Math.max(260,Math.round(r.height));m.setAttribute('viewBox',`0 0 ${W} ${H}`);m.innerHTML=dashMap(d,W,H);}
  const t=$('#dashTel');if(t)t.innerHTML=dashStrip(d,900);}
(function(){const rs=RENDER.stint;RENDER.stint=()=>{rs();const S=active()?.S;const body=$('#stBody');if(!S||!body||!S.best||S.sample&&!S.best)return;
  try{body.insertAdjacentHTML('afterbegin',dashHTML(S));dashDraw(S);}catch(e){console.error(e);}};})();
window.addEventListener('resize',()=>{if(curView()==='stint'&&$('#dashMap')){const S=active()?.S;if(S)dashDraw(S);}});

(function(){const st=document.createElement('style');st.textContent=`
.dash{display:grid;grid-template-columns:minmax(0,1.55fr) minmax(0,1fr);grid-template-rows:auto auto;gap:16px;margin-bottom:16px;font-family:"Chakra Petch",var(--f-display)}
.dash .panel{position:relative;padding:50px 22px 18px!important}
.dash .dt{position:absolute;left:22px;top:14px;font:600 12px "Chakra Petch",var(--f-display);letter-spacing:.3em;color:var(--muted);text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;right:16px}.dash .dt b{color:#fff}
.dmap{padding:40px 6px 6px!important;min-height:600px}.dmap svg{width:100%;height:560px;display:block;font-family:"Chakra Petch",sans-serif}
.dside{display:flex;flex-direction:column;gap:16px}
.dbig{font:700 clamp(3.2rem,6.4vw,6.4rem)/0.9 "Chakra Petch",var(--f-display);color:#fff;letter-spacing:-.01em}
.dred{height:4px;width:220px;background:var(--accent);margin:12px 0 18px}
.dsecs{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}.dl{font:600 12px "Chakra Petch",var(--f-display);letter-spacing:.3em;color:var(--muted);text-transform:uppercase}.dv{font:600 28px "Chakra Petch",var(--f-display);margin:2px 0 4px}
.dideal{display:flex;gap:24px;flex-wrap:wrap;margin-top:14px;font:500 14px "Chakra Petch",var(--f-display);color:var(--muted);letter-spacing:.06em}.dideal b{font-size:20px;margin-left:4px}
.dtys{display:grid;grid-template-columns:minmax(0,1fr) minmax(76px,.72fr) minmax(0,1fr);gap:12px 10px;align-items:center}.dtcar{grid-column:2;grid-row:1/3;width:100%;height:auto;max-height:300px;display:block}
.dty:nth-of-type(1),.dty:nth-of-type(3){grid-column:1}.dty:nth-of-type(2),.dty:nth-of-type(4){grid-column:3}.dty:nth-of-type(-n+2){grid-row:1}.dty:nth-of-type(n+3){grid-row:2}
.dty h4{margin:0 0 5px;font:600 14px var(--f-body);color:#fff}.dty>div:not(.dtb){display:flex;justify-content:space-between;gap:6px;font-size:13px;line-height:1.55;color:var(--muted)}.dty b{font:600 13px var(--f-mono);color:#fff;white-space:nowrap}
.dtb{display:grid;grid-template-columns:repeat(3,1fr);gap:2px;margin-bottom:5px}.dtb i{font:600 14px var(--f-mono);font-style:normal;text-align:center;padding:2px 0;color:#fff;background:color-mix(in srgb,var(--c) 24%,transparent);border-bottom:3px solid var(--c)}
.dtel{grid-column:1/2}.dtel svg{width:100%;height:214px;display:block;font-family:"Chakra Petch",sans-serif}
.dash .dlaps,.dash .den{grid-column:2/3}
.dash .bottom{display:contents}
.kvr{display:flex;justify-content:space-between;align-items:baseline;padding:8px 0;border-bottom:1px solid var(--line);font-size:15px;color:#d0cac2}.kvr b{font:600 20px "Chakra Petch",var(--f-display);color:#fff}.kvr small{font-size:13px;color:var(--muted)}
.den .leds{margin:4px 0 10px}
@media (min-width:1101px){.dash{grid-template-columns:minmax(0,1.55fr) minmax(0,.5fr) minmax(0,.5fr)}.dmap{grid-column:1}.dside{grid-column:2/4}.dtel{grid-column:1}.dash .dlaps{grid-column:2}.dash .den{grid-column:3}}
@media (max-width:1100px){.dash{grid-template-columns:1fr}.dash .dlaps,.dash .den,.dtel,.dside{grid-column:1}.dmap{min-height:420px}.dmap svg{height:400px}}
`;document.head.appendChild(st);})();
