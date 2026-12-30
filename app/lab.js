// ================= LABORATORIO (2.33): Confronto · Assetto · Fonti =================
// The approved workstation (Data-Engineer-Monza): two lap selectors, the named corners with their delta, the map (the
// whole track + the corner enlarged), four synchronised graphs, the reading of the section on the right.
// One convention in the whole app: A = reference (silver, dashed), B = the lap you analyse (gold #EDC37C, solid),
// Δ = B − A, + = B loses. The laps are shared with Telemetria: TW.SA/TW.a hold B and TW.SB/TW.b hold A (historical names,
// see ui35.js) — labA()/labB() are the only place that converts. Corner, wheel, mode, cursor and view: LS 'lab:focus'.
// Corners: detected on A (detectCorners), chicanes joined; names from LAB_NAMES for the tracks checked on real laps,
// otherwise «Curva n». You can rename, move, add and restore them, with notes (LS 'lab:cp:<track>').
const LAB={tab:0,mode:0,z:0,wh:0,d:null,lock:false,view:null,rot:0,follow:false,range:null,play:null,edit:false,ask:null,cps:null};
const LAB_MODES=['Pedali','Traiettoria','Sospensioni','Ammortizzatori','Elettronica','Altezze','Bilanciamento'];
const LAB_W=['FL','FR','RL','RR'],LAB_WN=['Ant. sx','Ant. dx','Post. sx','Post. dx'];
const LAB_NAMES={monza:[[.166,'Prima variante'],[.377,'Roggia'],[.44,'Lesmo 1'],[.493,'Lesmo 2'],[.692,'Ascari'],[.895,'Parabolica']]};
const LAB_C={a:'#D8E2EE',b:'#EDC37C',g:'#70DBB1',grid:'#24221f',mono:'"JetBrains Mono",Consolas,"Liberation Mono",monospace',sans:'"Titillium Web","Segoe UI",Arial,sans-serif'};
const labF=(x,n=1)=>Number.isFinite(x)?Number(x).toFixed(n).replace('.',','):'—';
const labSg=(x,n=3)=>{if(!Number.isFinite(x))return '—';const r=+x.toFixed(n);return (r>0?'+':r<0?'−':'±')+labF(Math.abs(r),n);};
const labCl=x=>!Number.isFinite(x)?'mut':x>.0005?'bad':x<-.0005?'good':'mut';
const labTm=t=>Number.isFinite(t)?(typeof fmtLap==='function'?fmtLap(t).replace('.',','):labF(t,3)):'—';
const labCap=(x,a,b)=>Math.min(b,Math.max(a,x));
function labSave(){LS.set('lab:focus',{tab:LAB.tab,mode:LAB.mode,z:LAB.z,wh:LAB.wh,d:LAB.d,rot:LAB.rot,follow:LAB.follow,trk:LAB.trk,
  A:TW.SB&&TW.b!=null?TW.SB.id+'|'+TW.b:null,B:TW.SA&&TW.a!=null?TW.SA.id+'|'+TW.a:null,at:Date.now()});}
(function(){const f=LS.get('lab:focus',null);if(f)Object.assign(LAB,{tab:f.tab||0,mode:f.mode||0,z:f.z||0,wh:f.wh||0,d:f.d??null,rot:f.rot||0,follow:!!f.follow,trk:f.trk||null,saved:f});})();
const labA=()=>{const S=TW.SB,l=S?.laps.find(x=>x.i===TW.b);return S&&l?{S,l}:null;};
const labB=()=>{const S=TW.SA,l=S?.laps.find(x=>x.i===TW.a);return S&&l?{S,l}:null;};
const labTrk=S=>(typeof srcTrack==='function'?srcTrack(S?.meta?.venue):'')||norm(S?.meta?.venue||'pista');
const labLapName=(S,l)=>`Giro ${l.num}${S.best&&S.best.i===l.i?' ★':''}`;

// ---------- laps: the sessions of the same track, A and B picked as in Telemetria ----------
function labPick(){const SS=twSessions();if(!SS.length)return false;const act=active()?.S;const f=LAB.saved;LAB.saved=null;
  const get=v=>{if(!v)return null;const [id,i]=v.split('|');const S=byId(id);const l=S?.laps.find(x=>x.i===+i&&x.complete);return S&&l&&SS.includes(S)?{S,l}:null;};
  if(f&&(!TW.SA||!SS.includes(TW.SA))){const a=get(f.A),b=get(f.B);if(b){TW.SA=b.S;TW.a=b.l.i;}if(a){TW.SB=a.S;TW.b=a.l.i;}}
  if(!TW.SA||!SS.includes(TW.SA))twPair(SS.includes(act)?act:SS[SS.length-1]);   // A = the best lap, B = the next one
  if(!TW.SB||!SS.includes(TW.SB)||TW.b==null){const l=TW.SA.laps.find(l=>l.i===TW.a&&l.complete);twPair(TW.SA,l);if(!TW.SB){TW.SB=TW.SA;TW.b=TW.a;}}
  return true;}
function labOpts(other){const A=labA(),B=labB(),ven=norm((B||A).S.meta?.venue||'');
  const SS=twSessions().filter(S=>!ven||norm(S.meta?.venue||'')===ven);
  return SS.map(S=>`<optgroup label="${esc(S.label||S.name)}">${S.laps.filter(l=>l.complete).map(l=>{const v=S.id+'|'+l.i;return `<option value="${esc(v)}" ${v===other?'disabled':''}>${labLapName(S,l)}${l.invalid?' · non valido':''}</option>`;}).join('')}</optgroup>`).join('');}

// ---------- corners (checkpoints) ----------
function labAuto(S,lap){const g=lapGrid(S,lap,2),L=g.len,cs=detectCorners(g);if(!cs.length)return [];
  const grp=[];for(const c of cs){const last=grp[grp.length-1];if(last&&c.dApex-last[last.length-1].dApex<280)last.push(c);else grp.push([c]);}
  const names=LAB_NAMES[labTrk(S)]||null;const used=new Set();
  const Z=grp.map((G,k)=>{const a0=G[0].dApex,a1=G[G.length-1].dApex,br=G.map(c=>c.brake).filter(Number.isFinite);
    let s=Math.min(br.length?Math.min(...br):a0-120,a0-120)-40,h=Math.max(a1+180,Number.isFinite(G[G.length-1].fullThr)?G[G.length-1].fullThr+150:a1+180);
    const fr=((a0+a1)/2)/L;let n=null;if(names){let best=null;names.forEach(([q,nm],j)=>{const e=Math.abs(q-fr);if(e<0.035&&!used.has(j)&&(!best||e<best.e))best={e,j,nm};});if(best){used.add(best.j);n=best.nm;}}
    return {n,s:Math.max(0,s),h:Math.min(L-2,h),apex:G.map(c=>c.dApex),k};});
  for(let i=1;i<Z.length;i++)if(Z[i].s<Z[i-1].h){const m=(Z[i-1].apex[Z[i-1].apex.length-1]+Z[i].apex[0])/2;Z[i-1].h=Math.min(Z[i-1].h,m);Z[i].s=Math.max(Z[i].s,m);}
  let c=0;Z.forEach(z=>{z.s=Math.round(z.s/10)*10;z.h=Math.round(z.h/10)*10;if(!z.n)z.n='Curva '+(++c);else c++;});
  return Z.filter(z=>z.h-z.s>=80);}
// the checkpoints of a track: yours (renamed, moved, added, with notes) or the detected ones. Kept as fractions of the lap
function labZones(S,lap){const key='lab:cp:'+labTrk(S),L=lapGrid(S,lap,2).len,own=LS.get(key,null);
  if(own&&own.length)return own.map(z=>({n:z.n,s:Math.round(z.fs*L/2)*2,h:Math.round(z.fh*L/2)*2,note:z.note||'',own:true}));
  return labAuto(S,lap).map(z=>({...z,note:''}));}
function labZonesSave(S,lap,Z){const L=lapGrid(S,lap,2).len;LS.set('lab:cp:'+labTrk(S),Z.map(z=>({n:z.n,fs:z.s/L,fh:z.h/L,note:z.note||''})));LAB.cps=null;}

// ---------- the data of the two laps ----------
function labData(){const A=labA(),B=labB();if(!A||!B)return null;const key=[A.S.id,A.l.i,B.S.id,B.l.i].join('|');
  if(LAB.D&&LAB.D.key===key)return LAB.D;
  const gA=lapGrid(A.S,A.l,2),gB=lapGrid(B.S,B.l,2,gA.len);const Z=labZones(A.S,A.l);
  const geo=typeof geoAlign==='function'?geoAlign(gA,gB):null;
  // track centre and width from A: Path Lateral (+ = right of the centre) and Track Edge; otherwise A's line, 12 m indicative
  let C=null,wid=null,band='indicativa';if(geo?.A){const n=gA.n,X=geo.A.x,Y=geo.A.y,cx=new Float32Array(n),cy=new Float32Array(n);const PL=gA.get('Path Lateral'),TE=gA.get('Track Edge');
    for(let i=0;i<n;i++){const j0=Math.max(0,i-3),j1=Math.min(n-1,i+3),dx=X[j1]-X[j0],dy=Y[j1]-Y[j0],d=Math.hypot(dx,dy)||1;const pl=PL?PL[i]:0;cx[i]=X[i]+(Number.isFinite(pl)?pl:0)*(-dy/d);cy[i]=Y[i]+(Number.isFinite(pl)?pl:0)*(dx/d);}
    C={x:smooth(cx,9),y:smooth(cy,9)};if(PL&&TE){wid=2*median(Array.from(TE,Math.abs).filter(x=>x>2&&x<30));band='misurata';}if(!Number.isFinite(wid))wid=12;}
  LAB.D={key,A,B,gA,gB,Z,geo,C,wid,band,n:gA.n,len:gA.len};try{labLcSave(LAB.D);}catch(e){}return LAB.D;}
// for the Muretto's lift-and-coast: each zone's braking point (lap fraction) and approach speed (the top speed in the
// 500 m before it) on A, and the fuel used per second at full throttle when the file has a fuel level (LS 'lc:<track>')
function labLcSave(D){const g=D.gA,V=g.get('Ground Speed')||g.get('Speed');if(!V||!D.Z?.length)return;const k=/^m\/s|^ms/i.test(D.A.S.ch[g.get('Ground Speed')?'Ground Speed':'Speed']?.u||'')?3.6:1;
  const z=D.Z.map(Z=>{const i1=labCap(Math.round(Z.s/2),0,g.n-1),i0=Math.max(0,i1-250);let v=0;for(let i=i0;i<=i1;i++)if(V[i]>v)v=V[i];return {n:Z.n,at:Z.s/D.len,v:v*k};}).filter(x=>x.v>0);
  const fk=Object.keys(D.A.S.ch||{}).find(n=>/^fuel( level| remaining)?$/i.test(n)),F=fk?g.get(fk):null,T=g.get('Throttle Pos')||g.get('Throttle');let q=NaN;
  if(F&&T){const r=[];for(let i=5;i<g.n;i+=5){const dt=g.t[i]-g.t[i-5];if(dt>0&&T[i]>95&&T[i-5]>95){const d=(F[i-5]-F[i])/dt;if(d>0&&d<1)r.push(d);}}if(r.length>20)q=median(r);}
  LS.set('lc:'+labTrk(D.A.S),{z,q,u:fk?(D.A.S.ch[fk].u||'L'):'',at:Date.now()});}
const labIdx=(D,d)=>labCap(Math.round(d/2),0,D.n-1);
function labLt(g,d){const x=d/2,i=Math.floor(x),a=x-i;if(i>=g.n-1)return g.t[g.n-1];if(i<0)return g.t[0];return g.t[i]+(g.t[i+1]-g.t[i])*a;}
function labAt(g,name,d){const v=labArr(g,name);if(!v)return NaN;const x=d/2,i=Math.floor(x),a=x-i;if(i>=g.n-1)return v[g.n-1];if(i<0)return v[0];return v[i]+(v[i+1]-v[i])*a;}
// a channel on the grid in the units shown (angles in degrees when the file has radians, loads in kN)
function labK(S,name){const m=typeof twMeta==='function'?twMeta(name):[name,'',2];let k=m[3]||1;if(typeof R2D!=='undefined'&&k===R2D&&!/^rad/.test(S.ch[name]?.u||''))k=1;return k;}
function labArr(g,name){const key='lab:'+name;if(g._c[key]!==undefined)return g._c[key];let o=null;
  if(name==='@meanF'||name==='@meanR'){
    const a=labArr(g,'Ride Height '+(name==='@meanF'?'FL':'RL')),b=labArr(g,'Ride Height '+(name==='@meanF'?'FR':'RR'));
    if(a&&b)o=Float32Array.from(a,(x,i)=>(x+b[i])/2);
  }else if(name==='@front'||name==='@rear'){const s=name==='@front'?['FL','FR']:['RL','RR'];const one=g.get(name==='@front'?'Front Ride Height':'Rear Ride Height');
    if(one)o=one;else{const a=g.get('Ride Height '+s[0]),b=g.get('Ride Height '+s[1]);if(a&&b)o=Float32Array.from(a,(x,i)=>(x+b[i])/2);}}
  else{const a=g.S.deadCh?.[name]?null:g.get(name);if(a){const k=labK(g.S,name);o=k!==1?Float32Array.from(a,x=>x*k):a;}}
  g._c[key]=o;return o;}
// the samples as recorded inside [d0,d1] of the lap (distance on A's length): for peaks and events, never resampled
function labNat(S,lap,name,refLen,d0,d1){const key=['nat',lap.i,name,refLen,d0,d1].join(':');if(S.cache.has(key))return S.cache.get(key);
  let c=S.ch[name],k=1,derive=null;
  if(/^@vel (\w\w)$/.test(name)){const w=name.slice(5);const dv=S.ch['Damper Vel '+w];if(dv&&!S.deadCh?.['Damper Vel '+w]){c=dv;}else{c=S.ch['Susp Pos '+w];derive=c&&c.f>=50;if(!derive)c=null;}}
  if(name==='@meanF'||name==='@meanR'){
    const a=labArr(g,'Ride Height '+(name==='@meanF'?'FL':'RL')),b=labArr(g,'Ride Height '+(name==='@meanF'?'FR':'RR'));
    if(a&&b)o=Float32Array.from(a,(x,i)=>(x+b[i])/2);
  }else if(name==='@front'||name==='@rear'){c=S.ch[name==='@front'?'Front Ride Height':'Rear Ride Height'];}
  if(!c){S.cache.set(key,null);return null;}if(!derive)k=labK(S,name);
  const tr=lapTrace(S,lap),sc=tr.len/refLen,tt=timeAtDist(tr,[d0*sc,d1*sc]);const i0=Math.max(0,Math.ceil((lap.t0+tt[0])*c.f)),i1=Math.min(c.v.length-1,Math.floor((lap.t0+tt[1])*c.f));
  const D=[],V=[];let j=0;const ts=tr.t,ds=tr.d;
  for(let i=i0;i<=i1;i++){const t=i/c.f-lap.t0;while(j<ts.length-2&&ts[j+1]<t)j++;const a=(t-ts[j])/((ts[j+1]-ts[j])||1);const own=ds[j]+(ds[j+1]-ds[j])*labCap(a,0,1);
    let v;if(derive){if(i<3||i>c.v.length-4)continue;const x=c.v;v=(-3*x[i-3]-2*x[i-2]-x[i-1]+x[i+1]+2*x[i+2]+3*x[i+3])/28*c.f;}else v=c.v[i]*k;
    D.push(own/sc);V.push(v);}
  const r={d:D,v:V,f:c.f,src:derive?'derivato':c.from?'DuckDB · '+(c.src||'misurato'):(c.src||'misurato')};S.cache.set(key,r);return r;}
const labRange=a=>{let lo=Infinity,hi=-Infinity;for(const x of a)if(Number.isFinite(x)){if(x<lo)lo=x;if(x>hi)hi=x;}return [lo,hi];};
const labP95=a=>{const b=a.filter(Number.isFinite).map(Math.abs).sort((x,y)=>x-y);return b.length?b[Math.min(b.length-1,Math.floor(b.length*0.95))]:NaN;};
// the numbers of one lap in one section (on A's length): time, minimum, braking, throttle, exit, mechanics, electronics
function labMet(S,lap,z,refLen){const key=['labm',lap.i,z.s,z.h,refLen].join(':');if(S.cache.has(key))return S.cache.get(key);
  const g=lapGrid(S,lap,2,refLen),i0=Math.round(z.s/2),i1=Math.min(g.n-1,Math.round(z.h/2)),v=labArr(g,'Ground Speed'),br=labArr(g,'Brake Pos'),th=labArr(g,'Throttle Pos');
  let im=i0;for(let i=i0;i<=i1;i++)if(v[i]<v[im])im=i;
  // first braking ≥ 8% held 60 ms before the minimum; first throttle ≥ 95% held 100 ms after it
  const held=(i,test,sec,dir)=>{let t0=g.t[i];for(let j=i;dir>0?j<=i1:j>=i0;j+=dir){if(!test(j))return false;if(Math.abs(g.t[j]-t0)>=sec)return true;}return false;};
  let brk=null;if(br){for(let i=i0;i<=im;i++)if(br[i]>=8&&held(i,j=>br[j]>=8,0.06,1)){brk=i*2;break;}}
  let gas=null;if(th){for(let i=im;i<=i1;i++)if(th[i]>=95&&held(i,j=>th[j]>=95,0.1,1)){gas=i*2;break;}}
  let brkEnd=null;if(br&&brk!=null){for(let i=Math.round(brk/2);i<=im;i++)if(br[i]>=8)brkEnd=i*2;}
  const ab=(name,f)=>{const a=labArr(g,name);if(!a)return NaN;let m=-Infinity;for(let i=i0;i<=i1;i++){const x=f?f(a[i]):a[i];if(Number.isFinite(x)&&x>m)m=x;}return m===-Infinity?NaN:m;};
  const comp=typeof lapComp==='function'?lapComp(S,lap):{};const t0=lap.t0+g.t[i0];
  const at=n=>S.ch[n]?sampleAt(S.ch[n],t0):NaN;const W=LAB_W.map(w=>at('Tyre Wear '+w)).filter(Number.isFinite);
  const m={dt:g.t[i1]-g.t[i0],vmin:v[im],apex:im*2,brk,brkEnd,gas,ve:v[i1],steer:ab('Steering',Math.abs),yaw:ab('Local Rotation Y',Math.abs),lat:ab('G Force Lat',Math.abs),
    fuel:at('Fuel Level'),wear:W.length?W.reduce((a,b)=>a+b,0)/W.length:NaN,comp};
  // mechanics on the samples as recorded
  const nat=n=>labNat(S,lap,n,refLen,z.s,z.h);
  m.p=LAB_W.map(w=>{const r=nat('Susp Pos '+w);if(!r||!r.v.length)return NaN;const [lo,hi]=labRange(r.v);return hi-lo;});
  m.load=LAB_W.map(w=>{const r=nat('Tyre Load '+w);return r&&r.v.length?labRange(r.v)[0]:NaN;});
  m.d95=LAB_W.map(w=>{const r=nat('@vel '+w);return r&&r.v.length?labP95(r.v):NaN;});m.maxD=LAB_W.map(w=>{const r=nat('@vel '+w);return r&&r.v.length?Math.max(...r.v.map(Math.abs)):NaN;});
  const zv=nat('G Force Vert');if(zv&&zv.v.length){let k=0;zv.v.forEach((x,i)=>{if(x>zv.v[k])k=i;});m.heave=zv.v[k];m.heaveD=zv.d[k];}else{m.heave=NaN;m.heaveD=null;}
  const tc=nat('TC Active');if(tc&&tc.v.length){m.tcs=tc.v.filter(x=>x>0.5).length/tc.f;}else m.tcs=NaN;
  const lv=nat('TC Level');m.tcl=lv&&lv.v.length?labRange(lv.v):null;
  m.cut=S.ch['TC Cut']?sampleStep(S.ch['TC Cut'],t0):NaN;m.slip=S.ch['TC Slip']?sampleStep(S.ch['TC Slip'],t0):NaN;
  m.ride=['@front','@rear'].map(n=>{const a=labArr(g,n);if(!a)return NaN;let lo=Infinity;for(let i=i0;i<=i1;i++)if(a[i]<lo)lo=a[i];return lo;});
  m.third=['Front 3rd Pos','Rear 3rd Pos'].map(n=>{const r=nat(n);if(!r||!r.v.length)return NaN;const [lo,hi]=labRange(r.v);return hi-lo;});
  S.cache.set(key,m);return m;}
// local delta: B − A since the start of the section, + = B loses
const labDl=(D,z,d)=>(labLt(D.gB,d)-labLt(D.gA,d))-(labLt(D.gB,z.s)-labLt(D.gA,z.s));
// phases of the section from A: entry (to the end of braking), centre (to the first full throttle), exit, then the straight
function labPhases(D,z,mA,zi){const e=mA.brkEnd??mA.apex,gs=mA.gas??Math.min(z.h,mA.apex+60);const nx=D.Z[zi+1]?.s??D.len;
  const P=[['Ingresso',z.s,Math.max(z.s+2,e)],['Centro',Math.max(z.s+2,e),Math.max(e+2,gs)],['Uscita',Math.max(e+2,gs),z.h],['Rettilineo',z.h,Math.max(z.h+2,Math.min(nx,D.len-2))]];
  return P.map(([n,a,b])=>{const tA=labLt(D.gA,b)-labLt(D.gA,a),tB=labLt(D.gB,b)-labLt(D.gB,a);return {n,a,b,tA,tB,d:tB-tA};});}

// ---------- the page ----------
function labHead(D){const S=(D?.B||D?.A)?.S,m=S?.meta||{},src=S&&typeof srcOf==='function'?srcOf(S):null;const nSrc=src?2:1;
  const car=archiveCar(typeof proCarOf==='function'&&S?proCarOf(S):(m.car||''));const ses=[m.session,m.date,m.time?.slice(0,5)].filter(Boolean).join(' · ');
  return `<div class="labhd"><div class="labtn"><b>${esc(archiveTrack(m.venue))}</b><small>${esc([car,ses].filter(Boolean).join('  ·  '))}</small></div>
  <nav class="labtabs" role="tablist">${['Guida','Assetto',`Fonti <span class="mut">· ${nSrc}</span>`,'Vettura 3D'].map((t,i)=>`<button type="button" role="tab" data-tab="${i}" class="${(LAB.garage?3:LAB.tab)===i?'on':''}" aria-selected="${(LAB.garage?3:LAB.tab)===i}">${t}</button>`).join('')}</nav></div>`;}
RENDER.lab=()=>{const el=$("#labBody");if(!el)return;labStop();garageDispose();LAB.D=null;LAB_C.a=tok('lapB');LAB_C.b=tok('lapA');
  if(!labPick()){el.innerHTML=`<div class="labhd"><div class="labtn"><b>Confronto curve</b><small>Guida · Assetto · Vettura 3D · Fonti</small></div></div><div class="panel labempty"><div class="empty">${tr('Carica una telemetria (.ld o .duckdb) con almeno due giri completi: qui confronti curva per curva, assetto e fonti')}</div></div>`;return;}
  const D=labData();
  if(D){
    const trk=labTrk(D.A.S);if(LAB.trk!==trk){LAB.trk=trk;LAB.z=0;LAB.d=null;LAB.view=null;LAB.range=null;}
    LAB.z=labCap(LAB.z,0,Math.max(0,D.Z.length-1));
  }
  if(D&&LAB.tab===2){LAB.garage=false;el.innerHTML=labHead(D)+`<section class="labsrc" id="labSrc">${labSrcHTML(D)}</section>`;labBindHead(el);labSrcBind(D);return;}
  if(!D||!D.Z.length){el.innerHTML=labHead(D)+`<div class="panel labempty"><div class="empty">${tr('Nessuna curva riconosciuta nel giro A: serve un giro completo con velocità e freno')}</div></div>`;labBindHead(el);return;}
  if(LAB.tab===1&&LAB.mode<2)LAB.mode=2;if(LAB.tab===0&&LAB.mode>=2)LAB.mode=0;

  el.innerHTML=labHead(D)+`<div class="labwork${LAB.garage?' hasGarage':''}">
  <div class="panel labsel"><div class="labpick"><span class="labab">A</span><select id="labA" aria-label="Giro A, riferimento"></select><div id="labAT"></div></div>
    <button type="button" id="labSwap" class="labswap" title="Scambia A e B" aria-label="Scambia A e B">⇄</button>
    <div class="labpick"><span class="labab rb">B</span><select id="labB" aria-label="Giro B, analizzato"></select><div id="labBT"></div></div>
    <div class="labkpi" id="labTot"></div><div class="labkpi" id="labLoc"></div></div>
  <div class="labchips" id="labZ" role="listbox" aria-label="Curve"></div>
  <div class="labdesk"><div class="lableft">
    <section class="panel labmap" id="labMapP"><div class="labbar"><h2 id="labBend"></h2><div class="lablg"><span>A · <b id="labLA"></b></span><span>B · <b id="labLB"></b></span></div>
      <div class="labtools"><button type="button" id="labZm" class="sym" aria-label="Riduci la mappa">−</button><button type="button" id="labZp" class="sym" aria-label="Ingrandisci la mappa">+</button><button type="button" id="labRot" title="Ruota la mappa di 90°">Ruota</button><button type="button" id="labCen">Centra</button><button type="button" id="labRes">Ripristina</button><button type="button" id="labFol" title="Mappa e grafici mostrano lo stesso tratto: lo zoom di uno cambia l'altro">Segui</button>${LAB.garage?garageSelect():''}<button type="button" id="labFs" class="sym" title="Schermo intero" aria-label="Schermo intero">⛶</button></div></div>
      <div class="labmb"><div class="labdraw labmini"><canvas id="labOv" aria-label="Delta di ogni curva. Rosso per il tempo perso, verde per il tempo guadagnato da B." title="Rosso = B perde. Verde = B guadagna. Clicca sulla curva per aprirla."></canvas></div><div class="labdraw">${LAB.garage?garageHTML():''}<canvas id="labTr" tabindex="0" aria-label="Traiettorie a confronto: trascina per spostare, rotella per ingrandire, clic per fissare il punto"></canvas></div></div>
      <div class="labmf"><b id="labMeter"></b><span id="labGap"></span><span class="labrp"><button type="button" id="labPlay" class="labbtn">Replay</button><select id="labSpd" aria-label="Velocità del replay" hidden><option value="0.5">0,5×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option></select></span><span class="labhint">Trascina per spostare · Clic per fissare<span class="hideSm"> · Rotella per zoom</span></span></div></section>
    <section class="panel labplot"><div class="labbar"><h2>Telemetria</h2><div id="labSets" class="labtools"></div></div><div class="labdraw"><canvas id="labCh" tabindex="0" aria-label="Grafici sincronizzati per distanza: frecce per il cursore, clic su un picco per andarci"></canvas></div></section>
  </div><aside class="panel labside" id="labSide"></aside></div>
  <div class="labfoot" id="labFoot"></div></div>`;
  labBindHead(el);labBind(D);labFit();if(LAB.garage)garageBind();labUpdate();};
// the workstation fills the window under the menus: map and graphs share what is left, no page scroll
function labFit(){const w=$('#v-lab .labwork');if(!w)return;const top=w.getBoundingClientRect().top+window.scrollY,pb=parseFloat(getComputedStyle($('main')).paddingBottom)||0,h=Math.max(460,Math.floor(innerHeight-top-pb-1))+'px';if(w.style.height!==h)w.style.height=h;}
window.addEventListener('resize',()=>{if(typeof curView==='function'&&curView()==='lab'&&LAB.tab<2)labFit();});
function labBindHead(el){el.querySelectorAll('.labtabs [data-tab]').forEach(b=>b.onclick=()=>{LAB.garage=b.dataset.tab==='3';LAB.tab=LAB.garage?1:+b.dataset.tab;if(LAB.garage){LAB.mode=5;LAB.edit=false;LAB.ask=null;LAB.cf=null;}if(LAB.tab===1&&LAB.mode<2)LAB.mode=2;if(LAB.tab===0&&LAB.mode>=2)LAB.mode=0;labSave();RENDER.lab();});}
function labZ(){const D=labData();return D?D.Z[LAB.z]:null;}
function labUpdate(){const D=labData();if(!D)return;const z=labZ(),A=D.A,B=D.B;
  const va=A.S.id+'|'+A.l.i,vb=B.S.id+'|'+B.l.i;$('#labA').innerHTML=labOpts(vb);$('#labA').value=va;$('#labB').innerHTML=labOpts(va);$('#labB').value=vb;
  const mA=labMet(A.S,A.l,z,D.len),mB=labMet(B.S,B.l,z,D.len);
  const sub=m=>`${labF(m.fuel,1)} L &nbsp;·&nbsp; usura ${labF(m.wear,1)}%`;
  $('#labAT').innerHTML=`<div class="labti">${labTm(A.l.time)}</div><span class="labsub">${sub(mA)}</span>`;$('#labBT').innerHTML=`<div class="labti">${labTm(B.l.time)}</div><span class="labsub">${sub(mB)}</span>`;
  const tot=B.l.time-A.l.time,loc=mB.dt-mA.dt;
  $('#labTot').title='B − A in secondi. Un valore positivo indica tempo perso da B.';
  if(A.S===B.S&&A.l===B.l){$('#labTot').title='Seleziona un secondo giro per il confronto.';}
  $('#labTot').innerHTML=`<div class="ey">Δ giro · B − A</div><div class="labnum ${labCl(tot)}">${labSg(tot)} s</div>`;
  $('#labLoc').innerHTML=`<div class="ey">Δ ${esc(z.n)}</div><div class="labnum ${labCl(loc)}">${labSg(loc)} s</div>`;
  $('#labZ').innerHTML=D.Z.map((q,j)=>{const a=labMet(A.S,A.l,q,D.len),b=labMet(B.S,B.l,q,D.len),v=b.dt-a.dt;return `<button type="button" role="option" class="${j===LAB.z?'on':''}" aria-selected="${j===LAB.z}" data-z="${j}" title="${esc(q.n)} · ${q.s}–${q.h} m${q.note?' · '+esc(q.note):''}"><span>${esc(q.n)}</span><span class="mono ${labCl(v)}">${labSg(v)}<small> s</small></span></button>`;}).join('')+
    `<button type="button" class="labcpb" id="labCp" title="Rinomina, sposta, aggiungi o ripristina le curve di questa pista">Curve…</button>`;
  $('#labZ').querySelectorAll('[data-z]').forEach(b=>b.onclick=()=>labSelZone(+b.dataset.z));$('#labCp').onclick=()=>{LAB.edit=!LAB.edit;labSide();};
  $('#labZ .on')?.scrollIntoView({block:'nearest',inline:'nearest'});
  $('#labBend').textContent=`${z.n}  /  ${z.s}–${z.h} m`;$('#labLA').textContent='G'+A.l.num;$('#labLB').textContent='G'+B.l.num;
  const sets=LAB.mode<2?[[0,'Pedali'],[1,'Traiettoria'],[2,'Sospensioni'],[4,'Elettronica']]:[[2,'Sosp.'],[3,'Ammo'],[4,'TC'],[5,'Altezze'],[6,'Bilancio']];
  $('#labSets').innerHTML=sets.map(([m,k])=>`<button type="button" title="${LAB_MODES[m]}" data-mode="${m}" class="${m===LAB.mode?'on':''}" aria-pressed="${m===LAB.mode}">${k}</button>`).join('')+
    ([2,3].includes(LAB.mode)?`<select aria-label="Ruota" id="labWh">${LAB_WN.map((w,j)=>`<option value="${j}" ${j===LAB.wh?'selected':''}>${w}</option>`).join('')}</select>`:'')+
    `<select id="labCus" aria-label="Quarto grafico: scegli un canale" title="Canale del quarto grafico">${labCusOpts(D)}</select>`;
  $('#labSets').querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>labSetMode(+b.dataset.mode));
  if($('#labWh'))$('#labWh').onchange=e=>{LAB.wh=+e.target.value;labSave();labSide();labDraw();};
  $('#labCus').onchange=e=>{const c=LS.get('lab:cus',{});if(e.target.value)c[LAB.mode]=e.target.value;else delete c[LAB.mode];LS.set('lab:cus',c);labDraw();};
  $('#labFol').classList.toggle('on',LAB.follow);$('#labFol').setAttribute('aria-pressed',LAB.follow);
  if(LAB.d==null||LAB.d<z.s||LAB.d>z.h)LAB.d=Math.round((mB.gas??mB.apex)/2)*2;
  labFoot(D);labSide();labDraw();labSave();}
function labSelZone(i){const D=labData();LAB.z=(i+D.Z.length)%D.Z.length;LAB.peak=null;LAB.d=null;LAB.lock=false;LAB.view=null;LAB.range=null;labStop();labUpdate();}
function labSetMode(m){LAB.mode=m;if(LAB.garage){LAB.garage=false;LAB.tab=m<2?0:1;labSave();RENDER.lab();return;}const t=m<2?0:1;if(t!==LAB.tab){LAB.tab=t;labSave();RENDER.lab();return;}labSave();labUpdate();}
function labFoot(D){const n=D.B.S.laps.filter(l=>l.complete&&!l.dup).length,src=typeof srcOf==='function'?srcOf(D.B.S):null;
  const diff=D.A.S!==D.B.S&&typeof compDiffs==='function'?compDiffs(lapComp(D.B.S,D.B.l),lapComp(D.A.S,D.A.l)):[];
  $('#labFoot').innerHTML=`<span><span class="labdot"></span>${n} giri completi · ${src?'MoTeC + DuckDB':esc(typeof srcFmt==='function'?srcFmt(D.B.S):'')} &nbsp; / &nbsp; <span class="key">B − A</span> &nbsp; positivo = B perde<span class="hideSm"> · Distanze stimate</span>${diff.length?` &nbsp; / &nbsp; <span class="labwarn" title="A e B vengono da sessioni diverse">Condizioni diverse: ${diff.map(d=>esc(d.t)).join(', ')}</span>`:''}</span>
    <span><span class="key">← →</span> cursore &nbsp; · &nbsp; <span class="key">Esc</span> sblocca &nbsp; &nbsp; <button type="button" id="labMeth">Come sono calcolati i dati →</button></span>`;
  $('#labMeth').onclick=()=>{LAB.garage=false;LAB.tab=2;labSave();RENDER.lab();};}
function labCusOpts(D){const cur=LS.get('lab:cus',{})[LAB.mode]||'';const names=Object.keys(D.B.S.ch).filter(n=>!D.B.S.deadCh?.[n]&&!/^(GPS|Lap Number|Session Elapsed|Last Laptime)/.test(n)).sort();
  return `<option value="">Canali…</option>`+names.map(n=>{const m=typeof twMeta==='function'?twMeta(n):[n];return `<option value="${esc(n)}" ${n===cur?'selected':''}>${esc(m[0])}</option>`;}).join('');}

// ---------- drawing ----------
function labCtx(id){const o=$('#'+id);if(!o)return [];const w=o.clientWidth,h=o.clientHeight,r=window.devicePixelRatio||1;if(w<10||h<10)return [];
  if(o.width!==Math.round(w*r)||o.height!==Math.round(h*r)){o.width=Math.round(w*r);o.height=Math.round(h*r);}
  const c=o.getContext('2d');c.setTransform(r,0,0,r,0,0);c.clearRect(0,0,w,h);c.lineJoin='round';c.lineCap='round';return [c,w,h];}
function labLine(c,P,col,lw=1,dash=[]){c.beginPath();let on=false;for(const p of P){if(!p||!Number.isFinite(p[0])||!Number.isFinite(p[1])){on=false;continue;}if(on)c.lineTo(p[0],p[1]);else{c.moveTo(p[0],p[1]);on=true;}}c.strokeStyle=col;c.lineWidth=lw;c.setLineDash(dash);c.stroke();c.setLineDash([]);}
function labTxt(c,t,x,y,col='#b4aea7',f='12px '+LAB_C.sans,al='left'){c.textAlign=al;c.fillStyle=col;c.font=f;c.textBaseline='middle';c.fillText(t,x,y);}
function labDot(c,x,y,k,col,bg='#14120f',sz=2){c.beginPath();c.arc(x,y,k,0,Math.PI*2);c.fillStyle=col;c.fill();if(sz){c.strokeStyle=bg;c.lineWidth=sz;c.stroke();}}
function labPill(c,x,y,s,right){c.font='11px '+LAB_C.mono;const wd=12+c.measureText(s).width;c.fillStyle='#13110ee6';c.fillRect(x-(right?wd:0),y-10,wd,20);labTxt(c,s,x+(right?-6:6),y,'#e9e2db','11px '+LAB_C.mono,right?'right':'left');}
// the overview turns the track so that its long side follows the panel
function labOvFrame(D,w,h){const X=D.geo.A.x,Y=D.geo.A.y;const k=w+'x'+h;if(D.ov&&D.ov.k===k)return D.ov;let best=null;
  for(let a=0;a<180;a+=10){const r=a*Math.PI/180,co=Math.cos(r),si=Math.sin(r);let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
    for(let i=0;i<D.n;i+=4){const u=X[i]*co-Y[i]*si,v=-(X[i]*si+Y[i]*co);if(u<x0)x0=u;if(u>x1)x1=u;if(v<y0)y0=v;if(v>y1)y1=v;}
    const sc=Math.min((w-26)/(x1-x0||1),(h-26)/(y1-y0||1));if(!best||sc>best.sc*1.08)best={sc,co,si,cx:(x0+x1)/2,cy:(y0+y1)/2};}
  const b=best;D.ov={k,xy:i=>[w/2+(X[i]*b.co-Y[i]*b.si-b.cx)*b.sc,h/2+(-(X[i]*b.si+Y[i]*b.co)-b.cy)*b.sc]};return D.ov;}
function labMini(D,z){const [c,w,h]=labCtx('labOv');if(!c)return;if(!D.geo?.A){labTxt(c,'GPS assente',w/2,h/2,'#b3ada5','12px '+LAB_C.sans,'center');return;}
  const f=labOvFrame(D,w,h),P=[];for(let i=0;i<D.n;i+=2)P.push(f.xy(i));P.push(f.xy(D.n-1));
  labLine(c,P,'#0d0b08',8);labLine(c,P,'#64605a',4);labLine(c,P,'#aea8a1',1.2);
  D.Z.forEach((q,j)=>{if(j!==LAB.z)labDot(c,...f.xy(labIdx(D,(q.s+q.h)/2)),2.8,'#dad4cc','#1c1a17',1);});
  // The overview uses each section's own time difference. Never extend the
  // result to the adjacent straight. The selected section has a white casing.
  D.Z.forEach((q,j)=>{
    const part=[];for(let k=labIdx(D,q.s);k<=labIdx(D,q.h);k+=2)part.push(f.xy(k));
    const dv=labDl(D,q,q.h);
    if(j===LAB.z)labLine(c,part,'#f9f4ef',8);
    labLine(c,part,!Number.isFinite(dv)||Math.abs(dv)<.001?'#b7b1a9':dv>0?'#fa7f87':LAB_C.g,4.5);
  });

  labDot(c,...f.xy(labIdx(D,LAB.d)),4.6,'#fff','#0d0b09',2);const [x0,y0]=f.xy(0);labLine(c,[[x0-4,y0],[x0+4,y0]],'#fff',2.4);
  // names: placed away from each other, moved by hand if you want (saved per track)
  const own=LS.get('lab:lbl:'+LAB.trk,{}),boxes=[];c.font='12px '+LAB_C.sans;LAB.lbl=[];
  D.Z.forEach((q,j)=>{const [px,py]=f.xy(labIdx(D,(q.s+q.h)/2)),t=q.n,tw=c.measureText(t).width+8;let pos=null;
    if(own[q.n]){pos=[px+own[q.n][0]*w,py+own[q.n][1]*h];}
    else for(const [dx,dy] of [[8,-10],[8,10],[-8-tw,-10],[-8-tw,10],[8,-24],[-8-tw,24]]){const b=[px+dx,py+dy-7,tw,14];if(b[0]<2||b[0]+tw>w-2||b[1]<2||b[1]+14>h-2)continue;if(boxes.some(o=>b[0]<o[0]+o[2]&&b[0]+b[2]>o[0]&&b[1]<o[1]+o[3]&&b[1]+b[3]>o[1]))continue;pos=[b[0],b[1]+7];break;}
    if(!pos)return;boxes.push([pos[0],pos[1]-7,tw,14]);LAB.lbl.push({j,n:q.n,x:pos[0],y:pos[1],w:tw,px,py});
    c.fillStyle=j===LAB.z?tok('gold-dim'):'#13110ed0';c.fillRect(pos[0],pos[1]-7,tw,14);labTxt(c,t,pos[0]+4,pos[1],j===LAB.z?tok('gold'):'#d2cbc4','12px '+LAB_C.sans);});
  LAB.ovf=f;}
function labMapFrame(D,z,w,H){const g=D.geo,X=g.A.x,Y=g.A.y,lo=labIdx(D,z.s),hi=labIdx(D,z.h),C=D.C||{x:X,y:Y};
  const a0=Math.atan2(Y[hi]-Y[lo],X[hi]-X[lo])+LAB.rot*Math.PI/2,co=Math.cos(a0),si=Math.sin(a0),x0=X[lo],y0=Y[lo];
  const xy=(x,y)=>[(x-x0)*co+(y-y0)*si,(x-x0)*si-(y-y0)*co];let mx=Infinity,Mx=-Infinity,my=Infinity,My=-Infinity;
  for(let i=lo;i<=hi;i++){const [u,v]=xy(C.x[i],C.y[i]);if(u<mx)mx=u;if(u>Mx)Mx=u;if(v<my)my=v;if(v>My)My=v;}
  const base=Math.min((w-55)/(Mx-mx+D.wid),(H-45)/(My-my+D.wid));const ap=xy(C.x[labIdx(D,(z.s+z.h)/2)],C.y[labIdx(D,(z.s+z.h)/2)]);
  if(!LAB.view)LAB.view={x:(mx+Mx)/2,y:(my+My)/2,k:1};
  const sc=base*LAB.view.k,conv=(x,y)=>{const [u,v]=xy(x,y);return [w/2+sc*(u-LAB.view.x),H/2+sc*(v-LAB.view.y)];};
  return {w,H,base,sc,xy,conv,lo,hi,C,mx,Mx,my,My,ap};}
function labMap(D,z){const [c,w,H]=labCtx('labTr');if(!c)return;if(!D.geo?.A){labTxt(c,'Mappa non disponibile: '+(D.geo?.why||'GPS assente'),w/2,H/2,'#b3ada5','12px '+LAB_C.sans,'center');LAB.cf=null;return;}
  const f=labMapFrame(D,z,w,H);LAB.cf=f;if(!(f.sc>0)||!Number.isFinite(f.sc))return;const {sc,conv,C}=f;
  let gs=10;while(gs*sc<26&&gs<10000)gs*=2;
  for(let u=((w/2-LAB.view.x*sc)%(sc*gs)+sc*gs)%(sc*gs);u<w;u+=sc*gs)labLine(c,[[u,0],[u,H]],LAB_C.grid);
  for(let v=((H/2-LAB.view.y*sc)%(sc*gs)+sc*gs)%(sc*gs);v<H;v+=sc*gs)labLine(c,[[0,v],[w,v]],LAB_C.grid);
  const road=[];for(let i=Math.max(0,f.lo-80);i<=Math.min(D.n-1,f.hi+80);i++)road.push(conv(C.x[i],C.y[i]));const rw=D.wid*sc;
  labLine(c,road,'#0d0a08',rw+8);labLine(c,road,'#837e79',rw+2.6);
  const surface=c.createLinearGradient(0,0,0,H);surface.addColorStop(0,'#2e2b28');surface.addColorStop(.52,'#44403b');surface.addColorStop(1,'#2a2724');
  labLine(c,road,surface,rw);labLine(c,road,'#6e6964',1,[6,9]);
  const seg=(g)=>{const P=[];for(let i=f.lo;i<=f.hi;i++)P.push(conv(g.x[i],g.y[i]));return P;};
  const pA=seg(D.geo.A);let pB=D.geo.B?seg(D.geo.B):null;
  if(pB){labLine(c,pB,'rgba(10,8,6,.75)',5.4);labLine(c,pB,LAB_C.b,3.8);}
  labLine(c,pA,'rgba(10,8,6,.75)',3.85,[8,6]);labLine(c,pA,LAB_C.a,2.25,[8,6]);
  // Locate the braking point, minimum speed and return to throttle of lap B.
  const metrics=labMet(D.B.S,D.B.l,z,D.len),line=D.geo.B;
  const labels=[];
  if(line&&H>=126&&w>=380){
    for(const [d,txt] of [[metrics.brk,'Freno'],[metrics.apex,'V min'],[metrics.gas,'Gas 95%']]){
      if(!Number.isFinite(d)||d<z.s||d>z.h)continue;
      const i=labIdx(D,d),[x,y]=conv(line.x[i],line.y[i]);
      if(x<12||x>w-12||y<5||y>H-5)continue;
      c.font='600 12px '+LAB_C.sans;
      const tw=c.measureText(txt).width+14,xx=labCap(x,tw/2+4,w-tw/2-4);
      let above=y>H*.46,yy=above?Math.max(34,y-38):Math.min(H-29,y+38);
      if(labels.some(([u,v,t])=>Math.abs(u-xx)<(tw+t)/2+4&&Math.abs(v-yy)<21)){above=!above;yy=above?Math.max(34,y-38):Math.min(H-29,y+38);}
      if(Math.abs(y-yy)<14||labels.some(([u,v,t])=>Math.abs(u-xx)<(tw+t)/2+4&&Math.abs(v-yy)<21))continue;
      labels.push([xx,yy,tw]);labLine(c,[[x,y],[xx,yy]],'#c0bab3',1,[2,3]);labDot(c,x,y,3,'#fff','#171512',1);
      c.fillStyle='#1c1917';c.strokeStyle='#534f49';c.lineWidth=1;c.beginPath();c.roundRect(xx-tw/2,yy-10,tw,20,4);c.fill();c.stroke();
      labTxt(c,txt,xx,yy,'#ece6de','600 12px '+LAB_C.sans,'center');
    }
  }
  const k=labIdx(D,LAB.d),qa=conv(D.geo.A.x[k],D.geo.A.y[k]);labDot(c,...qa,7.3,LAB_C.a,'#13110e',2.5);
  if(D.geo.B){const qb=conv(D.geo.B.x[k],D.geo.B.y[k]);if(Math.hypot(qa[0]-qb[0],qa[1]-qb[1])>9)labLine(c,[qa,qb],LAB_C.a,1.2);labDot(c,...qb,4.7,LAB_C.b,'#191614',1.5);
    if(qb[0]<0||qb[0]>w||qb[1]<0||qb[1]>H)labDot(c,labCap(qb[0],9,w-9),labCap(qb[1],9,H-9),5,LAB_C.b,'#fff',1.5);}
  let mb=5;while(mb*sc<36&&mb<10000)mb*=2;
  labPill(c,7,16,'GPS · '+labF(LAB.view.k,1)+'×'+(D.band==='indicativa'?' · carreggiata indicativa':''));labPill(c,w-7,16,'PERCORRENZA '+['→','↓','←','↑'][LAB.rot]+'',1);
  labLine(c,[[14,H-15],[14+mb*sc,H-15]],'#a7a099',2);labPill(c,18+mb*sc,H-15,mb+' m');
  if(!D.geo.B)labPill(c,7,40,'B non sovrapposto: '+(D.geo.why||'').split(':')[0]);
  if(LAB.lock)labPill(c,w-7,H-15,'FISSATO',1);}
// the four graphs of the mode: [key, label, unit, decimals, kind] — kind 'g' grid (2 m), 'n' samples as recorded
function labSeries(D){const u=LAB_W[LAB.wh],S=D.B.S,has=n=>!!(S.ch[n]&&!S.deadCh?.[n])||!!(D.A.S.ch[n]&&!D.A.S.deadCh?.[n]);
  const tm=n=>{const m=typeof twMeta==='function'?twMeta(n):[n,'',1];return m;};
  const sp=['Ground Speed','Velocità','km/h',0,'g'];
  const R=[[['@dt','Δ tratto','s',3,'g'],sp,['Throttle Pos','Pedale gas','%',0,'g'],['Brake Pos','Freno','%',0,'g']],
    [['Path Lateral','Pos. laterale','m',1,'g'],['Steering','Sterzo',tm('Steering')[1],1,'g'],['Local Rotation Y','Imbardata','°/s',1,'g'],sp],
    [['Susp Pos '+u,'Posizione','mm',1,'n'],['Tyre Load '+u,'Carico ruota','kN',2,'n'],['G Force Vert','G verticale','g',2,'n'],sp],
    [['@vel '+u,'Vel. sosp.','mm/s',0,'n'],['Susp Pos '+u,'Posizione','mm',1,'n'],['Tyre Load '+u,'Carico ruota','kN',2,'n'],['G Force Vert','G verticale','g',2,'n']],
    [['Throttle Pos','Pedale gas','%',0,'g'],['Throttle Pos Game','Gas gioco','%',0,'g'],['TC Active','Flag TC','0 / 1',0,'n'],sp],
    [['@front','Altezza ant.','mm',1,'g'],['@rear','Altezza post.','mm',1,'g'],['Front 3rd Pos','3° ant.','mm',1,'n'],['Rear 3rd Pos','3° post.','mm',1,'n']],
    [['Steering','Sterzo',tm('Steering')[1],1,'g'],['Local Rotation Y','Imbardata','°/s',1,'g'],['G Force Lat','G laterale','g',2,'g'],sp]][LAB.mode];
  if(LAB.garage){R[0]=['@meanF','Media ant.','mm',1,'g'];R[1]=['@meanR','Media post.','mm',1,'g'];}
  const cus=LS.get('lab:cus',{})[LAB.mode];if(cus&&has(cus)){const m=tm(cus);R[3]=[cus,m[0],m[1],m[2]??1,'g'];}
  return R.map(r=>{const ok=r[0]==='@dt'||r[0]==='@meanF'||r[0]==='@meanR'||r[0]==='@front'||r[0]==='@rear'?true:r[0].startsWith('@vel')?has('Susp Pos '+u)||has('Damper Vel '+u):has(r[0]);return {key:r[0],label:r[1],unit:r[2],n:r[3],kind:r[4],ok};});}
// one line of one lap on the range: the grid, or the samples with min/max kept when there are more than pixels
function labPts(D,who,s,key,lo,hi,X,Y,px){const L=who==='A'?D.A:D.B,g=who==='A'?D.gA:D.gB;
  if(s.kind==='n'){const r=labNat(L.S,L.l,key,D.len,lo,hi);if(!r||!r.v.length)return null;const P=[];const step=r.v.length>px*2?Math.ceil(r.v.length/px):1;
    if(step===1){r.v.forEach((v,i)=>{if(key==='TC Active'&&i)P.push([X(r.d[i]),Y(r.v[i-1])]);P.push([X(r.d[i]),Y(v)]);});}
    else for(let i=0;i<r.v.length;i+=step){let a=i,b=i;for(let j=i;j<Math.min(r.v.length,i+step);j++){if(r.v[j]<r.v[a])a=j;if(r.v[j]>r.v[b])b=j;}const o=[a,b].sort((x,y)=>x-y);o.forEach(j=>P.push([X(r.d[j]),Y(r.v[j])]));}
    return {P,r};}
  const a=key==='@dt'?null:labArr(g,key);if(key!=='@dt'&&!a)return null;const P=[];for(let i=labIdx(D,lo);i<=labIdx(D,hi);i++){const v=key==='@dt'?labDl(D,labZ(),i*2):a[i];P.push([X(i*2),Y(v)]);}return {P};}
function labVal(D,who,s,d){const L=who==='A'?D.A:D.B,g=who==='A'?D.gA:D.gB;if(s.key==='@dt')return labDl(D,labZ(),d);
  if(s.kind==='n'){const r=labNat(L.S,L.l,s.key,D.len,LAB.range[0],LAB.range[1]);if(!r||!r.v.length)return NaN;let l=0,h=r.d.length-1;if(d<=r.d[0])return r.v[0];if(d>=r.d[h])return r.v[h];
    while(h-l>1){const m=(l+h)>>1;if(r.d[m]<d)l=m;else h=m;}if(s.key==='TC Active')return r.v[d<r.d[h]?l:h];return r.v[l]+(r.v[h]-r.v[l])*(d-r.d[l])/((r.d[h]-r.d[l])||1);}
  return labAt(g,s.key,d);}
function labChart(D,z){const [c,w,H]=labCtx('labCh');if(!c)return;if(!LAB.range)LAB.range=[z.s,z.h];const [lo,hi]=LAB.range;
  const SS=labSeries(D),x0=w<730?147:170,x1=w-47,leg=23,rh=(H-leg)/4,X=m=>x0+(m-lo)/((hi-lo)||1)*(x1-x0);LAB.cr={x0,x1,lo,hi,rh,SS};
  let tk=(hi-lo)/(x1-x0)*70;tk=tk>200?250:tk>100?150:tk>50?100:tk>20?50:20;
  for(let x=Math.ceil(lo/tk)*tk;x<=hi;x+=tk){const k=X(x);labLine(c,[[k,0],[k,H-leg]],'#2b2926');if(Math.abs(k-labCap(X(labMark(D)),x0+37,x1-37))>64)labTxt(c,x+' m',k,H-11,'#b1aba3','11px '+LAB_C.mono,'center');}
  const md=labMark(D);
  const phases=labPhases(D,z,labMet(D.A.S,D.A.l,z,D.len),LAB.z).slice(0,3);
  for(const p of phases){
    const l=X(Math.max(lo,p.a)),r=X(Math.min(hi,p.b));
    if(r<=l)continue;
    const accent=Math.abs(p.d)<.001?'#b6b0a9':p.d>0?'#fa7f87':LAB_C.g;
    c.fillStyle=accent+'0b';c.fillRect(l,0,r-l,H-leg);
    c.fillStyle=accent;c.fillRect(l,0,Math.max(0,r-l-1),2);
    labLine(c,[[l,2],[l,H-leg]],'#76726c',.8,[3,5]);
  }
  SS.forEach((s,ix)=>{const t=ix*rh,bm=t+rh,mid=t+rh/2;c.fillStyle='#1b1916';c.fillRect(0,t,x0-12,rh);labLine(c,[[0,bm],[w,bm]],'#363330');
    c.save();c.beginPath();c.rect(8,t,x0-58,rh);c.clip();labTxt(c,s.label,12,mid-10,'#e8e1d9','600 13px '+LAB_C.sans);c.restore();labTxt(c,s.unit,x0-23,mid-10,'#b8b2ab','11px '+LAB_C.mono,'right');
    if(!s.ok){labTxt(c,'assente in questa sessione',x0+12,mid,'#98928b','12px '+LAB_C.sans);return;}
    // the range: from the values in view (both laps)
    let vals=[];const ga=labPts(D,'A',s,s.key,lo,hi,x=>x,y=>y,1e9),gb=s.key==='@dt'?null:labPts(D,'B',s,s.key,lo,hi,x=>x,y=>y,1e9);
    [ga,gb].forEach(o=>o&&o.P.forEach(p=>Number.isFinite(p[1])&&vals.push(p[1])));if(!vals.length){labTxt(c,'nessun campione nel tratto',x0+12,mid,'#98928b','12px '+LAB_C.sans);return;}
    let [l,r]=labRange(vals);if(['Throttle Pos','Brake Pos','Throttle Pos Game'].includes(s.key)){l=0;r=100;}if(s.key==='TC Active'){l=0;r=1;}if(s.key==='@dt'){l=Math.min(l,0);r=Math.max(r,0);}if(r-l<1e-6){r+=1;l-=1;}
    const Y=v=>bm-9-((v-l)/((r-l)||1))*(rh-18),pr=s.key==='@dt'?3:Math.abs(r-l)<8&&s.key!=='TC Active'?Math.max(1,s.n):s.n;
    labTxt(c,labF(r,pr),w-6,t+10,'#bab3ac','11px '+LAB_C.mono,'right');labTxt(c,labF(l,pr),w-6,bm-10,'#bab3ac','10.5px '+LAB_C.mono,'right');
    if(l<0&&r>0)labLine(c,[[x0,Y(0)],[x1,Y(0)]],'#6a6560',.9,[3,5]);
    if(s.key==='@dt'){const P=labPts(D,'A',s,s.key,lo,hi,X,Y,x1-x0).P;c.beginPath();c.moveTo(x0,Y(0));P.forEach(p=>c.lineTo(p[0],p[1]));c.lineTo(x1,Y(0));c.closePath();
      const gr=c.createLinearGradient(0,t,0,bm),v=labCap((Y(0)-t)/rh,0,1);gr.addColorStop(0,'#fa7f875a');gr.addColorStop(v,'#bcb6ae10');gr.addColorStop(1,'#58d8a44d');c.fillStyle=gr;c.fill();
      labLine(c,P,'#ede8e4',1.8);const dv=labDl(D,z,md);labDot(c,X(md),Y(dv),4,dv>0?'#fa7f87':LAB_C.g);labTxt(c,labSg(dv)+' s',12,mid+10,dv>0?'#fa7f87':LAB_C.g,'bold 15px '+LAB_C.mono);return;}
    for(const [who,col,dash,lw] of [['B',LAB_C.b,[],2.45],['A',LAB_C.a,[6,4],1.6]]){const o=labPts(D,who,s,s.key,lo,hi,X,Y,x1-x0);
      if(!o){labTxt(c,(who==='B'?'B':'A')+' assente',who==='B'?x0-23:12,mid+10,'#98928b','12px '+LAB_C.mono,who==='B'?'right':'left');continue;}
      labLine(c,o.P,col,lw,dash);const v=labVal(D,who,s,md);if(Number.isFinite(v))labDot(c,X(md),Y(v),who==='B'?4.7:3.2,col,'#14120f',1.2);
      labTxt(c,who+' '+labF(v,s.n),who==='B'?x0-23:12,mid+10,col,'bold 12px '+LAB_C.mono,who==='B'?'right':'left');}});
  if(LAB.edit)[z.s,z.h].forEach(b=>{if(b<lo||b>hi)return;const k=X(b);c.fillStyle=LAB_C.b+'22';c.fillRect(k-3,0,6,H-leg);labLine(c,[[k,0],[k,H-leg]],LAB_C.b,2);labPill(c,k+4,12,(b===z.s?'inizio ':'fine ')+b+' m');});
  if(md>=lo&&md<=hi){
    labLine(c,[[X(md),0],[X(md),H-leg]],LAB.lock?'#ffffff':'#d3cdc499',1,[3,3]);
    const v=labCap(X(md),x0+37,x1-37);
    c.fillStyle='#ede8e3';c.beginPath();c.roundRect(v-36,H-21,72,20,4);c.fill();
    labTxt(c,Math.round(md)+' m',v,H-11,'#1d1b18','600 12px '+LAB_C.mono,'center');
  }}
// the cursor stays on the 2 m grid; a picked peak keeps its exact distance
function labMark(D){return LAB.peak!=null&&Math.abs(LAB.peak-LAB.d)<2.01?LAB.peak:LAB.d;}
let labFrame=0;
function labDraw(){if(labFrame)cancelAnimationFrame(labFrame);labFrame=requestAnimationFrame(()=>{labFrame=0;if(curView()!=='lab'||LAB.tab>1)return;const D=labData(),z=labZ();if(!D||!z)return;labFit();
  labMini(D,z);if(LAB.garage)garageData(D);else labMap(D,z);labChart(D,z);const md=labMark(D),va=labAt(D.gA,'Ground Speed',LAB.d),vb=labAt(D.gB,'Ground Speed',LAB.d),la=labAt(D.gA,'Path Lateral',LAB.d),lb=labAt(D.gB,'Path Lateral',LAB.d);
  const m=$('#labMeter');if(m)m.textContent=(md===LAB.d?Math.round(LAB.d):'≈ '+labF(md,1))+' m';
  const gp=$('#labGap');if(gp)gp.textContent='B − A  ·  '+labSg(vb-va,1)+' km/h'+(Number.isFinite(la)&&Number.isFinite(lb)?'  ·  '+labSg(lb-la,2)+' m lat.':'')+'  ·  Δ '+labSg(labDl(D,z,LAB.d))+' s';
  labShare(D);});}
// the cursor and the laps are the same in Telemetria (TW) and in the Race Engineer focus
function labShare(D){if(typeof TW!=='undefined'&&D)TW.cur=Math.round(LAB.d*lapTrace(D.B.S,D.B.l).len/D.len);LAB.dirty=(LAB.dirty||0)+1;clearTimeout(LAB.sv);LAB.sv=setTimeout(labSave,400);}
function labPt(e){const r=e.currentTarget.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top];}
// the section can move away but never leave the view completely (half a view of margin on each side)
function labBound(){const f=LAB.cf;if(!f)return;const mx=f.w/2/f.sc,my=f.H/2/f.sc;LAB.view.x=labCap(LAB.view.x,f.mx-mx,f.Mx+mx);LAB.view.y=labCap(LAB.view.y,f.my-my,f.My+my);}
function labZoom(k,x,y){const f=LAB.cf;if(!f)return;x??=f.w/2;y??=f.H/2;const s0=f.sc;LAB.view.k=labCap(LAB.view.k*k,0.6,24);const s1=LAB.view.k*f.base;
  LAB.view.x+=(x-f.w/2)*(1/s0-1/s1);LAB.view.y+=(y-f.H/2)*(1/s0-1/s1);labBound();LAB.cf.sc=s1;labFollow('map');labDraw();}
function labCenter(){const D=labData(),f=LAB.cf;if(!f||!D)return;const k=labIdx(D,LAB.d),g=D.geo.B||D.geo.A,[u,v]=f.xy(g.x[k],g.y[k]);LAB.view.x=u;LAB.view.y=v;labFollow('map');labDraw();}
function labSetD(d,follow){const D=labData(),z=labZ();if(!D)return;const [lo,hi]=LAB.range||[z.s,z.h];LAB.d=labCap(Math.round(d/2)*2,Math.min(lo,z.s),Math.max(hi,z.h));if(Math.abs(d-LAB.d)>2.01)LAB.peak=null;
  if(follow&&LAB.cf&&D.geo?.A){const k=labIdx(D,LAB.d),g=D.geo.B||D.geo.A,[x,y]=LAB.cf.conv(g.x[k],g.y[k]);if(x<12||x>LAB.cf.w-12||y<12||y>LAB.cf.H-12)labCenter();}labDraw();}
// «Segui»: the graphs show what the map shows and vice versa. One direction per gesture, no echo
function labFollow(from){if(!LAB.follow)return;const D=labData(),f=LAB.cf,z=labZ();if(!D||!f)return;
  if(from==='map'){let lo=Infinity,hi=-Infinity;for(let i=Math.max(0,f.lo-80);i<=Math.min(D.n-1,f.hi+80);i++){const [x,y]=f.conv(f.C.x[i],f.C.y[i]);if(x>=0&&x<=f.w&&y>=0&&y<=f.H){lo=Math.min(lo,i*2);hi=Math.max(hi,i*2);}}
    if(hi-lo>=40)LAB.range=[lo,hi];}
  else if(from==='chart'){const [lo,hi]=LAB.range;let mx=Infinity,Mx=-Infinity,my=Infinity,My=-Infinity;for(let i=labIdx(D,lo);i<=labIdx(D,hi);i++){const [u,v]=f.xy(f.C.x[i],f.C.y[i]);mx=Math.min(mx,u);Mx=Math.max(Mx,u);my=Math.min(my,v);My=Math.max(My,v);}
    const s=Math.min((f.w-55)/(Mx-mx+D.wid),(f.H-45)/(My-my+D.wid));LAB.view={x:(mx+Mx)/2,y:(my+My)/2,k:labCap(s/f.base,0.6,24)};}}
function labStop(){if(LAB.play){cancelAnimationFrame(LAB.play.raf);LAB.play=null;const b=$('#labPlay');if(b)b.textContent='Replay';const s=$('#labSpd');if(s)s.hidden=true;}}
function labPlay(){if(LAB.play){labStop();return;}const D=labData(),z=labZ();if(!D)return;const t0=labLt(D.gB,z.s),t1=labLt(D.gB,z.h);let t=LAB.d>z.s&&LAB.d<z.h-4?labLt(D.gB,LAB.d):t0,last=performance.now();
  $('#labPlay').textContent='Pausa';$('#labSpd').hidden=false;LAB.lock=true;
  const step=now=>{const sp=+($('#labSpd')?.value||1);t+=(now-last)/1000*sp;last=now;if(curView()!=='lab'){labStop();return;}if(t>=t1){labStop();labSetD(z.h,true);return;}
    // the distance of B at time t (the grid is monotonic)
    let lo=labIdx(D,z.s),hi=labIdx(D,z.h);while(hi-lo>1){const m=(lo+hi)>>1;if(D.gB.t[m]<t)lo=m;else hi=m;}labSetD(lo*2,true);LAB.play.raf=requestAnimationFrame(step);};
  LAB.play={raf:requestAnimationFrame(step)};}

// ---------- the reading on the right ----------
// every number says where it comes from: M measured, D derived, S estimated, — absent
const LAB_TAG={M:['M','misurato'],D:['D','derivato da un altro canale'],S:['S','stimato'],X:['—','assente']};
function labRow(k,a,b,u='',n=1,t='M'){const f=x=>typeof x==='number'?labF(x,n):x??'—';const miss=(typeof a!=='number'||!Number.isFinite(a))&&(typeof b!=='number'||!Number.isFinite(b))&&t!=='H';const tg=LAB_TAG[miss?'X':t];
  return `<div class="labst"><span>${k}<small>${u}</small>${t!=='H'?`<i class="labtag" title="${tg[1]}">${tg[0]}</i>`:''}</span><span>${f(a)}</span><span>${f(b)}</span></div>`;}
const labTg=(h,p)=>`<div><h3>${h}</h3><p>${p}</p></div>`,labStep=(h,p)=>`<div class="labcall"><h3>${h}</h3><p>${p}</p></div>`;
// the clean laps of B's session (each lap once, MoTeC + DuckDB joined)
function labClean(S){const L=(typeof lapsOnce==='function'?lapsOnce(S):S.laps).filter(l=>l.complete&&!l.invalid&&!l.dup&&l.type!=='box');return L.length?L:S.laps.filter(l=>l.complete&&!l.dup);}
// how often the section repeats: zone time on every clean lap of B's session
function labRep(D,z){const S=D.B.S,L=labClean(S);const v=L.map(l=>({l,dt:labMet(S,l,z,D.len).dt})).filter(o=>Number.isFinite(o.dt));return v;}
function labBest(D,z){let best=null;twSessions().filter(S=>norm(S.meta?.venue||'')===norm(D.A.S.meta?.venue||'')).forEach(S=>labClean(S).forEach(l=>{const dt=labMet(S,l,z,D.len).dt;if(Number.isFinite(dt)&&(!best||dt<best.dt))best={S,l,dt};}));return best;}
function labTop3(D){const A=D.A,B=D.B;return D.Z.map((z,j)=>({j,z,v:labMet(B.S,B.l,z,D.len).dt-labMet(A.S,A.l,z,D.len).dt})).filter(o=>o.v>0.005).sort((a,b)=>b.v-a.v).slice(0,3);}
function labSide(){const D=labData(),el=$('#labSide');if(!D||!el)return;const z=labZ(),A=D.A,B=D.B,P=labMet(A.S,A.l,z,D.len),Q=labMet(B.S,B.l,z,D.len),i=LAB.wh,wt=LAB_WN[i];
  if(A.S===B.S&&A.l===B.l&&!LAB.edit&&!LAB.garage){el.innerHTML='<div class="labin"><h1>Un solo giro selezionato</h1><p>Scegli un altro giro come riferimento A o importa un’altra sessione della stessa pista. Le due tracce ora coincidono.</p><button class="btn" type="button" id="labAdd">Apri libreria</button></div>';$('#labAdd').onclick=()=>proGo('libr');return;}
  if(LAB.garage&&!LAB.edit){el.innerHTML=garageSide(D,z);garageData(D);return;}
  if(LAB.edit){el.innerHTML=labCpHTML(D);labCpBind(D);return;}if(LAB.ask){el.innerHTML=labAskHTML(D);labAskBind(D);return;}
  const dd=Q.dt-P.dt,dv=Q.ve-P.ve,ph=labPhases(D,z,P,LAB.z),rep=labRep(D,z),best=labBest(D,z),src=D.B.S.ch;
  const tag=n=>src[n]?.from?'M':src[n]?.src==='derivato'?'D':'M';
  const title=`<div class="labline"><div class="ey hot">${esc(z.n)} &nbsp; / &nbsp; ${LAB.mode===0?'Lettura del tratto':LAB_MODES[LAB.mode]}</div><small>${z.s}–${z.h} m</small></div>`;
  let head,tbl,body,more,btns,rel=null;
  if(LAB.mode<2){
    // where the advantage is born or lost: the phase with the largest share of the section's delta

    let mx=z.s,mn=z.s,vx=-Infinity,vn=Infinity;for(let d=z.s;d<=z.h;d+=2){const v=labDl(D,z,d);if(v>vx){vx=v;mx=d;}if(v<vn){vn=v;mn=d;}}
    head=LAB.mode===1?'Dove cambiano le linee':'Tratto in parità';
    tbl=LAB.mode===0?labRow('Velocità minima',P.vmin,Q.vmin,'km/h')+labRow('Inizio frenata',P.brk,Q.brk,'m',0,'D')+labRow('Primo gas ≥95%',P.gas,Q.gas,'m',0,'D')+labRow('Uscita a '+z.h+' m',P.ve,Q.ve,'km/h')
      :labRow('Minimo a',P.apex,Q.apex,'m',0,'D')+labRow('Sterzo max |'+(typeof twMeta==='function'?twMeta('Steering')[1]:'')+'|',P.steer,Q.steer)+labRow('Imbardata max',P.yaw,Q.yaw,'°/s')+labRow('Uscita',P.ve,Q.ve,'km/h');
    if(LAB.mode===1){const la=labAt(D.gA,'Path Lateral',Q.apex),lb=labAt(D.gB,'Path Lateral',Q.apex);
      body=labTg('Posizione in pista',`La linea di A è tratteggiata. Il minimo di velocità si sposta di ${labF(Math.abs(P.apex-Q.apex),0)} m tra i giri${Number.isFinite(la)&&Number.isFinite(lb)?`; al minimo di B la differenza laterale è ${labSg(lb-la,2)} m`:''}. Controlla le correzioni di sterzo allo stesso punto.`);
      more=labStep('Prova in pista','Confronta l’uscita a parità di velocità d’ingresso. La posizione del minimo può cambiare anche tra due fasi diverse della stessa variante.');}
    else{body=labTg('Come cambia il distacco',`Il massimo vantaggio di B è ${labSg(vn)} s a ${mn} m, il massimo svantaggio ${labSg(vx)} s a ${mx} m. A ${z.h} m chiudi con ${labSg(dd)} s e ${labSg(dv,1)} km/h rispetto ad A.${Number.isFinite(P.gas)&&Number.isFinite(Q.gas)?(Math.abs(Q.gas-P.gas)<2?' Il primo gas al 95% arriva nello stesso punto.':` Il primo gas al 95% arriva ${labF(Math.abs(Q.gas-P.gas),0)} m ${Q.gas>P.gas?'dopo':'prima'} in B.`):''}`);
      more=labStep('Prima prova · '+(Math.abs(dd)<0.025?'verifica':'guida'),Math.abs(dd)<0.025?'Il margine è piccolo. Ripeti tre passaggi a carburante simile e confronta la mediana prima di cambiare l’assetto.':(dv<0?`A setup invariato, prepara prima l’uscita e cerca una riapertura più continua del gas.`:`Controlla se puoi mantenere la velocità di uscita di B con l’ingresso di A.`)+` Su tre passaggi verifica il tempo del tratto e la velocità a ${z.h} m.`);}
    btns=[4,2];}
  else if(LAB.mode===2){const pm=rep.map(o=>labMet(B.S,o.l,z,D.len).p[i]).filter(Number.isFinite).sort((a,b)=>a-b),ct=rep.filter(o=>labMet(B.S,o.l,z,D.len).load[i]<0.001).length;
    head='Escursione '+wt.toLowerCase()+' · '+labF(Q.p[i])+' mm';rel='susp';
    tbl=labRow('Corsa max − min',P.p[i],Q.p[i],'mm',1,tag('Susp Pos '+LAB_W[i]))+labRow('Carico minimo',P.load[i],Q.load[i],'kN',2,tag('Tyre Load '+LAB_W[i]))+labRow('Picco verticale',P.heave,Q.heave,'g',2)+labRow('Velocità uscita',P.ve,Q.ve,'km/h');
    const ld=!!(B.S.ch['Tyre Load '+LAB_W[i]]&&!B.S.deadCh?.['Tyre Load '+LAB_W[i]]),gv=B.S.ch['G Force Vert'];
    body=labTg('Quanto si ripete',pm.length?`Su ${pm.length} giri la corsa mediana è ${labF(median(pm))} mm. ${ld?`Il carico di questa ruota tocca zero almeno una volta in ${ct} giri: un solo campione a zero non prova un distacco prolungato.`:'Il carico gomma non è registrato: niente lettura dello scarico della ruota.'}${gv&&gv.f<50?` Il G verticale è registrato a ${labF(gv.f,0)} Hz: i picchi brevi dei cordoli non si vedono.`:''}`:'Il canale della corsa non c’è in questa sessione: niente lettura della sospensione.');
    more=labStep('Prova · assorbimento','Confronta la stessa ruota sul cordolo e appena fuori. Controlla durata dello scarico e tempo di recupero. Senza corsa utile o tampone noto non si può dichiarare un fine corsa.');btns=[3,5];}
  else if(LAB.mode===3){const r=labNat(B.S,B.l,'@vel '+LAB_W[i],D.len,z.s,z.h),vs=rep.map(o=>labMet(B.S,o.l,z,D.len).d95[i]).filter(Number.isFinite).sort((a,b)=>a-b);rel='damp';
    head='Movimento rapido · '+wt.toLowerCase();
    tbl=labRow('P95 |velocità|',P.d95[i],Q.d95[i],'mm/s',1,r?.src==='derivato'?'D':'M')+labRow('Picco |velocità|',P.maxD[i],Q.maxD[i],'mm/s',0,r?.src==='derivato'?'D':'M')+labRow('Corsa',P.p[i],Q.p[i],'mm')+labRow('Picco verticale',P.heave,Q.heave,'g',2);
    const hz=r?r.f:NaN;
    body=labTg('Come leggerlo',r?`Nel 95% dei campioni di B la velocità della sospensione resta entro ${labF(Q.d95[i])} mm/s. ${vs.length>1?`Mediana dei ${vs.length} P95: ${labF(median(vs))} mm/s. `:''}${r.src==='derivato'?`Il valore deriva dalla posizione campionata a ${labF(hz,0)} Hz: sopra ${labF(hz/4,0)} Hz di movimento non è affidabile.`:`Canale registrato a ${labF(hz,0)} Hz.`} Compressione ed estensione si separano solo con il verso del canale noto.`:'Servono la velocità ammortizzatore o la corsa a ≥ 50 Hz: in questa sessione non ci sono.');
    more=labStep('Prova · smorzamento','Confronta il ritorno dopo lo stesso cordolo e il carico gomma. Se l’oscillazione si ripete a linea e velocità simili, prova una sola regolazione e ricontrolla. Servono setup e verso del canale per indicare i click.');btns=[2,5];}
  else if(LAB.mode===4){const lv=x=>!x?'—':x[0]===x[1]?labF(x[0],0):labF(x[0],0)+'–'+labF(x[1],0);rel='slip';const sem=(D.B.S.sem||[]).join(' ');
    head='Pedale, gas e controllo trazione';
    tbl=labRow('Livello TC',lv(P.tcl),lv(Q.tcl),'',0,'M')+labRow('Impostazione Cut',P.cut,Q.cut,'',0)+labRow('Flag TC attivo',P.tcs,Q.tcs,'s',2)+labRow('Velocità uscita',P.ve,Q.ve,'km/h');
    body=labTg('Cosa dice il segnale',Number.isFinite(Q.tcs)?`In B il flag TC è attivo per ${labF(Q.tcs,2)} s nel tratto${Number.isFinite(P.tcs)?` (A ${labF(P.tcs,2)} s)`:''}. Il flag dice quando interviene, non quanta potenza toglie. Livello, Cut e Slip sono regolazioni, non misure.`:'Il flag TC non è registrato in questa sessione: si legge solo il pedale. Con il DuckDB abbinato arrivano flag e livelli.'+(sem?' '+esc(sem):''));
    more=labStep('Prova · trazione','Mantieni la stessa mappa e ripeti la linea confrontando pedale, gas e TC insieme. Valuta il pattinamento con i dati ruota prima di cambiare livello.');btns=[0,6];}
  else if(LAB.mode===5){rel='plat';head='Altezze e terzo elemento';
    tbl=labRow('Min. anteriore',P.ride[0],Q.ride[0],'mm')+labRow('Min. posteriore',P.ride[1],Q.ride[1],'mm')+labRow('Corsa 3° ant.',P.third[0],Q.third[0],'mm')+labRow('Corsa 3° post.',P.third[1],Q.third[1],'mm');
    body=labTg('Movimento della scocca',Number.isFinite(Q.ride[0])?`In B il minimo anteriore è ${labSg(Q.ride[0]-P.ride[0],1)} mm rispetto ad A. I due minimi degli assi possono cadere in istanti diversi: per il beccheggio leggi le altezze allo stesso cursore.`:'Le altezze da terra non sono registrate in questa sessione.');
    more=labStep('Prova · piattaforma','Confronta i minimi alla stessa velocità e in rettilineo. Un picco isolato non è contatto del fondo: serve una compressione ripetuta nello stesso punto con un picco verticale.');btns=[2,6];}
  else{rel='bal';head='Quanto gira a parità di comando';
    tbl=labRow('Sterzo max |'+(typeof twMeta==='function'?twMeta('Steering')[1]:'')+'|',P.steer,Q.steer)+labRow('Imbardata max',P.yaw,Q.yaw,'°/s')+labRow('Laterale max',P.lat,Q.lat,'g',2)+labRow('Velocità minima',P.vmin,Q.vmin,'km/h');
    body=labTg('Ipotesi di bilanciamento','Confronta velocità, sterzo e imbardata allo stesso punto. Più sterzo e meno rotazione a parità di linea e velocità suggeriscono un avantreno in difficoltà. I massimi da soli non bastano.');
    more=labStep('Prova · rotazione','Separa ingresso, centro e trazione. Controlla prima il rilascio del freno. Cerca lo stesso comportamento su tre passaggi comparabili prima di attribuirlo a barre o differenziale.');btns=[1,4];}
  const R=rel&&typeof chqReliability==='function'?chqReliability(B.S,labClean(B.S),rel):null;
  const dts=rep.map(o=>o.dt).sort((a,b)=>a-b),sd=dts.length>1?Math.sqrt(dts.reduce((s,x)=>s+(x-mean(dts))**2,0)/(dts.length-1)):NaN;
  const T=(LS.get('eng:tests',[])||[]).filter(t=>t.lab&&t.lab.trk===LAB.trk&&(t.lab.n===z.n||Math.abs((t.d||0)-(z.s+z.h)/2)<150));
  const spike=[2,3].includes(LAB.mode)&&Q.heaveD!=null?`<button type="button" class="lablink" id="labSpike">Picco verticale B · ${labF(Q.heave,2)} g a ${labF(Q.heaveD,0)} m &nbsp; / &nbsp; Vai al punto →</button>`:'';
  const fast=best?(best.l===A.l&&best.S===A.S?`<small>Miglior tratto · A (G${best.l.num}) in ${labF(best.dt,3)} s</small>`:`<button type="button" class="lablink" id="labFast">Miglior tratto · G${best.l.num}${best.S!==B.S?' ('+esc(best.S.meta?.date||'altra sessione')+')':''} in ${labF(best.dt,3)} s &nbsp; / &nbsp; Usa come A →</button>`):'';
  const top=labTop3(D);
  if(LAB.mode===0&&Math.abs(dd)>=.005){const worst=ph.slice(0,3).sort((a,b)=>dd>0?b.d-a.d:a.d-b.d)[0];
    const where={Ingresso:'in ingresso',Centro:'a centro curva',Uscita:'in uscita'}[worst.n];
    head=`${dd>0?'Perdi':'Guadagni'} ${labF(Math.abs(worst.d),3)} s ${where}`;}
  el.innerHTML=`<div class="labin">${title}<h1>${esc(head)}</h1>
    <div class="labres">${labRow('Misure sul tratto','A · G'+A.l.num,'B · G'+B.l.num,'',0,'H')}${tbl}</div>
    ${LAB.mode<2?`<div class="labph" role="group" aria-label="Delta per fase, B − A">${ph.map((p,j)=>`<button type="button" data-phase="${j}" class="${labCl(p.d)}" title="${p.n} ${p.a}–${p.b} m · A ${labF(p.tA,3)} s · B ${labF(p.tB,3)} s"><small>${p.n}</small><b>${labSg(p.d)}<i> s</i></b></button>`).join('')}</div>`:''}
    ${body}${more}
    <details class="labmore"><summary>Su quanti giri, ipotesi, affidabilità</summary>
      ${labTg('Su quanti giri',dts.length?`${dts.length} giri puliti di B: mediana ${labF(median(dts),3)} s, dispersione ±${labF(sd,3)} s, migliore ${labF(dts[0],3)} s. ${dts.length<3?'Meno di tre: nessuna conclusione.':''}`:'Nessun giro pulito completo.')}
      ${R?labTg('Affidabilità · '+R.label,esc((R.why||[]).join(' · ')||'canali presenti e frequenza sufficiente')):labTg('Affidabilità',dts.length>=3?'Confronto per distanza su giri completi: tempi esatti, distanze stimate dal GPS e dalla velocità.':'Pochi giri: lettura indicativa.')}
      ${labTg('Ipotesi e alternative',LAB.mode<2?'Guida, linea o assetto: con un solo passaggio non si separano. Il delta per fase dice dove guardare, il confronto su più giri dice se si ripete.':'Una misura meccanica descrive il movimento, non la causa: confrontala con linea e velocità prima di cambiare il setup.')}
      ${labTg('Compromesso e verifica',`Una regolazione alla volta. Metrica: tempo del tratto e velocità a ${z.h} m, mediana di tre passaggi comparabili.`)}
      ${T.length?labTg('Prove simili',T.slice(-4).reverse().map(t=>`${esc(t.title||t.lab.n)} · <span class="${t.status==='migliorata'?'good':t.status==='peggiorata'?'bad':'mut'}">${esc(t.status)}</span>`).join('<br>')):''}
      ${top.length?labTg('Dove B perde di più',top.map(o=>`<button type="button" class="lablink" data-z="${o.j}">${esc(o.z.n)} ${labSg(o.v)} s</button>`).join(' · ')):''}
    </details>
    <div class="labmoreline">${spike||(LAB.mode>=2?`<small>${typeof analysisSetup==='function'&&analysisSetup(B.S)?'Setup della sessione associato':'Setup non associato · Ipotesi da verificare'}</small>`:fast)}</div>
    <div class="labquick">${btns.map(k=>`<button type="button" data-mode="${k}">${LAB_MODES[k]} →</button>`).join('')}</div>
    <div class="labact labsm"><button type="button" id="labAsk" class="pri">Segnala un problema</button><button type="button" id="labTest">Salva prova</button><button type="button" id="labVer">Verifica run</button><button type="button" id="labRE" title="Apre la diagnosi del Race Engineer su questa curva">Race Engineer →</button></div>
    <div id="labMsg" class="labmsg" role="status"></div></div>`;
  el.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>labSetMode(+b.dataset.mode));el.querySelectorAll('.labmore [data-z]').forEach(b=>b.onclick=()=>labSelZone(+b.dataset.z));
  el.querySelectorAll('[data-phase]').forEach(b=>b.onclick=()=>{
    const p=ph[+b.dataset.phase];labStop();LAB.lock=true;LAB.peak=null;
    LAB.range=[Math.max(0,p.a-20),Math.min(D.len,p.b+20)];
    labFollow('chart');labSetD((p.a+p.b)/2,true);
    el.querySelectorAll('[data-phase]').forEach(q=>q.setAttribute('aria-pressed',q===b));
  });
  $('#labSpike')&&($('#labSpike').onclick=()=>{LAB.lock=true;LAB.peak=Q.heaveD;labSetD(Q.heaveD,true);});
  $('#labFast')&&($('#labFast').onclick=()=>{TW.SB=best.S;TW.b=best.l.i;LAB.D=null;LAB.view=null;LAB.range=null;LAB.peak=null;RENDER.lab();});
  $('#labAsk').onclick=()=>{LAB.ask={sym:'',z:LAB.z,ph:'',note:'',keep:[]};labSide();};
  $('#labTest').onclick=()=>labTestSave(D,z,null);$('#labVer').onclick=()=>labVerify(D);
  $('#labRE').onclick=()=>{LS.set('eng:focus',{d:Math.round((z.s+z.h)/2),k:z.n,ph:big?.n,at:Date.now()});if(typeof proGo==='function')proGo('eng');else $('#proNav .pn[data-n="eng"]')?.click();};
  var big=ph.slice(0,3).reduce((a,b)=>Math.abs(b.d)>Math.abs(a.d)?b:a);}
function labMsg(h){const m=$('#labMsg');if(m)m.innerHTML=h;}

// ---------- the driver's path: symptom → corner → phase → speed → objective, or a note in your own words ----------
const LAB_SYM=[['us','Sottosterzo'],['os','Sovrasterzo'],['brk','Instabile in frenata'],['trac','Poca trazione in uscita'],['kerb','Cordoli e dossi'],['vmax','Poca velocità di punta']];
const LAB_PH=[['ing','Ingresso'],['cen','Centro curva'],['usc','Uscita']];
const LAB_KEEP=[['rear','Mantieni stabile il posteriore'],['vmax','Non perdere velocità di punta'],['trac','Trazione sicura'],['front','Anteriore preciso'],['long','Stint lunghi costanti']];
// the note is read here, on the PC: words for the symptom, the phase, the corner and what to keep
function labParse(t,Z){t=norm(t||'');const o={};
  if(/sottosterz|non gira|scivola davanti|anteriore (che )?(scivola|non)|allarga/.test(t))o.sym='us';else if(/sovrasterz|scoda|gira troppo|posteriore (che )?(scappa|parte|nervos)/.test(t))o.sym='os';
  else if(/frenat.*(instabil|nervos|blocc)|instabil.*frenat/.test(t))o.sym='brk';else if(/trazion|patti?n/.test(t))o.sym='trac';else if(/cordol|doss|salt/.test(t))o.sym='kerb';else if(/velocita (di )?punta|rettilineo|lento in rettilineo/.test(t))o.sym='vmax';
  if(/ingresso|inserimento|frenat|rilascio/.test(t))o.ph='ing';else if(/centro|percorrenza|corda|apice/.test(t))o.ph='cen';else if(/uscita|trazion|riapertura/.test(t))o.ph='usc';
  Z.forEach((z,j)=>{if(o.z==null&&t.includes(norm(z.n)))o.z=j;});
  o.keep=[];if(/(mantenere|tenere|stabile).{0,20}posterior|posteriore stabile/.test(t))o.keep.push('rear');if(/velocita (di )?punta|rettilineo/.test(t)&&o.sym!=='vmax')o.keep.push('vmax');if(/trazione (sicura|buona)/.test(t)&&o.sym!=='trac')o.keep.push('trac');if(/anteriore preciso|precisione/.test(t))o.keep.push('front');if(/stint|costan|usura/.test(t))o.keep.push('long');
  return o;}
function labAskHTML(D){const a=LAB.ask,sel=(id,opts,v,ph)=>`<select id="${id}"><option value="">${ph}</option>${opts.map(([k,l])=>`<option value="${k}" ${String(v)===String(k)?'selected':''}>${l}</option>`).join('')}</select>`;
  const res=a.sym?labAskResult(D):'';
  return `<div class="labin"><div class="labline"><div class="ey hot">Percorso pilota</div><button type="button" class="lablink" id="labAskX">Chiudi ✕</button></div>
    <h1>Cosa senti in macchina?</h1>
    <label class="lablab">Scrivilo con parole tue <small>(resta su questo PC)</small><textarea id="labNote" rows="2" placeholder="Es. Sottosterzo ad Ascari a centro curva, voglio mantenere stabile il posteriore">${esc(a.note||'')}</textarea></label>
    <div class="labform"><label>Sintomo ${sel('labSym',LAB_SYM,a.sym,'—')}</label><label>Curva ${sel('labAz',D.Z.map((z,j)=>[j,z.n]),a.z,'—')}</label><label>Fase ${sel('labPhS',LAB_PH,a.ph,'tutte')}</label></div>
    <fieldset class="labkeep"><legend>Cosa vuoi mantenere</legend>${LAB_KEEP.map(([k,l])=>`<label><input type="checkbox" value="${k}" ${a.keep.includes(k)?'checked':''}> ${l}</label>`).join('')}</fieldset>
    ${res}<div id="labMsg" class="labmsg" role="status"></div></div>`;}
function labAskBind(D){const a=LAB.ask,rd=()=>{a.sym=$('#labSym').value;a.z=$('#labAz').value===''?null:+$('#labAz').value;a.ph=$('#labPhS').value;a.keep=[...document.querySelectorAll('.labkeep input:checked')].map(x=>x.value);a.note=$('#labNote').value;};
  $('#labAskX').onclick=()=>{LAB.ask=null;labSide();};
  // re-rendered after the event: the field that fired it must still be in the page while the browser finishes with it
  const go=()=>setTimeout(()=>{if(a.z!=null&&a.z!==LAB.z){LAB.z=a.z;LAB.d=null;LAB.view=null;LAB.range=null;labUpdate();}else labSide();},0);
  ['#labSym','#labAz','#labPhS'].forEach(s=>$(s).onchange=()=>{rd();go();});
  document.querySelectorAll('.labkeep input').forEach(x=>x.onchange=()=>{rd();go();});
  $('#labNote').onchange=()=>{rd();const p=labParse(a.note,D.Z);if(p.sym)a.sym=p.sym;if(p.ph)a.ph=p.ph;if(p.z!=null)a.z=p.z;p.keep.forEach(k=>{if(!a.keep.includes(k))a.keep.push(k);});go();};
  $('#labAskTest')&&($('#labAskTest').onclick=()=>labTestSave(D,D.Z[a.z??LAB.z],LAB.askRes));
  $('#labAskSvm')&&($('#labAskSvm').onclick=()=>labSvmPanel(D,LAB.askRes));}
// the answer card: what, where, how many laps, values, hypotheses, reliability, first test, compromise, metric
function labAskResult(D){const a=LAB.ask,z=D.Z[a.z??LAB.z],S=D.B.S,laps=labClean(S),ref=S.best||laps[0];
  const map={us:['us',null],os:['os',null],brk:['os','ing'],trac:['os','usc']};const [kind,fph]=map[a.sym]||[null,null];const grp=a.ph||fph||'';
  let items=[];if(kind&&ref&&typeof enHandling==='function'&&laps.length){const H=enHandling(S,laps,ref);items=(H.items||[]).filter(i=>i.kind===kind&&(!grp||i.grp===grp)&&i.dApex>=z.s-40&&i.dApex<=z.h+40).sort((x,y)=>y.freq*Math.abs(y.size)-x.freq*Math.abs(x.size));}
  const it=items[0]||null;const prof={...EN_PROF_DEF};['rear','vmax','trac','front','long'].forEach(k=>{if(!a.keep.includes(k))prof[k]=null;});
  const fx=kind?(enFixes({kind,grp:it?.grp||grp||'cen',cls:it?.cls,spin:it?.spin,tcOn:it?.tcOn},prof)):[];const first=fx.find(f=>!f.clash)||null;
  const R=typeof chqReliability==='function'?chqReliability(S,laps,a.sym==='kerb'?'kerb':'bal'):null;const P=labMet(D.A.S,D.A.l,z,D.len),Q=labMet(S,D.B.l,z,D.len);
  const symL=(LAB_SYM.find(s=>s[0]===a.sym)||[])[1]||'',phL=(LAB_PH.find(p=>p[0]===(it?.grp||grp))||[])[1]||'tutte le fasi';
  LAB.askRes={item:it,fix:it&&it.verdict!=='guida'?first:null,sym:a.sym,ph:it?.grp||grp,note:a.note,z};
  const vals=labRow('Velocità minima',P.vmin,Q.vmin,'km/h')+labRow('Sterzo max',P.steer,Q.steer,'',1)+labRow('Imbardata max',P.yaw,Q.yaw,'°/s')+labRow('Tempo del tratto',P.dt,Q.dt,'s',3);
  let cause;if(['kerb','vmax'].includes(a.sym))cause=a.sym==='kerb'?'Apri Sospensioni e Ammortizzatori su questa curva: corsa, carico gomma e velocità della sospensione dicono se l’auto assorbe o rimbalza.':'Confronta la velocità a fine rettilineo e il gas al 100%: la velocità di punta dipende anche da scia, ala e uscita dalla curva prima.';
  else if(!it)cause=`Causa indeterminata: nei ${laps.length} giri puliti nessun ${symL.toLowerCase()} supera la soglia in ${esc(z.n)} (${phL.toLowerCase()}). Niente lo attribuisce alla guida o all’assetto: ripeti tre passaggi comparabili e confronta frenata, linea e gas.`;
  else cause=`${ENGD_K[it.kind]} in ${phL.toLowerCase()} in ${Math.round(it.freq*100)}% dei ${it.n} giri misurati (${enSz(it.size,it.unit)} oltre il ${it.unit==='deg'?'normale':'riferimento'}). Esito del motore: <b>${esc(it.verdict)}</b>${it.why?' · '+esc(it.why):''}.`;
  return `<div class="labcard"><div class="labline"><b>${esc(symL)} · ${esc(z.n)} · ${esc(phL)}</b><small>${z.s}–${z.h} m</small></div>
    <div class="labres">${labRow('Valori sul tratto','A · G'+D.A.l.num,'B · G'+D.B.l.num,'',0,'H')}${vals}</div>
    ${labTg('Cosa dicono i dati',cause)}
    ${fx.length?labTg('Ipotesi e alternative',fx.map(f=>`<span class="${f.clash?'mut':''}">${esc(f.label)}: ${esc(f.dir)} → ${esc(f.gain)}${f.clash?' <i>(in conflitto con ciò che vuoi mantenere)</i>':''}</span>`).join('<br>')):''}
    ${R?labTg('Affidabilità · '+R.label,esc((R.why||[]).join(' · ')||'canali presenti')):''}
    ${labStep('Prima prova',first&&it&&it.verdict!=='guida'?`Una sola regolazione: ${esc(first.label)} ${esc(first.dir)}. Compromesso: ${esc(first.cost)}.`:'A setup invariato: tre passaggi comparabili cercando lo stesso punto di frenata e una riapertura più continua.')}
    ${labTg('Metrica di verifica',`Tempo di ${esc(z.n)} e velocità a ${z.h} m: mediana su almeno tre giri puliti, confrontata con questa sessione.`)}
    <div class="labact"><button type="button" class="pri" id="labAskTest">Salva prova</button>${first&&it?'<button type="button" id="labAskSvm">Genera copia setup</button>':''}</div></div>`;}

// ---------- tests: saved in the same programme as the Race Engineer (LS 'eng:tests'), checked at the next run ----------
function labTestSave(D,z,x){const S=D.B.S,rep=labRep(D,z),su=typeof analysisSetup==='function'?analysisSetup(S):null;const T=LS.get('eng:tests',[])||[];
  const now=x?.fix&&su?setupVal(su,x.fix.key,x.fix.sec):null;
  const t=x?.item&&typeof enTestNew==='function'?enTestNew(x.item,S,x.fix,now):{id:Date.now()+'-lab',at:Date.now(),car:S.meta?.car||'',trk:S.meta?.venue||'',sid:S.id,k:z.n,d:Math.round((z.s+z.h)/2),kind:'lab',grp:x?.ph||'',fix:x?.fix?{key:x.fix.key,label:x.fix.label,dir:x.fix.dir,cost:x.fix.cost,now}:null,before:{size:0,freq:0,n:rep.length,vals:[]},status:'da provare',res:null};
  t.lab={trk:LAB.trk,n:z.n,fs:z.s/D.len,fh:z.h/D.len,before:rep.map(o=>o.dt),laps:labClean(S).map(l=>l.time),drv:(S.meta?.driver||'').replace(/#\d+$/,''),phys:S.meta?.version||S.meta?.physics||'',cfg:su?svmHash(su.text||setupText(su)):'',note:x?.note||'',sym:x?.sym||''};
  t.title=`${z.n}${x?.sym?' · '+(LAB_SYM.find(s=>s[0]===x.sym)||[])[1]:''}${t.fix?' · '+t.fix.label+' '+t.fix.dir:' · prova di guida'}`;
  T.push(t);LS.set('eng:tests',T);labMsg(`Prova salvata: <b>${esc(t.title)}</b>. Alla prossima sessione con questa auto e pista apri «Verifica run».`);}
// the check: the section's time on the clean laps of a later session vs the ones saved. Median, spread, sample
function labTestCheck(t,S){if(!t.lab||t.sid===S.id)return null;if(t.trk&&S.meta?.venue&&norm(t.trk)!==norm(S.meta.venue))return null;if(t.car&&S.meta?.car&&typeof carSame==='function'&&carSame(t.car,S.meta.car)===false)return null;
  const ref=S.best||labClean(S)[0];if(!ref)return null;const L=lapGrid(S,ref,2).len,z={n:t.lab.n,s:Math.round(t.lab.fs*L/2)*2,h:Math.round(t.lab.fh*L/2)*2};
  const after=labClean(S).map(l=>labMet(S,l,z,L).dt).filter(Number.isFinite),r=vdCompare(t.lab.before,after,{better:-1,minN:3});
  const st=r.verdict==='migliorato'?'migliorata':r.verdict==='peggiorato'?'peggiorata':'inconcludente';const sd=x=>Number.isFinite(x)?'±'+labF(x,3):'';
  return {sid:S.id,status:st,why:`${t.lab.n}: mediana ${labF(median(t.lab.before),3)} → ${labF(after.length?median(after):NaN,3)} s (${sd(r.sA)} / ${sd(r.sB)}, ${r.nA} e ${r.nB} giri)${r.why?' · '+r.why:''}`,after:{size:0,freq:0,n:after.length}};}
function labVerify(D){const S=D.B.S,T=LS.get('eng:tests',[])||[];let n=0,out=[];
  T.forEach(t=>{if(!t.lab||t.status!=='da provare')return;const r=labTestCheck(t,S);if(!r)return;n++;out.push(`<b>${esc(t.title)}</b>: <span class="${r.status==='migliorata'?'good':r.status==='peggiorata'?'bad':'mut'}">${r.status}</span> · ${esc(r.why)}`);
    if(r.status!=='inconcludente'||r.after.n>=3){t.status=r.status;t.res={...r,at:Date.now()};}});
  if(n)LS.set('eng:tests',T);
  const hist=T.filter(t=>t.lab&&t.lab.trk===LAB.trk&&t.status!=='da provare').slice(-5).reverse().map(t=>`${esc(t.title)} · <span class="${t.status==='migliorata'?'good':t.status==='peggiorata'?'bad':'mut'}">${t.status}</span>`);
  labMsg(n?out.join('<br>'):`Nessuna prova da verificare con questa sessione: le prove si controllano su una sessione successiva con la stessa auto e pista.${hist.length?'<br><small>Storico: '+hist.join(' · ')+'</small>':''}`);}

// ---------- a copy of the setup with ONE change: index ±1 only when the step is known ----------
function labSvmPlan(S,fix){const su=typeof analysisSetup==='function'?analysisSetup(S):null;if(!su)return {why:'Serve il setup confermato della sessione (Setup → conferma il .svm usato): senza, nessuna copia.'+(S.src?.setup||S.meta?.setup?' Il setup nel DuckDB non è un .svm e non si esporta.':'')};
  if(typeof suCarMatch==='function'&&suCarMatch(S,su)===false)return {why:'Il setup confermato è di un’altra auto: niente copia.'};
  let sec=null,it=null;for(const [s,items] of Object.entries(su.sec)){const x=items.find(i=>i.key===fix.key);if(x){sec=s;it=x;break;}}
  if(!it)return {why:`Il parametro ${fix.label} non c’è in questo setup.`};if(/N\/A|N\/D|Non regolabile|Non-adjustable|Fixed/i.test(it.disp))return {why:`${fix.label}: non regolabile su questa auto.`};
  const ix=parseInt(it.raw,10);if(!Number.isFinite(ix))return {why:`${fix.label}: valore non numerico nel .svm.`};
  const Lc=typeof libLearn==='function'?libLearn():{},car=Object.keys(Lc).find(c=>norm(c)===norm(su.car))||Object.keys(Lc).find(c=>typeof carSame==='function'&&carSame(c,su.car)===true);const K=car?Lc[car].keys[sec+'|'+fix.key]:null;
  if(!K||K.disp.size<2)return {why:`Per sapere in che verso va l’indice di ${fix.label} serve almeno un altro setup di questa auto in Libreria: nessun click inventato.`};
  const up=/più rigid|più blocc|più incidenz|più alto|verso il posterior/.test(fix.dir)?1:/più morbid|meno blocc|meno incidenz|più bass|verso l.anterior/.test(fix.dir)?-1:0;if(!up)return {why:`Direzione di ${fix.label} non traducibile in un indice.`};
  // the brake balance reads «front:rear»: toward the rear is a smaller first number
  const dirNum=fix.key==='RearBrakeSetting'?-up:up,nx=ix+dirNum*(K.sign||1);
  if(nx<K.min||nx>K.max)return {why:`${fix.label}: il passo successivo (${nx}) è fuori dai valori visti per questa auto (${K.min}–${K.max}).`};
  return {su,sec,key:fix.key,ix,nx,from:it.disp,to:(typeof genDisp==='function'?genDisp(K,nx):null)||'indice '+nx,known:K.disp.has(nx)};}
function labSvmPanel(D,x){if(!x?.fix){labMsg('Nessuna regolazione proposta per questo sintomo.');return;}const p=labSvmPlan(D.B.S,x.fix);if(!p.su){labMsg(esc(p.why));return;}
  const tc=typeof suTeleCheck==='function'?suTeleCheck(D.B.S,p.su):null;
  labMsg(`<div class="labsvm"><b>Copia del setup · una modifica</b>
    <div class="labst"><span>${esc(x.fix.label)}<small>[${esc(p.sec)}]</small></span><span>${esc(p.from)}</span><span>${esc(p.to)}${p.known?'':' <i class="labtag" title="valore stimato dai setup in Libreria">S</i>'}</span></div>
    <p>Effetto atteso: ${esc(x.fix.gain)}. Rischio: ${esc(x.fix.cost)}.${tc?' Compatibilità con la telemetria: '+esc(tc.st)+'.':''} Tutto il resto del file resta com’è, sezioni sconosciute comprese.</p>
    <div class="labact"><button type="button" class="pri" id="labSvmGo">Scarica .svm</button></div></div>`);
  $('#labSvmGo').onclick=()=>{let sec='';const txt=p.su.text.split(/\r?\n/).map(line=>{const m=line.trim().match(/^\[(.+)\]$/);if(m){sec=m[1];return line;}
      const kv=line.match(/^(\s*)([^=\/]+)=([^/]*)(\/\/.*)?$/);if(!kv||sec!==p.sec||kv[2].trim()!==p.key)return line;return `${kv[1]}${p.key}=${p.nx}//${p.to}`;}).join('\r\n');
    const name=(p.su.name||'setup').replace(/\.svm$/i,'')+' - DE prova '+norm(x.fix.label).replace(/\s+/g,'-')+'.svm';
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([txt],{type:'text/plain'}));a.download=name;document.body.appendChild(a);a.click();a.remove();
    labTestSave(D,x.z||labZ(),x);};}

// ---------- checkpoints: rename, move, add, notes, restore ----------
function labCpHTML(D){const own=!!LS.get('lab:cp:'+LAB.trk,null);
  return `<div class="labin"><div class="labline"><div class="ey hot">Curve di ${esc(D.A.S.meta?.venue||'questa pista')}</div><button type="button" class="lablink" id="labCpX">Chiudi ✕</button></div>
    <h1>Curve e checkpoint</h1><p class="small">Distanze sul giro A. Trascina i bordi della curva scelta nei grafici, oppure scrivi i metri. ${own?'Elenco personale salvato per questa pista.':'Elenco riconosciuto in automatico.'}</p>
    <div class="labcps">${D.Z.map((z,j)=>`<div class="labcp ${j===LAB.z?'on':''}" data-j="${j}"><input aria-label="Nome" value="${esc(z.n)}" data-f="n"><input aria-label="Inizio (m)" type="number" step="10" value="${z.s}" data-f="s"><input aria-label="Fine (m)" type="number" step="10" value="${z.h}" data-f="h"><button type="button" class="labbtn" data-del="${j}" title="Togli questa curva" aria-label="Togli ${esc(z.n)}">✕</button><input aria-label="Nota" class="labcpn" placeholder="Nota (es. cordolo alto in uscita)" value="${esc(z.note||'')}" data-f="note"></div>`).join('')}</div>
    <div class="labact"><button type="button" class="pri" id="labCpSave">Salva</button><button type="button" id="labCpAdd">Aggiungi al cursore</button><button type="button" id="labCpReset">Ripristina automatiche</button></div><div id="labMsg" class="labmsg" role="status"></div></div>`;}
function labCpBind(D){const save=Z=>{Z=Z.filter(z=>z.h-z.s>=20).sort((a,b)=>a.s-b.s);labZonesSave(D.A.S,D.A.l,Z);LAB.D=null;labUpdate();};
  const read=()=>[...document.querySelectorAll('.labcp')].map(r=>{const g=f=>r.querySelector(`[data-f="${f}"]`).value;return {n:g('n').trim()||'Curva',s:labCap(+g('s'),0,D.len),h:labCap(+g('h'),0,D.len),note:g('note').trim()};});
  $('#labCpX').onclick=()=>{LAB.edit=false;LAB.range=null;labUpdate();};$('#labCpSave').onclick=()=>save(read());
  $('#labCpAdd').onclick=()=>{const Z=read(),d=LAB.d;Z.push({n:'Curva '+(Z.length+1),s:labCap(Math.round((d-100)/10)*10,0,D.len),h:labCap(Math.round((d+100)/10)*10,0,D.len),note:''});save(Z);};
  $('#labCpReset').onclick=()=>{LS.set('lab:cp:'+LAB.trk,null);LS.set('lab:lbl:'+LAB.trk,null);LAB.D=null;labUpdate();};
  document.querySelectorAll('.labcp [data-del]').forEach(b=>b.onclick=()=>{const Z=read();Z.splice(+b.dataset.del,1);if(Z.length)save(Z);});
  document.querySelectorAll('.labcp').forEach(r=>r.onfocusin=()=>{const j=+r.dataset.j;if(j!==LAB.z){LAB.z=j;LAB.d=null;LAB.view=null;labDraw();document.querySelectorAll('.labcp').forEach(x=>x.classList.toggle('on',x===r));}});}

// ---------- gestures: the map follows the mouse 1:1 at every rotation, the graphs share the cursor ----------
function labBind(D){const tr=$('#labTr'),ch=$('#labCh'),ov=$('#labOv');let drag=null,cd=null,lb=null;
  $('#labA').onchange=e=>{const [id,i]=e.target.value.split('|');TW.SB=byId(id);TW.b=+i;LAB.D=null;LAB.view=null;LAB.range=null;LAB.peak=null;LAB.d=null;RENDER.lab();};
  $('#labB').onchange=e=>{const [id,i]=e.target.value.split('|');TW.SA=byId(id);TW.a=+i;LAB.D=null;LAB.view=null;LAB.range=null;LAB.peak=null;LAB.d=null;RENDER.lab();};
  $('#labSwap').onclick=()=>{[TW.SA,TW.SB]=[TW.SB,TW.SA];[TW.a,TW.b]=[TW.b,TW.a];LAB.D=null;LAB.view=null;LAB.range=null;LAB.peak=null;LAB.d=null;RENDER.lab();};
  $('#labZm').onclick=()=>labZoom(1/1.34);$('#labZp').onclick=()=>labZoom(1.34);$('#labCen').onclick=labCenter;
  $('#labRes').onclick=tr.ondblclick=()=>{LAB.lock=false;LAB.peak=null;LAB.d=null;LAB.view=null;LAB.range=null;labUpdate();};
  $('#labRot').onclick=()=>{LAB.rot=(LAB.rot+1)%4;LAB.view=null;labSave();labDraw();};
  $('#labFol').onclick=()=>{LAB.follow=!LAB.follow;$('#labFol').classList.toggle('on',LAB.follow);$('#labFol').setAttribute('aria-pressed',LAB.follow);if(LAB.follow)labFollow('map');else LAB.range=null;labSave();labDraw();};
  $('#labFs').onclick=()=>{const p=$('#labMapP');if(document.fullscreenElement)document.exitFullscreen();else p.requestFullscreen?.();};
  $('#labPlay').onclick=labPlay;
  ov.onpointerdown=e=>{const [x,y]=labPt(e);const h=(LAB.lbl||[]).find(o=>x>=o.x&&x<=o.x+o.w&&Math.abs(y-o.y)<=8);if(h){ov.setPointerCapture(e.pointerId);lb={h,x,y,m:false};}};
  ov.onpointermove=e=>{if(!lb)return;const [x,y]=labPt(e);if(Math.hypot(x-lb.x,y-lb.y)>3)lb.m=true;if(lb.m){const o=LS.get('lab:lbl:'+LAB.trk,{}),w=ov.clientWidth,h=ov.clientHeight;o[lb.h.n]=[(lb.h.x+(x-lb.x)-lb.h.px)/w,(lb.h.y+(y-lb.y)-lb.h.py)/h];LS.set('lab:lbl:'+LAB.trk,o);labDraw();}};
  ov.onpointerup=e=>{const was=lb;lb=null;if(was&&was.m)return;if(!LAB.ovf)return;const [x,y]=labPt(e);let bj=0,u=Infinity;for(let i=0;i<D.n;i+=2){const [a,b]=LAB.ovf.xy(i),w=(a-x)**2+(b-y)**2;if(w<u){u=w;bj=i;}}
    const j=bj*2,pk=D.Z.map(q=>Math.max(0,q.s-j,j-q.h));labSelZone(pk.indexOf(Math.min(...pk)));};
  tr.onpointerdown=e=>{if(!LAB.cf)return;tr.setPointerCapture(e.pointerId);const [x,y]=labPt(e);drag={x,y,vx:LAB.view.x,vy:LAB.view.y,m:false};};
  tr.onpointermove=e=>{const f=LAB.cf;if(!f)return;const [x,y]=labPt(e);
    if(drag){if(Math.hypot(x-drag.x,y-drag.y)>3)drag.m=true;if(drag.m){LAB.view.x=drag.vx-(x-drag.x)/f.sc;LAB.view.y=drag.vy-(y-drag.y)/f.sc;labBound();labFollow('map');labDraw();}}
    else if(!LAB.lock&&!LAB.play){const z=labZ();let bj=f.lo,u=Infinity;for(let i=f.lo;i<=f.hi;i++){const [a,b]=f.conv(f.C.x[i],f.C.y[i]),w=(a-x)**2+(b-y)**2;if(w<u){u=w;bj=i;}}LAB.d=labCap(bj*2,z.s,z.h);LAB.peak=null;labDraw();}};
  tr.onpointerup=e=>{const f=LAB.cf;if(drag&&!drag.m&&f){const [x,y]=labPt(e);let bj=f.lo,u=Infinity;for(let i=f.lo;i<=f.hi;i++){const [a,b]=f.conv(f.C.x[i],f.C.y[i]),w=(a-x)**2+(b-y)**2;if(w<u){u=w;bj=i;}}LAB.lock=true;LAB.peak=null;labSetD(bj*2);}drag=null;};
  tr.onpointercancel=tr.onlostpointercapture=()=>{drag=null;};
  tr.onwheel=e=>{e.preventDefault();const [x,y]=labPt(e);labZoom(e.deltaY<0?1.26:1/1.26,x,y);};
  // graphs: hover moves the cursor (until fixed), click fixes it and snaps to a peak of the samples nearby
  const dAt=x=>{const r=LAB.cr;return r.lo+(x-r.x0)/(r.x1-r.x0)*(r.hi-r.lo);};
  const nearPeak=(x,y)=>{const r=LAB.cr;if(!r)return null;const row=Math.floor(y/r.rh),s=r.SS[row];if(!s||s.kind!=='n'||!s.ok)return null;const nat=labNat(D.B.S,D.B.l,s.key,D.len,r.lo,r.hi);if(!nat)return null;
    const d0=dAt(x-6),d1=dAt(x+6);let best=null;nat.d.forEach((d,i)=>{if(d<d0||d>d1)return;const v=Math.abs(nat.v[i]);if(!best||v>best.v)best={d,v};});return best;};
  ch.onpointerdown=e=>{if(!LAB.cr)return;ch.setPointerCapture(e.pointerId);const [x,y]=labPt(e);
    if(LAB.edit){const z=labZ(),X=m=>LAB.cr.x0+(m-LAB.cr.lo)/(LAB.cr.hi-LAB.cr.lo)*(LAB.cr.x1-LAB.cr.x0);if(Math.abs(x-X(z.s))<7)cd={b:'s'};else if(Math.abs(x-X(z.h))<7)cd={b:'h'};if(cd)return;}
    if(x<LAB.cr.x0-5)return;LAB.lock=true;const pk=nearPeak(x,y);if(pk){LAB.peak=pk.d;labSetD(pk.d,true);}else{LAB.peak=null;labSetD(dAt(x),true);}};
  ch.onpointermove=e=>{if(!LAB.cr)return;const [x]=labPt(e);if(cd){const z=labZ();z[cd.b]=Math.round(dAt(x)/10)*10;labDraw();return;}if(x<LAB.cr.x0-5)return;if(!LAB.lock||e.buttons&1){LAB.peak=null;labSetD(dAt(x),true);}};
  ch.onpointerup=()=>{if(cd){cd=null;const Z=D.Z.map(z=>({...z}));labZonesSave(D.A.S,D.A.l,Z.filter(z=>z.h-z.s>=20).sort((a,b)=>a.s-b.s));LAB.D=null;labUpdate();}};
  ch.ondblclick=()=>{LAB.lock=false;LAB.peak=null;labDraw();};
  // a separate lens on the graphs: the wheel zooms the distance around the mouse (with «Segui» the map goes along)
  ch.onwheel=e=>{if(!LAB.cr)return;e.preventDefault();const [x]=labPt(e),z=labZ(),r=LAB.range||[z.s,z.h],m=dAt(x),k=e.deltaY<0?1/1.25:1.25;let lo=m-(m-r[0])*k,hi=m+(r[1]-m)*k;
    if(hi-lo<40){const c=(lo+hi)/2;lo=c-20;hi=c+20;}lo=Math.max(0,lo);hi=Math.min(D.len,hi);LAB.range=[Math.round(lo),Math.round(hi)];labFollow('chart');labDraw();};
  if(LAB.edit){const z=labZ();LAB.range=[Math.max(0,z.s-120),Math.min(D.len,z.h+120)];}
  if(window.ResizeObserver){LAB.ro?.disconnect();LAB.ro=new ResizeObserver(()=>labDraw());LAB.ro.observe($('#v-lab .labdesk'));}}
document.addEventListener('keydown',e=>{if(typeof curView!=='function'||curView()!=='lab'||LAB.tab>1)return;if(['SELECT','INPUT','TEXTAREA'].includes(e.target.tagName))return;
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();LAB.lock=true;LAB.peak=null;labSetD((LAB.d||0)+(e.key==='ArrowRight'?1:-1)*(e.shiftKey?20:2),true);}
  else if(e.key==='Escape'){if(document.fullscreenElement)return;LAB.lock=false;LAB.peak=null;labStop();labDraw();}});

// ---------- Fonti: the three files of a session side by side, who gives what, how the numbers are made ----------
// effective rate: how often the value really changes (a 100 Hz channel that repeats each sample twice is 50 Hz)
// from the gaps between two changes while the value moves (the shortest common gap): flat stretches do not count
function labEffHz(c,l,name){if(!c?.v||!l)return '—';const i0=Math.max(1,Math.floor(l.t0*c.f)),i1=Math.min(c.v.length-1,Math.floor((l.t0+l.time)*c.f));const G=[];let last=-1;
  for(let i=i0;i<=i1;i++)if(c.v[i]!==c.v[i-1]){if(last>=0&&i-last<=Math.max(2,c.f/2))G.push(i-last);last=i;}
  if(typeof STEP_CH!=='undefined'&&STEP_CH.test(name||''))return G.length||last>=0?'a evento':'costante nel giro';if(G.length<10)return last<0?'costante nel giro':'a evento';
  G.sort((a,b)=>a-b);return c.f/G[Math.floor(G.length*0.2)];}
// the files behind a session: M = MoTeC, K = DuckDB (either can be missing), X = the driver's laps in the results XML
function labSrcSet(S){const so=typeof srcOf==='function'?srcOf(S):null,P=so?.P||S,D=so?.D||null,mt=srcFmt(P)==='MoTeC';return {so,P,D,M:mt?P:null,K:mt?D:P,X:P.merged||S.merged||null};}
// one row per lap: the time each file gives it. MoTeC and DuckDB: as recorded (l.rec), before the official time takes over
function labSrcLaps(F){const own=l=>l?(l.rec??l.time):NaN;
  return F.P.laps.filter(l=>l.complete||l.twin!=null).map(l=>{const t=F.D&&l.twin!=null?F.D.laps.find(x=>x.i===l.twin):null,p=own(l),d=own(t);const m=F.M?p:NaN,k=F.M?d:p,x=l.x&&Number.isFinite(l.x.time)?l.x.time:NaN;
    const V=[m,k,x].filter(Number.isFinite);return {l,t,m,k,x,gap:V.length>1?Math.max(...V)-Math.min(...V):NaN};});}
const LAB_GAP=.005;   // s: files that agree stay well below (the XML rounds to 0.1 ms, the channels to one sample)
// what the results say of a lap, in words
function labLapNote(l){const x=l.x;if(!x)return l.invalid?'<span class="bad">non valido</span>':'';const o=[];if(x.invalid||l.invalid)o.push('<span class="bad">non valido</span>');if(x.pit)o.push('sosta');const k=(x.ev||[]).filter(e=>e.k==='hit').length;if(k)o.push(k===1?'1 contatto':k+' contatti');
  if((x.ev||[]).some(e=>e.k==='pen'))o.push('penalità');return o.join(' · ');}
// one lap, the same quantities in the three files; the results only write some of them
function labSrcOne(F,r){const end=(S,l,n)=>{const c=S&&srcOwn(S,n);if(!c?.v||!l||S.deadCh?.[n])return NaN;const a=Math.max(0,Math.round(l.t0*c.f)),b=Math.min(c.v.length-1,Math.round((l.t0+l.time)*c.f)-1);return [c.v[a],c.v[b],a,b,c];};
  const top=(S,l)=>{const e=end(S,l,'Ground Speed');if(!e.length)return NaN;let m=-1;for(let i=e[2];i<=e[3];i++)if(e[4].v[i]>m)m=e[4].v[i];return m;};
  const used=(S,l,n)=>{const e=end(S,l,n);return e.length?e[0]-e[1]:NaN;},grow=(S,l,n)=>-used(S,l,n),lm=F.M?r.l:null,lk=F.M?r.t:r.l,x=r.l.x||{},sec=(S,l)=>S&&l?twLapSectors(S,l)||[]:[];
  const sm=sec(F.M,lm),sk=sec(F.K,lk),out=[['Tempo sul giro',r.m,r.k,r.x,3,'s',LAB_GAP]];[0,1,2].forEach(i=>out.push(['Settore '+(i+1),sm[i],sk[i],[x.s1,x.s2,x.s3][i],3,'s',.02]));
  out.push(['Velocità massima',top(F.M,lm),top(F.K,lk),x.top,1,'km/h',1],['Carburante usato',used(F.M,lm,'Fuel Level'),used(F.K,lk,'Fuel Level'),NaN,2,'L',.05],
    ['Energia virtuale usata',used(F.M,lm,'Virtual Energy'),used(F.K,lk,'Virtual Energy'),x.veUsed*100,2,'%',.1]);
  [['FL','ant. sx'],['FR','ant. dx'],['RL','post. sx'],['RR','post. dx']].forEach(([w,t])=>out.push(['Usura gomma '+t,grow(F.M,lm,'Tyre Wear '+w),grow(F.K,lk,'Tyre Wear '+w),NaN,2,'%',.05]));
  return out.filter(v=>[v[1],v[2],v[3]].some(Number.isFinite));}
// who gives what: rows of a group (or of a search), with the mean over the lap in each file
const LAB_XML=[['gar','Tempo ufficiale',x=>labTm(x.time)],['gar','Giro valido',x=>x.invalid?'no':'sì'],['gar','Posizione a fine giro',x=>Number.isFinite(x.pos)&&x.pos>0?x.pos+'°':'—'],['gar','Contatti e penalità',x=>String((x.ev||[]).filter(e=>e.k==='hit'||e.k==='pen').length)],['gom','Nome della mescola',x=>x.fc?(x.rc&&x.rc!==x.fc?x.fc+' / '+x.rc:x.fc):'—']];
function labWhoHTML(F,r){const g=LAB.sg||'gom',q=(LAB.sq||'').trim(),A=chOwn(F.M),B=chOwn(F.K),all=chRows([A,B],q?null:g,q),L=all.slice(0,60);
  const lm=F.M?r?.l:null,lk=F.M?r?.t:r?.l,val=(S,l,e,R)=>{if(!e)return '<span class="mut">—</span>';if(!l)return 'sì';const ks=Object.keys(e.ch),v=ks.map(w=>chLapMean(S,l,e.ch[w],srcOwn(S,e.ch[w])));if(!v.some(Number.isFinite))return 'sì';return v.map(x=>labF(x,R.dec)).join(' <i>·</i> ');};
  const xs=F.X&&r?.l.x?LAB_XML.filter(([k,l])=>q?q.toLowerCase().split(/\s+/).every(w=>l.toLowerCase().includes(w)):k===g):[];
  const only=(a,b)=>a&&!b?'solo MoTeC':b&&!a?'solo DuckDB':'';
  // the file the app reads for this signal once the two are one session
  const both=!!(F.so&&F.M&&F.K),used=(a,b)=>!a||F.P.src?.filled?.includes(Object.values(a.ch)[0])?'DuckDB':'MoTeC';
  return `<table class="labwho"><thead><tr><th>Dato</th>${both?'<th>In uso</th>':''}<th>MoTeC</th><th>DuckDB</th>${xs.length?'<th>XML</th>':''}</tr></thead><tbody>${xs.map(([,l,f])=>`<tr><td>${l}${both?'':' <em>solo XML</em>'}</td>${both?'<td>XML</td>':''}<td class="mut">—</td><td class="mut">—</td><td>${f(r.l.x)}</td></tr>`).join('')}${L.map(R=>{const a=A.get(R.id),b=B.get(R.id),o=only(a,b),hz=e=>e?`<small${e.calc?' title="Ricavato da un altro dato dello stesso file"':''}>${labF(e.f,0)} Hz${e.calc?' *':''}</small>`:'';
    return `<tr title="${esc(R.names.join(' · '))}"><td>${esc(R.label)}${R.unit?` <span class="mut">${esc(R.unit)}</span>`:''}${o&&F.M&&F.K&&!both?` <em>${o}</em>`:''}</td>${both?`<td>${used(a,b)}</td>`:''}<td>${val(F.M,lm,a,R)}${hz(a)}</td><td>${val(F.K,lk,b,R)}${hz(b)}</td>${xs.length?'<td class="mut">—</td>':''}</tr>`;}).join('')}</tbody></table>
    ${!L.length&&!xs.length?`<p>${q?'Nessun dato con questo nome':'Nessun dato di questo gruppo nei file aperti'}</p>`:''}${all.length>L.length?`<p>Altri ${all.length-L.length} dati: scrivi qualcosa in più nella ricerca</p>`:''}`;}
function labSrcHTML(D){const S=D.B.S,F=labSrcSet(S),{so,P}=F,Dk=F.D,m=S.meta||{},r=so?.r,rows=labSrcLaps(F);
  const lap=P.laps.find(l=>l.i===LAB.pl)||rows.find(x=>x.l===P.best&&(!so||x.t))?.l||rows.find(x=>x.t)?.l||P.best||P.laps.find(l=>l.complete);LAB.pl=lap?.i;const one=rows.find(x=>x.l===lap);
  const sem=(P.sem||[]).map(x=>esc(typeof x==='string'?x:x.t||'')).filter(Boolean),dead=Object.keys(P.deadCh||{}),diff=D.A.S!==D.B.S&&typeof compDiffs==='function'?compDiffs(lapComp(D.B.S,D.B.l),lapComp(D.A.S,D.A.l)):[];
  const cands=typeof srcCands==='function'?srcCands(P).filter(x=>x.st!=='ok'||x.D!==Dk&&x.P!==Dk):[],ck=r?.checks||[];
  const nk=!!F.M+!!F.K+!!F.X,bad=rows.filter(x=>x.gap>LAB_GAP),cmp=rows.filter(x=>Number.isFinite(x.gap)),mx=Math.max(...cmp.map(x=>x.gap)),cell=(v,x)=>`<td class="${x.gap>LAB_GAP?'sand':''}">${labTm(v)}</td>`;
  const card=(on,name,only,n,no)=>`<article class="labfile${on?' on':''}"><div><b>${name}</b><span>${on?n:'non aperto'}</span></div><p>${only}</p>${on?'':`<small>${no}</small>`}</article>`;
  const nCh=X=>X?`${Object.keys(X.ch).length} canali`:'';
  return `<div class="labline"><div><h1>Da dove arrivano i dati</h1><p>${esc(m.venue||'')} · ${esc(m.date||'')} ${esc((m.time||'').slice(0,5))}</p></div><button type="button" class="labbtn" id="labBack">Torna al confronto</button></div>
  ${diff.length?`<p class="labwarn">A e B vengono da sessioni diverse: ${diff.map(d=>esc(d.t)+(d.v?' ('+esc(d.v)+')':'')).join(' · ')}. Il confronto resta, la differenza può non essere tua.</p>`:''}
  <div class="labfiles">
    ${card(F.M,'MoTeC','Solo qui: carico e grip delle gomme, forze delle sospensioni, camber e convergenza',nCh(F.M),'Aprilo dalla Libreria')}
    ${card(F.K,'DuckDB','Solo qui: energia virtuale, recupero, livelli di TC e ABS',nCh(F.K),'Aprilo dalla Libreria')}
    ${card(F.X,'Risultati XML','Solo qui: tempi ufficiali, mescola, contatti, penalità e avversari',F.X?`${F.X.d.laps.length} giri · ${F.X.sess.drivers.length} piloti`:'','LMU lo scrive quando esci dalla sessione')}
  </div>
  <div class="labgrid">
  <article class="panel wide"><div class="labline"><h2>Tempi giro per giro</h2><b class="${bad.length?'sand':'good'}">${nk<2?'Una sola fonte aperta':!cmp.length?'Nessun giro in comune':bad.length?`${bad.length===1?'1 giro diverso':bad.length+' giri diversi'}`:`Le fonti dicono lo stesso tempo · scarto massimo ${labF(mx*1000,1)} ms`}</b></div>
    <table class="labtimes"><thead><tr><th>Giro</th><th>MoTeC</th><th>DuckDB</th><th>XML</th><th>Scarto</th><th>Mescola</th><th>Note</th></tr></thead><tbody>${rows.map(x=>`<tr${x.l===lap?' class="on"':''} data-pl="${x.l.i}"><td>G${x.l.num}</td>${cell(x.m,x)}${cell(x.k,x)}${cell(x.x,x)}<td class="${x.gap>LAB_GAP?'sand':'mut'}">${Number.isFinite(x.gap)?labF(x.gap*1000,1)+' ms':'—'}</td><td>${esc(x.l.x?.fc||'—')}</td><td>${labLapNote(x.l)||'—'}</td></tr>`).join('')}</tbody></table>
    <p>Nelle analisi vale il tempo ufficiale dell’XML; senza XML, quello del gioco scritto nel DuckDB; con il solo MoTeC, quello della telemetria (scarto tipico sotto 1 ms).</p></article>
  ${one?`<article class="panel wide"><div class="labline"><h2>Un giro nei tre file</h2><div class="labtools"><select id="labPl" aria-label="Giro da confrontare">${rows.map(x=>`<option value="${x.l.i}" ${x.l===lap?'selected':''}>Giro ${x.l.num} · ${labTm(x.l.time)}</option>`).join('')}</select></div></div>
    <table><thead><tr><th>Dato</th><th>MoTeC</th><th>DuckDB</th><th>XML</th><th>Scarto</th></tr></thead><tbody>${labSrcOne(F,one).map(([l,a,b,c,d,u,lim])=>{const V=[a,b,c].filter(Number.isFinite),g=V.length>1?Math.max(...V)-Math.min(...V):NaN,k=g>lim?'sand':'',f=v=>u==='s'&&l==='Tempo sul giro'?labTm(v):Number.isFinite(v)?labF(v,d)+' '+u:'—';
      return `<tr><td>${l}</td>${[a,b,c].map(v=>`<td class="${Number.isFinite(v)?k:'mut'}">${f(v)}</td>`).join('')}<td class="${k||'mut'}">${Number.isFinite(g)?u==='s'?labF(g*1000,1)+' ms':labF(g,d)+' '+u:'—'}</td></tr>`;}).join('')}</tbody></table></article>`:''}
  <article class="panel wide"><div class="labline"><h2>Chi dà cosa</h2><div class="labtools"><input type="search" id="labSq" placeholder="Cerca un dato" value="${esc(LAB.sq||'')}" aria-label="Cerca un dato"></div></div>
    <div class="labseg" id="labSg">${CH_GROUPS.map(([k,l])=>`<button type="button" data-g="${k}" aria-pressed="${k===(LAB.sg||'gom')&&!LAB.sq}">${l}</button>`).join('')}</div>
    <p>Media del giro ${lap?.num??'—'}, stati e tempi a fine giro. Con quattro valori: ant. sx, ant. dx, post. sx, post. dx.</p><div id="labWho">${labWhoHTML(F,one)}</div></article>
  ${so?`<article class="panel wide"><div class="labline"><h2>Stesso giro, due registrazioni${labZ()?` <small>&nbsp; ${esc(labZ().n)} · ${labZ().s}–${labZ().h} m</small>`:''}</h2>
    <div class="labtools"><select id="labPc" aria-label="Canale da confrontare">${[['Ground Speed','Velocità'],['Susp Pos FL','Sospensione ant. sx'],['Throttle Pos','Gas · pedale'],['@pg','Pedale vs gas gioco']].map(([k,l])=>`<option value="${k}" ${k===(LAB.pc||'Ground Speed')?'selected':''}>${l}</option>`).join('')}</select>
    <button type="button" id="labRaw" class="${LAB.raw?'on':''}" aria-pressed="${!!LAB.raw}">Grezzo</button><button type="button" id="labAli" class="${LAB.raw?'':'on'}" aria-pressed="${!LAB.raw}">Allineato</button></div></div>
    <div class="labline" style="margin:12px 0 8px"><div class="lablg"><span>${esc(srcFmt(P))}</span><span>${esc(srcFmt(Dk))}</span></div><b id="labPm" class="mono"></b></div>
    <div class="labdraw" style="height:183px"><canvas id="labPair" aria-label="La stessa sessione nelle due fonti"></canvas></div><p id="labPt" style="margin-top:12px"></p></article>
  <article class="panel wide"><details class="labhow"><summary>Come ho verificato il collegamento</summary>
    <h3>Allineamento</h3><p>${P.src.pairs.length?P.src.pairs.length===1?'Un giro completo in comune':P.src.pairs.length+' giri completi in comune':'Nessun giro completo in comune: basta la velocità di tutta l’uscita'}, fuso orario ${r.tz!=null?(r.tz>=0?'+':'')+r.tz+' h':'non noto'}. Dopo il fuso, i due orologi differiscono di ${labF(Math.abs(P.src.off-(r.offRaw??P.src.off))*1000,0)} ms: è lo scarto applicato. In ${ck.length} tratti (inizio, metà e fine dell’uscita) la ricerca fine a passi di 10 ms entro ±500 ms trova una correzione residua di ${ck.map(c=>labF(c.s*1000,0)+' ms').join(', ')}: la deriva è ${labF((r.drift||0)*3600*1000,1)} ms all’ora.</p>
    <h3>Verifica su più segnali</h3><p>Su tutta l’uscita la differenza media di velocità passa da ${labF(r.ev0,3)} a ${labF(r.ev,3)} km/h: due uscite diverse restano sopra 0,3. Correlazione freno ${labF(r.eb,3)}, sterzo ${labF(r.es,3)}. Sono due registrazioni dello stesso evento: la confidenza non raddoppia.</p>
    <h3>Controllo negativo</h3><p>${cands.length?cands.slice(0,3).map(x=>`${esc((x.P===P?x.D:x.P).meta?.date||'')} ${esc((x.P===P?x.D:x.P).meta?.time||'')}: ${x.st==='ok'?'compatibile':esc(x.why.join(', ')||'escluso')}`).join('<br>'):'Nessun altro file della stessa pista vicino a questo orario.'}</p>
    <div class="labact"><button type="button" id="labSplit">Separa i due file</button><button type="button" id="labM10">−10 ms</button><button type="button" id="labP10">+10 ms</button></div></details></article>`
  :cands.length?`<article class="panel wide"><h2>Abbinamento</h2><p>${cands.map(x=>{const o=x.P===P?x.D:x.P;return `<b>${esc(o.label||o.name)}</b> · ${esc(o.file||o.name)}: ${x.st==='ok'?'compatibile':esc([...x.why,...x.unk.map(u=>u+' non noto')].join(', '))} <button type="button" class="labbtn" data-pair="${esc(o.id)}" ${x.fit?'':'disabled'}>Abbina a mano</button>`;}).join('<br>')}</p></article>`:''}
  <article class="panel wide"><details class="labhow"><summary>Significato dei segnali</summary>
    ${sem.length?`<p>${sem.join('<br>')}</p>`:''}<p>Usura: consumo dall’inizio (0% = nuova); vita residua: quanto resta (100% = nuova). Il pedale è la richiesta del pilota, il gas del gioco è quello applicato. Il flag TC dice quando interviene; livello, taglio e slittamento sono regolazioni. Un dato assente resta assente: non diventa mai zero.</p>
    ${dead.length?`<p class="mut">Registrati ma senza dati utili: ${dead.slice(0,24).map(n=>esc(chRow(n).R.label)).filter((x,i,a)=>a.indexOf(x)===i).join(', ')}${dead.length>24?' …':''}</p>`:''}
    <p>Il totale del giro viene dai tempi completi, compreso l’ultimo campione: si arrotonda solo sullo schermo. ${D.geo?.ok?`Le due traiettorie sono nello stesso riferimento: scarto medio ${labF(D.geo.rms,1)} m, scala ${labF(D.geo.scale,3)}, rotazione ${labF(D.geo.rot,1)}°.`:esc(D.geo?.why||'Senza GPS la mappa non c’è; il confronto per distanza resta.')} Carreggiata ${D.band}${D.band==='misurata'?' dal bordo pista registrato':' (12 m)'}.</p></details></article>
  </div>`;}
function labSrcBind(D){$('#labBack')&&($('#labBack').onclick=()=>{LAB.tab=0;labSave();RENDER.lab();});const so=srcOf(D.B.S);
  document.querySelectorAll('[data-pair]').forEach(b=>b.onclick=()=>{
    const other=byId(b.dataset.pair);if(!other)return;
    const prev=srcOf(other);
    if(prev&&!confirm('Questa registrazione è già abbinata. Sostituire il collegamento precedente?'))return;
    srcSet(D.B.S,other,'pair');relink();LAB.D=null;refreshAll();
    const main=srcOf(D.B.S)?.P;if(main)archiveOpen(main,'sources');
  });
  const F=labSrcSet(D.B.S),pick=i=>{LAB.pl=i;const y=scrollY;RENDER.lab();scrollTo(0,y);},who=()=>{$('#labWho').innerHTML=labWhoHTML(F,labSrcLaps(F).find(x=>x.l.i===LAB.pl));document.querySelectorAll('#labSg button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.g===(LAB.sg||'gom')&&!LAB.sq));};
  if($('#labPl'))$('#labPl').onchange=e=>pick(+e.target.value);document.querySelectorAll('.labtimes tr[data-pl]').forEach(b=>b.onclick=()=>pick(+b.dataset.pl));
  document.querySelectorAll('#labSg button').forEach(b=>b.onclick=()=>{LAB.sg=b.dataset.g;LAB.sq='';$('#labSq').value='';who();});$('#labSq').oninput=e=>{LAB.sq=e.target.value;who();};
  if(!so)return;const {P,D:Dk}=so;
  $('#labPc').onchange=e=>{LAB.pc=e.target.value;labPair(D);};
  $('#labRaw').onclick=()=>{LAB.raw=true;RENDER.lab();};$('#labAli').onclick=()=>{LAB.raw=false;RENDER.lab();};
  $('#labSplit').onclick=()=>{if(!confirm('Separare i due file? Torneranno due sessioni distinte.'))return;srcSet(P,Dk,'split');relink();LAB.D=null;refreshAll();};
  const adj=k=>{const dec=LS.get('src:pairs',{}),key=srcKey(P,Dk);srcSet(P,Dk,'pair',((dec[key]?.adj)||0)+k);relink();LAB.D=null;refreshAll();};
  $('#labM10').onclick=()=>adj(-0.01);$('#labP10').onclick=()=>adj(0.01);requestAnimationFrame(()=>labPair(D));}
// the same lap in the two files: by time, the DuckDB moved by the clock only (raw) or by the measured offset (aligned)
function labPair(D){const so=srcOf(D.B.S);if(!so)return;const {P,D:Dk,r}=so,[c,w,H]=labCtx('labPair');if(!c)return;const l=P.laps.find(x=>x.i===LAB.pl);if(!l)return;
  const z=labZ(),tr=lapTrace(P,l),tt=z?timeAtDist(tr,[z.s,z.h]):[0,l.time],t0=l.t0+tt[0],t1=l.t0+tt[1];const key=LAB.pc||'Ground Speed';
  const own=n=>srcOwn(P,n);
  const ca=key==='@pg'?own('Throttle Pos'):own(key),cb=key==='@pg'?Dk.ch['Throttle Pos Game']:Dk.ch[key];
  if(!ca||!cb){labTxt(c,'Canale presente in una sola fonte',w/2,H/2,'#b3ada5','12px '+LAB_C.sans,'center');$('#labPm').textContent='';return;}
  const off=LAB.raw?(r.offRaw??P.src.off):P.src.off,dr=LAB.raw?0:(P.src.drift||0),tm=P.src.tm||0,N=Math.min(600,Math.round((t1-t0)*50));
  const A=[],B=[];for(let i=0;i<=N;i++){const t=t0+(t1-t0)*i/N;A.push(sampleAt(ca,t));const x=t-off-dr*(t-tm);B.push(x<0||x>Dk.dur?NaN:sampleAt(cb,x));}
  const [lo,hi]=labRange([...A,...B]),X=i=>40+i/N*(w-50),Y=v=>H-14-(v-lo)/((hi-lo)||1)*(H-28);
  labTxt(c,labF(hi,1),4,12,'#bab3ac','10.5px '+LAB_C.mono);labTxt(c,labF(lo,1),4,H-12,'#bab3ac','10.5px '+LAB_C.mono);
  labLine(c,B.map((v,i)=>[X(i),Y(v)]),LAB_C.b,2.4);labLine(c,A.map((v,i)=>[X(i),Y(v)]),LAB_C.a,1.6,[6,4]);
  let e=0,n=0;A.forEach((v,i)=>{if(Number.isFinite(v)&&Number.isFinite(B[i])){e+=Math.abs(v-B[i]);n++;}});const u=key==='@pg'||/Throttle/.test(key)?'%':key==='Ground Speed'?'km/h':'mm';
  $('#labPm').textContent=`Errore medio ${labF(n?e/n:NaN,3)} ${u} · ${LAB.raw?'solo orologio':'allineato'}`;
  $('#labPt').textContent=key==='@pg'?'Il pedale (richiesta del pilota) e il gas applicato dal gioco differiscono quando intervengono limitatore, TC o la mappa motore: non è un errore di abbinamento.':LAB.raw?'Grezzo: il DuckDB spostato solo dalla differenza di orologio (fuso incluso). Lo scarto residuo è la latenza tra i due registratori.':'Allineato: il DuckDB spostato dello scarto misurato sui segnali. Le linee coincidono se è la stessa registrazione.';}

// ---------- the page in the menu: Telemetria opens on the Laboratorio, the classic Telemetria stays next to it ----------
PRO_ICONS.lab='<path d="M4 20C4 11 8.6 5.6 20 4.6"/><path stroke-dasharray="2.4 2.4" d="M9.6 20c0-5.6 3.4-9 10.4-9.8"/><circle class="f" cx="8.6" cy="9.8" r="1.9"/>';
(function(){const k=PRO_NAV.findIndex(n=>n[0]==='tel');PRO_NAV.splice(k<0?1:k,0,['lab','Analisi curva','Confronto, assetto e fonti',['lab']]);
  PRO_SEC.splice(PRO_SEC.findIndex(x=>x[0]==='tel'),0,['lab','Confronto curve','Giri, traiettorie e assetto 3D',['lab']]);
  const tabs=$('.tabs');if(tabs&&!$('#t-lab')){const b=document.createElement('button');b.className='tab';b.setAttribute('role','tab');b.id='t-lab';b.dataset.view='lab';b.setAttribute('aria-selected','false');b.textContent=tr('Analisi curva');b.onclick=()=>showView('lab');tabs.appendChild(b);}
  const m=$('main');if(m&&!$('#v-lab')){const v=document.createElement('section');v.className='view';v.id='v-lab';v.hidden=true;v.innerHTML='<div id="labBody"></div>';m.appendChild(v);}})();
// the laps picked in Telemetria and here are the same: a change there is seen here at the next render
window.addEventListener('beforeunload',()=>{try{labSave();}catch(e){}});
