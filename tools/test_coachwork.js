// node tools/test_coachwork.js
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const source=file=>readFileSync(join(__dirname,'..','app',file),'utf8');
const env=vm.createContext({VD_W:['FL','FR','RL','RR']});
vm.runInContext(source('pose3d.js').split('// ---------- page ----------')[0]+'\n'+source('coachwork.js')+'\nthis.spec=CW_SPEC;',env);
const {cwDetect,cwBuild,cwWheel,p3Wheel,p3Plane,p3Floor,spec}=env;
for(const [car,key] of [
  ['Ferrari 499P #51','f499'],['499 P','f499'],['Ferrari 499P Modificata','proto'],
  ['Ferrari_499P_2024','f499'],['Porsche_911_GT3_R_992','p992'],
  ['Genesis #397','proto'],['911 GT3 R (992)','p992'],['911 LMGT3 R 992','p992'],
  ['Porsche 911 992 GT3 RS','proto'],['911 GT3 Cup 992','proto'],['Porsche 911 RSR','proto'],
  ['911 GT3 R (991)','proto'],['963','proto'],['Porsche 911 GT3 R','proto'],['','proto']
]){
  assert.equal(cwDetect({meta:{car}}),key,car);
  assert.equal(cwDetect({meta:{carTwin:car}}),key);
}
assert.equal(cwDetect(null),'proto');
assert.equal(cwDetect({merged:{d:{car:'Ferrari 499P'}},meta:{car:'Hypercar'}}),'f499');
const sample={rh:{FL:39,FR:46,RL:51,RR:68}};
const saved=JSON.stringify(sample),fit=p3Plane(sample);
assert.equal(fit.FL+fit.RR,fit.FR+fit.RL);
assert.equal(fit.FL+fit.FR,85);
assert.equal(fit.RL+fit.RR,119);
for(const model of ['f499','p992']){
  const mesh=cwBuild(model);
  const n=mesh.S.length;
  assert.ok(n>30000&&n<500000);
  assert.equal(n%3,0);
  assert.equal(mesh.K.length,n);
  for(const name of ['P','N','C'])assert.equal(mesh[name].length,3*n);
  for(const part of Object.values(mesh))assert.ok(part.every(Number.isFinite));
  assert.ok(mesh.S.includes(0)&&mesh.S.includes(1));
  assert.ok(mesh.P.every(x=>Math.abs(x)<3));
  assert.ok(mesh.K.some(x=>x>1.3));
  for(const key of env.VD_W){
    const w=cwWheel(model,key);
    assert.equal(Math.abs(w.z),spec[model].wb/2);
    assert.equal(Math.abs(w.x),spec[model].track/2);
    assert.ok(p3Wheel(key,[77,79,80],model).every(f=>f.s===0));
    for(const E of [1,5]){
      const y=p3Floor(sample,w.x,w.z,{model,E});
      assert.ok(Math.abs(y-fit[key]*E/1000)<1e-8);
    }
  }
  console.log(spec[model].title, n/3, 'static triangles');
}
assert.equal(JSON.stringify(sample),saved);

// The assets built in modelli/: the reader of the app must give back whole meshes that agree with the wheel positions of the
// readouts (+X is the left side of the car), stand on the ground and stay out of the Muretto page.
const {inflateRawSync}=require('node:zlib');
vm.runInContext('var TextDecoder=TD;'+source('car3d.js').split('const CW_VS=')[0]+'\nthis.PART=CW_PART;this.MATS=CW_MATS;',Object.assign(env,{TD:TextDecoder}));
const CARS={proto:[4.9,5.15],f499:[5.0,5.15],p992:[4.55,4.85]};
for(const [model,[short,long]] of Object.entries(CARS)){
  const raw=inflateRawSync(Buffer.from(source(`cars/${model}.b64`),'base64')),buf=raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length);
  const {head,parts}=env.cwParse(buf),K=head.ext/head.pq,by=Object.fromEntries(parts.map(p=>[p.name,p]));
  assert.throws(()=>env.cwParse(buf.slice(0,buf.byteLength-7)),model+': un asset troncato va rifiutato');
  assert.deepEqual(Object.keys(by).sort(),['brakeF','brakeR','centre','half','wheelF','wheelR']);
  assert.ok(head.mats.length>=18&&head.mats.length<=env.MATS,'materiali oltre gli uniform dello shader');
  const box={},tris={};
  for(const {name,n,t,vb,ib} of parts){
    const P=new Int16Array(vb),B=new Uint8Array(vb),lo=[9,9,9],hi=[-9,-9,-9],used=new Uint8Array(n);tris[name]=t;
    assert.ok(n<=65535&&ib.length===3*t&&P.length===6*n,name);
    for(let i=0;i<n;i++){for(let c=0;c<3;c++){const v=P[i*6+c]*K;lo[c]=Math.min(lo[c],v);hi[c]=Math.max(hi[c],v);}assert.ok(B[i*12+10]<head.mats.length,name+': materiale');}
    let flat=0;for(let i=0;i<ib.length;i+=3){const [a,b,c]=[ib[i],ib[i+1],ib[i+2]];used[a]=used[b]=used[c]=1;if(a===b||b===c||a===c)flat++;}
    assert.ok(flat<=t*.001,`${model} ${name}: ${flat} triangoli degeneri`);assert.ok(used.every(Boolean),`${model} ${name}: vertici non usati`);
    box[name]={lo,hi};
  }
  // half body on the left side only, mirrored by the renderer (the radiator mesh of the 499P crosses its twin by 4 cm inside the nose)
  assert.ok(box.half.lo[0]>-.05,'half: '+box.half.lo[0]);
  const y=Math.min(box.half.lo[1],box.centre.lo[1]),len=Math.max(box.half.hi[2],box.centre.hi[2])-Math.min(box.half.lo[2],box.centre.lo[2]),wide=2*box.half.hi[0];
  assert.ok(len>short&&len<long,`${model}: lunghezza ${len}`);assert.ok(wide>1.95&&wide<2.07,`${model}: larghezza ${wide}`);assert.ok(y>-.02&&y<.12,`${model}: fondo ${y}`);
  assert.ok(Math.abs(head.wb-spec[model].wb)<1e-6,'passo uguale a quello delle letture');
  for(const [ax,hub,r] of [['wheelF',head.hubF,head.rF],['wheelR',head.hubR,head.rR]]){
    const {lo,hi}=box[ax];assert.ok(Math.abs(hi[1]-r)<.006&&Math.abs(lo[1]+r)<.006&&Math.abs(hi[2]-r)<.006,`${model} ${ax}: il perno non è al centro`);
    assert.ok(hub[0]>.7,'il lato sinistro è +X');assert.ok(Math.abs(Math.abs(hub[2])-head.wb/2)<.002);assert.ok(Math.abs(hub[1]-r)<.02,`${model} ${ax}: ruota a terra`);
    assert.ok(Math.sign(hub[2])===(ax==='wheelF'?1:-1));
  }
  const all=2*(tris.half+tris.wheelF+tris.wheelR+tris.brakeF+tris.brakeR)+tris.centre;
  console.log(spec[model].title,all,'triangles from the asset ·',len.toFixed(3),'×',wide.toFixed(3),'m');
}
const recipe=source('build.sh'),muretto=recipe.slice(recipe.indexOf('MURETTO='));
assert.ok(!/car3d|coachwork|garage|cars\//.test(muretto),'il Muretto non deve contenere le vetture');
// the two cars from above are images, the only drawing of a car the Muretto has: they must stay light
const top=vm.runInNewContext(source('cartop.js')+';CAR_ALTO'),kb=source('cartop.js').length/1024;
assert.ok(kb<130,'immagini dall\'alto troppo pesanti: '+kb.toFixed(0)+' KB');
for(const k of ['f499','p992']){assert.match(top[k].img,/^data:image\/webp;base64,/);
  for(const [w,[x,y]] of Object.entries(top[k].w)){assert.equal(x<100,w[1]==='L',k+w);assert.equal(y<200,w[0]==='F',k+w);}}
console.log('OK · car matching, mesh buffers, ride plane, unsprung wheels, 1× and 5×, built assets');
