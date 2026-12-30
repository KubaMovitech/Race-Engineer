// ================= ENDURANCE STRATEGY: simulator, alternatives, traffic, rivals, drivers, decisions =================
// Only calculations (no page): the Muretto (ui14.js, ui53.js) passes the live state and draws the results.
// Units: seconds, litres, virtual energy as a fraction of a full allocation (0–1), laps. Nothing here invents a number:
// a missing input gives a result marked not available (ok:false + why), never a default that looks measured.

// pit settings the engineer can change (saved per track in the Muretto); refuel and energy rates are what LMU shows
// in the pit menu of the car: set them once from a real stop
const ST_DEF={pitLane:30,fuelRate:2.0,veRate:0,tyreTime:15,driverTime:8,repairTime:0,simult:true,tyreSets:99,tyreStints:1,marginLaps:0.3,saveMax:0.08,saveCost:0.35,
  scLaps:0,scAuto:2,scPace:1.6,scCons:0.5,wetFrom:-1,wetPace:1.12,wetCons:0.95,tank:NaN,deg:0,fuelK:0.03,warm:1.5,tyre2Time:0};
const ST_SET_L={pitLane:['Corsia box (s persi)','s'],fuelRate:['Rifornimento (L/s)','L/s'],veRate:['Energia (%/s, 0 = insieme al carburante)','%/s'],tyreTime:['Cambio gomme (s)','s'],tyre2Time:['Cambio di 2 gomme (s, 0 = metà di 4)','s'],
  driverTime:['Cambio pilota (s)','s'],repairTime:['Riparazioni (s)','s'],tyreSets:['Treni di gomme disponibili',''],tyreStints:['Stint per treno di gomme',''],marginLaps:['Margine di sicurezza (giri)','giri'],
  saveMax:['Risparmio massimo (%)','%'],saveCost:['Costo del risparmio (s/giro ogni 10%)','s'],scLaps:['Giri previsti con SC/FCY',''],scAuto:['Giri stimati quando una SC/FCY è in corso',''],fuelK:['Effetto della benzina sul giro (s per litro)','s/L'],warm:['Giro di uscita su gomme fredde (s persi)','s'],wetFrom:['Pioggia dal giro (−1 = no)',''],deg:['Degrado gomme (s/giro per giro)','s']};

// laps we still complete before the flag. Timed race: the leader finishes on the first crossing after the time runs out,
// everyone else on their first crossing after the leader. leadTil/myTil = time already into the current lap.
function stFlagLaps({kind,rem,lapsRem,leadPace,leadTil=0,myPace,myTil=0}){if(kind==='laps')return Number.isFinite(lapsRem)?{laps:lapsRem,tFin:NaN,ok:true}:{ok:false,why:'giri totali non noti'};
  if(!(rem>=0)||!(leadPace>0)||!(myPace>0))return {ok:false,why:!(rem>=0)?'tempo rimasto non noto':'passo del leader o nostro non noto'};
  const lFirst=Math.max(0,leadPace-leadTil);const tFin=rem<=lFirst?lFirst:lFirst+Math.ceil((rem-lFirst)/leadPace)*leadPace;
  const mFirst=Math.max(0,myPace-myTil);const laps=tFin<=mFirst?1:Math.ceil((tFin-mFirst)/myPace)+1;return {laps,tFin,ok:true};}

// the cost of a stop: lane + services (simultaneous: the longest; consecutive: the sum) + repairs
function stStopTime(c,{fuel=0,ve=0,tyres=false,driver=false,repair=0}){const tF=c.fuelRate>0?fuel/c.fuelRate:0;const tV=c.veRate>0?ve*100/c.veRate:0;const ref=Math.max(tF,tV);
  const parts=[ref,tyres?c.tyreTime:0,driver?c.driverTime:0];const svc=c.simult?Math.max(...parts):parts.reduce((a,b)=>a+b,0);return {lane:c.pitLane,svc:svc+(repair||c.repairTime||0),total:c.pitLane+svc+(repair||c.repairTime||0),ref};}

// one plan: n more stops, saving fraction s (0–saveMax), tyres every k stints. In: c settings + live state
// st = {laps (to the flag, from stFlagLaps, the lap in progress included), lapDone (0–1 of that lap already run), fuel, ve, fpl,
// vpl, pace, tank, tyreAge, drivers:[{name,pace,fpl,vpl}], order:[names], cur}. at = laps before the first stop (0 = box now).
function stPlan(c,st,{n=0,s=0,k=null,at=null,fixed=null}={}){const why=[];k=k||c.tyreStints||1;
  const L=st.laps;if(!(L>0))return {ok:false,why:['giri alla bandiera non noti']};
  const useF=st.fpl>0&&st.fuel>=0,useV=st.vpl>0&&st.ve>=0;if(!useF&&!useV)return {ok:false,why:['consumo per giro non ancora misurato']};
  const tank=st.tank>0?st.tank:c.tank;if(useF&&!(tank>0))why.push('capacità del serbatoio non nota: carburante pieno = livello massimo visto');
  const capF=tank>0?tank:Math.max(st.fuel,st.fuelMax||0);const capV=1;
  const drv=i=>{const o=st.order||[];const name=o.length?o[i%o.length]:st.cur;const d=(st.drivers||[]).find(x=>x.name===name)||{};return {name:name||'',pace:d.pace>0?d.pace:st.pace,fpl:d.fpl>0?d.fpl:st.fpl,vpl:d.vpl>0?d.vpl:st.vpl};};
  const f=1-s;const scL=Math.max(0,Math.round(c.scLaps||0));const done=Math.max(0,Math.min(0.95,st.lapDone||0));
  // what each lap uses against a normal green lap: SC/FCY and wet laps less, the lap in progress only for what is left of it
  const cfl=j=>(j<=scL?c.scCons:1)*(c.wetFrom>=0&&j>=c.wetFrom?c.wetCons:1)*(j===1?1-done:1);
  const cum=[0];for(let j=1;j<=L;j++)cum.push(cum[j-1]+cfl(j));
  // laps after lap p that a range R (in green laps) covers
  const fit=(p,R)=>{let q=p;while(q<L&&cum[q+1]-cum[p]<=R+1e-9)q++;return q-p;};
  // range of a stint in green laps from a level (minus the safety margin)
  const range=(F,V,d)=>Math.min(useF?F/(d.fpl*f):Infinity,useV?V/(d.vpl*f):Infinity)-c.marginLaps;
  const r0=range(st.fuel,st.ve,drv(0)),rF=range(capF,capV,drv(1));if(!(r0>0)&&n===0&&!fixed)return {ok:false,why:['autonomia attuale sotto il margine di sicurezza: serve una sosta subito']};
  // manual stops (laps from now, as typed at the pit wall): each stint must fit its range, the message says where it breaks
  let lens=[],p=0;const need=cum[L];
  if(Array.isArray(fixed)){const fl=[...new Set(fixed.map(v=>Math.round(v)).filter(v=>v>0&&v<L))].sort((a,b)=>a-b);n=fl.length;
    for(let i=0;i<=n;i++){const to=i<n?fl[i]:L,cap=fit(p,i?rF:Math.max(0,r0));
      if(to-p>cap)return {ok:false,why:[i<n?`la sosta ${i+1} è oltre l'autonomia: al massimo ${p+cap} giri da adesso`:`l'ultimo stint supera l'autonomia di ${to-p-cap} giri: serve un'altra sosta`],need,fixed:fl};
      lens.push(to-p);p=to;}}
  else{
  const avail=Math.max(0,r0)+n*rF;p=fit(0,Math.max(0,r0));for(let i=0;i<n;i++)p+=fit(p,rF);
  if(p<L)return {ok:false,why:[`${n} ${n===1?'sosta non basta':'soste non bastano'}: servono ${fxS(need,1)} giri di consumo, autonomia ${fxS(avail,1)}`],need,avail};
  // stint lengths: as even as possible, each within its range (the first from what is on board), the rest always coverable
  p=0;
  for(let i=0;i<=n;i++){const cap=fit(p,i?rF:Math.max(0,r0)),m=n-i+1;let x;
    if(m===1)x=L-p;
    else{const cover=q=>{let z=q;for(let j=0;j<m-1;j++)z+=fit(z,rF);return z>=L;};
      const forced=i===0&&Number.isFinite(at);x=forced?Math.round(at):Math.min(cap,Math.round((L-p)/m));while(!forced&&x<cap&&!cover(p+x))x++;if(!cover(p+x))return {ok:false,why:['stint non distribuibili con queste autonomie']};}
    if(x<0||x>cap)return {ok:false,why:[i===0&&at!==null?'la prima sosta non può essere così tardi':'stint non distribuibili con queste autonomie']};lens.push(x);p+=x;}}
  // simulate lap by lap: levels, stops, tyres, lap times (saving cost, tyre wear, SC/FCY, rain)
  let F=st.fuel,V=st.ve,tAge=st.tyreAge||0,sets=c.tyreSets,lap=0,t=0,minM=Infinity,useFt=0,useVt=0;const stints=[],stops=[];
  for(let si=0;si<lens.length;si++){const d=drv(si);const from=lap+1;
    if(si>0){// the stop before this stint: what the stint needs + margin, capped by the tank / the full energy
      const needF=useF?Math.min(capF,lens[si]*d.fpl*f+c.marginLaps*d.fpl):0,needV=useV?Math.min(capV,lens[si]*d.vpl*f+c.marginLaps*d.vpl):0;
      const addF=useF?Math.max(0,needF-F):0,addV=useV?Math.max(0,needV-V):0;const tyres=(si%k===0)&&sets>0;if(tyres){sets--;tAge=0;}
      const dch=!!(st.order&&st.order.length>1&&drv(si).name!==drv(si-1).name);const T=stStopTime(c,{fuel:addF,ve:addV,tyres,driver:dch});
      stops.push({lap,addF,addV,tyres,driver:dch?d.name:'',svc:T.svc,total:T.total});F+=addF;V+=addV;t+=T.total;}
    for(let j=0;j<lens[si];j++){lap++;tAge++;const sc=lap<=scL;const wet=c.wetFrom>=0&&lap>=c.wetFrom;const cf=cfl(lap);
      t+=(d.pace*(sc?c.scPace:1)*(wet?c.wetPace:1)+c.saveCost*(s*10)+(c.deg||0)*Math.max(0,tAge-1))*(lap===1?1-done:1);
      if(useF){const u=d.fpl*f*cf;F-=u;useFt+=u;}if(useV){const u=d.vpl*f*cf;V-=u;useVt+=u;}}
    const m=Math.min(useF?F/(d.fpl*f):Infinity,useV?V/(d.vpl*f):Infinity);minM=Math.min(minM,m);
    stints.push({from,to:lap,laps:lens[si],driver:d.name,partial:si===lens.length-1&&si>0&&lens[si]<Math.floor(rF),endF:F,endV:V,margin:m});}
  // risk: under a quarter of a lap left at the end of a stint is high (a slower lap, a neutralisation); the planned margin itself is not
  const risk=minM<-1e-6?'impossibile':minM<0.25-1e-6||s>0.7*c.saveMax?'alto':minM<0.8||s>0||scL>0||c.wetFrom>=0?'medio':'basso';
  return {ok:minM>=-1e-6,why,n,s,k,laps:L,need,time:t,stints,stops,useF:useFt,useV:useVt,margin:minM,risk,tyres:c.tyreSets-sets,lens};}
const fxS=(v,d)=>Number.isFinite(v)?v.toFixed(d):'—';

// range on board in laps: fuel and virtual energy. Energy at 0% is an empty allocation, not a missing value (it was
// skipped and the fuel range shown instead: «VE 0%, autonomia 12 giri»). No consumption measured = no range.
// Stint saving targets: with `amount` on board (litres, or VE as a fraction) and `cur` used per lap, the consumption per lap
// that gives k = 1..maxK more laps than now, how much saving that is, and whether it is within saveMax. `last` = the last clean
// lap: is the driver already at the target for one more lap? (the check the overlays' «energy saver» shows live)
function stSaveTargets({amount,cur,last,maxK=2,saveMax=ST_DEF.saveMax}){if(!(amount>0&&cur>0))return null;
  const n=Math.floor(amount/cur+1e-9),rows=[];
  for(let k=1;k<=maxK;k++){const need=amount/(n+k);rows.push({k,laps:n+k,need,save:1-need/cur,ok:1-need/cur<=saveMax+1e-9});}
  let chk=null;if(last>0){const t=rows[0].need;chk={last,target:t,d:last/t-1,ok:last<=t};}
  return {n,rows,chk};}
function stRange({fuel,fpl,ve,vpl}){const lf=fuel>=0&&fpl>0?fuel/fpl:NaN,lv=ve>=0&&vpl>0?ve/vpl:NaN;
  const left=Math.min(Number.isFinite(lf)?lf:Infinity,Number.isFinite(lv)?lv:Infinity);return {lf,lv,left:Number.isFinite(left)?left:NaN,lim:Number.isFinite(lv)&&!(lv>=lf)?'ve':'fuel'};}
// SC/FCY in progress: box now only when a stop is needed anyway (n0 > 0) and stopping now keeps the same number of stops
// and costs less than what the neutralisation saves in the lane (about pitLane·(1 − 1/scPace)). Null = no call.
function stScBox(c,st){const n0=stMinStops(c,st);if(!(n0>0))return null;const now=stPlan(c,st,{n:n0,at:0}),best=stPlan(c,st,{n:n0});if(!now.ok||!best.ok)return null;
  const gain=c.pitLane*(1-1/(c.scPace||1.6)),d=now.time-best.time;return d<gain?{n0,gain,d}:null;}
// the smallest number of stops that works without saving, and the saving that would save one stop
function stMinStops(c,st){for(let n=0;n<=40;n++){const p=stPlan(c,st,{n});if(p.ok)return n;}return NaN;}
function stSaveFor(c,st,n){let lo=0,hi=c.saveMax;if(!stPlan(c,st,{n,s:hi}).ok)return NaN;for(let i=0;i<20;i++){const m=(lo+hi)/2;if(stPlan(c,st,{n,s:m}).ok)hi=m;else lo=m;}return hi;}
// at least three strategies side by side; Δ = time to cover the same number of laps against the quickest
function stAlternatives(c,st){const n0=stMinStops(c,st);if(!Number.isFinite(n0))return {ok:false,why:stPlan(c,st,{n:0}).why||['strategia non calcolabile'],alts:[]};
  const A=[];const add=(id,label,o)=>{const p=stPlan(c,st,o);A.push({id,label,...p});};
  add('min','Minimo soste',{n:n0});
  if(n0>0){const s=stSaveFor(c,st,n0-1);if(Number.isFinite(s))add('save','Una sosta in meno con risparmio',{n:n0-1,s:Math.min(c.saveMax,s+0.002)});else A.push({id:'save',label:'Una sosta in meno con risparmio',ok:false,why:[`servirebbe più del ${Math.round(c.saveMax*100)}% di risparmio`]});}
  add('plus','Una sosta in più, senza risparmio',{n:n0+1});
  if((c.tyreStints||1)===1)add('dbl','Gomme a doppio stint',{n:n0,k:2});else add('one','Gomme nuove a ogni sosta',{n:n0,k:1});
  if((c.tyreStints||1)<3&&n0>=2)add('tri','Gomme a triplo stint',{n:n0,k:3});
  const ok=A.filter(a=>a.ok);const best=ok.reduce((b,a)=>!b||a.time<b.time?a:b,null);ok.forEach(a=>{a.dt=a.time-best.time;a.best=a===best;});
  return {ok:true,n0,alts:A,best};}

// a locked plan against what is happening now: stop lap drift and resources
// now = {lap, nextPit (last lap the fuel/energy allows), left and need (fuel-laps on board and to the flag)}
function stPlanCheck(plan,now){if(!plan||!plan.stops)return null;const nx=plan.stops.find(s=>s.lap>=now.lap);if(!nx)return {next:null};
  if(Number.isFinite(now.left)&&Number.isFinite(now.need)&&now.left>=now.need)return {next:nx,drift:NaN,late:false,notNeeded:true,txt:'la sosta del piano non serve più: arrivi alla bandiera'};
  const drift=Number.isFinite(now.nextPit)?now.nextPit-nx.lap:NaN;return {next:nx,drift,late:drift<0,box:drift<0?now.nextPit:nx.lap,txt:Number.isFinite(drift)?(drift<0?`l'autonomia finisce ${-drift} ${-drift===1?'giro':'giri'} prima del piano`:drift>0?`margine di ${drift} giri sul piano`:'in linea con il piano'):'autonomia non misurata'};}

// ---------- traffic and rivals ----------
// where we rejoin after a stop now and who is around (any class) within ±win seconds
function stRejoin(cars,me,loss,win=2){if(!me||!(loss>0))return null;const g=me.g+loss;const others=cars.filter(r=>r!==me&&!r.out).map(r=>({r,dg:r.g-g}));
  const pos=1+others.filter(o=>o.dg<0).length,pic=1+others.filter(o=>o.dg<0&&o.r.cls===me.cls).length;const traffic=others.filter(o=>Math.abs(o.dg)<=win).sort((a,b)=>Math.abs(a.dg)-Math.abs(b.dg));
  return {g,pos,pic,traffic,ahead:others.filter(o=>o.dg<0&&o.r.cls===me.cls).sort((a,b)=>b.dg-a.dg)[0]||null,behind:others.filter(o=>o.dg>=0&&o.r.cls===me.cls).sort((a,b)=>a.dg-b.dg)[0]||null};}
// laps to close a gap at the pace difference; NaN when it does not close
function stCatch(gap,myPace,theirPace){const d=theirPace-myPace;return gap>0&&d>0.05?gap/d:NaN;}
// faster classes catching us on track: who, in how many of our laps (within the horizon). The distance is the one on
// track behind us (lap distance, L = track length); the race gap is not, because a faster class is often laps ahead in
// the race while it is a few hundred metres behind on track (that gave ~20 laps for a car about to pass).
// Without lap distances: the race gap modulo their lap time. frac = lap fraction behind; laps = frac / (mp/p − 1).
function stApproach(cars,me,paceOf,horizon=5,L=NaN){if(!me)return [];const mp=paceOf(me);if(!(mp>0))return [];
  return cars.filter(r=>r!==me&&r.cls!==me.cls&&!r.out&&!r.inPit&&!r.gar).map(r=>{const p=paceOf(r);if(!(p>0)||mp-p<=0.05)return null;
    const frac=L>0&&Number.isFinite(me.ld)&&Number.isFinite(r.ld)?(((me.ld-r.ld)%L)+L)%L/L:((((me.g-r.g)%p)+p)%p)/p;
    return {r,frac,gap:frac*p,laps:frac/(mp/p-1),pace:p};}).filter(x=>x&&x.laps<=horizon).sort((a,b)=>a.laps-b.laps);}
// laps written for people: tenths under two laps («0,4 giri»), whole laps above
function stLapsTxt(l){return !Number.isFinite(l)?'—':l<1.95?l.toFixed(1).replace('.',',')+' giri':Math.round(l)+' giri';}
// tyre / pace degradation in a stint: least squares on clean laps; only when the slope is clear of the noise
function stDeg(times){const y=times.filter(x=>x>0);const n=y.length;if(n<5)return {ok:false,why:`servono 5 giri puliti nello stint (${n})`};
  const xm=(n-1)/2,ym=y.reduce((a,b)=>a+b,0)/n;let sxy=0,sxx=0;y.forEach((v,i)=>{sxy+=(i-xm)*(v-ym);sxx+=(i-xm)**2;});const b=sxy/sxx;let se=0;y.forEach((v,i)=>{se+=(v-(ym+b*(i-xm)))**2;});
  const sb=Math.sqrt(se/(n-2)/sxx);const t=sb>0?Math.abs(b)/sb:Infinity;return {ok:t>=2,slope:b,se:sb,n,why:t>=2?'':'variazione dentro il rumore tra i giri'};}
// when a rival will stop: from its own stint lengths (laps); confidence from how many and how similar they are
function stRivalStop(pits,laps){if(!pits||!pits.length)return {ok:false,why:'nessuna sosta vista: non stimabile'};const L=[];let prev=0;pits.forEach(p=>{if(p.lap>prev){L.push(p.lap-prev);prev=p.lap;}});
  const full=L.slice(1);const base=full.length?full:L;const m=base.slice().sort((a,b)=>a-b)[base.length>>1];const spread=Math.max(...base)-Math.min(...base);
  const conf=full.length>=2&&spread<=1?'alta':full.length>=1&&spread<=3?'media':'bassa';const at=prev+m;return {ok:true,lap:at,in:at-laps,len:m,conf,n:base.length};}

// ---------- drivers ----------
// laps: [{drv, t, clean, fuel, ve}] of our car; cfg: {min, max} seconds per driver (0 = no limit)
function stDrivers(laps,cfg={}){const by={};laps.forEach(l=>{if(!l.drv)return;const d=by[l.drv]||(by[l.drv]={name:l.drv,laps:0,time:0,clean:[],fuel:[],ve:[]});d.laps++;d.time+=l.t||0;if(l.clean&&l.t>0)d.clean.push(l.t);if(l.fuel>0)d.fuel.push(l.fuel);if(l.ve>0)d.ve.push(l.ve);});
  const med=a=>{const s=a.slice().sort((x,y)=>x-y);return s.length?s[s.length>>1]:NaN;};const sd=a=>{if(a.length<2)return NaN;const m=a.reduce((x,y)=>x+y,0)/a.length;return Math.sqrt(a.reduce((s,x)=>s+(x-m)**2,0)/(a.length-1));};
  return Object.values(by).map(d=>({name:d.name,laps:d.laps,time:d.time,pace:med(d.clean),sd:sd(d.clean),fpl:med(d.fuel),vpl:med(d.ve),
    minLeft:cfg.min>0?Math.max(0,cfg.min-d.time):NaN,maxLeft:cfg.max>0?cfg.max-d.time:NaN,over:cfg.max>0&&d.time>cfg.max}));}

// ---------- pace corrected for fuel and tyres ----------
// laps: [{t, fuel (L on board at the start of the lap), age (laps on these tyres), st (stint), drv}], clean laps only.
// Inside a stint fuel and tyre age move together, and every stop resets both: their effects cannot be told apart from
// lap times alone. So the fuel effect is a setting (fk s per litre, default 0.03) and the tyre degradation is measured
// on what is left: the slope of (t − fk·fuel) on the tyre age inside each stint, pooled. It counts only when it is at
// least twice its standard error. Corrected lap = lap with the tank empty and tyres of 1 lap.
function stCorrPace(laps,o={}){const fk=o.fk>=0?o.fk:ST_DEF.fuelK;const L=laps.filter(l=>l.t>0&&l.fuel>=0&&l.age>=1);const n=L.length;
  if(n<5)return {ok:false,n,fk,why:`servono 5 giri puliti con benzina e gomme note (${n})`};
  const by={};L.forEach(l=>{(by[l.st??0]||(by[l.st??0]=[])).push(l);});let sxy=0,sxx=0,k=0,N=0;const G=Object.values(by).filter(g=>g.length>=3);
  const y=l=>l.t-fk*l.fuel;const mean=a=>a.reduce((x,z)=>x+z,0)/a.length;
  G.forEach(g=>{const xm=mean(g.map(l=>l.age)),ym=mean(g.map(y));g.forEach(l=>{sxy+=(l.age-xm)*(y(l)-ym);sxx+=(l.age-xm)**2;});k++;N+=g.length;});
  let deg=sxx>0?sxy/sxx:NaN,se=NaN;
  if(sxx>0&&N-k-1>0){let e=0;G.forEach(g=>{const xm=mean(g.map(l=>l.age)),ym=mean(g.map(y));g.forEach(l=>{e+=(y(l)-(ym+deg*(l.age-xm)))**2;});});se=Math.sqrt(e/(N-k-1)/sxx);}
  const degOk=Number.isFinite(deg)&&Number.isFinite(se)&&N>=5&&Math.abs(deg)>=2*se;const d=degOk?deg:0;
  const med=a=>{const z=a.slice().sort((p,q)=>p-q);return z.length?z[z.length>>1]:NaN;};
  const C=L.map(l=>({...l,c:l.t-fk*l.fuel-d*(l.age-1)}));const drv={};C.forEach(l=>{if(l.drv)(drv[l.drv]||(drv[l.drv]=[])).push(l.c);});
  return {ok:true,n,fk,deg:Number.isFinite(deg)?deg:NaN,se,degOk,why:degOk?'':N<5||!(sxx>0)?'degrado non misurabile: servono 3 giri puliti in uno stint':'degrado dentro il rumore tra i giri',
    pace:med(C.map(l=>l.c)),drivers:Object.fromEntries(Object.entries(drv).map(([a,v])=>[a,{pace:med(v),n:v.length}])),laps:C};}

// ---------- undercut / overcut, lap by lap ----------
// Both cars stop once with the same pit loss, which cancels out: what changes is the tyres. Lap time on tyres of age a
// = pace + deg·(a − 1); the first lap on new tyres costs `warm` s more (cold tyres, out lap). gap > 0: the rival is
// ahead by gap seconds. under[k]: you stop now, the rival k laps later; over[k]: the rival stops now, you k laps later.
// gain = seconds you make on the rival once both have stopped (positive = good for you).
function stUndercut({gap=0,myPace,rvPace,myAge=1,rvAge=1,deg=0,warm=ST_DEF.warm,maxK=4}){
  if(!(myPace>0)||!(rvPace>0))return {ok:false,why:'passo non misurato'};
  const T=(p,a)=>p+deg*Math.max(0,a-1);const under=[],over=[];
  for(let k=1;k<=maxK;k++){let g=0;for(let j=1;j<=k;j++)g+=T(rvPace,rvAge+j)-(T(myPace,j)+(j===1?warm:0));g+=(T(rvPace,1)+warm)-T(myPace,k+1);
    under.push({k,gain:g,pass:gap>0?g>gap:true});
    let h=0;for(let j=1;j<=k;j++)h+=(T(rvPace,j)+(j===1?warm:0))-T(myPace,myAge+j);h+=T(rvPace,k+1)-(T(myPace,1)+warm);
    over.push({k,gain:h,pass:gap>0?h>gap:true});}
  const bu=under.reduce((a,b)=>b.gain>a.gain?b:a),bo=over.reduce((a,b)=>b.gain>a.gain?b:a);
  return {ok:true,gap,deg,warm,under,over,bestU:bu,bestO:bo,
    pick:bu.gain<=0&&bo.gain<=0?'none':bu.gain>=bo.gain?'under':'over'};}

// ---------- class position after each planned stop ----------
// stops: [{lap (laps from now), total (s of that stop)}]; me: {pace}; cars: [{id, rel (s behind you now, < 0 = ahead),
// pace, nextIn (laps to its next stop, NaN unknown), len (its stint length), loss (s per stop)}]. A rival with no stop
// seen gets your average stint length and pays the expected share of a stop (loss · laps / len): an estimate, said so.
function stPosAfter(stops,me,cars,o={}){const avgLen=o.len>0?o.len:NaN;let mine=0;
  return stops.map(sp=>{mine+=sp.total||0;const dl=sp.lap;const myT=dl*me.pace+mine;let est=false;
    const R=cars.filter(c=>c.pace>0).map(c=>{let ns=0;const len=c.len>0?c.len:avgLen,loss=c.loss>0?c.loss:(o.loss||0);
      if(Number.isFinite(c.nextIn)&&len>0)ns=c.nextIn<=dl?1+Math.floor((dl-c.nextIn)/len):0;
      else if(len>0){ns=dl/len;est=true;}
      return {id:c.id,name:c.name,rel:c.rel+(dl*c.pace+ns*loss)-myT};}).sort((a,b)=>a.rel-b.rel);
    const ahead=R.filter(r=>r.rel<0);const front=ahead[ahead.length-1]||null,back=R.find(r=>r.rel>=0)||null;
    return {lap:sp.lap,pos:ahead.length+1,front,back,est};});}

// ---------- driving time against the limits ----------
// plan stints carry the driver and the laps; driven: {name: seconds already driven}; pace: s per lap (per driver if known)
function stDriveCheck(plan,driven,cfg={},pace={}){const T={...driven};(plan?.stints||[]).forEach(s=>{if(!s.driver)return;const p=pace[s.driver]>0?pace[s.driver]:pace._>0?pace._:NaN;
    T[s.driver]=(T[s.driver]||0)+(Number.isFinite(p)?s.laps*p:0);});
  return Object.entries(T).map(([name,t])=>({name,t,over:cfg.max>0&&t>cfg.max,short:cfg.min>0&&t<cfg.min,maxLeft:cfg.max>0?cfg.max-t:NaN,minLeft:cfg.min>0?cfg.min-t:NaN}));}

// ---------- decisions: short, motivated, by priority, deduplicated ----------
// x: {age (s since the last data), conn ('on'|'off'), lap, left (laps of range), need (fuel-laps to the flag: laps still
// to run minus the part of this lap already done), margin (safety laps), lim ('fuel'|'ve'), save (L or % per lap to save
// one stop, with its unit), rejoin, undercut, driverIn (min), stale, plan}
const ST_PRI={stale:0,conn:0,box:1,fuel:1,dmg:1,pen:2,flag:2,tyre:3,save:3,under:3,traffic:4,approach:4,driver:4,plan:5};
function stDecide(x){const out=[];const add=(k,txt,why,lvl='warn')=>{if(!out.some(o=>o.k===k))out.push({k,txt,why,lvl,pri:ST_PRI[k]??9});};
  if(x.conn==='off'){add('conn','Connessione interrotta','nessun dato dal bridge o dal server: le previsioni sono ferme','bad');}
  else if(x.age>8){add('stale','Dati non aggiornati',`ultimo dato ${Math.round(x.age)} s fa: le previsioni non sono attendibili`,'bad');}
  const live=x.conn!=='off'&&!(x.age>8);
  const what=x.lim==='ve'?'energia':'carburante';const mg=Number.isFinite(x.margin)?x.margin:0.3;
  if(live&&Number.isFinite(x.left)&&Number.isFinite(x.need)&&x.left>=x.need){const m=x.left-x.need;
    if(m<mg)add('fuel','Arrivi alla bandiera al limite',`${what} per ${x.left.toFixed(1)} giri, ne servono ${x.need.toFixed(1)}: margine ${m.toFixed(2)} giri, risparmia un poco`,'warn');}
  else if(live&&Number.isFinite(x.left)){const n=Math.floor(x.left);if(n<=0)add('box','Box in questo giro',`${x.lim==='ve'?'energia':'carburante'} per ${x.left.toFixed(1)} giri`,'bad');else if(n<=3)add('box',`Box tra ${n} ${n===1?'giro':'giri'}`,`${x.lim==='ve'?'energia':'carburante'} per ${x.left.toFixed(1)} giri`,n<=1?'bad':'warn');}
  if(live&&x.save&&x.save.v>0)add('save',`Risparmia ${x.save.txt} per evitare una sosta`,x.save.why,'info');
  if(live&&x.undercut)add('under','Rischio undercut',x.undercut,'warn');
  if(live&&x.rejoin&&x.rejoin.traffic?.length){const o=x.rejoin.traffic[0];add('traffic','Traffico previsto al rientro',`rientro a ${Math.abs(o.dg).toFixed(1)} s ${o.dg<0?'dietro':'davanti'} a ${o.r.drv||o.r.veh} (${o.r.cls})`,'info');}
  if(live&&x.approach)add('approach',x.approach.txt,x.approach.why,'info');
  if(live&&Number.isFinite(x.driverIn)&&x.driverIn<=12)add('driver',`Cambio pilota tra ${Math.max(1,Math.round(x.driverIn))} minuti`,x.driverWhy||'dal piano piloti','info');
  (x.extra||[]).forEach(e=>add(e.k,e.txt,e.why,e.lvl));
  return out.sort((a,b)=>a.pri-b.pri);}

// ---------- endurance (2.33): traffic in time, stop options, resources apart ----------
// a car's lap as time against lap fraction: uniform at pace p, or per sector when its sector times and the sector ends
// (lap fractions, learned on track) are known; the sectors keep their proportions and are scaled to the pace
function stProf(p,sec,cut){if(!(p>0))return null;const ok=Array.isArray(sec)&&sec.length===3&&sec.every(v=>v>0)&&Array.isArray(cut)&&cut.length===2&&cut[0]>0&&cut[1]>cut[0]&&cut[1]<1;
  const F=ok?[0,cut[0],cut[1],1]:[0,1],T=ok?[0,sec[0],sec[0]+sec[1],sec[0]+sec[1]+sec[2]]:[0,p];const k=p/T[T.length-1];return {p,F,T:T.map(t=>t*k),sec:ok};}
// lap fraction reached t seconds after being at fraction f0 (laps count: 2.3 = two laps and 30%)
function stPos(P,f0,t){const n0=Math.floor(f0),fm=f0-n0;let tau=P.p;for(let i=1;i<P.F.length;i++)if(fm<=P.F[i]){tau=P.T[i-1]+(fm-P.F[i-1])/(P.F[i]-P.F[i-1])*(P.T[i]-P.T[i-1]);break;}
  const x=tau+t,n=Math.floor(x/P.p),r=x-n*P.p;for(let i=1;i<P.T.length;i++)if(r<=P.T[i])return n0+n+P.F[i-1]+(r-P.T[i-1])/(P.T[i]-P.T[i-1])*(P.F[i]-P.F[i-1]);return n0+n+1;}
// on-track encounters in the next hor seconds, both ways: slower cars we reach ahead, faster cars that reach us from
// behind (any class). Distance on track (ld, L metres), not the race gap. prof(r) → {p, sd, sec, cut}. A car within
// minRate s/lap of our pace is not closing: filtered and counted. at = our lap fraction when we meet (the corner);
// sd = ± seconds from the pace spread of both cars (est = spread not measured, 0.3 s/lap assumed).
function stTraffic(cars,me,prof,L,o={}){const H=o.hor||[30,60,90],hmax=Math.max(...H),minRate=o.minRate??0.05,dt=o.dt||0.5;const out={list:[],flat:0,n:{}};H.forEach(h=>out.n[h]=0);
  if(!me||!(L>0)||!Number.isFinite(me.ld))return out;const mk=r=>{const x=prof(r);if(!x)return null;const P=stProf(x.p,x.sec,x.cut);if(P)P.sd=x.sd;return P;};const pm=mk(me);if(!pm||!(pm.p>0))return out;const f0=me.ld/L;
  cars.forEach(r=>{if(r===me||r.veh===me.veh||r.out||r.inPit||r.gar||!Number.isFinite(r.ld))return;const pr=mk(r);if(!pr||!(pr.p>0))return;
    const rate=pr.p-pm.p;if(Math.abs(rate)<minRate){out.flat++;return;}
    const f=((((r.ld-me.ld)/L)%1)+1)%1,ahead=rate>0,r0=ahead?f:f-1;let prev=r0,hit=NaN;
    for(let t=dt;t<=hmax+1e-9;t+=dt){const rel=stPos(pr,f0+r0,t)-stPos(pm,f0,t);if(Math.sign(rel)!==Math.sign(prev)||rel===0){hit=t-dt+dt*Math.abs(prev)/(Math.abs(prev)+Math.abs(rel)||1);break;}prev=rel;}
    if(!Number.isFinite(hit))return;const est=!(pm.sd>0&&pr.sd>0);const sr=Math.sqrt((pm.sd>0?pm.sd:0.3)**2+(pr.sd>0?pr.sd:0.3)**2);
    out.list.push({r,dir:ahead?'ahead':'behind',t:hit,sd:Math.min(hit,hit*sr/Math.abs(rate)),est,rate,at:((stPos(pm,f0,hit)%1)+1)%1,sec:pm.sec&&pr.sec});});
  out.list.sort((a,b)=>a.t-b.t);out.list.forEach(e=>H.forEach(h=>{if(e.t<=h)out.n[h]++;}));return out;}
// box at the end of this lap (k = 0) or k laps later × fuel only / 2 tyres / 4 tyres. s = {fuel, fpl, ve, vpl, tank,
// lapDone, need (laps to the flag from here), lap (laps done)}. Fuel and energy added: what the rest needs plus the
// margin, within the tank. o = {sc (SC/FCY now: the lane costs pitLane/scPace for a stop now, as stScBox), drvLeft (laps
// the driver in the car may still drive, NaN = no limit), plan (locked plan, stops with lap = laps done + at), wet (rain
// on slicks)}. Each option: time lost, class position and gaps after the stop with the others at their pace, cars within
// ±2 s at the rejoin, why it is not possible. The others' own stops in between are not known (note).
function stStopOptions(c,s,cars,me,paceOf,o={}){const K=o.at||[0,1,2],mp=paceOf(me),out=[];if(!me||!(mp>0)||!(s.fpl>0))return out;
  const tank=s.tank>0?s.tank:Infinity,useV=s.ve>=0&&s.vpl>0,mg=c.marginLaps>=0?c.marginLaps:0.3;
  const nx=o.plan&&o.plan.stops?o.plan.stops.find(z=>z.lap>=s.lap):null;
  [['fuel','Solo benzina'],['t2','2 gomme'],['t4','4 gomme']].forEach(([sv,lab])=>K.forEach(k=>{const why=[],note=[];const run=(1-(s.lapDone||0))+k;
    const fAt=s.fuel-s.fpl*run,vAt=useV?s.ve-s.vpl*run:NaN;if(fAt<0)why.push('carburante finito prima della sosta');if(vAt<0)why.push('energia finita prima della sosta');
    const rest=Math.max(0,(s.need||0)-run);const addF=Math.max(0,Math.min(tank-Math.max(0,fAt),(rest+mg)*s.fpl-Math.max(0,fAt)));const addV=useV?Math.max(0,Math.min(1-Math.max(0,vAt),(rest+mg)*s.vpl-Math.max(0,vAt))):0;
    if(Number.isFinite(tank)&&(rest+mg)*s.fpl>tank+1e-9)note.push('serve un\'altra sosta dopo questa');
    const tyT=sv==='t4'?c.tyreTime:sv==='t2'?(c.tyre2Time>0?c.tyre2Time:c.tyreTime/2):0;if(sv==='t2'&&!(c.tyre2Time>0))note.push('2 gomme: metà del tempo di 4 (impostabile)');
    const dl=o.drvLeft;const driver=Number.isFinite(dl)&&dl<run+rest;if(Number.isFinite(dl)&&dl<run)why.push('oltre il limite di guida del pilota');if(driver)note.push('cambio pilota');
    const T=stStopTime({...c,tyreTime:tyT},{fuel:addF,ve:addV,tyres:sv!=='fuel',driver});let lane=T.lane;if(o.sc&&k===0){lane=c.pitLane/(c.scPace>1?c.scPace:1);note.push('con SC/FCY in corso');}else if(o.sc)note.push('la neutralizzazione potrebbe finire prima');
    const total=lane+T.svc;if(o.wet&&sv!=='t4')note.push('pioggia: valuta le gomme da bagnato');
    const oth=cars.filter(r=>r!==me&&r.veh!==me.veh&&!r.out).map(r=>{const p=paceOf(r);return {r,dg:(r.g-me.g)+run*((p>0?p:mp)-mp)-total};});
    const cl=oth.filter(z=>z.r.cls===me.cls);const ah=cl.filter(z=>z.dg<0).sort((a,b)=>b.dg-a.dg)[0]||null,bh=cl.filter(z=>z.dg>=0).sort((a,b)=>a.dg-b.dg)[0]||null;
    const plan=!!(nx&&nx.lap===s.lap+k&&(!!nx.tyres===(sv!=='fuel')));
    out.push({k,sv,label:lab,ok:!why.length,why,note,total,lane,svc:T.svc,addF,addV,driver,pic:1+cl.filter(z=>z.dg<0).length,pos:1+oth.filter(z=>z.dg<0).length,ahead:ah,behind:bh,
      traffic:oth.filter(z=>Math.abs(z.dg)<=2).sort((a,b)=>Math.abs(a.dg)-Math.abs(b.dg)),plan});}));
  const ok=out.filter(x=>x.ok);if(ok.length){const b=ok.reduce((a,x)=>x.pic<a.pic||x.pic===a.pic&&x.total<a.total?x:a);b.best=true;}return out;}
// fuel, virtual energy and battery apart. Each: laps it allows, margin against `need` laps (the flag or the next stop),
// the per-lap target that reaches need + margin, the saving asked and its time cost (saveCost s/lap every 10%).
// Battery: bpl = net change per lap (it recharges in the lap); limiting only when it drains.
function stResources({fuel,fpl,ve,vpl,bat,bpl,need,margin=ST_DEF.marginLaps,saveMax=ST_DEF.saveMax,saveCost=ST_DEF.saveCost}){
  const one=(k,amt,per)=>{if(!(amt>=0))return {k,ok:false,why:'non letto dal gioco'};if(!(per>0))return {k,amt,ok:false,why:'consumo non ancora misurato'};
    const laps=amt/per,m=Number.isFinite(need)?laps-need:NaN,tgt=Number.isFinite(need)&&need>0?amt/(need+margin):NaN,save=Number.isFinite(tgt)&&tgt<per?1-tgt/per:0;
    return {k,ok:true,amt,per,laps,margin:m,target:tgt,save,can:save<=saveMax+1e-9,cost:save*10*saveCost};};
  const F=one('fuel',fuel,fpl),V=ve>=0&&vpl>0?one('ve',ve,vpl):{k:'ve',ok:false,why:ve>=0?'consumo non ancora misurato':'non usata da questa auto'};
  let B;if(!(bat>=0))B={k:'bat',ok:false,why:'non letta dal gioco'};else if(!Number.isFinite(bpl))B={k:'bat',ok:false,amt:bat,why:'bilancio nel giro non ancora misurato'};
  else if(bpl>-0.002)B={k:'bat',ok:false,amt:bat,per:bpl,why:'si ricarica nel giro: non limita',rech:true};else B=one('bat',bat,-bpl);
  const all=[F,V,B].filter(x=>x.ok);const lim=all.length?all.reduce((a,x)=>x.laps<a.laps?x:a).k:'';return {F,V,B,lim,need};}
// lift-and-coast: the braking zones with the highest approach speed share the saving; time cost from saveCost.
// Z = [{n, at (lap fraction), v (km/h)}]; q = consumption at full throttle per second (same unit as per), NaN = unknown.
function stLiftCoast(Z,save,per,q,o={}){if(!(save>0)||!Array.isArray(Z)||!Z.length)return null;const N=Math.min(o.max||3,Z.length);const pts=[...Z].sort((a,b)=>b.v-a.v).slice(0,N);
  const amt=save*per,tl=q>0?amt/q:NaN,cost=save*10*(o.saveCost??ST_DEF.saveCost),w=pts.reduce((a,z)=>a+z.v,0);
  return {amt,tl,cost,pts:pts.map(z=>({...z,lift:Number.isFinite(tl)?tl*z.v/w:NaN,cost:cost*z.v/w}))};}

// ---------- the flag, tyre life, stints (3.4.0) ----------
// where the flag of a timed race falls and how close it is to one lap more or one less. The leader finishes on the first
// crossing after zero, everyone else on their next crossing. leadLost / myLost: seconds still to lose in the pits.
// over: seconds after zero when the leader crosses; spare: seconds left on the clock when they start the last lap;
// after: seconds between the leader's flag and ours; before: how long before the leader's flag we start our last lap.
function stFlag({rem,leadPace,leadTil=0,myPace,myTil=0,leadLost=0,myLost=0,leader=false}){
  if(!(rem>=0))return {ok:false,why:'tempo rimasto non noto'};if(!(leadPace>0)||!(leader||myPace>0))return {ok:false,why:'passo del leader o nostro non noto'};
  const lF=Math.max(0,leadPace-leadTil)+leadLost,mF=leader?lF:Math.max(0,myPace-myTil)+myLost,mp=leader?leadPace:myPace;
  const k=rem<=lF?0:Math.ceil((rem-lF)/leadPace-1e-9),tFin=lF+k*leadPace,mine=t=>t<=mF?0:Math.ceil((t-mF)/mp-1e-9),j=mine(tFin),laps=j+1;
  const over=tFin-rem,spare=k>0?leadPace-over:NaN,after=mF+j*mp-tFin,before=!leader&&j>0?mp-after:NaN;
  // one lap more: the leader gains «over» seconds and starts another lap from just before zero, or we gain «after» on the
  // leader; one less: the leader loses «spare» and finishes just after zero, or we lose «before»
  const up=Math.min(leader||mine(rem+leadPace)+1>laps?over:Infinity,leader?Infinity:after),dn=Math.min(k>0&&(leader||mine(rem)+1<laps)?spare:Infinity,before>=0?before:Infinity);
  // the pace is never known better than about 0.3 s in 100: over the time left, that is the band where both are possible
  const tol=Math.max(5,rem*.003),near=Math.min(up,dn)>tol?'':up<=dn?'up':'dn';
  return {ok:true,laps,lead:k+1,tFin,over,spare,after,before,up,dn,tol,near};}
// stops a car still has to make, from its own stints (rs = stRivalStop) and the laps to the flag
function stStopsLeft(rs,toGo){if(!rs?.ok||!(rs.len>0)||!Number.isFinite(toGo))return NaN;const i=Math.max(0,rs.in);return i>=toGo?0:Math.ceil((toGo-i)/rs.len);}
// what one lap less, the laps expected and one more ask of fuel and energy; d: left over (negative: missing)
function stFlagNeeds({laps,lapDone=0,fuel,fpl,ve,vpl}){if(!Number.isFinite(laps))return [];const one=(have,per,n)=>have>=0&&per>0?{need:n*per,d:have-n*per}:null;
  return [-1,0,1].filter(z=>laps+z>=1).map(z=>{const n=Math.max(0,laps+z-lapDone);return {z,laps:laps+z,F:one(fuel,fpl,n),V:one(ve,vpl,n)};});}
// tyres: now = tread left per wheel (0–1), laps = [{wear:[4] %}] run on these tyres without pit laps; the wear per lap is
// the median of the last five. sets: how worn the worst wheel is at the end of this stint and after one and two more on the same set
function stTyreLife({now,laps=[],limit=35,toStop,toFlag,stint}){if(!Array.isArray(now)||now.length!==4||!now.every(v=>v>0&&v<=1))return {ok:false,why:'usura non ricevuta'};
  const L=laps.filter(l=>Array.isArray(l.wear)&&l.wear.length===4&&l.wear.every(v=>v>=0&&v<15)&&l.wear.some(v=>v>0)).slice(-5),used=now.map(v=>(1-v)*100);
  if(L.length<2)return {ok:false,why:`servono 2 giri con queste gomme (${L.length})`,used};const med=a=>{const s=a.slice().sort((x,y)=>x-y);return s[s.length>>1];};
  const w=used.map((u,i)=>{const per=med(L.map(l=>l.wear[i])),f=n=>Number.isFinite(n)?u+per*n:NaN;return {used:u,per,left:per>0?Math.max(0,(limit-u)/per):Infinity,atStop:f(toStop),atFlag:f(toFlag),f};});
  let worst=0;w.forEach((x,i)=>{if(x.left<w[worst].left)worst=i;});
  const sets=Number.isFinite(toStop)&&stint>0&&Number.isFinite(stint)?[0,1,2].map(k=>{const n=Number.isFinite(toFlag)?Math.min(toFlag,toStop+k*stint):toStop+k*stint,v=Math.max(...w.map(x=>x.f(n)));return {k,laps:n,used:v,ok:v<=limit};}).filter((s,i,a)=>!i||s.laps>a[i-1].laps+.5):[];
  return {ok:true,n:L.length,limit,w,worst,left:w[worst].left,sets};}
// our stints: a lap that ends in the box closes one. The average leaves out the first lap, box laps, cancelled and slow ones
function stStints(laps){const out=[];let c=null;(laps||[]).forEach(l=>{if(!c){c={i:out.length+1,laps:[]};out.push(c);}c.laps.push(l);if(l.pit)c=null;});
  const sum=(a,k)=>{const v=a.map(l=>l[k]).filter(x=>x>0);return v.length?v.reduce((x,y)=>x+y,0):NaN;};
  return out.map(s=>{const L=s.laps,cl=L.filter((l,i)=>i>0&&!l.pit&&!l.inv&&l.t>0),b=cl.length?Math.min(...cl.map(l=>l.t)):NaN,g=cl.filter(l=>l.t<=b*1.05),avg=g.length?g.reduce((x,l)=>x+l.t,0)/g.length:NaN;
    const W=L.filter(l=>Array.isArray(l.wear)&&l.wear.length===4);return {i:s.i,laps:L,drv:[...new Set(L.map(l=>l.drv).filter(Boolean))],from:L[0].n,to:L[L.length-1].n,time:sum(L,'t'),best:b,avg,n:g.length,
      sd:g.length>2?Math.sqrt(g.reduce((x,l)=>x+(l.t-avg)**2,0)/(g.length-1)):NaN,fuel:sum(L,'fuel'),ve:sum(L,'ve'),wear:W.length?Math.max(...[0,1,2,3].map(i=>W.reduce((x,l)=>x+Math.max(0,l.wear[i]),0))):NaN,open:!L[L.length-1].pit};});}
