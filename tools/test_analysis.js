#!/usr/bin/env node
// Tests of the telemetry analysis on synthetic signals whose answer is known (no real telemetry in the repository).
// They check the algorithms (decoding, units, rates, filters, events, reliability, setup kept with the session);
// they do NOT prove that a diagnosis is right on a real car: that needs real .ld + .svm pairs (see STATO_LAVORI.md).
// Run: node tools/test_analysis.js
const fs=require('fs'),vm=require('vm'),path=require('path');
const A=path.join(__dirname,'..','app');
const mem={};
const ctx={TextDecoder,TextEncoder,console,Float32Array,Float64Array,Int8Array,Int16Array,Int32Array,Uint8Array,Uint16Array,Uint32Array,DataView,ArrayBuffer,Math,Object,Number,Error,Array,Set,Map,JSON,String,Date,isFinite,Infinity,NaN,RegExp,Boolean,Symbol,
  setTimeout:()=>0,clearTimeout:()=>0,setInterval:()=>0,requestAnimationFrame:()=>0,
  document:{head:{appendChild(){}},createElement:()=>({}),documentElement:{classList:{add(){},toggle(){}}},addEventListener(){}},
  LS:{get:(k,d)=>k in mem?JSON.parse(mem[k]):d,set:(k,v)=>{mem[k]=JSON.stringify(v);}}};
ctx.window=ctx;vm.createContext(ctx);
vm.runInContext("var tr=s=>s;var fx=(v,d=1,u='')=>Number.isFinite(v)?numIt(v,d)+(u?' '+u:''):'—';var esc=s=>String(s);var $=()=>null;var $$=()=>[];var cfg=()=>({rh:3});var store={items:[]};var byId=id=>store.items.find(x=>x.id===id);var lds=()=>store.items.filter(x=>x.kind==='ld'&&!x.dupOf);",ctx);
for(const f of ['core.js','chq.js','duck.js','srcmatch.js','vdyn.js','engine.js','events.js','cause.js','sections.js','line.js','strat.js','calib.js','dlive.js','realt.js','ui51.js'])vm.runInContext(fs.readFileSync(path.join(A,f),'utf8'),ctx,{filename:f});
vm.runInContext('this.ANA=ANA;this.VD_EV=VD_EV;this.EN_FIX=EN_FIX;this.EN_PROF_DEF=EN_PROF_DEF;this.EN_PH=EN_PH;this.EN_GRP=EN_GRP;try{this.EN_BAL=EN_BAL}catch(e){};this.ST_DEF=ST_DEF;',ctx);
const C=ctx;let fails=0,n=0;
const ok=(c,msg)=>{n++;if(!c){fails++;console.log('  ✗ '+msg);}else console.log('  ✓ '+msg);};
const near=(a,b,tol)=>Math.abs(a-b)<=tol;

// ---------- a minimal MoTeC .ld writer (the same header layout parseLD reads) ----------
// ch: {name, unit, f, v (values), int: {shift, mul, scale, dec} for int16 storage, else float32}
function ldWrite(chs,meta={}){const H=0x400,CH=124;let dataAt=H+chs.length*CH;const parts=[];
  const blocks=chs.map(c=>{const n=c.v.length;let bytes;
    if(c.int){const {shift=0,mul=1,scale=1,dec=0}=c.int;const k=mul/scale*Math.pow(10,-dec);const a=new Int16Array(n);for(let i=0;i<n;i++)a[i]=Math.round((c.v[i]-shift)/k);bytes=new Uint8Array(a.buffer);}
    else{const a=new Float32Array(n);for(let i=0;i<n;i++)a[i]=c.v[i];bytes=new Uint8Array(a.buffer);}
    const at=dataAt;dataAt+=bytes.length;return {c,bytes,at};});
  const buf=new ArrayBuffer(dataAt);const dv=new DataView(buf),u8=new Uint8Array(buf);
  const put=(o,s,len)=>{for(let i=0;i<Math.min(len,s.length);i++)u8[o+i]=s.charCodeAt(i);};
  put(0x5e,meta.date||'18/10/2026',16);put(0x7e,meta.time||'16:10:41',16);put(0x9e,meta.driver||'Test',64);put(0xde,meta.car||'',64);put(0x15e,meta.venue||'Pista Test',64);
  dv.setUint32(8,H,true);
  blocks.forEach((b,i)=>{const p=H+i*CH;dv.setUint32(p,i?p-CH:0,true);dv.setUint32(p+4,i<blocks.length-1?p+CH:0,true);dv.setUint32(p+8,b.at,true);dv.setUint32(p+12,b.c.v.length,true);
    const I=b.c.int;dv.setUint16(p+18,I?3:7,true);dv.setUint16(p+20,I?2:4,true);dv.setUint16(p+22,b.c.f,true);dv.setInt16(p+24,I?.shift||0,true);dv.setInt16(p+26,I?.mul||1,true);dv.setInt16(p+28,I?.scale||1,true);dv.setInt16(p+30,I?.dec||0,true);
    put(p+32,b.c.name,32);put(p+72,b.c.unit||'',12);u8.set(b.bytes,b.at);});
  return buf;}
const gen=(T,f,fn)=>Array.from({length:Math.round(T*f)},(_,i)=>fn(i/f));

// a synthetic session: 7 laps of 60 s (laps 1–5 complete), position as a slow sine plus an optional event
function session(o={}){const T=o.T||420,L=60,f=100;const lapNo=t=>Math.floor(t/L);
  const pos=o.pos||(t=>10+3*Math.sin(2*Math.PI*0.5*t));
  const chs=[{name:'Ground Speed',unit:'km/h',f:o.fSpeed||100,v:gen(T,o.fSpeed||100,t=>180+40*Math.sin(2*Math.PI*t/L)),int:{shift:0,mul:1,scale:1,dec:1}},
    {name:'Lap Number',unit:'',f,v:gen(T,f,lapNo),int:{}},
    {name:'Throttle Pos',unit:'%',f,v:gen(T,f,()=>100)},{name:'Brake Pos',unit:'%',f,v:gen(T,f,()=>0)},
    {name:'G Force Lat',unit:'G',f,v:gen(T,f,t=>0.1*Math.sin(t))},{name:'G Force Vert',unit:'G',f,v:gen(T,f,()=>0)},
    {name:'Track Temperature',unit:'C',f:1,v:gen(T,1,()=>30)},
    {name:'Front Downforce',unit:'N',f,v:gen(T,f,()=>0)}];
  for(const w of ['FL','FR','RL','RR']){const sg=o.sign&&o.sign[w]?o.sign[w]:1;
    chs.push({name:'Susp Pos '+w,unit:o.posUnit||'mm',f:o.fPos||100,v:gen(T,o.fPos||100,t=>sg*pos(t)*(o.posUnit==='m'?0.001:1))});
    chs.push({name:'Ride Height '+w,unit:'mm',f,v:gen(T,f,t=>60-pos(t))});
    chs.push({name:'Tyre Load '+w,unit:'N',f,v:gen(T,f,t=>o.load?o.load(t,w):4000+300*pos(t))});
    chs.push({name:'Susp Force '+w,unit:'N',f,v:gen(T,f,t=>o.force?o.force(pos(t)):2000*pos(t))});}
  (o.extra||[]).forEach(c=>chs.push(c));
  const P=C.parseLD(ldWrite(chs,o.meta));return C.buildSession(P,o.name||'synthetic.ld');}
const flying=S=>S.laps.filter(l=>l.complete&&l.type==='lanciato');

console.log('1. Decodifica e scale');
{const buf=ldWrite([{name:'Ground Speed',unit:'km/h',f:10,v:[0,100.5,250.25,320],int:{shift:641,mul:2,scale:1,dec:2}},{name:'Lap Number',f:10,v:[0,0,1,1],int:{}},{name:'Engine RPM',unit:'rpm',f:10,v:[1000.5,2000.25,3000,4000]}]);
  const P=C.parseLD(buf);const v=P.ch['Ground Speed'].v;
  ok(near(v[1],100.5,0.02)&&near(v[2],250.25,0.02)&&near(v[3],320,0.02),'int16 con shift, mul, scale e decimali: valori originali');
  ok(near(P.ch['Engine RPM'].v[1],2000.25,1e-3),'float32 letto senza scala');
  ok(P.meta.venue==='Pista Test'&&P.ch['Ground Speed'].raw.f===10,'metadati e frequenza originale conservati');}

console.log('2. Unità e conversioni');
{const T=10,f=10;const P=C.parseLD(ldWrite([{name:'Ground Speed',unit:'km/h',f,v:gen(T,f,()=>100)},{name:'Camber FL',unit:'rad',f,v:gen(T,f,()=>-0.05)},{name:'Body Pitch',unit:'',f,v:gen(T,f,()=>0.01)},
  {name:'Susp Pos FL',unit:'m',f,v:gen(T,f,()=>0.012)},{name:'Ride Height FL',unit:'furlong',f,v:gen(T,f,()=>40)},{name:'Tyre Carcass Temp FL',unit:'C',f,v:gen(T,f,t=>t<1?-273.15:85)}]));
  const ch=P.ch;
  ok(near(ch['Camber FL'].v[0],-0.05*180/Math.PI,1e-4)&&ch['Camber FL'].u==='°'&&ch['Camber FL'].conv[0].cert==='certa','radianti → gradi dall\'unità del file (certa)');
  ok(near(ch['Body Pitch'].v[0],0.01*180/Math.PI,1e-4)&&ch['Body Pitch'].conv[0].cert==='convenzione','angolo senza unità: convenzione LMU dichiarata');
  ok(near(ch['Susp Pos FL'].v[0],12,1e-3)&&ch['Susp Pos FL'].u==='mm','metri → mm');
  ok(ch['Ride Height FL'].conv.some(c=>c.bad)&&near(ch['Ride Height FL'].v[0],40,1e-6),'unità sconosciuta: segnalata e valori lasciati come sono');
  ok(Number.isNaN(ch['Tyre Carcass Temp FL'].v[0])&&near(ch['Tyre Carcass Temp FL'].v[50],85,1e-4),'−273 °C = dato mancante (NaN), non una temperatura');}

console.log('3. Nomi alternativi');
{const T=10,f=10;const P=C.parseLD(ldWrite([{name:'Ground Speed',unit:'km/h',f,v:gen(T,f,()=>100)},{name:'Damper Pos FL',unit:'mm',f,v:gen(T,f,()=>5)}]));
  ok(P.ch['Susp Pos FL']&&P.ch['Susp Pos FL'].alias==='Damper Pos FL','Damper Pos FL riconosciuto come Susp Pos FL');
  ok(!Object.keys(P.ch).includes('Susp Pos FL'),'il nome alternativo non compare due volte negli elenchi');}

console.log('4. Frequenze diverse, canali mancanti o piatti');
{const S=session({fSpeed:20});const laps=flying(S);
  ok(laps.length===5,'5 giri completi ricavati dal numero di giro');
  ok(S.deadCh['Front Downforce']&&!S.ch['Front Downforce'],'canale costante (0 N) trattato come mancante, non come zero');
  ok(C.chqChannel(S,'Front Downforce').st==='piatto'&&C.chqChannel(S,'Steering').st==='mancante','stato «piatto» e «mancante» distinti');
  ok(C.chqAnalysis(S,C.ANA.find(a=>a.id==='bal')).st==='no','analisi senza canali necessari: non utilizzabile');
  const L=C.vdLap(S,laps[1],'FL',1);ok(L.f===100,'la posizione resta a 100 Hz anche con la velocità a 20 Hz');
  const slow=session({fPos:20});const a=C.chqAnalysis(slow,C.ANA.find(a=>a.id==='damp'));ok(a.st==='no','posizione a 20 Hz: velocità ammortizzatore non ricavabile (non sembra ad alta risoluzione)');}

console.log('5. Velocità dalla posizione (segnale noto)');
{const S=session();const laps=flying(S);const L=C.vdLap(S,laps[2],'FL',1);
  let mx=0;for(let i=0;i<L.n;i++)if(Math.abs(L.vel[i])>mx)mx=Math.abs(L.vel[i]);const exp=3*2*Math.PI*0.5;
  ok(near(mx,exp,exp*0.01),`sinusoide 3 mm a 0,5 Hz: velocità massima ${mx.toFixed(2)} mm/s (attesa ${exp.toFixed(2)})`);
  ok(L.velSrc==='derivato'&&L.filt.ms===70,'velocità marcata come derivata, con la finestra del filtro');
  const S2=session({posUnit:'m'});const L2=C.vdLap(S2,flying(S2)[2],'FL',1);let m2=0;for(let i=0;i<L2.n;i++)m2=Math.max(m2,Math.abs(L2.vel[i]));ok(near(m2,exp,exp*0.01),'stesso risultato con la posizione in metri');}

console.log('6. Nessun picco artificiale tra giri');
{// a slow drift: lap 1 and lap 3 do not join. The old way (giri messi in fila e poi derivati) made a jump there.
  const S=session({pos:t=>5+t*0.02+2*Math.sin(2*Math.PI*0.5*t)});const laps=flying(S);const pick=[laps[0],laps[2]];
  const R=C.vdSusp(S,pick,{knee:50,range:250,bin:10});const x=R.w.FL;const tot=x.hist.n;
  const maxV=2*2*Math.PI*0.5+0.02;const beyond=x.hist.h.reduce((s,c,i)=>s+(Math.abs(-250+i*10+5)>maxV+10?c:0),0)+x.hist.lo+x.hist.hi;
  ok(beyond===0,`nessun campione oltre la velocità reale (${maxV.toFixed(1)} mm/s) su ${tot}`);
  // the naive way, for comparison: concatenate, then differentiate
  const cat=[];pick.forEach(l=>{const s=C.vdSeg(S.ch['Susp Pos FL'],l.t0,l.t1,0);for(let i=s.a;i<s.b;i++)cat.push(s.v[i]);});const d=C.vdDeriv(Float32Array.from(cat),100,3);let mx=0;for(const v of d)if(Number.isFinite(v))mx=Math.max(mx,Math.abs(v));
  ok(mx>maxV*3,`(controllo) derivando giri messi in fila compare un picco finto: ${mx.toFixed(0)} mm/s`);}

console.log('7. Segno compressione / estensione');
{const S=session();const l=flying(S);ok(C.vdSign(S,l,'FL').sign===1&&C.vdSign(S,l,'FL').cert==='verificato','posizione che cresce con il carico e cala con l\'altezza: verificato');
  const S2=session({sign:{FR:-1}});const s2=C.vdSign(S2,flying(S2),'FR');ok(s2.sign===-1&&s2.cert==='verificato','canale con segno opposto: riconosciuto');
  const S3=session({load:()=>4000,force:()=>1000});// ride height still correlates: one evidence only
  const s3=C.vdSign(S3,flying(S3),'FL');ok(s3.cert==='probabile','una sola evidenza: «probabile», non «verificato»');}

console.log('8. Oscillazioni e scarico della ruota');
{// at 35 s of each lap: a hit followed by a damped 6 Hz oscillation; and the load dropping to 0 for 0.2 s at 20 s
  const hit=t=>{const u=t%60-35;return u>0&&u<1?8*Math.exp(-u*1.5)*Math.sin(2*Math.PI*6*u):0;};
  const S=session({pos:t=>10+hit(t),load:(t,w)=>{const u=t%60-20;return w==='FL'&&u>0&&u<0.2?0:4000;}});const R=C.vdSusp(S,flying(S),{});
  const osc=R.groups.find(g=>g.k==='osc'&&g.w==='FL');ok(osc&&osc.rep&&near(C.vdMed(osc.ev.map(e=>e.hz)),6,0.6),`oscillazione trovata, ripetibile, a ${osc?C.vdMed(osc.ev.map(e=>e.hz)).toFixed(1):'—'} Hz (attesa 6)`);
  const un=R.groups.find(g=>g.k==='unload'&&g.w==='FL');ok(un&&un.rep&&near(C.vdMed(un.ev.map(e=>e.dur)),0.2,0.03),'ruota scarica per 0,2 s trovata in ogni giro');
  ok(!R.groups.some(g=>g.k==='unload'&&g.w==='FR'),'nessuno scarico dove il carico non cala');}

console.log('9. Massima corsa osservata ≠ fine corsa');
{const S=session();const X=C.vdAxles(S,flying(S));ok(X.stops.FL.st!=='stimato'&&Number.isFinite(X.stops.FL.obsMax),`molla lineare: nessun tampone (${X.stops.FL.st}), anche se esiste una corsa massima osservata`);
  const S2=session({force:x=>x<11.5?1000*x:11500+4000*(x-11.5),pos:t=>10+3*Math.sin(2*Math.PI*0.1*t)});const s2=C.vdAxles(S2,flying(S2)).stops.FL;
  ok(s2.st==='stimato'&&near(s2.at,11.5,1.5),`rigidezza ×4 oltre 11,5 mm: contatto stimato a ${fx_(s2.at)} mm`);}
function fx_(v){return Number.isFinite(v)?v.toFixed(1):'—';}

console.log('10. Affidabilità');
{const S=session();const l=flying(S);
  ok(C.chqReliability(S,l.slice(0,3),'susp',{perLap:[1,1,1],tol:0.5}).label!=='alta','3 giri: mai «alta»');
  ok(C.chqReliability(S,l,'susp',{perLap:[1,1,1,1,1],tol:0.5}).label==='alta','5 giri confrontabili e ripetibili: «alta»');
  ok(C.chqReliability(S,l,'susp',{}).label!=='alta','senza verifica di ripetibilità: non «alta»');
  ok(C.chqReliability(S,l,'susp',{perLap:[1,3,0,4,1],tol:0.5}).label==='bassa','poco ripetibile: «bassa»');
  ok(C.chqReliability(S,[],'susp',{}).label==='non analizzabile','nessun giro: non analizzabile');
  ok(C.chqReliability(S,l,'bal',{}).label==='non analizzabile','canali mancanti: non analizzabile');}

console.log('11. Confronti prima / dopo');
{const a=[0.20,0.22,0.19,0.21,0.20],b=[0.21,0.19,0.22,0.20,0.21],c=[0.10,0.11,0.09,0.10,0.12];
  ok(C.vdCompare(a,b,{better:-1}).verdict==='inconcludente','differenza dentro la variabilità: inconcludente');
  ok(C.vdCompare(a,c,{better:-1}).verdict==='migliorato'&&C.vdCompare(c,a,{better:-1}).verdict==='peggiorato','differenza netta: migliorato / peggiorato');
  ok(C.vdCompare([0.2,0.1],[0.1,0.05],{better:-1}).verdict==='inconcludente','troppo pochi giri: inconcludente');
  const S=session(),S2=session({meta:{venue:'Pista Test'}});const ca={...C.vdConditions(S,flying(S),null),fuel:30},cb={...C.vdConditions(S2,flying(S2),null),track:40,fuel:50};
  ok(C.vdCondDiffs(ca,cb).length===2,'condizioni diverse (pista, carburante) segnalate');}

console.log('12. Setup associato alla sessione');
{const S=session({meta:{venue:'Monza',date:'18/10/2026',time:'16:10:41',driver:'Test'}});const su=C.parseSVM('[GENERAL]\nFuelSetting=10//40 L\n[FRONTLEFT]\nCamberSetting=5//-2.5 deg\n','A.svm');
  ok(!C.sesSetupGet(S),'senza abbinamento: setup mancante');C.sesSetupSuggest(S,su);ok(C.sesSetupGet(S).st==='suggerito','aperto insieme alla telemetria: solo «suggerito»');
  C.sesSetupSet(S,su,'confermato');const kept=C.sesSetupGet(S);ok(kept.st==='confermato'&&kept.text.includes('CamberSetting=5'),'confermato con la copia del contenuto');
  const su2=C.parseSVM('[GENERAL]\nFuelSetting=12//48 L\n[FRONTLEFT]\nCamberSetting=7//-2.1 deg\n','A.svm');C.sesSetupSuggest(S,su2);
  ok(C.sesSetupGet(S).text.includes('CamberSetting=5')&&C.svmHash(su2.text)!==kept.hash,'file cambiato dopo: resta la copia storica, il cambio si riconosce');
  ok(C.suCarMatch({meta:{car:'BMW M Hybrid V8'}},{car:'Porsche_963 Hypercar'})===false&&C.suCarMatch({meta:{car:'BMW M Hybrid V8'}},{car:'BMW_M_Hybrid Hypercar WEC2026'})!==false,'auto diversa riconosciuta');}

console.log('13. File reali: nomi con accenti e setup salvati in italiano');
{const v='Autódromo José Carlos Pace';const b=ldWrite([{name:'Ground Speed',unit:'km/h',f:10,v:[0,1,2,3]}]);const u8=new Uint8Array(b);const e=new TextEncoder().encode(v);u8.fill(0,0x15e,0x15e+64);u8.set(e,0x15e);
  ok(C.parseLD(b).meta.venue===v,'nome della pista in UTF-8 letto correttamente');
  const su=C.parseSVM('[FRONTLEFT]\nTenderSpringSetting=0//Separata\nCamberSetting=5//-1.2 deg\n[GENERAL]\nPitstop1Setting=0//N/D\n','it.svm');
  ok(C.setupVal(su,'TenderSpringSetting')==null&&C.setupVal(su,'Pitstop1Setting')==null&&C.setupVal(su,'CamberSetting')==='-1.2 deg','setup in italiano: «Separata» e «N/D» non sono valori regolabili');}

console.log('14. Quale setup è compatibile con la telemetria');
{const S=session({extra:[{name:'Brake Bias Rear',unit:'%',f:100,v:gen(420,100,()=>46.3)}]});
  const A=C.parseSVM('[CONTROLS]\nRearBrakeSetting=10//53.7:46.3\n','A.svm'),B=C.parseSVM('[CONTROLS]\nRearBrakeSetting=12//53.2:46.8\n','B.svm');
  ok(C.suTeleCheck(S,A).st==='compatibile'&&C.suTeleCheck(S,B).st==='no','ripartizione frenata: un setup compatibile, l\'altro escluso');
  ok(C.suTeleCheck(S,C.parseSVM('[GENERAL]\nFuelSetting=1//10 L\n','C.svm')).st==='non verificabile','senza valori confrontabili: non verificabile, non «compatibile»');}


console.log('15. Frequenza effettiva e diagnosi bloccate');
{const S=session({fPos:20});const l=flying(S);const R=C.vdSusp(S,l,{});
  ok(R.w.FL.hist.n===0&&R.w.FL.velSrc==='non disponibile','posizione a 20 Hz: nessuna derivata o istogramma inventato');
  const held=session({pos:t=>10+3*Math.sin(2*Math.PI*0.5*Math.floor(t*20)/20)});
  ok(C.chqDamperInput(held,'FL').c===null,'posizione registrata a 100 Hz ma aggiornata a 20 Hz: esclusa');
  const ev=l.map(x=>({lap:x.num,li:x.i,w:'FL',t:5,d:300,ph:'str',cycles:3,hz:6,amp:5,decay:0.8}));
  const X={sus:{groups:[{k:'osc',w:'FL',d:300,rep:true,n:l.length,ev,ph:'str',kerb:0}],w:{FL:{sign:{sign:1}}}},pl:{lowG:[]},ax:{third:{}},opt:{knee:50}};
  const cards=C.techCards(S,l,null,X);
  ok(cards.length===1&&cards[0].rel.lv===0&&!cards[0].fx,'un fenomeno non analizzabile non propone modifiche al setup');
  const bad=session({posUnit:'furlong'});
  ok(C.vdSusp(bad,flying(bad),{}).w.FL===undefined,'unità sconosciuta: non interpretata come millimetri');}
console.log('16. Velocità misurata e frequenze diverse fra ruote');
{const extra=['FL','FR','RL','RR'].map(w=>({name:'Damper Vel '+w,unit:'mm/s',f:w==='FR'?200:100,v:gen(420,w==='FR'?200:100,t=>200*Math.sin(2*Math.PI*15*t))}));
  const S=session({fPos:20,extra});const l=flying(S);const R=C.vdSusp(S,l,{});
  ok(R.w.FL.f===100&&R.w.FR.f===200&&R.w.FL.velSrc==='misurato','la velocità mantiene i suoi 100/200 Hz anche con la posizione a 20 Hz');
  const A=C.vdAxles(S,l);ok(Math.abs(A.ph.str.rollF.p50)<0.01,'ruote con frequenze diverse allineate nel tempo: nessun rollio finto');}
console.log('17. Setup storico usato nei calcoli');
{const S=session({name:'history.ld',meta:{venue:'History Track'}}),l=flying(S);
  const a=C.parseSVM('[FRONTLEFT]\nPressureSetting=1//150 kPa\n','A.svm'),b=C.parseSVM('[FRONTLEFT]\nPressureSetting=2//180 kPa\n','B.svm');
  C.sesSetupSet(S,a,'confermato');
  ok(C.setupVal(C.sesSetupResolve(S,b),'PressureSetting','FRONTLEFT')==='150 kPa','selezionare B non sostituisce il setup A confermato nei calcoli');
  a.text='[FRONTLEFT]\nPressureSetting=9//220 kPa\n';
  ok(C.setupVal(C.sesSetupResolve(S,a),'PressureSetting','FRONTLEFT')==='150 kPa','il file originale modificato non altera la copia analizzata');
  C.LS.set('sesMode:'+C.sesKey(S),'selected');ok(C.sesSetupResolve(S,b)===b,'esplorare il setup selezionato richiede una scelta esplicita');
  C.LS.set('sesMode:'+C.sesKey(S),'saved');ok(C.sesSetupResolve(S,b).snapshot,'si può tornare alla copia confermata');}

console.log('18. Prova locale: parametro della ruota e condizioni');
{const S=session({name:'local-test.ld',meta:{venue:'Test Local'}}),l=flying(S);
  const su=C.parseSVM('[FRONTLEFT]\nSlowReboundSetting=1//3\n[REARLEFT]\nSlowReboundSetting=5//9\n','Axles.svm');
  let saved;C.engLapMode=()=>C.LS.get('eng:laps','best');C.suFind=()=>null;C.ptAll=()=>[];C.ptSave=a=>{saved=a;};C.proCarOf=s=>s.meta.car||'';
  const card={id:'osc:RL',t:'osc',fx:{key:'SlowReboundSetting',sec:'REARLEFT',label:'Rebound',dir:'-1'},pt:{k:'osc',w:'RL',frac:0.2,field:'cycles',better:-1},rep:{per:[3,3,3,3,3]}};
  C.techStartTest(S,l,card,su);const test=saved[0];
  ok(test.change.sec==='REARLEFT'&&test.base.val==='9','la prova posteriore salva il valore posteriore, non quello anteriore');
  const hotter=session({name:'hotter.ld',meta:{venue:'Test Local'},extra:[{name:'Track Temperature',unit:'C',f:1,v:gen(420,1,()=>40)}]});
  const J=C.techJudge(test,hotter,flying(hotter),su);
  ok(J.r==='inc'&&J.why.includes('pista'),'la scheda non dichiara migliorato un confronto a temperatura diversa');}
console.log('Assetto per fase (vista 3D)');
{const S=session({name:'pose.ld'});const P=C.vdPose(S,flying(S));const A=P.ph.str;
  ok(P.have.rh&&A&&Object.keys(P.ph).join()==='str','solo rettilineo quando gas pieno, niente freno e poco laterale');
  ok(near(A.rhF,50,0.5)&&near(A.rhR,50,0.5)&&near(A.rake,0,0.2),'altezze = mediana di 60 − posizione (50 mm), rake 0');
  ok(P.have.susp&&near(A.comp.FL,0,0.5),'sospensione relativa alla mediana del giro: 0 quando c\'è una sola fase');
  ok(Number.isNaN(A.t.FL[1])&&!P.have.temp&&!P.have.roll,'temperature e rollio mancanti restano NaN, non 0');}

// ---------- engine.js: a circuit built in DISTANCE (so slower laps take longer, not shorter), 4 corners ----------
// corners: [apex m, min km/h, side]; per lap: late = metres of delayed throttle after C1, os = extra rotation at C1 exit,
// ramp = metres to full throttle after C1, us3 = steering factor in the middle of C3
function circuit(per){const Lt=3600,CR=[[1000,90,1],[1800,130,-1],[2500,140,1],[3200,125,-1]],acc=6,dec=14,vmx=290/3.6,f=50;
  const env=(d,p)=>{let v=vmx,act={k:'top'};for(const [D0,V0] of CR)for(const sh of [-Lt,0,Lt]){const D=D0+sh,V=V0/3.6;
      if(d<=D){const x=Math.sqrt(V*V+2*dec*(D-d));if(x<v){v=x;act={k:'brk',D,c:D0};}}
      else{const late=D0===1000?p.late||0:0;const x=d<=D+late?V:Math.sqrt(V*V+2*acc*(d-D-late));if(x<v){v=x;act={k:'acc',D:D+late,c:D0,a0:D};}}}return {v,act};};
  const laps=[];let T0=0;for(let k=0;k<8;k++){const p=per(k);const n=Lt;const t=new Float64Array(n+1),v=new Float64Array(n+1);for(let d=0;d<=n;d++){v[d]=env(d,p).v;if(d)t[d]=t[d-1]+2/(v[d]+v[d-1]);}
    laps.push({k,p,t0:T0,t,v});T0+=t[n];}
  const Tend=T0;const N=Math.floor(Tend*f);const ch={};const names=['Ground Speed','Lap Number','Throttle Pos','Brake Pos','G Force Lat','G Force Long','Steering','Local Rotation Y','Gear','Engine RPM','Current Sector'];names.forEach(x=>ch[x]=new Array(N));
  let li=0;for(let i=0;i<N;i++){const tt=i/f;while(li<laps.length-1&&laps[li+1].t0<=tt)li++;const L=laps[li];const tl=tt-L.t0;let lo=0,hi=Lt;while(hi-lo>1){const m=(lo+hi)>>1;if(L.t[m]<=tl)lo=m;else hi=m;}
    const fr=(tl-L.t[lo])/((L.t[hi]-L.t[lo])||1);const d=lo+fr;const {v,act}=env(d,L.p);const kmh=v*3.6;
    let thr=100,brk=0;if(act.k==='brk'){thr=0;const left=act.D-d;brk=left>30?100:Math.max(0,100*left/30);}else if(act.k==='acc'){const x=d-act.D;const ramp=act.c===1000?(L.p.ramp||30):30;thr=x<0?15:Math.min(100,20+80*x/ramp);if(d<act.D)thr=15;}
    // lateral g: a bump of ±60 m around each apex
    let lat=0,side=0,cK=0;for(const [D0,V0,sg] of CR)for(const sh of [-Lt,0,Lt]){const x=d-(D0+sh);if(Math.abs(x)<60){const w=Math.cos(x/60*Math.PI/2)**2;const R=(V0/3.6)**2/(1.6*9.81);lat=sg*(v*v/R)/9.81*w;side=sg;cK=D0;}}
    let stF=1;if(cK===2500&&Math.abs(d-2500)<25)stF=L.p.us3||1;const steer=lat*15*stF;
    let os=0;if(cK===1000&&d>1005&&d<1060)os=L.p.os||0;const yaw=v>1?lat*9.81/v*(1+os):0;
    const gear=1+[80,120,160,200,240,280].filter(x=>kmh>=x).length;const bandLo=[0,80,120,160,200,240,280][gear-1];
    ch['Ground Speed'][i]=kmh;ch['Lap Number'][i]=L.k;ch['Throttle Pos'][i]=thr;ch['Brake Pos'][i]=brk;ch['G Force Lat'][i]=lat;ch['Steering'][i]=steer;ch['Local Rotation Y'][i]=yaw;
    ch['Gear'][i]=gear;ch['Engine RPM'][i]=3000+(kmh-bandLo)/40*5000;ch['Current Sector'][i]=d<1300?0:d<2600?1:2;}
  // longitudinal g from the speed, with a short dip after each upshift (the gearbox cut)
  const sp=ch['Ground Speed'];for(let i=0;i<N;i++){const a=i>0&&i<N-1?(sp[i+1]-sp[i-1])/3.6*f/2/9.81:0;ch['G Force Long'][i]=-a;}  // LMU writes + under braking, − under power
  for(let i=1;i<N;i++)if(ch['Gear'][i]>ch['Gear'][i-1])for(let j=i;j<Math.min(N,i+8);j++)ch['G Force Long'][j]*=0.1;
  const chs=names.map(n=>({name:n,unit:{'Ground Speed':'km/h','Throttle Pos':'%','Brake Pos':'%','G Force Lat':'G','G Force Long':'G','Steering':'%','Local Rotation Y':'rad/s','Engine RPM':'rpm'}[n]||'',f,v:ch[n]}));
  return C.buildSession(C.parseLD(ldWrite(chs,{venue:'Circuito Test'})),'circuit.ld');}
console.log('19. Motore condiviso: curve in 9 fasi, metriche di guida, delta B − A');
{const S=circuit(k=>({late:k===3?40:0}));const L=flying(S);const ref=L.find(l=>l.num===2)||L[1];const slow=L.find(l=>l.num===3);
  const gA=C.lapGrid(S,ref,1),gB=C.lapGrid(S,slow,1,gA.len);const sg=C.enSegs(gA);const c1=sg.corners.find(c=>Math.abs(c.dApex-1000)<30);
  ok(L.length>=5&&sg.corners.length===4,'4 curve trovate sul giro di riferimento');
  ok(c1&&c1.B.every((x,i)=>!i||x>=c1.B[i-1])&&C.EN_PH.length===9,'curva 1: 9 fasi in ordine, nessuna con lunghezza negativa');
  const M=C.enCorner(gA,c1);
  ok(near(M.vMin.v,90,1.5)&&M.vMin.src==='mis','velocità minima 90 km/h (misurata)');
  ok(near(M.brakePeak.v,100,0.5)&&M.brakeV.v>200&&M.trail.v>0&&M.trail.src==='der','frenata: picco 100%, velocità iniziale alta, trail braking derivato > 0');
  ok(M.lock.src==='nd'&&Number.isNaN(M.lock.v),'senza velocità delle ruote i bloccaggi sono «non disponibile», non zero');
  const dl=C.enDelta(gA,gB);ok(dl[dl.length-1]>0.3,'delta = B − A: il giro con l\'uscita ritardata perde tempo (valore positivo)');
  const st=sg.straights.find(s=>s.k===c1.k);const R=C.enStraight(gA,gB,st);const sum=Object.values(R.dz).reduce((a,b)=>a+b,0);
  ok(Math.abs(sum-R.dt)<1e-6,'rettilineo: le zone sommano esattamente il delta del tratto (niente doppio conteggio)');
  ok(R.cause.zone==='exit'&&R.B.vIn<R.A.vIn-5,'la perdita nasce dall\'uscita: velocità ereditata più bassa');
  ok(R.A.shifts.length>=3&&R.A.shifts.every(s=>s.dur>0&&s.to===s.from+1)&&R.A.accSrc==='mis','cambiate trovate con durata, accelerazione misurata');
  ok(R.bands.length>0&&R.cause.ev.length>0,'tempi tra le velocità e prove numeriche presenti');
  const Rs=C.enStraight(gA,C.lapGrid(S,L.find(l=>l.num===4),1,gA.len),st);ok(!Rs.cause.zone,'due giri uguali: nessuna causa inventata');}
console.log('20. Passo, giro ideale, potenziale, giri medi e coppia automatica');
{const S=circuit(k=>({late:k===3?60:k===5?20:0}));const L=flying(S);const P=C.enPace(S,L);
  ok(P.mean>P.median&&P.ideal<=P.best+1e-6,'passo medio > mediano con un giro lento; giro ideale per settori ≤ migliore');
  const pot=C.enPotential(S,L,L[0]);const segSum=pot.segs.reduce((s,x)=>s+x.best.t,0);
  ok(Math.abs(segSum-pot.pot)<1e-6&&pot.pot<=Math.min(...L.map(l=>l.time))+1e-3,'potenziale per tratti: somma dei tratti, non oltre il giro migliore');
  const avg=C.enAvgLap(S,L.slice(0,3),C.lapGrid(S,L[0],1).len);ok(avg&&near(avg.t[avg.n-1],(L[0].time+L[1].time+L[2].time)/3,0.05),'giro medio di più giri sulla stessa griglia');
  const pr=C.enAutoPair(S,S);ok(pr&&pr.a.i!==pr.b.i,'coppia più confrontabile scelta in automatico');}
console.log('21. Sovrasterzo e sottosterzo: setup, guida, dati insufficienti');
{const S=circuit(()=>({os:0.35}));const L=flying(S);const H=C.enHandling(S,L,L[0]);const it=H.items.find(x=>x.k===1&&x.kind==='os'&&x.grp==='usc');
  ok(H.ok&&H.yaw&&it&&it.freq===1&&it.verdict==='setup','sovrasterzo in uscita su tutti i giri con comandi uguali: setup');
  ok(!H.items.some(x=>x.kind==='os'&&x.k!==1),'nessun sovrasterzo nelle curve pulite');
  const G=circuit(k=>({os:k<=2?0.35:0,ramp:k<=2?8:60}));const LG=flying(G);const HG=C.enHandling(G,LG,LG[LG.length-1]);const ig=HG.items.find(x=>x.k===1&&x.kind==='os');
  ok(ig&&ig.verdict==='guida'&&Math.abs(ig.corr)>=0.6,'sovrasterzo solo dove il gas si apre di colpo: guida');
  const U=circuit(()=>({us3:1.6}));const LU=flying(U);const HU=C.enHandling(U,LU,LU[0]);
  ok(HU.items.some(x=>x.k===3&&x.kind==='us'&&x.grp==='cen'),'più sterzo a parità di g laterale al centro della curva 3: sottosterzo');
  const F=C.enFixes({kind:'os',grp:'usc'},C.EN_PROF_DEF);ok(F.length&&F.every(x=>x.key&&x.dir&&!/\d/.test(x.dir)),'modifiche proposte come direzione, senza valori inventati');
  const two=C.enHandling(S,L.slice(0,2),L[0]);ok(two.items.every(x=>x.verdict==='dati'),'con 2 giri: «dati insufficienti», mai un verdetto');}

console.log('22. Strategia endurance: bandiera, soste, servizi, alternative');
{const c={...C.ST_DEF,pitLane:30,fuelRate:2,tyreTime:15,driverTime:8,simult:true,tank:90,marginLaps:0.3,saveMax:0.08,saveCost:0.35};
  const f=C.stFlagLaps({kind:'time',rem:600,leadPace:100,leadTil:40,myPace:102,myTil:0});
  ok(f.ok&&f.laps===7&&near(f.tFin,660,1e-9),'gara a tempo: il leader chiude al primo passaggio dopo lo scadere, noi al passaggio successivo (7 giri)');
  ok(C.stFlagLaps({kind:'laps',lapsRem:12}).laps===12&&!C.stFlagLaps({kind:'time',rem:600,leadPace:NaN,myPace:100}).ok,'gara a giri; senza passo del leader nessuna previsione');
  const T1=C.stStopTime(c,{fuel:60,tyres:true,driver:true}),T2=C.stStopTime({...c,simult:false},{fuel:60,tyres:true,driver:true});
  ok(near(T1.svc,30,1e-9)&&near(T2.svc,53,1e-9)&&near(T1.total,60,1e-9),'servizi in contemporanea (il più lungo) o in sequenza (la somma)');
  const st={laps:30,fuel:50,fpl:3,ve:-1,vpl:NaN,pace:100,tank:90};
  ok(!C.stPlan(c,st,{n:0}).ok&&C.stMinStops(c,st)===1,'30 giri con 50 L a 3 L/giro: serve una sosta');
  const p=C.stPlan(c,st,{n:1});ok(p.ok&&p.stints.length===2&&p.stints[0].laps+p.stints[1].laps===30&&near(p.stops[0].addF,40.9,0.01),'una sosta: due stint da 15 giri, rifornimento di 40,9 L (15 giri + margine − rimasto)');
  const s2={...st,fuel:88};const s=C.stSaveFor(c,s2,0);ok(near(s,0.0319,0.002),'risparmio necessario per evitare la sosta: 3,2%');
  const A=C.stAlternatives(c,s2);const ids=A.alts.map(a=>a.id);
  ok(A.ok&&A.alts.length>=3&&['min','save','plus'].every(x=>ids.includes(x)),'almeno tre strategie a confronto');
  ok(A.best.id==='save'&&A.alts.find(a=>a.id==='min').dt>20,'il risparmio vince se costa meno della sosta (Δ della sosta > 20 s)');
  const ve={laps:20,fuel:80,fpl:2,ve:0.5,vpl:0.04,pace:100,tank:90};ok(C.stMinStops(c,ve)===1&&!C.stPlan(c,ve,{n:0}).ok,'limite reale: l\'energia virtuale finisce prima del carburante');
  const long={laps:90,fuel:90,fpl:3,ve:-1,vpl:NaN,pace:100,tank:90};const cs={...c,simult:false};const p1=C.stPlan(cs,long,{n:3,k:1}),p2=C.stPlan(cs,long,{n:3,k:2});
  ok(p1.stops.filter(x=>x.tyres).length===3&&p2.stops.filter(x=>x.tyres).length===1&&p2.time<p1.time,'doppio stint gomme: meno cambi, soste più corte con servizi in sequenza');
  const pd=C.stPlan(c,{...long,order:['Anna','Bruno']},{n:3});ok(pd.stops.every(x=>x.driver)&&pd.stints.map(x=>x.driver).join()==='Anna,Bruno,Anna,Bruno','ordine piloti alternato con cambio a ogni sosta');
  const sc=C.stPlan({...c,scLaps:5},st,{n:1});ok(sc.time>p.time&&sc.risk!=='basso','neutralizzazione impostata: tempo più lungo e rischio non basso');
  ok(!C.stPlan(c,{...st,fpl:NaN}).ok,'senza consumo misurato nessun piano');}
console.log('23. Rivali, traffico, piloti e decisioni');
{const r=C.stRivalStop([{lap:10},{lap:30},{lap:50}],55);ok(r.ok&&r.lap===70&&r.conf==='alta'&&r.in===15,'prossima sosta del rivale dai suoi stint (20 giri, attendibilità alta)');
  ok(!C.stRivalStop([],10).ok,'senza soste viste: non stimabile');
  const d=C.stDeg([100,100.1,100.2,100.3,100.4,100.5]);ok(d.ok&&near(d.slope,0.1,1e-6),'degrado di 0,1 s/giro riconosciuto');
  ok(!C.stDeg([100,100.4,99.8,100.3,99.9,100.2]).ok,'oscillazioni senza tendenza: nessun degrado dichiarato');
  const me={veh:'us',cls:'HY',g:100},cars=[me,{veh:'a',cls:'HY',g:129,drv:'A'},{veh:'b',cls:'GT3',g:129.5,drv:'B'},{veh:'c',cls:'HY',g:150}];
  const rj=C.stRejoin(cars,me,30);ok(rj.pic===2&&rj.traffic.length===2&&rj.traffic[0].r.veh==='b','rientro dietro alla prima Hypercar, GT3 a 0,5 s');
  const ap=C.stApproach([{veh:'us',cls:'GT3',g:100},{veh:'h',cls:'HY',g:95}],{veh:'us',cls:'GT3',g:100},x=>x.cls==='HY'?100:105,5);ok(ap.length===1&&near(ap[0].laps,1,1e-9),'Hypercar 5 s dietro con 5 s/giro in più: ci raggiunge in un giro');
  const D=C.stDrivers([{drv:'A',t:100,clean:true,fuel:3},{drv:'A',t:101,clean:true,fuel:3.1},{drv:'B',t:103,clean:true,fuel:2.8}],{min:150,max:3000});
  ok(D.find(x=>x.name==='A').time===201&&near(D.find(x=>x.name==='B').minLeft,47,1e-9),'tempo guidato e minimo ancora da fare per pilota');
  const x1=C.stDecide({conn:'on',age:1,left:2.4,lim:'fuel',extra:[{k:'box',txt:'doppio'}]});ok(x1[0].txt==='Box tra 2 giri'&&x1.filter(o=>o.k==='box').length===1,'«BOX TRA 2 GIRI» una volta sola');
  const x2=C.stDecide({conn:'on',age:20,left:2.4});ok(x2[0].k==='stale'&&!x2.some(o=>o.k==='box'),'dati vecchi: avviso e nessuna previsione precisa');
  ok(C.stDecide({conn:'off',left:1}).map(o=>o.k).join()==='conn','connessione interrotta: solo l\'avviso di connessione');}
console.log('24. Regressioni della postazione: rischio, giri non validi, diagnosi, profilo');
{const c={...C.ST_DEF,tank:90,marginLaps:0.3};const st={laps:30,fuel:50,fpl:3,ve:-1,vpl:NaN,pace:100,tank:90};
  const p=C.stPlan(c,st,{n:1});ok(p.ok&&p.risk!=='alto'&&p.risk!=='impossibile','piano che rispetta il margine impostato: rischio non «alto»');
  const p0=C.stPlan({...c,marginLaps:0},st,{n:1});ok(p0.ok&&p0.risk==='alto','senza margine di sicurezza: rischio «alto»');
  const S=circuit(()=>({}));const L=flying(S);L[1].invalid=true;
  ok(!C.enLaps(S).includes(L[1])&&C.enLaps(S,{invalid:true}).length===1&&C.enLaps(S,{invalid:true})[0]===L[1],'giri non validi analizzati a parte, mai mescolati ai validi');
  const O=circuit(()=>({os:0.35}));const LO=flying(O);const H=C.enHandling(O,LO,LO[0]);
  ok(H.items.length&&H.items.every(i=>Array.isArray(i.vals)&&i.vals.length===i.n),'ogni sintomo porta i valori giro per giro (ripetibilità per l\'affidabilità)');
  ok(H.items.every(i=>['guida','setup','misto','esterno','dati'].includes(i.verdict)),'ogni sintomo è classificato: guida, setup, misto, esterno o dati insufficienti');
  const it={kind:'us',grp:'cen'};const F1=C.enFixes(it,{...C.EN_PROF_DEF,long:'costante'});
  ok(F1[F1.length-1].key==='RWSetting'&&F1[F1.length-1].clash,'profilo «stint lunghi costanti»: la modifica che aumenta l\'usura va in fondo e segnalata');
  const free=Object.fromEntries(Object.keys(C.EN_PROF_DEF).map(k=>[k,'libero']));ok(C.enFixes(it,free).every(f=>!f.clash),'profilo senza priorità: nessun contrasto segnalato');}
console.log('25. Errori di calcolo segnalati sulla 2.29.0 (riprodotti)');
{const c={...C.ST_DEF,tank:90,marginLaps:0.3};
  // fine gara: un giro alla bandiera, autonomia 1,5 giri
  const e1=C.stDecide({conn:'on',age:1,left:1.5,need:1,lim:'fuel',margin:0.3});ok(!e1.some(o=>o.k==='box'),'fine gara: 1 giro alla bandiera con 1,5 giri di autonomia, nessuna chiamata ai box');
  const e2=C.stDecide({conn:'on',age:1,left:1.5,need:1.35,lim:'fuel',margin:0.3});ok(!e2.some(o=>o.k==='box')&&e2.some(o=>o.k==='fuel'),'arrivo alla bandiera con margine sotto la sicurezza: avviso di risparmio, non box');
  ok(C.stDecide({conn:'on',age:1,left:1.5,need:3,lim:'fuel'}).some(o=>o.k==='box'),'se non arriva alla bandiera il box resta');
  const fin={laps:2,fuel:5.5,fpl:3,ve:-1,vpl:NaN,pace:100,tank:90};
  ok(C.stPlan(c,{...fin,lapDone:0.6},{n:0}).ok&&!C.stPlan(c,{...fin,lapDone:0},{n:0}).ok,'il giro in corso conta solo per la parte che manca (0,4 + 1 giro)');
  // energia virtuale allo 0%
  const r=C.stRange({fuel:24,fpl:2,ve:0,vpl:0.03});ok(r.left===0&&r.lim==='ve','energia virtuale allo 0%: autonomia 0 giri, limite energia (non 12 giri dal carburante)');
  ok(Number.isNaN(C.stRange({fuel:24,fpl:NaN,ve:0.5,vpl:NaN}).left),'senza consumi misurati nessuna autonomia inventata');
  ok(!C.stPlan(c,{laps:5,fuel:24,fpl:2,ve:0,vpl:0.03,pace:100,tank:90},{n:0}).ok,'piano con energia a 0%: serve una sosta subito');
  // multiclasse: Hypercar avanti di due giri in gara ma 518 m dietro in pista
  const me={veh:'us',cls:'GT3',g:1000,ld:5000},hy={veh:'h',cls:'HY',g:1000-2*210-3,ld:5000-518};const pace=x=>x.cls==='HY'?210:230;
  const a1=C.stApproach([me,hy],me,pace,5,13600)[0];ok(a1&&near(a1.laps,0.4,0.02),'Hypercar 518 m dietro in pista, 20 s/giro più veloce: arriva tra 0,4 giri (prima 19,6)');
  ok(C.stApproach([me,{...hy,inPit:true}],me,pace,5,13600).length===0,'auto ai box: non è «in arrivo»');
  ok(C.stLapsTxt(0.4)==='0,4 giri'&&C.stLapsTxt(7.6)==='8 giri','giri scritti con i decimali sotto i due giri');
  // Safety Car: il consumo ridotto entra nel calcolo delle soste
  const scs={laps:20,fuel:54,fpl:3,ve:-1,vpl:NaN,pace:100,tank:90};
  ok(C.stMinStops(c,scs)===1&&C.stMinStops({...c,scLaps:5},scs)===0,'5 giri di SC a metà consumo: il carburante basta, nessuna sosta (prima ne calcolava una)');
  ok(C.stScBox({...c,scLaps:2},{...scs,fuel:80})===null,'SC in corso con carburante sufficiente: nessuna chiamata «box sotto SC»');
  const lng={laps:28,fuel:60,fpl:3,ve:-1,vpl:NaN,pace:100,tank:90};const sb=C.stScBox({...c,scLaps:2},lng);
  ok(sb&&sb.n0===1,'SC in corso con una sosta comunque necessaria e la finestra aperta: box ora');
  ok(C.stScBox({...c,scLaps:2},{...lng,laps:40})===null,'SC in corso ma fermarsi ora aggiungerebbe una sosta: nessuna chiamata');
  ok(C.stPlan(c,{...lng,laps:40},{n:1,at:0}).ok===false,'sosta forzata «ora»: non viene spostata più avanti di nascosto');
  // diagnosi: niente setup senza prove sufficienti
  const O=circuit(()=>({os:0.35}));const LO=flying(O);const H3=C.enHandling(O,LO.slice(0,3),LO[0]);const i3=H3.items.find(x=>x.k===1&&x.kind==='os'&&x.grp==='usc');
  ok(i3&&i3.verdict==='dati'&&/almeno 5/.test(i3.why),'sovrasterzo in 3 giri su 3: «da confermare», servono almeno 5 giri (prima: setup)');
  const H5=C.enHandling(O,LO,LO[0]);ok(H5.items.filter(x=>x.verdict==='setup').every(x=>x.n>=5&&x.freq>=0.8&&x.why),'«setup» solo con almeno 5 giri, 80% di frequenza e il motivo scritto');
  // giri invalidati: mai tra i giri confrontati
  const V=circuit(()=>({}));const LV=flying(V);LV.slice(0,LV.length-2).forEach(l=>l.invalid=true);const pk=C.enPickLaps(V,'best',5);
  ok(pk.length===2&&pk.every(l=>!l.invalid),'Race Engineer: con 2 giri validi ne confronta 2, mai gli invalidati (prima «3 su 2»)');}
console.log('26. Programma prove: modifica pianificata e controllo misurato');
{const B=circuit(()=>({os:0.35}));const LB=flying(B);B.id='prima';B.meta={...B.meta,car:'Auto',venue:'Pista'};const HB=C.enHandling(B,LB,LB[0]);const it=HB.items.find(x=>x.k===1&&x.kind==='os'&&x.grp==='usc');
  const t=C.enTestNew(it,B,{key:'RearAntiSwaySetting',label:'barra antirollio posteriore',dir:'più morbida',cost:'più sottosterzo'},'P6');
  ok(t.status==='da provare'&&t.before.vals.length===it.n&&t.fix.now==='P6','prova salvata con i valori giro per giro di prima e il valore attuale');
  ok(C.enTestCheck(t,B,HB,LB,null)===null,'la stessa sessione non controlla la prova');
  const G=circuit(()=>({}));const LG=flying(G);G.id='dopo';G.meta={...G.meta,car:'Auto',venue:'Pista'};const r1=C.enTestCheck(t,G,C.enHandling(G,LG,LG[0]),LG,null);
  ok(r1&&r1.status==='migliorata','sessione dopo senza sovrasterzo: prova «migliorata»');
  const W=circuit(()=>({os:0.6}));const LW=flying(W);W.id='peggio';W.meta={...W.meta,car:'Auto',venue:'Pista'};const r2=C.enTestCheck(t,W,C.enHandling(W,LW,LW[0]),LW,null);
  ok(r2&&r2.status==='peggiorata','sovrasterzo più forte dopo la modifica: prova «peggiorata»');
  const O=circuit(()=>({}));const LO=flying(O);O.id='altra';O.meta={...O.meta,car:'Altra auto',venue:'Pista'};ok(C.enTestCheck(t,O,C.enHandling(O,LO,LO[0]),LO,null)===null,'un\'altra auto non controlla la prova');
  const r3=C.enTestCheck(t,G,C.enHandling(G,LG,LG[0]),LG.slice(0,2),null);ok(r3&&r3.status==='inconcludente','con 2 giri dopo: inconcludente');}
console.log('27. Strategia: passo corretto, undercut, posizione dopo le soste, soste manuali, tempi di guida');
{const c={...C.ST_DEF,tank:90,marginLaps:0.3};
  // passo corretto: 2 stint di 10 giri, 90 L a 3 L/giro, 0,1 s/giro di degrado, rumore ±0,05 s
  const mk=deg=>{const L=[];for(let st=0;st<2;st++)for(let a=1;a<=10;a++){const fuel=90-3*(a-1);L.push({st,age:a,fuel,drv:st?'B':'A',t:100+0.03*fuel+deg*(a-1)+(a%2?0.05:-0.05)});}return L;};
  const P=C.stCorrPace(mk(0.1));ok(P.ok&&P.degOk&&near(P.deg,0.1,0.02)&&near(P.pace,100,0.08),'degrado misurato 0,1 s/giro, passo corretto ≈ 100 s (serbatoio vuoto, gomme nuove)');
  const P0=C.stCorrPace(mk(0));ok(P0.ok&&!P0.degOk&&near(P0.pace,100,0.08),'senza degrado vero: non usato, il passo resta corretto per la benzina');
  ok(near(P.drivers.A.pace,P.drivers.B.pace,0.08),'due piloti con lo stesso passo vero: stesso passo corretto anche con carichi diversi');
  ok(!C.stCorrPace(mk(0.1).slice(0,4)).ok,'meno di 5 giri: passo corretto non calcolato');
  // undercut / overcut
  const U=C.stUndercut({gap:1,myPace:100,rvPace:100,myAge:20,rvAge:20,deg:0.1,warm:1.5});
  ok(U.ok&&near(U.under[0].gain,1.9,0.01)&&U.under[0].pass,'undercut: ti fermi ora, lui il giro dopo → guadagni 1,9 s, passi chi è 1 s davanti');
  const U3=C.stUndercut({gap:3,myPace:100,rvPace:100,myAge:20,rvAge:20,deg:0.1,warm:1.5});ok(!U3.under[0].pass&&U3.under[2].pass,'3 s di distacco: non basta se si ferma subito, basta se resta fuori 3 giri');
  ok(U.pick==='under'&&U.bestO.gain<0,'gomme vecchie con degrado: undercut sì, overcut no');
  ok(C.stUndercut({gap:1,myPace:100,rvPace:100,deg:0,warm:1.5}).pick==='none','senza degrado le gomme nuove non fanno guadagnare: nessun undercut');
  // posizione dopo la sosta
  const pa=C.stPosAfter([{lap:10,total:60}],{pace:100},[{id:'A',rel:-30,pace:100,nextIn:20,len:30,loss:60},{id:'B',rel:40,pace:100,nextIn:5,len:30,loss:60},{id:'C',rel:30,pace:100,nextIn:25,len:30,loss:60}])[0];
  ok(pa.pos===3&&pa.front.id==='C'&&near(pa.front.rel,-30,0.01)&&pa.back.id==='B','dopo la sosta del giro 10: P3, 30 s dietro C che non si è ancora fermato, B dietro');
  ok(C.stPosAfter([{lap:10,total:60}],{pace:100},[{id:'D',rel:10,pace:100,nextIn:NaN}],{len:30,loss:60})[0].est,'sosta del rivale mai vista: stima segnalata');
  // soste manuali
  const st={laps:30,fuel:50,fpl:3,ve:-1,vpl:NaN,pace:100,tank:90};const m1=C.stPlan(c,st,{fixed:[15]});
  ok(m1.ok&&m1.stops[0].lap===15&&m1.lens.join()==='15,15','sosta manuale al giro 15: piano valido, stint 15 + 15');
  const m2=C.stPlan(c,st,{fixed:[20]});ok(!m2.ok&&/al massimo 16 giri/.test(m2.why[0]),'sosta manuale al giro 20 oltre l\'autonomia: dice fin dove si arriva (16)');
  ok(!C.stPlan(c,st,{fixed:[]}).ok&&/un'altra sosta/.test(C.stPlan(c,st,{fixed:[]}).why[0]),'nessuna sosta con 30 giri da fare: «serve un\'altra sosta»');
  // tempi di guida
  const dc=C.stDriveCheck({stints:[{driver:'A',laps:30},{driver:'B',laps:30}]},{A:3000},{max:5400,min:3000},{_:100});
  ok(dc.find(d=>d.name==='A').over&&!dc.find(d=>d.name==='B').short,'pilota A oltre il massimo di guida con il piano, B al minimo esatto');}

console.log('28. Telemetria LMU .duckdb: nomi, unità, eventi, giri');
{// the tables as parseDuck reads them from the file (one array per column), on a 200 s session at constant speed
  const t0=1000,dur=200,F=100,n=dur*F,A=(m,f)=>Float32Array.from({length:Math.round(dur*f)},(_,i)=>m(i/f));
  const W4=(f,m)=>({value1:A(t=>m(t,0),f),value2:A(t=>m(t,1),f),value3:A(t=>m(t,2),f),value4:A(t=>m(t,3),f)});
  const chans=[{name:'Ground Speed',f:F,unit:'km/h',cols:{value:A(()=>180,F)}},{name:'GPS Time',f:F,unit:'s',cols:{value:Float64Array.from({length:n},(_,i)=>t0+i/F)}},
    {name:'Steering Pos',f:F,unit:'%',cols:{value:A(t=>20*Math.sin(t),F)}},{name:'Lap Dist',f:10,unit:'m',cols:{value:A(t=>((t-20)%50+50)%50*50,10)}},
    {name:'Susp Pos',f:F,unit:'m',cols:W4(F,(t,w)=>0.02+0.001*w)},{name:'Wheel Speed',f:F,unit:'m/s',cols:W4(F,()=>50)},
    {name:'TyresTempLeft',f:F,unit:'C',cols:W4(F,(t,w)=>60+w)},{name:'TyresTempRight',f:F,unit:'C',cols:W4(F,(t,w)=>70+w)},
    {name:'G Force Long',f:F,unit:'G',cols:{value:A(t=>t<50?-2:0.5,F)}},{name:'Brake Bias Rear',f:10,unit:'%',cols:{value:A(()=>0.4765,10)}},{name:'Engine Max RPM',f:10,unit:'rpm',cols:{value:A(()=>10656,10)}},{name:'Brake Pos Unfiltered',f:F,unit:'%',cols:{value:A(t=>t%50<3?90:0,F)}},
    {name:'Brakes Temp',f:50,unit:'C',cols:W4(50,(t,w)=>w===3?-273.15:400)},{name:'SoC',f:20,unit:'%',cols:{value:A(()=>55,20)}}];
  const ev=(name,unit,pts)=>({name,unit,ts:Float64Array.from(pts,p=>t0+p[0]),cols:{value:Float64Array.from(pts,p=>p[1])}});
  const events=[ev('Lap','',[[0,1],[20,2],[70,3],[120,4],[170,5]]),ev('Lap Time','s',[[0,0],[70,50.0123],[120,49.9871],[170,50.0042]]),
    ev('In Pits','',[[0,1],[12,0]]),ev('Gear','',[[0,1],[5,2],[9,3]])];
  const P=C.duckBuild({meta:{TrackName:'Pista Test',CarName:'Auto Test',SessionType:'Practice',RecordingTime:'2026-12-15T22_16_45Z',CarSetup:'{"VM_FRONT_WING":{"value":3}}'},chans,events});
  const ch=P.ch;
  ok(ch['Steering']&&ch['Steering'].alias==='Steering Pos'&&ch['Lap Distance']&&ch['Battery Charge Level'],'nomi LMU → nomi dell\'app (Steering Pos → Steering, Lap Dist → Lap Distance, SoC → Battery Charge Level)');
  ok(near(ch['Susp Pos FL'].v[0],20,1e-3)&&near(ch['Susp Pos RR'].v[0],23,1e-3)&&ch['Susp Pos FL'].u==='mm','quattro ruote (value1..4 = FL FR RL RR), metri → mm');
  ok(ch['Tyre Temp FL Outer'].v[0]===60&&ch['Tyre Temp FR Inner'].v[0]===61&&ch['Tyre Temp FL Inner'].v[0]===70&&ch['Tyre Temp FR Outer'].v[0]===71,'gomme: lato sinistro = esterno sulle ruote di sinistra, interno su quelle di destra');
  ok(Number.isNaN(ch['Brake Temp RR'].v[0])&&ch['Brake Temp FL'].v[0]===400&&ch['Brake Temp FL'].u==='°C','−273 °C diventa «mancante»');
  ok(!ch['Wheel Rot Speed FL']&&!ch['Wheel Speed FL']&&ch['Wheel Ground Speed FL'].v[0]===50,'«Wheel Speed» del DuckDB è la velocità del suolo alla ruota: nessuna rotazione inventata');
  ok(near(ch['G Force Long'].v[100],2,1e-6)&&near(ch['G Force Long'].v[6000],-0.5,1e-6)&&ch['G Force Long'].conv.some(c=>c.k===-1&&c.cert==='certa'),'G longitudinale: segno come nel MoTeC, + in frenata');
  ok(near(ch['Brake Bias Rear'].v[5],47.65,1e-3)&&ch['Brake Bias Rear'].u==='%','ripartizione dei freni: 0,4765 → 47,65 %');
  ok(!ch['Engine Max RPM']&&ch['Engine RPM Ceiling'].v[0]===10656,'giri massimi del DuckDB: non sono il limitatore, stanno sotto un altro nome');
  const ln=ch['Lap Number'];ok(ln.f===100&&ln.v[1999]===1&&ln.v[2000]===2&&ln.v[ln.n-1]===5&&ch['Gear'].v[600]===2,'eventi → canali a gradino (giro, marcia) con il cambio all\'istante giusto');
  ok(ch['Session Elapsed Time']&&near(ch['Session Elapsed Time'].v[100],t0+10,1e-3),'tempo di sessione dal primo GPS Time');
  const when=new Date(Date.UTC(2026,11,15,22,16,45)),p2=x=>String(x).padStart(2,'0');
  ok(P.meta.venue==='Pista Test'&&P.meta.fmt==='duckdb'&&P.meta.date===`${p2(when.getDate())}/${p2(when.getMonth()+1)}/${when.getFullYear()}`&&P.meta.time===`${p2(when.getHours())}:${p2(when.getMinutes())}:${p2(when.getSeconds())}`&&P.meta.setup?.VM_FRONT_WING?.value===3,'intestazione: pista, data e ora (da UTC a ora locale), setup del file');
  const S=C.buildSession(P,'test.duckdb'),L=S.laps.filter(l=>l.complete);
  ok(L.length===3&&L.every(l=>l.official)&&near(L[0].time,50.0123,1e-4)&&near(L[1].time,49.9871,1e-4)&&near(S.et0,t0,0.01),'sessione: 3 giri lanciati con il tempo ufficiale dell\'evento «Lap Time»');
  const e0=C.enEvents(S,L[0]);ok(!e0.has.lock&&!e0.has.spin&&C.slipEvents(S,L)===null&&C.chqAnalysis(S,C.ANA.find(a=>a.id==='slip')).st!=='ok','solo DuckDB: bloccaggi e pattinamento non misurabili, mai «zero»');
  const g0=C.gearingCheck(S,L);ok(!g0||!Number.isFinite(g0.lim),'solo DuckDB: nessun limitatore inventato');
  let thrown='';try{C.duckBuild({meta:{},chans:[],events:[]});}catch(e){thrown=e.message;}ok(/Ground Speed/.test(thrown),'senza «Ground Speed» il file è rifiutato con un messaggio chiaro');}

console.log('29. Risparmio dello stint: obiettivi per +1 e +2 giri, controllo dell\'ultimo giro');
{const T=C.stSaveTargets({amount:30,cur:3.1,last:2.95,maxK:2,saveMax:0.08});
  ok(T.n===9&&near(T.rows[0].need,3,1e-9)&&near(T.rows[1].need,30/11,1e-9),'30 L a 3,1 L/giro = 9 giri: 3,00 L/giro per farne 10, 2,73 per farne 11');
  ok(T.rows[0].ok&&!T.rows[1].ok,'+1 giro dentro il risparmio massimo (3,2%), +2 giri oltre (12%)');
  ok(T.chk.ok&&near(T.chk.d,2.95/3-1,1e-9),'ultimo giro a 2,95 L: già dentro l\'obiettivo per un giro in più');
  const U=C.stSaveTargets({amount:0.42,cur:0.045,last:0.046});ok(U.n===9&&!U.chk.ok&&U.chk.d>0,'energia virtuale (frazione): ultimo giro sopra l\'obiettivo');
  ok(C.stSaveTargets({amount:0,cur:3})===null&&C.stSaveTargets({amount:20,cur:0})===null,'senza consumo o senza carburante nessun obiettivo');}
console.log('30. Fonti: segnali, totale del giro, abbinamento MoTeC + DuckDB');
{// the same run written twice: a MoTeC-like file (local time, empty car) and a DuckDB-like one (UTC, car, TC flag, 100 ms later)
  const base=circuit(()=>({}));const names=['Ground Speed','Lap Number','Throttle Pos','Brake Pos','G Force Lat','G Force Long','Steering','Local Rotation Y','Gear','Engine RPM','Current Sector'];
  const remake=(src,{shift=0,meta={},fmt,extra,name,warp})=>{const f=50,k=Math.round(shift*f);const chs=names.map(nm=>{const c=src.ch[nm];const v=Array.from(c.v);const o=new Array(v.length+k).fill(v[0]);v.forEach((x,i)=>o[i+k]=warp?warp(nm,x,i):x);return {name:nm,unit:{'Ground Speed':'km/h','Throttle Pos':'%','Brake Pos':'%','G Force Lat':'G','G Force Long':'G','Steering':'%','Local Rotation Y':'rad/s','Engine RPM':'rpm'}[nm]||'',f,v:o};});
    if(extra)chs.push(...extra(chs[0].v.length));const P=C.parseLD(ldWrite(chs,{venue:'Circuito Test',driver:'Pilota Prova',...meta}));if(fmt)P.meta.fmt=fmt;return C.buildSession(P,name);};
  const lap=flying(base)[1],tr=C.lapTrace(base,lap);ok(Math.abs(tr.t[tr.t.length-1]-lap.time)<1e-6,'la traccia del giro finisce esattamente sul tempo del giro');
  const N=base.ch['Ground Speed'].v.length;
  const wearS=remake(base,{name:'wear.ld',extra:n=>['FL','FR','RL','RR'].map(w=>({name:'Tyre Wear '+w,unit:'%',f:50,v:Array.from({length:n},(_,i)=>100-i/n*12)})).concat([{name:'Regen Rate',unit:'kW',f:50,v:Array.from({length:n},(_,i)=>i%2?160000:-180000)}])});
  const wl=flying(wearS)[2];ok(wearS.ch['Tyre Life FL']&&C.sampleAt(wearS.ch['Tyre Wear FL'],wl.t1-1)>C.sampleAt(wearS.ch['Tyre Wear FL'],wl.t0+1)&&near(C.sampleAt(wearS.ch['Tyre Wear FL'],wl.t0+1)+C.sampleAt(wearS.ch['Tyre Life FL'],wl.t0+1),100,1e-3),'vita residua riconosciuta: usura = 100 − residuo, cresce nel giro');
  // short runs and cars that export less (seen in 100 and 134 files of a real archive)
  const wr=(unit,fn)=>remake(base,{name:'w2.ld',extra:n=>['FL','FR','RL','RR'].map(w=>({name:'Tyre Wear '+w,unit,f:50,v:Array.from({length:n},(_,i)=>fn(i/n))}))});
  const at=(S,x)=>{const c=S.ch['Tyre Wear FL'];return c?c.v[Math.floor(c.v.length*x)]:NaN;};
  let W=wr('%',x=>.5*x);ok(near(at(W,.99),.5,.02),'usura già in % sotto 1: resta 0,5 %, non 50 %');
  W=wr('',x=>.5*x);ok(near(at(W,.99),50,1),'usura senza unità tra 0 e 1: frazione portata in %');
  W=wr('',()=>1);ok(near(at(W,.5),0,.01)&&W.ch['Tyre Life FL'],'vita residua ferma a 1: gomma nuova, usura 0 %');
  W=wr('%',()=>0);ok(at(W,.5)===0,'usura spenta nel gioco: 0 % è un valore vero');
  const Z=remake(base,{name:'gt3.ld',extra:n=>['Grip Fract FL','Lat Force RR','Engine Torque','Battery Charge Level','Motor Torque'].map(name=>({name,unit:'',f:50,v:new Array(n).fill(0)})).concat([{name:'Fuel Level',unit:'l',f:50,v:new Array(n).fill(11)}])});
  ok(['Grip Fract FL','Lat Force RR','Engine Torque','Battery Charge Level','Motor Torque'].every(k=>!Z.ch[k]&&/sempre zero/.test(Z.deadCh[k]?.why)),'canali sempre a zero (LMGT3): mancanti, non zero');
  ok(Z.ch['Fuel Level']&&Z.ch['Fuel Level'].v[5]===11,'benzina ferma con i consumi spenti: resta un valore vero');
  ok(near(Math.max(...wearS.ch['Regen Rate'].v),160,1e-3)&&wearS.ch['Regen Rate'].u==='kW'&&wearS.sem.some(x=>x.ch==='Regen Rate'),'Regen Rate: il file dice kW ma scrive watt, 160000 → 160 kW, spiegato');
  const bu=remake(base,{name:'bu.ld',extra:n=>['FL','FR','RL','RR'].flatMap(w=>[{name:'Brake Force '+w,unit:'%',f:50,v:Array.from({length:n},(_,i)=>i%2?.5235:0)},{name:'Brake Thickness '+w,unit:'%',f:50,v:Array.from({length:n},(_,i)=>3.8-i/n*.01)}]).concat([{name:'Brake Migration',unit:'',f:50,v:new Array(n).fill(-0.025)}])});
  ok(near(Math.max(...bu.ch['Brake Force FL'].v),52.35,.01)&&near(bu.ch['Brake Thickness RR'].v[0],38,1e-3)&&bu.ch['Brake Thickness RR'].u==='mm'&&near(bu.ch['Brake Migration'].v[9],-2.5,1e-4),'freni: quota in %, disco in mm, migrazione in %');
  ok(C.carSame('Genesis #397','')===null&&C.carSame('Genesis GMR-001 #397','Genesis #397')===true&&C.carSame('Ferrari 499P','Genesis #397')===false,'auto: nome vuoto = sconosciuta, numero di gara ignorato');
  const Mo=remake(base,{name:'run.ld',meta:{date:'13/12/2026',time:'23:16:15',car:''}});
  const Dk=remake(base,{name:'run.duckdb',shift:0.10,fmt:'duckdb',meta:{date:'13/12/2026',time:'22:16:15',car:'Genesis #397'},extra:n=>[{name:'TC Active',unit:'',f:50,v:Array.from({length:n},(_,i)=>i%500<20?1:0)}]});
  const Late=remake(base,{name:'late.ld',meta:{date:'18/12/2026',time:'23:33:00',car:''}});
  const Other=remake(circuit(k=>({late:k===2?40:k===4?25:0})),{name:'other.duckdb',fmt:'duckdb',meta:{date:'13/12/2026',time:'22:40:00'}});
  C.store.items.push(Mo,Dk,Late,Other);const out=C.srcLink();const r=out.find(x=>x.P===Mo&&x.D===Dk);
  ok(out.length===1&&r&&r.pairs.length===flying(Mo).length,'stessa sessione in due formati: abbinata, tutti i giri completi in coppia');
  ok(r&&near(r.off,-0.10,0.011)&&Math.abs(r.drift)<1e-4&&r.tz===1,'scarto di 100 ms trovato dai segnali, nessuna deriva, fuso di 1 ora');
  ok(r&&r.ev<0.05&&r.ev0>r.ev,'velocità: scarto medio quasi nullo dopo l\'allineamento, più alto senza');
  ok(!!Mo.ch['TC Active']&&Mo.meta.carTwin==='Genesis #397'&&!Mo.meta.car,'canali mancanti e nome auto presi dal DuckDB, il nome del file MoTeC resta vuoto');
  ok(!C.lds().includes(Dk)&&C.lds().includes(Mo)&&Dk.laps.filter(l=>l.complete).every(l=>l.dup===Mo.id),'ogni giro contato una volta: il DuckDB esce dalle sessioni');
  const rl=C.srcMatch(...C.srcMain(Mo,Late));ok(rl.st==='no'&&rl.why.some(w=>/date/.test(w)),'MoTeC di 5 giorni dopo escluso');
  ok(C.srcMatch(...C.srcMain(Mo,Other)).st!=='ok','un\'altra uscita con tempi diversi non si abbina');
  const one=remake(base,{name:'one.duckdb',fmt:'duckdb',meta:{date:'13/12/2026',time:'22:16:15'},warp:(nm,x,i)=>nm==='Lap Number'&&i>N*0.45?x+50:x});
  const r1=C.srcMatch(...C.srcMain(Mo,one));ok(r1.st==='ok'&&r1.pairs.length<flying(Mo).length,'stessa uscita con meno giri in comune: bastano orologio e velocità');
  // no complete lap at all in either file (an out-lap and a few corners): the speed decides
  const nolap=(nm,x)=>nm==='Lap Number'?1:x,sh=(n,o)=>remake(base,{name:n,warp:nolap,...o}),S0=sh('corta.ld',{meta:{date:'13/12/2026',time:'23:16:15'}}),S1=sh('corta.duckdb',{fmt:'duckdb',shift:.10,meta:{date:'13/12/2026',time:'22:16:13'}});
  const r0=C.srcMatch(...C.srcMain(S0,S1));ok(S0.laps.every(l=>!l.complete)&&r0.st==='ok'&&!r0.pairs.length&&near(r0.off,-0.10,0.011),'nessun giro completo: abbinate lo stesso');
  // the game gives no time to a lap that does not count: −1 in the MoTeC, 0 in the DuckDB (158 real runs with their results: 253 laps, no exception)
  {const L=flying(base),bad=L.reduce((a,b)=>a.time<b.time?a:b),mk=(name,no,fmt)=>remake(base,{name,fmt,extra:N=>[{name:'Last Laptime',unit:'s',f:50,v:Array.from({length:N},(_,i)=>{const l=L.filter(l=>l.t1<=i/50).at(-1);return !l?0:l===bad?no:Math.fround(l.time);})}]});
    for(const [S,w] of [[mk('nv.ld',-1),'MoTeC'],[mk('nv.duckdb',0,'duckdb'),'DuckDB']])ok(S.laps[bad.i].invalid===true&&S.laps.filter(l=>l.invalid).length===1&&S.best&&S.best.i!==bad.i,w+': giro senza tempo del gioco = non valido, mai miglior giro');
    ok(!mk('zero.ld',0).laps.some(l=>l.invalid),'uno zero nel MoTeC non dice niente');}
  // same start, but the driver did something else: never joined
  const else_=remake(circuit(k=>({late:20,slow:k})),{name:'altra.duckdb',fmt:'duckdb',meta:{date:'13/12/2026',time:'22:16:15'}});ok(C.srcMatch(...C.srcMain(Mo,else_)).st!=='ok','stesso orario ma guida diversa: non si uniscono');
  // each channel from the file that records it better, and back as it was when the two are split
  {const mk=(n,o)=>remake(base,{name:n,extra:N=>[{name:'Path Lateral',unit:'m',f:50,v:Array.from({length:N},(_,i)=>Math.sin((o.d?i:Math.floor(i/10)*10)/40)*4)},{name:'Track Edge',unit:'m',f:50,v:new Array(N).fill(0).map((_,i)=>6+Math.sin(i/90))},
      {name:'Fuel Level',unit:'l',f:50,v:Array.from({length:N},(_,i)=>o.d?60-i/N*8:60-Math.floor(i/N*8*4)/4)},{name:'Wind Speed',unit:'m/s',f:50,v:Array.from({length:N},(_,i)=>o.d?7+Math.sin(i/500):0)}],...o});
    const A=mk('m.ld',{meta:{date:'13/12/2026',time:'23:16:15'}}),B=mk('d.duckdb',{d:1,fmt:'duckdb',meta:{date:'13/12/2026',time:'22:16:15'}});B.laps.forEach(l=>{if(l.complete){l.time+=.002;l.official=true;}});
    const pl=Float32Array.from(A.ch['Path Lateral'].v),t1=flying(A)[1],was=t1.time,fu=A.ch['Fuel Level'];let e=0;for(let i=100;i<4000;i++)e=Math.max(e,Math.abs(pl[i]-Math.sin(i/40)*4));ok(e<.2,'posizione aggiornata 5 volte al secondo: ritardo tolto (errore massimo '+e.toFixed(2)+' m, prima 0,9)');
    const R=C.srcMatch(...C.srcMain(A,B));C.srcJoin(A,B,R);ok(R.st==='ok'&&A.ch['Fuel Level']!==fu&&near(C.sampleAt(A.ch['Fuel Level'],t1.t0),C.sampleAt(B.ch['Fuel Level'],t1.t0-R.off),.01)&&A.ch['Wind Speed'].v[500]>5&&A.ch['Ground Speed'].from!=='DuckDB','unione: carburante e vento dal DuckDB, velocità dal MoTeC');
    ok(near(t1.time,was+.002,1e-4)&&near(t1.rec,was,1e-6),'tempi sul giro: valgono quelli del gioco, scritti nel DuckDB');
    C.srcUnjoin(A);ok(A.ch['Fuel Level']===fu&&A.ch['Wind Speed'].v[500]===0&&near(t1.time,was,1e-9)&&!A.src,'separati: ogni canale e ogni tempo torna com\'era');}
  C.srcSet(Mo,Dk,'split');C.srcLink();ok(!Mo.src&&C.lds().includes(Dk),'Separa: i due file tornano distinti');
  C.srcSet(Mo,Dk,null);C.srcLink();ok(!!Mo.src,'annullata la scelta: di nuovo abbinati');
  // results: one lap with a similar time is not enough
  const R={venue:'Circuito Test',sessions:[{drivers:[{name:'Pilota Prova',laps:[{et:flying(Mo)[1].et,time:flying(Mo)[1].time,s1:1,s2:1,s3:1,flags:[]}]}]}]};
  ok(C.mergeResults(Mo,[R])===null,'risultati: un solo giro in comune non basta per unirli');
  // track limits: on the lap that was on at that moment, never on the last finished lap when the next one was left unfinished
  const Lp=[{num:1,et:NaN,time:NaN},{num:2,et:100,time:80},{num:3,et:180,time:NaN},{num:4,et:270,time:75}],on=(et,n)=>C.lapOfEvent(Lp,et,n)?.num??null;
  ok(on(120,2)===2&&on(200,3)===3,'limiti pista: evento sul giro in corso');
  ok(on(360,5)===null&&on(360)===null,'limiti pista: evento del giro mai finito non annulla l\'ultimo giro buono');
  ok(on(200,1)===3,'limiti pista: numero ripartito dopo un rientro, decide l\'orario');
  ok(on(50,1)===1&&C.lapOfEvent(Lp.slice(1),50,1)===null,'limiti pista: primo giro senza orario di partenza, oppure non in elenco');}

console.log('\n31. Laboratorio: nota del pilota, segni, frequenza effettiva, geometria, verifica della prova, copia setup');
{vm.runInContext("var RENDER={};var PRO_ICONS={};var PRO_NAV=[['tel']];var PRO_SEC=[['tel','','',['tel']]];var TW={};var addEventListener=()=>0;var curView=()=>'';",ctx);
  vm.runInContext(fs.readFileSync(path.join(A,'lab.js'),'utf8'),ctx,{filename:'lab.js'});const run=x=>vm.runInContext(x,ctx);
  const Z=[{n:'Roggia'},{n:'Ascari'},{n:'Parabolica'}];const q=run('labParse')('Sottosterzo ad Ascari a centro curva, voglio mantenere stabile il posteriore',Z);
  ok(q.sym==='us'&&q.ph==='cen'&&q.z===1&&q.keep.includes('rear'),'nota libera: sintomo, curva, fase e vincolo letti sul PC');
  ok(run('labSg')(0.00004,3)==='±0,000'&&run('labSg')(-0.0127,3)==='−0,013'&&run('labSg')(NaN)==='—','segno sempre esplicito, arrotondato prima del segno, assente = trattino');
  const v=new Float32Array(1000);for(let i=0;i<1000;i++)v[i]=Math.floor(i/2)*0.1;ok(near(run('labEffHz')({f:100,v},{t0:0,time:9.9},'Ground Speed'),50,0.01),'frequenza effettiva: canale a 100 Hz aggiornato a 50 Hz');
  // GPS: the same lap in another frame (rotated 30°, moved) is fitted; a lap 10% larger is not drawn on top
  const gps=(rot,sc,dx)=>{const n=400,la=new Float32Array(n),lo=new Float32Array(n);for(let i=0;i<n;i++){const a=i/n*2*Math.PI,x=sc*(800*Math.cos(a)+200*Math.cos(3*a)),y=sc*500*Math.sin(a),r=rot*Math.PI/180;
    lo[i]=9.28+(x*Math.cos(r)-y*Math.sin(r)+dx)/(111320*Math.cos(45.6*Math.PI/180));la[i]=45.6+(x*Math.sin(r)+y*Math.cos(r))/110574;}return {n,get:k=>k==='GPS Latitude'?la:k==='GPS Longitude'?lo:null};};
  const G1=C.geoAlign(gps(0,1,0),gps(30,1,150)),G2=C.geoAlign(gps(0,1,0),gps(0,1.1,0));
  ok(G1.ok&&G1.rms<2&&near(Math.abs(G1.rot),30,0.5),'mappa: stesso giro in un altro riferimento allineato (rotazione trovata)');
  ok(!G2.ok&&!G2.B&&/scala/.test(G2.why),'mappa: scala diversa → sovrapposizione spenta, confronto per distanza resta');
  // the check of a saved test at the next run: zone time, median, spread, sample
  const base=circuit(()=>({})),slow=circuit(()=>({late:30})),same=circuit(()=>({}));[base,slow,same].forEach((S,i)=>{S.id='lab'+i;S.meta.venue='Circuito Test';S.meta.car='';});
  const ref=base.best||flying(base)[1],zs=run('labAuto')(base,ref),z=zs.find(q=>q.s<=1000&&q.h>=1000);
  const L=C.lapGrid(base,ref,2).len,before=flying(base).map(l=>run('labMet')(base,l,z,L).dt);
  const t={sid:base.id,trk:'Circuito Test',car:'',lab:{n:z.n,fs:z.s/L,fh:z.h/L,before}};
  const r1=run('labTestCheck')(t,slow),r2=run('labTestCheck')(t,same),r0=run('labTestCheck')(t,base);
  ok(z&&r1&&r1.status==='peggiorata'&&/mediana/.test(r1.why),'verifica run: tratto più lento su tutti i giri puliti → peggiorata, con mediana e campione');
  ok(r2&&r2.status==='inconcludente'&&r0===null,'verifica run: nessuna differenza → inconcludente; stessa sessione → non si verifica');
  // a copy of the setup: one step, only when the direction of the index is known
  run("var analysisSetup=()=>({name:'base.svm',car:'Test GT3',sec:{FRONTLEFT:[],SUSPENSION:[{key:'FrontAntiSwaySetting',raw:'5',disp:'20 N/mm'}]},text:'[SUSPENSION]\\r\\nFrontAntiSwaySetting=5//20 N/mm\\r\\n[UNKNOWN]\\r\\nX=1'});var suCarMatch=()=>null;var genDisp=(K,i)=>K.disp.get(i)||null;var LIBK=null;var libLearn=()=>LIBK?{'Test GT3':{keys:{'SUSPENSION|FrontAntiSwaySetting':LIBK}}}:{};");
  const fix={key:'FrontAntiSwaySetting',label:'barra antirollio anteriore',dir:'più morbida'};
  const p0=run('labSvmPlan')(base,fix);run("LIBK={disp:new Map([[4,'15 N/mm'],[5,'20 N/mm'],[6,'25 N/mm']]),sign:1,min:0,max:10};");const p1=run('labSvmPlan')(base,fix);
  ok(!p0.su&&/nessun click inventato/.test(p0.why),'copia setup: senza il passo noto nessun indice inventato');
  ok(p1.su&&p1.ix===5&&p1.nx===4&&p1.to==='15 N/mm'&&p1.known,'copia setup: un solo passo nella direzione giusta, valore noto dalla Libreria');}

console.log('\n32. Muretto endurance: traffico in 30/60/90 s, soste ora/+1/+2, risorse separate, lift-and-coast');
{const run=x=>vm.runInContext(x,ctx);const L=5000,me={veh:'m',cls:'H',ld:1000,g:100};const pc={m:100,a:104,b:97,c:100.02,d:110};
  // a slower car 2% of the lap ahead is reached in 0.02/(1/100 − 1/104) = 52 s; a faster one 2% behind reaches us in 64.7 s
  const cars=[me,{veh:'a',cls:'G',ld:1100,g:50},{veh:'b',cls:'H',ld:900,g:120},{veh:'c',cls:'H',ld:1300,g:80},{veh:'d',cls:'G',ld:3000,g:300}];
  const T=run('stTraffic')(cars,me,r=>({p:pc[r.veh],sd:0.2}),L);const ea=T.list.find(e=>e.r.veh==='a'),eb=T.list.find(e=>e.r.veh==='b');
  ok(ea&&ea.dir==='ahead'&&near(ea.t,52,0.3)&&eb&&eb.dir==='behind'&&near(eb.t,64.67,0.3),'traffico: incontri nei due sensi, tempi come il calcolo esatto');
  ok(T.flat===1&&!T.list.some(e=>e.r.veh==='c')&&!T.list.some(e=>e.r.veh==='d')&&T.n[30]===0&&T.n[60]===1&&T.n[90]===2,'traffico: auto con passo uguale filtrata, fuori orizzonte esclusa, conteggi 30/60/90 s');
  ok(ea.sd>0&&ea.sd<ea.t&&near(ea.at,(0.2+52/100)%1,0.002),'traffico: incertezza dalla costanza, curva dell\'incontro dalla nostra posizione nel giro');
  // per-sector pace: a car slow only in sector 1 is met earlier than with its uniform pace
  const P=run('stProf')(100,[30,40,30],[0.3,0.7]);ok(near(run('stPos')(P,0,30),0.3,1e-9)&&near(run('stPos')(P,0.95,10),1.05,1e-9),'passo per settore: posizione nel giro esatta ai confini');
  // both at the start of sector 1, the other 1% ahead and 4 s slower in sector 1 only: met in 0.01/(1/100 − 0.3/34) = 8.5 s (uniform 26 s)
  const cut=[0.3,0.7],m0={veh:'m',cls:'H',ld:0},a0={veh:'a',cls:'G',ld:50},Tu=run('stTraffic')([m0,a0],m0,r=>({p:r.veh==='m'?100:104,sd:0.2,cut}),L),Ts=run('stTraffic')([m0,a0],m0,r=>({p:r.veh==='m'?100:104,sd:0.2,cut,sec:r.veh==='m'?[30,40,30]:[34,40,30]}),L);
  ok(Tu.list[0]&&Ts.list[0]&&near(Tu.list[0].t,26,0.2)&&near(Ts.list[0].t,0.01/(0.01-0.3/34),0.2)&&Ts.list[0].sec,'passo per settore: più lento nel settore 1 → lo raggiungi prima (8,5 s invece di 26 s)');
  // stops: now / +1 / +2 × fuel / 2 / 4 tyres
  const c={...run('ST_DEF'),pitLane:30,fuelRate:2,tyreTime:15,simult:false};const st={fuel:20,fpl:3,ve:-1,vpl:0,tank:100,lapDone:0.5,need:30,lap:20};
  const others=[me,{veh:'x',cls:'H',g:120},{veh:'y',cls:'H',g:135},{veh:'z',cls:'G',g:131},{veh:'w',cls:'G',g:166}];const O=run('stStopOptions')(c,st,others,me,()=>100,{});
  const f0=O.find(o=>o.sv==='fuel'&&o.k===0),t4=O.find(o=>o.sv==='t4'&&o.k===0),t2=O.find(o=>o.sv==='t2'&&o.k===0);
  ok(O.length===9&&near(f0.addF,(30-0.5+0.3)*3-(20-1.5),0.01)&&near(f0.total,30+f0.addF/2,0.01),'soste: 9 opzioni, benzina per arrivare con margine, tempo corsia + rifornimento');
  ok(near(t4.total-f0.total,15,0.01)&&near(t2.total-f0.total,7.5,0.01)&&t2.note.some(n=>/metà/.test(n)),'soste: 4 gomme +15 s, 2 gomme metà (detto), servizi in sequenza');
  // total 65,45 s: both class cars x (+20 s) and y (+35 s) end up ahead; w (+66 s, another class) is 0,55 s behind at the rejoin
  ok(f0.pic===3&&f0.ahead.r.veh==='y'&&near(-f0.ahead.dg,f0.total-35,0.01)&&f0.behind===null&&f0.traffic.length===1&&f0.traffic[0].r.veh==='w'&&near(f0.traffic[0].dg,66-f0.total,0.01),'soste: posizione di classe, distacco davanti, traffico al rientro');
  const dry=run('stStopOptions')(c,{...st,fuel:7},others,me,()=>100,{}).find(o=>o.k===2);ok(dry&&!dry.ok&&/finito/.test(dry.why[0]),'soste: una sosta che il carburante non raggiunge non è proposta');
  const drv=run('stStopOptions')(c,st,others,me,()=>100,{drvLeft:1.2});ok(!drv.find(o=>o.k===1).ok&&drv.find(o=>o.k===0).driver,'soste: limite di guida rispettato, cambio pilota incluso');
  const sc=run('stStopOptions')(c,st,others,me,()=>100,{sc:true});ok(near(sc.find(o=>o.k===0).lane,30/c.scPace,0.01)&&sc.find(o=>o.k===1).lane===30,'soste: con SC/FCY la corsia costa meno solo per la sosta adesso');
  const pl=run('stStopOptions')(c,st,others,me,()=>100,{plan:{stops:[{lap:21,tyres:true}]}});ok(pl.find(o=>o.sv==='t4'&&o.k===1).plan&&!pl.find(o=>o.sv==='fuel'&&o.k===1).plan,'soste: l\'opzione del piano bloccato è segnata');
  // resources apart
  const R=run('stResources')({fuel:30,fpl:3,ve:0.4,vpl:0.045,bat:0.6,bpl:0.01,need:9,margin:0.3});
  ok(R.lim==='ve'&&near(R.V.laps,8.889,0.001)&&near(R.V.target,0.4/9.3,1e-6)&&R.V.can&&near(R.V.cost,R.V.save*10*run('ST_DEF').saveCost,1e-9),'risorse: energia limita, obiettivo per giro, risparmio e costo');
  ok(!R.B.ok&&R.B.rech&&R.F.ok&&R.F.save===0,'risorse: batteria che si ricarica non limita; benzina già sufficiente = nessun risparmio');
  const R2=run('stResources')({fuel:30,fpl:3,ve:-1,vpl:0,bat:-1,need:9});ok(R2.lim==='fuel'&&!R2.V.ok&&!R2.B.ok&&!Number.isFinite(R2.B.per),'risorse: valori assenti restano assenti, mai zero');
  const lc=run('stLiftCoast')([{n:'A',v:300},{n:'B',v:200},{n:'C',v:250},{n:'D',v:100}],0.03,3,0.06,{saveCost:0.35});
  ok(lc.pts.length===3&&lc.pts[0].n==='A'&&near(lc.tl,1.5,1e-9)&&near(lc.cost,0.105,1e-9)&&near(lc.pts.reduce((a,z)=>a+z.lift,0),1.5,1e-9),'lift-and-coast: le 3 frenate più veloci, rilascio e costo ripartiti');
  ok(!Number.isFinite(run('stLiftCoast')([{n:'A',v:300}],0.03,3,NaN).tl),'lift-and-coast: senza consumo a gas pieno la durata del rilascio non è inventata');}

console.log('\n33. Eventi del giro: bloccaggi, pattinamenti, sbandate, TC, ABS, senza pedali, LICO');
{const run=x=>vm.runInContext(x,C);
  // a lap of 60 s at 100 Hz: base = constant speed, full throttle; at(name, from, to, value) writes a stretch
  const mk=(o={})=>{const f=100,T=o.T||60,N=T*f*(o.laps||1),ch={};const set=(n,v)=>{ch[n]={f,u:'',v:new Float32Array(N).fill(v)};};
    set('Ground Speed',216);set('Throttle Pos',100);set('Brake Pos',0);set('G Force Lat',0);set('G Force Long',0);set('Steering',0);set('Gear',5);set('Path Lateral',0);
    for(const w of ['FL','FR','RL','RR']){set('Long Ground Vel '+w,-60);set('Long Patch Vel '+w,0);set('Lat Ground Vel '+w,0);set('Tyre Load '+w,5000);}
    const laps=Array.from({length:o.laps||1},(_,i)=>({i,num:i+1,t0:i*T,t1:(i+1)*T,time:T,complete:true,type:'lanciato'}));
    const S={id:'ev',ch,laps,meta:{},cache:new Map()};S.at=(n,a,b,v)=>{const c=ch[n].v;for(let i=Math.round(a*f);i<Math.round(b*f);i++)c[i]=typeof v==='function'?v(i/f-a):v;return S;};S.set=set;return S;};
  const ev=(S,k)=>C.enEvents(S,S.laps[0]).L.filter(x=>!k||x.k===k);
  let S=mk();S.at('Throttle Pos',5,6,0).at('Brake Pos',5,6,80).at('Long Patch Vel FL',5.2,5.5,-15).at('Long Patch Vel FR',5.2,5.5,-3);
  let L=ev(S,'lock');ok(L.length===1&&L[0].ax==='F'&&near(L[0].dur,.3,.021)&&near(L[0].pk,-.25,.01)&&L[0].wh.join()==='FL','bloccaggio: ruota, asse, durata e slittamento dal canale del gioco');
  ok(C.enEvents(S,S.laps[0]).has.lock==='mis','la fonte è «misurato» con la velocità dell’impronta');
  S=mk();S.at('Throttle Pos',5,6,0).at('Brake Pos',5,6,80).at('Long Patch Vel FL',5.2,5.22,-15);ok(!ev(S,'lock').length,'due centesimi sotto soglia non sono un bloccaggio');
  S=mk();S.at('Throttle Pos',5,6,0).at('Brake Pos',5,6,80).at('Long Patch Vel FL',5.2,5.5,-15).at('Tyre Load FL',5.1,5.6,100);ok(!ev(S,'lock').length,'ruota in aria sul cordolo: non è un bloccaggio');
  S=mk();S.at('Long Patch Vel FL',5.2,5.5,-15);ok(!ev(S,'lock').length,'senza freno premuto non è un bloccaggio');
  S=mk();S.at('Long Patch Vel RR',8,8.4,12).at('Tyre Load RR',7,9,2000).at('Long Patch Vel RL',20,20.3,12).at('Long Patch Vel RR',20,20.3,11);
  L=ev(S,'spin');ok(L.length===2&&L[0].inner===true&&L[0].wh.join()==='RR'&&near(L[0].dur,.4,.021),'pattinamento della sola ruota interna (la più scarica)');ok(L[1].both>.9&&L[1].inner===null&&L[1].wh.length===2,'pattinamento di tutte e due le ruote dietro');
  S=mk({laps:2});S.at('Lat Ground Vel RL',10,10.5,8).at('Lat Ground Vel RR',10,10.5,8);for(let t=0;t<120;t+=4)S.at('G Force Lat',t,t+2,1.5).at('Lat Ground Vel RL',t,t+2,t>8&&t<12?8:2).at('Lat Ground Vel RR',t,t+2,t>8&&t<12?8:2);
  L=ev(S,'slide');ok(L.length===1&&near(L[0].pk,7.6,.2)&&!L[0].spun,'sbandata: deriva dietro oltre il limite della sessione');
  S=mk();S.set('TC Active',0);S.set('Throttle Pos Game',100);S.at('TC Active',12,12.5,1).at('Throttle Pos Game',12,12.5,70);
  L=ev(S,'tc');ok(L.length===1&&near(L[0].dur,.5,.011)&&near(L[0].cut,30,1),'TC: durata dal segnale del gioco e gas tolto (pedale − gas applicato)');
  S=mk();S.set('TC Active',0);for(let t=12;t<12.8;t+=.08)S.at('TC Active',t,t+.04,1);L=ev(S,'tc');ok(L.length===1&&near(L[0].dur,.4,.03)&&L[0].t1-L[0].t0>.7,'TC che lavora a impulsi: un evento solo, ma si contano solo i secondi in cui è acceso');
  ok(C.enEvents(S,S.laps[0]).has.abs===null&&C.enEvents(mk(),{...mk().laps[0]}).has.tc===null,'senza DuckDB TC e ABS sono «non disponibili», non zero');
  S=mk();S.set('ABS Active',0);S.set('ABS Level',0);ok(C.enEvents(S,S.laps[0]).has.abs==='no','auto senza ABS riconosciuta (livello 0, mai attivo)');
  // pedals: 0.5 s before the brakes from full throttle = LICO; 0.2 s = the foot moving; after the brakes = no pedals
  S=mk();S.at('Throttle Pos',10,12,0).at('Brake Pos',10.5,12,90).at('Ground Speed',10,10.5,t=>216-10*t).at('Ground Speed',10.5,12,t=>211-90*t).at('Ground Speed',12,60,76);
  L=ev(S);ok(L.filter(x=>x.k==='lico').length===1&&near(L.find(x=>x.k==='lico').dur,.5,.03),'LICO: gas lasciato mezzo secondo prima di frenare');
  const li=L.find(x=>x.k==='lico');ok(li.loss>0&&li.loss<.1,'LICO: il costo stimato è piccolo e positivo');
  S=mk();S.at('Throttle Pos',10,12,0).at('Brake Pos',10.2,12,90);ok(!ev(S,'lico').length&&!ev(S,'coast').length,'il piede che passa dal gas al freno (0,2 s) non è LICO');
  S=mk();S.at('Throttle Pos',10,12,0).at('Brake Pos',10.05,11.4,90);L=ev(S,'coast');ok(L.length===1&&near(L[0].dur,.6,.03)&&L[0].after==='freno','senza pedali tra freno e gas');
  S=mk();delete S.ch['Brake Pos'];ok(!C.enEvents(S,S.laps[0]).has.lock&&!C.enEvents(S,S.laps[0]).has.coast,'senza il canale del freno: nessun evento inventato');
  // brake ramp: 0.3 s linear to 100 %, 30 m/s² at the peak → about 7 m earlier and a few thousandths
  S=mk();{let v=60;const c=S.ch['Ground Speed'].v,b=S.ch['Brake Pos'].v;for(let i=1000;i<1150;i++){const p=Math.min(1,(i-1000)/30);b[i]=100*p;v-=30*p*.01;c[i]=v*3.6;}for(let i=1150;i<6000;i++)c[i]=v*3.6;}S.at('Throttle Pos',9.9,12,0);
  const r=C.evRise(C.evLap(S,S.laps[0]),10,11.5);ok(near(r.T,.27,.03)&&r.m>3&&r.m<9&&r.loss>0&&r.loss<.01,'tempo al picco del freno: durata, metri prima e costo stimato');
  // the advice
  const fake=(rows,o={})=>{const R=rows.map(r=>({lf:[],lr:[],sp:[],co:[],li:[],sl:[],lockF:0,lockR:0,spin:0,tc:0,abs:0,coast:0,lico:0,T:10,...r}));
    return {k:1,n:R.length,rows:R,noBrake:false,fitCoast:{n:0},fitTc:{n:0},fitLock:{n:0},fitSpin:{n:0},med:k=>run("evMed")(R.map(r=>r[k])),hit:(k,m=0)=>R.filter(r=>r[k]>m).length,...o};};
  const lk=(ax,turn)=>({ax,turn,dur:.2}),adv=(c,x)=>C.evAdvice(c,x);
  let A=adv(fake([0,1,2,3].map(()=>({lockF:.2,lf:[lk('F',.2)]}))));ok(A[0].ar==='bias'&&/posteriore/.test(A[0].t)&&!/anteriore/.test(A[0].t),'blocca davanti dritto → ripartizione verso il posteriore');
  A=adv(fake([0,1,2,3].map(()=>({lockR:.2,lr:[lk('R',.2)],soc:99}))));ok(A[0].ar==='bias'&&/verso l’anteriore/.test(A[0].t)&&/batteria piena/.test(A[0].t),'blocca dietro → verso l’anteriore, e la batteria piena è detta');
  A=adv(fake([0,1,2,3].map(()=>({lockF:.2,lf:[lk('F',1.5)],lockR:.2,lr:[lk('R',.2)]}))));ok(A[0].ar==='brk'&&!A.some(a=>a.ar==='bias'),'bloccano tutti e due gli assi → non è la ripartizione');
  A=adv(fake([{lockF:.2,lf:[lk('F',.2)]},{},{},{},{},{},{},{}]));ok(!A.some(a=>a.ar==='bias'),'un bloccaggio in un giro su otto non cambia la ripartizione');
  A=adv(fake([0,1,2,3].map(()=>({spin:.3,sp:[{dur:.3,inner:true,both:0}]}))));ok(A[0].ar==='diff'&&/più chiuso/.test(A[0].t),'pattina solo l’interna → differenziale più chiuso');
  A=adv(fake([0,1,2,3].map(()=>({spin:.3,sp:[{dur:.3,inner:null,both:.9}]}))));ok(A[0].ar==='tc'&&!/chiuso/.test(A[0].t),'pattinano tutte e due → gas e TC, non il differenziale più chiuso');
  A=adv(fake([0,1,2,3].map(()=>({tc:.6,tcSlip:.03}))),{has:{tc:'mis'}});ok(A.some(a=>a.ar==='tc'&&/più basso/.test(a.t)),'TC che taglia con poco slittamento → livello più basso');
  A=adv(fake([0,1,2,3].map(()=>({coast:.5}))));ok(!A.length,'senza pedali ma senza prove che costi: nessun consiglio');
  const co=[.2,.3,.4,.5,.6,.7,.8],R7=co.map(x=>({coast:x,T:10+x*.5}));A=adv(fake(R7,{fitCoast:C.evFit(co,R7.map(r=>r.T))}));ok(A[0]?.ar==='ped'&&A[0].cost>.05&&A[0].cost<.2,'senza pedali che nei giri costa tempo → consiglio con il costo letto dai giri');
  // same numbers everywhere: the setup pages read these events
  S=mk({laps:2});for(const t of [5,65])S.at('Throttle Pos',t,t+1,0).at('Brake Pos',t,t+1,80).at('Long Patch Vel FL',t+.2,t+.5,-15);const Z=C.enEvents(S,S.laps[1]);ok(Z.L.filter(x=>x.k==='lock').length===1&&near(Z.L.find(x=>x.k==='lock').t0,5.2,.02),'secondo giro: tempi contati dall’inizio del suo giro');}
console.log('34. Cause di sotto e sovrasterzo, rimedi per fase e velocità, regola del differenziale');
{const run=x=>vm.runInContext(x,C),P=C.EN_PROF_DEF;const free=Object.fromEntries(Object.keys(P).map(k=>[k,'libero']));const fix=(kind,grp,o={})=>C.enFixes({kind,grp,...o},free);
  const all=Object.values(C.EN_FIX).flat().concat(Object.values(run('EN_DIFF')));ok(all.every(f=>f[0]&&f[2]&&!/\d/.test(f[2])&&f[3]&&f[4]),'ogni rimedio ha direzione, beneficio e compromesso, mai un valore inventato');
  ok(Object.keys(C.EN_FIX).every(k=>['lenta','media','veloce'].every(c=>{const W=C.hdWhy?.(...k.split(':'),c)||run('hdWhy')(...k.split(':'),c);return W.some(x=>x[1]==='guida')&&W.some(x=>x[1]==='setup');})),'per ogni fase e velocità ci sono cause di guida e di setup');
  ok(fix('us','cen',{cls:'veloce'})[0].key==='RWSetting'&&!fix('us','cen',{cls:'lenta'}).some(f=>f.key==='RWSetting'),'ala nelle curve veloci, mai nelle lente');
  ok(!fix('os','usc',{cls:'lenta'}).some(f=>f.key==='DiffPowerSetting')&&!fix('us','usc',{cls:'lenta'}).some(f=>f.key==='DiffPowerSetting'),'senza pattinamento misurato il differenziale in trazione non viene proposto');
  const inn=fix('os','usc',{cls:'lenta',spin:'inner'}).find(f=>f.key==='DiffPowerSetting'),bo=fix('os','usc',{cls:'lenta',spin:'both'}).find(f=>f.key==='DiffPowerSetting');
  ok(inn.dir==='più bloccato'&&bo.dir==='meno bloccato','pattina solo l’interna: più chiuso; tutte e due: più aperto');
  const D=run('evDiff');ok(D({spin:1,inner:0.8,both:0.1}).k==='inner'&&D({spin:1,inner:0.1,both:0.8}).k==='both'&&D({spin:1,inner:0.3,both:0.3})===null&&D({spin:0.1,inner:1,both:0})===null&&D(null)===null,'regola unica del differenziale: solo con pattinamento chiaro');
  // measured causes: the same symptom on every lap, with the rows of the corner given by hand
  const keep=run('evCorners');const row=o=>({lockF:0,lockR:0,spin:0,sp:[],tc:0,coast:0,slide:0,soc:50,...o});
  const mk=(rows,tc='mis')=>{const n=rows.length;C.__R={has:{tc},corners:[{dApex:500,n,rows,med:k=>run('evMed')(rows.map(r=>r[k])),hit:(k,m=0)=>rows.filter(r=>r[k]>m).length}]};run('evCorners=()=>__R');};
  const H=(kind,grp,o={})=>{const h={items:[{kind,grp,cls:'lenta',dApex:510,freq:1,n:5,corr:NaN,...o}],classes:['lenta','lenta','veloce','veloce']};run('hdAttach')({},[],{},h);return h.items[0];};
  mk(Array.from({length:5},()=>row({lockF:0.2,soc:100})));let i=H('us','ing');ok(i.causes.some(c=>/Bloccano le ruote davanti/.test(c.t)&&c.ev==='5 giri su 5')&&i.causes.some(c=>/batteria piena/.test(c.t)),'sottosterzo in ingresso: bloccaggi davanti e batteria piena letti dai giri');
  ok(!H('os','ing').causes.some(c=>/Bloccano/.test(c.t)),'i bloccaggi davanti non spiegano un sovrasterzo');
  mk(Array.from({length:5},()=>row({spin:0.3,sp:[{inner:true,both:0}]})));i=H('us','usc');ok(i.spin==='inner'&&i.causes.some(c=>/solo la ruota interna/.test(c.t)),'uscita: pattina solo la ruota interna');
  mk(Array.from({length:5},()=>row({spin:0.3,sp:[{inner:null,both:0.9}]})));i=H('os','usc');ok(i.spin==='both'&&i.causes.some(c=>/tutte e due/.test(c.t))&&i.causes.some(c=>/TC non entra/.test(c.t)),'uscita: pattinano tutte e due e il TC non entra');
  mk(Array.from({length:5},()=>row({spin:0.3,sp:[{inner:null,both:0}]})),'no');i=H('os','usc');ok(i.spin===null&&!i.causes.some(c=>/TC/.test(c.t)),'ruota scarica sconosciuta e TC non registrato: nessuna conclusione');
  mk(Array.from({length:5},()=>row({})));i=H('os','cen',{cls:'veloce',corr:0.8});ok(i.causes.some(c=>/mai nelle lente/.test(c.t))&&i.causes.some(c=>c.who==='guida'&&/staccata/.test(c.t)),'solo nelle veloci: aerodinamica; e il legame con la guida si vede');
  C.__k=keep;run('evCorners=__k');}
console.log('35. Tratti del giro: curve e rettilinei, tempi, giro mobile, accelerazioni');
{const S=circuit(()=>({}));const L=C.enLaps(S),ref=L.reduce((b,l)=>l.time<b.time?l:b),g=C.lapGrid(S,ref,1),X=C.sxSecs(g);
  ok(X.length>2&&X[0].i0===0&&X[X.length-1].i1===g.n-1&&X.every((s,k)=>!k||s.i0===X[k-1].i1)&&X.every(s=>s.i1>s.i0),'i tratti coprono tutto il giro senza buchi né sovrapposizioni');
  ok(X.filter(s=>s.type==='turn').length===C.enSegs(g).corners.length,'un tratto «curva» per ogni curva riconosciuta');
  const T=C.sxTimes(S,L,ref);ok(T.rows.every(r=>near(r.t.reduce((a,b)=>a+b,0),r.l.time,1e-6)),'la somma dei tratti è il tempo del giro');
  ok(T.eclectic<=ref.time+1e-9&&T.rolling.t<=ref.time+1e-9&&T.eclectic<=T.rolling.t+1e-6,'somma dei migliori ≤ giro mobile ≤ giro più veloce');
  // rolling minimum: only laps driven one after the other are joined
  const T2=C.sxTimes(S,[L[0],L[L.length-1]],L[0]);ok(L[L.length-1].i===L[0].i+1||T2.rolling.k===0,'il giro mobile unisce solo giri consecutivi');
  // speed made by hand: 100 → 200 km/h in 10 s, then 200 → 80 in 4 s, then up again
  const n=1401,d=new Float32Array(n),t=new Float32Array(n),v=new Float32Array(n);for(let i=0;i<n;i++){d[i]=i;v[i]=i<=700?100+i/7:i<=1000?200-(i-700)*0.4:80+(i-1000)*0.2;t[i]=i?t[i-1]+3.6/((v[i]+v[i-1])/2):0;}
  const h={d,t,n,len:1400,_c:{'en:segs':{corners:[],straights:[]}},get:k=>k==='Ground Speed'?v:null};const R=C.sxRuns(h);
  ok(R.length===3&&R.map(r=>r.k).join()==='acc,dec,acc'&&near(R[0].v0,100,2)&&near(R[0].v1,200,2)&&near(R[1].v1,80,2),'accelerazione, frenata, accelerazione: velocità iniziale e finale giuste');
  const e=t[560]-t[140];ok(near(C.sxPair(h,R[0],120,180),e,0.03)&&Number.isNaN(C.sxPair(h,R[0],120,240)),'tempo da 120 a 180 km/h misurato; oltre la velocità raggiunta nessun valore');
  const M=C.sxExt(h,'acc',[100,140,150]);ok(near(M.min['140|150'].t,t[1350]-t[1300],0.03)&&near(M.max['140|150'].t,t[350]-t[280],0.03),'da → a: il più rapido e il più lento tra le accelerazioni');
  const q=C.sxStats(h,v,0,700);ok(near(q.min,100,0.01)&&near(q.max,200,0.01)&&q.avg<150&&near(q.avg,700*3.6/(t[700]),0.5),'media pesata sul tempo, non sui metri');
  ok(C.sxVs(h,R[0],h).dt===0,'stesso tratto contro sé stesso: differenza zero');}
console.log('35b. Curve uguali per tutta la sessione');
{// on one lap the driver lifts on a straight: that lap alone shows a fifth slow point, the corners stay four and keep their numbers
  const S=circuit(()=>({})),L=S.laps.filter(l=>l.complete&&l.time>0),X=L[3],c=S.ch['Ground Speed'],g0=C.lapGrid(S,X,1),t0=g0.t[500],t1=g0.t[640],T0=X.t0??0;
  for(let i=Math.floor((T0+t0)*c.f);i<=Math.ceil((T0+t1)*c.f);i++){const u=(i/c.f-T0-t0)/(t1-t0);if(u>0&&u<1)c.v[i]*=1-.35*Math.sin(Math.PI*u)**2;}
  S.cache.clear();const raw=C.detectCorners(C.lapGrid(S,X,1),true).length,per=L.map(l=>C.enSegs(C.lapGrid(S,l,1)).corners),base=per[0].map(q=>q.dApex);
  ok(raw===5&&base.length===4,`il giro con l'alzata mostra ${raw} punti lenti, la pista ha ${base.length} curve`);
  ok(per.every(P=>P.length===4&&P.every((q,k)=>q.k===per[0][k].k&&Math.abs(q.dApex-base[k])<40)),'stesse curve e stessi numeri in tutti i giri');}
console.log('36. Linea ideale: posizione, bordi, tempo minimo, confronto con il giro');
{// a rectangle with four left corners of 45 m, 12 m wide, driven near the middle; the longitude is written in steps of 1.3 m
  const R0=45,A=560,B=300,LL=2*(A+B)-8*R0+2*Math.PI*R0,f=50,lat0=39.8,lon0=-86.2,kx=Math.cos(lat0*Math.PI/180)*111320;
  const SG=[];[A/2-R0,B-2*R0,A-2*R0,B-2*R0].forEach(l=>SG.push({l,k:0},{l:R0*Math.PI/2,k:1/R0}));SG.push({l:A/2-R0,k:0});
  const at=d=>{let x=A/2,y=0,h=0;d=((d%LL)+LL)%LL;for(const g of SG){const u=Math.min(d,g.l);if(g.k){const a=u*g.k;x+=(Math.sin(h+a)-Math.sin(h))/g.k;y-=(Math.cos(h+a)-Math.cos(h))/g.k;h+=a;}else{x+=Math.cos(h)*u;y+=Math.sin(h)*u;}d-=u;if(d<=1e-9)return {x,y,h,k:g.k};}return {x,y,h,k:0};};
  const turns=[];{let d=0;for(const g of SG){if(g.k)turns.push([d,d+g.l]);d+=g.l;}}
  const vc=Math.sqrt(17*R0),vAt=d=>{let v=80;for(const [a,b] of turns)for(const w of [-LL,0,LL]){if(d>=a+w&&d<=b+w)return vc;v=Math.min(v,d<a+w?Math.sqrt(vc*vc+2*13*(a+w-d)):Math.sqrt(vc*vc+2*5*(d-b-w)));}return v;};
  const off=[0,0.9,-0.8,0.3,-0.5,0.6,-0.2],rows=[];let t=0,truth=[];for(let l=0;l<off.length;l++){let d=0;while(d<LL){const q=at(d),v=vAt(d),p=off[l],kp=q.k/(1+p*q.k),sp=v*(1+p*q.k);rows.push({v,p,l,d,x:q.x+p*Math.sin(q.h),y:q.y-p*Math.cos(q.h),lat:v*v*kp/9.81});d+=v/(1+p*q.k)/f;}}
  const ch=(name,fn,unit='')=>({name,unit,f,v:rows.map(fn)});const S=C.buildSession(C.parseLD(ldWrite([ch('Ground Speed',r=>r.v*3.6,'km/h'),ch('Lap Number',r=>r.l),ch('G Force Lat',r=>r.lat,'G'),ch('Throttle Pos',(r,i)=>rows[Math.min(rows.length-1,i+1)].v>=r.v?100:0,'%'),ch('Brake Pos',(r,i)=>rows[Math.min(rows.length-1,i+1)].v<r.v-.01?80:0,'%'),ch('Steering',r=>r.lat*10,'%'),
    ch('GPS Latitude',r=>lat0+r.y/110574),ch('GPS Longitude',r=>Math.round((lon0+r.x/kx)/1.5e-5)*1.5e-5),ch('Path Lateral',r=>r.p||.01,'m'),ch('Track Edge',r=>r.p>=0?6:-6,'m')],{venue:'Rettangolo'})),'rett.ld');
  const L=S.laps.filter(l=>l.complete),g=C.lapGrid(S,L[1],1),W=C.geoXY(g);let e=0,q0=0;const la=g.get('GPS Latitude'),lo=g.get('GPS Longitude'),lap=S.laps.indexOf(L[1]);
  // the true place of the car at the same times
  const i0=Math.round(L[1].t0*f);const tr=i=>rows[Math.min(rows.length-1,i0+Math.round(g.t[i]*f))];const ox=W.o.lon,oy=W.o.lat;let bx=0,by=0;for(let i=30;i<g.n-30;i++){const r=tr(i);bx+=W.x[i]-(r.x-(ox-lon0)*kx);by+=W.y[i]-(r.y-(oy-lat0)*110574);}bx/=g.n-60;by/=g.n-60;
  for(let i=30;i<g.n-30;i++){const r=tr(i),X=r.x-(ox-lon0)*kx,Y=r.y-(oy-lat0)*110574;e+=(W.x[i]-X-bx)**2+(W.y[i]-Y-by)**2;q0+=((lo[i]-ox)*kx-X-bx)**2;}e=Math.sqrt(e/(g.n-60));q0=Math.sqrt(q0/(g.n-60));
  ok(L.length>=5&&W.rms!=null&&e<0.4,`posizione a scatti di 1,3 m ricostruita con la G laterale: errore ${e.toFixed(2)} m`);
  ok(C.geoFuse({...g,get:k=>k==='G Force Lat'?Float32Array.from(g.get(k),(v,i)=>Math.sin(i/7)):g.get(k)},W.x,W.y)===null,'G laterale che non segue la strada: resta il GPS, nessuna fusione');
  const ref=L.reduce((b,l)=>l.time<b.time?l:b),R=C.lnIdeal(S,L,ref),T=R.T;ok(R.ok&&R.C.length===4,`linea calcolata: quattro curve (${R.C?.length})`);
  const wd=T.wr.map((v,i)=>v+T.wl[i]);ok(Math.min(...wd)>11&&Math.max(...wd)<13,`larghezza della pista ricostruita dai bordi: ${Math.min(...wd).toFixed(1)}–${Math.max(...wd).toFixed(1)} m (vera 12)`);
  ok(near(R.own.time/ref.time,1,0.03),`il modello sulla linea del pilota rifà il suo giro: ${R.own.time.toFixed(2)} contro ${ref.time.toFixed(2)} s`);
  ok(R.V.time<R.own.time-0.2&&near(C.lnSpeed(C.lnGeo(T,R.p),R.E,R.mu).time,R.V.time,1e-6),'la linea ideale è più veloce della sua, a parità di grip');
  ok(Array.from(R.p).every((p,i)=>p<=T.R[i]+1e-6&&p>=-T.L[i]-1e-6),'la linea ideale non esce mai dai limiti');
  const X=C.lnCompare(R,C.lapGrid(S,L.find(l=>S.laps.indexOf(l)===0)||L[0],1,T.len));
  ok(X.cs.every(c=>c.sg===1&&c.apex>2&&c.entry<0.5&&c.cost>0.02)&&near(X.cs.reduce((s,c)=>s+c.cost,0),X.cost,1e-6),'pilota al centro: lontano dalla corda in ogni curva, e i costi delle curve fanno il totale');
  ok(R.C.every((c,i)=>{const a=X.cs[i],n=T.n;return R.p[a.ia%n]<-3&&Math.max(R.p[(a.a-8+n)%n],R.p[(a.a+n)%n])>0.5;}),'largo prima della curva, vicino al bordo interno alla corda');
  const same=C.lnCompare({...R},{...C.lapGrid(S,ref,1,T.len)});ok(near(same.cost,R.own.time-R.V.time,0.02),'il giro di riferimento confrontato con la sua linea: stesso totale');
  ok(C.lnIdeal(S,L,ref)===R,'seconda richiesta: risultato già pronto');
  const N=circuit(()=>({})),NL=C.enLaps(N);const no=C.lnIdeal(N,NL,NL[0]);ok(no.ok===false&&/Path Lateral/.test(no.why),'senza posizione in pista: nessuna linea, e il motivo');}
console.log('37. Muretto: bandiera, durata gomme, stint');
{// the leader has 40 s of a 100 s lap behind them and 250 s are left: they cross at 60, 160, 260
  const F=C.stFlag({rem:250,leadPace:100,leadTil:40,myPace:100,myTil:10});
  ok(F.ok&&F.lead===3&&near(F.tFin,260,1e-6)&&near(F.over,10,1e-6)&&near(F.spare,90,1e-6),'il leader taglia 10 s dopo lo zero');
  ok(F.laps===3&&near(F.after,30,1e-6)&&near(F.up,10,1e-6)&&near(F.dn,70,1e-6),'noi 30 s dopo di lui: un giro in più se lui guadagna 10 s, uno in meno se ne perdiamo 70');
  const G=C.stFlag({rem:252,leadPace:100,leadTil:40,myPace:100,myTil:10}),H=C.stFlag({rem:258,leadPace:100,leadTil:40,myPace:100,myTil:10}),J=C.stFlag({rem:263,leadPace:100,leadTil:40,myPace:100,myTil:10});
  ok(G.near===''&&H.near==='up'&&J.near==='dn'&&J.laps===4,'vicino allo zero lo dice, nei due sensi');
  let bad=0;for(let r=20.31;r<900;r+=7)for(const [lp,mp] of [[90,90],[90,104],[95.3,95.9]])for(const [a,b] of [[0,.13],[33,71.2],[80,5.3]]){const x=C.stFlag({rem:r,leadPace:lp,leadTil:a,myPace:mp,myTil:b}),y=C.stFlagLaps({kind:'time',rem:r,leadPace:lp,leadTil:a,myPace:mp,myTil:b});if(x.laps!==y.laps)bad++;
    if(Number.isFinite(x.up)){const u=C.stFlag({rem:r,leadPace:lp,leadTil:a,myPace:mp,myTil:b,...(x.up===x.over?{leadLost:-(x.up+.01)}:{myLost:-(x.up+.01)})});if(u.laps!==x.laps+1)bad++;}
    if(Number.isFinite(x.dn)){const u=C.stFlag({rem:r,leadPace:lp,leadTil:a,myPace:mp,myTil:b,...(x.dn===x.spare?{leadLost:x.dn+.01}:{myLost:x.dn+.01})});if(u.laps!==x.laps-1)bad++;}}
  ok(bad===0,`stessi giri del calcolo della strategia, e i secondi per cambiare giro sono quelli veri (${bad} casi sbagliati)`);
  ok(C.stFlag({rem:250,leadPace:100,leadTil:40,leader:true}).laps===3&&C.stFlag({rem:250,leadPace:100,leadTil:40,leader:true,leadLost:60}).laps===3&&C.stFlag({rem:250,leadPace:100,leadTil:40,leader:true,leadLost:95}).laps===2,'siamo noi il leader: una sosta lunga toglie un giro');
  ok(C.stFlag({rem:NaN,leadPace:100,myPace:100}).ok===false&&C.stFlag({rem:10,leadPace:NaN,myPace:100}).ok===false,'senza tempo rimasto o senza passo: nessun numero');
  ok(C.stStopsLeft({ok:true,in:5,len:20},50)===3&&C.stStopsLeft({ok:true,in:5,len:20},5)===0&&C.stStopsLeft({ok:true,in:-2,len:20},20)===1&&Number.isNaN(C.stStopsLeft({ok:false},50)),'soste che restano al leader dai suoi stint');
  const N=C.stFlagNeeds({laps:10,lapDone:.5,fuel:30,fpl:3,ve:.2,vpl:.04});ok(N.length===3&&near(N[1].F.need,28.5,1e-9)&&near(N[1].F.d,1.5,1e-9)&&near(N[2].F.d,-1.5,1e-9)&&near(N[1].V.d,-.18,1e-9),'benzina ed energia per un giro in meno, i previsti, uno in più');
  const wl=(a,b)=>({wear:[a,a,b,b]});const T=C.stTyreLife({now:[.9,.9,.85,.85],laps:[wl(.5,.8),wl(.5,.75),wl(.6,.75),wl(.5,.7)],limit:35,toStop:10,toFlag:70,stint:30});
  ok(T.ok&&T.worst===2&&near(T.w[2].per,.75,1e-9)&&near(T.left,20/.75,1e-6)&&near(T.w[2].atStop,22.5,1e-6),'gomme: la peggiore, il consumo centrale e i giri fino al limite');
  ok(T.sets.length===3&&near(T.sets[1].used,45,1e-6)&&T.sets[0].ok&&!T.sets[1].ok&&T.sets[2].laps===70,'un altro stint sulle stesse gomme supera il limite');
  ok(C.stTyreLife({now:[.9,.9,.9,.9],laps:[wl(.5,.5)]}).ok===false&&C.stTyreLife({now:[0,0,0,0],laps:[]}).ok===false&&C.stTyreLife({now:null}).ok===false,'senza giri o senza usura: nessuna previsione');
  const l=(n,t,o={})=>({n,t,fuel:3,ve:.04,drv:'P1',wear:[.5,.5,.7,.6],...o});const S=C.stStints([l(1,130),l(2,100),l(3,101),l(4,99),l(5,120),l(6,125,{pit:true}),l(7,128,{drv:'P2'}),l(8,100,{inv:true,drv:'P2'}),l(9,102,{drv:'P2'})]);
  ok(S.length===2&&S[0].laps.length===6&&!S[0].open&&S[1].open&&S[1].from===7&&S[1].drv.join()==='P2','stint divisi dalle soste');
  ok(near(S[0].avg,100,1e-9)&&S[0].n===3&&near(S[0].wear,4.2,1e-6)&&near(S[0].fuel,18,1e-9)&&near(S[1].avg,102,1e-9),'media senza primo giro, box, annullati e giri lenti; totali di benzina e gomme');
  ok(C.stStints([]).length===0&&C.stStints(null).length===0,'nessun giro: nessuno stint');}

console.log('38. Taratura: sotto e sovrasterzo dagli angoli di deriva, aderenza, auto e classe nel MoTeC');
{const W4=['FL','FR','RL','RR'];
  // slip angles of a car: front − rear is «sl» degrees more than the normal one (Hypercar, corner by corner) in the exit of corner 1
  const slip=(S,extra,o={})=>{const la=S.ch['G Force Lat'].v,sp=S.ch['Ground Speed'].v,f=S.ch['Ground Speed'].f;const mk=()=>new Float32Array(sp.length);const y={},x={};W4.forEach(w=>{y[w]=mk();x[w]=mk();});
    S.laps.forEach(l=>{const g=C.lapGrid(S,l,1),cs=l.complete?C.enSegs(g).corners:[];let d=0;for(let i=Math.floor(l.t0*f);i<Math.min(sp.length,l.t1*f);i++){const v=sp[i]/3.6,q=Math.abs(la[i])>.05?Math.sign(la[i]):0;
        while(d<g.n-1&&l.t0+g.t[d]<i/f)d+=1;let nm=1,ad=0;for(const c of cs)for(const [gk,L] of Object.entries(C.EN_GRP))for(const p of L)if(d>=c.ph[p][0]&&d<c.ph[p][1]){nm=C.EN_BAL.Hyper[gk][['lenta','media','veloce'].indexOf(c.cls)][0];if(c.k===1&&gk==='usc')ad=extra(l);}
        const R=2*q*(o.flip||1),F=(2+nm+ad)*q*(o.flip||1);W4.forEach(w=>{const a=(w[0]==='F'?F:R)*Math.PI/180;y[w][i]=v*Math.sin(a);x[w][i]=v*Math.cos(a);});}});
    W4.forEach(w=>{S.ch['Lat Ground Vel '+w]={f,u:'m/s',n:sp.length,v:y[w]};S.ch['Long Ground Vel '+w]={f,u:'m/s',n:sp.length,v:x[w]};});S.meta.cls='Hyper';S.cache.clear();return S;};
  const run=(e,o)=>{const S=slip(circuit(()=>({})),e,o);const L=flying(S);return {S,L,H:C.enHandling(S,L,L[0])};};
  const N=run(()=>0);ok(N.H.ok&&N.H.unit==='deg'&&!N.H.items.length,'angoli normali: nessun sintomo');
  const O=run(()=>-1.6);const io=O.H.items.find(x=>x.k===1&&x.grp==='usc');ok(O.H.items.length===1&&io?.kind==='os'&&near(io.size,1.6,.15)&&io.freq===1&&io.unit==='deg','dietro scivola 1,6° più del normale in uscita di curva 1: sovrasterzo, solo lì');
  const U=run(()=>1.6,{flip:-1});const iu=U.H.items.find(x=>x.k===1&&x.grp==='usc');ok(U.H.items.length===1&&iu?.kind==='us'&&near(iu.size,1.6,.15),'davanti scivola di più, con il segno del canale al contrario: sottosterzo');
  ok(/tipic/.test(N.H.cal.t)&&N.H.cal.n===0,'il normale viene dai valori tipici della classe, e lo dice');
  // the same car seen in eight other runs that all understeer 1.6° more: that is its normal
  for(let i=0;i<8;i++){const Z=run(()=>1.6);Z.S.id='u'+i;Z.S.meta.carTwin='Prova Custom Team 2026 #3'+i;C.enRecord(Z.S);}
  const K=slip(circuit(()=>({})),()=>1.6);K.id='ora';K.meta.carTwin='Prova Custom Team 2026 #99';const LK=flying(K);const HK=C.enHandling(K,LK,LK[0]);ok(HK.cal.n===8&&!HK.items.some(x=>x.k===1&&x.grp==='usc'),'dopo 8 uscite il normale è quello della tua auto');
  const Q=slip(circuit(()=>({})),()=>1.6);Q.id='altra';Q.meta.carTwin='Altra Auto #1';ok(C.enBase(Q).n===0,'un’altra auto non usa quel normale');
  const t=C.enTestNew({k:1,kind:'os',grp:'usc',dApex:1000,size:.3,freq:1,n:5,vals:[.3]},{id:'v',meta:{}},null);ok(C.enTestCheck(t,O.S,O.H,O.L,null).status==='inconcludente','una prova misurata col metodo vecchio non si confronta con i gradi');
  // Grip Fract is the grip left: what slides is the rest
  const G=O.S;W4.forEach(w=>{G.ch['Grip Fract '+w]={f:50,u:'%',n:G.ch['Ground Speed'].n,v:new Float32Array(G.ch['Ground Speed'].n).fill(w[0]==='F'?80:40)};});G.cache.clear();const B=C.balance(G,O.L.slice(0,3));
  ok(near(B.phases.uscita.front,20,.5)&&near(B.phases.uscita.rear,60,.5),'aderenza rimasta 80% davanti e 40% dietro: scivola 20% davanti e 60% dietro');
  ok(B.phases.uscita.dev<0&&Number.isFinite(B.phases.centro.dev)&&B.phases.uscita.lim>0,'il bilanciamento per fase dice quanto manca dal normale');
  ok(['lente','medie','veloci'].some(k=>B.speedDev?.[k])&&Object.values(B.speedDev).every(x=>Number.isFinite(x.dev)&&x.lim>0),'lente contro veloci: dagli angoli di deriva, non dallo sterzo');
  // countersteer free, steering that needs less angle at speed: with the channels of the wheels missing the index must not see understeer
  const P=circuit(()=>({}));const st=P.ch['Steering'].v,la=P.ch['G Force Lat'].v,sp=P.ch['Ground Speed'].v;for(let i=0;i<st.length;i++){const v=sp[i]/3.6;st[i]=v>1?la[i]*9.81/(v*v)*(300+.12*v*v)*10:0;}P.cache.clear();const LP=flying(P);const HP=C.enHandling(P,LP,LP[0]);
  ok(HP.ok&&HP.unit==='pct'&&!HP.items.some(x=>x.kind==='us'),'lo sterzo che cala con la velocità non è né sotto né sovrasterzo');
  const h=C.parseLD(ldWrite([{name:'Ground Speed',f:10,v:[1,2,3]}]));ok(!h.meta.cls&&!h.meta.carTwin,'intestazione senza auto: vuota, non inventata');
  const b=new Uint8Array(ldWrite([{name:'Ground Speed',f:10,v:new Array(3000).fill(1)}]));const dv=new DataView(b.buffer);const put=(o,s)=>{for(let i=0;i<s.length;i++)b[o+i]=s.charCodeAt(i);};const e=0x800,vn=e+1200,ve=vn+1110;dv.setUint32(0x24,e,true);dv.setUint16(e+1152,vn,true);dv.setUint16(vn+1098,ve,true);b.fill(0,ve,ve+192);put(ve,'GT3');put(ve+64,'296GT3 Custom Team 2026 #3');
  const m=C.parseLD(b.buffer).meta;ok(m.cls==='GT3'&&m.carTwin==='296GT3 Custom Team 2026 #3'&&m.car==='','classe e auto lette dal blocco del veicolo; il campo «auto» resta come nel file');}
let CALP;console.log('39. Benzina e gomme misurate sui giri dell’archivio (calib.js)');
{const run=x=>vm.runInContext(x,ctx);let q=11;const U=()=>(q=(q*16807)%2147483647)/2147483647,N=()=>Math.sqrt(-2*Math.log(U()))*Math.cos(6.283*U());
  // runs of 8–20 laps with a stop halfway: fuel added, new tyres one time out of two (only this tells the two apart); fuel at the start free, fk s per litre, deg s per lap on the tyres, noise between laps; 
  const mk=(runs,fk,deg,noise,o={})=>Array.from({length:runs},(_,r)=>{const n=8+Math.floor(U()*12);let f=o.link?90:20+U()*80,age=o.link?1:1+Math.floor(U()*12);const b=100+N()*.3;f=Math.max(f,n*2.5+3);const l=[];
    for(let i=0;i<n;i++){if(!o.link&&i===n>>1){f+=20+U()*40;if(U()<.5)age=1;}const t=b+fk*(f-1.25)+deg*(age-1)+N()*noise,w=age*1.2;l.push([i+1,i===5&&o.bad?0:t,f,f-2.5,w-1.2,w]);f-=2.5;age++;}return {car:'Prova Custom Team 2026 #'+(r+1),trk:'Pista Finta',l};});
  ctx.R1=mk(40,.03,.05,.12);const A=run("calFit(R1,'Prova Custom Team 2026 #99','pista finta')");
  ok(A.runs===40&&A.fuel.ok&&near(A.fuel.v,.03,.004)&&A.deg.ok,`soste con sola benzina o anche gomme: effetto della benzina misurato (${A.fuel.v} s/L, vero 0,03)`);
  ok(near(A.deg.v,.05,.012),`e degrado misurato (${A.deg.v.toFixed(3)} s a giro, vero 0,05)`);
  ctx.R2=mk(12,.03,.05,.4,{link:true});const B=run("calFit(R2,'Prova Custom Team 2026','Pista Finta')");
  ok(!B.fuel.ok&&near(B.fuel.v,.0003*B.best,.001),'benzina e gomme che calano sempre insieme: non si separano, resta il valore tipico e lo dice');
  ctx.R3=mk(30,.03,0,.5);const D=run("calFit(R3,'Prova Custom Team 2026','Pista Finta')");ok(!D.deg.ok,'gomme che non perdono niente: nessun degrado inventato');
  const E=run("calFit(R1,'Altra Custom Team 2026 #1','Pista Finta')");ok(E.runs===0&&!E.fuel.ok&&!E.deg.ok,'un’altra auto non usa quelle misure');
  ctx.R4=mk(40,.03,.05,.12,{bad:true});const G=run("calFit(R4,'Prova Custom Team 2026','Pista Finta')");ok(G.laps<ctx.R4.reduce((s,r)=>s+r.l.length,0)&&near(G.deg.v,.05,.012),'i giri che il gioco non conta restano fuori');
  // who asks while the files are still being read gets the same answer, not an empty one
  run("var isBridgeHost=()=>true;var fetch=async()=>({ok:true,json:async()=>({ok:true,runs:R1})});CAL.runs=null;CAL.at=0;var P1=calLoad(),P2=calLoad();");CALP=Promise.all([ctx.P1,ctx.P2]).then(([x,y])=>{ok(x===ctx.R1&&y===ctx.R1,'due richieste insieme: tutte e due ricevono i giri');run('CAL.runs=null;');
  const T=run("calOf('Prova','Nessuna',220)");ok(near(T.fuel.v,.066,1e-6)&&!T.fuel.ok,'senza archivio: valore tipico proporzionato al giro (0,066 s/L a Le Mans)');});}
console.log('40. Distacco dal vivo contro un giro nostro (dlive.js)');
{const run=x=>vm.runInContext(x,ctx);const L=5000,I={trk:'Pista Finta',ses:10,lapDist:L};
  // a lap with three corners; slow: seconds more in the second one. Messages four times a second, distance and time of the same instant
  const V=(d,k)=>{let v=75;[[1000,30],[2600,20],[4200,35]].forEach(([c,m],i)=>{const x=Math.abs(d-c);if(x<250)v=Math.min(v,(i===1?m*k:m)+(75-m)*(x/250));});return v;};
  const mk=k=>{const P=[[0,0]];let d=0,t=0;while(d<L){const v=V(d,k);d+=v*.01;t+=.01;P.push([d,t]);}return {P,T:t-(d-L)/V(L,k)};};
  const car='Prova Custom Team 2026 #7';let et=100,last=-1;const send=(lap,o={})=>{for(let t=.07;t<lap.T;t+=.25){if(o.hole&&t>20&&t<32)continue;const p=lap.P[Math.round(t*100)];if(p[0]<L)run(`dlAdd('${car}',${JSON.stringify({car,et:et+t,til:t,ld:p[0],last:t>.6?last:o.prev??last,pit:o.pit?1:0,inv:o.inv?1:0})},${JSON.stringify(I)})`);}et+=lap.T;last=o.inv?-1:lap.T;};
  const A=mk(1),B=mk(.85),D=()=>run(`DLV.cars['${car}']`),W=()=>run(`dlView(DLV.cars['${car}'],'ses')`);run("LS.set('dl:pb',{});DLV.ref='ses';DLV.cars={};");
  send(B);ok(D().best===null&&W().ref===null,'primo giro in corso: nessun riferimento, nessun numero inventato');
  send(A);ok(near(D().best.time,B.T,1e-6),'giro completo: diventa il riferimento con il tempo del gioco');ok(D().best.cs.length===3,`curve trovate dalla velocità (${D().best.cs.map(c=>c[0]).join(' ')})`);
  ok(near(W().now,A.T-B.T,.02),`fine giro: distacco ${W().now.toFixed(3)} s, vero ${(A.T-B.T).toFixed(3)}`);
  const sg=W().seg;ok(near(sg[1].d,A.T-B.T,.03)&&Math.abs(sg[0].d)<.02,'il tempo guadagnato è tutto nella curva 2');ok(near(W().pred,A.T,.02),'tempo previsto a fine giro');
  send(B);ok(near(D().best.time,A.T,1e-6)&&near(W().now,B.T-A.T,.02),'il riferimento passa al giro più veloce e il distacco cambia segno');
  send(mk(1.2),{inv:true});send(B);ok(near(D().best.time,A.T,1e-6),'un giro annullato più veloce non diventa riferimento');
  send(mk(1.2),{pit:true});send(B);ok(near(D().best.time,A.T,1e-6),'un giro passato dai box nemmeno');
  send(mk(1.2),{hole:true});send(B);ok(near(D().best.time,A.T,1e-6),'un giro con 12 s di collegamento perso nemmeno');
  ok(D().hist.length>0&&run(`dlView(DLV.cars['${car}'],'ses')`).avg[1].d>.1,'ultimi giri: si perde nella curva 2');
  ok(run("Object.keys(LS.get('dl:pb',{})).length")===1&&near(run(`dlRef(DLV.cars['${car}'],'pb')`).time,A.T,1e-6),'record personale salvato per auto e pista, il numero di gara non conta');
  run(`dlAdd('${car}',${JSON.stringify({car,et:5,til:1,ld:60,last:-1})},${JSON.stringify({...I,ses:5})})`);ok(D().best===null&&run(`dlRef(DLV.cars['${car}'],'pb')`)!==null,'nuova sessione: si riparte, il record resta');
  const S=circuit(()=>({}));S.meta.venue='Giro Tondo';S.meta.carTwin=car;ok(run('dlFromSession')(S)===true&&run("LS.get('dl:pb',{})['provacustomteam2026|girotondo']").cs.length===C.detectCorners(C.lapGrid(S,S.laps.filter(l=>l.complete&&l.type==='lanciato'&&!l.invalid).sort((a,b)=>a.time-b.time)[0],2)).length,'telemetria aperta: il suo miglior giro diventa il record, con le stesse curve delle altre pagine');}
console.log('41. Contro i tempi veri (realt.js)');
{const run=x=>vm.runInContext(x,ctx);const T=s=>`${Math.floor(s/60)}:${(s%60).toFixed(3).padStart(6,'0')}`;
  const H='NUMBER; DRIVER_NUMBER; LAP_NUMBER; LAP_TIME; LAP_IMPROVEMENT; CROSSING_FINISH_LINE_IN_PIT; S1; S1_IMPROVEMENT; S2; S2_IMPROVEMENT; S3; S3_IMPROVEMENT; KPH; ELAPSED; HOUR;S1_LARGE;S2_LARGE;S3_LARGE;TOP_SPEED;DRIVER_NAME;PIT_TIME;CLASS;GROUP;TEAM;MANUFACTURER;FLAG_AT_FL';
  const L=(n,lap,t,o={})=>[n,1,lap,T(t),0,o.box?'B':'',(t*.3).toFixed(3),0,(t*.45).toFixed(3),0,(t*.25).toFixed(3),0,'200.0','1:00.0','13:00','','','','300.1','Nome PILOTA',o.pit||'',o.cls||'HYPERCAR','','Squadra '+n,o.mf||'Marca','flag' in o?o.flag:'GF'].join(';');
  const rows=[H];const car=(n,base,o)=>{rows.push(L(n,1,base+9,o));for(let i=2;i<=12;i++)rows.push(L(n,i,base+(i%3)*.1,o));
    rows.push(L(n,13,base+40,{...o,flag:'FCY'}),L(n,14,base-20,{...o,flag:'SF'}),L(n,15,base+5,{...o,box:1}),L(n,16,base+60,{...o,pit:'0:01:02.1'}),L(n,17,base+8,o),L(n,18,base+.05,{...o,flag:'FF'}));};
  car('7',90);car('8',91);car('46',101,{cls:'LMGT3',mf:'Altra'});rows.push(L('99',1,99),L('99',2,92),L('99',3,92));
  ctx.__csv='\uFEFF'+rows.join('\r\n')+'\r\n';const R=run('rtParse(__csv)'),A=R.cars[0];
  ok(R.cars.map(c=>c.n).join()==='7,8,46'&&R.all===4,'una riga per macchina, dalla più veloce; chi ha meno di 5 giri puliti resta fuori');
  ok(A.laps===12&&near(A.med,90.1,1e-6)&&near(A.best,90,1e-6),`giri puliti ${A.laps}, passo ${A.med}, migliore ${A.best}: fuori primo giro, gialle, safety car, soste e il giro lento isolato`);
  ok(A.cls==='HY'&&R.cars[2].cls==='GT3'&&A.team==='Squadra 7','classe e squadra');ok(!/PILOTA/.test(JSON.stringify(R)),'nessun nome di pilota tenuto');
  ok(near(A.s[0],90.1*.3,2e-3)&&near(A.s[1],90.1*.45,2e-3),'mediane dei settori');
  ctx.__c=R.cars;const F=run("rtField(__c,'HY')");ok(F.n===2&&near(F.med,90.6,1e-6)&&near(F.best,90,1e-6),'classe: mediana delle mediane e giro più veloce');
  ok(run("rtField(__c,'LMP3')")===null,'classe assente: niente numeri');
  ok(run('rtSectors([28,42,23.4],[27.18,40.77,22.65])').map(x=>x.toFixed(2)).join()==='0.82,1.23,0.75','settori con le stesse linee: differenza per settore');
  ok(run('rtSectors([33,37,23.4],[27.18,40.77,22.65])')===null&&run('rtSectors(null,[1,2,3])')===null,'linee diverse o settori mancanti: nessun confronto');
  ctx.__x='a;b;c\n1;2;3';ok(run('rtParse(__x)')===null&&run("rtParse('')")===null,'un altro CSV viene rifiutato');
  ok([['1:36.123',96.123],['59.5',59.5],['1:02:03.5',3723.5]].every(([a,b])=>near(run(`rtSec('${a}')`),b,1e-9))&&Number.isNaN(run("rtSec('')")),'tempi in tutti i formati');
  const m=run('rtMine([{date:1,n:9,pace:95,best:93},{date:3,n:2,pace:91,best:90.5},{date:2,n:7,pace:94,best:93.5}])');ok(m.pace===94&&m.best===90.5,'il tuo passo: ultima sessione con almeno 5 giri; il record: il migliore di tutte');}
CALP.then(()=>{console.log(`\n${n-fails}/${n} controlli superati`);process.exit(fails?1:0);}).catch(e=>{console.error(e);process.exit(1);});
