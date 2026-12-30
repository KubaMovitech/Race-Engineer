// ================= SOURCES (2.33): one logical session from MoTeC + DuckDB + results + setup =================
// The MoTeC export (LOG) and LMU's .duckdb can record the same run. They become one session only when:
//   · track, driver, car and session type do not conflict (an empty field is unknown, never a difference);
//   · the files start within 15 h of each other (the MoTeC time is local, the DuckDB one UTC: the hours of the time zone
//     are found, not assumed);
//   · the speed is the same along the whole run: the two clocks (and the laps with the same time) say where to look, the
//     shift with the smallest difference is found to 5 ms, and what is left must stay under 0.3 km/h on average. Measured
//     on 77 pairs of real files: the same run leaves at most 0.055, two different runs at least 0.67. Complete laps are
//     not needed;
//   · brake and steering coincide too, and the shift stays the same at the start, in the middle and at the end.
// A car that hardly moves says little: joined only if the two files also start and last the same, otherwise proposed. Two equally good recordings: neither is joined, the Fonti
// tab shows why and lets you pair, split or move the offset by hand (LS 'src:pairs'). The original files stay as they are.
// Joined: the MoTeC is the main session. Each channel comes from the file that records it better (SRC_BEST):
// the MoTeC for what the driver and the wheels do, the DuckDB for what only it has, for the place on the track, wind, fuel
// and tyre wear, and for the lap times the game gives. The DuckDB session leaves lds(): every lap is counted once.
const SRC={m:new Map()};   // key "idA|idB" → match result (cleared when the files change)
const SRC_TOL=0.06,SRC_SH=0.5,SRC_V=0.3;   // s · s · km/h
// Of the signals both files hold, the ones the DuckDB records better (measured on pairs of real files); all the others come
// from the MoTeC (100 Hz against 10–50, pedals and steering not rounded). Place on the track: 10 real values a second against
// 5, longitude to the millimetre against 1.7 m. Fuel 15 updates a second against 2. Wind: the MoTeC writes 0. Wear: more digits.
const SRC_BEST=/^(Path Lateral|Track Edge|Lap Distance|GPS Longitude|Wind Speed|Wind Heading|Fuel Level|Tyre (Wear|Life) (FL|FR|RL|RR))$/;
const srcKey=(a,b)=>[a.id,b.id].sort().join('|');
const srcFmt=S=>S.meta?.fmt==='duckdb'?'DuckDB':'MoTeC';
function srcAbs(S){const m=S.meta||{},d=String(m.date||''),t=String(m.time||'');let y,mo,da;
  let r=/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/.exec(d);if(r){da=+r[1];mo=+r[2];y=+r[3];}else{r=/^(\d{4})-(\d{2})-(\d{2})/.exec(d);if(r){y=+r[1];mo=+r[2];da=+r[3];}}
  const h=/^(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(t);if(!y||!h)return NaN;return Date.UTC(y,mo-1,da,+h[1],+h[2],+(h[3]||0))/1000;}
function srcTrack(v){const s=String(v||'');if(!s.trim())return '';if(typeof libTrack==='function'){const t=libTrack(s);if(t)return t[0];}return norm(s).replace(/[^a-z0-9]/g,'');}
function srcSessKind(v){const s=String(v||'').toLowerCase();return !s?'':/^p|prac|prov|libere/.test(s)?'P':/^q|qual/.test(s)?'Q':/^r|race|gara/.test(s)?'R':/^w|warm/.test(s)?'W':s;}
// what the metadata say: conflicts stop the pairing; unknown fields are listed, not counted against
function srcMetaCheck(P,D){const a=P.meta||{},b=D.meta||{},bad=[],unk=[];
  const ta=srcTrack(a.venue),tb=srcTrack(b.venue);if(ta&&tb){if(ta!==tb)bad.push(`pista diversa (${a.venue} · ${b.venue})`);}else unk.push('pista');
  if(a.driver&&b.driver){const w=x=>new Set(norm(x).split(/[^a-z0-9]+/).filter(y=>y.length>1));const x=w(a.driver),y=w(b.driver);if(![...x].some(z=>y.has(z)))bad.push('pilota diverso');}else unk.push('pilota');
  const cs=carSame(a.car,b.car);if(cs===false)bad.push(`auto diversa (${a.car} · ${b.car})`);else if(cs==null)unk.push('auto');
  const ka=srcSessKind(a.session),kb=srcSessKind(b.session);if(ka&&kb){if(ka!==kb)bad.push(`tipo di sessione diverso (${a.session} · ${b.session})`);}else unk.push('tipo di sessione');
  const A=srcAbs(P),B=srcAbs(D);let far=false;if(Number.isFinite(A)&&Number.isFinite(B)){if(Math.abs(A-B)>15*3600){far=true;bad.push('date lontane più di 15 ore');}}else unk.push('orario');
  return {bad,unk,far,A,B};}
// runs of consecutive complete laps with the same time and the same gap between the clocks
function srcLapRuns(P,D){const lp=P.laps.filter(l=>l.complete&&l.time>20),ld=D.laps.filter(l=>l.complete&&l.time>20),runs=[];
  for(let i=0;i<lp.length;i++)for(let j=0;j<ld.length;j++){if(Math.abs(lp[i].time-ld[j].time)>SRC_TOL)continue;if(i&&j&&Math.abs(lp[i-1].time-ld[j-1].time)<=SRC_TOL&&Math.abs((lp[i-1].t0-ld[j-1].t0)-(lp[i].t0-ld[j].t0))<0.25)continue;   // inside a run already counted
    const off=lp[i].t0-ld[j].t0,pairs=[[lp[i].i,ld[j].i]];let k=1;
    while(i+k<lp.length&&j+k<ld.length&&Math.abs(lp[i+k].time-ld[j+k].time)<=SRC_TOL&&Math.abs((lp[i+k].t0-ld[j+k].t0)-off)<0.25){pairs.push([lp[i+k].i,ld[j+k].i]);k++;}
    runs.push({off,pairs,err:pairs.reduce((s,[a,b])=>s+Math.abs(P.laps[a].time-D.laps[b].time),0)/pairs.length});}
  return runs.sort((x,y)=>y.pairs.length-x.pairs.length||x.err-y.err);}
// the best shift (s) of D against P around P-time t, from the speed; plus the errors of speed, brake and steering there
function srcShift(P,D,off,t,half=8,offRaw=off){const vp=P.ch['Ground Speed'],vd=D.ch['Ground Speed'];if(!vp||!vd)return null;const dt=0.02,N=Math.round(2*half/dt);
  const a=new Float32Array(N);for(let i=0;i<N;i++)a[i]=sampleAt(vp,t-half+i*dt);
  let best=null;for(let s=-SRC_SH;s<=SRC_SH+1e-9;s+=0.01){let e=0,n=0;for(let i=0;i<N;i++){const x=t-half+i*dt-off-s;if(x<0||x>D.dur)continue;e+=Math.abs(a[i]-sampleAt(vd,x));n++;}
    if(n>N*0.8&&(!best||e/n<best.e))best={s,e:e/n};}
  if(!best)return null;
  const corr=(c1,c2)=>{if(!c1||!c2)return null;const x=[],y=[];for(let i=0;i<N;i++){const tt=t-half+i*dt;x.push(sampleAt(c1,tt));y.push(sampleAt(c2,tt-off-best.s));}
    const mx=mean(x),my=mean(y);let sxy=0,sx=0,sy=0;for(let i=0;i<N;i++){const p=x[i]-mx,q=y[i]-my;if(!Number.isFinite(p)||!Number.isFinite(q))continue;sxy+=p*q;sx+=p*p;sy+=q*q;}
    return sx>1e-6&&sy>1e-6?sxy/Math.sqrt(sx*sy):null;};
  return {t,s:best.s,v:best.e,v0:(()=>{let e=0,n=0;for(let i=0;i<N;i+=5){const x=t-half+i*dt-offRaw;if(x<0||x>D.dur)continue;e+=Math.abs(a[i]-sampleAt(vd,x));n++;}return n?e/n:NaN;})(),
    b:corr(P.ch['Brake Pos'],D.ch['Brake Pos']),st:corr(P.ch['Steering'],D.ch['Steering'])};}
// the speed of P at up to 2400 points of the run, and how far D is from it once moved by `off`
function srcRun(P,D){const vp=P.ch['Ground Speed'],vd=D.ch['Ground Speed'];if(!vp||!vd)return null;const st=Math.max(.25,P.dur/2400),n=Math.max(0,Math.floor((P.dur-1)/st)),a=new Float32Array(n);for(let i=0;i<n;i++)a[i]=sampleAt(vp,.5+i*st);
  const need=.7*Math.min(P.dur,D.dur);
  const err=off=>{let e=0,k=0;for(let i=0;i<n;i++){const x=.5+i*st-off;if(x<0||x>D.dur)continue;e+=Math.abs(a[i]-sampleAt(vd,x));k++;}return k*st>=need?e/k:Infinity;};
  // the smallest difference between lo and hi: 50 ms steps, then 5 ms around the best
  const find=(lo,hi)=>{let b={off:0,e:Infinity};for(let o=lo;o<=hi+1e-9;o+=.05){const e=err(o);if(e<b.e)b={off:o,e};}if(b.e<Infinity){const c=b.off;for(let o=c-.05;o<=c+.0501;o+=.005){const e=err(o);if(e<b.e)b={off:o,e};}}return b;};
  return {a,st,n,err,find};}
// the whole check of two sessions: {st:'ok'|'amb'|'no', why[], unk[], fit, pairs, off, tm, drift, checks[]}
// off = seconds to add to a time of D to get the time of P, at the time tm of P; fit = the signals were compared
function srcMatch(P,D){const k=srcKey(P,D);if(SRC.m.get(k)?.P===P&&SRC.m.get(k)?.D===D)return SRC.m.get(k);
  const M=srcMetaCheck(P,D),r={P,D,st:'no',why:[...M.bad],unk:M.unk,fit:false,pairs:[],off:0,tm:0,drift:0,checks:[],tz:null};
  const done=x=>{SRC.m.set(k,x);return x;};
  if(M.bad.length)return done(r);
  // where to look: the clocks (both recorders start with the car: what is left after whole quarter hours is a few seconds)
  // and every run of laps with the same time
  const cl=Number.isFinite(M.A)&&Number.isFinite(M.B),q=cl?Math.round((M.A-M.B)/900)*900:0,left=cl?q-(M.A-M.B):NaN,win=[];
  if(Math.abs(left)<=60){win.push([-3,3]);if(Math.abs(left)>3)win.push([left-3,left+3]);}
  for(const x of srcLapRuns(P,D).slice(0,8))if(!win.some(([a,b])=>x.off>a&&x.off<b))win.push([x.off-SRC_SH,x.off+SRC_SH]);
  if(!win.length){r.why.push(cl?'orari diversi e nessun giro con lo stesso tempo':'nessun giro con lo stesso tempo');return done(r);}
  const R=srcRun(P,D);if(!R){r.why.push('segnali non confrontabili');return done(r);}
  const found=win.map(([a,b])=>({...R.find(a,b)})).filter(x=>x.e<Infinity).sort((x,y)=>x.e-y.e);
  if(!found.length){r.why.push('le due registrazioni hanno troppo poco in comune');return done(r);}
  // laps driven all alike fit in more than one place: the clocks choose
  const near=x=>Math.abs(left)<=60&&(Math.abs(x.off)<=3.1||Math.abs(x.off-left)<=3.1),alike=x=>x.e<Math.max(2*found[0].e,.1),top=found.find(x=>near(x)&&alike(x))||found[0];r.fit=true;r.off=top.off;r.ev=top.e;
  // the laps both files have in full, at the same moment: more evidence, never a condition
  for(const a of P.laps)if(a.complete){const b=D.laps.find(l=>l.complete&&Math.abs(a.t0-l.t0-r.off)<.6&&Math.abs(a.time-l.time)<.25);if(b)r.pairs.push([a.i,b.i]);}
  // the shops cut the MoTeC file to its one good lap and leave the start of the whole run in it
  const cut=cl&&Math.abs(M.A-M.B)<=5&&Math.abs(r.off)>60;
  r.tz=cl?(cut?0:Math.round((M.A-M.B+r.off)/900)/4):null;r.offRaw=cl&&!cut?(M.B-M.A)+r.tz*3600:r.off;r.ev0=R.err(r.offRaw);if(r.ev0===Infinity)r.ev0=NaN;
  // brake, steering and residual shift where the speed changes most, in each third of the common part
  const lo=Math.max(0,r.off),hi=Math.min(P.dur,D.dur+r.off),len=hi-lo,w=16;let move=0,mv=0,n=0;for(let i=0;i<R.n;i++){const t=.5+i*R.st;if(t<lo||t>hi)continue;move+=R.a[i]/3.6*R.st;mv+=R.a[i];n++;}mv/=n||1;
  let sd=0;for(let i=0;i<R.n;i++){const t=.5+i*R.st;if(t>=lo&&t<=hi)sd+=(R.a[i]-mv)**2;}sd=Math.sqrt(sd/(n||1));
  for(let z=0;z<3;z++){const a=lo+len*z/3,b=lo+len*(z+1)/3;let best=null;for(let t=a+w/2;t<=b-w/2;t+=4){let mn=1e9,mx=-1e9;for(let i=Math.max(0,Math.ceil((t-w/2-.5)/R.st));i<R.n&&.5+i*R.st<=t+w/2;i++){mn=Math.min(mn,R.a[i]);mx=Math.max(mx,R.a[i]);}if(mx-mn>30&&(!best||mx-mn>best.g))best={t,g:mx-mn};}
    if(best){const c=srcShift(P,D,r.off,best.t,w/2,r.offRaw);if(c)r.checks.push(c);}}
  const sh=r.checks.map(c=>c.s),bs=r.checks.map(c=>c.b).filter(x=>x!=null),ss=r.checks.map(c=>c.st).filter(x=>x!=null);
  r.eb=bs.length?Math.min(...bs):null;r.es=ss.length?Math.min(...ss):null;r.tm=r.checks.length?mean(r.checks.map(c=>c.t)):0;
  const spread=sh.length?Math.max(...sh)-Math.min(...sh):0;if(sh.length>1){const c0=r.checks[0],c1=r.checks[sh.length-1];if(spread>=.02)r.drift=(c1.s-c0.s)/Math.max(1,c1.t-c0.t);}
  const n0=r.why.length;
  if(!(r.ev<SRC_V))r.why.push(`velocità diverse anche allineate (${fx(r.ev,2)} km/h di scarto medio)`);
  else{if(r.eb!=null&&r.eb<0.9)r.why.push('freno diverso anche allineato');if(r.es!=null&&r.es<0.9)r.why.push('sterzo diverso anche allineato');
    if(spread>0.1)r.why.push(`lo scarto cambia di ${Math.round(spread*1000)} ms tra inizio e fine`);}
  if(r.why.length>n0)return done(r);
  // enough movement to tell two runs apart, and no other place that fits as well (laps driven all alike, a simulation)
  if((sd<15||move<1500||!r.checks.length)&&!(Math.abs(left)<=30&&Math.abs(r.off)<=3&&Math.abs(P.dur-D.dur)<2)){r.why.push('l\'auto si muove troppo poco: i segnali non bastano per unire da soli');r.st='amb';return done(r);}
  const other=found.find(x=>Math.abs(x.off-top.off)>1&&alike(x)&&near(x)===near(top));
  if(other){r.why.push('due punti della stessa registrazione combaciano allo stesso modo');r.st='amb';return done(r);}
  r.st='ok';return done(r);}

// ---------- joining: channels and names the main session lacks, laps marked twice ----------
function srcMain(a,b){const fa=srcFmt(a),fb=srcFmt(b);if(fa!==fb)return fa==='MoTeC'?[a,b]:[b,a];return a.id<b.id?[a,b]:[b,a];}
// a channel of D on the clock of P. keep = the same channel of P, used where D has nothing (its first and last seconds)
function srcShiftCh(name,c,P,off,drift,tm,keep,geo){const n=Math.max(1,Math.round(P.dur*c.f)),step=STEP_CH.test(name),wrap=name==='Lap Distance';
  const o={f:c.f,u:c.u,n,raw:c.raw,conv:c.conv,src:c.src,alias:c.alias,sem:c.sem,doubt:c.doubt,from:'DuckDB',_k:1,_nil:null};let v=null;
  const at=x=>{if(step)return sampleStep(c,x);if(wrap){const i=Math.floor(x*c.f);if(i>=0&&i+1<c.v.length&&Math.abs(c.v[i+1]-c.v[i])>500)return sampleStep(c,x);}return sampleAt(c,x);};
  const fill=()=>{if(v)return v;v=new Float32Array(n);const D=c._D;for(let i=0;i<n;i++){const t=i/c.f,x=t-off-drift*(t-tm);v[i]=x<0||x>D.dur?(keep?(step?sampleStep:sampleAt)(keep,t)-(geo?.m0||0):NaN):geo?geo.k*at(x)+geo.c:at(x);}return v;};
  Object.defineProperty(o,'v',{get:fill,enumerable:true,configurable:true});Object.defineProperty(o,'_v',{get:fill,enumerable:false,configurable:true});return o;}
// The two files write the position with a different origin: the MoTeC has a fine latitude (1 cm) and a coarse longitude
// (1.7 m), the DuckDB the opposite. The longitude of D goes on the scale of P (a straight line through the whole run) and
// loses the common start, which in single precision would bring the steps back. null when the two do not lie on a line.
function srcGeo(P,D,off,drift,tm){const a=P.ch['GPS Longitude'],b=D.ch['GPS Longitude'],sp=P.ch['Ground Speed'];if(!a||!b||!P.ch['GPS Latitude']||!sp)return null;const X=[],Y=[];
  const st=Math.max(.25,P.dur/6000);for(let t=1;t<P.dur-1;t+=st){const x=t-off-drift*(t-tm);if(x<0||x>D.dur||sampleAt(sp,t)<20)continue;const u=sampleAt(b,x),w=sampleAt(a,t);if(Number.isFinite(u)&&Number.isFinite(w)&&(u||w)){X.push(u);Y.push(w);}}
  if(X.length<200)return null;const mx=mean(X),my=mean(Y);let xx=0,xy=0;X.forEach((u,i)=>{xx+=(u-mx)**2;xy+=(u-mx)*(Y[i]-my);});if(!(xx>0))return null;const k=xy/xx;let e=0;X.forEach((u,i)=>{e+=(Y[i]-my-k*(u-mx))**2;});
  const m=Math.sqrt(e/X.length)*111320*Math.cos(sampleAt(P.ch['GPS Latitude'],P.dur/2)*Math.PI/180);if(!(m<4)||!(Math.abs(k)>.05))return null;return {k,c:-k*mx,m0:my,rms:m};}
function srcJoin(P,D,r){const adj=(LS.get('src:pairs',{})[srcKey(P,D)]?.adj)||0,off=r.off+adj,tm=r.tm||0;
  P.src={twin:D.id,fmt:srcFmt(P),off,drift:r.drift,tm,pairs:r.pairs,r,filled:[],own:{},dead:{},laps:new Map(),tz:r.tz};D.dupOf=P.id;D.src={main:P.id,fmt:srcFmt(D),off:-off};
  const map=new Map(r.pairs),own=new Set(map.values());P.laps.forEach(l=>{if(map.has(l.i))l.twin=map.get(l.i);});D.laps.forEach(l=>{if(own.has(l.i))l.dup=P.id;});
  const geo=srcGeo(P,D,off,r.drift,tm);P.src.geo=geo;
  for(const name of Object.getOwnPropertyNames(D.ch)){if(D.deadCh?.[name])continue;const c=D.ch[name],mine=P.ch[name];if(!c?.v)continue;
    if(mine&&(srcFmt(P)!=='MoTeC'||!SRC_BEST.test(name)||name==='GPS Longitude'&&!geo))continue;c._D=D;
    if(mine)P.src.own[name]=Object.getOwnPropertyDescriptor(P.ch,name);
    if(P.deadCh?.[name]){P.src.dead[name]=P.deadCh[name];delete P.deadCh[name];}   // fixed in P, alive in D
    const o=srcShiftCh(name,c,P,off,r.drift,tm,mine,name==='GPS Longitude'?geo:null);Object.defineProperty(P.ch,name,{value:o,enumerable:Object.prototype.propertyIsEnumerable.call(D.ch,name),configurable:true,writable:true});P.src.filled.push(name);}
  // the lap times the game gives are in the DuckDB; the MoTeC ones are a few ms off
  for(const l of P.laps){const d=l.twin!=null&&D.laps.find(x=>x.i===l.twin);if(d?.official){P.src.laps.set(l.i,[l.time,l.rec,l.official]);l.rec??=l.time;l.time=d.rec??d.time;l.official=true;}}
  pickBest(P);
  // names the MoTeC leaves empty: kept apart (meta.car stays as written in the file: it is part of the session's key)
  if(!P.meta.car&&D.meta.car)P.meta.carTwin=D.meta.car;
  if(D.meta.setup&&!P.meta.setup)P.src.setup=D.meta.setup;
  P.cache.clear();
  // the history keeps one entry per run
  try{const H=LS.get('hist',{}),k=D.id+'|'+D.meta.date+' '+D.meta.time;if(H[k]){delete H[k];LS.set('hist',H);}}catch(e){}}
function srcUnjoin(S){const J=S.src;if(J?.filled){for(const n of J.filled)delete S.ch[n];for(const n in J.own)Object.defineProperty(S.ch,n,J.own[n]);Object.assign(S.deadCh||{},J.dead);
    for(const l of S.laps){const w=J.laps.get(l.i);if(w){[l.time,l.rec,l.official]=w;if(l.rec==null)delete l.rec;}}pickBest(S);}
  if(J?.twin){if(!S.meta.car&&S.meta.veh)S.meta.carTwin=S.meta.veh;else delete S.meta.carTwin;S.laps.forEach(l=>{delete l.twin;});S.cache.clear();}
  if(S.dupOf){S.laps.forEach(l=>{delete l.dup;});}delete S.src;delete S.dupOf;}
// every telemetry file in the app, paired again (called by relink when files are added or removed)
function srcLink(){const all=store.items.filter(x=>x.kind==='ld'&&!x.sample);all.forEach(srcUnjoin);
  const ids=new Set(all.map(x=>x.id));for(const k of [...SRC.m.keys()])if(!k.split('|').every(i=>ids.has(i)))SRC.m.delete(k);
  const dec=LS.get('src:pairs',{}),used=new Set(),out=[];
  const cand=[];for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++){if(srcFmt(all[i])===srcFmt(all[j]))continue;const [P,D]=srcMain(all[i],all[j]);const d=dec[srcKey(P,D)]?.st;if(d==='split')continue;
    const M=srcMetaCheck(P,D);if(M.far&&d!=='pair')continue;const r=srcMatch(P,D);if(r.st==='ok'||(d==='pair'&&(r.fit||r.pairs.length)))cand.push(r);}
  // An explicit choice takes priority. Never break ties by directory order.
  // Keep the remaining equally compatible recordings separate until resolved.
  const manual=r=>dec[srcKey(r.P,r.D)]?.st==='pair';
  const free=r=>!used.has(r.P.id)&&!used.has(r.D.id);
  const blocked=new Set();
  for(const explicit of [true,false]){
    const pool=cand.filter(r=>free(r)&&manual(r)===explicit&&!blocked.has(r.P)&&!blocked.has(r.D));
    const degree=new Map();
    for(const r of pool)for(const s of [r.P,r.D])degree.set(s,(degree.get(s)||0)+1);
    for(const r of pool){
      if(degree.get(r.P)>1||degree.get(r.D)>1){blocked.add(r.P);blocked.add(r.D);continue;}
      used.add(r.P.id);used.add(r.D.id);srcJoin(r.P,r.D,r);out.push(r);
    }
  }
  for(const s of all)s.srcAmbiguous=blocked.has(s);
  return out;}
// for the Fonti tab: the other files that could be the same run, with the reasons
function srcCands(S){const all=store.items.filter(x=>x.kind==='ld'&&!x.sample&&x!==S&&srcFmt(S)!==srcFmt(x));return all.map(o=>{const [P,D]=srcMain(S,o);const M=srcMetaCheck(P,D);if(M.far)return null;return srcMatch(P,D);}).filter(r=>r&&(r.fit||r.st!=='no'||r.why.length<3)).sort((a,b)=>(a.ev??99)-(b.ev??99));}
function srcSet(a,b,st,adj){const [P,D]=srcMain(a,b);const k=srcKey(P,D),dec=LS.get('src:pairs',{});
  if(st==='pair')for(const [key,v] of Object.entries(dec)){
    if(key!==k&&v.st==='pair'&&key.split('|').some(id=>id===P.id||id===D.id))delete dec[key];
  }
  if(st==null)delete dec[k];else dec[k]={...(dec[k]||{}),st,...(adj!=null?{adj}:{})};LS.set('src:pairs',dec);SRC.m.delete(k);}
// the two files of a session (main first) or null
function srcOf(S){if(!S)return null;if(S.dupOf){const P=byId(S.dupOf);return P?{P,D:S,r:P.src?.r}:null;}if(S.src?.twin){const D=byId(S.src.twin);return D?{P:S,D,r:S.src.r}:null;}return null;}
// the channel as S itself recorded it, even when the session now uses the one of the other file; null when only the other has it
function srcOwn(S,n){if(S.src?.dead?.[n])return null;const d=S.src?.own?.[n];if(d)return d.get?d.get.call(S.ch):d.value;return Object.getOwnPropertyDescriptor(S.ch,n)?.value?.from?null:S.ch[n]||null;}
const lapsOnce=S=>S.laps.filter(l=>!l.dup);

// ---------- geometry (2.33): one validated frame for two laps ----------
// Each lap's GPS goes to metres around its own first point (or is used as metres when it is not latitude/longitude),
// then B is laid on A with the best rotation, scale and shift over the points at the same distance. Files of different
// formats can use different origins: the fit puts them in the same frame. If what is left is more than a track's
// width (8 m on average) or the scale is off by more than 3%, the two lines are not drawn together: the comparison by
// distance stays, only the overlay on the map is switched off.
// The games write the longitude in steps (1.3 m at 86° west): alone it makes the line shake. The sideways g is smooth and
// gives the same curvature (g / speed²): the shape of the line comes from it, the place on the track from the GPS.
// null when the two do not agree or the sideways g is missing: then the smoothed GPS stays.
function geoFuse(g,x,y){const n=g.n,V=g.get('Ground Speed'),A=g.get('G Force Lat');if(!V||!A||n<200)return null;const st=g.d[1]-g.d[0],w=m=>Math.max(3,Math.round(m/st)|1),lp=(a,m)=>smooth(smooth(a,w(m)),w(m));
  const X=lp(x,11),Y=lp(y,11),q=Math.max(1,Math.round(8/st)),hg=new Float32Array(n),hi=new Float32Array(n),ds=new Float32Array(n);let last=0;
  for(let i=0;i<n;i++){const a=Math.max(0,i-q),b=Math.min(n-1,i+q);let h=Math.atan2(Y[b]-Y[a],X[b]-X[a]);if(i){while(h-last>Math.PI)h-=2*Math.PI;while(h-last<-Math.PI)h+=2*Math.PI;}hg[i]=last=h;const v=V[i]/3.6;
    ds[i]=i<n-1?Math.max(0,Math.min(3*st,(v+V[i+1]/3.6)/2*(g.t[i+1]-g.t[i]))):0;if(i<n-1)hi[i+1]=hi[i]+(A[i]+A[i+1])/2*9.81/Math.max(64,v*v)*ds[i];}
  const m=Math.round(40/st);let xx=0,yy=0,xy=0;for(let i=m;i<n;i+=5){const a=hi[i]-hi[i-m],b=hg[i]-hg[i-m];xx+=a*a;yy+=b*b;xy+=a*b;}const r=xy/Math.sqrt(xx*yy||1),k=xy/(xx||1);if(!(Math.abs(r)>0.9&&Math.abs(k)>0.7&&Math.abs(k)<1.4))return null;
  for(let i=0;i<n;i++)hi[i]*=k;const dh=lp(Float32Array.from(hg,(h,i)=>h-hi[i]),70),px=new Float32Array(n),py=new Float32Array(n);
  for(let i=0;i<n-1;i++){const h=(hi[i]+dh[i]+hi[i+1]+dh[i+1])/2;px[i+1]=px[i]+Math.cos(h)*ds[i];py[i+1]=py[i]+Math.sin(h)*ds[i];}
  const ex=lp(Float32Array.from(x,(v,i)=>v-px[i]),50),ey=lp(Float32Array.from(y,(v,i)=>v-py[i]),50);let e=0;for(let i=0;i<n;i++){px[i]+=ex[i];py[i]+=ey[i];e+=(px[i]-x[i])**2+(py[i]-y[i])**2;}
  return Math.sqrt(e/n)<1.6?{x:px,y:py,rms:Math.sqrt(e/n)}:null;}
// position of a lap in metres; o = common origin for several laps of one session (otherwise the first point)
function geoXY(g,o){const la=g.get('GPS Latitude'),lo=g.get('GPS Longitude');if(!la||!lo)return null;const n=g.n;let i0=0;while(i0<n&&!(Number.isFinite(la[i0])&&Number.isFinite(lo[i0])&&(la[i0]!==0||lo[i0]!==0)))i0++;if(i0>=n)return null;
  const deg=Math.abs(la[i0])<=90&&Math.abs(lo[i0])<=180,c=Math.cos((o||(o={lat:la[i0],lon:lo[i0]})).lat*Math.PI/180),x=new Float32Array(n),y=new Float32Array(n);
  for(let i=0;i<n;i++){x[i]=deg?(lo[i]-o.lon)*c*111320:lo[i]-o.lon;y[i]=deg?(la[i]-o.lat)*110574:la[i]-o.lat;}const f=geoFuse(g,x,y);return f?{x:f.x,y:f.y,deg,o,rms:f.rms}:{x:smooth(x,5),y:smooth(y,5),deg,o};}
function geoAlign(gA,gB){const A=geoXY(gA);if(!A)return {A:null,B:null,ok:false,why:'GPS assente: niente mappa'};if(!gB)return {A,B:null,ok:true};
  const b=geoXY(gB);if(!b)return {A,B:null,ok:false,why:'GPS assente nel giro A: la mappa mostra solo B'};
  const n=Math.min(gA.n,gB.n),P=[];for(let i=0;i<n;i+=3)if(Number.isFinite(A.x[i])&&Number.isFinite(A.y[i])&&Number.isFinite(b.x[i])&&Number.isFinite(b.y[i]))P.push(i);
  if(P.length<20)return {A,B:null,ok:false,why:'troppi pochi punti GPS in comune'};
  let ax=0,ay=0,bx=0,by=0;for(const i of P){ax+=A.x[i];ay+=A.y[i];bx+=b.x[i];by+=b.y[i];}ax/=P.length;ay/=P.length;bx/=P.length;by/=P.length;
  let sxx=0,sxy=0,bb=0;for(const i of P){const px=b.x[i]-bx,py=b.y[i]-by,qx=A.x[i]-ax,qy=A.y[i]-ay;sxx+=px*qx+py*qy;sxy+=px*qy-py*qx;bb+=px*px+py*py;}
  const th=Math.atan2(sxy,sxx),s=Math.hypot(sxx,sxy)/(bb||1),co=Math.cos(th)*s,si=Math.sin(th)*s,x=new Float32Array(gB.n),y=new Float32Array(gB.n);
  for(let i=0;i<gB.n;i++){const px=b.x[i]-bx,py=b.y[i]-by;x[i]=ax+co*px-si*py;y[i]=ay+si*px+co*py;}
  let e=0;for(const i of P)e+=(x[i]-A.x[i])**2+(y[i]-A.y[i])**2;const rms=Math.sqrt(e/P.length);
  const ok=rms<8&&Math.abs(s-1)<0.03;
  return {A,B:ok?{x,y}:null,ok,rms,scale:s,rot:th*180/Math.PI,why:ok?'':`le coordinate dei due giri non coincidono (scarto medio ${numIt(rms,1)} m${Math.abs(s-1)>=0.03?', scala '+numIt(s,2):''}): sovrapposizione sulla mappa disattivata, il confronto per distanza resta`};}
