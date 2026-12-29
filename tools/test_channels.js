// node tools/test_channels.js: names of the signals, setup values used on track, encodings of the .svm
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const code=f=>fs.readFileSync(path.join(__dirname,'..','app',f+'.js'),'utf8');
const el=new Proxy(function(){},{get:(t,k)=>k===Symbol.toPrimitive?()=>'':el,apply:()=>el,set:()=>true});
const C=vm.createContext({console,setTimeout,clearTimeout,TextDecoder,performance,location:{hash:'',search:'',hostname:'localhost',protocol:'http:'},navigator:{},localStorage:{getItem:()=>null,setItem(){},removeItem(){}},
  document:{querySelector:()=>null,querySelectorAll:()=>[],createElement:()=>el,addEventListener(){},head:el,body:el,documentElement:el},addEventListener(){},tr:s=>s,esc:s=>String(s),STEP_CH:/^(Gear|Lap Number)$/,LIBV:{},isBridgeHost:()=>false});
C.window=C;C.globalThis=C;
const js=x=>vm.runInContext(x,C);
for(const f of ['core','chq'])vm.runInContext(code(f),C,{filename:f+'.js'});
// only the tables of ui35.js: the page itself needs a browser
const u=code('ui35');js(u.slice(u.indexOf('const R2D='),u.indexOf('function twArr(')));
for(const f of ['channels','runinfo','suused'])vm.runInContext(code(f),C,{filename:f+'.js'});

// 1. every name of a file has one row, with the wheel apart
const row=n=>{const r=C.chRow(n);return [r.R.id,r.w,r.R.g];};
assert.deepEqual(row('Tyre Wear RL'),['Tyre Wear #','RL','gom']);
assert.deepEqual(row('Tyre Temp FL Inner'),['Tyre Temp # Inner','FL','gom']);
assert.deepEqual(row('Speed Limiter'),row('Speed Limiter On'));
assert.deepEqual(row('Never Seen RR'),['Never Seen #','RR','alt']);
const ids=js('[...CH_ROW.keys()]');assert.equal(new Set(ids).size,ids.length);
assert.ok(js('CH_GROUPS.every(g=>g[1])&&[...CH_ROW.values()].every(R=>R.label&&CH_GROUPS.some(g=>g[0]===R.g))'));
// 2. own signals and the ones taken from the twin file; wheels always FL FR RL RR; dead signals out
const c=(f,from)=>({f,v:new Float32Array([1,2,3,4]),...(from?{from}:{})});
const S={ch:{'Brake Temp RR':c(10),'Brake Temp FL':c(10),'Virtual Energy':c(1,'DuckDB'),'Engine RPM':c(50),'Drag':c(5)},deadCh:{Drag:true}};
assert.deepEqual([...C.chOwn(S).keys()].sort(),['Brake Temp #','Engine RPM']);
assert.deepEqual([...C.chOwn(S,true).keys()].sort(),['Brake Temp #','Engine RPM','Virtual Energy']);
assert.deepEqual(Object.keys(C.chOwn(S).get('Brake Temp #').ch),['FL','RR']);
// 3. search by Italian label or by the name of the file, all the words
const find=q=>[...C.chRows([C.chOwn(S,true)],null,q)].map(R=>R.id);
assert.deepEqual(find('giri motore'),['Engine RPM']);assert.deepEqual(find('brake TEMP'),['Brake Temp #']);assert.deepEqual(find('niente'),[]);
// 4. mean over a lap: a missing signal stays missing
assert.equal(C.chLapMean({ch:{'Brake Temp FL':{f:1,v:new Float32Array([10,20,30,40])}}},{t0:1,time:2},'Brake Temp FL'),25);
assert.ok(Number.isNaN(C.chLapMean({ch:{}},{t0:0,time:2},'Brake Temp FL')));

// 5. «°» of the setups: UTF-8 of today's game, Latin-1 of the old files
assert.equal(C.svmText(Uint8Array.from([0x2d,0x31,0x20,0xc2,0xb0]).buffer),'-1 °');
assert.equal(C.svmText(Uint8Array.from([0x2d,0x31,0x20,0xb0]).buffer),'-1 °');
// 6. setup file against the values the game had loaded
const svm=`VehicleClassSetting="Genesis_GMR001 Hypercar"
[GENERAL]
FuelSetting=5//0.80
VirtualEnergySetting=100//100% (42.1 giri)
[REARWING]
RWSetting=17//P18
[SUSPENSION]
FrontAntiSwaySetting=0//Detached
Front3rdSlowBumpSetting=0//1 (soft)
[CONTROLS]
RearBrakeSetting=17//52.3:47.7
BrakePressureSetting=80//120 kgf (100%)
[FRONTLEFT]
CamberSetting=30//-1.0 °
CompoundSetting=1//Dura
`;
const su=C.parseSVM(svm,'x.svm'),same={VM_FUEL_LEVEL:'0.42',VM_VIRTUAL_ENERGY:'63%',VM_REAR_WING:'P18',VM_FRONT_3RD_SLOWBUMP:'1 (morbida)',VM_BRAKE_BALANCE:'52.3:47.7',VM_BRAKE_PRESSURE:'120 kgf (100%)','WM_CAMBER-W_FL':'-1.0 °','WM_COMPOUND-W_FL':'Media'};
const diff=v=>[...C.suUsedDiff(su,v)].map(d=>`${d.sec}/${d.key}: ${d.file} → ${d.used}`);
assert.deepEqual(diff(same),[]);   // fuel, energy and compound are not setup changes; words of another language neither
assert.deepEqual(diff({...same,VM_REAR_WING:'P17','WM_CAMBER-W_FL':'-1.2 °',VM_FRONT_ANTISWAY:'P1'}),['REARWING/RWSetting: P18 → P17','SUSPENSION/FrontAntiSwaySetting: null → P1','FRONTLEFT/CamberSetting: -1.0 ° → -1.2 °']);
assert.deepEqual(diff(null),[]);
const used=C.suFromRun({name:'Monza/GO V1.5',vals:same});
assert.equal(used.sec.REARWING[0].disp,'P18');assert.equal(used.sec.FRONTLEFT.find(x=>x.key==='CamberSetting').disp,'-1.0 °');assert.equal(C.suFromRun(null),null);
for(const [sec,key,g] of [['BODYAERO','BrakeDuctSetting','Aerodinamica'],['CONTROLS','RearBrakeSetting','Freni'],['CONTROLS','AntilockBrakeSystemMapSetting','Elettronica'],['ENGINE','EngineBrakingMapSetting','Motore ed energia'],['FRONTLEFT','PressureSetting','Gomme'],['FRONTLEFT','BrakeDiscSetting','Freni'],['REARLEFT','CamberSetting','Sospensioni'],['DRIVELINE','DiffPowerSetting','Trasmissione']])assert.equal(js('suSheetGroup')(sec,key),g,key);
// 7. a class is not a car: it neither confirms nor excludes
assert.equal(C.carSame('Hyper','Genesis GMR-001'),null);assert.equal(C.carSame('GT3','Ferrari 296 LMGT3'),null);
console.log('OK · signal names, search, encodings, setup used on track');
