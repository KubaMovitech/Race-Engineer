// ================= VETTURE 3D: modelli costruiti in modelli/ (Blender) e disegnati qui =================
// Ogni vettura è un asset locale compresso dentro la pagina (<script id="car-…">, aggiunto da build.sh). Si decodifica
// solo quando la vista 3D la chiede; se manca o il browser non sa leggerla resta il generatore di coachwork.js.
// Vertice da 12 byte: posizione int16×3, normale ottaedrica int16×2, materiale e occlusione uint8. La posa (piano delle
// quattro altezze) e i colori delle gomme sono uniform: fra un fotogramma e l'altro non si carica alcun buffer.
// CW_MATS: colori per vettura, uguale a MAX_MATS in modelli/common.py (gli asset ne usano da 18 a 24).
const CW_MATS=24,CW_LIB={},CW_PART={half:0,centre:1,wheelF:2,wheelR:3,brakeF:4,brakeR:5};
function cwParse(buf){
  const u8=new Uint8Array(buf),dv=new DataView(buf),hl=dv.getUint32(0,true);
  const head=JSON.parse(new TextDecoder().decode(u8.subarray(4,4+hl)));let at=4+hl;
  const parts=head.parts.map(([name,n,t])=>{
    const vb=new ArrayBuffer(n*12),s=new Int16Array(vb),b=new Uint8Array(vb);
    // quote e normali: differenze a zig-zag, byte bassi e alti in flussi separati
    for(let c=0;c<5;c++){let v=0;const lo=at,hi=at+n;for(let i=0;i<n;i++){const z=u8[lo+i]|u8[hi+i]<<8;v+=(z>>>1)^-(z&1);s[i*6+c]=v;}at+=2*n;}
    for(let i=0;i<n;i++)b[i*12+10]=u8[at+i];at+=n;
    for(let i=0,v=0;i<n;i++){v=(v+u8[at+i])&255;b[i*12+11]=v;}at+=n;
    const m=3*t,ib=new Uint16Array(m);let top=-1;
    for(let i=0;i<m;i++){const f=top+1-(u8[at+i]|u8[at+m+i]<<8|u8[at+2*m+i]<<16);ib[i]=f;if(f>top)top=f;}at+=3*m;
    if(top>=n||n>65535)throw new Error('asset 3D non valido: '+name);
    return {name,n,t,vb,ib};});
  if(at!==u8.length)throw new Error('asset 3D incompleto');
  return {head,parts};
}
async function cwInflate(b64){
  const s=atob(b64.trim()),z=new Uint8Array(s.length);for(let i=0;i<s.length;i++)z[i]=s.charCodeAt(i);
  return new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
}
// stato di un modello: undefined → da chiedere, {wait} → in lettura, {head,parts} → pronto, {fail} → si usa il generatore
function cwAsset(model,done){
  const a=CW_LIB[model];if(a){if(a.wait&&done)a.wait.push(done);return a;}
  const el=typeof document!=='undefined'?document.getElementById('car-'+model):null;
  if(!el||typeof DecompressionStream==='undefined')return CW_LIB[model]={fail:el?'decodifica non disponibile':'asset assente'};
  const w=CW_LIB[model]={wait:done?[done]:[]};
  cwInflate(el.textContent).then(b=>{CW_LIB[model]=cwParse(b);},e=>{throw e;}).catch(e=>{console.warn('3D',model,e);CW_LIB[model]={fail:'asset non leggibile'};}).then(()=>w.wait.forEach(f=>f()));
  return w;
}

const CW_VS=`attribute vec3 aP;attribute vec2 aN;attribute vec2 aM;
uniform mat4 m;uniform vec4 rh;uniform vec2 dim;uniform vec4 uO;uniform vec3 uK;uniform vec4 uC[${CW_MATS}];uniform vec4 uR[${CW_MATS}];
varying vec3 vp;varying vec3 vn;varying vec3 vl;varying vec4 vc;varying vec4 vr;varying float va;
void main(){vec3 l=aP*uK.x;vec2 o=aN*uK.y;vec3 n=vec3(o,1.0-abs(o.x)-abs(o.y));
if(n.z<0.0)n.xy=(1.0-abs(n.yx))*vec2(n.x>=0.0?1.0:-1.0,n.y>=0.0?1.0:-1.0);
vec3 q=vec3(l.x*uO.w,l.y,l.z)+uO.xyz;
if(uK.z>0.0){float u=clamp(0.5-q.x/dim.x,-0.5,1.5),v=q.z/dim.y+0.5;q.y+=mix(mix(rh.x,rh.y,u),mix(rh.z,rh.w,u),v);}
int i=int(aM.x+0.5);vc=uC[i];vr=vec4(uR[i].xyz,aM.x);va=aM.y/252.0;
vl=l;vp=q;vn=vec3(n.x*uO.w,n.yz);gl_Position=m*vec4(q,1.0);}`;
// Studio fotografico calcolato: un pannello alto, due laterali e due di testa. I riflessi partono dal punto colpito, quindi
// scorrono sulla carrozzeria ruotandola. Vernice e carbonio hanno un secondo strato lucido.
const CW_FS=`#extension GL_OES_standard_derivatives : enable
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec3 eye;uniform vec3 uH[3];uniform float uW;
varying vec3 vp;varying vec3 vn;varying vec3 vl;varying vec4 vc;varying vec4 vr;varying float va;
float slab(vec2 p,vec2 h,float b){vec2 e=clamp((h-abs(p))/b*0.5+0.5,0.0,1.0);e=e*e*(3.0-2.0*e);return e.x*e.y*min(1.0,h.x/b)*min(1.0,h.y/b);}
vec3 studio(vec3 o,vec3 r,float a){float s=0.022+a*1.15;
vec3 c=mix(vec3(0.050,0.056,0.066),vec3(0.13,0.142,0.16),smoothstep(-0.1,0.95,r.y));
if(r.y<0.0){vec2 g=o.xz-r.xz*o.y/min(r.y,-0.02);float f=smoothstep(0.0,1.4,length(max(abs(g)-vec2(0.80,2.1),0.0)));c=mix(c,vec3(0.010,0.011,0.013)+vec3(0.040,0.043,0.049)*f,smoothstep(0.0,-0.06-a*0.5,r.y));}
if(r.y>0.03){float t=(4.3-o.y)/r.y;c+=vec3(1.0,0.985,0.95)*4.6*slab(o.xz+r.xz*t,vec2(0.50,3.1),t*s);}
if(abs(r.x)>0.03){float t=(4.5-o.x*sign(r.x))/abs(r.x);c+=(r.x>0.0?vec3(2.5,2.55,2.7):vec3(2.0,2.1,2.3))*slab(o.zy+r.zy*t-vec2(0.0,2.35),vec2(3.2,0.42),t*s);}
if(abs(r.z)>0.03){float t=(6.2-o.z*sign(r.z))/abs(r.z);c+=vec3(1.9,1.95,2.05)*slab(o.xy+r.xy*t-vec2(0.0,2.25),vec2(2.1,0.36),t*s);}
return c;}
void main(){vec3 N=normalize(vn),V=normalize(eye-vp);float nv=dot(N,V);if(nv<0.0){N=-N;nv=-nv;}nv=max(nv,0.02);
int id=int(vr.w+0.5);vec3 base=vc.rgb;float metal=vc.a,rough=vr.x,coat=vr.y,ao=va;vec3 glow=vec3(0.0);
if(id==2){vec3 w=abs(N);vec2 t=(w.y>w.x&&w.y>w.z?vl.xz:w.x>w.z?vl.zy:vl.xy)*62.0;
#ifdef GL_OES_standard_derivatives
float f=1.0-smoothstep(0.18,0.55,max(length(dFdx(t)),length(dFdy(t))));
#else
float f=0.0;
#endif
float k=step(0.5,fract((floor(t.x)+floor(t.y))*0.25+0.01));base*=mix(1.0,0.55+1.35*k,f);rough=mix(rough,0.34+0.16*k,f);}
else if(id==13){vec2 t=(abs(N.z)>0.6?vl.xy:vl.zy)*70.0;t.x+=0.5*mod(floor(t.y),2.0);
#ifdef GL_OES_standard_derivatives
float f=1.0-smoothstep(0.25,0.8,max(length(dFdx(t)),length(dFdy(t))));
#else
float f=0.0;
#endif
float h=smoothstep(0.30,0.40,length(fract(t)-0.5));base*=mix(0.8,0.15+1.6*h,f);ao*=mix(0.75,0.35+0.65*h,f);}
else if(id==8&&uW>0.0){float x=vl.x/uW;vec3 h=x<-0.333?uH[0]:x<0.333?uH[1]:uH[2];float g=min(abs(abs(x)-0.333),1.0);base=h*smoothstep(0.012,0.03,g);glow=base*0.30;base*=0.62;ao=mix(ao,1.0,0.35);}
vec3 R=reflect(-V,N);float a=rough*rough;
float dn=0.5+0.5*N.y;vec3 E=vec3(0.15,0.158,0.175)*(0.45+0.75*dn)+vec3(1.0,0.985,0.95)*0.86*pow(max(0.0,N.y*0.84+0.16),1.4)+vec3(0.215,0.222,0.24)*N.x*N.x+vec3(0.15,0.155,0.17)*N.z*N.z;
vec3 F0=mix(vec3(0.04),base,metal);
vec4 q=rough*vec4(-1.0,-0.0275,-0.572,0.022)+vec4(1.0,0.0425,1.04,-0.04);float a4=min(q.x*q.x,exp2(-9.28*nv))*q.x+q.y;vec2 ab=vec2(-1.04,1.04)*a4+q.zw;
float so=clamp(pow(nv+ao,exp2(-16.0*a-1.0))-1.0+ao,0.0,1.0);
vec3 col=base*(1.0-metal)*E*ao*ao*0.9+base*(1.0-metal)*E*ao*0.1+(studio(vp,R,a)+vec3(0.10,0.104,0.112)*rough*metal)*(F0*ab.x+ab.y)*so;
if(coat>0.0){float fc=(0.04+0.96*pow(1.0-nv,5.0))*coat;col=col*(1.0-fc)+studio(vp,R,0.0018)*fc*so;}
if(vr.z>0.0)col=base*1.9+studio(vp,R,0.02)*0.03;
col+=glow;
col*=1.12;col=clamp(col*(2.51*col+0.03)/(col*(2.43*col+0.59)+0.14),0.0,1.0);
gl_FragColor=vec4(pow(col,vec3(0.4545)),1.0);}`;
// Pavimento: griglia da mezzo metro che sfuma e ombra di contatto sotto scocca e gomme. Niente superfici che coprono la pagina.
const CW_GV=`attribute vec2 aP;uniform mat4 m;varying vec2 g;void main(){g=aP;gl_Position=m*vec4(aP.x,0.0,aP.y,1.0);}`;
const CW_GF=`#extension GL_OES_standard_derivatives : enable
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec4 uF;uniform float uL;varying vec2 g;
void main(){vec2 t=g*2.0;vec2 d=abs(fract(t+0.5)-0.5);
#ifdef GL_OES_standard_derivatives
vec2 w=fwidth(t)*0.9+0.004;
#else
vec2 w=vec2(0.02);
#endif
vec2 l=1.0-smoothstep(vec2(0.0),w,d);float fade=1.0-smoothstep(1.6,5.2,length(g*vec2(1.35,0.85)));
float on=step(0.0,uL),up=abs(uL);fade*=on;float line=max(l.x,l.y)*0.17*fade;   // on the track (uL < 0): only the shadow
float spread=0.30+up*2.2;vec2 e=max(abs(g)-uF.xy+0.30,0.0);float sh=(1.0-smoothstep(0.0,0.42+spread,length(e)))*(0.86-min(up*1.4,0.4));
vec2 c=abs(g);c.y=abs(c.y-uF.w);sh=max(sh,0.92*(1.0-smoothstep(0.02,0.26,length(max(vec2(abs(c.x-uF.z),c.y)-vec2(0.13,0.05),0.0)))));
vec3 base=vec3(0.060,0.068,0.080)*fade*0.55;float a=max(fade*0.55,sh);
gl_FragColor=vec4((base+vec3(0.62,0.68,0.76)*line)*(1.0-sh),clamp(max(a,line),0.0,1.0));}`;
function cwProgram(gl,vs,fs){
  const p=gl.createProgram();for(const [t,s] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);
    if(!gl.getShaderParameter(o,gl.COMPILE_STATUS)&&!gl.isContextLost())throw new Error(gl.getShaderInfoLog(o));gl.attachShader(p,o);}
  gl.linkProgram(p);const u={},a={};
  for(let i=0,n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS)||0;i<n;i++){const k=gl.getActiveUniform(p,i).name;u[k.replace('[0]','')]=gl.getUniformLocation(p,k);}
  for(let i=0,n=gl.getProgramParameter(p,gl.ACTIVE_ATTRIBUTES)||0;i<n;i++){const k=gl.getActiveAttrib(p,i).name;a[k]=gl.getAttribLocation(p,k);}
  return {p,u,a};
}
// programmi e buffer appartengono al contesto: nascono una volta e restano finché la vista è aperta
function cwStage(o){
  if(o.stage)return o.stage;const gl=o.gl;gl.getExtension('OES_standard_derivatives');
  const st=o.stage={car:cwProgram(gl,CW_VS,CW_FS),gnd:cwProgram(gl,CW_GV,CW_GF),quad:gl.createBuffer(),cars:{},H:new Float32Array(9),M:new Float32Array(16),bytes:0};
  gl.bindBuffer(gl.ARRAY_BUFFER,st.quad);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-6,-7,6,-7,-6,7,6,7]),gl.STATIC_DRAW);
  return st;
}
function cwUpload(o,model,A){
  const st=cwStage(o);if(st.cars[model])return st.cars[model];const gl=o.gl,h=A.head;
  const C=new Float32Array(4*CW_MATS),R=new Float32Array(4*CW_MATS);h.mats.forEach((m,i)=>{C.set([m[1],m[2],m[3],m[4]],i*4);R.set([m[5],m[6],m[7],0],i*4);});
  const parts=A.parts.map(p=>{const v=gl.createBuffer(),i=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,v);gl.bufferData(gl.ARRAY_BUFFER,p.vb,gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,i);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,p.ib,gl.STATIC_DRAW);
    st.bytes+=p.vb.byteLength+p.ib.byteLength;return {v,i,n:p.ib.length};});
  return st.cars[model]={C,R,h,parts};
}
const cwLin=v=>v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4);
// una vettura: 11 disegni (scocca specchiata, centro, quattro ruote e quattro freni) sugli stessi buffer
function cwDraw(o,scene,model,A,M,eye){
  const gl=o.gl,st=cwStage(o),car=cwUpload(o,model,A),h=car.h,spec=CW_SPEC[model],s=scene.cur,pl=p3Plane(s),e=scene.E/1000,y0=h.floor;
  for(const k in o.a)gl.disableVertexAttribArray(o.a[k]);
  st.M.set(M);
  const lift=Math.max(0,(pl.FL+pl.FR+pl.RL+pl.RR)/4*e-y0);
  let g=st.gnd;gl.useProgram(g.p);gl.uniformMatrix4fv(g.u.m,false,st.M);gl.uniform4f(g.u.uF,.98,h.len/2,(h.trackF+h.trackR)/4,h.wb/2);gl.uniform1f(g.u.uL,scene.road?-lift-1e-4:lift);
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
  gl.bindBuffer(gl.ARRAY_BUFFER,st.quad);gl.enableVertexAttribArray(g.a.aP);gl.vertexAttribPointer(g.a.aP,2,gl.FLOAT,false,0,0);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  gl.disableVertexAttribArray(g.a.aP);gl.disable(gl.BLEND);gl.depthMask(true);
  g=st.car;gl.useProgram(g.p);const u=g.u,a=g.a;
  gl.uniformMatrix4fv(u.m,false,st.M);gl.uniform4f(u.rh,pl.RL*e-y0,pl.RR*e-y0,pl.FL*e-y0,pl.FR*e-y0);gl.uniform2f(u.dim,spec.track,spec.wb);
  gl.uniform3f(u.eye,eye[0],eye[1],eye[2]);gl.uniform4fv(u.uC,car.C);gl.uniform4fv(u.uR,car.R);
  for(const k of ['aP','aN','aM'])gl.enableVertexAttribArray(a[k]);
  let last=-1;
  const part=(i,x,y,z,m,sprung,half=0)=>{const p=car.parts[i];
    if(last!==i){last=i;gl.bindBuffer(gl.ARRAY_BUFFER,p.v);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,p.i);
      gl.vertexAttribPointer(a.aP,3,gl.SHORT,false,12,0);gl.vertexAttribPointer(a.aN,2,gl.SHORT,false,12,6);gl.vertexAttribPointer(a.aM,2,gl.UNSIGNED_BYTE,false,12,10);}
    gl.uniform4f(u.uO,x,y,z,m);gl.uniform3f(u.uK,h.ext/h.pq,1/h.nq,sprung);gl.uniform1f(u.uW,half);gl.drawElements(gl.TRIANGLES,p.n,gl.UNSIGNED_SHORT,0);};
  part(0,0,0,0,1,1);part(0,0,0,0,-1,1);part(1,0,0,0,1,1);
  // ruote e freni non seguono la scocca. x locale cresce verso l'esterno: interno, centro, esterno valgono per i due lati
  for(const f of [1,0])for(const L of [1,-1]){
    const w=(f?'F':'R')+(L>0?'L':'R'),hub=f?h.hubF:h.hubR,t=s.t[w]||[];
    for(let j=0;j<3;j++){const c=p3Heat(t[j]);for(let k=0;k<3;k++)st.H[j*3+k]=cwLin(c[k]);}
    gl.uniform3fv(u.uH,st.H);part(f?2:3,L*hub[0],hub[1],hub[2],L,0,(f?h.wF:h.wR)/2);
  }
  for(const f of [1,0])for(const L of [1,-1]){const hub=f?h.hubF:h.hubR;part(f?4:5,L*hub[0],hub[1],hub[2],L,0);}
  for(const k of ['aP','aN','aM'])gl.disableVertexAttribArray(a[k]);
}
