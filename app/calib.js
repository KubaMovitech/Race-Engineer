// ================= CALIBRATION: what the user's own archive says about fuel and tyres =================
// The bridge reads the laps of every MoTeC of the user (/ldlaps): lap time, fuel and tyre wear at both ends of each lap. Here the effect
// of the fuel on the lap time and the time lost to the tyres are measured for one car on one track.
// Inside a stint fuel and tyres go down together and the driver learns: a single run cannot tell them apart, many can. So a value counts
// only when it stays the same with whole runs drawn again at random, every step included (bootstrap); otherwise the typical one is used,
// and the app says so. Taking out one run at a time was not enough: on real files it called «measured» a value that half of the runs denied.
const CAL_FUEL=.0003;   // typical: seconds per litre for each second of lap (0.03 s/L on a 100 s lap)
const CAL={runs:null,busy:null,at:0,memo:new Map()};
const calKey=v=>String(v||'').toLowerCase().replace(/#.*$/,'').normalize('NFD').replace(/[^a-z0-9]+/g,'');
const calMed=a=>{const z=a.slice().sort((x,y)=>x-y),n=z.length;return n?n%2?z[n>>1]:(z[n/2-1]+z[n/2])/2:NaN;};
// least squares of y on one or two columns, each run (or stint) with a level of its own; the error is the spread of the results
// without one run at a time
function calLsq(P,k,quick){const by=new Map();P.forEach(p=>{(by.get(p.g)||by.set(p.g,[]).get(p.g)).push(p);});const R=[];
  for(const L of by.values()){if(L.length<2)continue;const m=L[0].x.map((_,j)=>L.reduce((s,p)=>s+p.x[j],0)/L.length),my=L.reduce((s,p)=>s+p.y,0)/L.length;L.forEach(p=>R.push({r:p.r,x:p.x.map((v,j)=>v-m[j]),y:p.y-my}));}
  const S=new Map(),add=(s,p,q)=>{for(let i=0;i<k;i++){for(let j=0;j<k;j++)s.a[i*k+j]+=q*p.x[i]*p.x[j];s.b[i]+=q*p.x[i]*p.y;}};const T={a:new Array(k*k).fill(0),b:new Array(k).fill(0)};
  R.forEach(p=>{if(!S.has(p.r))S.set(p.r,{a:new Array(k*k).fill(0),b:new Array(k).fill(0)});add(S.get(p.r),p,1);add(T,p,1);});
  const solve=({a,b})=>{if(k===1)return a[0]>1e-9?[b[0]/a[0]]:null;const d=a[0]*a[3]-a[1]*a[2];return d>1e-9*Math.max(1e-9,a[0]*a[3])?[(b[0]*a[3]-b[1]*a[1])/d,(b[1]*a[0]-b[0]*a[2])/d]:null;};
  const v=solve(T),n=S.size,res=()=>R.map(p=>p.y-p.x.reduce((s,x,j)=>s+x*v[j],0));if(!v||n<3)return null;if(quick)return {v,res:res()};const J=[];for(const s of S.values()){const z=solve({a:T.a.map((q,i)=>q-s.a[i]),b:T.b.map((q,i)=>q-s.b[i])});if(!z)return null;J.push(z);}
  return {v,se:v.map((_,j)=>{const m=J.reduce((s,z)=>s+z[j],0)/n;return Math.sqrt((n-1)/n*J.reduce((s,z)=>s+(z[j]-m)**2,0));}),n:R.length,runs:n,res:res()};}
// the same measure on the runs drawn again at random (always the same draws): the interval that holds 95 % of the results
function calBoot(P,fit,B=200){const by=new Map();P.forEach(p=>{(by.get(p.r)||by.set(p.r,[]).get(p.r)).push(p);});const G=[...by.values()];let s=7;const rnd=()=>(s=(s*16807)%2147483647)/2147483647,V=[];
  for(let b=0;b<B;b++){const Q=[];for(let i=0;i<G.length;i++)G[Math.floor(rnd()*G.length)].forEach(p=>Q.push({...p,r:i,st:i+'/'+p.st}));const z=fit(Q,true);if(z)V.push(z.v[0]);}
  if(V.length<B*.9)return null;V.sort((x,y)=>x-y);return {lo:V[Math.floor(V.length*.025)],hi:V[Math.ceil(V.length*.975)-1]};}
// runs: [{car, trk, l:[[lap, time, fuel at the start, fuel at the end, wear at the start, wear at the end]…]}]
function calFit(runs,car,trk){const ck=calKey(car),tk=calKey(trk);const R=(runs||[]).filter(r=>ck&&calKey(r.car)===ck&&calKey(r.trk)===tk);
  const good=R.flatMap(r=>r.l.filter(l=>l[1]>0&&l[2]-l[3]>.1&&l[3]>=0).map(l=>l[1]));const best=good.length?Math.min(...good):NaN,out={car,trk,best,runs:R.length,laps:good.length};
  const P=[];R.forEach((r,ri)=>{let st=0,age=0;const w=r.l.map(l=>l[5]-l[4]);const life=calMed(w)<0,W=x=>life?100-x:x;
    r.l.forEach((l,i)=>{const p=r.l[i-1];const tyres=p&&W(l[4])<W(p[5])-.3,gap=p&&(l[0]!==p[0]+1||l[2]>p[3]+1);if(tyres||gap)st++;age=tyres?1:age+1;if(!p||tyres||gap)return;   // never the first lap: cold tyres, or out of the pits
      if(l[1]>0&&l[2]-l[3]>.1&&l[3]>=0&&l[1]<=best*1.03)P.push({r:ri,st:ri+'|'+st,f:(l[2]+l[3])/2,w:W((l[4]+l[5])/2),age,t:l[1]});});});
  out.n=P.length;const typ=CAL_FUEL*(best||100);out.fuel={v:+typ.toFixed(3),ok:false,n:P.length};out.deg={v:NaN,ok:false,n:P.length};if(P.length<12)return out;
  // laps far from the first line (traffic, a mistake) are left out once
  const fit=(pts,x,y,g,k,quick)=>{let q=pts.map(p=>({r:p.r,g:g(p),x:x(p),y:y(p)}));let z=calLsq(q,k,true);if(!z)return null;
    const by=new Map();q.forEach(p=>by.set(p.g,(by.get(p.g)||0)+1));q=q.filter(p=>by.get(p.g)>1);const m=3*1.4826*calMed(z.res.map(Math.abs));const ord=[];const gs=new Map();q.forEach(p=>{(gs.get(p.g)||gs.set(p.g,[]).get(p.g)).push(p);});for(const L of gs.values())ord.push(...L);
    return calLsq(ord.filter((p,i)=>Math.abs(z.res[i])<=m),k,quick)||(quick?z:null);};
  const ff=(q,k)=>fit(q,p=>[p.f,p.w],p=>p.t,p=>p.r,2,k),F=ff(P);if(F){const [v]=F.v,[se]=F.se;Object.assign(out.fuel,{m:v,se,n:F.n,runs:F.runs});if(F.runs>=8&&F.n>=40&&v>.4*typ&&v<2.5*typ&&se<=.3*v){const I=calBoot(P,ff);out.fuel.ci=I;if(I&&I.lo>.4*v&&I.hi<1.6*v){out.fuel.ok=true;out.fuel.v=+v.toFixed(3);}}}
  // what the tyres cost is what is left once the fuel is taken off, so the doubt on the fuel (30 % on the typical value) is in it too
  const fk=out.fuel.v,burn=calMed(R.flatMap(r=>r.l.filter(l=>l[1]>0&&l[2]>l[3]&&l[3]>=0).map(l=>l[2]-l[3]))),fd=(q,k)=>fit(q,p=>[p.age],p=>p.t-fk*p.f,p=>p.st,1,k),D=fd(P);if(D){const [v]=D.v,se=Math.hypot(D.se[0],(out.fuel.ok?out.fuel.se:.3*fk)*burn);Object.assign(out.deg,{v,se,n:D.n,runs:D.runs});if(D.runs>=5&&D.n>=20&&v>=2*se&&v<.01*best){const I=calBoot(P,fd);out.deg.ci=I;out.deg.ok=!!I&&I.lo>0;}}
  return out;}
// the runs of the archive, at most once every ten minutes; null without the bridge
async function calLoad(){if(CAL.busy)return CAL.busy;if(!isBridgeHost()||(CAL.at&&Date.now()-CAL.at<6e5))return CAL.runs;
  return CAL.busy=(async()=>{try{CAL.at=Date.now();for(let i=0;i<240;i++){const r=await fetch('/ldlaps',{cache:'no-store'});if(!r.ok)return CAL.runs;const j=await r.json();if(!j.ok)return CAL.runs;
        if(j.runs){CAL.runs=j.runs;CAL.at=Date.now();CAL.memo.clear();return CAL.runs;}await new Promise(z=>setTimeout(z,500));}}catch(e){}finally{CAL.busy=null;}return CAL.runs;})();}
// what is known now about a car on a track, without waiting: {fuel:{v,ok},deg:{v,ok}}; tLap for the typical value when the archive has none
function calOf(car,trk,tLap){const k=calKey(car)+'|'+calKey(trk);if(!CAL.runs){calLoad();return {fuel:{v:+(CAL_FUEL*(tLap>20?tLap:100)).toFixed(3),ok:false,n:0},deg:{v:NaN,ok:false,n:0}};}
  if(!CAL.memo.has(k))CAL.memo.set(k,calFit(CAL.runs,car,trk));const c=CAL.memo.get(k);if(!(c.best>0)&&tLap>20)return {...c,fuel:{...c.fuel,v:+(CAL_FUEL*tLap).toFixed(3)}};return c;}
// one line that says where the fuel effect comes from
const calFuelTxt=c=>c.fuel.ok?`${tr('misurato su')} ${c.fuel.n} ${tr('tuoi giri con questa auto e pista')} (±${numIt(c.fuel.se,3)})`
  :c.fuel.n>=12?`${tr('valore tipico per questa pista: nei tuoi')} ${c.fuel.n} ${tr('giri benzina e gomme calano insieme e non si separano')}`:tr('valore tipico per questa pista: servono più giri tuoi per misurarlo');
const calCarOf=S=>S.merged?.d?.car||S.meta?.car||S.meta?.carTwin||'';
// seconds per litre for a session: what the user wrote, else what the archive says, else the typical value
function calFuelOf(S,t){const own=LS.get('su:fuelEff',null),c=calOf(calCarOf(S),S.meta?.venue,t),u=own===null||own===''?NaN:+own;return Number.isFinite(u)?{v:u,own:true,c}:{v:c.fuel.v,own:false,c};}
