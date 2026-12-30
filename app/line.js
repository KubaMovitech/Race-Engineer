// ================= 3.4: the ideal line, worked out from the telemetry =================
// What is measured: the position of the car (GPS), its distance from the centre of the track (Path Lateral, + = right) and
// the edge on its side (Track Edge). What is estimated: the ideal line and the time it is worth. Pure calculations, no page.
//  1. lnTrack   the track as nodes every 4 m: centre, normal, how far left and right a car may go. The limit is the edge
//               less half a car, or what the driver already used on valid laps when that is wider (kerbs);
//  2. lnGrip    what this car did in these laps: sideways, braking and accelerating by speed; then a factor for each corner,
//               so that the model on the driver's own line gives the driver's own minimum speeds;
//  3. lnSpeed   the speed a path allows with that grip. Two paths are always compared with the same grip, so the difference
//               is the line and nothing else;
//  4. lnSolve   the smoothest path inside the limits (least squared curvature): a good place to start from;
//  5. lnTune    from there, the path that takes the least time;
//  6. lnCompare one lap against it, corner by corner; lnPasses the same corners on every lap of the session, against the
//               stopwatch: it says whether the estimate can be trusted on this file.
const LN_H=4,LN_HALF=1;   // metres between nodes, half a car
// where a lap crosses each node: offset from the frame (p, + = right), index on the 1 m grid, time and speed there
function lnPos(T,g){const key='ln:pos:'+T.id;if(g._c[key])return g._c[key];const P=geoXY(g,T.o);if(!P)return null;const N=g.n,n=T.n,o={p:new Float64Array(n),i:new Float64Array(n),t:new Float64Array(n),v:new Float64Array(n)},v=smooth(g.get('Ground Speed'),5);
  const at=(a,i)=>{const k=Math.max(0,Math.min(N-2,Math.floor(i))),f=i-k;return a[k]+(a[k+1]-a[k])*f;};   // past the ends it goes straight on
  for(let j=0;j<n;j++){let i=j*T.h;const tx=T.ny[j],ty=-T.nx[j];for(let q=0;q<6;q++){const e=(at(P.x,i)-T.x[j])*tx+(at(P.y,i)-T.y[j])*ty;i-=Math.max(-8,Math.min(8,e));if(Math.abs(e)<0.02)break;}
    i=Math.max(-12,Math.min(N+11,i));o.i[j]=i;o.p[j]=-((at(P.x,i)-T.x[j])*T.nx[j]+(at(P.y,i)-T.y[j])*T.ny[j]);const c=Math.max(0,Math.min(N-1,i));o.t[j]=at(g.t,i);o.v[j]=at(v,c);}
  // a lap starts and ends in two different places: the difference is spread over the last and first 80 m, so the path closes
  const e=at(P.x,o.i[n-1]+T.h),f=at(P.y,o.i[n-1]+T.h),d=-((e-T.x[0])*T.nx[0]+(f-T.y[0])*T.ny[0])-o.p[0],m=Math.round(80/T.h);for(let j=0;j<m;j++){const z=0.5*(1-j/m)**2*(1+2*j/m);o.p[j]+=d*z;if(j)o.p[n-j]-=d*z;}
  return g._c[key]=o;}
function lnTrack(S,laps,ref){const g=lapGrid(S,ref,1);if(!g.get('Path Lateral')||!g.get('Track Edge')||!g.get('GPS Latitude')||!g.get('GPS Longitude'))return null;const P0=geoXY(g);if(!P0)return null;
  const N=g.n,o=P0.o,W=i=>(i%N+N)%N;if(Math.hypot(P0.x[N-1]-P0.x[0],P0.y[N-1]-P0.y[0])>60)return null;   // not a closed lap
  // the frame: centre of the track seen by every lap, averaged, then made smooth
  const Q=laps.slice(0,14).map(l=>{const z=lapGrid(S,l,1,g.len),P=geoXY(z,o),pl=z.get('Path Lateral'),te=z.get('Track Edge');return P&&pl&&te&&z.n===N?{l,z,P,pl:smooth(pl,5),te}:null;}).filter(Boolean);if(!Q.length)return null;
  const cx=new Float64Array(N),cy=new Float64Array(N);for(const q of Q){const {x,y}=q.P;q.rx=new Float32Array(N);q.ry=new Float32Array(N);for(let i=0;i<N;i++){const a=Math.max(0,i-3),b=Math.min(N-1,i+3),dx=x[b]-x[a],dy=y[b]-y[a],d=Math.hypot(dx,dy)||1;q.rx[i]=dy/d;q.ry[i]=-dx/d;cx[i]+=(x[i]-q.pl[i]*q.rx[i])/Q.length;cy[i]+=(y[i]-q.pl[i]*q.ry[i])/Q.length;}}
  const n=Math.floor((N-1)/LN_H),h=(N-1)/n;const ring=(a,w)=>{const r=new Float64Array(N);let s=0;const H=w>>1;for(let i=-H;i<=H;i++)s+=a[W(i)];for(let i=0;i<N;i++){r[i]=s/(2*H+1);s+=a[W(i+H+1)]-a[W(i-H)];}return r;};
  const sx=ring(ring(cx,25),17),sy=ring(ring(cy,25),17),T={id:ref.i,n,h,len:g.len,o,x:new Float64Array(n),y:new Float64Array(n),nx:new Float64Array(n),ny:new Float64Array(n),R:new Float64Array(n),L:new Float64Array(n)};
  for(let i=0;i<n;i++){const a=i*h,k=Math.min(N-2,Math.floor(a)),f=a-k;T.x[i]=sx[k]+(sx[k+1]-sx[k])*f;T.y[i]=sy[k]+(sy[k+1]-sy[k])*f;}
  for(let i=0;i<n;i++){const a=(i+n-1)%n,b=(i+1)%n,dx=T.x[b]-T.x[a],dy=T.y[b]-T.y[a],d=Math.hypot(dx,dy)||1;T.nx[i]=-dy/d;T.ny[i]=dx/d;}
  // the two edges, measured from the frame: each lap tells the edge of the side it is on
  Q.forEach(q=>{q.o=lnPos(T,q.z);});const er=new Float64Array(n).fill(NaN),el=new Float64Array(n).fill(NaN);
  for(let j=0;j<n;j++){const r=[],l=[];for(const q of Q){const i=Math.max(0,Math.min(N-1,Math.round(q.o.i[j]))),te=q.te[i],pl=q.pl[i];if(!(Math.abs(te)>1&&Math.abs(te)<30))continue;
      const e=q.o.p[j]+(te-pl)*-(q.rx[i]*T.nx[j]+q.ry[i]*T.ny[j]);(te>0?r:l).push(te>0?e:-e);}if(r.length)er[j]=median(r);if(l.length)el[j]=median(l);}
  // a side nobody drove on: between the two known points, or as wide as the other side when they are far
  const fill=(a,b)=>{const w=new Float64Array(n);for(let i=0;i<n;i++){if(Number.isFinite(a[i])){w[i]=a[i];continue;}let p=1,q=1;while(p<n&&!Number.isFinite(a[(i-p+n)%n]))p++;while(q<n&&!Number.isFinite(a[(i+q)%n]))q++;
      w[i]=p>=n||(Math.min(p,q)*h>40&&Number.isFinite(b[i]))?b[i]:(a[(i-p+n)%n]*q+a[(i+q)%n]*p)/(p+q);}return w;};
  const fr=fill(er,el),fl=fill(el,er);if(!fr.every(Number.isFinite)||!fl.every(Number.isFinite))return null;const sm=a=>{const r=new Float64Array(n);for(let i=0;i<n;i++){let s=0;for(let q=-2;q<=2;q++)s+=a[(i+q+n)%n];r[i]=s/5;}return r;};
  const far=a=>{const o=new Uint8Array(n);const m=Math.round(40/h);for(let i=0;i<n;i++){let ok=0;for(let q=-m;q<=m&&!ok;q++)if(Number.isFinite(a[(i+q+n)%n]))ok=1;o[i]=ok?0:1;}return o;},xr=far(er),xl=far(el);
  T.wr=sm(fr);T.wl=sm(fl);T.ur=new Float64Array(n);T.ul=new Float64Array(n);for(let j=0;j<n;j++){// how far each side was used; with six laps or more the widest one does not count: a single mistake is not a line
    const u=[];for(const q of Q){if(q.l.invalid)continue;const v=[-1,0,1].map(z=>q.o.p[(j+z+n)%n]);u.push([Math.max(...v),-Math.min(...v)]);}const w=u.length>5?1:0,ur=u.length?u.map(z=>z[0]).sort((a,b)=>b-a)[w]:-99,ul=u.length?u.map(z=>z[1]).sort((a,b)=>b-a)[w]:-99;
    T.ur[j]=ur;T.ul[j]=ul;
    // a kerb used on valid laps counts, up to 1.2 m over the limit
    T.R[j]=Math.max(T.wr[j]-LN_HALF,Math.min(ur,T.wr[j]+0.2));T.L[j]=Math.max(T.wl[j]-LN_HALF,Math.min(ul,T.wl[j]+0.2));if(xr[j])T.R[j]=Math.min(T.R[j],ur+2);if(xl[j])T.L[j]=Math.min(T.L[j],ul+2);if(T.R[j]+T.L[j]<1){const m=(T.R[j]-T.L[j])/2;T.R[j]=m+0.5;T.L[j]=0.5-m;}}
  return T;}
// curvature (1/m, + = left) and length of each step of the path with offsets p
function lnGeo(T,p){const n=T.n,x=new Float64Array(n),y=new Float64Array(n),k=new Float64Array(n),ds=new Float64Array(n);for(let i=0;i<n;i++){x[i]=T.x[i]-p[i]*T.nx[i];y[i]=T.y[i]-p[i]*T.ny[i];}
  for(let i=0;i<n;i++){const b=(i+1)%n;ds[i]=Math.hypot(x[b]-x[i],y[b]-y[i]);}
  for(let i=0;i<n;i++){const a=(i+n-1)%n,b=(i+1)%n,ax=x[i]-x[a],ay=y[i]-y[a],bx=x[b]-x[i],by=y[b]-y[i],cx=x[b]-x[a],cy=y[b]-y[a];k[i]=2*(ax*by-ay*bx)/((ds[a]*ds[i]*Math.hypot(cx,cy))||1);}
  const s=new Float64Array(n);for(let i=0;i<n;i++)s[i]=(k[(i+n-1)%n]+2*k[i]+k[(i+1)%n])/4;return {x,y,k:s,ds};}
// least curvature inside the limits: a quadratic problem with bounds, solved by splitting. p0 = where to start
function lnSolve(T,p0,it=140){const n=T.n,ext=Math.min(n>>1,120),M=n+2*ext,ix=i=>((i-ext)%n+n)%n;let p=p0?Float64Array.from(p0):new Float64Array(n);let hs=null;
  for(let round=0;round<2;round++){const g=lnGeo(T,p);hs=g.ds;
    const d0=new Float64Array(M).fill(1e-9),d1=new Float64Array(M),d2=new Float64Array(M),q=new Float64Array(M);
    for(let i=1;i<M-1;i++){const a=ix(i-1),b=ix(i),c=ix(i+1),h=(hs[a]+hs[b])/2||T.h,W=Math.pow(T.h/h,3);const cxx=T.x[c]-2*T.x[b]+T.x[a],cyy=T.y[c]-2*T.y[b]+T.y[a];
      const A=[-T.nx[a],2*T.nx[b],-T.nx[c]],B=[-T.ny[a],2*T.ny[b],-T.ny[c]];const v=[i-1,i,i+1];
      for(let s=0;s<3;s++){q[v[s]]+=W*(A[s]*cxx+B[s]*cyy);d0[v[s]]+=W*(A[s]*A[s]+B[s]*B[s]);}
      d1[i-1]+=W*(A[0]*A[1]+B[0]*B[1]);d1[i]+=W*(A[1]*A[2]+B[1]*B[2]);d2[i-1]+=W*(A[0]*A[2]+B[0]*B[2]);}
    // splitting: a banded solve, then the limits, again and again; rho follows the two residuals
    const x=new Float64Array(M),z=new Float64Array(M),u=new Float64Array(M),r=new Float64Array(M);for(let i=0;i<M;i++)z[i]=p[ix(i)];let rho=0.02,F=null;
    const fac=()=>{const D=new Float64Array(M),l1=new Float64Array(M),l2=new Float64Array(M);for(let i=0;i<M;i++){let d=d0[i]+rho;if(i>0)d-=l1[i-1]*l1[i-1]*D[i-1];if(i>1)d-=l2[i-2]*l2[i-2]*D[i-2];D[i]=d;l1[i]=(d1[i]-(i>0?l2[i-1]*l1[i-1]*D[i-1]:0))/d;l2[i]=d2[i]/d;}return {D,l1,l2};};
    F=fac();for(let t=0;t<it;t++){for(let i=0;i<M;i++)r[i]=rho*(z[i]-u[i])-q[i];
      for(let i=0;i<M;i++){if(i>0)r[i]-=F.l1[i-1]*r[i-1];if(i>1)r[i]-=F.l2[i-2]*r[i-2];}for(let i=0;i<M;i++)x[i]=r[i]/F.D[i];for(let i=M-2;i>=0;i--){x[i]-=F.l1[i]*x[i+1];if(i<M-2)x[i]-=F.l2[i]*x[i+2];}
      let rp=0,rd=0;for(let i=0;i<M;i++){const j=ix(i),nz=Math.max(-T.L[j],Math.min(T.R[j],x[i]+u[i]));rd+=(nz-z[i])**2;z[i]=nz;const e=x[i]-nz;u[i]+=e;rp+=e*e;}
      if(rp<1e-4*M*0.01&&rd<1e-4*M*0.01)break;if(t%12===11){const a=Math.sqrt(rp),b=Math.sqrt(rd);const f=a>8*b?3:b>8*a?1/3:1;if(f!==1){rho*=f;for(let i=0;i<M;i++)u[i]/=f;F=fac();}}}
    p=new Float64Array(n);for(let i=0;i<n;i++)p[i]=z[i+ext];}
  return p;}
// what the car does, by speed: v² × curvature on the driver's own lines, and the change of speed. a(v) = a0 + a1·v²
function lnGrip(S,laps,T){const B=[...Array(18)].map(()=>({y:[],b:[],a:[]}));for(const l of laps.slice(0,8)){const o=lnPos(T,lapGrid(S,l,1,T.len));if(!o)continue;const G=lnGeo(T,o.p);
    for(let i=0;i<T.n-3;i++){const s=o.v[i]/3.6,b=B[Math.min(17,Math.floor(o.v[i]/20))];b.y.push(s*s*Math.abs(G.k[i]));const s2=o.v[i+3]/3.6,ax=(s2*s2-s*s)/(2*(G.ds[i]+G.ds[i+1]+G.ds[i+2]));if(ax<0)b.b.push(-ax);else b.a.push(ax);}}
  const fit=(k,q,lo,hi)=>{const P=[];B.forEach((b,i)=>{if(b[k].length>=25)P.push([((i*20+10)/3.6)**2,pct(b[k],q),b[k].length]);});return P;};
  const y=fit('y',0.97),b=fit('b',0.93),a=fit('a',0.93);if(!y.length||!b.length||!a.length)return null;
  // sideways: only the speeds where the car really turned; a line through the best ones
  const top=Math.max(...y.map(r=>r[1])),U=y.filter(r=>r[1]>0.45*top);const lin=P=>{if(P.length<2)return [P[0][1],0];const m=P.length,sx=P.reduce((s,r)=>s+r[0],0)/m,sy=P.reduce((s,r)=>s+r[1],0)/m;let n=0,d=0;P.forEach(r=>{n+=(r[0]-sx)*(r[1]-sy);d+=(r[0]-sx)**2;});const k=Math.max(0,Math.min(0.006,d?n/d:0));return [sy-k*sx,k];};
  const [y0,y1]=lin(U),[b0,b1]=lin(b.filter(r=>r[1]>0.35*Math.max(...b.map(z=>z[1]))));const at=(P,v2)=>{if(v2<=P[0][0])return P[0][1];for(let i=1;i<P.length;i++)if(v2<=P[i][0]){const f=(v2-P[i-1][0])/(P[i][0]-P[i-1][0]);return P[i-1][1]+f*(P[i][1]-P[i-1][1]);}return Math.max(0.05,P[P.length-1][1]*0.5);};
  let vt=0;B.forEach((q,i)=>{if(q.y.length>5)vt=i*20+20;});return {y0:Math.max(6,y0),y1,b0:Math.max(6,b0),b1,acc:v2=>at(a,v2),vmax:vt/3.6};}
// quasi-steady speed on a path: corner limit, then forward with the engine, backward with the brakes
function lnSpeed(G,E,mu){const n=G.k.length,lim=new Float64Array(n),v=new Float64Array(n);for(let i=0;i<n;i++){const m=mu?mu[i]:1,k=Math.abs(G.k[i]),d=k-E.y1*m;lim[i]=Math.min(E.vmax,d>1e-6?Math.sqrt(E.y0*m/d):E.vmax);}
  const left=(i,s)=>{const m=mu?mu[i]:1,r=s*s*Math.abs(G.k[i])/((E.y0+E.y1*s*s)*m);return Math.sqrt(Math.max(0.01,1-Math.min(1,r*r)));};
  // forward: the engine, or what the tyres have left after the corner, whichever is less
  v.set(lim);let st=0;for(let i=1;i<n;i++)if(lim[i]<lim[st])st=i;
  for(let q=0;q<n;q++){const i=(st+q)%n,j=(i+1)%n,s=v[i];v[j]=Math.min(v[j],Math.sqrt(s*s+2*Math.min(E.acc(s*s),0.8*(E.b0+E.b1*s*s)*left(i,s))*G.ds[i]));}
  for(let q=0;q<n;q++){const j=(st-q+2*n)%n,i=(j-1+n)%n,s=v[j];v[i]=Math.min(v[i],Math.sqrt(s*s+2*(E.b0+E.b1*s*s)*left(j,s)*G.ds[i]));}
  const t=new Float64Array(n+1);for(let i=0;i<n;i++)t[i+1]=t[i]+2*G.ds[i]/(v[i]+v[(i+1)%n]);return {v,t,time:t[n]};}
// Least time: starting from a line, small sideways moves (smooth bumps 24 to 72 m long, first 80 cm and then down to 10)
// are kept only when the whole lap gets quicker. Only the piece of lap that a move changes is worked out again.
// A generator, so that the page can do it a little at a time (lnRun does it in one go).
function* lnTune(T,E,mu,p0,{amp=[0.8,0.4,0.2,0.1],wid=[72,40,24],turns=4}={}){const n=T.n,W=i=>i<0?i+n:i>=n?i-n:i,A=()=>new Float64Array(n);const p=A(),X=A(),Y=A(),D=A(),Q=A(),K=A(),M=A(),F=A(),V=A();for(let i=0;i<n;i++)p[i]=Math.max(-T.L[i],Math.min(T.R[i],p0[i]));
  // geometry and corner limit again from node a to b (positions changed there)
  const geo=(a,b)=>{for(let u=a;u<=b;u++){const i=W(u);X[i]=T.x[i]-p[i]*T.nx[i];Y[i]=T.y[i]-p[i]*T.ny[i];}for(let u=a-1;u<=b;u++){const i=W(u),j=W(u+1);D[i]=Math.hypot(X[j]-X[i],Y[j]-Y[i]);}
    for(let u=a-1;u<=b+1;u++){const h=W(u-1),i=W(u),j=W(u+1),ax=X[i]-X[h],ay=Y[i]-Y[h],bx=X[j]-X[i],by=Y[j]-Y[i];Q[i]=2*(ax*by-ay*bx)/((D[h]*D[i]*Math.hypot(ax+bx,ay+by))||1);}
    for(let u=a-2;u<=b+2;u++){const i=W(u),k=Math.abs(Q[W(u-1)]+2*Q[i]+Q[W(u+1)])/4,d=k-E.y1*mu[i];K[i]=k;M[i]=Math.min(E.vmax,d>1e-6?Math.sqrt(E.y0*mu[i]/d):E.vmax);}};
  const left=(i,q)=>{const r=q*K[i]/((E.y0+E.y1*q)*mu[i]);return r>=0.995?0.1:Math.sqrt(1-r*r);},fw=(i,s)=>{const q=s*s;return Math.sqrt(q+2*Math.min(E.acc(q),0.8*(E.b0+E.b1*q)*left(i,q))*D[i]);},bw=(j,i,s)=>{const q=s*s;return Math.sqrt(q+2*(E.b0+E.b1*q)*left(j,q)*D[i]);};
  for(let a=0;a<n;a+=60)geo(a+3,Math.min(n+2,a+62));{let st=0;for(let i=1;i<n;i++)if(M[i]<M[st])st=i;F.set(M);for(let q=0;q<n;q++){const i=(st+q)%n,j=W(i+1);F[j]=Math.min(F[j],fw(i,F[i]));}V.set(F);for(let q=0;q<n;q++){const j=W(st-q),i=W(j-1);V[i]=Math.min(V[i],bw(j,i,V[j]));}}
  const S=[X,Y,D,Q,K,M],sv=S.map(()=>new Float64Array(120)),pv=new Float64Array(120),fo=new Float64Array(n+4),vo=new Float64Array(n+4);
  // one move: returns the time it gains, and leaves it in place only when it gains
  const move=(c,w,s)=>{const a=c-w+1,b=c+w-1,a2=a-2,b2=b+2;let any=false;for(let u=a;u<=b;u++){const i=W(u);pv[u-a]=p[i];const z=Math.max(-T.L[i],Math.min(T.R[i],p[i]+s*(0.5+0.5*Math.cos(Math.PI*(u-c)/w))));if(z!==p[i])any=true;p[i]=z;}
    if(!any)return 0;for(let q=0;q<6;q++)for(let u=a2;u<=b2;u++)sv[q][u-a2]=S[q][W(u)];geo(a,b);
    let e=a2;for(;e<a2+n-1;e++){const i=W(W(e)),h=W(i-1),f=Math.min(M[i],fw(h,F[h]));if(e>b2&&Math.abs(f-F[i])<1e-7)break;fo[e-a2]=F[i];F[i]=f;}
    let o=0,t=0,z=e-1,nv=V[W(W(e))],ov=nv;const lo=e-n+2;for(;z>lo;z--){let i=z;while(i<0)i+=n;while(i>=n)i-=n;const j=W(i+1),v=Math.min(F[i],bw(j,i,V[j]));if(z<a2-1&&Math.abs(v-V[i])<1e-7)break;vo[e-1-z]=V[i];const d=z>=a2&&z<=b2?sv[2][z-a2]:D[i];o+=2*d/(V[i]+ov);ov=V[i];V[i]=v;t+=2*D[i]/(v+nv);nv=v;}
    {let i=z;while(i<0)i+=n;while(i>=n)i-=n;o+=2*D[i]/(V[i]+ov);t+=2*D[i]/(V[i]+nv);}
    if(o-t>1e-4)return o-t;
    for(let u=a;u<=b;u++)p[W(u)]=pv[u-a];for(let q=0;q<6;q++)for(let u=a2;u<=b2;u++)S[q][W(u)]=sv[q][u-a2];for(let u=a2;u<e;u++){let i=u;while(i<0)i+=n;while(i>=n)i-=n;F[i]=fo[u-a2];}for(let u=z+1;u<e;u++){let i=u;while(i<0)i+=n;while(i>=n)i-=n;V[i]=vo[e-1-u];}return 0;};
  let clk=1,cnt=0;const chg=new Int32Array(n).fill(1);for(const am of amp){const seen=wid.map(()=>new Int32Array(n));for(let r=0;r<turns;r++){let won=0;for(let k=0;k<wid.length;k++){const w=Math.max(3,Math.round(wid[k]/2/T.h)),st=Math.max(2,w>>1);for(let c=0;c<n;c+=st){if(seen[k][c]>=chg[c])continue;
          const g=move(c,w,am)||move(c,w,-am);clk++;seen[k][c]=clk;if(g){won+=g;for(let q=-w-12;q<=w+12;q++)chg[W(c+q)]=clk+1;}if(++cnt%150===0)yield cnt;}}if(won<0.002)break;}}
  return p;}
function lnRun(g){let r;while(!(r=g.next()).done);return r.value;}
// time spent between two nodes of the lap (b may be past the line)
const lnDt=(V,n,a,b)=>{const at=i=>V.t[((i%n)+n)%n]+Math.floor(i/n)*V.time;return at(b)-at(a);};
// corners of the reference lap in nodes, with the window that belongs to each (middle of the straight before → after)
function lnCorners(g,T){const C=enSegs(g).corners;const nd=i=>Math.max(0,Math.min(T.n-1,Math.round(i/T.h)));const o=C.map(c=>({k:c.k,cls:c.cls,dApex:c.dApex,a:nd(c.B[0]),ap:nd(c.apex),b:nd(c.B[8])}));
  o.forEach((c,i)=>{const p=o[(i+o.length-1)%o.length],q=o[(i+1)%o.length];c.w0=i?Math.round((p.b+c.a)/2):Math.round((p.b-T.n+c.a)/2);c.w1=i<o.length-1?Math.round((c.b+q.a)/2):Math.round((c.b+q.a+T.n)/2);});return o;}
// the whole job, a little at a time (yield); the result is kept with the session
const lnKey=(laps,ref)=>'ln:'+ref.i+':'+laps.map(l=>l.i).join(',');
function* lnWork(S,laps,ref){const key=lnKey(laps,ref);if(S.cache.has(key))return S.cache.get(key);const no=why=>{const r={ok:false,why};S.cache.set(key,r);return r;};
  const g=lapGrid(S,ref,1);if(!g.get('Path Lateral')||!g.get('Track Edge'))return no('nel file mancano la posizione in pista (Path Lateral) e il bordo (Track Edge)');if(!g.get('GPS Latitude'))return no('nel file manca la posizione GPS');
  const T=lnTrack(S,laps,ref);yield 0;if(!T)return no('il giro di riferimento non si chiude: serve un giro completo');const E=lnGrip(S,laps,T),C=lnCorners(g,T);if(!E||!C.length)return no('troppo pochi dati per misurare il grip dell’auto');
  // grip of each corner: the model on the driver's best lap must give the minimum speeds that lap really had
  const pos=lnPos(T,g),own=pos.p,Go=lnGeo(T,own),f=C.map(()=>1);
  // … and nowhere less grip than the driver already used
  const us=own.map((_,j)=>{const v=pos.v[j]/3.6;return Math.abs(Go.k[j])*v*v/(E.y0+E.y1*v*v);}),use=us.map((_,j)=>{let a=0;for(let q=-3;q<=3;q++)a+=us[(j+q+T.n)%T.n];return Math.min(1.6,a/7);});
  const mk=()=>{const m=new Float64Array(T.n).fill(1);C.forEach((c,i)=>{const nx=C[(i+1)%C.length],e=i<C.length-1?nx.a:nx.a+T.n;for(let j=c.a;j<=e;j++){const t=j<=c.b?0:(j-c.b)/Math.max(1,e-c.b);m[j%T.n]=Math.max(use[j%T.n],f[i]+(f[(i+1)%C.length]-f[i])*t);}});return m;};
  const lo=(v,c)=>{let m=1e9;for(let j=c.a;j<=c.b;j++)m=Math.min(m,v[j%T.n]);return m;};let mu=mk();const vm=C.map(c=>lo(pos.v,c)/3.6);
  for(let r=0;r<4;r++){const V=lnSpeed(Go,E,mu);C.forEach((c,i)=>{f[i]=Math.max(0.55,Math.min(1.7,f[i]*Math.pow(vm[i]/lo(V.v,c),1.7)));});mu=mk();}
  const O=lnSpeed(Go,E,mu),sp=q=>lnSpeed(lnGeo(T,q),E,mu);yield 0;const p0=lnSolve(T,own);yield 0;let p=yield* lnTune(T,E,mu,p0),V=sp(p);
  // where the driver's own line is still quicker, start again from that
  const bad=C.filter(c=>lnDt(O,T.n,c.w0,c.w1)<lnDt(V,T.n,c.w0,c.w1)-0.02);if(bad.length){const q=Float64Array.from(p);for(const c of bad)for(let j=c.w0;j<=c.w1;j++){const i=((j%T.n)+T.n)%T.n,z=Math.min(1,(j-c.w0)/12,(c.w1-j)/12);q[i]+=(own[i]-q[i])*z;}
    const p2=yield* lnTune(T,E,mu,q),V2=sp(p2);if(V2.time<V.time){p=p2;V=V2;}}
  const r={ok:true,T,E,mu,C,p,V,G:lnGeo(T,p),own:O,real:ref.time,ref};S.cache.set(key,r);return r;}
function lnIdeal(S,laps,ref){return lnRun(lnWork(S,laps,ref));}
// one lap against the ideal line. For every corner: how far out it is where the corner starts, at the apex and at the exit
// (o = distance towards the outside of the corner), where its apex is, the radius, and the seconds the line costs
function lnCompare(R,g){const T=R.T,n=T.n,o=lnPos(T,g);if(!o)return null;const p=o.p,G=lnGeo(T,p),V=lnSpeed(G,R.E,R.mu),W=i=>((i%n)+n)%n;
  const cs=R.C.map(c=>{let pk=c.ap;for(let j=c.a;j<=c.b;j++)if(Math.abs(R.G.k[j])>Math.abs(R.G.k[pk]))pk=j;const sg=Math.sign(R.G.k[pk])||1,km=Math.abs(R.G.k[pk]);let a=pk,b=pk;while(a>c.w0&&sg*R.G.k[W(a-1)]>0.25*km)a--;while(b<c.w1&&sg*R.G.k[W(b+1)]>0.25*km)b++;
    const inn=(q,u,v)=>{let m=u;for(let j=u;j<=v;j++)if(sg*q[W(j)]<sg*q[W(m)]-0.02)m=j;return m;};const r=Math.round(50/T.h),ia=inn(R.p,Math.max(a,pk-r),Math.min(b,pk+r)),da=inn(p,Math.max(a,ia-r),Math.min(b,ia+r));let kd=0;for(let j=a;j<=b;j++)kd=Math.max(kd,sg*G.k[W(j)]);const d=j=>sg*(p[W(j)]-R.p[W(j)]);let fr=0,vm=1e9;for(let j=a;j<=b;j++){const i=W(j);fr=Math.max(fr,R.p[i]-T.ur[i],-R.p[i]-T.ul[i]);vm=Math.min(vm,o.v[i]);}
    return {k:c.k,cls:c.cls,dApex:c.dApex,sg,a,b,ia,da,fresh:fr,vMin:vm,entry:d(a),apex:sg*(p[W(da)]-R.p[W(ia)]),exit:d(b),shift:(da-ia)*T.h,rad:kd>0?1/kd:NaN,radI:1/km,cost:lnDt(V,n,c.w0,c.w1)-lnDt(R.V,n,c.w0,c.w1),vI:Math.min(...Array.from({length:b-a+1},(_,j)=>R.V.v[W(a+j)]))*3.6,vD:Math.min(...Array.from({length:b-a+1},(_,j)=>V.v[W(a+j)]))*3.6};});
  return {o,p,G,V,cs,cost:V.time-R.V.time};}
// The driver's own evidence, by the stopwatch. For each corner: the fastest third of the passes against the slowest third,
// at the same three points. For the session: on the laps where the line looked worse, was the corner really slower?
// r = how closely the two go together (each corner against its own average), b = real seconds for each estimated one.
function lnPasses(S,laps,R){const T=R.T,Q=laps.map(l=>{const g=lapGrid(S,l,1,T.len);return {l,o:lnPos(T,g),X:lnCompare(R,g)};}).filter(q=>q.X);if(Q.length<6)return null;let xx=0,yy=0,xy=0,n=0;
  const rows=R.C.map((c,i)=>{const e=Math.min(T.n-1,c.w1),L=Q.map(q=>({x:q.X.cs[i],t:q.o.t[e]-q.o.t[Math.max(0,c.w0)]}));const mt=median(L.map(z=>z.t)),mc=median(L.map(z=>z.x.cost)),U=L.filter(z=>z.t-mt<1.2&&Math.abs(z.x.cost-mc)<1.2);if(U.length<6)return null;
    const at=U.reduce((s,z)=>s+z.t,0)/U.length,ac=U.reduce((s,z)=>s+z.x.cost,0)/U.length;U.forEach(z=>{xx+=(z.x.cost-ac)**2;yy+=(z.t-at)**2;xy+=(z.x.cost-ac)*(z.t-at);n++;});
    U.sort((a,b)=>a.t-b.t);const k=Math.max(3,Math.round(U.length/3)),A=U.slice(0,k),B=U.slice(-k),md=f=>median(A.map(z=>z.x[f]))-median(B.map(z=>z.x[f]));
    return {k:c.k,n:U.length,m:k,dt:median(B.map(z=>z.t))-median(A.map(z=>z.t)),entry:md('entry'),apex:md('apex'),exit:md('exit'),shift:md('shift')};});
  return {rows,laps:Q.length,n,r:xx&&yy?xy/Math.sqrt(xx*yy):NaN,b:xx?xy/xx:NaN};}
