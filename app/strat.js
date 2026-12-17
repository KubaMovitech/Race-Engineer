// ================= ENDURANCE STRATEGY: simulator, alternatives, traffic, rivals, drivers, decisions =================
// Only calculations (no page): the Muretto (ui14.js, ui53.js) passes the live state and draws the results.
// Units: seconds, litres, virtual energy as a fraction of a full allocation (0–1), laps. Nothing here invents a number:
// a missing input gives a result marked not available (ok:false + why), never a default that looks measured.

// pit settings the engineer can change (saved per track in the Muretto); refuel and energy rates are what LMU shows
// in the pit menu of the car: set them once from a real stop
const ST_DEF={pitLane:30,fuelRate:2.0,veRate:0,tyreTime:15,driverTime:8,repairTime:0,simult:true,tyreSets:99,tyreStints:1,marginLaps:0.3,saveMax:0.08,saveCost:0.35,
  scLaps:0,scPace:1.6,scCons:0.5,wetFrom:-1,wetPace:1.12,wetCons:0.95,tank:NaN,deg:0};
const ST_SET_L={pitLane:['Corsia box (s persi)','s'],fuelRate:['Rifornimento (L/s)','L/s'],veRate:['Energia (%/s, 0 = insieme al carburante)','%/s'],tyreTime:['Cambio gomme (s)','s'],
  driverTime:['Cambio pilota (s)','s'],repairTime:['Riparazioni (s)','s'],tyreSets:['Treni di gomme disponibili',''],tyreStints:['Stint per treno di gomme',''],marginLaps:['Margine di sicurezza (giri)','giri'],
  saveMax:['Risparmio massimo (%)','%'],saveCost:['Costo del risparmio (s/giro ogni 10%)','s'],scLaps:['Giri previsti con SC/FCY',''],wetFrom:['Pioggia dal giro (−1 = no)',''],deg:['Degrado gomme (s/giro per giro)','s']};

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
// st = {laps (to the flag, from stFlagLaps), fuel, ve, fpl, vpl, pace, tank, tyreAge, drivers:[{name,pace,fpl,vpl}], order:[names], cur}
function stPlan(c,st,{n=0,s=0,k=null}={}){const why=[];k=k||c.tyreStints||1;
  const L=st.laps;if(!(L>0))return {ok:false,why:['giri alla bandiera non noti']};
  const useF=st.fpl>0&&st.fuel>=0,useV=st.vpl>0&&st.ve>=0;if(!useF&&!useV)return {ok:false,why:['consumo per giro non ancora misurato']};
  const tank=st.tank>0?st.tank:c.tank;if(useF&&!(tank>0))why.push('capacità del serbatoio non nota: carburante pieno = livello massimo visto');
  const capF=tank>0?tank:Math.max(st.fuel,st.fuelMax||0);const capV=1;
  const drv=i=>{const o=st.order||[];const name=o.length?o[i%o.length]:st.cur;const d=(st.drivers||[]).find(x=>x.name===name)||{};return {name:name||'',pace:d.pace>0?d.pace:st.pace,fpl:d.fpl>0?d.fpl:st.fpl,vpl:d.vpl>0?d.vpl:st.vpl};};
  const f=1-s;const scL=Math.max(0,Math.round(c.scLaps||0));
  // range of a stint in laps from a level (minus the safety margin)
  const range=(F,V,d)=>Math.min(useF?F/(d.fpl*f):Infinity,useV?V/(d.vpl*f):Infinity)-c.marginLaps;
  const r0=range(st.fuel,st.ve,drv(0)),rF=range(capF,capV,drv(1));if(!(r0>0)&&n===0)return {ok:false,why:['autonomia attuale sotto il margine di sicurezza: serve una sosta subito']};
  if(L>Math.max(0,r0)+n*rF+1e-9)return {ok:false,why:[`${n} ${n===1?'sosta non basta':'soste non bastano'}: servono ${fxS(L,0)} giri, autonomia ${fxS(Math.max(0,r0)+n*rF,1)}`],need:L,avail:Math.max(0,r0)+n*rF};
  // stint lengths: as even as possible within the range of each stint (the first from what is on board)
  const lens=[];let left=L;const first=Math.max(0,Math.min(Math.floor(r0),Math.max(L-n*Math.floor(rF),Math.round(L/(n+1)))));lens.push(n?first:L);left-=lens[0];
  for(let i=1;i<=n;i++){const rest=n-i+1;const x=i===n?left:Math.min(Math.floor(rF),Math.ceil(left/rest));lens.push(x);left-=x;}
  if(lens.some(x=>x<0)||(n&&lens[0]>r0+1e-9)||lens.slice(1).some(x=>x>rF+1e-9))return {ok:false,why:['stint non distribuibili con queste autonomie']};
  // simulate lap by lap: levels, stops, tyres, lap times (saving cost, tyre wear, SC/FCY, rain)
  let F=st.fuel,V=st.ve,tAge=st.tyreAge||0,sets=c.tyreSets,lap=0,t=0,minM=Infinity,useFt=0,useVt=0;const stints=[],stops=[];
  for(let si=0;si<lens.length;si++){const d=drv(si);const from=lap+1;
    if(si>0){// the stop before this stint: what the stint needs + margin, capped by the tank / the full energy
      const needF=useF?Math.min(capF,lens[si]*d.fpl*f+c.marginLaps*d.fpl):0,needV=useV?Math.min(capV,lens[si]*d.vpl*f+c.marginLaps*d.vpl):0;
      const addF=useF?Math.max(0,needF-F):0,addV=useV?Math.max(0,needV-V):0;const tyres=(si%k===0)&&sets>0;if(tyres){sets--;tAge=0;}
      const dch=!!(st.order&&st.order.length>1&&drv(si).name!==drv(si-1).name);const T=stStopTime(c,{fuel:addF,ve:addV,tyres,driver:dch});
      stops.push({lap,addF,addV,tyres,driver:dch?d.name:'',svc:T.svc,total:T.total});F+=addF;V+=addV;t+=T.total;}
    for(let j=0;j<lens[si];j++){lap++;tAge++;const sc=lap<=scL;const wet=c.wetFrom>=0&&lap>=c.wetFrom;const cf=(sc?c.scCons:1)*(wet?c.wetCons:1);
      t+=d.pace*(sc?c.scPace:1)*(wet?c.wetPace:1)+c.saveCost*(s*10)+(c.deg||0)*Math.max(0,tAge-1);
      if(useF){const u=d.fpl*f*cf;F-=u;useFt+=u;}if(useV){const u=d.vpl*f*cf;V-=u;useVt+=u;}}
    const m=Math.min(useF?F/(d.fpl*f):Infinity,useV?V/(d.vpl*f):Infinity);minM=Math.min(minM,m);
    stints.push({from,to:lap,laps:lens[si],driver:d.name,partial:si===lens.length-1&&si>0&&lens[si]<Math.floor(rF),endF:F,endV:V,margin:m});}
  // risk: under a quarter of a lap left at the end of a stint is high (a slower lap, a neutralisation); the planned margin itself is not
  const risk=minM<-1e-6?'impossibile':minM<0.25-1e-6||s>0.7*c.saveMax?'alto':minM<0.8||s>0||scL>0||c.wetFrom>=0?'medio':'basso';
  return {ok:minM>=-1e-6,why,n,s,k,laps:L,time:t,stints,stops,useF:useFt,useV:useVt,margin:minM,risk,tyres:c.tyreSets-sets,lens};}
const fxS=(v,d)=>Number.isFinite(v)?v.toFixed(d):'—';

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
function stPlanCheck(plan,now){if(!plan||!plan.stops)return null;const nx=plan.stops.find(s=>s.lap>=now.lap);if(!nx)return {next:null};
  const drift=Number.isFinite(now.nextPit)?now.nextPit-nx.lap:NaN;return {next:nx,drift,late:drift<0,txt:Number.isFinite(drift)?(drift<0?`l'autonomia finisce ${-drift} giri prima del piano`:drift>0?`margine di ${drift} giri sul piano`:'in linea con il piano'):'autonomia non misurata'};}

// ---------- traffic and rivals ----------
// where we rejoin after a stop now and who is around (any class) within ±win seconds
function stRejoin(cars,me,loss,win=2){if(!me||!(loss>0))return null;const g=me.g+loss;const others=cars.filter(r=>r!==me&&!r.out).map(r=>({r,dg:r.g-g}));
  const pos=1+others.filter(o=>o.dg<0).length,pic=1+others.filter(o=>o.dg<0&&o.r.cls===me.cls).length;const traffic=others.filter(o=>Math.abs(o.dg)<=win).sort((a,b)=>Math.abs(a.dg)-Math.abs(b.dg));
  return {g,pos,pic,traffic,ahead:others.filter(o=>o.dg<0&&o.r.cls===me.cls).sort((a,b)=>b.dg-a.dg)[0]||null,behind:others.filter(o=>o.dg>=0&&o.r.cls===me.cls).sort((a,b)=>a.dg-b.dg)[0]||null};}
// laps to close a gap at the pace difference; NaN when it does not close
function stCatch(gap,myPace,theirPace){const d=theirPace-myPace;return gap>0&&d>0.05?gap/d:NaN;}
// faster classes catching us: who, in how many laps (within the horizon)
function stApproach(cars,me,paceOf,horizon=5){if(!me)return [];const mp=paceOf(me);return cars.filter(r=>r!==me&&r.cls!==me.cls&&!r.out).map(r=>{const p=paceOf(r);let gap=me.g-r.g;if(gap<0)gap+=mp;const l=stCatch(gap,p,mp);return {r,gap,laps:l,pace:p};})
  .filter(x=>Number.isFinite(x.laps)&&x.laps<=horizon).sort((a,b)=>a.laps-b.laps);}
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

// ---------- decisions: short, motivated, by priority, deduplicated ----------
// x: {age (s since the last data), conn ('on'|'off'), lap, left (laps of range), lim ('fuel'|'ve'), save (L or % per lap
// to save one stop, with its unit), rejoin, undercut, driverIn (min), stale, plan}
const ST_PRI={stale:0,conn:0,box:1,fuel:1,dmg:1,pen:2,save:3,under:3,traffic:4,approach:4,driver:4,plan:5};
function stDecide(x){const out=[];const add=(k,txt,why,lvl='warn')=>{if(!out.some(o=>o.k===k))out.push({k,txt,why,lvl,pri:ST_PRI[k]??9});};
  if(x.conn==='off'){add('conn','CONNESSIONE INTERROTTA','nessun dato dal bridge o dal server: le previsioni sono ferme','bad');}
  else if(x.age>8){add('stale','DATI NON AGGIORNATI',`ultimo dato ${Math.round(x.age)} s fa: le previsioni non sono attendibili`,'bad');}
  const live=x.conn!=='off'&&!(x.age>8);
  if(live&&Number.isFinite(x.left)){const n=Math.floor(x.left);if(n<=0)add('box','BOX IN QUESTO GIRO',`${x.lim==='ve'?'energia':'carburante'} per ${x.left.toFixed(1)} giri`,'bad');else if(n<=3)add('box',`BOX TRA ${n} ${n===1?'GIRO':'GIRI'}`,`${x.lim==='ve'?'energia':'carburante'} per ${x.left.toFixed(1)} giri`,n<=1?'bad':'warn');}
  if(live&&x.save&&x.save.v>0)add('save',`RISPARMIA ${x.save.txt} PER EVITARE UNA SOSTA`,x.save.why,'info');
  if(live&&x.undercut)add('under','RISCHIO UNDERCUT',x.undercut,'warn');
  if(live&&x.rejoin&&x.rejoin.traffic?.length){const o=x.rejoin.traffic[0];add('traffic','TRAFFICO PREVISTO AL RIENTRO',`rientro a ${Math.abs(o.dg).toFixed(1)} s ${o.dg<0?'dietro':'davanti'} a ${o.r.drv||o.r.veh} (${o.r.cls})`,'info');}
  if(live&&x.approach)add('approach',x.approach.txt,x.approach.why,'info');
  if(live&&Number.isFinite(x.driverIn)&&x.driverIn<=12)add('driver',`CAMBIO PILOTA TRA ${Math.max(1,Math.round(x.driverIn))} MINUTI`,x.driverWhy||'dal piano piloti','info');
  (x.extra||[]).forEach(e=>add(e.k,e.txt,e.why,e.lvl));
  return out.sort((a,b)=>a.pri-b.pri);}
