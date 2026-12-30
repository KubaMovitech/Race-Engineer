// Run from anywhere with node tools/test_archive.js. No connection to LMU or npm packages needed.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const store={items:[]},cache=new Map();
const C=vm.createContext({
  store,byId:id=>store.items.find(s=>s.id===id),LIBV:{ld:[]},
  LS:{get:(k,d)=>cache.get(k)??d,set:(k,v)=>cache.set(k,v)},
  LAB_W:['FL','FR','RL','RR'],labAt:(g,n,d)=>g.S.ch[n]+d,
  libTrack:()=>null,tr:x=>x,setTimeout
});
const code=file=>fs.readFileSync(path.join(__dirname,'..','app',file+'.js'),'utf8');
for(const [file,keys] of [['ui28',['SHOPS','shopOfFile']],['ui40',['ldName','ldIsRef']],['ui48',['libNorm','RES_SESS','resSessName']],['ui1',['extOf']],['ui4',['isRef']]]){
  const lines=code(file).split('\n');
  for(const key of keys){
    const i=lines.findIndex(s=>s.startsWith('function '+key+'(')||s.startsWith('const '+key+'='));
    assert.ok(i>=0,key);let l=lines[i];if(key==='SHOPS')l+='\n'+lines[i+1];vm.runInContext(l,C);
  }
}
for(const f of ['core','chq','duck','srcmatch','runinfo','archive','garage'])vm.runInContext(code(f),C,{filename:f+'.js'});
const ldIsRef=vm.runInContext('ldIsRef',C);
const a={p:'a.ld',date:'13/12/2026',time:'23:16:15',venue:'Monza',car:'Genesis',s:123};
const b={...a,p:'b.duckdb',car:''};
assert.equal(C.archiveCandidates([a,b]).get(a.p),b);
for(const diff of [{p:'same.ld'},{w:true},{p:'Riferimenti/b.duckdb'},{collision:true},{changed:true},{car:'Other'},{venue:'Spa'},{date:'14/12/2026'},{time:'23:17:15'},{date:''}]){
  assert.equal(C.archiveCandidates([a,{...b,...diff}]).size,0,JSON.stringify(diff));
}
assert.equal(C.archiveCandidates([a,b,{...b,p:'c.duckdb'}]).size,0);
// the two recordings start up to a few seconds apart and call the track with different names
const near={...b,time:'23:16:16',venue:'Autodromo Nazionale Monza'};
assert.equal(C.archiveCandidates([a,near]).get(a.p),near);
assert.equal(C.archiveCandidates([a,{...near,time:'23:16:22'}]).size,0);
assert.equal(C.runSameTrack('Indianapolis Motor Speedway','Indianapolis Road Course'),true);
assert.equal(C.runSameTrack('Silverstone Circuit','Bahrain International Circuit'),false,'generic words are not a track');
// the shops' files are references wherever they are; the user's are not
for(const p of ['SET:/Bahrain/x.ld','Riferimenti/x.ld','GO V1.4 GMR001 HYP BRN Q MOTEC.ld','LOG:/HYMO 1.5 GMR.ld','BeAlien/Monza Q.duckdb','bA2_Monza.ld'])assert.ok(ldIsRef(p),p);
for(const p of ['LOG:/2026-12-29 - 19-40-19 - Indianapolis Road Course - P1.ld','Bahrain_International_Circuit_P_2026-12-29T18_40_19Z.duckdb'])assert.ok(!ldIsRef(p),p);
assert.ok(C.isRef({id:'x',file:'GO V1.4 Monza.ld'}));assert.ok(!C.isRef({id:'x',file:'Monza P1.ld'}));
// what a run was, from the lists alone: laps and best from the .ldx, the rest from the results of the same session
{
  const T0=new Date(2026,11,29,19,23,13).getTime()/1000,lap=(t,et,c='Hard')=>[t,et,c];
  const f={p:'LOG:/2026-12-29 - 19-40-19 - Indianapolis Road Course - P1.ld',date:'29/12/2026',time:'19:40:19',venue:'Indianapolis Road Course',car:'',s:9,t:T0+2400,laps:3,best:75.841,bestLap:2};
  const res={p:'r.xml',s:5,t:T0+3000,venue:'Indianapolis Motor Speedway',course:'Indianapolis Road Course',me:[{s:'Practice1',t0:T0,n:29,car:'Genesis GMR-001',cls:'Hyper',cpos:1,best:75.8406,
    laps:[lap(null,null,'Medium'),lap(81.39,404,'Medium'),lap(null,1240),lap(75.9108,1388),lap(75.8406,1464),lap(null,1540)]}]};
  const i=C.runInfo([f],null,[res],[{t0:T0+1100,t1:T0+2300,name:'Indianapolis Road Course/HYMO 1.5',track:'Indianapolis Road Course'}]);
  assert.ok(i.res.sure);assert.equal(i.kind,'Prove 1');assert.equal(i.car,'Genesis GMR-001');assert.equal(i.laps,3);assert.equal(i.pos,1);
  assert.deepEqual([...i.times.map(l=>l.time)],[75.9108,75.8406,null]);assert.deepEqual([...i.tyres],['Hard']);assert.equal(i.setup.name,'Indianapolis Road Course/HYMO 1.5');assert.ok(!i.short);
  assert.equal(C.runInfo([f],null,[{...res,course:'Monza',venue:'Monza'}],[]).res,null);
  assert.equal(C.runInfo([f],null,[{...res,t:T0+600}],[]).res,null,'results closed before the run');
  // another best lap: same track and time, but the laps are not claimed
  const j=C.runInfo([{...f,best:75.65}],null,[res],[]);assert.ok(j.res&&!j.res.sure);assert.equal(j.times.length,0);assert.equal(j.best,75.65);
  assert.ok(C.runInfo([{...f,best:undefined,bestLap:undefined,laps:1}],null,[],[]).short);
  assert.ok(!C.runInfo([{...f,best:undefined,bestLap:undefined,laps:undefined}],null,[],[]).short,'laps not known are not zero');
  C.LIBV.ld=[f];C.LIBV.res=[res,{...res,p:'solo.xml',t:T0-7200,me:[{...res.me[0],t0:T0-9000}]}];C.LIBV.at=1;
  const R=C.archiveRows();assert.equal(R.length,2);assert.ok(R[1].xml,'a session with only the results is listed too');assert.equal(R[1].info.best,75.8406);
  C.LIBV.res=[];C.LIBV.at=2;
}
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
// A = the reference (the best), B = the lap to look at: the same rule on every page
{const l=(i,time,o)=>({i,num:i,time,type:'lanciato',complete:true,...o}),Q={laps:[l(0,99,{type:'uscita'}),l(1,90.5),l(2,90.1),l(3,89,{invalid:true}),l(4,90.9),{i:5,complete:false}]};Q.best=Q.laps[2];
  const p=(...a)=>{const r=C.lapPair(Q,...a);return [r.A?.i,r.B?.i];};
  assert.deepEqual(p(),[2,1],'best against the next valid one, never the cut lap');assert.deepEqual(p(Q.laps[4]),[2,4]);assert.deepEqual(p(Q.laps[2]),[1,2],'the best against the best of the others');
  assert.deepEqual(p(null,[Q.laps[4]]),[4,undefined]);assert.deepEqual(p(Q.laps[4],[Q.laps[4]]),[undefined,4]);
  Q.best=null;assert.deepEqual(p(),[2,1]);}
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
