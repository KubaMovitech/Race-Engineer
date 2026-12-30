// ================= LMU native telemetry (.duckdb) =================
// Le Mans Ultimate can save its telemetry as a DuckDB database (UserData\Telemetry\<pista>_<sessione>_<data>.duckdb):
//   one table per channel, fixed rate (column value, or value1..value4 = FL FR RL RR), listed in channelsList(channelName, frequency, unit);
//   one table per event (ts = session time when the value changed, value or value1..4), listed in eventsList(eventName, unit);
//   metadata(key, value): track, car, session, date, the car setup (JSON) …
// Sample i of a channel is at i/frequency from the start of the recording; an event's time is ts − the first GPS Time.
// The file is read with duckdb-wasm. In the program it comes from this PC (bridge/duckdb.go keeps it after the first time, so it
// works without internet); on the web page, or when the program cannot give it, from the CDN, then from the browser cache.
// duckBuild() turns the tables into the same {meta, ch} that parseLD() returns, with the names the app uses, so
// buildSession() and every analysis work unchanged. duckBuild is plain computation: tools/test_analysis.js tests it.

const DUCK_VER='1.32.0';
const DUCK_CDN=`https://cdn.jsdelivr.net/npm/@duckdb/duckdb-wasm@${DUCK_VER}/`;
async function duckLocal(){const base=location.origin+`/duckdb/${DUCK_VER}/`,m=await import(base+'duckdb.mjs');
  // the two big files first: if the program does not have them and cannot get them, the CDN is tried
  for(const f of ['duckdb-browser-eh.worker.js','duckdb-eh.wasm']){const r=await fetch(base+f);if(!r.ok)throw new Error(await r.text());await r.arrayBuffer();}
  const db=new m.AsyncDuckDB(new m.VoidLogger(),new Worker(base+'duckdb-browser-eh.worker.js'));await db.instantiate(base+'duckdb-eh.wasm');return db;}
let DUCK_DB=null;
function duckDb(){
  if(DUCK_DB)return DUCK_DB;
  DUCK_DB=(async()=>{
    if(typeof isBridgeHost==='function'&&isBridgeHost())try{return await duckLocal();}catch(e){console.warn('lettore DuckDB del programma',e);}
    const base=DUCK_CDN,m=await import(base+'+esm');
    const b=await m.selectBundle({mvp:{mainModule:base+'dist/duckdb-mvp.wasm',mainWorker:base+'dist/duckdb-browser-mvp.worker.js'},
      eh:{mainModule:base+'dist/duckdb-eh.wasm',mainWorker:base+'dist/duckdb-browser-eh.worker.js'}});
    // a worker from another site cannot start directly: a tiny local worker loads it
    const wu=URL.createObjectURL(new Blob([`importScripts(${JSON.stringify(b.mainWorker)});`],{type:'text/javascript'}));
    const db=new m.AsyncDuckDB(new m.VoidLogger(),new Worker(wu));
    await db.instantiate(b.mainModule,b.pthreadWorker);URL.revokeObjectURL(wu);
    return db;})();
  DUCK_DB.catch(()=>{DUCK_DB=null;});  // offline the first time: the next attempt tries again
  return DUCK_DB;
}
const duckQ=s=>'"'+String(s).replace(/"/g,'""')+'"';
function duckCol(tb,name){const c=tb.getChild(name);if(!c)return null;const a=c.toArray();
  if(a instanceof Float32Array||a instanceof Float64Array)return a;return Float64Array.from(a,x=>x==null?NaN:Number(x));}
// buf: the file's bytes. Returns {meta, ch} like parseLD.
// The WASM instance shares its catalog across connections. Serialize ATTACH/DETACH
// so concurrent manual and bridge imports cannot read or detach each other's 'de'.
let duckQueue=Promise.resolve();
function parseDuck(buf){
  const task=duckQueue.then(()=>duckRead(buf));
  duckQueue=task.then(()=>{},()=>{});
  return task;
}
async function duckRead(buf){
  let db;try{db=await duckDb();}
  catch(e){throw new Error('Per aprire i file .duckdb serve internet la prima volta: l\'app scarica il lettore DuckDB, che poi resta sul PC');}
  const fn='de'+Date.now()+Math.random().toString(36).slice(2,6)+'.duckdb';
  await db.registerFileBuffer(fn,new Uint8Array(buf.slice(0)));  // a copy: the worker takes the buffer it gets
  let c,attached=false;
  try{c=await db.connect();const q=s=>c.query(s);
    await q(`ATTACH '${fn}' AS de (READ_ONLY)`);attached=true;
    const rows=async s=>(await q(s)).toArray().map(r=>r.toJSON());
    const has=new Set((await rows(`SELECT table_name t FROM information_schema.tables WHERE table_catalog='de'`)).map(r=>r.t));
    if(!has.has('channelsList')||!has.has('metadata'))throw new Error('Il file .duckdb non è una telemetria di Le Mans Ultimate');
    const cols=Object.create(null);(await rows(`SELECT table_name t,column_name c FROM information_schema.columns WHERE table_catalog='de'`)).forEach(r=>{(cols[r.t]=cols[r.t]||[]).push(r.c);});
    const meta=Object.create(null);(await rows('SELECT key,value FROM de.metadata')).forEach(r=>{meta[r.key]=r.value;});
    const vcols=t=>(cols[t]||[]).filter(x=>/^value\d?$/.test(x));
    const read=async(t,extra)=>{const vc=vcols(t);if(!vc.length)return null;const tb=await q(`SELECT ${(extra?[extra,...vc]:vc).map(duckQ).join(',')} FROM de.${duckQ(t)}`);
      const o={};for(const k of extra?[extra,...vc]:vc)o[k]=duckCol(tb,k);return o;};
    const chans=[],events=[];
    for(const r of await rows('SELECT channelName n,frequency f,unit u FROM de.channelsList')){if(!has.has(r.n))continue;const d=await read(r.n);if(d)chans.push({name:r.n,f:Number(r.f)||1,unit:r.u||'',cols:d});}
    if(has.has('eventsList'))for(const r of await rows('SELECT eventName n,unit u FROM de.eventsList')){if(!has.has(r.n))continue;const d=await read(r.n,'ts');if(!d||!d.ts)continue;const ts=d.ts;delete d.ts;events.push({name:r.n,unit:r.u||'',ts,cols:d});}
    return duckBuild({meta,chans,events});
  }finally{try{if(attached)await c.query('DETACH de');}catch(e){}try{await c.close();}catch(e){}try{await db.dropFile(fn);}catch(e){}}
}

// LMU DuckDB name → the name the app uses (the same signals in the MoTeC export)
const DUCK_NAME={'Steering Pos':'Steering','Lap Dist':'Lap Distance','SoC':'Battery Charge Level','OverheatingState':'Overheating State',
  'FrontRideHeight':'Front Ride Height','RearRideHeight':'Rear Ride Height','Front3rdDeflection':'Front 3rd Pos','Rear3rdDeflection':'Rear 3rd Pos',
  'Engine Water Temp':'Eng Water Temp','Engine Oil Temp':'Eng Oil Temp','Lap':'Lap Number','Lap Time':'Last Laptime',
  'Engine Max RPM':'Engine RPM Ceiling','Minimum Path Wetness':'Min Path Wetness','OffpathWetness':'Off Path Wetness','CloudDarkness':'Cloud Darkness',
  // pedal and game (2.33): «Throttle Pos Unfiltered» is the pedal (the MoTeC «Throttle Pos»), «Throttle Pos» is the throttle
  // the game applies after TC and limiter. Same for the brake. Driver aids: the flag (active now) apart from level and settings
  'Throttle Pos Unfiltered':'Throttle Pos','Throttle Pos':'Throttle Pos Game','Brake Pos Unfiltered':'Brake Pos','Brake Pos':'Brake Pos Game',
  'TC':'TC Active','ABS':'ABS Active','TCLevel':'TC Level','TCCut':'TC Cut','TCSlipAngle':'TC Slip','ABSLevel':'ABS Level'};
// four-wheel tables (value1..4 = FL FR RL RR): # = wheel
const DUCK_WHEEL={'Susp Pos':'Susp Pos #','RideHeights':'Ride Height #','Brakes Temp':'Brake Temp #','Brakes Air Temp':'Brake Air Temp #',
  'Brakes Force':'Brake Force #','Brake Thickness':'Brake Thickness #','TyresPressure':'Tyre Pressure #','Tyres Wear':'Tyre Life #',
  'TyresCarcassTemp':'Tyre Carcass Temp #','TyresRubberTemp':'Tyre Rubber Temp #','TyresRimTemp':'Tyre Rim Temp #','SurfaceTypes':'Surface Type #',
  'Wheel Speed':'Wheel Ground Speed #','TyresCompound':'Tyre Compound #'};
// TyresTemp* is the rubber layer, not the surface: on two sessions recorded in both formats it is equal, sample by sample,
// to the MoTeC «Tyre Rubber Temp I/C/O», while the MoTeC «Tyre Temp» (surface) reads 6–8 °C less. By side of the car: on the left wheels the left side is the outer one, on the right wheels the inner one
// (checked on the files: with negative camber the inner side is the hotter one on all four)
const DUCK_SIDE={TyresTempLeft:['Outer','Inner','Outer','Inner'],TyresTempCentre:['Centre','Centre','Centre','Centre'],TyresTempRight:['Inner','Outer','Inner','Outer']};
// events kept at 100 Hz (lap cuts, gear, pit lane, driver aids); the others at 10 Hz
const DUCK_FAST=/^(Lap|Lap Time|Gear|In Pits|Current Sector|ABS|TCCut|Speed Limiter)$/;
// The same signal written differently from the MoTeC export, measured on 77 runs recorded in both formats: [factor, from, to, why].
// «Wheel Speed» is the speed of the ground at the wheel (equal to the MoTeC «Long Ground Vel», factor 1.000), not its rotation:
// with this file alone lock-ups and wheelspin cannot be measured. «Engine Max RPM» reads 10656 where the limiter is at 8400.
const DUCK_FIX={'G Force Long':[-1,'+ accelerando','+ frenando','il DuckDB scrive G longitudinale con il segno opposto al MoTeC']};

// RecordingTime '2026-12-15T22_16_45Z' → the date and time of the MoTeC header (local time)
function duckWhen(s){const m=String(s||'').match(/^(\d{4})-(\d\d)-(\d\d)T(\d\d)[_:](\d\d)[_:](\d\d)(Z?)/);if(!m)return {date:'',time:''};
  const d=m[7]?new Date(Date.UTC(+m[1],m[2]-1,+m[3],+m[4],+m[5],+m[6])):new Date(+m[1],m[2]-1,+m[3],+m[4],+m[5],+m[6]);
  const p=n=>String(n).padStart(2,'0');return {date:`${p(d.getDate())}/${p(d.getMonth()+1)}/${d.getFullYear()}`,time:`${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`};}

// raw = {meta:{key:value}, chans:[{name,f,unit,cols:{value|value1..4: numbers}}], events:[{name,unit,ts,cols}]} → {meta, ch}
function duckBuild(raw){
  const ch=Object.create(null),M=raw.meta||{};
  const add=(name,orig,unit,f,data,dtype,extra)=>{
    const P=chqPrepare(name,unit,f,data.length,dtype),v=new Float32Array(data.length),k=P.k,z=P.nil;
    for(let i=0;i<v.length;i++){let x=+data[i];if(k!==1)x*=k;if(z!=null&&x<=z+1)x=NaN;v[i]=x;}
    const c={f,u:P.u,n:v.length,_v:v,v,_k:1,_nil:null,raw:{...P.raw,name:orig},conv:P.conv,src:'misurato',...extra};
    const fx=DUCK_FIX[orig]||(orig==='Brake Bias Rear'&&v.every(x=>!(x>1.05))?[100,'0–1','%','il DuckDB scrive la ripartizione come frazione']:null);
    if(fx){for(let i=0;i<v.length;i++)v[i]*=fx[0];c.conv=[...(c.conv||[]),{from:fx[1],to:fx[2],k:fx[0],cert:'certa',why:fx[3]}];}
    if(orig!==name)c.alias=orig;ch[name]=c;return c;};
  const gps=raw.chans.find(c=>c.name==='GPS Time');let t0=gps?.cols.value?.[0];
  if(!Number.isFinite(t0)){t0=Infinity;for(const e of raw.events)if(e.ts.length)t0=Math.min(t0,e.ts[0]);if(!Number.isFinite(t0))t0=0;}
  for(const C of raw.chans){const {name,f,unit,cols}=C;
    if(DUCK_SIDE[name]){CHQ_W.forEach((w,j)=>{const d=cols['value'+(j+1)],side=DUCK_SIDE[name][j];if(!d)return;
      // without a surface reading the analyses use this one: kept also under the surface name, not listed twice
      const c=add(`Tyre Rubber Temp ${w} ${side[0]}`,name+' '+w,unit,f,d,'float32',{sem:'strato di gomma: il DuckDB non registra la superficie, di solito 6–8 °C più fredda'});
      Object.defineProperty(ch,`Tyre Temp ${w} ${side}`,{value:c,enumerable:false,configurable:true});});continue;}
    if(unit==='Pa'&&cols.value){add(DUCK_NAME[name]||name,name,'kPa',f,Array.from(cols.value,x=>x/1000),'float32');continue;}
    if(cols.value1){const pat=DUCK_WHEEL[name]||name+' #';CHQ_W.forEach((w,j)=>{const d=cols['value'+(j+1)];if(d)add(pat.replace('#',w),name+' '+w,unit,f,d,'float32');});continue;}
    if(cols.value)add(DUCK_NAME[name]||name,name,unit,f,cols.value,'float32');}
  const sp=ch['Ground Speed'];if(!sp)throw new Error('Canale "Ground Speed" non trovato: il file non sembra una telemetria LMU');
  const dur=sp.n/sp.f;
  // events → channels that hold the last value (before the first change: the first value)
  for(const E of raw.events){const f=DUCK_FAST.test(E.name)?100:10,n=Math.max(1,Math.round(dur*f)),ts=E.ts;if(!ts.length)continue;
    const keys=E.cols.value1?CHQ_W.map((w,j)=>['value'+(j+1),w]).filter(([k])=>E.cols[k]):[['value','']];
    for(const [k,w] of keys){const d=E.cols[k],o=new Float64Array(n);let j=0;
      for(let i=0;i<n;i++){const t=t0+i/f+1e-6;while(j+1<ts.length&&ts[j+1]<=t)j++;o[i]=d[j];}
      const base=DUCK_NAME[E.name]||E.name,name=w?(DUCK_WHEEL[E.name]||base+' #').replace('#',w):base;
      add(name,w?E.name+' '+w:E.name,E.unit,f,o,'evento');}}
  // tyres: LMU writes the life left (100 → down); the app's «Tyre Wear» is the share used, as in the MoTeC export
  CHQ_W.forEach(w=>{const l=ch['Tyre Life '+w];if(!l||ch['Tyre Wear '+w])return;l.sem='vita residua';
    const c=add('Tyre Wear '+w,'Tyres Wear '+w,'%',l.f,Array.from(l.v,x=>Number.isFinite(x)?100-x:NaN),'float32',{src:'derivato',sem:'usura consumata = 100 − vita residua'});
    c.conv=[{from:'% residuo',to:'% consumato',k:-1,cert:'certa',why:'Tyres Wear del DuckDB è la vita residua (scende durante il giro): usura = 100 − residuo'}];});
  // pedals: a file without the unfiltered channel has only the game's throttle, kept under its own name and used as the pedal
  for(const [p,g] of [['Throttle Pos','Throttle Pos Game'],['Brake Pos','Brake Pos Game']]){const P=ch[p],G=ch[g];
    if(!P&&G){Object.defineProperty(ch,p,{value:G,enumerable:false,configurable:true});G.sem='pedale non registrato: si usa il valore del gioco';continue;}
    // the unfiltered pedal can be a fraction (0–1) while the game's value is in %
    if(P&&G){let mp=0,mg=0;for(const x of P.v)if(x>mp)mp=x;for(const x of G.v)if(x>mg)mg=x;if(mp<=1.05&&mg>2){P.v=P._v=P.v.map(x=>x*100);P.conv=[...(P.conv||[]),{from:'0–1',to:'%',k:100,cert:'certa',why:'il pedale non filtrato è una frazione, il valore del gioco è in %'}];}
      P.sem='richiesta del pilota (pedale)';G.sem='valore applicato dal gioco (dopo TC e limitatore)';}}
  // the compound by axle, as the MoTeC export names it (the same channel, not listed twice)
  [['Front','FL'],['Rear','RL']].forEach(([a,w])=>{const c=ch['Tyre Compound '+w];if(c&&!ch[a+' Tyre Compound'])Object.defineProperty(ch,a+' Tyre Compound',{value:c,enumerable:false,configurable:true});});
  // session time of each sample, for the results and the history (the MoTeC export has it as a channel)
  if(!ch['Session Elapsed Time']){const n=Math.round(dur*10),o=new Float64Array(n);for(let i=0;i<n;i++)o[i]=t0+i/10;add('Session Elapsed Time','GPS Time','s',10,o,'derivato',{src:'derivato'});}
  chqFinish(ch);
  const when=duckWhen(M.RecordingTime);
  let setup=null;try{setup=M.CarSetup?JSON.parse(M.CarSetup):null;}catch(e){}
  const meta={date:when.date,time:when.time,driver:M.DriverName||'',car:M.CarName||'',venue:M.TrackName||'',
    layout:M.TrackLayout||'',session:M.SessionType||'',carClass:M.CarClass||'',weather:M.WeatherConditions||'',fmt:'duckdb',setup};
  return {meta,ch};
}
