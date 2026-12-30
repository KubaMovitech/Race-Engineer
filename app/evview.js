// ================= EVENTS ON SCREEN: lanes over the charts, bands behind the traces, map mode, table by corner =================
// The events come from events.js; here they are only drawn. A = reference (thin bar), B = your lap (tall bar).
// Lanes and bands follow the chips over the charts (LS 'tw:ev'); a type the file does not hold says why, it is never a zero.

const EV_LN={lock:'Bloccaggi',abs:'ABS',spin:'Pattina',slide:'Sbandate',tc:'TC',coast:'No pedali',lico:'LICO',brk:'Frenata',lift:'Gas a metà',dep:'Spinta',reg:'Recupero'};
// stretches read straight on the distance grid: [colour, name, description, channels, test]
const EV_X={brk:['#b86a6c','Zone di frenata','freno premuto',['Brake Pos'],(g,i)=>g[0][i]>5],
  lift:['#b8a35a','Gas a metà','gas alleggerito sopra 120 km/h, senza freno',['Throttle Pos','Brake Pos','Ground Speed'],(g,i)=>g[0][i]<90&&g[0][i]>3&&g[1][i]<3&&g[2][i]>120],
  dep:['#b07cff','Spinta ibrida','il motore elettrico spinge',['Motor Torque'],(g,i)=>g[0][i]>15],
  reg:['#4fb3c8','Recupero ibrido','il motore elettrico frena e ricarica',['Motor Torque'],(g,i)=>g[0][i]<-15]};
const EV_ALL=[...EV_ORD,...Object.keys(EV_X)];
const evCol=k=>EV_K[k]?EV_K[k][2]:EV_X[k][0],evName=k=>EV_K[k]?EV_K[k][1]:EV_X[k][1],evDesc=k=>EV_K[k]?EV_K[k][3]:EV_X[k][2];
function evStretch(g,k){const c=EV_X[k][3].map(n=>g.get(n));if(c.some(x=>!x))return null;const f=EV_X[k][4],R=[];let s=-1;for(let i=0;i<=g.n;i++){const on=i<g.n&&f(c,i);if(on&&s<0)s=i;if(!on&&s>=0){if(g.d[i-1]-g.d[s]>=4)R.push({k,i0:s,i1:i-1,dur:g.t[i-1]-g.t[s]});s=-1;}}return R;}
// why a type is not there: said on the chip
function evWhy(k,has){if(has==='no')return tr('questa auto non ha l’ABS');if(k==='tc'||k==='abs')return tr(EV_NODUCK);if(k==='lock'||k==='spin')return tr('nel file manca la rotazione delle ruote: serve il MoTeC della stessa uscita');if(k==='slide')return tr('nel file manca la velocità laterale a terra delle ruote');if(k==='dep'||k==='reg')return tr('nel file manca il motore elettrico');return tr('nel file mancano i pedali');}
// the rows for two laps: {k, has, B:[…], A:[…]|null, sB, nB, sA, nA}
function evRows(D){if(D.evR)return D.evR;const b=evOnGrid(D.gA),a=D.gB?evOnGrid(D.gB):null;const sum=L=>L.reduce((s,x)=>s+x.dur,0);
  D.evR=EV_ALL.map(k=>{let B,A,has;if(EV_K[k]){has=b.has[k];B=b.L.filter(x=>x.k===k);A=a?(a.has[k]&&a.has[k]!=='no'?a.L.filter(x=>x.k===k):null):null;if(!has||has==='no')B=null;}
      else{B=evStretch(D.gA,k);A=D.gB?evStretch(D.gB,k):null;if((k==='dep'||k==='reg')&&B&&!B.length&&!(A||[]).length)B=null;has=B?'mis':null;}
      return {k,has,B,A,nB:B?B.length:0,sB:B?sum(B):NaN,nA:A?A.length:0,sA:A?sum(A):NaN};});return D.evR;}
const evOn=()=>LS.get('tw:ev',null)||{};
const evIsOn=k=>{const o=evOn();return k in o?o[k]:!!EV_K[k];};
// lanes on screen: the types switched on that happen on at least one of the two laps
const evLanes=D=>D?evRows(D).filter(r=>r.B&&(r.nB||r.nA)&&evIsOn(r.k)):[];
const EV_LH=14;
function evLaneH(D){const n=evLanes(D).length;return n?n*EV_LH+8:0;}
// lanes: T = TWTraces, y0 = top of the first one
function evDrawLanes(T,c,y0){const D=T.D,[lo,hi]=T.lohi(),d=D.gA.d,L=T.padL,R=T.cv.clientWidth-T.padR;const rows=evLanes(D);if(!rows.length)return;
  rows.forEach((r,j)=>{const y=y0+j*EV_LH;c.fillStyle='rgba(255,255,255,.028)';c.fillRect(L,y+1,R-L,EV_LH-3);c.font='500 11px "Titillium Web",sans-serif';c.textAlign='right';c.fillStyle='#b3ada6';c.fillText(tr(EV_LN[r.k]),L-6,y+10);c.textAlign='left';
    c.save();c.beginPath();c.rect(L,y,R-L,EV_LH);c.clip();const bar=(x,yy,h)=>{const a=d[x.i0],b=d[Math.min(D.n-1,x.i1)];if(b<lo||a>hi)return;const p=T.xPx(a);c.fillRect(p,yy,Math.max(2.5,T.xPx(b)-p),h);};
    c.fillStyle=evCol(r.k);r.B.forEach(x=>bar(x,y+1,r.A?7:10));if(r.A){c.globalAlpha=.55;r.A.forEach(x=>bar(x,y+9,2.5));c.globalAlpha=1;}c.restore();});}
// bands behind a trace: what happens while that pedal or that wheel is doing it (your lap)
const EV_BAND={'Brake Pos':['lock','abs'],'Throttle Pos':['spin','tc','lico','coast'],'Steering':['slide'],'4:Long Patch Vel #':['lock','spin'],'4:Brake Pressure #':['lock','abs'],'4:Lat Patch Vel #':['slide'],'Motor Torque':['dep','reg']};
function evDrawBands(T,c,p,top,h){const ks=EV_BAND[p.id];if(!ks)return;const D=T.D,d=D.gA.d,[lo,hi]=T.lohi();for(const r of evLanes(D))if(ks.includes(r.k)){c.fillStyle=evCol(r.k)+(r.k==='coast'?'2b':'40');for(const x of r.B){const a=d[x.i0],b=d[Math.min(D.n-1,x.i1)];if(b<lo||a>hi)continue;const q=T.xPx(a);c.fillRect(q,top,Math.max(1.5,T.xPx(b)-q),h);}}}
// map: the events over the line of your lap; the long ones first, so a lock-up is never hidden by a stretch without pedals
function evDrawMap(M,c,lw){const D=M.D;const order=['coast','lico','tc','abs','slide','spin','lock'];for(const k of [...Object.keys(EV_X),...order]){const r=evLanes(D).find(r=>r.k===k);if(!r)continue;const col=evCol(k),w=k==='lock'||k==='slide'||k==='spin'?lw*2:lw*1.5;
    for(const x of r.B){const i1=Math.min(D.n-1,Math.max(x.i1,x.i0+1));M.line(c,D.A,x.i0,i1,col,w);if(k==='lock'||k==='spin'||k==='slide'){const [px,py]=M.P(D.A.x[x.i0],D.A.y[x.i0]);c.fillStyle=col;c.strokeStyle='#14110d';c.lineWidth=1.5;c.beginPath();c.arc(px,py,Math.max(4,lw*1.4),0,7);c.fill();c.stroke();}}}}
function evLegend(D){const L=evLanes(D);return L.length?L.map(r=>`<span><i style="background:${evCol(r.k)}"></i>${tr(evName(r.k))} ${r.nB} · ${labS2(r.sB)} s</span>`).join('')+`<span class="muted">${tr('sul giro B')}</span>`:`<span class="muted">${tr('Nessun evento acceso: sceglili sopra i grafici')}</span>`;}
// the chips over the charts and what happens under the cursor
function evBar(D){const el=$('#twEvs');if(!el)return;const R=evRows(D);const chip=r=>{const on=r.B&&evIsOn(r.k);const t=r.B?`${tr(evDesc(r.k))}. B: ${r.nB} · ${labS2(r.sB)} s${r.A?` — A: ${r.nA} · ${labS2(r.sA)} s`:''}${r.has==='der'?' · '+tr('derivato dalle velocità delle ruote'):''}`:evWhy(r.k,r.has);
    return `<button type="button" class="evc" data-ev="${r.k}" aria-pressed="${!!on}"${r.B?'':' disabled'} title="${esc(t)}"><i style="background:${evCol(r.k)}"></i>${tr(evName(r.k))}${r.B?` <b>${r.nB?labS2(r.sB)+' s':'0'}</b>`:' <b>—</b>'}</button>`;};
  // an aid the car does not have is not listed at all
  const main=R.filter(r=>EV_K[r.k]&&r.has!=='no'),ex=R.filter(r=>EV_X[r.k]&&r.B);const miss=main.filter(r=>!r.B);
  el.innerHTML=`<span class="evl">${tr('Eventi')}</span>${main.map(chip).join('')}<span class="evs"></span>${ex.map(chip).join('')}${miss.length?`<span class="evm">${esc(miss.map(r=>tr(evName(r.k))).join(', '))}: ${esc(evWhy(miss[0].k,miss[0].has))}</span>`:''}<div class="evn"><span class="muted">${tr('Al cursore')}</span><span id="twEvNow"></span></div>`;
  el.querySelectorAll('[data-ev]').forEach(b=>b.onclick=()=>{const o={...evOn()};o[b.dataset.ev]=!evIsOn(b.dataset.ev);LS.set('tw:ev',o);b.setAttribute('aria-pressed',String(o[b.dataset.ev]));TW.tr.draw();TW.map?.draw();if(TW.map?.mode==='ev')$('#twLeg').innerHTML=evLegend(D);});
  evNow(D,TW.cur);}
function evNow(D,i){const el=$('#twEvNow');if(!el||i==null)return;const L=evLanes(D).filter(r=>EV_K[r.k]).flatMap(r=>r.B.filter(x=>i>=x.i0-1&&i<=x.i1+1));el.innerHTML=L.length?L.map(x=>`<span><i style="background:${evCol(x.k)}"></i>${esc(evSay(x))}</span>`).join(''):`<span class="muted">${tr('nessun evento')}</span>`;}
// where an event belongs: the corner whose stretch holds it; a lift before the brakes belongs to the corner that comes
function evCornerOf(D,x){const C=D.corners;if(!C.length)return null;if(x.k==='lico')return C.find(c=>c.apex>=x.i1)||C[0];const d=D.gA.d[x.i0];return C.find(c=>x.i0>=c.s&&x.i0<c.e&&d>(c.brake??c.dApex-150)-120)||null;}
// table: one row per corner, one column per type, seconds of B with A next to it
function evTable(D){const R=evRows(D).filter(r=>EV_K[r.k]&&r.B&&(r.nB||r.nA));if(!R.length)return `<p class="muted small">${tr('Nessun evento in questi giri')}</p>`;const hasA=!!D.gB;
  const put=(r,L)=>{const m=new Map();(L||[]).forEach(x=>{const c=evCornerOf(D,x);const k=c?c.k:0;const o=m.get(k)||{s:0,n:0,x};o.s+=x.dur;o.n++;if(Math.abs(x.pk||0)>Math.abs(o.x.pk||0))o.x=x;m.set(k,o);});return m;};
  const cols=R.map(r=>({r,B:put(r,r.B),A:r.A?put(r,r.A):null}));const ks=[...D.corners.map(c=>c.k),...(cols.some(c=>c.B.has(0)||c.A?.has(0))?[0]:[])];
  const cell=(c,k)=>{const b=c.B.get(k),a=c.A?.get(k);if(!b&&!a)return '<td class="z">·</td>';const worse=c.A&&(c.r.k!=='tc'&&c.r.k!=='abs')&&(b?.s||0)-(a?.s||0)>0.15;return `<td title="${esc(b?evSay(b.x):'')}"><b class="${worse?'w':''}">${b?labS2(b.s):'0'}</b>${hasA?`<small>${c.A?(a?labS2(a.s):'0'):'—'}</small>`:''}</td>`;};
  const tot=c=>`<td><b>${labS2(c.r.sB)}</b>${hasA?`<small>${c.A?labS2(c.r.sA):'—'}</small>`:''}</td>`;
  return `<div class="tw"><table class="lbt evt"><thead><tr><th class="l">${tr('Curva')}</th>${cols.map(c=>`<th><i style="background:${evCol(c.r.k)}"></i>${tr(evName(c.r.k))}</th>`).join('')}</tr></thead><tbody>${ks.map(k=>`<tr${k?` data-c="${k}" tabindex="0"`:''}><td class="l"><b>${k?'T'+k:tr('Rettilinei')}</b></td>${cols.map(c=>cell(c,k)).join('')}</tr>`).join('')}<tr class="ptot"><td class="l">${tr('Giro')}</td>${cols.map(tot).join('')}</tr></tbody></table></div>`;}

(function(){const st=document.createElement('style');st.textContent=`
.twevs{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:7px 10px;border-bottom:1px solid var(--line);min-height:44px}
.twevs{scroll-margin-top:70px}.twevs .evl{font-size:.8rem;color:var(--muted);margin-right:4px}.twevs .evs{width:1px;height:20px;background:var(--line);margin:0 4px}
.evc{display:inline-flex;align-items:center;gap:6px;min-height:30px;padding:3px 10px;border:1px solid var(--line);border-radius:8px;background:transparent;color:var(--muted);font:500 .82rem "Titillium Web",sans-serif;cursor:pointer}
.evc i,.evn i,.evt th i{display:inline-block;width:10px;height:10px;border-radius:2px;flex:none}.evc i{opacity:.35}.evc b{font:600 .78rem "JetBrains Mono",monospace;color:inherit}
.evc[aria-pressed=true]{color:var(--ink);background:rgba(255,255,255,.045)}.evc[aria-pressed=true] i{opacity:1}.evc:hover:not(:disabled){border-color:var(--gold,#edc37c)}.evc:disabled{opacity:.55;cursor:default}
.evn{flex-basis:100%;display:flex;gap:10px;min-height:22px;align-items:center;font-size:.84rem;color:var(--ink);white-space:nowrap;overflow:hidden}#twEvNow{display:flex;gap:16px;min-width:0}#twEvNow span{display:inline-flex;align-items:center;gap:6px}
.evm{font-size:.78rem;color:var(--muted)}
.evt th i{margin-right:6px;vertical-align:-1px}.evt td{text-align:right;white-space:nowrap}.evt th{text-align:right}.evt .l{text-align:left}.evt td b{font:600 .88rem "JetBrains Mono",monospace;color:var(--lapA)}.evt td.l b{color:var(--ink);font-family:"Titillium Web",sans-serif}.evt td b.w{color:var(--bad)}
.evt td small{display:inline-block;min-width:3.4em;margin-left:6px;color:var(--lapB);font:500 .78rem "JetBrains Mono",monospace}.evt td.z{color:#5a544d}.evt tr[data-c]{cursor:pointer}.evt tr[data-c]:is(:hover,:focus-visible) td{background:rgba(237,195,124,.07)}.evt .ptot td{border-top:1px solid var(--line)}
`;document.head.appendChild(st);})();
