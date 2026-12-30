// ================= EVENTS OF A LAP: lock-ups, wheelspin, slides, TC, ABS, no pedals, lift and coast =================
// Pure calculations (no page) on the samples of one lap, in time, then placed on the distance grid of whoever draws them.
// Read by Telemetria (charts, map, lanes), Driver Coach (advice per corner) and Race Engineer.
//
// Where each one comes from:
//  · slip of a wheel = «Long Patch Vel» / ground speed: the sliding speed of the contact patch, measured by the game.
//    Files without it (DuckDB alone) use wheel speed × rolling radius: derived.
//  · slide = slip angle of the rear axle («Lat Ground Vel» over «Long Ground Vel»), measured.
//  · TC and ABS = the game's own on/off flag, only in the DuckDB. Without it they are «non disponibile», never guessed:
//    on a real session the throttle cut alone was right about half of the times (gear changes cut it too).
// The limits come from the tyres of real sessions: in braking the grip peaks at −4…−8 % and at −15 % a fifth of it is gone,
// under power it peaks at about +8 % and drops after +12 %; the rear lets go past 4–5° of slip angle.
const EV_LOCK=0.15,EV_LOCK0=0.10,EV_SPIN=0.12,EV_SPIN0=0.09,EV_LICO=0.30,EV_COAST=0.15;
// type → [name, plural, colour, what it is]
const EV_K={
  lock:['Bloccaggio','Bloccaggi','#e5484d','ruota che gira molto più piano dell’auto in frenata'],
  abs:['ABS','ABS','#5cc8c0','ABS in funzione, segnale del gioco'],
  spin:['Pattinamento','Pattinamenti','#f2c230','ruote dietro che girano molto più forte dell’auto con il gas aperto'],
  slide:['Sbandata','Sbandate','#f28b30','dietro che parte di lato oltre la deriva a cui la gomma tiene'],
  tc:['TC','TC','#64a6e8','controllo di trazione in funzione, segnale del gioco'],
  coast:['Senza pedali','Senza pedali','#978e84','né freno né gas'],
  lico:['LICO','LICO','#d3c6b2','gas lasciato in rettilineo prima di frenare (lift and coast)']};
const EV_ORD=Object.keys(EV_K);
const EV_WN={FL:'anteriore sinistra',FR:'anteriore destra',RL:'posteriore sinistra',RR:'posteriore destra'};
const EV_NODUCK='solo nel DuckDB: registra anche quello per vederlo';

// the samples of a lap every 10 ms: {n, dt, get(name)}; missing channels give null
function evLap(S,lap){const key='evs'+lap.i;if(S.cache.has(key))return S.cache.get(key);const dt=0.01,n=Math.max(2,Math.floor((lap.t1-lap.t0)/dt));const c={};
  const o={S,lap,dt,n,get:k=>{if(k in c)return c[k];const ch=S.ch[k];if(!ch)return c[k]=null;const f=STEP_CH.test(k)?sampleStep:sampleAt,v=new Float32Array(n);for(let i=0;i<n;i++)v[i]=f(ch,lap.t0+i*dt);return c[k]=v;}};
  S.cache.set(key,o);return o;}
// slip of the four wheels (− in braking, + under power) and where it comes from
function evSlip(E){if(E.slip)return E.slip;const sp=E.get('Ground Speed');const r={src:null,s:{}};
  if(W.every(w=>E.S.ch['Long Patch Vel '+w])){r.src='mis';for(const w of W){const p=E.get('Long Patch Vel '+w),g=E.get('Long Ground Vel '+w),o=new Float32Array(E.n);for(let i=0;i<E.n;i++){const v=g?Math.abs(g[i]):sp[i]/3.6;o[i]=v>5?p[i]/v:0;}r.s[w]=o;}}
  else{const nm=E.S.ch['Wheel Rot Speed FL']?'Wheel Rot Speed ':E.S.ch['Wheel Speed FL']?'Wheel Speed ':null;
    if(nm&&sp&&W.every(w=>E.S.ch[nm+w])){r.src='der';const th=E.get('Throttle Pos'),br=E.get('Brake Pos'),la=E.get('G Force Lat');
      for(const w of W){const a=E.get(nm+w);let q=[];const want=strict=>{q=[];for(let i=0;i<E.n;i+=5)if(sp[i]>(strict?110:80)&&Math.abs(a[i])>1&&(!br||br[i]<2)&&(!th||th[i]<5||(w[0]==='F'&&th[i]>60))&&(!strict||!la||Math.abs(la[i])<0.6))q.push(sp[i]/3.6/Math.abs(a[i]));};want(true);if(q.length<20)want(false);
        const R=median(q);if(!(R>0)){r.src=null;break;}const o=new Float32Array(E.n);for(let i=0;i<E.n;i++){const v=sp[i]/3.6;o[i]=v>5?(Math.abs(a[i])*R-v)/v:0;}r.s[w]=o;}}}
  return E.slip=r;}
// slip angle of the front and rear axle, degrees; null without the ground velocity of the wheels
function evAlpha(E){if('alpha' in E)return E.alpha;const need=W.every(w=>E.S.ch['Lat Ground Vel '+w]&&E.S.ch['Long Ground Vel '+w]);if(!need)return E.alpha=null;
  const ax=(a,b)=>{const y1=E.get('Lat Ground Vel '+a),y2=E.get('Lat Ground Vel '+b),x1=E.get('Long Ground Vel '+a),x2=E.get('Long Ground Vel '+b),o=new Float32Array(E.n);
    for(let i=0;i<E.n;i++){const v=(Math.abs(x1[i])+Math.abs(x2[i]))/2,u=(y1[i]+y2[i])/2;o[i]=Math.hypot(v,u)>14?Math.atan2(u,Math.max(v,1e-3))*180/Math.PI:0;}return o;};
  return E.alpha={F:ax('FL','FR'),R:ax('RL','RR')};}
// the angle past which the rear is sliding, read from the session itself: 30 % over what its laps use in corners
function evSlideLim(S){if(S.cache.has('evsl'))return S.cache.get('evsl');const a=[];S.laps.filter(l=>l.complete).slice(0,8).forEach(l=>{const E=evLap(S,l),A=evAlpha(E),la=E.get('G Force Lat');if(A)for(let i=0;i<E.n;i+=5)if(!la||Math.abs(la[i])>0.8)a.push(Math.abs(A.R[i]));});
  const r=a.length>50?Math.max(4,Math.min(9,1.3*pct(a,0.98))):NaN;S.cache.set('evsl',r);return r;}
// stretches where on(i) holds, opened by hot(i); gaps shorter than gap s are joined, the ones shorter than min s dropped
function evRuns(n,dt,on,hot,gap,min){const R=[];let s=-1;for(let i=0;i<=n;i++){const x=i<n&&on(i);if(x&&s<0)s=i;if(!x&&s>=0){const p=R[R.length-1];if(p&&(s-p[1])*dt<=gap)p[1]=i;else R.push([s,i]);s=-1;}}
  return R.filter(([a,b])=>{if((b-a)*dt<min-1e-9)return false;if(!hot)return true;for(let i=a;i<b;i++)if(hot(i))return true;return false;});}

// every event of a lap: {has:{type:'mis'|'der'|null}, L:[{k,t0,t1,dur,v,pk,…}]} in time order
function enEvents(S,lap){const key='ev'+lap.i;if(S.cache.has(key))return S.cache.get(key);const E=evLap(S,lap),{n,dt}=E;const sp=E.get('Ground Speed'),br=E.get('Brake Pos'),th=E.get('Throttle Pos'),la=E.get('G Force Lat'),st=E.get('Steering');
  const L=[],has={};const add=(k,a,b,o)=>L.push({k,t0:a*dt,t1:b*dt,dur:(b-a)*dt,v:sp?sp[a]:NaN,...o});const load=W.map(w=>E.get('Tyre Load '+w));
  const SL=evSlip(E),A=evAlpha(E);
  // lock-ups: one event per axle; a wheel in the air on a kerb is not a lock-up
  has.lock=br&&sp&&SL.src;has.spin=th&&sp&&SL.src;
  if(has.lock)for(const [ax,ws,j] of [['F',['FL','FR'],0],['R',['RL','RR'],2]]){const s0=SL.s[ws[0]],s1=SL.s[ws[1]],f0=load[j],f1=load[j+1];
      const a=(i,x)=>s0[i]<x&&(!f0||Math.abs(f0[i])>400),b=(i,x)=>s1[i]<x&&(!f1||Math.abs(f1[i])>400);
      evRuns(n,dt,i=>br[i]>10&&sp[i]>30&&(a(i,-EV_LOCK0)||b(i,-EV_LOCK0)),i=>a(i,-EV_LOCK)||b(i,-EV_LOCK),0.08,0.04).forEach(([x,y])=>{let p0=0,p1=0,bm=0;for(let i=x;i<y;i++){p0=Math.min(p0,s0[i]);p1=Math.min(p1,s1[i]);bm=Math.max(bm,br[i]);}
        const wh=ws.filter((w,q)=>[p0,p1][q]<-EV_LOCK);const m=(x+y)>>1,lt=f0&&f1&&la&&Math.abs(la[m])>0.4?(Math.abs(f0[m])<Math.abs(f1[m])?ws[0]:ws[1]):null;
        add('lock',x,y,{ax,wh,pk:Math.min(p0,p1),brk:bm,turn:la?Math.abs(la[x]):NaN,inner:wh.length===1&&lt?wh[0]===lt:null});});}
  // wheelspin of the rear axle; which wheel tells a lot about the differential
  if(has.spin){const a=SL.s.RL,b=SL.s.RR;evRuns(n,dt,i=>th[i]>20&&(!br||br[i]<5)&&sp[i]>20&&(a[i]>EV_SPIN0||b[i]>EV_SPIN0),i=>a[i]>EV_SPIN||b[i]>EV_SPIN,0.08,0.05).forEach(([x,y])=>{let both=0,p=0,pa=0,pb=0,fa=0,fb=0;
      for(let i=x;i<y;i++){if(a[i]>EV_SPIN0&&b[i]>EV_SPIN0)both++;pa=Math.max(pa,a[i]);pb=Math.max(pb,b[i]);if(load[2]&&load[3]){fa+=Math.abs(load[2][i]);fb+=Math.abs(load[3][i]);}}p=Math.max(pa,pb);both/=y-x;
      // «inner» = only the wheel with less load spins
      const w=pa>pb?'RL':'RR';const light=fa&&fb?(fa<fb?'RL':'RR'):null;add('spin',x,y,{pk:p,both,wh:both>0.5?['RL','RR']:[w],inner:both<=0.35&&light?w===light:null,thr:th[x]});});}
  // slides
  const lim=A?evSlideLim(S):NaN;has.slide=A&&Number.isFinite(lim)?'mis':null;
  if(has.slide)evRuns(n,dt,i=>Math.abs(A.R[i])>lim*0.9,i=>Math.abs(A.R[i])>lim,0.1,0.12).forEach(([x,y])=>{let p=0;for(let i=x;i<y;i++)p=Math.max(p,Math.abs(A.R[i]));let bk=0,gs=0;for(let i=x;i<Math.min(n,x+20);i++){if(br&&br[i]>5)bk++;if(th&&th[i]>20)gs++;}
      add('slide',x,y,{pk:p,spun:p>45,on:bk>8?'freno':gs>8?'gas':'rilascio'});});
  // driver aids: the flag of the game
  for(const [k,nm,ped] of [['tc','TC Active',th],['abs','ABS Active',br]]){const f=E.get(nm);
    // a car without ABS writes level 0 and never switches it on: nothing to show
    const none=k==='abs'&&f&&S.ch['ABS Level']&&!S.ch['ABS Level'].v.some(x=>x>0)&&!S.ch[nm].v.some(x=>x>0.5);has[k]=none?'no':f?'mis':null;if(!f||none)continue;
    const ap=E.get(k==='tc'?'Throttle Pos Game':'Brake Pos Game');evRuns(n,dt,i=>f[i]>0.5,null,0.06,0.02).forEach(([x,y])=>{let cut=0,on=0,pd=0;for(let i=x;i<y;i++)if(f[i]>0.5){on++;if(ped)pd+=ped[i];if(ap&&ped)cut+=Math.max(0,ped[i]-ap[i]);}
      // the aid pulses: the event spans the pulses, its duration is only the time it is really on
      add(k,x,y,{dur:on*dt,cut:ap&&ped&&on?cut/on:NaN,thr:ped&&on?pd/on:NaN});});}
  // no pedals: in a straight before the brakes it is lift and coast, elsewhere it is time without grip being used
  has.coast=has.lico=br&&th&&sp?'mis':null;
  if(has.coast)evRuns(n,dt,i=>th[i]<3&&br[i]<2&&sp[i]>40,null,0.03,0.10).forEach(([x,y])=>{let was=0,then=false;for(let i=Math.max(0,x-40);i<x;i++)was=Math.max(was,th[i]);for(let i=y;i<Math.min(n,y+15);i++)if(br[i]>5)then=true;
      let bk=false;for(let i=Math.max(0,x-25);i<x;i++)if(br[i]>5)bk=true;const straight=!la||Math.abs(la[x])<0.8,d=(y-x)*dt;
      if(!bk&&was>85&&then&&straight&&sp[x]>90){if(d>=EV_LICO)add('lico',x,y,{...evLicoCost(E,x,y)});return;}   // shorter = just the foot moving to the brake
      if(d>=EV_COAST)add('coast',x,y,{after:bk?'freno':was>85?'gas':'gas parziale'});});
  L.sort((a,b)=>a.t0-b.t0);const r={has,L,lim};S.cache.set(key,r);return r;}
// what a lift and coast costs and saves, estimated. Cost: the same place and speed reached by staying on the throttle and
// braking later (measured acceleration before the lift, measured braking after it). Saving: litres per second of full
// throttle on this lap × the time of the lift.
function evLicoCost(E,x,y){const sp=E.get('Ground Speed'),br=E.get('Brake Pos'),th=E.get('Throttle Pos'),dt=E.dt;const v0=sp[x]/3.6,v1=sp[y]/3.6,T=(y-x)*dt;let D=0;for(let i=x;i<y;i++)D+=sp[i]/3.6*dt;
  const p=Math.max(0,x-60),a=Math.max(0,(v0-sp[p]/3.6)/((x-p)*dt||1));let q=y+10;while(q<Math.min(E.n-1,y+90)&&br[q]>20)q++;const b=(sp[Math.min(E.n-1,y+10)]-sp[q])/3.6/((q-y-10)*dt||1);
  let loss=NaN;if(b>3&&a<b){const al=Math.max(a,0.05),vp=Math.sqrt(Math.max(v0*v0,(D+v0*v0/(2*al)+v1*v1/(2*b))/(1/(2*al)+1/(2*b))));loss=Math.max(0,T-((vp-v0)/al+(vp-v1)/b));}
  let save=NaN;const f=E.get('Fuel Level');if(f&&th){let on=0;for(let i=0;i<E.n;i++)on+=Math.max(0,th[i])/100*dt;const used=f[Math.min(E.n-1,30)]-f[E.n-1];if(used>0.05&&on>5)save=used/on*T;}
  return {loss,save};}
// the events on a grid (index of the first and last point); a new list, the lap's own is not touched
function evOnGrid(g){if(g._c['ev:g'])return g._c['ev:g'];const none={has:{},L:[]};if(!g.S||!g.lap||!(g.lap.t1>g.lap.t0))return none;const e=enEvents(g.S,g.lap);const at=t=>{let a=0,b=g.n-1;while(a<b){const m=(a+b)>>1;if(g.t[m]<t)a=m+1;else b=m;}return a;};
  const r={has:e.has,lim:e.lim,L:e.L.map(x=>{const i0=at(x.t0);return {...x,i0,i1:Math.max(i0+1,at(x.t1))};})};return g._c['ev:g']=r;}
// count and seconds of each type on a lap
function evTotals(e){const o={};for(const k of EV_ORD){const l=e.L.filter(x=>x.k===k);o[k]={n:l.length,s:l.reduce((a,x)=>a+x.dur,0),has:e.has[k]};}return o;}
// what the setup pages read: seconds per lap of locked front, locked rear and spinning wheels, and in which corner
function evSlipSum(S,laps){const o={lockF:0,lockR:0,spin:0,inner:0,time:0,where:{}};let ok=false;for(const l of laps){const e=enEvents(S,l);if(!e.has.lock&&!e.has.spin)continue;ok=true;o.time+=l.time;const g=lapGrid(S,l,2),cs=detectCorners(g),x=evOnGrid(g);
    x.L.forEach(z=>{if(z.k!=='lock'&&z.k!=='spin')return;const d=g.d[z.i0],c=cs.find(c=>d>=c.dS&&d<=c.dE),w=o.where[c?'T'+c.k:'rettilineo']??={lf:0,lr:0,sp:0};if(z.k==='spin'){o.spin+=z.dur;w.sp+=z.dur;if(z.inner)o.inner+=z.dur;}else if(z.ax==='F'){o.lockF+=z.dur;w.lf+=z.dur;}else{o.lockR+=z.dur;w.lr+=z.dur;}});}
  if(!ok)return null;const n=laps.length;o.inner=o.spin?o.inner/o.spin:NaN;for(const k of ['lockF','lockR','spin'])o[k]/=n;for(const w of Object.values(o.where)){w.lf/=n;w.lr/=n;w.sp/=n;}return o;}
// one event in words
function evSay(x){const s=labS2(x.dur)+' s',p=v=>Math.round(Math.abs(v)*100)+'%';
  switch(x.k){case 'lock':return `Bloccaggio ${x.wh.length===1?EV_WN[x.wh[0]]:x.ax==='F'?'anteriore':'posteriore'}${x.inner?' (interna)':''} · ${s} · slittamento ${p(x.pk)}`;
    case 'spin':return `Pattinamento ${x.both>0.5?'di tutte e due le ruote dietro':EV_WN[x.wh[0]]}${x.inner?' (interna)':''} · ${s} · slittamento ${p(x.pk)}`;
    case 'slide':return x.spun?`Testacoda · ${s}`:`Sbandata · ${s} · deriva dietro ${x.pk.toFixed(1).replace('.',',')}° · con il ${x.on}`.replace('con il rilascio','in rilascio');
    case 'tc':return `TC in funzione · ${s}${Number.isFinite(x.cut)?` · toglie in media il ${Math.round(x.cut)}% di gas`:''}`;case 'abs':return `ABS in funzione · ${s}`;
    case 'lico':return `LICO · ${s}${Number.isFinite(x.loss)?` · costa circa ${labS2(x.loss)} s (stima)`:''}${Number.isFinite(x.save)?` · risparmia circa ${x.save.toFixed(2).replace('.',',')} L (stima)`:''}`;
    default:return `Senza pedali · ${s} · dopo il ${x.after}`;}}
const labS2=v=>v.toFixed(2).replace('.',',');

// ---------- the same corner on several laps: brakes, aids and pedals ----------
// how fast the brake gets to its peak on a lap at a corner, and what a slow foot costs: the metres you must brake earlier
// and the time, against a foot that takes 0.10 s with the same peak (same place, same speed at the end). Estimated.
function evRise(E,ta,tb){const br=E.get('Brake Pos'),sp=E.get('Ground Speed'),lo=E.get('G Force Long');if(!br||!sp)return null;const a=Math.max(0,Math.round(ta/E.dt)-15),b=Math.min(E.n-1,Math.round(tb/E.dt));let s=-1,pk=a;for(let i=a;i<=b;i++){if(s<0&&br[i]>5)s=i;if(br[i]>br[pk])pk=i;}if(s<0||br[pk]<15)return null;
  while(s>0&&br[s-1]>1)s--;let e=s;while(e<pk&&br[e]<0.9*br[pk])e++;const T=(e-s)*E.dt,v0=sp[s]/3.6;
  // deceleration at the peak, from the speed over the 0.15 s after it
  const q=Math.min(E.n-1,e+15),ap=(sp[e]-sp[q])/3.6/((q-e)*E.dt||1);let m=0,loss=0;
  if(ap>5&&T>0.1){let v=v0,x=0;for(let i=s;i<e;i++){v-=ap*br[i]/br[pk]*E.dt;x+=v*E.dt;}const dv=v0-v,t2=dv/ap-0.05;if(t2>0){const v1=v0-ap*0.05,xb=v0*0.1-ap*0.1*0.1/6+(v1+v)/2*t2,tw=(x-xb)/v0;m=Math.max(0,tw*v0);loss=Math.max(0,T-(tw+0.1+t2));}}
  const la=E.get('G Force Lat');return {T,peak:br[pk],m,loss,v0:v0*3.6,turn:la?Math.abs(la[s]):NaN};}
// line through the laps: y grows by b for each unit of x; ok only when the link is clear on enough laps
function evFit(x,y){const P=x.map((v,i)=>[v,y[i]]).filter(([a,b])=>Number.isFinite(a)&&Number.isFinite(b));const n=P.length;if(n<6)return {n,ok:false};const mx=P.reduce((s,p)=>s+p[0],0)/n,my=P.reduce((s,p)=>s+p[1],0)/n;let xy=0,xx=0,yy=0;P.forEach(([a,b])=>{xy+=(a-mx)*(b-my);xx+=(a-mx)**2;yy+=(b-my)**2;});
  const r=xx>1e-9&&yy>1e-9?xy/Math.sqrt(xx*yy):0;return {n,r,b:xx>1e-9?xy/xx:NaN,ok:r>=0.6&&Math.sqrt(xx/n)>0.03};}
const evMed=a=>{a=a.filter(Number.isFinite);return a.length?median(a):NaN;};
// per corner of the reference lap: one row per lap, with the seconds of each event inside that corner
function evCorners(S,laps,ref){const key='evc:'+ref.i+':'+laps.map(l=>l.i).join(',');if(S.cache.has(key))return S.cache.get(key);
  const gR=lapGrid(S,ref,1),base=enSegs(gR).corners;const per=laps.map(l=>{const g=lapGrid(S,l,1,gR.len);return {l,g,cs:enSegs(g).corners,e:enEvents(S,l),E:evLap(S,l)};});
  const out=base.map(c=>{const rows=[];per.forEach(({l,g,cs,e,E})=>{const m=cs.reduce((b,x)=>!b||Math.abs(x.dApex-c.dApex)<Math.abs(b.dApex-c.dApex)?x:b,null);if(!m||Math.abs(m.dApex-c.dApex)>=60)return;
      const T=i=>g.t[Math.max(0,Math.min(g.n-1,i))],tA=T(m.B[0]),tB=T(m.B[1]),tO=T(m.B[3]),tX=T(m.B[8]),tS=T(m.ph.str?.[1]??m.B[8]);
      const inn=(k,a,b,f)=>e.L.filter(x=>x.k===k&&x.t0>=a&&x.t0<b&&(!f||f(x))),sum=a=>a.reduce((s,x)=>s+x.dur,0);
      const lf=inn('lock',tA,tX,x=>x.ax==='F'),lr=inn('lock',tA,tX,x=>x.ax==='R'),sp=inn('spin',tB,tS),tc=inn('tc',tB,tS),sl=inn('slide',tA,tX),co=inn('coast',tA,tX),li=e.L.filter(x=>x.k==='lico'&&x.t1>=tA&&x.t1<=T(m.pk)+0.05);
      const r={l,T:T(Math.min(g.n-1,c.B[8]))-T(c.B[0]),lockF:sum(lf),lockR:sum(lr),lf,lr,abs:sum(inn('abs',tA,tX)),spin:sum(sp),sp,tc:sum(tc),cut:evMed(tc.map(x=>x.cut)),slide:sum(sl),sl,coast:sum(co),co,lico:sum(li),li};
      if(!m.noBrake){const q=evRise(E,tB,tO);if(q){r.peak=q.peak;if(!(q.turn>0.8)){r.rise=q.T;r.riseM=q.m;r.riseLoss=q.loss;}}   // braking while already turning is another job
        // mean deceleration while the brake is over half of its peak, and the slip of the two axles at the hardest point
        const v0=g.get('Ground Speed')[m.B[1]]/3.6,v1=g.get('Ground Speed')[m.B[2]]/3.6,dt=T(m.B[2])-tB;if(dt>0.3&&v0-v1>5){r.dec=(v0-v1)/dt;r.dv=v0-v1;r.v0=v0;}
        const s=evSlip(E),b=E.get('Brake Pos');if(s.src&&b){const f=[],h=[];for(let i=Math.round(tB/E.dt);i<Math.min(E.n,Math.round(tO/E.dt));i++)if(b[i]>=0.7*(q?.peak||100)){f.push((s.s.FL[i]+s.s.FR[i])/2);h.push((s.s.RL[i]+s.s.RR[i])/2);}r.sF=evMed(f);r.sR=evMed(h);}
        const bf=E.get('Brake Pressure FL'),bq=E.get('Brake Pressure RL');if(bf&&bq&&q){let i=Math.round(tB/E.dt),j=i;for(;i<Math.min(E.n,Math.round(tO/E.dt));i++)if(bf[i]>bf[j])j=i;if(bf[j]+bq[j]>5)r.bias=bf[j]/(bf[j]+bq[j])*100;}
        const soc=E.get('Battery Charge Level');if(soc)r.soc=soc[Math.min(E.n-1,Math.round(tB/E.dt))];}
      const M=enCorner(g,m);r.to100=M.to100?.v;r.vMin=m.vMin;
      // slip of the rear while TC works: under the tyre's peak (about 8 %) the aid is cutting before it is needed
      if(tc.length){const s=evSlip(E);if(s.src){const z=[];tc.forEach(x=>{for(let i=Math.round(x.t0/E.dt);i<Math.min(E.n,Math.round(x.t1/E.dt));i++)z.push(Math.max(s.s.RL[i],s.s.RR[i]));});r.tcSlip=evMed(z);}}
      rows.push(r);});
    const n=rows.length,med=k=>evMed(rows.map(r=>r[k])),hit=(k,min=0)=>rows.filter(r=>r[k]>min).length;
    const o={k:c.k,dApex:c.dApex,cls:c.cls,vMin:c.vMin,noBrake:c.noBrake,n,rows,med,hit};
    const dec=rows.map(r=>r.dec).filter(Number.isFinite);if(dec.length>=3){o.decBest=pct(dec,0.9);const m=med('dec'),dv=med('dv'),v0=med('v0');o.decLoss=m<o.decBest?dv*dv/(2*v0)*(1/m-1/o.decBest):0;}
    for(const [f,k] of [['fitCoast','coast'],['fitTc','tc'],['fitLock','lockF'],['fitSpin','spin']])o[f]=evFit(rows.map(r=>r[k]),rows.map(r=>r.T));return o;});
  const has=per[0]?per[0].e.has:{};const R={corners:out,has,n:laps.length,laps};S.cache.set(key,R);return R;}

// ---------- the advice ----------
// Every line says what to do, what was measured, on how many laps, and what it costs when the laps show it.
// {ar: area, lv: 1 look · 2 act, t: what to do, ev: evidence, cost: seconds or NaN, src: 'mis'|'sti'|'giri'}
const EV_AR={bias:'Ripartizione',tc:'TC',abs:'ABS',brk:'Frenata',ped:'Pedali',lico:'LICO',diff:'Differenziale'};
// ctx: has (what the file holds), ref: the same corner on the reference lap, when there is one of another session
function evAdvice(c,ctx={}){const A=[],n=c.n,has=ctx.has||{},R=ctx.ref||null;if(!n)return A;const add=(ar,lv,t,ev,cost=NaN,src='mis')=>A.push({ar,lv,t,ev,cost,src});const s2=labS2,p1=v=>(Math.abs(v)*100).toFixed(1).replace('.',',')+'%';const often=h=>h>=2&&h/n>=0.25;const m=c.med;
  // what it costs, read from the driver's own laps: the slope of the corner time × how far the usual lap is from the best ones
  const cost=(f,k)=>f&&f.ok?f.b*Math.max(0,m(k)-pct(c.rows.map(r=>r[k]),0.1)):NaN;const say=f=>f.ok?` · nei tuoi giri ogni 0,1 s in più costa ${s2(f.b*0.1)} s`:'';
  const hF=c.hit('lockF'),hR=c.hit('lockR');const sF=m('sF'),sR=m('sR');const slip=Number.isFinite(sF)&&Number.isFinite(sR)?` · slittamento medio al picco: davanti ${p1(sF)}, dietro ${p1(sR)}`:'';
  const lap=(h,w)=>`${w} in ${h} ${h===1?'giro':'giri'} su ${n}`;
  if(often(hF)&&often(hR))add('brk',2,'Bloccano tutti e due gli assi: non è la ripartizione. Premi un po’ meno al picco o rilascia prima.',lap(Math.max(hF,hR),'bloccaggi')+slip);
  else if(often(hF)){const all=c.rows.flatMap(r=>r.lf),turn=all.filter(x=>x.turn>0.8).length/all.length>0.5,inn=all.filter(x=>x.inner).length/all.length>0.5;
    turn?add('bias',2,`Blocchi ${inn?'la ruota davanti interna, che in curva è scarica':'davanti mentre stai già girando'}: rilascia il freno prima di sterzare. Se non basta, qui porta la ripartizione un passo verso il posteriore.`,lap(hF,'bloccaggio anteriore con l’auto già in curva')+slip,cost(c.fitLock,'lockF'),'giri')
      :add('bias',2,'Qui porta la ripartizione un passo verso il posteriore, poi controlla che non blocchi dietro.',lap(hF,'bloccaggio anteriore a ruote dritte')+slip,cost(c.fitLock,'lockF'),'giri');}
  else if(often(hR)){const full=m('soc')>=97;add('bias',2,'Qui porta la ripartizione un passo verso l’anteriore.'+(full?' Arrivi con la batteria piena: il recupero cala e la frenata dietro cambia, scaricala prima della staccata.':''),lap(hR,'bloccaggio posteriore')+slip+(full?` · batteria ${Math.round(m('soc'))}% in staccata`:''));}
  // braking well below what the same corner has already seen
  if(c.decLoss>0.02&&m('dec')<0.96*c.decBest&&!often(hF)&&!often(hR))add('brk',c.decLoss>0.04?2:1,`Frena più deciso: qui di solito rallenti a ${s2(m('dec')/9.81)} g, nei giri migliori arrivi a ${s2(c.decBest/9.81)} g.`,`media della frenata su ${n} giri, freno massimo ${Math.round(m('peak'))}%`,c.decLoss,'sti');
  const ri=m('rise');if(ri>0.35)add('brk',1,ri>0.8?`Freni in due tempi: il picco arriva dopo ${s2(ri)} s.`:`Arriva prima al picco del freno: ci metti ${s2(ri)} s, un piede deciso sta sotto 0,25 s.`,`dal primo tocco al 90% del picco, mediana di ${n} giri · ti fa frenare circa ${Math.round(m('riseM'))} m prima${R&&Number.isFinite(R.rise)?` · riferimento ${s2(R.rise)} s`:''}`,m('riseLoss'),'sti');
  // ABS (cars that have it)
  if(has.abs==='mis'){const a=m('abs'),hA=c.hit('abs',0.05);if(a>0.5&&often(hF))add('abs',2,'Un livello di ABS in più: lavora tanto e la ruota blocca lo stesso.',`ABS in funzione ${s2(a)} s per giro · `+lap(hF,'bloccaggio anteriore'));
    else if(a>0.8)add('abs',1,'Premi un po’ meno al picco: l’ABS lavora per quasi tutta la frenata e l’auto si ferma peggio.',`ABS in funzione ${s2(a)} s per giro`);
    else if(!hA&&!hF&&!c.noBrake&&m('peak')<85)add('abs',1,'C’è margine: l’ABS non entra mai e il freno non arriva al massimo.',`freno massimo ${Math.round(m('peak'))}%, nessun intervento in ${n} giri`);}
  // traction
  const hS=c.hit('spin',0.08),sp=c.rows.flatMap(r=>r.sp);if(often(hS)){const inner=sp.filter(x=>x.inner).length/sp.length,both=sp.filter(x=>x.both>0.5).length/sp.length;const ev=lap(hS,'pattinamento')+` · ${s2(evMed(c.rows.filter(r=>r.spin>0.08).map(r=>r.spin)))} s per volta`+(m('tc')>0?` · TC in funzione ${s2(m('tc'))} s`:'');
      if(inner>0.6)add('diff',1,'Pattina quasi sempre solo la ruota interna: apri il gas quando raddrizzi il volante. Nel setup: differenziale in trazione più chiuso.',ev,cost(c.fitSpin,'spin'),'giri');
      else add('tc',2,both>0.5?'Pattinano tutte e due le ruote dietro: apri il gas più piano o alza il TC di un livello per questa curva.':'Apri il gas più progressivo; se continua, TC un livello più alto per questa curva.',ev,cost(c.fitSpin,'spin'),'giri');}
  else if(has.tc==='mis'&&m('tc')>0.35){const z=m('tcSlip'),cu=m('cut');const ev=`TC in funzione ${s2(m('tc'))} s per giro${Number.isFinite(cu)?`, toglie in media il ${Math.round(cu)}% di gas`:''}${Number.isFinite(z)?` · slittamento mentre lavora ${p1(z)}`:''}${R&&R.tcHas?` · riferimento ${s2(R.tc)} s`:''}`;
      if(z<0.045)add('tc',1,'Il TC taglia prima che la gomma sia al limite: qui prova un livello più basso.',ev,cost(c.fitTc,'tc'),'giri');
      else add('tc',m('tc')>1?1:0,'Il TC lavora a lungo: apri il gas un attimo più tardi e più progressivo, così taglia meno.',ev,cost(c.fitTc,'tc'),'giri');}
  // pedals: advice only when the laps (or a faster reference) say it costs; otherwise the number stays in the table
  const cm=m('coast'),f=c.fitCoast,far=R&&Number.isFinite(R.coast)&&cm-R.coast>0.2;if(cm>=0.35&&(f.ok||far||cm>=0.8&&!(f.n>=6&&f.r<-0.3))){const lift=evMed(c.rows.flatMap(r=>r.co.map(x=>x.after==='freno'?1:0)))===0;
    add('ped',f.ok||far?2:1,lift?'Lasci tutto il gas e resti senza pedali: se il davanti tiene, prova a tenere un filo di gas.':'Troppo tempo senza pedali tra freno e gas: porta il freno più dentro la curva, oppure riprendi prima un filo di gas.',`${s2(cm)} s senza pedali, mediana di ${n} giri`+(R&&Number.isFinite(R.coast)?` · riferimento ${s2(R.coast)} s`:'')+(f.ok?say(f):f.n>=6?' · nei tuoi giri non sposta il tempo in modo chiaro':''),cost(f,'coast'),'giri');}
  const hL=c.hit('lico');if(hL>=1){const li=c.rows.flatMap(r=>r.li),sv=evMed(li.map(x=>x.save));add('lico',hL/n>=0.5?1:0,'Fai LICO prima di questa frenata: serve solo se devi risparmiare benzina o energia.',`${lap(hL,'gas lasciato prima')} · ${s2(evMed(li.map(x=>x.dur)))} s per volta`+(Number.isFinite(sv)?` · risparmio circa ${s2(sv)} L`:''),evMed(li.map(x=>x.loss)),'sti');}
  return A.sort((a,b)=>b.lv-a.lv||(b.cost||0)-(a.cost||0));}
// the reference lap read the same way, as one row per corner of the base lap (matched by distance)
function evRefRow(RR,c){if(!RR)return null;const x=RR.corners.reduce((b,z)=>!b||Math.abs(z.dApex-c.dApex)<Math.abs(b.dApex-c.dApex)?z:b,null);if(!x||Math.abs(x.dApex-c.dApex)>=60||!x.rows[0])return null;return {...x.rows[0],tcHas:RR.has.tc==='mis'};}
// the whole lap in a few lines: is it one corner (driver, map on the wheel) or everywhere (setup)?
function evSummary(R){const C=R.corners.filter(c=>c.n&&!c.noBrake);const f=C.filter(c=>c.hit('lockF')>=2&&c.hit('lockF')/c.n>=0.25),r=C.filter(c=>c.hit('lockR')>=2&&c.hit('lockR')/c.n>=0.25);const T=a=>a.map(c=>'T'+c.k).join(', ');const o=[];
  if(f.length&&!r.length)o.push({ar:'bias',t:f.length>=Math.max(3,C.length/2)?`Blocca davanti quasi ovunque (${T(f)}): sposta la ripartizione verso il posteriore nel setup.`:`Blocca davanti solo in ${T(f)}: lascia il setup e cambia la ripartizione dal volante solo lì.`});
  else if(r.length&&!f.length)o.push({ar:'bias',t:r.length>=Math.max(3,C.length/2)?`Blocca dietro quasi ovunque (${T(r)}): sposta la ripartizione verso l’anteriore nel setup.`:`Blocca dietro solo in ${T(r)}: lascia il setup e cambia la ripartizione dal volante solo lì.`});
  else if(f.length&&r.length)o.push({ar:'bias',t:`Blocca davanti in ${T(f)} e dietro in ${T(r)}: la ripartizione è un compromesso, cambiala dal volante curva per curva.`});
  else if(R.has.lock&&C.length)o.push({ar:'bias',t:'Nessun bloccaggio che si ripete: la ripartizione va bene così.'});
  const co=R.corners.reduce((s,c)=>s+(Number.isFinite(c.med('coast'))?c.med('coast'):0),0);if(R.has.coast)o.push({ar:'ped',t:`Senza pedali in curva: ${labS2(co)} s per giro.`,v:co});
  if(R.has.tc==='mis')o.push({ar:'tc',t:`TC in funzione: ${labS2(R.corners.reduce((s,c)=>s+(c.med('tc')||0),0))} s per giro.`});
  return o;}
