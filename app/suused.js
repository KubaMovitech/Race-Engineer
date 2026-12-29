// ================= SETUP USED (3.2): the file next to what the game had loaded and to what the car did =================
// The setup diary of the bridge (/setuplog) keeps every value the garage showed while driving, under the game's own names.
// Here they are brought to the names of the .svm file, so the values used in a run can be laid next to any setup.
const SU_WHEEL={FRONTLEFT:'FL',FRONTRIGHT:'FR',REARLEFT:'RL',REARRIGHT:'RR'};
const SU_GAME=(()=>{const o={GENERAL:{Fuel:'FUEL_LEVEL',VirtualEnergy:'VIRTUAL_ENERGY'},FRONTWING:{FW:'FRONT_WING'},REARWING:{RW:'REAR_WING'},
  BODYAERO:{WaterRadiator:'WATER_RADIATOR',OilRadiator:'OIL_RADIATOR',BrakeDuct:'BRAKE_DUCTS',BrakeDuctRear:'BRAKE_DUCTS_REAR'},
  SUSPENSION:{FrontAntiSway:'FRONT_ANTISWAY',RearAntiSway:'REAR_ANTISWAY',FrontToeIn:'FRONT_TOEIN',RearToeIn:'REAR_TOEIN'},
  CONTROLS:{SteerLock:'STEER_LOCK',RearBrake:'BRAKE_BALANCE',BrakeMigration:'BRAKE_MIGRATION',BrakePressure:'BRAKE_PRESSURE',TC:'TRACTION_CONTROL',ABS:'ANTILOCK_BRAKES',
    TractionControlMap:'TRACTIONCONTROLMAP',TCPowerCutMap:'TRACTIONCONTROLPOWERCUTMAP',TCSlipAngleMap:'TRACTIONCONTROLSLIPANGLEMAP',AntilockBrakeSystemMap:'ANTILOCKBRAKESYSTEMMAP'},
  ENGINE:{RevLimit:'REV_LIMITER',EngineBoost:'ENGINE_BOOST',RegenerationMap:'REGEN_LEVEL',ElectricMotorMap:'ELECTRIC_MOTOR_MAP',EngineMixture:'ENGINE_MIXTURE',EngineBrakingMap:'ENGINE_BRAKEMAP'},
  DRIVELINE:{FinalDrive:'GEAR_FINAL',RatioSet:'RATIO_SET',DiffPump:'DIFF_PUMP',DiffPower:'DIFF_POWER',DiffCoast:'DIFF_COAST',DiffPreload:'DIFF_PRELOAD',FrontDiffPower:'FRONT_DIFF_POWER',FrontDiffCoast:'FRONT_DIFF_COAST',FrontDiffPreload:'FRONT_DIFF_PRELOAD'}};
  for(const [a,b] of [['Front3rd','FRONT_3RD_'],['Rear3rd','REAR_3RD_']])for(const [k,v] of [['Packer','PACKERS'],['Spring','SPRING'],['SlowBump','SLOWBUMP'],['FastBump','FASTBUMP'],['SlowRebound','SLOWREBOUND'],['FastRebound','FASTREBOUND'],['TenderSpring','TENDERSPRING'],['TenderTravel','TENDERSPRINGTRAVEL']])o.SUSPENSION[a+k]=b+v;
  for(const sec in o)for(const k in o[sec])o[sec][k]='VM_'+o[sec][k];
  for(const [sec,w] of Object.entries(SU_WHEEL)){o[sec]={};for(const [k,v] of [['Camber','CAMBER'],['Pressure','PRESSURE'],['Packer','PACKERS'],['Spring','SPRING'],['TenderSpring','TENDERSPRING'],['TenderTravel','TENDERSPRINGTRAVEL'],['RideHeight','RIDEHEIGHT'],
    ['SlowBump','SLOWBUMP'],['FastBump','FASTBUMP'],['SlowRebound','SLOWREBOUND'],['FastRebound','FASTREBOUND'],['BrakeDisc','BRAKEDISC'],['BrakePad','BRAKEPAD'],['Compound','COMPOUND']])o[sec][k]=`WM_${v}-W_${w}`;}
  return o;})();
const SU_NONE=/^(|n\/?a|n\/d|non[ -](adjustable|regolabile)|separat[ao]|detached)$/i;
const suShown=x=>x&&!SU_NONE.test(String(x.disp||'').trim())?x.disp:null;
// the same value written by the file and by the garage: numbers are compared as numbers, words without regard to the language of
// the notes («1 (morbida)» = «1 (soft)»); what depends on the laps to do does not count
const suNorm=v=>{const s=String(v??'').replace(/\s*\([^)]*[a-zà-ù][^)]*\)/ig,'').trim(),n=s.match(/-?\d+(?:[.,]\d+)?/g);return n?n.map(x=>+x.replace(',','.')).join('|'):s.toLowerCase();};
// settings of the file that were different in the game: [{sec,key,label,file,used}]
function suUsedDiff(su,vals){const out=[];if(!su||!vals)return out;
  for(const [sec,items] of Object.entries(su.sec||{}))for(const x of items){const g=SU_GAME[sec]?.[x.key.replace(/Setting$/,'')],used=g&&vals[g],file=suShown(x);
    if(!g||/^(Fuel|VirtualEnergy|Compound)/.test(x.key)||used==null&&file==null)continue;if(used==null||file==null||suNorm(used)!==suNorm(file))out.push({sec,key:x.key,label:x.label,file,used:used??null});}
  return out;}
// the values used, in the shape of a setup file: every comparison of the app works on it
function suFromRun(run){if(!run?.vals)return null;const sec={};for(const s in SU_GAME){const L=[];for(const k in SU_GAME[s]){const v=run.vals[SU_GAME[s][k]];if(v!=null)L.push({key:k+'Setting',raw:v,disp:v,label:SETUP_LABELS[k+'Setting']||k});}if(L.length)sec[s]=L;}
  return {id:'@run',kind:'svm',name:run.name.split('/').pop(),label:'Usato in questa uscita',car:run.car||'',head:{},sec,run};}
// the entry of the diary for a session; the diary is read once if the Libreria has not done it yet
let suDiaryAt=0;
function suRunOf(S){if(!S||S.sample||!isBridgeHost())return null;
  if(!LIBV.diary&&Date.now()-suDiaryAt>30000){suDiaryAt=Date.now();fetch('/setuplog',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(j=>{LIBV.diary=j?.runs||[];if(LIBV.diary.length&&curView()==='setup')RENDER.setup();}).catch(()=>{});}
  const t=runUnix(S.meta);return LIBV.diary?.length&&Number.isFinite(t)?runSetup({...S.meta,t:t+(S.dur||0)},LIBV.diary):null;}

// ---------- what each wheel did on track, to read next to its settings ----------
function suTrack(S){if(!S?.best)return null;const l=S.best,k='suTrack|'+l.i;if(S.cache.has(k))return S.cache.get(k);const o={lap:l};
  for(const w of TW4){const v=n=>chLapMean(S,l,n.replace('#',w)),c=S.ch['Tyre Wear '+w],rh=S.ch['Ride Height '+w];let low=NaN;
    if(rh?.v){const a=Math.round(l.t0*rh.f),b=Math.round((l.t0+l.time)*rh.f);low=Infinity;for(let i=a;i<b;i++)if(rh.v[i]<low)low=rh.v[i];if(!Number.isFinite(low))low=NaN;}
    o[w]={p:v('Tyre Pressure #'),carc:v('Tyre Carcass Temp #'),io:['Inner','Centre','Outer'].map(s=>v('Tyre Temp # '+s)),rh:v('Ride Height #'),low,load:v('Tyre Load #'),br:v('Brake Temp #'),
      wear:c?.v?sampleAt(c,l.t0+l.time-.05)-sampleAt(c,l.t0+.05):NaN};}
  S.cache.set(k,o);return o;}
function suTrackHTML(T,w){const x=T?.[w];if(!x)return '';const F=(v,d,u)=>Number.isFinite(v)?`${v.toFixed(d).replace('.',',')} ${u}`:null,row=(l,v,t='')=>v?`<div${t?` title="${t}"`:''}><span>${l}</span><b>${v}</b></div>`:'';
  const h=row('Pressione a caldo',F(x.p,0,'kPa'))+row('Carcassa',F(x.carc,0,'°C'))+row('Int-cen-est',x.io.every(Number.isFinite)?x.io.map(v=>v.toFixed(0)).join(' · ')+' °C':null)
    +row('Altezza',F(x.rh,0,'mm')&&F(x.rh,0,'mm')+(Number.isFinite(x.low)?` · min ${x.low.toFixed(0)}`:''))+row('Carico',Number.isFinite(x.load)?F(x.load,1,'kN'):null)+row('Freno',F(x.br,0,'°C'))+row('Usura al giro',F(x.wear,2,'%'));
  return h?`<h5>In pista · media G${T.lap.num}</h5>${h}`:'';}

// ---------- every value of the setup, in groups, with search ----------
const SU_SHEET=[['Aerodinamica',(s,k)=>/WING$/.test(s)||s==='BODYAERO'],['Gomme',(s,k)=>/^(Pressure|Compound)/.test(k)],['Freni',(s,k)=>/Brake(?!DuctS|.*Map)/.test(k)&&!/^Engine|^Antilock/.test(k)],
  ['Sospensioni',(s,k)=>s==='SUSPENSION'||!!SU_WHEEL[s]],['Elettronica',(s,k)=>/^(TC|Traction|ABS|Antilock|SteerLock)/.test(k)],['Motore ed energia',(s,k)=>s==='ENGINE'||/^(Fuel|Virtual)/.test(k)],['Trasmissione',(s,k)=>s==='DRIVELINE'],['Altro',()=>true]];
const suSheetGroup=(s,k)=>SU_SHEET.find(g=>g[1](s,k))[0];
let suSheetQ='',suSheetAll=false;
function suSheetHTML(su,ref){const w=suSheetQ.toLowerCase().split(/\s+/).filter(Boolean),G=new Map(SU_SHEET.map(g=>[g[0],{one:[],wh:new Map()}]));let n=0,nd=0;
  const at=(X,sec,key)=>suShown(X?.sec?.[sec]?.find(x=>x.key===key));
  for(const [sec,items] of Object.entries(su.sec))for(const x of items){if(sec==='BASIC'||/^(Notes|Symmetric)/.test(x.key))continue;const v=suShown(x),r=ref?at(ref,sec,x.key):null;if(v==null&&r==null)continue;const g=suSheetGroup(sec,x.key),diff=!!(ref&&r!=null&&suNorm(r)!==suNorm(v));
    if(!w.every(q=>`${x.label} ${x.key} ${g}`.toLowerCase().includes(q)))continue;n++;if(diff)nd++;const W=SU_WHEEL[sec],o=G.get(g);
    if(W){if(!o.wh.has(x.key))o.wh.set(x.key,{l:x.label,c:{}});o.wh.get(x.key).c[W]={v,r,diff};}else o.one.push({l:x.label,v,r,diff});}
  // in the narrow columns of the wheels «1 (morbida)» is just 1
  const short=v=>String(v??'—').replace(/\s*\([a-zà-ù]+\)$/i,'');
  const cell=(c,s)=>c?`<b class="${c.diff?'w':''}"${s?` title="${esc(c.v??'')}"`:''}>${esc(s?short(c.v):c.v??'—')}</b>${c.diff?`<small>${esc(s?short(c.r):c.r)}</small>`:''}`:'<span class="muted">—</span>';
  const h=[...G].filter(([,o])=>o.one.length||o.wh.size).map(([g,o])=>`<section><h3>${g}</h3>${o.wh.size?`<table><thead><tr><th></th><th>Ant. sx</th><th>Ant. dx</th><th>Post. sx</th><th>Post. dx</th></tr></thead><tbody>${[...o.wh.values()].map(r=>`<tr><td>${esc(r.l)}</td>${TW4.map(k=>`<td>${cell(r.c[k],true)}</td>`).join('')}</tr>`).join('')}</tbody></table>`:''}
    ${o.one.length?`<div class="suone">${o.one.map(r=>`<div><span>${esc(r.l)}</span><span>${cell(r)}</span></div>`).join('')}</div>`:''}</section>`).join('');
  return {h:h||'<p class="muted">Nessun valore con questo nome</p>',n,nd};}
// called by renderSheet (ui2.js)
function suSheetDraw(su,ref){const box=$('#suSheet');if(!box)return;
  if(!$('#suSheetQ'))$('#suMeta').insertAdjacentHTML('afterend','<input type="search" id="suSheetQ" placeholder="Cerca un valore" aria-label="Cerca un valore del setup">');
  const q=$('#suSheetQ'),draw=()=>{const R=suSheetHTML(su,ref);box.className='susheet';box.innerHTML=R.h;$('#suMeta').textContent=[su.car,`${R.n} valori`,ref?`${R.nd} diversi da «${ref.label||ref.name}»`:''].filter(Boolean).join(' · ');};
  q.value=suSheetQ;q.oninput=()=>{suSheetQ=q.value;draw();};draw();}
