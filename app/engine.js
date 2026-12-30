// ================= SHARED ANALYSIS ENGINE: Telemetria, Coach, Race Engineer, Debrief =================
// Only calculations on the distance grid of lapGrid (core.js), no page: results are cached in the session (S.cache) or
// on the grid (g._c) so the pages that use them do not compute them twice.
// One convention everywhere: A = reference, B = personal lap, Delta = B − A, positive = time B loses.
// Every value says where it comes from: 'mis' measured (a channel of the file), 'der' derived from measured channels,
// 'sti' estimated with a model, 'nd' not available. Missing or flat channels are missing, never zero.
const EN_SRC={mis:'misurato',der:'derivato',sti:'stimato',nd:'non disponibile'};
const EN_PH=[['app','Avvicinamento'],['brk','Frenata'],['rel','Rilascio freno'],['ent','Inserimento'],['mid','Centro curva'],['apx','Apex'],['acc','Prima accelerazione'],['exi','Uscita'],['str','Rettilineo successivo']];
const EN_PHN=Object.fromEntries(EN_PH);
// speed classes of a corner by its minimum speed (km/h)
const EN_CLS=[[100,'lenta'],[170,'media'],[Infinity,'veloce']];
const enCls=v=>Number.isFinite(v)?EN_CLS.find(([m])=>v<m)[1]:'—';
const enV=(v,src)=>({v:Number.isFinite(v)?v:NaN,src:Number.isFinite(v)?src:'nd'});

// a channel of a grid, or null when the file does not have it; flat channels are already removed from S.ch at load
// (chqDead, chq.js), so they come back as missing, never as zero
function enCh(g,name){return g.get(name);}
// steering: the wheel angle in degrees when the file has it, else Steering (% of the full lock)
function enSteer(g){const w=enCh(g,'Steering Wheel Position');if(w&&w.some(x=>Math.abs(x)>0.5))return {v:w,u:'°'};const s=enCh(g,'Steering');return s?{v:s,u:'%'}:null;}
const enIdx=(g,d)=>Math.max(0,Math.min(g.n-1,Math.round(d/(g.d[1]-g.d[0]))));
const enDt=(g,i0,i1)=>g.t[Math.min(g.n-1,Math.max(i0,i1))]-g.t[Math.min(g.n-1,i0)];
// time (s) over [i0,i1) where test(i) holds
function enTime(g,i0,i1,test){let s=0;for(let i=Math.max(0,i0);i<Math.min(g.n-1,i1);i++)if(test(i))s+=g.t[i+1]-g.t[i];return s;}

// ---------- delta: B − A on A's grid (B built on the same grid with lapGrid(S,lap,step,gA.len)) ----------
function enDelta(gA,gB){if(!gA||!gB)return null;const k='en:dl:'+(gB.S?.id||'')+':'+gB.lap?.i;if(gA._c[k])return gA._c[k];const n=Math.min(gA.n,gB.n);const o=new Float32Array(n);for(let i=0;i<n;i++)o[i]=gB.t[i]-gA.t[i];gA._c[k]=o;return o;}
// time B − A gained or lost over [i0,i1] (positive = lost)
const enSegDelta=(gA,gB,i0,i1)=>(gB.t[i1]-gB.t[i0])-(gA.t[i1]-gA.t[i0]);

// ---------- corners split in 9 phases, straights between them ----------
// Boundaries (indices on the grid) from speed, brake and throttle; with no brake the lift of the throttle starts the
// braking phase (marked noBrake). The phases tile the lap: app brk rel ent mid apx acc exi str.
function enSegs(g){if(g._c['en:segs'])return g._c['en:segs'];const step=g.d[1]-g.d[0],n=g.n;const sp=g.get('Ground Speed');if(!sp){g._c['en:segs']={corners:[],straights:[]};return g._c['en:segs'];}
  const v=smooth(sp,Math.max(3,Math.round(10/step))),br=enCh(g,'Brake Pos'),th=enCh(g,'Throttle Pos');const m=x=>Math.round(x/step);
  const C=detectCorners(g);const out=[];
  C.forEach((c,k)=>{const s=c.s,e=c.e;let a=c.apex;for(let j=Math.max(s,a-m(20));j<=Math.min(e,a+m(20));j++)if(sp[j]<sp[a])a=j;let bs=c.brake!=null?enIdx(g,c.brake):-1,noBrake=false;
    if(bs<0||bs<s){noBrake=true;bs=a;if(th){for(let j=a;j>s;j--)if(th[j-1]>=90){bs=j;break;}}else bs=Math.max(s,a-m(80));}
    let pk=bs,rel=bs,off=bs;if(br&&!noBrake){for(let j=bs;j<=a;j++)if(br[j]>br[pk])pk=j;const P=br[pk];rel=pk;while(rel<a&&br[rel]>=0.5*P)rel++;off=rel;while(off<a&&br[off]>2)off++;}else{pk=rel=off=bs;}
    const vMin=v[a];let midS=off;while(midS<a&&v[midS]>vMin+2)midS++;let midE=a;while(midE<e&&v[midE]<=vMin+2)midE++;
    const w=Math.max(1,m(5));const ax0=Math.max(midS,a-w),ax1=Math.min(e,a+w);
    let on=ax1;if(th){for(let j=midS;j<e;j++){if(th[j]>15){let ok=true;for(let q=j;q<Math.min(e,j+m(20));q++)if(th[q]<10){ok=false;break;}if(ok){on=j;break;}}}}
    let full=e;if(th){for(let j=Math.max(on,ax1);j<e;j++)if(th[j]>=98){full=j;break;}}
    const acc0=ax1,acc1=Math.max(acc0,Math.min(full,e));const exi1=Math.max(acc1,Math.min(e,Math.max(full,midE)+m(120)));const app0=Math.max(s,bs-m(100));
    // monotone boundaries (a phase can be empty, never negative)
    const B=[app0,bs,rel,off,midS,ax0,ax1,acc1,exi1];for(let i=1;i<B.length;i++)B[i]=Math.max(B[i],B[i-1]);
    out.push({k:c.k,apex:a,s,e,dApex:g.d[a],vMin:sp[a],cls:enCls(sp[a]),noBrake,pk,on,full,B,ph:{app:[B[0],B[1]],brk:[B[1],B[2]],rel:[B[2],B[3]],ent:[B[3],B[4]],mid:[B[4],B[5]],apx:[B[5],B[6]],acc:[B[6],B[7]],exi:[B[7],B[8]]}});});
  // the straight after each corner runs to the next corner's approach (the last one to the end of the lap)
  out.forEach((c,k)=>{const nx=out[k+1];const i1=nx?nx.B[0]:n-1;c.ph.str=[c.B[8],Math.max(c.B[8],i1)];});
  const straights=[];const first=out[0]?out[0].B[0]:n-1;if(first*step>=150)straights.push({k:0,name:'Rettilineo del traguardo',i0:0,i1:first});
  out.forEach(c=>{const [i0,i1]=c.ph.str;if((i1-i0)*step>=150)straights.push({k:c.k,name:'Rettilineo dopo T'+c.k,i0,i1});});
  const r={corners:out,straights};g._c['en:segs']=r;return r;}

// ---------- driving metrics of one corner on one lap ----------
function enCorner(g,c){const S=g.S||{};const sp=g.get('Ground Speed'),br=enCh(g,'Brake Pos'),th=enCh(g,'Throttle Pos'),gear=enCh(g,'Gear'),rpm=enCh(g,'Engine RPM');
  const st=enSteer(g),lat=enCh(g,'G Force Lat'),lon=enCh(g,'G Force Long');const P=c.ph;const i0=P.app[0],i1=P.exi[1];const step=g.d[1]-g.d[0];
  const M={};const mis=(k,v,u)=>{M[k]={...enV(v,'mis'),u};},der=(k,v,u)=>{M[k]={...enV(v,'der'),u};},nd=(k,u)=>{M[k]={v:NaN,src:'nd',u};};
  if(br&&!c.noBrake){mis('brakeD',g.d[P.brk[0]],'m');mis('brakeV',sp[P.brk[0]],'km/h');mis('brakePeak',br[c.pk],'%');der('brakeDur',enDt(g,P.brk[0],P.rel[1]),'s');
    let j=P.brk[0];while(j<c.pk&&br[j]<0.9*br[c.pk])j++;der('brakeRise',enDt(g,P.brk[0],j),'s');der('relDur',enDt(g,P.rel[0],P.rel[1]),'s');}
  else ['brakeD','brakeV','brakePeak','brakeDur','brakeRise','relDur'].forEach(k=>nd(k,''));
  // trail braking: brake still pressed after turn-in (steering above 30% of the corner's peak)
  let turnIn=-1;if(st){let mx=0;for(let i=i0;i<=c.apex;i++)mx=Math.max(mx,Math.abs(st.v[i]));for(let i=i0;i<=c.apex;i++)if(Math.abs(st.v[i])>=0.3*mx){turnIn=i;break;}}
  if(br&&st&&turnIn>=0&&!c.noBrake){let s=0,t=0;for(let i=turnIn;i<P.rel[1];i++){const dt=g.t[i+1]-g.t[i];if(br[i]>2){s+=br[i]*dt;t+=dt;}}der('trail',t,'s');der('trailInt',s,'%·s');}else{nd('trail','s');nd('trailInt','%·s');}
  if(br){der('residual',enTime(g,P.acc[0],P.str[1],i=>br[i]>0.5&&br[i]<5),'s');}else nd('residual','s');
  if(br&&th){der('overlap',enTime(g,i0,i1,i=>th[i]>10&&br[i]>5),'s');der('coast',enTime(g,i0,i1,i=>th[i]<5&&br[i]<2),'s');}else{nd('overlap','s');nd('coast','s');}
  mis('vMin',c.vMin,'km/h');mis('dApex',c.dApex,'m');mis('vExit',sp[P.exi[1]],'km/h');
  if(th){mis('thrOnD',g.d[c.on],'m');mis('fullD',g.d[c.full],'m');der('to100',enDt(g,c.on,c.full),'s');
    let corr=0,hi=th[c.on];for(let i=c.on;i<c.full;i++){hi=Math.max(hi,th[i]);if(hi-th[i]>=10){corr++;hi=th[i];}}der('thrCorr',corr,'');}
  else ['thrOnD','fullD','to100','thrCorr'].forEach(k=>nd(k,''));
  if(st){let mx=0,rate=0;for(let i=i0;i<i1;i++){mx=Math.max(mx,Math.abs(st.v[i]));const dt=g.t[i+1]-g.t[i];if(dt>0)rate=Math.max(rate,Math.abs(st.v[i+1]-st.v[i])/dt);}mis('steerMax',mx,st.u);der('steerRate',rate,st.u+'/s');
    // corrections: reversals of the steering direction bigger than 3% of the peak, beyond the one of a normal corner
    let rev=0,dir=0,ext=st.v[i0];const thr=Math.max(0.5,0.03*mx);for(let i=i0+1;i<i1;i++){const x=st.v[i];if(dir>=0&&x<ext-thr){if(dir>0)rev++;dir=-1;ext=x;}else if(dir<=0&&x>ext+thr){if(dir<0)rev++;dir=1;ext=x;}else if((dir>0&&x>ext)||(dir<0&&x<ext))ext=x;}
    der('steerCorr',Math.max(0,rev-1),'');
    if(lat){const sg=enSteerSign(g);if(sg)der('counter',enTime(g,i0,i1,i=>Math.abs(lat[i])>0.3&&Math.abs(st.v[i])>0.02*mx&&sg*st.v[i]*lat[i]<0),'s');else nd('counter','s');}else nd('counter','s');}
  else ['steerMax','steerRate','steerCorr','counter'].forEach(k=>nd(k,''));
  if(gear){let gmin=99,down=0,up=0;for(let i=P.brk[0];i<=P.exi[1];i++){gmin=Math.min(gmin,gear[i]);if(i>P.brk[0]&&gear[i]<gear[i-1]&&i<=c.apex)down++;if(i>c.apex&&gear[i]>gear[i-1])up++;}mis('gearMin',gmin,'');der('down',down,'');der('up',up,'');}else['gearMin','down','up'].forEach(k=>nd(k,''));
  if(rpm)mis('rpmMin',Math.min(...rpm.subarray(P.brk[0],P.exi[1]+1)),'rpm');else nd('rpmMin','rpm');
  // lock-ups of the front and wheelspin of the rear inside this corner: the events of the lap (events.js); a lap without
  // its own times (an average) reads the wheels point by point
  const ev=typeof evOnGrid==='function'?evOnGrid(g):null;const R={};let wh=true;for(const w of ['FL','FR','RL','RR']){R[w]=typeof wheelRadius==='function'?wheelRadius(g,w):NaN;if(!Number.isFinite(R[w]))wh=false;}
  if(ev?.has.lock||ev?.has.spin){const sum=(k,a,b,f)=>ev.L.filter(x=>x.k===k&&x.i0>=a&&x.i0<=b&&(!f||f(x))).reduce((s,x)=>s+x.dur,0);der('lock',sum('lock',i0,c.apex,x=>x.ax==='F'),'s');der('spin',sum('spin',c.apex,i1),'s');}
  else if(wh&&br&&th){const slip=(w,i)=>{const ws=g.get('Wheel Rot Speed '+w);const vv=sp[i]/3.6;return vv>5?(Math.abs(ws[i])*R[w]-vv)/vv:0;};
    der('lock',enTime(g,i0,c.apex+1,i=>br[i]>10&&Math.min(slip('FL',i),slip('FR',i))<-0.12),'s');der('spin',enTime(g,c.apex,i1,i=>th[i]>20&&Math.max(slip('RL',i),slip('RR',i))>0.10),'s');}
  else{nd('lock','s');nd('spin','s');}
  if(lat&&lon){const gs=enGsum(g);let p=[];for(let i=P.ent[0];i<P.exi[1];i++)p.push(gs.v[i]);der('grip',gs.p95>0?vdMedSafe(p)/gs.p95*100:NaN,'%');}else nd('grip','%');
  // track used: distance from the edge on the car's side at the apex and at the exit (Path Lateral, Track Edge)
  const PL=enCh(g,'Path Lateral'),TE=enCh(g,'Track Edge');if(PL&&TE){const mg=i=>Math.abs(TE[i])-Math.abs(PL[i]);mis('edgeApex',mg(c.apex),'m');let mn=Infinity;for(let i=P.exi[0];i<=P.exi[1];i++)mn=Math.min(mn,mg(i));mis('edgeExit',mn,'m');}else{nd('edgeApex','m');nd('edgeExit','m');}
  der('time',enDt(g,i0,P.exi[1]),'s');return M;}
function vdMedSafe(a){const s=a.filter(Number.isFinite).sort((x,y)=>x-y);return s.length?s[s.length>>1]:NaN;}
// combined g and its 95th percentile on the lap (the grip the lap shows it can use)
function enGsum(g){if(g._c['en:gs'])return g._c['en:gs'];const a=enCh(g,'G Force Lat'),b=enCh(g,'G Force Long');if(!a||!b)return null;const v=new Float32Array(g.n);for(let i=0;i<g.n;i++)v[i]=Math.hypot(a[i],b[i]);
  const s=Array.from(v).filter(Number.isFinite).sort((x,y)=>x-y);const r={v,p95:s.length?s[Math.floor(s.length*0.95)]:NaN};g._c['en:gs']=r;return r;}
// the sign that makes steering and lateral g agree in steady corners (files differ); 0 = cannot tell
function enSteerSign(g){if('en:ss' in g._c)return g._c['en:ss'];const st=enSteer(g),lat=enCh(g,'G Force Lat');let r=0;
  if(st&&lat){let sxy=0,sxx=0,syy=0,n=0;for(let i=0;i<g.n;i++){if(Math.abs(lat[i])<0.4)continue;const x=st.v[i],y=lat[i];sxy+=x*y;sxx+=x*x;syy+=y*y;n++;}if(n>50&&sxx>0&&syy>0){const c=sxy/Math.sqrt(sxx*syy);if(Math.abs(c)>0.5)r=Math.sign(c);}}
  g._c['en:ss']=r;return r;}

// ---------- the same corners on several laps: median, spread, repeatability ----------
// laps are matched to the reference lap's corners by apex distance (± 60 m)
function enCornerStats(S,laps,ref){const key='en:cs:'+ref.i+':'+laps.map(l=>l.i).join(',');if(S.cache.has(key))return S.cache.get(key);
  const gR=lapGrid(S,ref,1);const base=enSegs(gR).corners;const per=laps.map(l=>{const g=lapGrid(S,l,1,gR.len);const cs=enSegs(g).corners;return {l,g,cs};});
  const out=base.map(c=>{const rows=[];per.forEach(p=>{const m=p.cs.reduce((b,x)=>!b||Math.abs(x.dApex-c.dApex)<Math.abs(b.dApex-c.dApex)?x:b,null);if(m&&Math.abs(m.dApex-c.dApex)<60)rows.push({l:p.l,M:enCorner(p.g,m),c:m});});
    const stat=k=>{const v=rows.map(r=>r.M[k]?.v).filter(Number.isFinite);return {med:vdMedSafe(v),sd:v.length>1?Math.sqrt(v.reduce((s,x)=>s+(x-v.reduce((a,b)=>a+b,0)/v.length)**2,0)/(v.length-1)):NaN,n:v.length};};
    return {k:c.k,dApex:c.dApex,cls:c.cls,rows,stat};});
  S.cache.set(key,out);return out;}

// ---------- straights: why a car loses speed against the reference ----------
// Zones of the straight (they partition it, so their deltas add up to the straight's delta with no double counting):
// 'uscita' the first 20% (max 150 m), where the speed inherited from the corner dominates; 'cambiate' the shift windows of
// either lap; 'velocità finale' where both laps are within 3% of their top speed; 'accelerazione' the rest.
function enStraight(gA,gB,st){const step=gA.d[1]-gA.d[0];const i0=st.i0,i1=Math.min(st.i1,gA.n-1,gB?gB.n-1:Infinity);if(i1-i0<5)return null;
  const one=g=>{const sp=g.get('Ground Speed'),th=enCh(g,'Throttle Pos'),br=enCh(g,'Brake Pos'),gear=enCh(g,'Gear'),rpm=enCh(g,'Engine RPM'),lon=enCh(g,'G Force Long');
    const vIn=sp[i0];let vmax=0,iMax=i0;for(let i=i0;i<=i1;i++)if(sp[i]>vmax){vmax=sp[i];iMax=i;}
    let iBrk=i1;if(br)for(let i=iMax;i<=i1;i++)if(br[i]>5){iBrk=i;break;}
    const v100=[];for(let d=0;i0+Math.round(d/step)<=i1;d+=100)v100.push(sp[i0+Math.round(d/step)]);
    // longitudinal acceleration, + when the car gains speed: measured if the file has it, else from the speed (derived)
    let acc,accSrc;if(lon){acc=lon.map(x=>-x);accSrc='mis';}   // LMU writes + under braking
    else{acc=new Float32Array(g.n);for(let i=1;i<g.n-1;i++){const dt=g.t[i+1]-g.t[i-1];acc[i]=dt>0?(sp[i+1]-sp[i-1])/3.6/dt/9.81:0;}accSrc='der';}
    const shifts=[];if(gear){for(let i=i0+1;i<=iMax;i++)if(gear[i]>gear[i-1]){const pre=[];for(let j=Math.max(1,i-Math.round(40/step));j<i-Math.round(8/step);j++)pre.push(acc[j]);const a0=vdMedSafe(pre);
        // the cut: the first sample around the change where the acceleration falls under 40% of the one before it
        let w0=i,w1=i;if(Number.isFinite(a0)&&a0>0.05){let j=Math.max(1,i-Math.round(10/step));const je=Math.min(iMax,i+Math.round(15/step));while(j<je&&acc[j]>=0.4*a0)j++;
          if(j<je){w0=j;w1=j;while(w1<iMax&&acc[w1]<0.4*a0&&w1-w0<Math.round(60/step))w1++;}}
        let lost=0;for(let j=w0;j<w1;j++)lost+=Math.max(0,a0-acc[j])*9.81*(g.t[j+1]-g.t[j])*3.6;
        shifts.push({d:g.d[i]-g.d[i0],from:gear[i-1],to:gear[i],v:sp[i],rpm:rpm?rpm[i-1]:NaN,dur:g.t[w1]-g.t[w0],lost,w0,w1});}}
    let lim=NaN;if(rpm&&th){let mx=0;for(let i=0;i<g.n;i++)mx=Math.max(mx,rpm[i]);lim=enTime(g,i0,i1,i=>rpm[i]>=0.985*mx&&th[i]>=98&&(!gear||gear[i]===gear[Math.min(g.n-1,i+1)]));}
    const part=th?enTime(g,i0,iBrk,i=>th[i]<95):NaN,minTh=th?Math.min(...th.subarray(i0,iBrk+1)):NaN,resid=br?enTime(g,i0,iBrk,i=>br[i]>1):NaN;
    const mt=enCh(g,'Motor Torque'),bat=enCh(g,'Battery Charge Level');let deploy=NaN,motor=NaN,dBat=NaN;if(mt){deploy=enTime(g,i0,iBrk,i=>mt[i]>1);motor=vdMedSafe(Array.from(mt.subarray(i0,iBrk+1)));}if(bat)dBat=bat[iBrk]-bat[i0];
    const E=enCh(g,'Engine Torque');let pw=NaN;if(E&&rpm){const p=[];for(let i=i0;i<iBrk;i++)p.push((E[i]*rpm[i]+(mt&&enCh(g,'Motor RPM')?mt[i]*enCh(g,'Motor RPM')[i]:0))*Math.PI/30/1000);pw=vdMedSafe(p);}
    return {sp,acc,accSrc,vIn,vmax,iMax,iBrk,vBrk:sp[Math.max(i0,iBrk-1)],v100,shifts,lim,part,minTh,resid,deploy,motor,dBat,pw,time:g.t[i1]-g.t[i0]};};
  const A=one(gA),B=gB?one(gB):null;const r={i0,i1,len:(i1-i0)*step,A,B};if(!B)return r;
  // speed bands: time to go from one speed to the next, where both laps cover it
  const lo=Math.ceil(Math.max(A.vIn,B.vIn)/20)*20,hi=Math.floor(Math.min(A.vmax,B.vmax)/20)*20;const cross=(g,X,v)=>{for(let i=i0;i<=X.iMax;i++)if(X.sp[i]>=v){if(i===i0)return g.t[i];const f=(v-X.sp[i-1])/((X.sp[i]-X.sp[i-1])||1);return g.t[i-1]+f*(g.t[i]-g.t[i-1]);}return NaN;};
  r.bands=[];for(let v=lo;v+20<=hi;v+=20)r.bands.push({v0:v,v1:v+20,a:cross(gA,A,v+20)-cross(gA,A,v),b:cross(gB,B,v+20)-cross(gB,B,v)});
  // the inherited part: A's own acceleration started from B's entry speed (A's trace shifted back to where A had that
  // speed); what B loses beyond it goes to the zone where it happens (shift windows, acceleration, top speed)
  let sh=0;if(B.vIn<A.vIn){let j=i0;while(j>0&&A.sp[j-1]<A.sp[j]&&A.sp[j]>B.vIn)j--;if(A.sp[j]<=B.vIn+0.5)sh=i0-j;}
  else if(B.vIn>A.vIn){let j=i0;while(j<A.iMax&&A.sp[j]<B.vIn)j++;sh=-(j-i0);}
  const vcf=i=>{const k=i-sh;return k>=1&&k<=A.iMax?A.sp[k]:A.sp[i];};
  const zone=new Array(i1-i0).fill('acc');for(const X of [A,B])X.shifts.forEach(s=>{for(let j=s.w0;j<s.w1;j++)if(j>=i0&&j<i1)zone[j-i0]='shift';});
  for(let i=0;i<i1-i0;i++){const j=i0+i;if(zone[i]==='acc'&&A.sp[j]>=0.97*A.vmax&&B.sp[j]>=0.97*B.vmax)zone[i]='top';}
  const dz={exit:0,shift:0,acc:0,top:0};for(let i=0;i<i1-i0;i++){const j=i0+i;const dA=gA.t[j+1]-gA.t[j],dB=gB.t[j+1]-gB.t[j];
    const vc=(vcf(j)+vcf(j+1))/2/3.6;const dC=sh&&j<A.iMax&&vc>1?step/vc:dA;dz.exit+=dC-dA;dz[zone[i]]+=dB-dC;}
  r.shift=sh*step;
  r.dz=dz;r.dt=enSegDelta(gA,gB,i0,i1);r.dIn=gB.t[i0]-gA.t[i0];
  // delta growth every 100 m
  r.grow=[];for(let d=100;i0+Math.round(d/step)<=i1;d+=100){const j=i0+Math.round(d/step),p=i0+Math.round((d-100)/step);r.grow.push({d,dt:enSegDelta(gA,gB,p,j)});}
  r.cause=enStraightCause(r);return r;}
// the main cause, only from what the channels show; never aero, slipstream or setup without evidence
function enStraightCause(r){const {A,B,dz}=r;const Z=Object.entries(dz).sort((a,b)=>b[1]-a[1]);const [z,v]=Z[0];const out={zone:z,dt:v,txt:'',ev:[]};
  if(!(r.dt>0.02))return {...out,zone:null,txt:r.dt<-0.02?'B più veloce su questo rettilineo':'Nessuna differenza rilevante (< 0,02 s)'};
  if(z==='exit'){out.txt=`Velocità ereditata dall'uscita: B entra a ${fx(B.vIn,0)} km/h contro ${fx(A.vIn,0)}`;if(B.vIn<A.vIn-2)out.ev.push(`${fx(A.vIn-B.vIn,1)} km/h in meno all'inizio del rettilineo`);}
  else if(z==='shift'){const lB=B.shifts.reduce((s,x)=>s+x.lost,0),lA=A.shifts.reduce((s,x)=>s+x.lost,0);out.txt='Cambiate: B perde più accelerazione durante i cambi marcia';out.ev.push(`velocità persa nelle cambiate ${fx(lB,1)} contro ${fx(lA,1)} km/h`);}
  else if(z==='acc'){out.txt='Accelerazione: B guadagna velocità più lentamente a parità di velocità';const w=(r.bands||[]).filter(b=>b.b>b.a+0.02);if(w.length)out.ev.push(w.map(b=>`${b.v0}→${b.v1} km/h +${fx(b.b-b.a,2)} s`).join(' · '));}
  else{out.txt=`Velocità finale: B arriva a ${fx(B.vmax,1)} km/h contro ${fx(A.vmax,1)}`;}
  // evidence from the channels, without a verdict
  if(B.part>A.part+0.2)out.ev.push(`gas parziale ${fx(B.part,1)} s contro ${fx(A.part,1)} s`);
  if(B.resid>A.resid+0.2)out.ev.push(`freno appoggiato ${fx(B.resid,1)} s contro ${fx(A.resid,1)} s`);
  if(Number.isFinite(B.lim)&&B.lim>A.lim+0.2)out.ev.push(`al limitatore ${fx(B.lim,1)} s contro ${fx(A.lim,1)} s`);
  if(Number.isFinite(B.deploy)&&Number.isFinite(A.deploy)&&Math.abs(B.deploy-A.deploy)>0.3)out.ev.push(`motore elettrico in spinta ${fx(B.deploy,1)} s contro ${fx(A.deploy,1)} s`);
  if(Number.isFinite(B.pw)&&Number.isFinite(A.pw)&&Math.abs(B.pw-A.pw)>5)out.ev.push(`potenza mediana ${fx(B.pw,0)} contro ${fx(A.pw,0)} kW`);
  if(!out.ev.length&&(z==='top'||z==='acc'))out.ev.push('i canali non mostrano una causa (gas, freno, limitatore, ibrido uguali): non attribuibile senza altre prove');
  return out;}

// ---------- sectors, comparable laps, pace, ideal lap and potential ----------
function enLapSectors(S,lap){const k='tws'+lap.i;if(S.cache.has(k))return S.cache.get(k);const c=S.ch['Current Sector'];let out=null;
  if(c){const b=[];let prev=sampleStep(c,lap.t0+0.05);for(let t=lap.t0+0.05;t<lap.t1;t+=0.01){const v=sampleStep(c,t);if(v!==prev){b.push(t-lap.t0);prev=v;}}if(b.length>=2)out=[b[0],b[1]-b[0],lap.time-b[1]];}
  S.cache.set(k,out);return out;}
// the laps the Race Engineer reads: valid laps only (flying first), within 4% of the fastest, the n fastest or the last n
function enPickLaps(S,mode='best',n=5){let L=S.laps.filter(l=>l.complete&&!l.invalid&&l.type==='lanciato');if(!L.length)L=S.laps.filter(l=>l.complete&&!l.invalid);
  const fast=Math.min(...L.map(l=>l.time));if(Number.isFinite(fast)){const K=L.filter(l=>l.time<=fast*1.04);if(K.length)L=K;}
  return mode==='last'?L.slice(-n).sort((a,b)=>a.time-b.time):[...L].sort((a,b)=>a.time-b.time).slice(0,n);}
// comparable laps (chq.js); invalid laps can be analysed apart with {invalid:true}
function enLaps(S,{invalid=false}={}){if(invalid)return S.laps.filter(l=>l.complete&&l.invalid);return typeof chqComparable==='function'?chqComparable(S,S.laps).laps:S.laps.filter(l=>l.complete&&!l.invalid);}
// pace: the four numbers are different things and are always labelled apart
function enPace(S,laps){const t=laps.map(l=>l.time).filter(x=>x>0);const n=t.length;const mean=n?t.reduce((a,b)=>a+b,0)/n:NaN;const median=vdMedSafe(t);
  const secs=laps.map(l=>enLapSectors(S,l)).filter(Boolean);const ideal=secs.length?[0,1,2].reduce((s,k)=>s+Math.min(...secs.map(x=>x[k])),0):NaN;
  return {n,mean,median,best:n?Math.min(...t):NaN,ideal,secN:secs.length};}
const EN_PACE_L={mean:'Passo medio',median:'Passo mediano',ideal:'Giro ideale per settori',pot:'Potenziale per tratti compatibili'};
// realistic potential: the lap cut at the corner exits; for each piece the best time of a lap that ENTERS it at a similar
// speed (± 3 km/h of the median), so two pieces that cannot follow each other are not added; the pieces tile the lap
function enPotential(S,laps,ref){if(laps.length<2)return null;const key='en:pot:'+ref.i+':'+laps.map(l=>l.i).join(',');if(S.cache.has(key))return S.cache.get(key);
  const gR=lapGrid(S,ref,1);const cs=enSegs(gR).corners;const cut=[0,...cs.map(c=>c.e).filter((x,i,a)=>x>0&&x<gR.n-1&&(!i||x>a[i-1])),gR.n-1];
  const G=laps.map(l=>({l,g:lapGrid(S,l,1,gR.len)}));const segs=[];let pot=0;
  for(let k=0;k<cut.length-1;k++){const a=cut[k],b=cut[k+1];const rows=G.map(({l,g})=>({l,t:g.t[b]-g.t[a],vIn:g.get('Ground Speed')[a]}));const mv=vdMedSafe(rows.map(r=>r.vIn));
    const ok=rows.filter(r=>k===0||Math.abs(r.vIn-mv)<=3);const best=ok.reduce((x,r)=>!x||r.t<x.t?r:x,null);segs.push({k,a,b,best,n:ok.length,med:vdMedSafe(rows.map(r=>r.t))});pot+=best.t;}
  const r={pot,segs};S.cache.set(key,r);return r;}
// average of several laps on the same distance grid (times averaged, channels on demand); a lap of its own kind
function enAvgLap(S,laps,refLen,step=1){if(!laps.length)return null;const Gs=laps.map(l=>lapGrid(S,l,step,refLen));const n=Math.min(...Gs.map(g=>g.n));const d=Gs[0].d.subarray(0,n);
  const t=new Float32Array(n);for(const g of Gs)for(let i=0;i<n;i++)t[i]+=g.t[i]/Gs.length;const g={S,lap:{i:'avg'+laps.map(l=>l.i).join('-'),num:'media',time:t[n-1]},d,t,n,len:Gs[0].len,_c:{},avgOf:laps};
  g.get=name=>{if(g._c[name])return g._c[name];const C=Gs.map(x=>x.get(name));if(C.some(c=>!c))return null;const o=new Float32Array(n);for(const c of C)for(let i=0;i<n;i++)o[i]+=c[i]/C.length;g._c[name]=o;return o;};return g;}
// the most comparable pair between a personal session P and a reference session R: among the 3 fastest comparable laps
// of each, the pair with the least difference in fuel on board and track temperature
function enAutoPair(P,R){const top=S=>enLaps(S).sort((a,b)=>a.time-b.time).slice(0,3);const cand=[];const lc=(S,l)=>typeof lapConditions==='function'?lapConditions(S,l):{};
  const fuel=(S,l)=>S.ch['Fuel Level']?sampleAt(S.ch['Fuel Level'],l.t0+0.5):NaN;
  for(const b of top(P))for(const a of top(R)){if(P===R&&a.i===b.i)continue;const df=Math.abs(fuel(P,b)-fuel(R,a)),dT=Math.abs((lc(P,b).track??NaN)-(lc(R,a).track??NaN));
    const sc=(Number.isFinite(df)?df/2:0)+(Number.isFinite(dT)?dT/2:0)+Math.abs(a.time-b.time)/2;cand.push({a,b,sc,df,dT});}
  return cand.sort((x,y)=>x.sc-y.sc)[0]||null;}

// ---------- handling: understeer and oversteer by corner, phase and speed ----------
// Read from the tyres when the file has the velocity of each wheel over the ground (every LMU MoTeC): slip angle of the front axle minus
// the rear one, in degrees. Every car has a normal value of its own in each phase and speed of corner (EN_BAL, or the user's own runs with
// that car): more than that by the threshold is understeer, less is oversteer.
// Without those channels: rotation beyond what the path needs (yaw rate against a_lat / v) for oversteer, more steering than the lap needs
// at that speed for the same lateral g for understeer.
// Both need a repeatable pattern over several laps before a diagnosis (enHandling).
const EN_GRP={ing:['brk','rel','ent'],cen:['mid','apx'],usc:['acc','exi']};const EN_GRPN={ing:'Ingresso',cen:'Centro curva',usc:'Uscita'};
function enYawSign(g){if('en:ys' in g._c)return g._c['en:ys'];const r=enCh(g,'Local Rotation Y'),lat=enCh(g,'G Force Lat'),sp=g.get('Ground Speed');let s=0;
  if(r&&lat&&sp){let sxy=0,sxx=0,syy=0,n=0;for(let i=0;i<g.n;i++){const v=sp[i]/3.6;if(v<15||Math.abs(lat[i])<0.3)continue;const x=r[i],y=lat[i]*9.81/v;sxy+=x*y;sxx+=x*x;syy+=y*y;n++;}if(n>50&&sxx>0&&syy>0){const c=sxy/Math.sqrt(sxx*syy);if(c>0.6)s=1;else if(c<-0.6)s=-1;}}
  g._c['en:ys']=s;return s;}
// slip angle of the axles at every metre: d = front − rear, positive when the front slides more towards the outside of the corner
function enAxle(g){if('en:ax' in g._c)return g._c['en:ax'];const W4=['FL','FR','RL','RR'],y=W4.map(w=>enCh(g,'Lat Ground Vel '+w)),x=W4.map(w=>enCh(g,'Long Ground Vel '+w)),la=enCh(g,'G Force Lat');let r=null;
  if(la&&y.every(Boolean)&&x.every(Boolean)){const ax=(a,b)=>{const o=new Float32Array(g.n);for(let i=0;i<g.n;i++)o[i]=Math.atan2((y[a][i]+y[b][i])/2,Math.max(1e-3,(Math.abs(x[a][i])+Math.abs(x[b][i]))/2))*180/Math.PI;return o;};
    const F=ax(0,1),R=ax(2,3);let k=0,m=0;for(let i=0;i<g.n;i++)if(Math.abs(la[i])>0.8){k+=R[i]*Math.sign(la[i]);m=Math.max(m,Math.abs(R[i]));}
    if(k&&m>0.3){const s=Math.sign(k),d=new Float32Array(g.n);for(let i=0;i<g.n;i++)d[i]=(F[i]-R[i])*Math.sign(la[i])*s;r={F,R,d};}}
  g._c['en:ax']=r;return r;}
// normal front − rear slip angle and its spread (degrees), by class of car, phase and speed of the corner (slow, medium, fast): medians of
// 365 real runs, 33,000 corner phases (December 2026: 303 Hypercar, 56 GT3, 6 of other classes)
const EN_BAL={Hyper:{ing:[[.38,.33],[.36,.24],[.64,.45]],cen:[[1.08,1.15],[1.37,.72],[2,.45]],usc:[[-.16,.31],[.13,.29],[.89,.55]]},
  GT3:{ing:[[.4,.44],[.32,.25],[.37,.4]],cen:[[1.75,1],[1.76,.66],[2.05,.44]],usc:[[.29,.32],[.4,.33],[.97,.6]]},
  altre:{ing:[[.12,.28],[.36,.31],[.49,.4]],cen:[[1.96,.77],[1.7,.53],[1.66,.47]],usc:[[.25,.4],[.26,.16],[.51,.25]]}};
const EN_BAL_N=8,EN_BAL_MIN=.5;   // runs with the same car before its own normal is used; smallest threshold, degrees
const enCarKey=S=>String(S.merged?.d?.car||S.meta?.car||S.meta?.carTwin||'').toLowerCase().replace(/#.*$/,'').replace(/[^a-z0-9]+/g,'');
const enClass=S=>{const c=String(S.merged?.d?.cls||S.meta?.cls||S.meta?.carClass||'');return /gt3/i.test(c)?'GT3':/hyper|lmh|lmdh/i.test(c)?'Hyper':'altre';};
// what is normal for the car of this session: its other runs when there are enough, else the typical values of its class
function enBase(S){if(S.cache.has('en:base'))return S.cache.get('en:base');const cl=enClass(S),T=EN_BAL[cl],key=enCarKey(S);const own=key?Object.entries((LS.get('cal:bal',{})||{})[key]||{}).filter(([id])=>id!==String(S.id)).map(([,v])=>v):[];
  const lim=s=>Math.max(EN_BAL_MIN,2*s),n=own.length>=EN_BAL_N?own.length:0;
  const r={n,cls:cl,t:n?`normale della tua auto, da ${n} uscite`:`valori tipici ${cl==='altre'?'per questo tipo di auto':cl==='GT3'?'delle GT3':'delle Hypercar'}`,
    of(gk,c){const i=['lenta','media','veloce'].indexOf(c),q=n?own.map(o=>o[gk+i]).filter(Boolean):[];
      if(q.length>=EN_BAL_N){const m=vdMedSafe(q.map(z=>z[0])),b=1.4826*vdMedSafe(q.map(z=>Math.abs(z[0]-m)));return {m,lim:lim(Math.hypot(b,vdMedSafe(q.map(z=>z[1]))))};}
      const [m,s]=T[gk][Math.max(0,i)];return {m,lim:lim(s)};}};
  S.cache.set('en:base',r);return r;}
// keeps what this run says about its car: median and spread of each phase over its fastest valid laps
function enRecord(S){const key=enCarKey(S);if(!key||(typeof isRef==='function'&&isRef(S)))return false;const L=S.laps.filter(l=>l.complete&&l.type==='lanciato'&&!l.invalid);if(L.length<2)return false;
  const best=Math.min(...L.map(l=>l.time)),q={};L.filter(l=>l.time<=best*1.03).sort((a,b)=>a.time-b.time).slice(0,4).forEach(l=>{const H=enHandLap(lapGrid(S,l,1));if(H.unit!=='deg')return;
    H.corners.forEach(c=>{for(const gk of Object.keys(EN_GRP)){const p=c.ph[gk];if(Number.isFinite(p.sl)&&!(p.kerb>0.2))(q[gk+['lenta','media','veloce'].indexOf(c.cls)]??=[]).push(p.sl);}});});
  const o={};for(const [k,a] of Object.entries(q))if(a.length>=3){const m=vdMedSafe(a);o[k]=[+m.toFixed(2),+(1.4826*vdMedSafe(a.map(x=>Math.abs(x-m)))).toFixed(2)];}
  if(!Object.keys(o).length)return false;const A=LS.get('cal:bal',{})||{},C=A[key]||{};delete C[S.id];C[S.id]=o;const ids=Object.keys(C);ids.slice(0,Math.max(0,ids.length-40)).forEach(k=>delete C[k]);
  delete A[key];A[key]=C;const cars=Object.keys(A);cars.slice(0,Math.max(0,cars.length-30)).forEach(k=>delete A[k]);LS.set('cal:bal',A);return true;}
// steering for the same path at every speed: |steer|·v²/a_lat = A + B·v² over the corners of the lap (twice, the second time without the
// samples far from the first line)
function enSteerFit(g,st,lat,sp){let k=[];for(let i=0;i<g.n;i+=2){const v=sp[i]/3.6;if(v>11&&Math.abs(lat[i])>0.6)k.push([v*v,Math.abs(st.v[i])*v*v/(Math.abs(lat[i])*9.81)]);}
  let f=null;for(let r=0;r<2;r++){if(k.length<40)return f;let mx=0,my=0;k.forEach(([x,y])=>{mx+=x;my+=y;});mx/=k.length;my/=k.length;let xy=0,xx=0;k.forEach(([x,y])=>{xy+=(x-mx)*(y-my);xx+=(x-mx)**2;});const b=xx>0?xy/xx:0,a=my-b*mx;f=x=>a+b*x;const h=f;k=k.filter(([x,y])=>h(x)>0&&Math.abs(y/h(x)-1)<0.35);}return f;}
function enHandLap(g){if(g._c['en:hl'])return g._c['en:hl'];const sp=g.get('Ground Speed'),lat=enCh(g,'G Force Lat'),yaw=enCh(g,'Local Rotation Y'),st=enSteer(g);const ys=yaw?enYawSign(g):0,ss=st?enSteerSign(g):0;
  const segs=enSegs(g).corners;const surf=['FL','FR','RL','RR'].map(w=>enCh(g,'Surface Type '+w)).filter(Boolean);
  // the same indices sample by sample (map colouring): oversteer and understeer, NaN outside the corner phases
  const TO=new Float32Array(sp.length).fill(NaN),TU=new Float32Array(sp.length).fill(NaN);
  const AX=enAxle(g),BS=AX?enBase(g.S):null,kf=!AX&&st&&ss&&lat?enSteerFit(g,st,lat,sp):null;const out=segs.map(c=>{const ph={};for(const [gk,list] of Object.entries(EN_GRP)){const os=[],us=[],sl=[];let cnt=0,kerb=0;
      for(const p of list){const [a,b]=c.ph[p];for(let i=a;i<b;i++){if(!lat||Math.abs(lat[i])<0.4||sp[i]<40)continue;cnt++;
        if(AX)sl.push(AX.d[i]);
        else if(yaw&&ys){const v=sp[i]/3.6,rp=lat[i]*9.81/v,r=ys*yaw[i];if(Math.abs(rp)>0.03){const q=(r-rp)/rp;os.push(q);TO[i]=q;}}
        if(kf){const v2=(sp[i]/3.6)**2,e=kf(v2);if(e>0){const q=Math.abs(st.v[i])*v2/(Math.abs(lat[i])*9.81)/e-1;us.push(q);TU[i]=q;}}
        if(surf.some(s=>s[i]>=2))kerb++;}}
      if(AX){const b=BS.of(gk,c.cls),m=sl.length>=5?vdMedSafe(sl):NaN;ph[gk]={n:cnt,sl:m,base:b.m,lim:b.lim,os:b.m-m,us:m-b.m,kerb:cnt?kerb/cnt:0};}
      else ph[gk]={n:cnt,os:os.length>=3?vdMedSafe(os):NaN,us:us.length>=3?vdMedSafe(us)-EN_US0[gk]:NaN,kerb:cnt?kerb/cnt:0};}
    // a change of direction inside the corner (chicane)
    let dir=false;if(lat){let s0=0;for(let i=c.ph.app[0];i<c.ph.exi[1];i++){if(Math.abs(lat[i])<0.5)continue;const s=Math.sign(lat[i]);if(s0&&s!==s0){dir=true;break;}s0=s;}}
    return {k:c.k,dApex:c.dApex,cls:c.cls,vMin:c.vMin,ph,dir};});
  const r={ok:!!(lat&&(AX||(yaw&&ys)||kf)),unit:AX?'deg':'pct',cal:BS,yaw:!!(AX||(yaw&&ys)),steer:!!(AX||kf),corners:out,tr:{os:TO,us:TU}};g._c['en:hl']=r;return r;}
// without the wheels: share of yaw or steering beyond what is needed. In real files the yaw does not follow the slip of the tyres (r ≈ 0): only
// a car that really turns round goes past 15 %. The steering does (r 0.6–0.75), once its usual offset in each phase is taken off
const EN_OS=0.15,EN_US=0.20,EN_US0={ing:.02,cen:.23,usc:-.12};
const enLim=(p,kind,unit)=>unit==='deg'?p.lim:kind==='os'?EN_OS:EN_US;
const enSz=(v,unit)=>unit==='deg'?`${Math.abs(v).toFixed(1).replace('.',',')}°`:`${Math.round(Math.abs(v)*100)}%`;
// over several laps: a symptom per corner and phase with frequency, size, inputs and a verdict
// kind: 'guida' driving · 'setup' · 'misto' mixed · 'esterno' conditions · 'dati' not enough data
function enHandling(S,laps,ref){const key='en:hand:'+ref.i+':'+laps.map(l=>l.i).join(',');if(S.cache.has(key))return S.cache.get(key);
  const gR=lapGrid(S,ref,1);const base=enHandLap(gR);const C=typeof chqComparable==='function'?chqComparable(S,laps):{laps,tSpread:NaN,wetMix:false};
  const per=laps.map(l=>{const g=lapGrid(S,l,1,gR.len);return {l,g,H:enHandLap(g),cs:enSegs(g).corners};});const out=[];
  if(!base.ok){const r={ok:false,why:'mancano i canali (G laterale con imbardata o sterzo) o il loro verso non è determinabile',items:[]};S.cache.set(key,r);return r;}
  base.corners.forEach(c=>{for(const gk of Object.keys(EN_GRP)){for(const kind of ['os','us']){const vals=[],inp=[],lims=[];
      per.forEach(p=>{const m=p.H.corners.reduce((b,x)=>!b||Math.abs(x.dApex-c.dApex)<Math.abs(b.dApex-c.dApex)?x:b,null);if(!m||Math.abs(m.dApex-c.dApex)>=60)return;const v=m.ph[gk]?.[kind];if(!Number.isFinite(v)||p.H.unit!==base.unit)return;vals.push(v);lims.push(enLim(m.ph[gk],kind,base.unit));
        // the input that would explain it: entry = how late and fast you brake, exit = how fast you open the throttle
        const cc=p.cs.find(x=>x.k===m.k);const M=cc?enCorner(p.g,cc):null;inp.push(gk==='usc'?M?.to100?.v:M?.brakeV?.v);});
      if(vals.length<1)continue;const lim=vdMedSafe(lims);const hit=vals.filter(v=>v>lim).length;if(!hit)continue;
      const freq=hit/vals.length;const size=vdMedSafe(vals);let corr=NaN;const pr=vals.map((v,i)=>[v,inp[i]]).filter(([,x])=>Number.isFinite(x));
      if(pr.length>=4){const mx=pr.reduce((s,[,x])=>s+x,0)/pr.length,my=pr.reduce((s,[y])=>s+y,0)/pr.length;let sxy=0,sxx=0,syy=0;pr.forEach(([y,x])=>{sxy+=(x-mx)*(y-my);sxx+=(x-mx)**2;syy+=(y-my)**2;});const sdx=Math.sqrt(sxx/pr.length),sdy=Math.sqrt(syy/pr.length);   // equal commands (spread below 0.5%) have no correlation: rounding noise is not a driver input
        corr=sdx>Math.max(1e-3,0.005*Math.abs(mx))&&sdy>Math.max(1e-4,0.005*Math.abs(my))?sxy/Math.sqrt(sxx*syy):NaN;}
      // how much the driver's input changed from lap to lap (coefficient of variation): steady inputs with the symptom
      // every lap point to the car; inputs that vary and follow the symptom point to the driving
      const iv=inp.filter(Number.isFinite);const im=iv.length?iv.reduce((a,b)=>a+b,0)/iv.length:NaN;
      const icv=iv.length>=3&&Math.abs(im)>1e-9?Math.sqrt(iv.reduce((s2,x)=>s2+(x-im)**2,0)/(iv.length-1))/Math.abs(im):NaN;
      const ph=c.ph?.[gk];out.push({k:c.k,dApex:c.dApex,cls:c.cls,vMin:c.vMin,grp:gk,kind,freq,hit,n:vals.length,size,unit:base.unit,base:c.ph?.[gk]?.base,vals,corr,icv,lim,kerb:(ph?.kerb||0)>0.2,dir:c.dir,
        sub:gk==='ing'?(c.ph?.ing?'frenata e rilascio':''):gk==='cen'?'percorrenza':'trazione'});}}});
  out.forEach(it=>{const v=enVerdict(it,out,C);it.verdict=v.verdict;it.why=v.why;});
  out.sort((a,b)=>b.freq*Math.abs(b.size)/b.lim-a.freq*Math.abs(a.size)/a.lim);const r={ok:true,unit:base.unit,cal:base.cal,yaw:base.yaw,steer:base.steer,items:out,C,classes:base.corners.map(c=>c.cls)};if(typeof hdAttach==='function')hdAttach(S,laps,ref,r);S.cache.set(key,r);return r;}
// ---------- test program: a planned change and its measured check on a later session (same car and track) ----------
// t.before keeps the lap-by-lap values of the symptom; the check measures the same corner (±60 m), kind and phase again.
function enTestNew(it,S,fix,now){return {id:Date.now()+'-'+it.k+it.kind+it.grp,at:Date.now(),car:S.meta?.car||S.merged?.d?.car||S.meta?.carTwin||'',trk:S.meta?.venue||'',sid:S.id,k:it.k,d:Math.round(it.dApex),
  kind:it.kind,grp:it.grp,cls:it.cls,verdict:it.verdict,fix:fix?{key:fix.key,sec:fix.sec||null,label:fix.label,dir:fix.dir,cost:fix.cost,now:now??null}:null,
  unit:it.unit||'pct',lim:it.lim,before:{size:it.size,freq:it.freq,n:it.n,vals:(it.vals||[]).slice()},status:'da provare',res:null};}
function enTestFor(t,S){return t.sid!==S.id&&(!t.car||!enCarKey(S)||enCarKey({meta:{car:t.car}})===enCarKey(S))&&(!t.trk||!S.meta?.venue||t.trk===S.meta.venue);}
// null = this session cannot check it (same session, other car or track)
function enTestCheck(t,S,H,laps,su){if(!enTestFor(t,S)||!H||!H.ok)return null;const n=laps.length;
  const val=t.fix&&su&&typeof setupVal==='function'?setupVal(su,t.fix.key,t.fix.sec):null;const applied=val!=null&&t.fix.now!=null?String(val)!==String(t.fix.now):null;
  const base={sid:S.id,value:val,applied};if(n<3)return {...base,status:'inconcludente',why:`servono almeno 3 giri confrontabili (${n})`};
  if((t.unit||'pct')!==(H.unit||'pct'))return {...base,status:'inconcludente',why:'misurata con il metodo di prima, che non si confronta con quello di adesso: rifai la prova'};
  const m=(H.items||[]).find(i=>i.kind===t.kind&&i.grp===t.grp&&Math.abs(i.dApex-t.d)<60);
  if(!m)return {...base,status:'migliorata',why:'il sintomo non supera più la soglia in nessun giro',after:{size:0,freq:0,n}};
  const r=vdCompare(t.before.vals,m.vals,{better:-1});const st=r.verdict==='migliorato'?'migliorata':r.verdict==='peggiorato'?'peggiorata':'inconcludente';
  return {...base,status:st,why:r.why||`${enSz(t.before.size,t.unit)} → ${enSz(m.size,t.unit)}`,after:{size:m.size,freq:m.freq,n:m.n}};}
// the verdict of one symptom. «setup» needs all of: ≥ EN_SETUP_N laps measured, the symptom in ≥ 80% of them, the driver's
// input steady (or measured and not following the symptom), and a clear size (≥ 1.5× the threshold) or the same symptom
// in another corner of the same speed class and phase. On a kerb it is never only setup. Everything short of that is
// «dati» (to be confirmed) with the reason, never a setup change presented as certain.
const EN_SETUP_N=5;
function enVerdict(it,all,C){const n=it.n,lim=it.lim||EN_US,tied=Number.isFinite(it.corr)&&Math.abs(it.corr)>=0.6,free=Number.isFinite(it.corr)&&Math.abs(it.corr)<0.4;
  const steady=Number.isFinite(it.icv)&&it.icv<0.08;const twin=all.some(o=>o!==it&&o.cls===it.cls&&o.kind===it.kind&&o.grp===it.grp&&o.freq>=0.6);const strong=Math.abs(it.size)>=1.5*lim;
  if((C.laps||[]).length<3||n<3)return {verdict:'dati',why:`servono almeno 3 giri confrontabili (misurati ${n})`};
  if(C.wetMix||C.tSpread>4)return {verdict:'esterno',why:C.wetMix?'giri con pista asciutta e bagnata insieme':'temperatura della pista cambiata di oltre 4 °C tra i giri'};
  if(tied)return it.freq>=0.6?{verdict:'misto',why:'compare quasi sempre ma cresce con il comando del pilota'}:{verdict:'guida',why:'compare solo nei giri in cui il comando del pilota cambia'};
  if(it.freq>=0.8&&n>=EN_SETUP_N&&(steady||free)&&(strong||twin))return it.kerb?{verdict:'misto',why:'si ripete ma sul cordolo: traiettoria e assetto insieme'}:{verdict:'setup',why:twin?'si ripete in ogni giro e in più curve simili con comandi uguali':'si ripete in ogni giro con comandi uguali'};
  if(it.freq<0.6)return {verdict:'dati',why:'compare solo in alcuni giri senza un legame chiaro con i comandi'};
  return {verdict:'dati',why:n<EN_SETUP_N?`si ripete, ma con ${n} giri non si esclude la guida: ne servono almeno ${EN_SETUP_N}`
    :!(steady||free)?'i comandi del pilota cambiano tra i giri: non si esclude la guida':it.freq<0.8?'non compare in abbastanza giri':'compare in una sola curva e di poco: può essere traiettoria o cordolo'};}
// setup parameters that act on a symptom (keys of the .svm); the direction is written, never a value or a number of clicks.
// {c} where it works: 'lm' slow and medium corners (mechanical), 'mv' medium and fast, 'v' fast (aero); {s} the section of
// the .svm for the settings of one wheel. Directions as in cause.js (HD_SRC). The power side of the differential is not
// here: it depends on which wheel spins (EN_DIFF).
const EN_FIX={
  'us:ing':[['FrontAntiSwaySetting','barra antirollio anteriore','più morbida','più rotazione in inserimento','meno precisione nei cambi di direzione'],['RearBrakeSetting','ripartizione di frenata','un passo verso il posteriore','più rotazione in frenata','rischio di bloccaggio al posteriore',{c:'lm'}],['DiffCoastSetting','differenziale in rilascio','meno bloccato','l\'auto gira di più in rilascio','posteriore meno stabile in frenata'],['RWSetting','ala posteriore','meno incidenza','bilanciamento aerodinamico più avanti nel veloce','posteriore meno stabile e più usura',{c:'v'}],
    ['SlowBumpSetting','compressione lenta anteriore','più morbida','il peso arriva prima sulle ruote davanti','il muso affonda di più in frenata',{c:'lm',s:'FRONTLEFT'}],['RideHeightSetting','altezza posteriore','un filo più alta','più peso e più carico sulle ruote davanti','posteriore meno stabile in frenata',{s:'REARLEFT'}],['FrontToeInSetting','convergenza anteriore','un filo più aperta','risposta più pronta quando inizi a sterzare','gomme davanti che scaldano di più sul dritto']],
  'us:cen':[['FrontAntiSwaySetting','barra antirollio anteriore','più morbida','più appoggio all\'anteriore in percorrenza','più rollio'],['RWSetting','ala posteriore','meno incidenza','bilanciamento aerodinamico più avanti nel veloce','posteriore meno stabile e più usura',{c:'mv'}],['RearAntiSwaySetting','barra antirollio posteriore','più rigida','più rotazione in percorrenza','trazione più delicata'],['DiffPreloadSetting','precarico del differenziale','più basso','l\'auto gira di più tra il freno e il gas','posteriore meno stabile in rilascio',{c:'lm'}],
    ['SpringSetting','molle anteriori','più morbide','più grip davanti a bassa velocità','più movimento del muso',{c:'lm',s:'FRONTLEFT'}],['SlowReboundSetting','estensione lenta anteriore','più rigida','il muso resta giù quando lasci il freno','ruote davanti meno appoggiate sui dossi',{c:'lm',s:'FRONTLEFT'}],['RideHeightSetting','altezza posteriore','un filo più alta','più carico sulle ruote davanti','posteriore meno stabile in frenata',{s:'REARLEFT'}]],
  'us:usc':[['RearAntiSwaySetting','barra antirollio posteriore','più rigida','più rotazione in uscita','trazione più delicata'],['SlowReboundSetting','estensione lenta anteriore','più rigida','il muso resta giù quando apri il gas','ruote davanti meno appoggiate sui dossi',{s:'FRONTLEFT'}],['SpringSetting','molle posteriori','più rigide','il posteriore si siede meno','trazione più delicata',{c:'lm',s:'REARLEFT'}],['RWSetting','ala posteriore','meno incidenza','bilanciamento aerodinamico più avanti nel veloce','posteriore meno stabile e più usura',{c:'v'}]],
  'os:ing':[['RearBrakeSetting','ripartizione di frenata','un passo verso l\'anteriore','posteriore più stabile in frenata','più sottosterzo in ingresso',{c:'lm'}],['DiffCoastSetting','differenziale in rilascio','più bloccato','posteriore più stabile in rilascio','meno rotazione in inserimento'],['RWSetting','ala posteriore','più incidenza','più carico al posteriore nel veloce','meno velocità sul rettilineo',{c:'v'}],['RearAntiSwaySetting','barra antirollio posteriore','più morbida','posteriore più stabile','meno rotazione'],
    ['RearToeInSetting','convergenza posteriore','un filo in più','posteriore più stabile in inserimento','gomme dietro che scaldano di più'],['SlowReboundSetting','estensione lenta posteriore','più rigida','il posteriore si alza più piano in frenata','ruote dietro meno appoggiate sui dossi',{c:'lm',s:'REARLEFT'}],['RideHeightSetting','altezza posteriore','un filo più bassa','più peso sulle ruote dietro','più sottosterzo nel veloce',{s:'REARLEFT'}]],
  'os:cen':[['RearAntiSwaySetting','barra antirollio posteriore','più morbida','posteriore più stabile in percorrenza','più sottosterzo'],['RWSetting','ala posteriore','più incidenza','più carico al posteriore nel veloce','meno velocità sul rettilineo',{c:'mv'}],['SpringSetting','molle posteriori','più morbide','più grip dietro a bassa velocità','più movimento del posteriore',{c:'lm',s:'REARLEFT'}],['FrontAntiSwaySetting','barra antirollio anteriore','più rigida','l\'auto ruota meno in percorrenza','più sottosterzo'],['RideHeightSetting','altezza posteriore','un filo più bassa','più carico sulle ruote dietro','più sottosterzo nel veloce',{s:'REARLEFT'}]],
  'os:usc':[['TractionControlMapSetting','controllo di trazione','un livello più alto','meno pattinamento','meno spinta in uscita'],['RearAntiSwaySetting','barra antirollio posteriore','più morbida','più trazione','meno rotazione'],['SpringSetting','molle posteriori','più morbide','il peso arriva prima sulle ruote dietro','più movimento del posteriore',{c:'lm',s:'REARLEFT'}],['RWSetting','ala posteriore','più incidenza','più carico al posteriore nel veloce','meno velocità sul rettilineo',{c:'v'}],['RearToeInSetting','convergenza posteriore','un filo in più','posteriore più stabile con il gas','gomme dietro che scaldano di più',{c:'mv'}]]};
// the differential under power, only when the wheelspin of that corner is measured (item.spin, hdAttach in cause.js)
const EN_DIFF={'us:usc:inner':['DiffPowerSetting','differenziale in trazione','più bloccato','spinge anche la ruota esterna e l\'auto chiude di più la curva','se poi pattinano tutte e due, la coda parte di colpo'],
  'os:usc:inner':['DiffPowerSetting','differenziale in trazione','più bloccato','spinge anche la ruota esterna: meno pattinamento','se poi pattinano tutte e due, la coda parte di colpo'],
  'os:usc:both':['DiffPowerSetting','differenziale in trazione','meno bloccato','le due ruote non partono insieme: la coda scappa meno di colpo','più pattinamento della ruota interna'],
  'us:usc:tc':['TractionControlMapSetting','controllo di trazione','un livello più basso','l\'auto continua a ruotare con il gas','più pattinamento']};
// the driver's preferences (saved): they reorder the proposals, they never hide a measured problem
const EN_PROF_DEF={front:'preciso',rot:'buona',rear:'stabile',trac:'sicura',kerb:'assorbe',vmax:'alta',long:'costante'};
const EN_PROF_L={front:['Anteriore','preciso e reattivo'],rot:['Rotazione','buona nelle curve lente e veloci'],rear:['Posteriore','stabile in frenata e percorrenza'],trac:['Trazione','sicura'],kerb:['Cordoli e dossi','buon assorbimento'],vmax:['Rettilineo','elevata velocità'],long:['Stint lunghi','stabilità e costanza']};
function enFixes(item,prof=EN_PROF_DEF){const k0=item.kind+':'+item.grp,cl=item.cls?item.cls[0]:'';const B=(EN_FIX[k0]||[]).filter(x=>!cl||!x[5]?.c||x[5].c.includes(cl));
  // in a fast corner the aero comes first; then what the wheels of that corner ask for
  if(cl==='v')B.sort((a,b)=>(b[5]?.c?1:0)-(a[5]?.c?1:0));
  const d=EN_DIFF[k0+':'+item.spin],t=item.tcOn?EN_DIFF[k0+':tc']:null;if(d)B.splice(item.spin==='inner'?0:1,0,d);if(t)B.splice(d?1:0,0,t);
  const L=B.map(([key,label,dir,gain,cost,o])=>{let w=0;const c=cost.toLowerCase();
    if(prof.rear==='stabile'&&/posteriore meno stabile|posteriore più delicat/.test(c))w-=2;if(prof.vmax==='alta'&&/velocità sul rettilineo/.test(c))w-=2;if(prof.trac==='sicura'&&/trazione|pattinamento/.test(c))w-=1;if(prof.front==='preciso'&&/precisione/.test(c))w-=1;if(prof.rot==='buona'&&/meno rotazione/.test(c))w-=1;if(prof.long==='costante'&&/usura/.test(c))w-=1;
    return {key,label,dir,gain,cost,sec:o?.s||null,w,clash:w<0};});return L.sort((a,b)=>b.w-a.w);}
