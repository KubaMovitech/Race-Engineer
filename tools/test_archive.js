// Run from anywhere with node tools/test_archive.js. No connection to LMU or npm packages needed.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const store={items:[]},cache=new Map();
const C=vm.createContext({
  store,byId:id=>store.items.find(s=>s.id===id),LIBV:{ld:[]},
  LS:{get:(k,d)=>cache.get(k)??d,set:(k,v)=>cache.set(k,v)},
  LAB_W:['FL','FR','RL','RR'],labAt:(g,n,d)=>g.S.ch[n]+d,
  libTrack:()=>null,setTimeout
});
const code=file=>fs.readFileSync(path.join(__dirname,'..','app',file+'.js'),'utf8');
for(const [file,keys] of [['ui40',['ldName','ldIsRef']],['ui48',['libNorm']],['ui1',['extOf']]]){
  const lines=code(file).split('\n');
  for(const key of keys){
    const l=lines.find(s=>s.startsWith('function '+key+'(')||s.startsWith('const '+key+'='));
    assert.ok(l,key);vm.runInContext(l,C);
  }
}
for(const f of ['core','chq','duck','srcmatch','archive','garage'])vm.runInContext(code(f),C,{filename:f+'.js'});
const a={p:'a.ld',date:'13/12/2026',time:'23:16:15',venue:'Monza',car:'Genesis',s:123};
const b={...a,p:'b.duckdb',car:''};
assert.equal(C.archiveCandidates([a,b]).get(a.p),b);
for(const diff of [{p:'same.ld'},{w:true},{p:'Riferimenti/b.duckdb'},{collision:true},{changed:true},{car:'Other'},{venue:'Spa'},{date:'14/12/2026'},{time:'23:17:15'},{date:''}]){
  assert.equal(C.archiveCandidates([a,{...b,...diff}]).size,0,JSON.stringify(diff));
}
assert.equal(C.archiveCandidates([a,b,{...b,p:'c.duckdb'}]).size,0);
C.LIBV.ld=[a,b];assert.equal(C.archiveRows().length,1);assert.ok(C.archiveRows()[0].suggested);
const make=(f,fmt)=>({kind:'ld',file:f.p,size:f.s,id:'ld:'+f.p,meta:{...f,fmt},ch:{},cache:new Map(),laps:[]});
const P=make(a,'ld'),D=make(b,'duckdb'),D2=make({...b,p:'c.duckdb'},'duckdb');
C.srcSet(P,D,'split');assert.equal(C.archiveRows().length,2);
C.srcSet(P,D,null);store.items.push(P,D);
assert.equal(C.archiveRows().length,2,'two loaded recordings still need a real match');
const good=(P,D)=>({P,D,st:'ok',pairs:[[0,0],[1,1]],checks:[],off:0,drift:0,ev:0});
C.srcMatch=good;C.srcLink();
assert.equal(C.archiveRows().length,1);assert.equal(C.archiveRows()[0].link.P,P);
store.items.push(D2);C.srcLink();
assert.equal(C.archiveRows().length,3);assert.ok(P.srcAmbiguous&&D.srcAmbiguous&&D2.srcAmbiguous);
C.srcSet(P,D2,'pair');C.srcLink();assert.equal(C.srcOf(P).D,D2);assert.equal(C.srcOf(D),null);
C.srcSet(P,D,'pair');C.srcLink();assert.equal(C.srcOf(P).D,D);assert.equal(C.srcOf(D2),null);
store.items.splice(0,1);C.srcLink();assert.ok(!C.srcOf(D)&&!C.srcOf(D2),'same formats must stay separate');
const lap=(i,time,invalid=false)=>({i,num:i,time,complete:true,type:'lanciato',invalid});
const laps=[lap(1,92,true),lap(2,94),lap(3,95)],S={best:laps[1]};
assert.equal(C.archivePair(S,laps).B,laps[2]);
C.archiveChoose(S,laps,'A',laps[2]);
assert.equal(C.archivePair(S,laps).A,laps[2]);assert.equal(C.archivePair(S,laps).B,laps[1]);
C.archiveChoose(S,laps,'B',laps[0]);assert.equal(C.archivePair(S,laps).B,laps[0]);
assert.equal(C.archivePair(S,[laps[1]]).B,undefined);
const g={S:{ch:{'Ride Height FL':1,'Ride Height FR':3,'Ride Height RL':5,'Ride Height RR':7},deadCh:{}}};
assert.deepEqual([...C.garageSample(g,2).vals],[3,5,7,9,4,8,4]);
g.S.deadCh['Ride Height FL']=true;
assert.ok(Number.isNaN(C.garageSample(g,2).rhF));assert.ok(Number.isNaN(C.garageSample(g,2).vals[6]));
assert.ok(Number.isNaN(C.garageSample(g,2).t.FL[1]));
let running=0,peak=0;C.duckRead=async n=>{
  running++;peak=Math.max(peak,running);
  await new Promise(resolve=>setTimeout(resolve,5));running--;
  if(!n)throw Error('test');return n;
};
(async()=>{
  const results=await Promise.allSettled([C.parseDuck(1),C.parseDuck(0),C.parseDuck(3)]);
  assert.equal(peak,1);assert.equal(results[1].status,'rejected');assert.equal(results[2].value,3);
  console.log('OK · session grouping, manual pairing, A/B selection, 3D readings and DuckDB queue');
})().catch(err=>{console.error(err);process.exitCode=1;});
