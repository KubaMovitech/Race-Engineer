// The cars seen from above (tyres of the Muretto, Setup Builder, Telemetria), drawn once from the real 3D models of the app
// and saved as two small images in app/cartop.js. To run after a change of the models:
//   node tools/render_alto.js http://localhost:8790/        (the app open in the bridge; needs playwright)
// Same scale for every car: 1 m = 74 units of the 200 × 400 box, nose up. The wheels are not in the image: they are drawn
// by carTopG (ui50.js) at the positions written here, so they can take the colour of the data.
const fs=require('fs'),path=require('path'),{chromium}=require('playwright');
const url=process.argv[2]||'http://localhost:8790/',out=process.argv[3]||path.join(__dirname,'..','app','cartop.js');
const U=74,PX=3,SS=3;   // units per metre, pixels per unit, supersampling
// paint of the drawing: one satin graphite for the whole body, without numbers and logos, so it stands for every Hypercar
// (or GT3) and leaves the colours to the data
const BODY=[.085,.094,.112,.35,.38,.8,0],PAINT={f499:{},p992:{0:BODY,1:[.40,.27,.08,.5,.34,.9,0]}};[0,18,19,20,21,22,23].forEach(i=>PAINT.f499[i]=BODY);
(async()=>{const b=await chromium.launch({channel:'chrome'}),p=await b.newPage();p.setDefaultTimeout(30000);await p.goto(url);await p.waitForFunction(()=>typeof cwAsset==='function');
  const R=await p.evaluate(async({PAINT,U,PX,SS})=>{const res={};
    for(const model of ['f499','p992']){await new Promise(r=>{const a=cwAsset(model,r);if(a.head||a.fail)r();});const A=CW_LIB[model],h=A.head;
      const cv=document.createElement('canvas');cv.width=200*PX*SS;cv.height=400*PX*SS;const gl=cv.getContext('webgl',{alpha:true,antialias:true,preserveDrawingBuffer:true,premultipliedAlpha:true});
      const o={gl,a:{}},st=cwStage(o),car=cwUpload(o,model,A),g=st.car,u=g.u,a=g.a;
      for(const k in PAINT[model]){car.C.set(PAINT[model][k].slice(0,4),k*4);car.R.set([...PAINT[model][k].slice(4),0],k*4);}
      gl.viewport(0,0,cv.width,cv.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);
      const hx=100/U,hz=200/U,M=new Float32Array([-1/hx,0,0,0, 0,0,-.2,0, 0,1/hz,0,0, 0,0,.5,1]);
      gl.useProgram(g.p);gl.uniformMatrix4fv(u.m,false,M);gl.uniform4f(u.rh,0,0,0,0);gl.uniform2f(u.dim,1.7,h.wb);gl.uniform3f(u.eye,0,40,-6);gl.uniform4fv(u.uC,car.C);gl.uniform4fv(u.uR,car.R);
      for(const k of ['aP','aN','aM'])gl.enableVertexAttribArray(a[k]);
      const part=(i,m)=>{const q=car.parts[i];gl.bindBuffer(gl.ARRAY_BUFFER,q.v);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,q.i);gl.vertexAttribPointer(a.aP,3,gl.SHORT,false,12,0);gl.vertexAttribPointer(a.aN,2,gl.SHORT,false,12,6);gl.vertexAttribPointer(a.aM,2,gl.UNSIGNED_BYTE,false,12,10);
        gl.uniform4f(u.uO,0,0,0,m);gl.uniform3f(u.uK,h.ext/h.pq,1/h.nq,0);gl.uniform1f(u.uW,0);gl.drawElements(gl.TRIANGLES,q.n,gl.UNSIGNED_SHORT,0);};
      part(0,1);part(0,-1);part(1,1);
      // down to the final size in one averaged step
      const s=document.createElement('canvas');s.width=200*PX;s.height=400*PX;const c=s.getContext('2d');c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';c.drawImage(cv,0,0,s.width,s.height);
      const r=v=>+v.toFixed(1),w={};for(const [k,hub,rad,wd] of [['F',h.hubF,h.rF,h.wF],['R',h.hubR,h.rR,h.wR]])for(const [e,sg] of [['L',-1],['R',1]])w[k+e]=[r(100+sg*hub[0]*U),r(200-hub[2]*U),r(wd*U),r(2*rad*U)];
      res[model]={title:h.title,img:s.toDataURL('image/webp',.86),w};}
    return res;},{PAINT,U,PX,SS});
  await b.close();
  fs.writeFileSync(out,`// Made by tools/render_alto.js from the 3D models: do not edit by hand. w = wheel centre, width and length in the 200 × 400 box.\nconst CAR_ALTO=${JSON.stringify(R)};\n`);
  for(const k in R)console.log(k,Math.round(R[k].img.length/1024)+' KB',JSON.stringify(R[k].w));})().catch(e=>{console.error(e);process.exit(1);});
