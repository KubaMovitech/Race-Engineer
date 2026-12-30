// ================= SOURCES (2.33): one logical session from MoTeC + DuckDB + results + setup =================
// The MoTeC export (LOG) and LMU's .duckdb can record the same run. They become one session only when:
//   · track, driver, car and session type do not conflict (an empty field is unknown, never a difference);
//   · the files start within 15 h of each other (the MoTeC time is local, the DuckDB one UTC: the hours of the time zone
//     are found, not assumed);
//   · at least 2 consecutive complete laps have the same time (within 0.06 s) and the same gap between the two clocks:
//     one similar time is never enough;
//   · speed, brake and steering coincide once aligned: the shift is searched ±0.5 s in 10 ms steps at the start, in the
//     middle and at the end of the common laps (offset and drift).
// When two candidates are possible, or a check fails, nothing is joined: the Fonti tab shows why and lets you pair,
// split or move the offset by hand (LS 'src:pairs'). The original files stay as they are.
// Joined: the MoTeC is the main session (its lap times and pedal); the DuckDB lends the channels the MoTeC does not
// have (game throttle, TC, …) shifted by the offset, and its car name and setup. The DuckDB session leaves lds(): every
// lap is counted once in pace, history and reliability.
const SRC={m:new Map()};   // key "idA|idB" → match result (cleared when the files change)
const SRC_TOL=0.06,SRC_SH=0.5;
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
// the whole check of two sessions: {st:'ok'|'amb'|'no', why[], unk[], pairs, off, drift, checks[]}
function srcMatch(P,D){const k=srcKey(P,D);if(SRC.m.get(k)?.P===P&&SRC.m.get(k)?.D===D)return SRC.m.get(k);
  const M=srcMetaCheck(P,D),r={P,D,st:'no',why:[...M.bad],unk:M.unk,pairs:[],off:0,drift:0,checks:[],tz:null};
  const done=x=>{SRC.m.set(k,x);return x;};
  if(M.bad.length)return done(r);
  const runs=srcLapRuns(P,D);
  // the clocks: with both start times known, the right run leaves only the hours of the time zone (± a few seconds);
  // a run shifted by one lap leaves a whole lap time
  const clock=x=>{if(!Number.isFinite(M.A)||!Number.isFinite(M.B))return null;const g=(M.A-M.B)+x.off;return Math.abs(g-Math.round(g/900)*900);};
  runs.forEach(x=>x.cr=clock(x));let top=runs[0];
  if(!top){r.why.push('nessun giro con lo stesso tempo');return done(r);}
  const fit=runs.filter(x=>x.pairs.length>=top.pairs.length-1&&x.cr!=null&&top.cr!=null&&x.cr+20<top.cr).sort((a,b)=>a.cr-b.cr)[0];if(fit)top=fit;
  r.pairs=top.pairs;r.off=top.off;
  // the shops cut the MoTeC file to its one good lap: enough when the two files say the same start and the same time to
  // the thousandth or so (speed, brake and steering are compared below in any case)
  const [p0,d0]=top.pairs[0],cut=P.laps.filter(l=>l.complete).length===1&&Math.abs(M.A-M.B)<=5&&Math.abs(P.laps[p0].time-D.laps[d0].time)<=.005;
  if(top.pairs.length<2&&!cut){r.why.push('un solo giro con un tempo simile: non basta per unire');r.st='amb';}
  const other=runs.find(x=>x!==top&&x.pairs.length>=Math.max(2,top.pairs.length-1)&&Math.abs(x.off-top.off)>1&&(x.cr==null||top.cr==null||Math.abs(x.cr-top.cr)<20));
  if(other){r.why.push(`due possibili corrispondenze (${top.pairs.length} e ${other.pairs.length} giri)`);r.st='amb';}
  // time zone: the clock gap between the files is a whole number of hours (or quarter hours) plus a few seconds
  if(Number.isFinite(M.A)&&Number.isFinite(M.B)){const g=(M.A-M.B)+top.off;const q=Math.round(g/900)*900;r.tz=cut?0:q/3600;if(!cut&&Math.abs(g-q)>180){r.why.push(`orari incompatibili: scarto di ${Math.round(Math.abs(g-q))} s oltre il fuso`);r.st='no';return done(r);}}
  // signals at the start, middle and end of the common laps
  const la=top.pairs.map(([a])=>P.laps[a]);const t1=la[0].t0+la[0].time*0.5,t3=la[la.length-1].t0+la[la.length-1].time*0.5,t2=(t1+t3)/2;
  const ts=la.length>1?[t1,t2,t3]:[la[0].t0+la[0].time*0.3,la[0].t0+la[0].time*0.7];
  r.offRaw=!cut&&Number.isFinite(M.A)&&Number.isFinite(M.B)&&r.tz!=null?(M.B-M.A)+r.tz*3600:top.off;
  for(const t of ts){const c=srcShift(P,D,top.off,t,8,r.offRaw);if(c)r.checks.push(c);}
  if(!r.checks.length){r.why.push('segnali non confrontabili');r.st='no';return done(r);}
  const sh=r.checks.map(c=>c.s);r.shift=median(sh);
  if(r.checks.length>1){const c0=r.checks[0],c1=r.checks[r.checks.length-1];r.drift=(c1.s-c0.s)/Math.max(1,c1.t-c0.t);}
  r.off=top.off+r.shift;r.ev=mean(r.checks.map(c=>c.v));r.ev0=mean(r.checks.map(c=>c.v0));
  const bs=r.checks.map(c=>c.b).filter(x=>x!=null),ss=r.checks.map(c=>c.st).filter(x=>x!=null);r.eb=bs.length?Math.min(...bs):null;r.es=ss.length?Math.min(...ss):null;
  if(!(r.ev<1.5))r.why.push(`velocità diverse anche allineate (${fx(r.ev,2)} km/h di scarto medio)`);
  if(r.eb!=null&&r.eb<0.9)r.why.push('freno diverso anche allineato');
  if(r.es!=null&&r.es<0.9)r.why.push('sterzo diverso anche allineato');
  if(Math.max(...sh)-Math.min(...sh)>0.1)r.why.push(`lo scarto cambia di ${Math.round((Math.max(...sh)-Math.min(...sh))*1000)} ms tra inizio e fine`);
  const sigBad=!(r.ev<1.5)||(r.eb!=null&&r.eb<0.9)||(r.es!=null&&r.es<0.9)||Math.max(...sh)-Math.min(...sh)>0.1;
  r.st=sigBad?'no':r.st==='amb'?'amb':'ok';
  return done(r);}

// ---------- joining: channels and names the main session lacks, laps marked twice ----------
function srcMain(a,b){const fa=srcFmt(a),fb=srcFmt(b);if(fa!==fb)return fa==='MoTeC'?[a,b]:[b,a];return a.id<b.id?[a,b]:[b,a];}
function srcShiftCh(name,c,P,off,drift,tm){const n=Math.max(1,Math.round(P.dur*c.f)),step=STEP_CH.test(name);
  const o={f:c.f,u:c.u,n,raw:c.raw,conv:c.conv,src:c.src,alias:c.alias,sem:c.sem,doubt:c.doubt,from:'DuckDB',_k:1,_nil:null};let v=null;
  const fill=()=>{if(v)return v;v=new Float32Array(n);const D=c._D;for(let i=0;i<n;i++){const t=i/c.f,x=t-off-drift*(t-tm);v[i]=x<0||x>D.dur?NaN:(step?sampleStep(c,x):sampleAt(c,x));}return v;};
  Object.defineProperty(o,'v',{get:fill,enumerable:true,configurable:true});Object.defineProperty(o,'_v',{get:fill,enumerable:false,configurable:true});return o;}
function srcJoin(P,D,r){const adj=(LS.get('src:pairs',{})[srcKey(P,D)]?.adj)||0,off=r.off+adj,tm=r.checks[0]?.t||0;
  P.src={twin:D.id,fmt:srcFmt(P),off,drift:r.drift,pairs:r.pairs,r,filled:[],tz:r.tz};D.dupOf=P.id;D.src={main:P.id,fmt:srcFmt(D),off:-off};
  const map=new Map(r.pairs.map(([a,b])=>[a,b]));P.laps.forEach(l=>{if(map.has(l.i))l.twin=map.get(l.i);});D.laps.forEach(l=>{if([...map.values()].includes(l.i))l.dup=P.id;});
  for(const name of Object.getOwnPropertyNames(D.ch)){if(P.ch[name]||D.deadCh?.[name])continue;const c=D.ch[name];if(!c?.v)continue;c._D=D;
    const o=srcShiftCh(name,c,P,off,r.drift,tm);Object.defineProperty(P.ch,name,{value:o,enumerable:Object.prototype.propertyIsEnumerable.call(D.ch,name),configurable:true,writable:true});P.src.filled.push(name);}
  // names the MoTeC leaves empty: kept apart (meta.car stays as written in the file: it is part of the session's key)
  if(!P.meta.car&&D.meta.car)P.meta.carTwin=D.meta.car;
  if(D.meta.setup&&!P.meta.setup)P.src.setup=D.meta.setup;
  P.cache.clear();
  // the history keeps one entry per run
  try{const H=LS.get('hist',{}),k=D.id+'|'+D.meta.date+' '+D.meta.time;if(H[k]){delete H[k];LS.set('hist',H);}}catch(e){}}
function srcUnjoin(S){if(S.src?.filled)for(const n of S.src.filled)delete S.ch[n];if(S.src?.twin){delete S.meta.carTwin;S.laps.forEach(l=>{delete l.twin;});S.cache.clear();}
  if(S.dupOf){S.laps.forEach(l=>{delete l.dup;});}delete S.src;delete S.dupOf;}
// every telemetry file in the app, paired again (called by relink when files are added or removed)
function srcLink(){const all=store.items.filter(x=>x.kind==='ld'&&!x.sample);all.forEach(srcUnjoin);
  const ids=new Set(all.map(x=>x.id));for(const k of [...SRC.m.keys()])if(!k.split('|').every(i=>ids.has(i)))SRC.m.delete(k);
  const dec=LS.get('src:pairs',{}),used=new Set(),out=[];
  const cand=[];for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++){if(srcFmt(all[i])===srcFmt(all[j]))continue;const [P,D]=srcMain(all[i],all[j]);const d=dec[srcKey(P,D)]?.st;if(d==='split')continue;
    const M=srcMetaCheck(P,D);if(M.far&&d!=='pair')continue;const r=srcMatch(P,D);if(r.st==='ok'||(d==='pair'&&r.pairs.length))cand.push(r);}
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
function srcCands(S){const all=store.items.filter(x=>x.kind==='ld'&&!x.sample&&x!==S&&srcFmt(S)!==srcFmt(x));return all.map(o=>{const [P,D]=srcMain(S,o);const M=srcMetaCheck(P,D);if(M.far)return null;return srcMatch(P,D);}).filter(r=>r&&(r.pairs.length||r.st!=='no'||r.why.length<3));}
function srcSet(a,b,st,adj){const [P,D]=srcMain(a,b);const k=srcKey(P,D),dec=LS.get('src:pairs',{});
  if(st==='pair')for(const [key,v] of Object.entries(dec)){
    if(key!==k&&v.st==='pair'&&key.split('|').some(id=>id===P.id||id===D.id))delete dec[key];
  }
  if(st==null)delete dec[k];else dec[k]={...(dec[k]||{}),st,...(adj!=null?{adj}:{})};LS.set('src:pairs',dec);SRC.m.delete(k);}
// the two files of a session (main first) or null
function srcOf(S){if(!S)return null;if(S.dupOf){const P=byId(S.dupOf);return P?{P,D:S,r:P.src?.r}:null;}if(S.src?.twin){const D=byId(S.src.twin);return D?{P:S,D,r:S.src.r}:null;}return null;}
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
  return {A,B:ok?{x,y}:null,ok,rms,scale:s,rot:th*180/Math.PI,why:ok?'':`le coordinate dei due giri non coincidono (scarto medio ${rms.toFixed(1)} m${Math.abs(s-1)>=0.03?', scala '+s.toFixed(2):''}): sovrapposizione sulla mappa disattivata, il confronto per distanza resta`};}
