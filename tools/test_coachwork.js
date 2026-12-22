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
console.log('OK · car matching, mesh buffers, ride plane, unsprung wheels, 1× and 5×');
