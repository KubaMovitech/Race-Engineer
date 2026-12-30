// ================= TELEMETRIA: the engineering workstation =================
// One screen to compare two laps: a big track map with the real track edges (from Path Lateral / Track Edge), the two
// racing lines coloured by delta, speed, inputs or gear, brake and throttle points, a ghost replay; stacked traces of any
// of the ~245 channels; an inspector with every value under the cursor; corner by corner analysis; G-G diagram.
// A = the lap you study (cyan), B = the reference (orange). Everything is on A's distance grid (1 m).

const TW={};   // selected laps, prepared data, map, traces, cursor
const TW_BARH=56;   // the replay bar covers the bottom of the map: the track is fitted above it

// ---------- channel catalogue: label, unit, decimals, conversion ----------
const R2D=180/Math.PI;
const TWC={
  'Ground Speed':['Velocità','km/h',0],'Throttle Pos':['Gas','%',0],'Brake Pos':['Freno','%',0],'Steering':['Sterzo','%',0],'Gear':['Marcia','',0],'Engine RPM':['Giri motore','rpm',0],
  'G Force Lat':['G laterale','g',2],'G Force Long':['G longitudinale','g',2],'G Force Vert':['G verticale','g',2],'Path Lateral':['Posizione dal centro','m',2],'Track Edge':['Bordo pista','m',1],
  'Steering Shaft Torque':['Coppia piantone','Nm',0],'FFB Output':['Force feedback','%',0],'Brake Bias Rear':['Ripartizione post.','%',1],'Fuel Level':['Carburante','L',2],'Battery Charge Level':['Batteria','%',1],
  'Engine Torque':['Coppia motore','Nm',0],'Motor Torque':['Coppia elettrico','Nm',0],'Motor RPM':['Giri elettrico','rpm',0],'Motor State':['Stato elettrico','',0],'Eng Water Temp':['Acqua','°C',1],'Eng Oil Temp':['Olio','°C',1],
  'Front 3rd Pos':['3° elemento ant.','mm',1],'Rear 3rd Pos':['3° elemento post.','mm',1],'Body Pitch':['Beccheggio','°',2,R2D],'Body Roll':['Rollio','°',2,R2D],'Local Rotation Y':['Imbardata','°/s',1,R2D],
  'Delta Best':['Delta best (gioco)','s',3],'Lap Distance':['Distanza giro','m',0],'Turbo Boost Pressure':['Turbo','kPa',0],
  '@delta':['Delta B − A','s',3],'@power':['Potenza totale','kW',0],'@gsum':['G combinato','g',2],'@speedD':['Velocità B − A','km/h',1]};
const TWW={'Tyre Temp # Inner':['Superficie interno','°C',0],'Tyre Temp # Centre':['Superficie centro','°C',0],'Tyre Temp # Outer':['Superficie esterno','°C',0],'Tyre Carcass Temp #':['Carcassa','°C',1],
  'Tyre Pressure #':['Pressione','kPa',1],'Tyre Load #':['Carico','kN',2,0.001],'Grip Fract #':['Aderenza rimasta','%',0],'Brake Temp #':['Freno','°C',0],'Brake Pressure #':['Pressione freno','%',1],
  'Ride Height #':['Altezza','mm',1],'Susp Pos #':['Sospensione','mm',1],'Susp Force #':['Forza sosp.','kN',2,0.001],'Tyre Wear #':['Usura','%',2],'Wheel Rot Speed #':['Giri ruota','rad/s',0],
  'Lat Patch Vel #':['Scivolamento lat.','m/s',2],'Long Patch Vel #':['Scivolamento long.','m/s',2],'Camber #':['Camber','°',2,R2D],'Toe #':['Convergenza','°',2,R2D],'Lat Force #':['Forza lat.','kN',2,0.001],
  'Long Force #':['Forza long.','kN',2,0.001],'Vertical Tyre Deflection #':['Schiacciamento','mm',1],'Surface Type #':['Fondo','',0]};
const TW4=['FL','FR','RL','RR'],TW4C=['#4FC3F7','#F06292','#AED581','#FFB74D'];
const TWM=new Map();
function twMeta(name){if(TWC[name])return TWC[name];let m=TWM.get(name);if(!m)TWM.set(name,m=twMetaFind(name));return m;}
function twMetaFind(name){for(const k in TWW){const re=new RegExp('^'+k.replace('#','(FL|FR|RL|RR)')+'$');const m=re.exec(name);if(m){const w=TWW[k];return [w[0]+' '+m[1],w[1],w[2],w[3]];}}return [name,'',2];}
// factor to the units shown; angles: parseLD already brings radians to degrees from the file's unit (see chq.js)
function twK(S,name){const k=twMeta(name)[3];if(k===R2D){const u=S.ch[name]?.u;if(u!=='rad'&&u!=='rad/s')return 1;}return k||1;}
function twArr(g,name){const key='tw:'+name;if(g._c[key])return g._c[key];let o=null;const n=g.n;
  if(name==='@power'){const E=g.get('Engine Torque'),R=g.get('Engine RPM'),M=g.get('Motor Torque'),MR=g.get('Motor RPM');if(E&&R){o=new Float32Array(n);for(let i=0;i<n;i++)o[i]=(E[i]*R[i]+(M&&MR?M[i]*MR[i]:0))*Math.PI/30/1000;}}
  else if(name==='@gsum'){const a=g.get('G Force Lat'),b=g.get('G Force Long');if(a&&b){o=new Float32Array(n);for(let i=0;i<n;i++)o[i]=Math.hypot(a[i],b[i]);}}
  else{const a=g.get(name);if(a){const k=twK(g.S,name);
    if(k!==1){o=new Float32Array(n);for(let i=0;i<n;i++)o[i]=a[i]*k;}else o=a;}}
  g._c[key]=o;return o;}
// Telemetria writes numbers one way: decimal comma, and differences always with their sign (twSg)
const twFmt=(v,d)=>Number.isFinite(v)?v.toFixed(d).replace('.',',').replace('-','−'):'—';
const twSg=(v,d)=>!Number.isFinite(v)?'—':(+v.toFixed(d)>0?'+':+v.toFixed(d)<0?'−':'±')+twFmt(Math.abs(v),d);
const twTm=s=>fmtLap(s).replace('.',',');

// ---------- presets of trace panels ----------
// «4:name #» = the four wheels together
const TW_PRE={
  pil:['@delta','Ground Speed','Throttle Pos','Brake Pos','Steering','Gear','Engine RPM','G Force Lat','G Force Long','Path Lateral'],
  gom:['@delta','Ground Speed','4:Tyre Temp # Centre','4:Tyre Pressure #','4:Grip Fract #','4:Tyre Load #','4:Lat Patch Vel #'],
  tel:['@delta','Ground Speed','4:Susp Pos #','4:Damper Vel #','4:Susp Force #','Front 3rd Pos','Rear 3rd Pos','Body Pitch','Body Roll','Local Rotation Y'],
  aer:['@delta','Ground Speed','4:Ride Height #','Front Downforce','Rear Downforce','Drag','G Force Lat','Body Pitch'],
  fre:['@delta','Ground Speed','Brake Pos','4:Brake Pressure #','4:Brake Temp #','4:Long Patch Vel #','G Force Long'],
  mot:['@delta','Ground Speed','Engine RPM','Gear','@power','Motor Torque','Battery Charge Level','Virtual Energy','Fuel Level','Throttle Pos']};
const TW_PREL={pil:'Pilota',gom:'Gomme',fre:'Freni',tel:'Sospensioni',aer:'Aerodinamica',mot:'Motore ed energia'};

// ---------- data for the two laps ----------
function twSessions(){return lds().filter(S=>!S.sample&&S.laps.some(l=>l.complete));}
// sector times of a lap: one implementation, in engine.js
const twLapSectors=(S,lap)=>enLapSectors(S,lap);
function twXY(g,o){const la=g.get('GPS Latitude'),lo=g.get('GPS Longitude');if(!la||!lo)return null;const c=Math.cos(o.lat*Math.PI/180);const n=g.n,x=new Float32Array(n),y=new Float32Array(n);
  for(let i=0;i<n;i++){x[i]=(lo[i]-o.lon)*c*111320;y[i]=(la[i]-o.lat)*110574;}return {x:smooth(x,5),y:smooth(y,5)};}
function twPrep(){const SA=TW.SA,SB=TW.SB;const lA=SA.laps.find(l=>l.i===TW.a),lB=SB&&SB.laps.find(l=>l.i===TW.b);
  const gA=lapGrid(SA,lA,1),gB=lB?lapGrid(SB,lB,1,gA.len):null;const n=gA.n;
  // 2.33: one validated frame for the two laps (geoAlign, srcmatch.js): files with different GPS origins are fitted, and
  // when they do not coincide B is not drawn on the map (the traces by distance stay)
  const G=typeof geoAlign==='function'?geoAlign(gA,gB):null;const o0=(()=>{const la=gA.get('GPS Latitude'),lo=gA.get('GPS Longitude');return {lat:la?la[0]:0,lon:lo?lo[0]:0};})();
  const A=G?G.A:twXY(gA,o0),B=G?(G.ok?G.B:null):(gB?twXY(gB,o0):null);
  // left normal of A's line, the track centre (Path Lateral > 0 = right of centre) and the two edges (Track Edge = edge on the car's side)
  let L=null,Rr=null,nx=null,ny=null;if(A){nx=new Float32Array(n);ny=new Float32Array(n);for(let i=0;i<n;i++){const j0=Math.max(0,i-4),j1=Math.min(n-1,i+4);const dx=A.x[j1]-A.x[j0],dy=A.y[j1]-A.y[j0],d=Math.hypot(dx,dy)||1;nx[i]=-dy/d;ny[i]=dx/d;}
    const PL=gA.get('Path Lateral'),TE=gA.get('Track Edge');if(PL&&TE){const w=smooth(Float32Array.from(TE,Math.abs),15);const pl=smooth(PL,9);L={x:new Float32Array(n),y:new Float32Array(n)};Rr={x:new Float32Array(n),y:new Float32Array(n)};
      for(let i=0;i<n;i++){const cx=A.x[i]+pl[i]*nx[i],cy=A.y[i]+pl[i]*ny[i];const hw=Math.max(4,w[i]);L.x[i]=cx+hw*nx[i];L.y[i]=cy+hw*ny[i];Rr.x[i]=cx-hw*nx[i];Rr.y[i]=cy-hw*ny[i];}
      L.x=smooth(L.x,9);L.y=smooth(L.y,9);Rr.x=smooth(Rr.x,9);Rr.y=smooth(Rr.y,9);}}
  // 2.28, one rule in the whole app: A = reference (internal gB), B = your lap (internal gA), Delta = B − A, + = you lose
  const delta=gB?Float32Array.from(gA.t,(t,i)=>t-gB.t[i]):null;
  const sec=[];const cs=gA.get('Current Sector');if(cs)for(let i=30;i<n-30;i++)if(cs[i]!==cs[i-1])sec.push(i);
  const cA=detectCorners(gA),cB=gB?detectCorners(gB):[];const step=gA.d[1]-gA.d[0];
  const corners=cA.map(c=>{const b=cB.reduce((best,x)=>!best||Math.abs(x.dApex-c.dApex)<Math.abs(best.dApex-c.dApex)?x:best,null);const B=b&&Math.abs(b.dApex-c.dApex)<90?b:null;return {...c,B,dt:B&&gB?(gA.t[c.e]-gB.t[c.e])-(gA.t[c.s]-gB.t[c.s]):null};});
  // B's position at A's time (ghost) and the gap between the lines (signed: + = B to the left of A)
  let gap=null;if(A&&B){gap=new Float32Array(n);for(let i=0;i<n;i++){let bd=Infinity,bj=i;for(let j=Math.max(0,i-25);j<Math.min(n,i+26);j++){const d=(B.x[j]-A.x[i])**2+(B.y[j]-A.y[i])**2;if(d<bd){bd=d;bj=j;}}gap[i]=Math.sqrt(bd)*Math.sign((B.x[bj]-A.x[i])*nx[i]+(B.y[bj]-A.y[i])*ny[i]||1);}}
  gA._c['tw:@delta']=delta;if(gB){const sa=gA.get('Ground Speed'),sb=gB.get('Ground Speed');gA._c['tw:@speedD']=Float32Array.from(sa,(v,i)=>v-sb[i]);}
  return {gA,gB,lA,lB,n,A,B,L,R:Rr,nx,ny,delta,sec,corners,gap,step,geo:G};}

// ---------- the map ----------
class TWMap{
  constructor(cv,{onCursor}={}){this.cv=cv;this.onCursor=onCursor;this.vz={k:1,cx:0,cy:0};this.rot=0;this.cursor=null;this.drag=null;
    cv.addEventListener('wheel',e=>{e.preventDefault();const r=cv.getBoundingClientRect();this.zoomAt(e.clientX-r.left,e.clientY-r.top,e.deltaY<0?1.25:0.8);},{passive:false});
    cv.addEventListener('pointerdown',e=>{this.drag={x:e.clientX,y:e.clientY,moved:false};cv.setPointerCapture(e.pointerId);});
    cv.addEventListener('pointermove',e=>{const r=cv.getBoundingClientRect(),px=e.clientX-r.left,py=e.clientY-r.top;
      if(this.drag&&(e.buttons&1)){const dx=e.clientX-this.drag.x,dy=e.clientY-this.drag.y;if(Math.abs(dx)+Math.abs(dy)>3)this.drag.moved=true;// 2.33: the world point under the mouse stays under the mouse at every rotation (inverse transform of the two points)
        if(this.drag.moved){const [x0,y0]=this.unP(this.drag.x-r.left,this.drag.y-r.top),[x1,y1]=this.unP(px,py);this.vz.cx+=x0-x1;this.vz.cy+=y0-y1;this.drag.x=e.clientX;this.drag.y=e.clientY;this.draw();}return;}
      if(TW.lock)return;const i=this.nearest(px,py);if(i!=null&&this.onCursor)this.onCursor(i);});
    // a click on a corner number zooms on it; elsewhere it fixes the cursor (Esc or double click releases it)
    cv.addEventListener('pointerup',e=>{const r=cv.getBoundingClientRect();if(this.drag&&!this.drag.moved){const px=e.clientX-r.left,py=e.clientY-r.top,c=this.hitCorner(px,py);if(c)this.onCorner?.(c);else{const i=this.nearest(px,py);if(i!=null){TW.lock=true;this.onCursor?.(i);}}}this.drag=null;});
    cv.addEventListener('dblclick',()=>{TW.lock=false;this.reset();});new ResizeObserver(()=>this.draw()).observe(cv);}
  set(D,mode){this.D=D;this.mode=mode;if(!this.bb||this.bbKey!==D.gA.lap.i+'|'+D.n){const xs=[...(D.L?.x||D.A.x),...(D.R?.x||[])],ys=[...(D.L?.y||D.A.y),...(D.R?.y||[])];
      this.bb=[Math.min(...xs),Math.max(...xs),Math.min(...ys),Math.max(...ys)];this.bbKey=D.gA.lap.i+'|'+D.n;if(this.rotUser==null){this.vz={k:1,cx:0,cy:0};this.rot=0;const s0=this.s();this.rot=Math.PI/2;const s1=this.s();this.rot=s1>s0*1.08?Math.PI/2:0;}this.vz={k:1,cx:(this.bb[0]+this.bb[1])/2,cy:(this.bb[2]+this.bb[3])/2};}this.draw();}
  s(){const w=this.cv.clientWidth,h=this.cv.clientHeight,[x0,x1,y0,y1]=this.bb;const c=Math.cos(this.rot),sn=Math.sin(this.rot);const W=Math.abs((x1-x0)*c)+Math.abs((y1-y0)*sn),H=Math.abs((x1-x0)*sn)+Math.abs((y1-y0)*c);return Math.min((w-40)/W,(h-40-TW_BARH)/H)*this.vz.k;}
  P(x,y){const s=this.s(),c=Math.cos(this.rot),sn=Math.sin(this.rot);const dx=x-this.vz.cx,dy=y-this.vz.cy;return [this.cv.clientWidth/2+(dx*c-dy*sn)*s,(this.cv.clientHeight-TW_BARH)/2-(dx*sn+dy*c)*s];}
  unP(px,py){const s=this.s(),c=Math.cos(this.rot),sn=Math.sin(this.rot);const a=(px-this.cv.clientWidth/2)/s,b=-(py-(this.cv.clientHeight-TW_BARH)/2)/s;return [this.vz.cx+a*c+b*sn,this.vz.cy-a*sn+b*c];}
  zoomAt(px,py,f){const [wx,wy]=this.unP(px,py);const k=Math.max(1,Math.min(80,this.vz.k*f));if(k===1){this.reset();return;}this.vz.k=k;const [nx,ny]=this.unP(px,py);this.vz.cx+=wx-nx;this.vz.cy+=wy-ny;this.draw();}
  reset(){this.vz={k:1,cx:(this.bb[0]+this.bb[1])/2,cy:(this.bb[2]+this.bb[3])/2};this.draw();}
  rotate(){this.rot=(this.rot+Math.PI/2)%(2*Math.PI);this.rotUser=this.rot;this.draw();}
  fitRange(i0,i1){const D=this.D;if(!D)return;i0=Math.max(0,i0);i1=Math.min(D.n-1,i1);let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;const src=[D.A,D.L,D.R].filter(Boolean);
    for(const s of src)for(let i=i0;i<=i1;i+=2){x0=Math.min(x0,s.x[i]);x1=Math.max(x1,s.x[i]);y0=Math.min(y0,s.y[i]);y1=Math.max(y1,s.y[i]);}
    this.vz={k:1,cx:(x0+x1)/2,cy:(y0+y1)/2};const s1=this.s();const w=this.cv.clientWidth,h=this.cv.clientHeight-TW_BARH;const span=Math.max(x1-x0,y1-y0,60);this.vz.k=Math.max(1,Math.min(80,Math.min(w,h)*0.85/(span*s1)));this.draw();}
  nearest(px,py){const D=this.D;if(!D)return null;let best=null,bd=900;for(let i=0;i<D.n;i+=2){const [x,y]=this.P(D.A.x[i],D.A.y[i]);const d=(x-px)**2+(y-py)**2;if(d<bd){bd=d;best=i;}}return best;}
  hitCorner(px,py){return (this.lbl||[]).find(l=>Math.hypot(l.x-px,l.y-py)<13)?.c||null;}
  line(c,S,i0,i1,col,w,dash){c.beginPath();for(let i=i0;i<=i1;i++){const [x,y]=this.P(S.x[i],S.y[i]);i===i0?c.moveTo(x,y):c.lineTo(x,y);}c.strokeStyle=col;c.lineWidth=w;c.setLineDash(dash||[]);c.stroke();c.setLineDash([]);}
  colored(c,S,cols,w,dash){const n=cols.length;let i=0;while(i<n-1){const col=cols[i];let j=i+1;while(j<n-1&&cols[j]===col)j++;this.line(c,S,i,j,col,w,dash);i=j;}}
  draw(){const cv=this.cv,D=this.D;if(!D||!this.bb)return;const dpr=window.devicePixelRatio||1,w=cv.clientWidth,h=cv.clientHeight;if(!(w>0&&h>0)||!(this.s()>0))return;if(cv.width!==Math.round(w*dpr)||cv.height!==Math.round(h*dpr)){cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr);}const c=cv.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,w,h);
    const k=this.vz.k,lw=Math.max(2.6,Math.min(5,1.6*Math.sqrt(k)));const n=D.n;
    // grid with a 100 m scale
    const s=this.s();let gs=100;while(gs*s<60)gs*=2;while(gs*s>220&&gs>10)gs/=2;c.strokeStyle='rgba(255,255,255,.035)';c.lineWidth=1;const [ox,oy]=this.unP(0,0);
    if(this.rot===0){for(let x=Math.floor(ox/gs)*gs;;x+=gs){const [px]=this.P(x,0);if(px>w)break;c.beginPath();c.moveTo(px,0);c.lineTo(px,h);c.stroke();}for(let y=Math.ceil(oy/gs)*gs;;y-=gs){const [,py]=this.P(0,y);if(py>h)break;c.beginPath();c.moveTo(0,py);c.lineTo(w,py);c.stroke();}}
    // the track: surface between the edges, then the edges
    const twPx=14*s;this.line(c,D.A,0,n-1,'#66625c',Math.max(12,twPx+6));this.line(c,D.A,0,n-1,tok('line'),Math.max(10,twPx+4));
    if(D.L&&D.R&&twPx>10){c.beginPath();for(let i=0;i<n;i+=2){const [x,y]=this.P(D.L.x[i],D.L.y[i]);i?c.lineTo(x,y):c.moveTo(x,y);}for(let i=n-1;i>=0;i-=2){const [x,y]=this.P(D.R.x[i],D.R.y[i]);c.lineTo(x,y);}c.closePath();c.fillStyle=tok('band');c.fill('evenodd');
      const ec='rgba(214,208,201,.35)';this.line(c,D.L,0,n-1,ec,1.2);this.line(c,D.R,0,n-1,ec,1.2);
}
    // start / finish and sector lines across the track
    if(D.L&&D.R){const across=(i,col,lab)=>{const [a,b]=this.P(D.L.x[i],D.L.y[i]),[e,f]=this.P(D.R.x[i],D.R.y[i]);const mx=(a+e)/2,my=(b+f)/2,dx=(e-a),dy=(f-b),l=Math.hypot(dx,dy)||1,hl=Math.max(l/2,9);
        c.strokeStyle=col;c.lineWidth=3;c.setLineDash([3,3]);c.beginPath();c.moveTo(mx-dx/l*hl,my-dy/l*hl);c.lineTo(mx+dx/l*hl,my+dy/l*hl);c.stroke();c.setLineDash([]);
        if(lab){c.fillStyle=col;c.font='700 11px "Titillium Web",sans-serif';c.fillText(lab,mx+dx/l*hl+4,my+dy/l*hl+4);}};
      across(0,'#fff','START');D.sec.forEach((i,k)=>across(i,'#FFD400','S'+(k+2)));}
    // the racing lines
    const tA=tok('lapA'),tB=tok('lapB');const m=this.mode;
    const cols=(g,kind)=>{if(kind==='speed'){const v=g.get('Ground Speed');let lo=Infinity,hi=-Infinity;for(const x of v){lo=Math.min(lo,x);hi=Math.max(hi,x);}return Array.from(v,x=>TWSPD[Math.min(9,Math.floor((x-lo)/(hi-lo+1e-6)*10))]);}
      if(kind==='inputs'){const th=g.get('Throttle Pos'),br=g.get('Brake Pos');return Array.from(th,(t,i)=>br[i]>5?(br[i]>60?'#FF2D55':'#FF8A9B'):t>95?'#22E58B':t>30?'#9BE8B9':'#97918a');}
      if(kind==='gear'){const ge=g.get('Gear');return Array.from(ge,x=>TWGEAR[Math.max(0,Math.min(8,Math.round(x)))]);}
      if(kind==='bal'){let H=null,sg=null;try{H=enHandLap(g);sg=enSegs(g).corners;}catch(e){}if(!H?.ok||!sg)return null;const n=H.tr.os.length,out=new Array(n).fill('#4d4944');
        // each corner phase in one colour, from the same median and thresholds the Race Engineer uses
        sg.forEach(c=>{const hc=H.corners.find(z=>z.k===c.k);if(!hc)return;for(const [gk,list] of Object.entries(EN_GRP)){const v=hc.ph[gk];if(!v||!v.n)continue;
          const lo=enLim(v,'os',H.unit),lu=enLim(v,'us',H.unit);const col=v.os>lo*2?'#FF4D5A':v.os>lo?'#F59AA2':v.us>lu*2?'#3D8BFF':v.us>lu?'#9CC3FF':'#88837e';
          for(const p of list){const r=c.ph[p];if(r)for(let i=Math.max(0,r[0]);i<Math.min(n,r[1]);i++)out[i]=col;}}});return out;}
      if(kind==='delta'){const d=D.delta;const out=new Array(D.n);const W=12;for(let i=0;i<D.n;i++){const a=d[Math.max(0,i-W)],b=d[Math.min(D.n-1,i+W)];const r=(b-a)/(2*W*D.step)*1000;out[i]=r>0.15?'#FF5A5F':r<-0.15?'#3DD68C':r>0.04?'#E88A9A':r<-0.04?'#8FD9B0':'#74706a';}return out;}return null;};
    if(D.B){const cb=m==='inputs'?cols(D.gB,'inputs'):null;if(cb)this.colored(c,D.B,cb,lw*0.75,[6,4]);else this.line(c,D.B,0,n-1,tB,lw*0.8,typeof bDash==='function'&&bDash()?[6,4]:null);}
    const evm=m==='ev'&&typeof evDrawMap==='function';const lnm=m==='ln'&&typeof lnDrawMap==='function';const ca=m==='line'||evm||lnm?null:cols(D.gA,m);if(ca)this.colored(c,D.A,ca,lw);else this.line(c,D.A,0,n-1,evm?'#a49c92':tA,evm?lw*.6:lw);if(evm)evDrawMap(this,c,lw);if(lnm)lnDrawMap(this,c,lw);
    // brake and throttle points of each corner
    this.lbl=[];const dot=(S,i,col,shape,lab)=>{if(i==null||i<0)return;const [x,y]=this.P(S.x[i],S.y[i]);c.fillStyle=col;c.strokeStyle='#080605';c.lineWidth=1.5;c.beginPath();
      if(shape==='tri'){c.moveTo(x,y-6);c.lineTo(x+5.5,y+4);c.lineTo(x-5.5,y+4);c.closePath();}else c.arc(x,y,4.5,0,7);c.fill();c.stroke();
      if(lab&&k>=3){c.font='600 10px "JetBrains Mono",monospace';c.fillStyle=col;c.fillText(lab,x+8,y+3);}};
    const idx=d=>d==null?null:Math.round(d/D.step);
    D.corners.forEach(cn=>{dot(D.A,idx(cn.brake),tA,'dot',k>=3?'▼ '+Math.round(cn.brake)+' m':'');dot(D.A,idx(cn.fullThr),tA,'tri','');
      if(cn.B&&D.B){dot(D.B,idx(cn.B.brake),tB,'dot',k>=3&&cn.brake!=null&&cn.B.brake!=null?`${cn.B.brake-cn.brake>0?'+':''}${Math.round(cn.B.brake-cn.brake)} m`:'');dot(D.B,idx(cn.B.fullThr),tB,'tri','');}
      // corner number outside the corner
      const i=cn.apex;const pl=D.gA.get('Path Lateral');const side=pl?Math.sign(pl[i])||1:1;const off=(D.R?Math.abs(pl[i])+Math.abs(D.gA.get('Track Edge')[i])+14:18);
      const [x,y]=this.P(D.A.x[i]+side*off*D.nx[i],D.A.y[i]+side*off*D.ny[i]);c.fillStyle='rgba(12,10,7,.9)';c.strokeStyle='rgba(255,255,255,.55)';c.lineWidth=1;c.beginPath();c.arc(x,y,11,0,7);c.fill();c.stroke();
      c.fillStyle='#fff';c.font='700 11px "Titillium Web",sans-serif';c.textAlign='center';c.fillText('T'+cn.k,x,y+4);c.textAlign='left';this.lbl.push({x,y,c:cn});});
    // cursor: A at the cursor, B where it is at the same distance and the ghost (B at A's time)
    const i=this.cursor;if(i!=null&&i<n){const [ax,ay]=this.P(D.A.x[i],D.A.y[i]);
      if(D.B){const jb=this.ghost!=null?Math.max(0,Math.min(n-1,this.ghost)):i;const [bx,by]=this.P(D.B.x[jb],D.B.y[jb]);c.strokeStyle='rgba(255,255,255,.5)';c.lineWidth=1;c.beginPath();c.moveTo(ax,ay);c.lineTo(bx,by);c.stroke();
        c.fillStyle=tB;c.beginPath();c.arc(bx,by,5.5,0,7);c.fill();
        if(this.ghost!=null){c.strokeStyle=tB;c.lineWidth=2;c.beginPath();c.arc(bx,by,9,0,7);c.stroke();c.font='700 11px "Titillium Web",sans-serif';c.fillText('A',bx+12,by-9);}}
      c.fillStyle=tA;c.shadowColor=tA;c.shadowBlur=0;c.beginPath();c.arc(ax,ay,6.5,0,7);c.fill();c.shadowBlur=0;c.strokeStyle='#080605';c.lineWidth=2;c.stroke();}
    // scale bar
    c.strokeStyle='rgba(255,255,255,.6)';c.lineWidth=2;c.beginPath();c.moveTo(14,26);c.lineTo(14+gs*s,26);c.stroke();c.fillStyle='rgba(255,255,255,.7)';c.font='10px "JetBrains Mono",monospace';c.fillText(gs+' m',14,20);}
}
const TWSPD=['#3B4CC0','#4F6FD6','#64A6E8','#5CC8C0','#59D98B','#A6E05A','#E8D84A','#F5A63B','#F26B38','#E0303A'];
const TWGEAR=['#888','#E0303A','#F26B38','#F5A63B','#E8D84A','#59D98B','#5CC8C0','#64A6E8','#B06BFF'];

// ---------- the stacked traces ----------
class TWTraces{
  constructor(cv,ov,{onCursor,onRange}){this.cv=cv;this.ov=ov;this.onCursor=onCursor;this.onRange=onRange;this.cursor=null;this.range=null;this.sel=null;this.padL=64;this.padR=14;
    cv.addEventListener('pointerdown',e=>{const x=e.offsetX;this.sel={x0:x,x1:x};cv.setPointerCapture(e.pointerId);});
    cv.addEventListener('pointermove',e=>{const x=e.offsetX;if(this.sel&&(e.buttons&1)){this.sel.x1=x;this.draw();return;}this.setCursor(this.idx(this.pxX(x)),true);});
    cv.addEventListener('pointerup',()=>{const s=this.sel;this.sel=null;if(s&&Math.abs(s.x1-s.x0)>8){this.setRange(this.pxX(Math.min(s.x0,s.x1)),this.pxX(Math.max(s.x0,s.x1)),true);}else this.draw();});
    cv.addEventListener('wheel',e=>{e.preventDefault();const c=this.pxX(e.offsetX);const [lo,hi]=this.lohi();const f=e.deltaY<0?0.7:1.4;this.setRange(c-(c-lo)*f,c+(hi-c)*f,true);},{passive:false});
    cv.addEventListener('dblclick',()=>this.setRange(null,null,true));
    ov.addEventListener('pointerdown',e=>{ov.setPointerCapture(e.pointerId);this.ovMove(e.offsetX);});ov.addEventListener('pointermove',e=>{if(e.buttons&1)this.ovMove(e.offsetX);});
    new ResizeObserver(()=>this.draw()).observe(cv);}
  set(D,panels,keep){this.D=D;this.panels=panels;if(!keep)this.range=null;this.draw();}
  lohi(){const x=this.D.gA.d;return this.range||[x[0],x[x.length-1]];}
  pxX(px){const [lo,hi]=this.lohi(),W=this.cv.clientWidth;return lo+(Math.max(this.padL,Math.min(W-this.padR,px))-this.padL)/(W-this.padL-this.padR)*(hi-lo);}
  xPx(x){const [lo,hi]=this.lohi(),W=this.cv.clientWidth;return this.padL+(x-lo)/(hi-lo)*(W-this.padL-this.padR);}
  idx(d){return Math.max(0,Math.min(this.D.n-1,Math.round(d/this.D.step)));}
  setRange(a,b,emit){const x=this.D.gA.d,L=x[x.length-1];if(a==null){this.range=null;}else{let s=Math.max(30,b-a);a=Math.max(0,a);if(a+s>L)a=Math.max(0,L-s);this.range=s>=L-1?null:[a,a+s];}this.draw();if(emit)this.onRange?.(this.range);}
  ovMove(px){if(!this.range)return;const L=this.D.gA.d[this.D.n-1],W=this.ov.clientWidth;const c=px/W*L,s=this.range[1]-this.range[0];this.setRange(c-s/2,c+s/2,true);}
  setCursor(i,emit){this.cursor=i;this.draw();if(emit)this.onCursor?.(i);}
  draw(){const cv=this.cv,D=this.D;if(!D)return;const dpr=window.devicePixelRatio||1,W=cv.clientWidth;const P=this.panels;const LH=typeof evLaneH==='function'?evLaneH(D):0,Y0=20+LH;const H=P.reduce((s,p)=>s+p.h,0)+40+LH;cv.style.height=H+'px';cv.width=W*dpr;cv.height=H*dpr;
    const c=cv.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,W,H);const [lo,hi]=this.lohi();const L=this.padL,R=W-this.padR;const i0=Math.max(0,this.idx(lo)-1),i1=Math.min(D.n-1,this.idx(hi)+1);const x=D.gA.d;
    const mono='12px "JetBrains Mono",monospace';let y=Y0;const cur=this.cursor;
    // sectors and corners as vertical guides
    const guides=()=>{c.strokeStyle='rgba(255,212,0,.25)';c.setLineDash([3,4]);D.sec.forEach(i=>{if(x[i]<lo||x[i]>hi)return;const px=this.xPx(x[i]);c.beginPath();c.moveTo(px,20);c.lineTo(px,H-20);c.stroke();});c.setLineDash([]);};
    guides();if(typeof sxBar==='function')sxBar(this,c,16);if(LH)evDrawLanes(this,c,22);
    for(const p of P){const top=y,h=p.h,bot=top+h-6;let mn=Infinity,mx=-Infinity;for(const s of p.series)for(let i=i0;i<=i1;i++){const v=s.a[i];if(Number.isFinite(v)){if(v<mn)mn=v;if(v>mx)mx=v;}}
      if(p.zero){const m=Math.max(Math.abs(mn),Math.abs(mx),p.minSpan||0.05);mn=-m;mx=m;}if(p.fix){mn=p.fix[0];mx=p.fix[1];}if(!(mx>mn)){mn-=1;mx+=1;}const pad=(mx-mn)*0.08;mn-=pad;mx+=pad;
      const Y=v=>bot-(v-mn)/(mx-mn)*(h-14);
      c.fillStyle='rgba(255,255,255,.018)';c.fillRect(L,top+8,R-L,h-14);c.strokeStyle='rgba(255,255,255,.06)';c.beginPath();c.moveTo(L,bot+.5);c.lineTo(R,bot+.5);c.stroke();
      if(p.zero){c.strokeStyle='rgba(255,255,255,.25)';c.beginPath();c.moveTo(L,Y(0));c.lineTo(R,Y(0));c.stroke();}
      c.fillStyle='#b3ada6';c.font=mono;c.textAlign='right';c.fillText(twFmt(mx-pad,p.dec),L-6,top+16);c.fillText(twFmt(mn+pad,p.dec),L-6,bot);c.textAlign='left';
      c.save();c.beginPath();c.rect(L,top,R-L,h);c.clip();if(LH)evDrawBands(this,c,p,top+8,h-14);
      if(p.fill){const a=p.series[0].a;c.beginPath();c.moveTo(this.xPx(x[i0]),Y(0));for(let i=i0;i<=i1;i++)c.lineTo(this.xPx(x[i]),Y(a[i]));c.lineTo(this.xPx(x[i1]),Y(0));c.closePath();
        const gr=c.createLinearGradient(0,Y(mx),0,Y(mn));gr.addColorStop(0,'rgba(255,45,85,.35)');gr.addColorStop(0.5,'rgba(255,255,255,0)');gr.addColorStop(1,'rgba(34,229,139,.35)');c.fillStyle=gr;c.fill();}
      for(const s of p.series){c.beginPath();let st=false;c._py=undefined;for(let i=i0;i<=i1;i++){const v=s.a[i];if(!Number.isFinite(v)){st=false;continue;}const px=this.xPx(x[i]),py=Y(v);if(!st){c.moveTo(px,py);st=true;}else if(p.step){c.lineTo(px,c._py??py);c.lineTo(px,py);}else c.lineTo(px,py);c._py=py;}
        c.strokeStyle=s.col;c.lineWidth=s.w||1.8;c.setLineDash(s.dash||[]);c.stroke();c.setLineDash([]);}
      c.restore();
      // label and the values under the cursor
      // label and the values under the cursor, on a dark plate so the traces never run through the words
      const fL='600 13px "Titillium Web",sans-serif',fV='600 12px "JetBrains Mono",monospace';const lab=p.label+(p.unit?' ('+p.unit+')':'');
      c.font=fL;let wT=c.measureText(lab).width;const vals=cur!=null?p.series.map(s=>({t:(s.tag?s.tag+' ':'')+(p.zero&&!s.tag?twSg:twFmt)(s.a[cur],p.dec),col:s.col})):[];c.font=fV;vals.forEach(v=>{v.w=c.measureText(v.t).width;wT+=12+v.w;});
      c.fillStyle='rgba(8,8,10,.86)';c.fillRect(L+2,top+5,wT+12,19);
      c.font=fL;c.fillStyle='#d2ccc4';c.fillText(lab,L+8,top+19);let xx=L+8+c.measureText(lab).width+12;c.font=fV;vals.forEach(v=>{c.fillStyle=v.col;c.fillText(v.t,xx,top+19);xx+=v.w+12;});
      sxMarks(this,c,p,Y,i0,i1,top,h);
      y+=h;}
    // distance axis
    c.fillStyle='#b3ada6';c.font=mono;c.textAlign='center';const span=hi-lo,room=Math.max(2,(R-L)/90),st=[10,20,50,100,200,500,1000,2000,5000].find(s=>span/s<=room)||10000;
    for(let v=Math.ceil(lo/st)*st;v<=hi;v+=st){const px=Math.max(L+16,Math.min(R-22,this.xPx(v)));if(cur!=null&&Math.abs(px-this.xPx(x[cur]))<52)continue;c.fillText(v+' m',px,H-6);}
    // the corners have their own row above the charts, so they never cover the distances
    let last=-99;c.font='600 12px "Titillium Web",sans-serif';D.corners.forEach(cn=>{if(cn.dApex<lo||cn.dApex>hi)return;const px=this.xPx(cn.dApex);if(px-last<24)return;last=px;c.fillStyle='#e9e2db';c.fillText('T'+cn.k,px,12);});
    if(cur!=null&&x[cur]>=lo&&x[cur]<=hi){const px=this.xPx(x[cur]);c.strokeStyle='rgba(255,255,255,.85)';c.lineWidth=1;c.beginPath();c.moveTo(px,18);c.lineTo(px,H-18);c.stroke();
      c.font=mono;c.fillStyle='#fff';c.fillText(Math.round(x[cur])+' m',Math.max(L+20,Math.min(R-24,px)),H-6);}c.textAlign='left';
    if(this.sel){const a=Math.min(this.sel.x0,this.sel.x1),b=Math.max(this.sel.x0,this.sel.x1);c.fillStyle='rgba(0,200,255,.12)';c.fillRect(a,20,b-a,H-40);}
    this.drawOv();}
  drawOv(){const cv=this.ov,D=this.D,dpr=window.devicePixelRatio||1,W=cv.clientWidth,H=cv.clientHeight||26;cv.width=W*dpr;cv.height=H*dpr;const c=cv.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,W,H);
    const v=D.gA.get('Ground Speed'),L=D.gA.d[D.n-1];c.beginPath();for(let i=0;i<D.n;i+=4){const px=D.gA.d[i]/L*W,py=H-2-v[i]/340*(H-4);i?c.lineTo(px,py):c.moveTo(px,py);}c.strokeStyle='rgba(218,212,204,.8)';c.lineWidth=1;c.stroke();
    if(this.range){const a=this.range[0]/L*W,b=this.range[1]/L*W;c.fillStyle='rgba(255,255,255,.12)';c.fillRect(a,0,b-a,H);c.strokeStyle='rgba(255,255,255,.6)';c.strokeRect(a+.5,.5,b-a-1,H-1);}
    if(this.cursor!=null){const px=D.gA.d[this.cursor]/L*W;c.fillStyle='#fff';c.fillRect(px,0,1,H);}}
}

// ---------- panels from the chosen channels ----------
function twPanels(D,list){const tA=tok('lapA'),tB=tok('lapB');const out=[];
  for(const id of list){if(id==='@delta'){if(D.delta)out.push({id,label:tr('Delta B − A'),unit:'s',dec:3,h:96,zero:true,fill:true,minSpan:0.1,series:[{a:D.delta,col:'#fff',w:1.6}]});continue;}
    if(id.startsWith('4:')){const k=id.slice(2);const m=TWW[k]||[k.replace(' #',''),'',2];const ss=TW4.map((w,j)=>({a:twArr(D.gA,k.replace('#',w)),col:TW4C[j],tag:w,w:1.3})).filter(s=>s.a);if(ss.length)out.push({id,label:tr(m[0])+' · B',unit:m[1],dec:m[2],h:104,series:ss});continue;}
    const m=twMeta(id);const a=twArr(D.gA,id);if(!a)continue;const b=D.gB?twArr(D.gB,id):null;const step=STEP_CH.test(id);
    out.push({id,label:tr(m[0]),unit:m[1],dec:m[2],h:id==='Ground Speed'?130:id==='Gear'?60:84,step,zero:id==='Path Lateral'||id==='Steering'||/G Force (Lat|Long)/.test(id),fix:/Throttle|Brake Pos/.test(id)?[0,100]:null,
      series:[...(b?[{a:b,col:tB,w:1.4,tag:'A',dash:typeof bDash==='function'&&bDash()?[6,4]:null}]:[]),{a,col:tA,w:1.7,tag:'B'}]});}
  return out;}

// ---------- inspector: every value under the cursor ----------
const TW_INS=[['Pilota',['Ground Speed','Throttle Pos','Brake Pos','Steering','Gear','Engine RPM','Steering Shaft Torque','FFB Output']],
  ['Dinamica',['G Force Lat','G Force Long','@gsum','Local Rotation Y','Body Pitch','Body Roll','Path Lateral']],
  ['Motore e ibrido',['@power','Engine Torque','Motor Torque','Battery Charge Level','Fuel Level','Eng Water Temp','Eng Oil Temp']],
  ['Telaio',['Front 3rd Pos','Rear 3rd Pos','Brake Bias Rear']]];
function twInspect(D,i){if(i==null)return `<div class="muted small">${tr('Passa sopra la mappa o i grafici')}</div>`;const gA=D.gA,gB=D.gB;
  const row=n=>{const m=twMeta(n);const a=twArr(gA,n),b=gB?twArr(gB,n):null;if(!a)return '';const va=a[i],vb=b?b[i]:NaN;const d=va-vb;
    return `<tr><td>${tr(m[0])}</td><td class="b">${b?twFmt(vb,m[2]):''}</td><td class="a">${twFmt(va,m[2])}</td><td class="${d>0?'up':d<0?'dn':''}">${b&&Number.isFinite(d)&&Math.abs(d)>=Math.pow(10,-m[2])/2?twSg(d,m[2]):''}</td><td class="u">${m[1]}</td></tr>`;};
  const head=`<div class="twih"><div><span>${tr('Distanza')}</span><b>${Math.round(gA.d[i])} m</b></div><div><span>${tr('Tempo')} B</span><b>${twFmt(gA.t[i],2)} s</b></div>${D.delta?`<div><span>Delta</span><b class="${D.delta[i]>0?'up':'dn'}">${twSg(D.delta[i],3)} s</b></div>`:''}${D.gap?`<div><span>${tr('Linea A')}</span><b>${twFmt(Math.abs(D.gap[i]),1)} m ${D.gap[i]>0?tr('a sinistra'):tr('a destra')}</b></div>`:''}</div>`;
  return head+TW_INS.map(([g,L])=>`<table class="twit"><thead><tr><th>${tr(g)}</th><th class="b">${gB?'A':''}</th><th class="a">B</th><th>${gB?'Δ':''}</th><th></th></tr></thead><tbody>${L.map(row).join('')}</tbody></table>`).join('');}
// the four tyres of A (or B) under the cursor
function twWheels(D,i,useB){const g=useB&&D.gB?D.gB:D.gA;if(i==null)return '';const v=n=>{const a=twArr(g,n);return a?a[i]:NaN;};
  const tcol=t=>!Number.isFinite(t)?'#312e2b':t<70?'#5B8DEF':t<80?'#4FB3C8':t<95?'#4CC38A':t<105?'#F2C230':'#E5484D';
  const tyre=w=>{const I=v(`Tyre Temp ${w} Inner`),C=v(`Tyre Temp ${w} Centre`),O=v(`Tyre Temp ${w} Outer`);const left=w.endsWith('L');const order=left?[O,C,I]:[I,C,O];const grip=v('Grip Fract '+w);
    return `<div class="twty"><div class="tt"><b>${w}</b><span>${twFmt(v('Tyre Pressure '+w),1)} kPa</span></div><div class="bars">${order.map(t=>`<i class="tchip" style="--c:${tcol(t)}" title="${twFmt(t,0)} °C">${twFmt(t,0)}</i>`).join('')}</div>
      <div class="kv"><span>${tr('Carico')}</span><b>${twFmt(v('Tyre Load '+w),1)} kN</b></div><div class="kv"><span>${tr('Aderenza')}</span><b>${twFmt(grip,0)}%</b></div><div class="gb"><i style="width:${Math.max(0,Math.min(100,grip||0))}%"></i></div>
      <div class="kv"><span>${tr('Freno')}</span><b>${twFmt(v('Brake Temp '+w),0)} °C</b></div><div class="kv"><span>${tr('Altezza')}</span><b>${twFmt(v('Ride Height '+w),1)} mm</b></div><div class="kv"><span>${tr('Scivol.')}</span><b>${twFmt(Math.hypot(v('Lat Patch Vel '+w),v('Long Patch Vel '+w)),2)} m/s</b></div></div>`;};
  return `<div class="twcar">${tyre('FL')}${tyre('FR')}${carTopSVG({cls:'twcarv',model:carTopOf(g.S),wheelFill:w=>carTopBands(w,v(`Tyre Temp ${w} Inner`),v(`Tyre Temp ${w} Centre`),v(`Tyre Temp ${w} Outer`),tcol)})}${tyre('RL')}${tyre('RR')}</div>`;}

// ---------- corner by corner ----------
// what your lap (B) does differently from the reference (A) in this corner, and what it costs (Δ = B − A)
function twCornerHint(c){const r=c.B;if(!r)return '';const out=[];const dt=c.dt;
  if(c.brake!=null&&r.brake!=null&&Math.abs(c.brake-r.brake)>=4)out.push(`${tr('B frena')} ${Math.abs(Math.round(c.brake-r.brake))} m ${c.brake>r.brake?tr('dopo'):tr('prima')}`);
  if(Math.abs(c.vMin-r.vMin)>=2)out.push(`${tr('in centro curva')} ${c.vMin>r.vMin?'+':''}${Math.round(c.vMin-r.vMin)} km/h`);
  if(c.fullThr!=null&&r.fullThr!=null&&Math.abs(c.fullThr-r.fullThr)>=5)out.push(`${tr('gas pieno')} ${Math.abs(Math.round(c.fullThr-r.fullThr))} m ${c.fullThr<r.fullThr?tr('prima'):tr('dopo')}`);
  if(Math.abs(c.vExit-r.vExit)>=2)out.push(`${tr('uscita')} ${c.vExit>r.vExit?'+':''}${Math.round(c.vExit-r.vExit)} km/h`);
  return out.length&&dt!=null?`${out.join(' · ')} → B ${dt<0?tr('guadagna'):tr('perde')} ${twFmt(Math.abs(dt),2)} s`:'';}
function twCornersHTML(D){const hasB=!!D.gB;const f=(v,d=0)=>v==null?'—':twFmt(v,d);const df=(m,r,d=0,inv)=>m==null||r==null?'':`<small class="${(m-r)*(inv?-1:1)>0?'up':'dn'}">${twSg(m-r,d)}</small>`;
  return `<table class="twct"><thead><tr><th>${tr('Curva')}</th><th>${tr('Frenata')} m</th><th>${tr('Vel. frenata')}</th><th>${tr('Freno max')}</th><th>${tr('Vel. min')}</th><th>${tr('Marcia')}</th><th>${tr('Gas pieno')} m</th><th>${tr('Uscita')}</th><th>${tr('Tempo')}</th>${hasB?`<th>Δ B − A s</th><th class="l">${tr('Cosa cambia')}</th>`:''}</tr></thead><tbody>${D.corners.map(c=>{const b=c.B||{};const dt=c.dt;
    return `<tr data-c="${c.k}"><td><b>T${c.k}</b><div class="muted small">${Math.round(c.dApex)} m</div></td><td>${f(c.brake)}${hasB?df(c.brake,b.brake):''}</td><td>${f(c.brakeV)}${hasB?df(c.brakeV,b.brakeV):''}</td><td>${f(c.brakePeak)}%</td><td><b>${f(c.vMin)}</b>${hasB?df(c.vMin,b.vMin):''}</td><td>${f(c.gear)}</td><td>${f(c.fullThr)}${hasB?df(c.fullThr,b.fullThr,0,true):''}</td><td>${f(c.vExit)}${hasB?df(c.vExit,b.vExit):''}</td><td>${f(c.time,2)}</td>
      ${hasB?`<td><b class="${dt>0?'up':'dn'}">${dt==null?'—':twSg(dt,3)}</b></td><td class="l small">${esc(twCornerHint(c))}</td>`:''}</tr>`;}).join('')}</tbody></table>`;}

// ---------- lap summary ----------
function twSummary(g){const v=g.get('Ground Speed'),th=g.get('Throttle Pos'),br=g.get('Brake Pos'),ge=g.get('Gear'),gl=g.get('G Force Lat'),gx=g.get('G Force Long');const n=g.n;let full=0,brk=0,coast=0,sh=0,vs=0;
  for(let i=0;i<n;i++){if(th[i]>=98)full++;else if(br[i]>3)brk++;else if(th[i]<5)coast++;vs+=v[i];if(i&&ge&&ge[i]!==ge[i-1])sh++;}
  const mx=a=>a?a.reduce((m,x)=>Math.max(m,x),-Infinity):NaN,mn=a=>a?a.reduce((m,x)=>Math.min(m,x),Infinity):NaN;const pw=twArr(g,'@power');const S=g.S,l=g.lap;const fuel=S.ch['Fuel Level']?sampleAt(S.ch['Fuel Level'],l.t0+0.3)-sampleAt(S.ch['Fuel Level'],l.t1-0.3):NaN;
  const bat=g.get('Battery Charge Level');
  return {time:l.time,vmax:mx(v),vavg:vs/n,vmin:mn(v),full:full/n*100,brk:brk/n*100,coast:coast/n*100,sh,glat:Math.max(mx(gl),-mn(gl)),gbrk:gx?Math.max(-mn(gx),mx(gx)):NaN,pw:mx(pw),fuel,bat:bat?bat[n-1]-bat[0]:NaN};}
function twSummaryHTML(D){const a=twSummary(D.gA),b=D.gB?twSummary(D.gB):null;const rows=[['Tempo','time',3,'s',-1],['Velocità max','vmax',1,'km/h',1],['Velocità media','vavg',1,'km/h',1],['Velocità min','vmin',1,'km/h',1],['Gas pieno','full',1,'%',1],['In frenata','brk',1,'%',-1],['Senza pedali','coast',1,'%',-1],['Cambiate','sh',0,'',0],['G laterale max','glat',2,'g',1],['G frenata max','gbrk',2,'g',1],['Potenza max','pw',0,'kW',1],['Carburante','fuel',2,'L',-1],['Batteria','bat',1,'%',1]];
  return `<div class="twsum">${rows.map(([l,k,d,u,good])=>{const va=a[k],vb=b?b[k]:NaN;const dd=va-vb;return `<div><span>${tr(l)}</span><b class="a">${k==='time'?twTm(va):twFmt(va,d)}<small>${u}</small></b>${b?`<b class="b">${k==='time'?twTm(vb):twFmt(vb,d)}</b><em class="${good===0||!Number.isFinite(dd)?'':dd*good>0?'up':'dn'}">${Number.isFinite(dd)?twSg(dd,d):''}</em>`:''}</div>`;}).join('')}</div>`;}

// ---------- G-G diagram of the zoomed range ----------
function twGG(cv,D,range){const dpr=window.devicePixelRatio||1,W=cv.clientWidth,H=cv.clientHeight;if(Math.min(W,H)<30)return;  // not on screen (OBS overlay page): nothing to draw
  cv.width=W*dpr;cv.height=H*dpr;const c=cv.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,W,H);
  const cx=W/2,cy=H/2,r=Math.min(W,H)/2-14,G=4;c.strokeStyle='rgba(255,255,255,.12)';for(let g=1;g<=G;g++){c.beginPath();c.arc(cx,cy,r*g/G,0,7);c.stroke();}c.beginPath();c.moveTo(cx-r,cy);c.lineTo(cx+r,cy);c.moveTo(cx,cy-r);c.lineTo(cx,cy+r);c.stroke();
  c.fillStyle='#b3ada6';c.font='10px "JetBrains Mono"';for(let g=1;g<=G;g++)c.fillText(g+'g',cx+r*g/G-14,cy-3);
  const i0=range?Math.round(range[0]/D.step):0,i1=range?Math.round(range[1]/D.step):D.n-1;
  const pts=(g,col)=>{const la=g.get('G Force Lat'),lo=g.get('G Force Long');if(!la||!lo)return;c.fillStyle=col;for(let i=i0;i<=i1;i+=2)c.fillRect(cx+la[i]/G*r-1,cy-lo[i]/G*r-1,2,2);};
  c.globalAlpha=.55;if(D.gB)pts(D.gB,tok('lapB'));c.globalAlpha=.8;pts(D.gA,tok('lapA'));c.globalAlpha=1;
  c.fillStyle='#bab4ad';c.font='600 10px "Titillium Web"';c.fillText(tr('FRENATA'),cx-20,cy-r+10);c.fillText(tr('TRAZIONE'),cx-22,cy+r-2);}

// ---------- the view ----------
function twRunTitle(S){
  const m=S.meta||{};
  return [archiveTrack(m.venue),m.date?.slice(0,5),m.time?.slice(0,5),m.driver||archiveCar(m.car||m.carTwin)].filter(Boolean).join(' · ');
}
function twLapBtns(S,which){const best=S.best;const secs=S.laps.filter(l=>l.complete).map(l=>twLapSectors(S,l)).filter(Boolean);const bs=[0,1,2].map(k=>Math.min(...secs.map(s=>s[k])));
  return S.laps.filter(l=>l.complete).map(l=>{const s=twLapSectors(S,l);const on=which==='A'?(TW.SA===S&&TW.a===l.i):(TW.SB===S&&TW.b===l.i);
    return `<button type="button" class="twlap ${on?'on':''} ${l.invalid?'inv':''}" data-s="${esc(S.id)}" data-l="${l.i}" data-w="${which}"><span class="n">${tr('G')}${l.num}${l===best?' ★':''}</span><b>${labTm(l.time)}</b>${s?`<span class="ss">${s.map((x,k)=>`<i class="${Math.abs(x-bs[k])<0.0005?'p':''}">${labF(x,2)}</i>`).join('')}</span>`:''}</button>`;}).join('');}
// inside, «a» is the lap to look at (shown as B) and «b» the reference (shown as A)
function twPair(S,mine){const {A,B}=lapPair(S,mine),y=B||A;TW.SA=S;TW.a=y.i;TW.SB=A&&A!==y?S:null;TW.b=TW.SB?A.i:null;}
RENDER.tele=()=>{const el=$('#twBody');const SS=twSessions();if(TW.play)twPlay(false);$('.twmain.twfs')?.classList.remove('twfs');
  if(!SS.length){el.innerHTML=`<div class="panel"><div class="empty">${tr('Importa un file MoTeC o DuckDB con almeno un giro completo.')}</div></div>`;return;}
  const act=active()?.S;if(!TW.SA||!SS.includes(TW.SA))twPair(SS.includes(act)?act:SS[SS.length-1]);
  if(TW.SB===undefined||(TW.SB&&!SS.includes(TW.SB))){TW.SB=null;}
  if(TW.SB===null&&TW.auto!==false)twPair(TW.SA,TW.SA.laps.find(l=>l.i===TW.a&&l.complete));
  const sameVenue=SS.filter(S=>S.meta?.venue===TW.SA.meta?.venue);const secsA=TW.SA.laps.filter(l=>l.complete).map(l=>twLapSectors(TW.SA,l)).filter(Boolean);
  const theo=secsA.length?[0,1,2].reduce((s,k)=>s+Math.min(...secsA.map(x=>x[k])),0):null;
  const mode=LS.get('tw:mode','line'),pre=LS.get('tw:pre','pil'),list=LS.get('tw:list',null)||TW_PRE[pre];
  el.innerHTML=`<div class="tw2">
   <div class="panel twhead">
     <div class="twlaps twref"><div class="tag b" title="${esc(tr('Riferimento'))}">A</div><label class="f">${tr('Riferimento')}<select id="twSB"><option value="">${tr('— nessun riferimento —')}</option>${sameVenue.map(S=>`<option title="${esc(S.label)}" value="${esc(S.id)}"${S===TW.SB?' selected':''}>${esc(twRunTitle(S))}</option>`).join('')}</select></label><div class="twlaprow">${TW.SB?twLapBtns(TW.SB,'B'):''}</div></div>
     <div class="twlaps twme"><div class="tag a" title="${esc(tr('Il tuo giro'))}">B</div><label class="f">${tr('Il tuo giro')}<select id="twSA">${SS.map(S=>`<option title="${esc(S.label)}" value="${esc(S.id)}"${S===TW.SA?' selected':''}>${esc(twRunTitle(S))}</option>`).join('')}</select></label><div class="twlaprow">${twLapBtns(TW.SA,'A')}</div></div>
     <div class="twmeta"><div class="twpace" id="twPace">${theo?`<span title="${esc(tr('somma dei migliori settori della sessione B'))}">${tr('Giro ideale per settori')} <b class="best">${twTm(theo)}</b></span>`:''}</div></div></div>
   <div class="twmain"><div class="panel twmapp"><div class="twbar"><span class="seg" id="twMode">${[['line','Traiettoria'],['inputs','Comandi'],['delta','Delta'],['bal','Bilanciamento'],['speed','Velocità'],['gear','Marce'],['ev','Eventi'],['ln','Linea ideale']].map(([k,l])=>`<button type="button" data-m="${k}" aria-pressed="${k===mode}">${tr(l)}</button>`).join('')}</span><span class="sp"></span>
       <label class="chk small"><input type="checkbox" id="twFollow"${LS.get('tw:follow',true)?' checked':''}> ${tr('segui lo zoom')}</label></div>
     <div class="twmapw"><canvas id="twMap"></canvas>${twBarHTML()}</div><div class="twfoot"><div class="twleg" id="twLeg"></div></div></div>
     <div class="panel twins"><div class="panel-h"><span class="seg" id="twSide"><button type="button" data-v="loss" aria-pressed="${twSide()==='loss'}">${tr('Dove perdi tempo')}</button><button type="button" data-v="rp" aria-pressed="${twSide()==='rp'}">${tr('Replay')}</button><button type="button" data-v="det" aria-pressed="${twSide()==='det'}">${tr('Al cursore')}</button></span><span class="sp"></span><span class="seg" id="twWh"${twSide()==='det'?'':' hidden'}>${TW.SB?`<button type="button" data-w="B" aria-pressed="${!!TW.whB}" title="${esc(tr('Riferimento'))}">A</button>`:''}<button type="button" data-w="A" aria-pressed="${!TW.whB}" title="${esc(tr('Il tuo giro'))}">B</button></span></div>
       <div id="twLoss"${twSide()==='loss'?'':' hidden'}></div><div id="twCk"${twSide()==='rp'?'':' hidden'}></div><div id="twDet"${twSide()==='det'?'':' hidden'}><div id="twWheels"></div><div id="twIns"></div></div></div></div>
   <div class="panel twtr"><div class="twbar"><span class="seg" id="twPre">${Object.entries(TW_PREL).map(([k,l])=>`<button type="button" data-p="${k}" aria-pressed="${k===pre&&!LS.get('tw:list',null)}">${tr(l)}</button>`).join('')}</span>
       <details class="menu twadd"><summary class="btn">＋ ${tr('Canali')}</summary><div class="menu-list"><input type="text" id="twQ" placeholder="${esc(tr('Cerca tra i canali…'))}"><div id="twChList"></div></div></details><button class="btn" type="button" id="twMma" aria-pressed="${sxMarksOn()}" title="${esc(tr('Minimo, media e massimo del tuo giro in quello che vedi, su ogni grafico'))}">${tr('Min · media · max')}</button><span class="sp"></span>
       <span class="muted small">${tr('trascina = zoom · rotellina · doppio clic = tutto il giro')}</span><button class="btn icon" type="button" aria-label="Ingrandisci le tracce" id="twZin">＋</button><button class="btn icon" type="button" aria-label="Riduci le tracce" id="twZout">－</button></div>
     <div class="twevs" id="twEvs"></div><canvas id="twTr"></canvas><canvas id="twOv" class="twov"></canvas></div>
   <div class="twlow"><div class="panel"><div class="panel-h"><h3>${tr('Curva per curva')}</h3><span class="muted small">${tr('clic su una curva per zoomare mappa e grafici')}</span></div><div class="tw">${'<div id="twCor"></div>'}</div></div>
     <div class="twside"><div class="panel"><div class="panel-h"><h3>${tr('Riepilogo giro')}</h3></div><div id="twSum"></div></div><div class="panel"><div class="panel-h"><h3>${tr('Diagramma G-G')}</h3><span class="muted small" id="twGGt"></span></div><canvas id="twGG"></canvas></div></div></div>
   <div class="panel" id="twAll" hidden></div></div>`;
  const D=twPrep();TW.D=D;
  const jump=document.createElement('button');jump.className='btn deJump';jump.type='button';jump.textContent='Analizza curva';
  jump.title='Apri il confronto alla distanza del cursore';
  jump.onclick=()=>{const frac=(TW.cur||0)/Math.max(1,D.n-1);LAB.D=null;LAB.saved=null;LAB.view=null;LAB.range=null;LAB.mode=0;LAB.tab=0;LAB.garage=false;LAB.ask=null;LAB.edit=false;
    if(labPick()){const L=labData();if(L?.Z.length){const d=frac*L.len;const gap=L.Z.map(z=>Math.max(0,z.s-d,d-z.h));LAB.z=gap.indexOf(Math.min(...gap));LAB.trk=labTrk(L.A.S);LAB.d=labCap(Math.round(d/2)*2,L.Z[LAB.z].s,L.Z[LAB.z].h);LAB.lock=true;}}
    proGo('lab');};
  el.querySelector('.twtr .twbar .sp').after(jump);
  const map=new TWMap($('#twMap'),{onCursor:i=>twCursor(i,'map')});map.onCorner=c=>twZoomCorner(c);TW.map=map;
  const trc=new TWTraces($('#twTr'),$('#twOv'),{onCursor:i=>twCursor(i,'tr'),onRange:r=>{TW.range=r;if($('#twFollow').checked){if(r)map.fitRange(Math.round(r[0]/D.step),Math.round(r[1]/D.step));else map.reset();}twGG($('#twGG'),D,r);$('#twGGt').textContent=r?`${Math.round(r[0])}–${Math.round(r[1])} m`:tr('tutto il giro');}});TW.tr=trc;
  if(!D.A){$('#twMap').remove();$('.twmapw').insertAdjacentHTML('afterbegin',`<div class="empty">${tr('Questa telemetria non ha la posizione GPS: la mappa non è disponibile')}</div>`);}else map.set(D,mode);
  trc.set(D,twPanels(D,list));$('#twCor').innerHTML=twCornersHTML(D);$('#twSum').innerHTML=twSummaryHTML(D);twGG($('#twGG'),D,null);$('#twGGt').textContent=tr('tutto il giro');
  $('#twCk').innerHTML=twCockpitHTML(D);twCockpitBind(D);twBarBind(D);twLoss(D);
  $('#twLeg').innerHTML=twLegend(mode,!!D.gB);if(typeof evBar==='function')evBar(D);twCursor(TW.cur!=null&&TW.cur<D.n?TW.cur:D.corners[0]?.apex??0,'init');
  // wiring
  $$('.twlap').forEach(b=>b.onclick=()=>{const S=SS.find(x=>x.id===b.dataset.s);if(b.dataset.w==='A'){TW.SA=S;TW.a=+b.dataset.l;}else{TW.SB=S;TW.b=+b.dataset.l;}TW.auto=false;RENDER.tele();});
  $('#twSA').onchange=e=>{twPair(SS.find(x=>x.id===e.target.value));TW.auto=true;RENDER.tele();};
  $('#twSB').onchange=e=>{const S=SS.find(x=>x.id===e.target.value);TW.auto=false;if(!S){TW.SB=null;TW.b=null;}else{TW.SB=S;const L=S.laps.filter(l=>l.complete&&!(S===TW.SA&&l.i===TW.a)).sort((x,y)=>x.time-y.time);TW.b=(L[0]||S.laps.find(l=>l.complete)).i;}RENDER.tele();};
  $$('#twMode button').forEach(b=>b.onclick=()=>{LS.set('tw:mode',b.dataset.m);$$('#twMode button').forEach(x=>x.setAttribute('aria-pressed',x===b));map.mode=b.dataset.m;if(map.mode==='ln'&&typeof lnStart==='function')lnStart(D);map.draw();$('#twLeg').innerHTML=twLegend(b.dataset.m,!!D.gB);});
  $('#twMma').onclick=e=>{LS.set('tw:mma',!sxMarksOn());e.currentTarget.setAttribute('aria-pressed',sxMarksOn());trc.draw();};
  $$('#twPre button').forEach(b=>b.onclick=()=>{LS.set('tw:pre',b.dataset.p);LS.set('tw:list',null);$$('#twPre button').forEach(x=>x.setAttribute('aria-pressed',x===b));trc.set(D,twPanels(D,TW_PRE[b.dataset.p]),true);});
  $$('#twWh button').forEach(b=>b.onclick=()=>{TW.whB=b.dataset.w==='B';$$('#twWh button').forEach(x=>x.setAttribute('aria-pressed',x===b));twCursor(TW.cur,'wh');});
  $$('#twSide button').forEach(b=>b.onclick=()=>{const v=b.dataset.v;LS.set('tw:side',v);$$('#twSide button').forEach(x=>x.setAttribute('aria-pressed',x===b));$('#twCk').hidden=v!=='rp';$('#twDet').hidden=v!=='det';$('#twLoss').hidden=v!=='loss';$('#twWh').hidden=v!=='det';twCursor(TW.cur,'side');});
  $('#twRot').onclick=()=>map.rotate();$('#twFit').onclick=()=>map.reset();$('#twFollow').onchange=e=>LS.set('tw:follow',e.target.checked);
  $('#twZin').onclick=()=>{const [lo,hi]=trc.lohi();const c=TW.cur!=null?D.gA.d[TW.cur]:(lo+hi)/2;trc.setRange(c-(c-lo)*0.6,c+(hi-c)*0.6,true);};$('#twZout').onclick=()=>{const [lo,hi]=trc.lohi();const c=(lo+hi)/2;trc.setRange(c-(c-lo)*1.6,c+(hi-c)*1.6,true);};
  $$('#twCor tr[data-c]').forEach(r=>r.onclick=()=>twZoomCorner(D.corners.find(c=>c.k===+r.dataset.c)));
  if(typeof twAllData==='function'){twPicker(D);twAllData(D);}else twChannelPicker(D,list);
  // the chosen lap in view, once the rest of the header has taken its place
  setTimeout(()=>{$$('.twlaprow .twlap.on').forEach(b=>{const r=b.parentNode;r.scrollLeft=Math.max(0,b.offsetLeft-r.offsetLeft-(r.clientWidth-b.offsetWidth)/2);});try{twPaceFill(TW.SA);}catch(e){console.error(e);}try{if(typeof twEngine==='function'&&TW.D===D)twEngine(D);}catch(e){console.error(e);}},0);
};
// the four pace numbers of your session, each with its own name (engine.js): mean, median, ideal by sectors,
// potential by compatible pieces. Filled after the page is drawn: the potential reads every comparable lap.
function twPaceFill(S){const el=$('#twPace');if(!el||!S)return;const L=enLaps(S);const P=enPace(S,L);
  const best=L.reduce((x,l)=>!x||l.time<x.time?l:x,null);let pot=null;try{pot=best&&L.length>=2?enPotential(S,L,best):null;}catch(e){}
  const it=(k,v,t,c='')=>`<span title="${esc(t)}">${tr(EN_PACE_L[k])} <b class="${c}">${Number.isFinite(v)?twTm(v):'—'}</b></span>`;
  el.innerHTML=!P.n?`<span class="muted">${tr('Nessun giro confrontabile nella sessione B: passo non calcolato')}</span>`:
    it('mean',P.mean,`${P.n} ${tr('giri confrontabili')}`)+it('median',P.median,`${P.n} ${tr('giri confrontabili')}`)
    +it('ideal',P.ideal,tr('somma dei migliori settori: settori di giri diversi, non sempre realizzabile'),'best')
    +(pot?it('pot',pot.pot,tr('tratti tra le uscite di curva, presi solo da giri entrati a velocità simile: nessun tratto contato due volte'),'best'):`<span class="muted" title="${esc(tr('servono almeno 2 giri confrontabili'))}">${tr(EN_PACE_L.pot)} —</span>`)
    +`<small class="muted">${P.n} ${P.n===1?tr('giro confrontabile'):tr('giri confrontabili')}</small>`;}
function twLegend(m,hasB){if(m==='ev'&&typeof evLegend==='function')return evLegend(TW.D);if(m==='ln'&&typeof lnLegend==='function')return lnLegend();const A=`<span><i style="background:var(--lapA)"></i>B · ${tr('il tuo giro')}</span>`,B=hasB?`<span><i style="background:${typeof bDash==='function'&&bDash()?'repeating-linear-gradient(90deg,var(--lapB) 0 5px,transparent 5px 8px)':'var(--lapB)'}"></i>A · ${tr('riferimento')}</span>`:'';
  const pts=`<span>● ${tr('frenata')}</span><span>▲ ${tr('gas pieno')}</span>`;
  if(m==='inputs')return `<span><i style="background:#FF2D55"></i>${tr('freno')}</span><span><i style="background:#22E58B"></i>${tr('gas pieno')}</span><span><i style="background:#9BE8B9"></i>${tr('gas parziale')}</span><span><i style="background:#97918a"></i>${tr('senza pedali')}</span>${hasB?`<span>- - A</span>`:''}`;
  if(m==='bal')return `<span><i style="background:#3D8BFF"></i>${tr('Sottosterzo')}</span><span><i style="background:#FF4D5A"></i>${tr('Sovrasterzo')}</span><span><i style="background:#88837e"></i>${tr('Neutro')}</span><span class="muted">${tr('sul giro B, per fase di curva · chiaro: oltre la soglia del Race Engineer, pieno: oltre il doppio')}</span>`;
  if(m==='delta')return hasB?`<span><i style="background:#3DD68C"></i>${tr('B guadagna')}</span><span><i style="background:#FF5A5F"></i>${tr('B perde')}</span>${B}`:`<span>${tr('Scegli un riferimento A per il delta')}</span>`;
  if(m==='speed')return `<span><i style="background:linear-gradient(90deg,${TWSPD.join(',')})"></i>${tr('lento → veloce')}</span>${B}`;
  if(m==='gear')return TWGEAR.slice(1,8).map((c,i)=>`<span><i style="background:${c}"></i>${i+1}ª</span>`).join('');
  return B+A+pts;}
function twZoomCorner(c){if(!c)return;const D=TW.D;const st=Math.min(c.brake??c.dApex-150,c.B?.brake??Infinity,c.dApex-120);const a=Math.max(0,st-60),b=Math.min(D.gA.d[D.n-1],Math.max(c.fullThr??0,c.dApex+120)+90);TW.tr.setRange(a,b,true);TW.map.fitRange(Math.round(a/D.step),Math.round(b/D.step));twCursor(c.apex,'corner');}
// the cursor drives everything: map markers, traces, the replay panel (A and B, see replay.js) or the details, the bar
function twCursor(i,src){const D=TW.D;if(!D||i==null)return;i=Math.max(0,Math.min(D.n-1,i));TW.cur=i;const j=twBIdx(D,i);
  TW.map.cursor=i;TW.map.ghost=D.gB&&TW.sync==='t'?j:null;TW.map.draw();if(src!=='tr')TW.tr.setCursor(i,false);
  if(twSide()==='det'){$('#twIns').innerHTML=twInspect(D,i);$('#twWheels').innerHTML=twWheels(D,i,TW.whB);}else if(twSide()==='rp')twCockpit(D,i,j);
  twBarSync(D,i);if(typeof evNow==='function')evNow(D,i);if(typeof twAllCursor==='function')twAllCursor(D,i,j);}
function twChannelPicker(D,list){const all=Object.keys(D.gA.S.ch).filter(n=>!/Dent|Detached|Flag|Light|Impact|Headlights|Ignition|Anti Stall|Finish|Driver Type|Server|Game Phase|Place|Behind|Num |Best |Last |Cur Sector|Marker|Beacon|GPS|Session Elapsed|Lap Start/.test(n));
  const derived=['@power','@gsum','@speedD'];const box=$('#twChList');const draw=q=>{const qq=(q||'').toLowerCase();const items=[...derived,...all].filter(n=>!qq||n.toLowerCase().includes(qq)||tr(twMeta(n)[0]).toLowerCase().includes(qq)).slice(0,80);
    box.innerHTML=items.map(n=>`<label class="chk"><input type="checkbox" data-ch="${esc(n)}"${list.includes(n)?' checked':''}> ${esc(tr(twMeta(n)[0]))} <span class="muted small">${esc(n.startsWith('@')?tr('calcolato'):n)}</span></label>`).join('');
    $$('#twChList [data-ch]').forEach(c=>c.onchange=()=>{const L=[...(LS.get('tw:list',null)||TW_PRE[LS.get('tw:pre','pil')])];const n=c.dataset.ch;const k=L.indexOf(n);if(c.checked&&k<0)L.push(n);if(!c.checked&&k>=0)L.splice(k,1);LS.set('tw:list',L);$$('#twPre button').forEach(x=>x.setAttribute('aria-pressed','false'));TW.tr.set(D,twPanels(D,L),true);});};
  draw('');$('#twQ').oninput=e=>draw(e.target.value);}
// a new file loaded: start again from its best lap
(function(){const r=window.refreshAll;if(typeof r==='function')window.refreshAll=refreshAll=function(){TW.SA=null;TW.auto=true;r();};})();
// arrows move the cursor (shift = 50 m), space plays and pauses the replay, Esc leaves the in-page full screen
document.addEventListener('keydown',e=>{const D=TW.D;if(!D||curView()!=='tele'||e.target.isContentEditable)return;const tag=e.target.tagName;const rp=!!e.target.closest?.('#twRp,#twCk,#twSide');
  // space: play / pause, also when a control of the replay has the focus (it does not press that control again)
  if(e.key===' '&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&(rp&&tag!=='SELECT'||!/^(INPUT|SELECT|TEXTAREA|BUTTON|SUMMARY|A|LABEL)$/.test(tag))){e.preventDefault();twPlay();return;}
  if(e.key==='Escape'&&$('.twmain.twfs')){$('.twmain').classList.remove('twfs');twFsBtn();return;}
  if(e.key==='Escape'&&TW.lock){TW.lock=false;return;}
  if(/^(INPUT|SELECT|TEXTAREA)$/.test(tag))return;
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();twCursor(Math.max(0,Math.min(D.n-1,(TW.cur||0)+(e.key==='ArrowRight'?1:-1)*(e.shiftKey?50:5))),'key');}});

(function(){const st=document.createElement('style');st.textContent=`
.tw2{display:flex;flex-direction:column;gap:12px}
.twhead{padding:14px 16px}.twtitle{display:flex;align-items:flex-end;gap:16px;flex-wrap:wrap;margin-bottom:10px}.twtitle .ey{font:600 var(--t1) var(--f-mono);letter-spacing:.2em;color:var(--lapA);text-transform:uppercase}
.twtitle h2{margin:2px 0 0;font:700 var(--t6) var(--f-body);letter-spacing:.03em;text-transform:uppercase}.twtitle h2 span{font:400 var(--t3) var(--f-mono);color:var(--muted);text-transform:none;letter-spacing:0}
.twbest{margin-left:auto;text-align:right}.twbest span{display:block;font:600 var(--t1) var(--f-body);letter-spacing:.18em;color:var(--muted);text-transform:uppercase}.twbest b{font:600 var(--t6) var(--f-mono);color:var(--best)}.twbest small{display:block;font:var(--t1) var(--f-mono);color:var(--muted)}
.twlaps{display:flex;align-items:flex-end;gap:10px;margin-top:8px;flex-wrap:wrap}.twlaps .tag{width:26px;height:26px;display:grid;place-items:center;font:700 var(--t4) var(--f-body);color:#080605;border-radius:var(--r1);align-self:center}.twlaps .tag.a{background:var(--lapA)}.twlaps .tag.b{background:var(--lapB)}
.twlaps .f{min-width:230px;max-width:320px}.twlaprow{display:flex;gap:6px;flex-wrap:wrap;flex:1;min-width:0}
.twlap{display:flex;flex-direction:column;align-items:flex-start;gap:1px;padding:5px 9px;border:1px solid var(--line);background:var(--panel2);color:var(--ink);cursor:pointer;border-radius:var(--r1);min-width:104px;font:inherit}
.twlap:hover{border-color:#55504b}.twlap .n{font:600 var(--t1) var(--f-body);letter-spacing:.14em;color:var(--muted)}.twlap b{font:600 var(--t4) var(--f-mono)}.twlap .ss{display:flex;gap:5px;font:var(--t1) var(--f-mono);color:var(--muted)}.twlap .ss i{font-style:normal}.twlap .ss i.p{color:var(--best)}
.twlap.inv b{color:var(--bad)}.twlaps:nth-child(2) .twlap.on{border-color:var(--lapA);box-shadow:inset 0 0 0 1px var(--lapA),0 0 14px -4px var(--lapA)}.twlaps:nth-child(3) .twlap.on{border-color:var(--lapB);box-shadow:inset 0 0 0 1px var(--lapB),0 0 14px -4px var(--lapB)}
.twmain{display:grid;grid-template-columns:minmax(0,1.65fr) minmax(320px,1fr);gap:12px}
.twmapp{padding:0;display:flex;flex-direction:column;min-height:620px}.twbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 10px;border-bottom:1px solid var(--line)}.twbar .sp{flex:1}.twbar select{width:auto}
.twmapw{position:relative;flex:1;min-height:600px;background:radial-gradient(800px 500px at 50% 40%,rgba(0,200,255,.05),transparent 70%),#0f0c0a}
#twMap{position:absolute;inset:0;width:100%;height:100%;cursor:crosshair;touch-action:none}
.twfoot{display:flex;flex-wrap:wrap;align-items:center;gap:8px 18px;padding:8px 12px;border-top:1px solid var(--line);background:rgba(9,8,6,.6)}
.twih .up,.twit .up,.twsum .up{color:var(--bad)}.twih .dn,.twit .dn,.twsum .dn{color:var(--good)}
.twleg{display:flex;flex-wrap:wrap;gap:10px;font:var(--t1) var(--f-mono);color:var(--ink2)}.twleg i{display:inline-block;width:14px;height:4px;margin-right:5px;vertical-align:middle}
.twins{max-height:680px;overflow:auto}.twih{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:10px}.twih div{background:var(--panel2);padding:6px 8px;border:1px solid var(--line)}.twih span{display:block;font:600 var(--t1) var(--f-body);letter-spacing:.14em;color:var(--muted);text-transform:uppercase}.twih b{font:600 var(--t4) var(--f-mono)}
table.twit{width:100%;margin-bottom:8px;font:var(--t1) var(--f-mono)}table.twit th{font-size:var(--t1);text-align:right;padding:4px 6px}table.twit th:first-child{text-align:left}table.twit td{padding:3px 6px;text-align:right;white-space:nowrap}table.twit td:first-child{text-align:left;font-family:var(--f-body);color:var(--ink2);white-space:normal}
table.twit .a{color:var(--lapA)}table.twit .b{color:var(--lapB)}table.twit .u{color:var(--muted);font-size:var(--t1);text-align:left}
.twcar{display:grid;align-items:center;grid-template-columns:1fr 92px 1fr;grid-template-rows:auto auto;gap:6px;margin-bottom:10px}.twcarv{grid-row:1/3;grid-column:2;width:100%;height:auto;display:block}
.twcar>.twty:nth-child(1){grid-column:1;grid-row:1}.twcar>.twty:nth-child(2){grid-column:3;grid-row:1}.twcar>.twty:nth-child(4){grid-column:1;grid-row:2}.twcar>.twty:nth-child(5){grid-column:3;grid-row:2}
.twty{background:var(--panel2);border:1px solid var(--line);padding:6px 7px;font:var(--t1) var(--f-mono)}.twty .tt{display:flex;justify-content:space-between;margin-bottom:4px}.twty .tt b{font:700 var(--t3) var(--f-body)}.twty .tt span{color:var(--muted)}
.twty .bars{display:flex;gap:2px;margin-bottom:4px}.twty .bars i{flex:1;font-style:normal;text-align:center;color:#080605;font-weight:700;padding:3px 0;font-size:var(--t1)}.twty .kv{display:flex;justify-content:space-between;line-height:1.5}.twty .kv span{color:var(--muted)}
.twty .gb{height:4px;background:rgba(255,255,255,.08);margin:2px 0 3px}.twty .gb i{display:block;height:100%;background:linear-gradient(90deg,#35C46A,#E8B23A 80%,#E0403A)}
.twtr{padding:0}#twTr{display:block;width:100%;cursor:crosshair;touch-action:none}.twov{display:block;width:100%;height:26px;border-top:1px solid var(--line);cursor:ew-resize}
.twadd .menu-list{width:340px;max-height:420px;overflow:auto;padding:8px}.twadd .menu-list input[type=text]{width:100%;margin-bottom:6px}.twadd .chk{display:block;padding:3px 0;font-size:var(--t2)}
.twlow{display:grid;grid-template-columns:minmax(0,1.65fr) minmax(320px,1fr);gap:12px}.twlow .tw{overflow-x:auto}@media (max-width:1600px){.twlow{grid-template-columns:1fr}.twside{display:grid;grid-template-columns:1fr 1fr}}.twside{display:flex;flex-direction:column;gap:12px}#twGG{width:100%;height:300px;display:block}
table.twct{width:100%;font:var(--t1) var(--f-mono)}table.twct td,table.twct th{padding:5px 7px;text-align:right;white-space:nowrap}table.twct td:first-child,table.twct th:first-child,table.twct .l{text-align:left}table.twct td.l{white-space:normal;min-width:220px;color:var(--ink2)}
table.twct small{margin-left:4px;font-size:var(--t1)}table.twct small.up,table.twct b.dn{color:var(--good)}table.twct small.dn,table.twct b.up{color:var(--bad)}table.twct tr[data-c]{cursor:pointer}
.twsum{display:grid;grid-template-columns:1fr;gap:0}.twsum div{display:grid;grid-template-columns:1fr auto auto 64px;gap:10px;align-items:baseline;padding:4px 0;border-bottom:1px solid rgba(255,255,255,.04);font:var(--t1) var(--f-mono)}.twsum span{font-family:inherit;color:var(--ink2)}
.twsum b.a{color:var(--lapA);font-weight:600}.twsum b.b{color:var(--lapB);font-weight:600}.twsum small{color:var(--muted);margin-left:3px;font-size:var(--t1)}.twsum em{font-style:normal;text-align:right}
@media (max-width:1100px){.twmain,.twlow{grid-template-columns:1fr}.twins{max-height:none}}
`;document.head.appendChild(st);})();
