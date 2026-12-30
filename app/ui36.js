// ================= PANORAMICA: where the time goes, on the track =================
// The circuit coloured by what each stretch costs against your best lap, the pace with its sectors, the four tyres.
// The two laps are the ones Telemetria opens with, and the corners are computed by the same function: the two pages agree.
function dashData(S){const k='dash';if(S.cache.has(k))return S.cache.get(k);const B=S.best;if(!B)return null;
  const L=S.laps.filter(l=>l.complete);const g=lapGrid(S,B,5);const la=g.get('GPS Latitude'),lo=g.get('GPS Longitude');
  let xy=null;if(la&&lo){const c=Math.cos(la[0]*Math.PI/180);xy=Array.from(la,(v,i)=>[(lo[i]-lo[0])*c*111320,(v-la[0])*110574]);}
  const sec=L.map(l=>twLapSectors(S,l)),okSec=sec.filter(Boolean);
  const best3=okSec.length?[0,1,2].map(k=>Math.min(...okSec.map(s=>s[k]))):null;
  const d={car:carTopOf(S),B,L,g,xy,sec,best3,st:lapStats(S,B),cor:detectCorners(g),bsec:twLapSectors(S,B),speed:g.get('Ground Speed'),thr:g.get('Throttle Pos'),brk:g.get('Brake Pos')};S.cache.set(k,d);return d;}
// what every corner costs: your lap against the reference chosen in Telemetria, else against your best one
function dashLoss(S){const own=TW.SA===S&&TW.SB,mine=own?S.laps.find(l=>l.i===TW.a):null;let {A,B}=lapPair(S,null),SR=S;if(own&&mine){B=mine;SR=TW.SB;A=SR.laps.find(l=>l.i===TW.b);}
  if(!A||!B||A===B)return null;const k=`loss:${B.i}:${SR.id}:${A.i}`;if(S.cache.has(k))return S.cache.get(k);
  const gA=lapGrid(S,B,1),gB=lapGrid(SR,A,1,gA.len),C=twCorners(gA,gB).filter(c=>c.B&&Number.isFinite(c.dt));if(!C.length)return null;
  const up=C.filter(c=>c.dt>.005),top=C.reduce((a,c)=>c.dt>a.dt?c:a),r={A,B,SR,C,top:top.dt>.005?top:null,lost:up.reduce((s,c)=>s+c.dt,0),d:B.time-A.time,len:gA.d[gA.n-1]||1};S.cache.set(k,r);return r;}
// the same two laps in Telemetria, on that corner
function dashOpen(S,k){const X=dashLoss(S);if(X){TW.SA=S;TW.a=X.B.i;TW.SB=X.SR;TW.b=X.A.i;TW.auto=false;}proGo('tel');const c=TW.D?.corners.find(c=>c.k===k);if(c)twZoomCorner(c);}
function dashFit(xy,w,h,pad){const xs=xy.map(p=>p[0]),ys=xy.map(p=>p[1]);let x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
  const rot=(x1-x0)<(y1-y0)*0.8&&w>h;const P=rot?xy.map(([x,y])=>[y,x]):xy.map(([x,y])=>[x,-y]);
  const X=P.map(p=>p[0]),Y=P.map(p=>p[1]);x0=Math.min(...X);x1=Math.max(...X);y0=Math.min(...Y);y1=Math.max(...Y);const k=Math.min((w-2*pad)/(x1-x0),(h-2*pad)/(y1-y0));const ox=(w-(x1-x0)*k)/2,oy=(h-(y1-y0)*k)/2;
  return P.map(([x,y])=>[ox+(x-x0)*k,oy+(y-y0)*k]);}
const dashPad=(W,H)=>Math.max(56,Math.min(96,W*.11,H*.16));
const dPath=(P,a=0,b=P.length-1)=>'M'+P.slice(a,b+1).map(p=>p[0].toFixed(1)+' '+p[1].toFixed(1)).join('L');
const dTc=t=>!Number.isFinite(t)?'#333':t<70?'#5B8DEF':t<78?'#4FB3C8':t<92?'#4CC38A':t<102?'#F2C230':'#E5484D';
// where a label of w × h goes near a point: outside the circuit first, never on the track nor on another label.
// placed = boxes already there [x0,y0,x1,y1]; returns the centre of the label, null when no place is free
function dashSpot(P,placed,p,dir,w,h,W,H){const a0=Math.atan2(dir[1],dir[0]);
  for(const r of [16,24,34,46,62,84,110])for(const da of [0,.4,-.4,.8,-.8,1.2,-1.2,1.6,-1.6,2.2,-2.2,Math.PI]){const a=a0+da,x=p[0]+Math.cos(a)*(r+w/2*Math.abs(Math.cos(a))),y=p[1]+Math.sin(a)*(r+h/2*Math.abs(Math.sin(a)));const b=[x-w/2,y-h/2,x+w/2,y+h/2];
    if(b[0]<6||b[1]<6||b[2]>W-6||b[3]>H-6)continue;
    if(P.some(q=>q[0]>b[0]-11&&q[0]<b[2]+11&&q[1]>b[1]-11&&q[1]<b[3]+11)||placed.some(q=>b[0]<q[2]+5&&b[2]>q[0]-5&&b[1]<q[3]+3&&b[3]>q[1]-3))continue;
    placed.push(b);return [x,y];}return null;}
const dashSay=v=>(v>0?'+':v<0?'−':'')+numIt(Math.abs(v),3);
function dashMap(d,X,W,H){if(!d.xy)return `<text x="20" y="40" class="dnone">${tr('Questa telemetria non ha la posizione GPS: la mappa non è disponibile')}</text>`;
  const P=dashFit(d.xy,W,H,dashPad(W,H)),n=P.length;let m=`<path d="${dPath(P)}Z" class="dbed"/><path d="${dPath(P)}Z" class="dline"/>`;
  const C=X?X.C:d.cor.map(c=>({...c,dt:0,at:c.apex/(n-1)})),max=X?Math.max(.02,...C.map(c=>Math.abs(c.dt))):1,at=x=>Math.max(0,Math.min(n-1,Math.round(x*(n-1))));
  if(X)for(const c of C)if(Math.abs(c.dt)>.005)m+=`<path d="${dPath(P,at(c.d0/X.len),at(c.d1/X.len))}" class="${c.dt>0?'dbad':'dgood'}" style="opacity:${(.45+.55*Math.min(1,Math.abs(c.dt)/max)).toFixed(2)}"/>`;
  const cx=P.reduce((s,q)=>s+q[0],0)/n,cy=P.reduce((s,q)=>s+q[1],0)/n,out=p=>{const x=p[0]-cx,y=p[1]-cy,L=Math.hypot(x,y)||1;return [x/L,y/L];},s0=P[0],placed=[[s0[0]-14,s0[1]-14,s0[0]+14,s0[1]+14]];
  // the corners that weigh most choose their place first; where there is no room the small ones stay without a label
  for(const c of [...C].sort((a,b)=>Math.abs(b.dt)-Math.abs(a.dt)||a.k-b.k)){const p=P[at(X?c.dApex/X.len:c.at)],top=X&&c===X.top,s=dashSpot(P,placed,p,out(p),top?78:58,top?46:36,W,H);if(!s)continue;
    m+=`<g class="dcor${top?' top':''}"${X?` role="button" tabindex="0" data-k="${c.k}"`:''}><circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${top?5:3}"/><rect x="${(s[0]-34).toFixed(1)}" y="${(s[1]-22).toFixed(1)}" width="68" height="44" rx="4"/><text x="${s[0].toFixed(1)}" y="${(s[1]-(top?5:3)).toFixed(1)}">T${c.k}</text><text x="${s[0].toFixed(1)}" y="${(s[1]+(top?17:14)).toFixed(1)}" class="${!X?'':c.dt>.005?'bad':c.dt<-.005?'good':'mid'}">${X?dashSay(c.dt):Math.round(c.vMin)}</text></g>`;}
  const q=P[Math.min(4,n-1)],a=Math.atan2(q[1]-s0[1],q[0]-s0[0])+Math.PI/2;return m+`<line class="dstart" x1="${s0[0]-Math.cos(a)*12}" y1="${s0[1]-Math.sin(a)*12}" x2="${s0[0]+Math.cos(a)*12}" y2="${s0[1]+Math.sin(a)*12}"/>`;}
// track facts measured on the best lap, in one sentence
function dashFacts(S,d){const step=5;let run=0,best=0,full=0;const th=d.thr,br=d.brk;for(let i=0;i<th.length;i++){if(th[i]>95&&!(br&&br[i]>5)){run+=step;full+=step;best=Math.max(best,run);}else run=0;}
  return `${numIt((S.trackLen||0)/1000,3)} km, ${d.cor.length} curve, ${d.cor.filter(c=>c.brake!=null).length} con frenata. In pieno per il ${Math.round(full/((th.length||1)*step)*100)}% del giro, il tratto più lungo è di ${Math.round(best)} m.`;}
// the four tyres around the car, as seen from above: outer, centre, inner on the left side, the other way on the right
const DTY={FL:'Ant. sinistra',FR:'Ant. destra',RL:'Post. sinistra',RR:'Post. destra'};
function dashTyres(d){const w=d.st.w,lo=+cfg().tmin||75,hi=+cfg().tmax||95,odd=W.filter(k=>w[k].carc<lo||w[k].carc>hi),bm=+cfg().bmax||600;
  const tyre=k=>{const t=w[k],o=k[1]==='L'?[t.O,t.C,t.I]:[t.I,t.C,t.O];return `<div class="dty"><h4>${DTY[k]}</h4><b class="${t.carc<lo?'cold':t.carc>hi?'hot':Number.isFinite(t.carc)?'ok':''}">${fx(t.carc,0)}°</b><div class="dtb" title="Superficie, da sinistra a destra">${o.map(v=>`<i style="--c:${dTc(v)}">${fx(v,0)}</i>`).join('')}</div>
    <span>${fx(t.p,0)} kPa</span><span>usura ${fx(t.wear,2)}%</span><span${t.bMax>bm?' class="warm"':''}>freno ${fx(t.bMax,0)}°</span></div>`;};
  return `<div class="panel-h"><h3>Gomme</h3><span class="muted small">${!Number.isFinite(w.FL.carc)?'':odd.length?odd.map(k=>`${DTY[k].toLowerCase()} ${w[k].carc<lo?'fredda':'calda'}`).join(', '):'tutte nella finestra'}</span></div>
    <div class="dtys">${tyre('FL')}${carTopSVG({cls:'dtcar',model:d.car,wheelFill:k=>carTopBands(k,w[k].I,w[k].C,w[k].O,dTc)})}${tyre('FR')}${tyre('RL')}${tyre('RR')}</div>`;}
// pace against the best lap, sector by sector
function dashPace(S,d){const B=d.B,P=proPace(S),R=proRef(S),good=d.L.filter(l=>l.type==='lanciato'&&!l.invalid&&l.time<=B.time*1.07),sc=good.map(l=>twLapSectors(S,l)).filter(Boolean),big=(v,t)=>`<div><b>${v}</b><span>${t}</span></div>`;
  const ideal=d.best3?d.best3.reduce((a,b)=>a+b,0):null;
  return `<div class="dnum">${big(fmtLap(P.t),P.n===1?'passo, un giro buono':`passo, ${P.n} giri buoni`)}${big(fmtLap(B.time),`miglior giro, il ${B.num}`)}${R&&R.k!=='best'?big(`<i class="${P.t-R.t>.05?'bad':'good'}">${dashSay(P.t-R.t)}</i>`,`${R.k==='ref'?'dal riferimento':'dal tuo record qui'}, ${fmtLap(R.t)}`):''}</div>
    ${d.bsec&&sc.length?`<table class="dsec"><thead><tr><th>Settore</th><th>Giro ${B.num}</th><th>Passo</th><th>Persi</th></tr></thead><tbody>${[0,1,2].map(k=>{const m=median(sc.map(s=>s[k])),v=m-d.bsec[k];return `<tr><td>${k+1}</td><td>${numIt(d.bsec[k],3)}</td><td>${numIt(m,3)}</td><td class="${v>5e-4?'bad':v<-5e-4?'good':''}">${dashSay(Math.abs(v)<5e-4?0:v)}</td></tr>`;}).join('')}</tbody></table>`:''}
    ${ideal&&B.time-ideal>5e-4?`<p>Con i tuoi settori migliori insieme: <b>${fmtLap(ideal)}</b>, ${numIt(B.time-ideal,3)} s in meno.</p>`:''}`;}
function dashHTML(S){const d=dashData(S);if(!d)return '';const X=dashLoss(S);
  return `<div class="dash"><div class="panel dmap"><div class="panel-h"><h3>${X?'Dove perdi e dove guadagni':'Il circuito'}</h3><span class="muted small">${X?`giro ${X.B.num} contro il ${X.A.num}${X.SR===S?X.A===S.best?', il tuo migliore':'':' di riferimento'}`:'con un secondo giro completo vedi dove perdi tempo'}</span></div>
     <svg id="dashMap" preserveAspectRatio="xMidYMid meet"></svg><p class="dfacts">${dashFacts(S,d)}</p></div>
   <div class="dside"><div class="panel dpace">${dashPace(S,d)}</div><div class="panel dcar">${dashTyres(d)}</div></div></div>`;}
function dashDraw(S){const d=dashData(S),m=$('#dashMap');if(!m)return;const r=m.getBoundingClientRect(),W=Math.max(300,Math.round(r.width)),H=Math.max(260,Math.round(r.height));m.setAttribute('viewBox',`0 0 ${W} ${H}`);m.innerHTML=dashMap(d,dashLoss(S),W,H);
  m.querySelectorAll('.dcor[data-k]').forEach(g=>{g.setAttribute('aria-label',`Curva ${g.dataset.k}, ${g.querySelector('text:last-child').textContent} secondi: apri in Telemetria`);g.onclick=()=>dashOpen(S,+g.dataset.k);g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();dashOpen(S,+g.dataset.k);}};});}
(function(){const rs=RENDER.stint;RENDER.stint=()=>{rs();const S=active()?.S;const body=$('#stBody');if(!S||!body||!S.best||S.sample&&!S.best)return;
  try{body.insertAdjacentHTML('afterbegin',dashHTML(S));dashDraw(S);
    // the top speed joins the key numbers of the details
    const v=dashData(S)?.st?.vmax,kp=$('#stBody .kpis');if(kp&&Number.isFinite(v)&&!kp.querySelector('.pvmax'))kp.insertAdjacentHTML('beforeend',`<div class="kpi pvmax"><div class="l">Velocità max</div><div class="v">${fx(v,0)} <small>km/h</small></div><div class="s">Giro ${S.best.num}</div></div>`);}catch(e){console.error(e);}};})();
window.addEventListener('resize',()=>{if(curView()==='stint'&&$('#dashMap')){const S=active()?.S;if(S)dashDraw(S);}});
