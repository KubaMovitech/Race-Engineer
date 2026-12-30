// ================= 3.4: the lap cut into turns and straights =================
// Pure calculations behind «Tratti, accelerazioni e valori» in Telemetria (secview.js) and the turn/straight bar over the
// charts. Everything lives on the distance grid of a lap (lapGrid), so two laps of the same track line up.
//  · sxSecs   the lap as a row of sections, turns and straights, with no holes: the sum of the sections is the lap;
//  · sxTimes  every lap × every section, the best of each, the eclectic lap (sum of the best) and the rolling minimum
//             (the fastest whole lap started from any section, so half of one lap and half of the next one);
//  · sxRuns   accelerations and brakings, one after the other, from the speed; sxCross/sxPair the time between two speeds;
//  · sxStats  minimum, maximum and time-weighted mean of a channel over a stretch.
function sxSecs(g){if(g._c['sx:s'])return g._c['sx:s'];const C=enSegs(g).corners,L=g.n-1,O=[];let at=0,prev=null;
  C.forEach(c=>{let a=c.B[0],b=Math.min(L,c.B[8]);if(a-at<40)a=at;   // less than 40 m between two corners is not a straight
    if(a>at)O.push({type:'str',k:prev?prev.k:0,nx:c.k,name:prev?`Rettilineo T${prev.k} – T${c.k}`:`Traguardo – T${c.k}`,i0:at,i1:a});
    b=Math.max(b,a+1);O.push({type:'turn',k:c.k,name:`Curva T${c.k}`,cls:c.cls,i0:a,i1:b});at=b;prev=c;});
  if(at<L){if(O.length&&L-at<40)O[O.length-1].i1=L;else O.push({type:'str',k:prev?prev.k:0,nx:0,name:prev?`T${prev.k} – traguardo`:'Giro intero',i0:at,i1:L});}
  g._c['sx:s']=O;return O;}
function sxTimes(S,laps,ref){if(!laps.length||!ref)return null;const key='sx:t:'+ref.i+':'+laps.map(l=>l.i).join(',');if(S.cache.has(key))return S.cache.get(key);
  const gR=lapGrid(S,ref,1),sec=sxSecs(gR),cut=[...sec.map(s=>s.i0),gR.n-1];const L=[...laps].sort((a,b)=>a.i-b.i);
  // a section ends where the next one starts; the last one ends with the lap
  const rows=L.map(l=>{const g=lapGrid(S,l,1,gR.len),T=k=>k===0?0:k===sec.length?l.time:g.t[Math.min(g.n-1,cut[k])];return {l,t:sec.map((s,k)=>T(k+1)-T(k))};});
  const best=sec.map((s,k)=>rows.reduce((b,r)=>!b||r.t[k]<b.t?{t:r.t[k],l:r.l}:b,null)),med=sec.map((s,k)=>median(rows.map(r=>r.t[k])));
  const eclectic=best.reduce((a,b)=>a+b.t,0);let rolling=null;const sum=(a,i,j)=>{let s=0;for(let k=i;k<j;k++)s+=a[k];return s;};
  rows.forEach((r,j)=>{const nx=rows[j+1];const c=[[r.l.time,0]];if(nx&&nx.l.i===r.l.i+1)for(let k=1;k<sec.length;k++)c.push([sum(r.t,k,sec.length)+sum(nx.t,0,k),k]);
    c.forEach(([t,k])=>{if(!rolling||t<rolling.t-1e-6)rolling={t,k,l:r.l,next:k?nx.l:null};});});
  const o={sec,rows,best,med,eclectic,rolling,fast:rows.reduce((b,r)=>!b||r.l.time<b.time?r.l:b,null)};S.cache.set(key,o);return o;}
// accelerations (speed going up) and brakings (going down) by at least 25 km/h; small dips for a gear change stay inside
function sxRuns(g){if(g._c['sx:r'])return g._c['sx:r'];const sp=g.get('Ground Speed');if(!sp)return [];const v=smooth(sp,5),n=g.n,H=8,O=[];
  let i0=0,hi=0,lo=0,dir=0;const E=[[0,v[0]]];
  for(let i=1;i<n;i++){if(v[i]>v[hi])hi=i;if(v[i]<v[lo])lo=i;
    if(dir>=0&&v[i]<v[hi]-H){if(dir===0&&v[hi]-v[0]<H)E[0]=[hi,v[hi]];else E.push([hi,v[hi]]);dir=-1;lo=i;hi=i;}
    else if(dir<=0&&v[i]>v[lo]+H){if(dir===0&&v[0]-v[lo]<H)E[0]=[lo,v[lo]];else E.push([lo,v[lo]]);dir=1;hi=i;lo=i;}}
  E.push(dir>=0?[hi,v[hi]]:[lo,v[lo]]);if(E[E.length-1][0]<n-2)E[E.length-1]=[n-1,v[n-1]];
  const C=enSegs(g).corners,lon=g.get('G Force Long');let na=0,nd=0;
  for(let q=0;q+1<E.length;q++){const [a,va]=E[q],[b,vb]=E[q+1];if(b<=a||Math.abs(vb-va)<25)continue;const k=vb>va?'acc':'dec',at=k==='acc'?a:b;
    const c=C.reduce((m,x)=>!m||Math.abs(x.apex-at)<Math.abs(m.apex-at)?x:m,null),near=c&&Math.abs(c.apex-at)*(g.d[1]-g.d[0])<150;let pk=NaN;if(lon){pk=0;for(let i=a;i<=b;i++)if(Math.abs(lon[i])>Math.abs(pk))pk=lon[i];}
    const dt=g.t[b]-g.t[a];O.push({k,no:k==='acc'?++na:++nd,c:near?c.k:0,i0:a,i1:b,v0:va,v1:vb,dt,m:g.d[b]-g.d[a],g:(vb-va)/3.6/dt/9.81,pk:Math.abs(pk),
      name:near?(k==='acc'?`Uscita T${c.k}`:`Frenata T${c.k}`):a<30&&k==='acc'?'Dal traguardo':k==='acc'?'Accelerazione':'Rallentamento'});}
  g._c['sx:r']=O;return O;}
// time (s of the lap) at which a run first reaches a speed, or NaN when it never does
function sxCross(g,r,x){const v=smooth_(g),up=r.k==='acc';if(up?(x<r.v0||x>r.v1):(x>r.v0||x<r.v1))return NaN;if(up?v[r.i0]>=x:v[r.i0]<=x)return g.t[r.i0];
  for(let i=r.i0+1;i<=r.i1;i++)if(up?v[i]>=x:v[i]<=x){const f=(x-v[i-1])/((v[i]-v[i-1])||1);return g.t[i-1]+f*(g.t[i]-g.t[i-1]);}return NaN;}
function smooth_(g){return g._c['sx:v']||(g._c['sx:v']=smooth(g.get('Ground Speed'),5));}
function sxPair(g,r,a,b){return sxCross(g,r,b)-sxCross(g,r,a);}
// the same corner on the other lap, and the time the two take between the speeds both of them reach
function sxVs(gB,r,gA){if(!gA)return null;const L=sxRuns(gA).filter(x=>x.k===r.k);const m=(r.c&&L.find(x=>x.c===r.c))||L.reduce((b,x)=>!b||Math.abs(gA.d[x.i0]-gB.d[r.i0])<Math.abs(gA.d[b.i0]-gB.d[r.i0])?x:b,null);
  if(!m||Math.abs(gA.d[m.i0]-gB.d[r.i0])>200)return null;const up=r.k==='acc',a=up?Math.max(r.v0,m.v0):Math.min(r.v0,m.v0),b=up?Math.min(r.v1,m.v1):Math.max(r.v1,m.v1);if(up?b-a<15:a-b<15)return {r:m,dt:NaN};
  return {r:m,a,b,dt:sxPair(gB,r,a,b)-sxPair(gA,m,a,b)};}
// the steps of the speed table that this lap reaches
function sxSteps(g,st=40){const v=smooth_(g);let lo=1e9,hi=0;for(const x of v){if(x<lo)lo=x;if(x>hi)hi=x;}const o=[];for(let x=60;x<=hi;x+=st)if(x>=lo)o.push(x);return o;}
// from → to over all the runs of one kind: the quickest and the slowest one of the lap
function sxExt(g,kind,steps){const R=sxRuns(g).filter(r=>r.k===kind),X=R.map(r=>steps.map(x=>sxCross(g,r,x)));const min={},max={};
  steps.forEach((a,i)=>steps.forEach((b,j)=>{if(kind==='acc'?b<=a:b>=a)return;R.forEach((r,q)=>{const t=X[q][j]-X[q][i];if(!Number.isFinite(t))return;const k=a+'|'+b;if(!min[k]||t<min[k].t)min[k]={t,r};if(!max[k]||t>max[k].t)max[k]={t,r};});}));return {min,max};}
function sxStats(g,a,i0,i1){let mn=Infinity,mx=-Infinity,s=0,w=0,in_=-1,ix=-1;for(let i=i0;i<=i1;i++){const v=a[i];if(!Number.isFinite(v))continue;if(v<mn){mn=v;in_=i;}if(v>mx){mx=v;ix=i;}const dt=i<g.n-1?g.t[i+1]-g.t[i]:0;s+=v*dt;w+=dt;}
  return w>0?{min:mn,max:mx,avg:s/w,imin:in_,imax:ix}:{min:NaN,max:NaN,avg:NaN,imin:-1,imax:-1};}
