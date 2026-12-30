// The archive in the program (bridge/store.go, app/depot.js): what was in the browser moves there, a change is not lost when the
// page or the program closes, two windows agree, the pages for OBS do not write, copies are made and put back.
// It starts its own simulated program, with a folder of its own: it never touches the real data.
// node tools/smoke_archivio.js <the program> [port]
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const [exe,port='8794']=process.argv.slice(2);if(!exe)throw new Error('Usage: node tools/smoke_archivio.js <program> [port]');
const version=/const APP_VERSION='([^']+)'/.exec(fs.readFileSync(path.join(__dirname,'../app/ui17.js'),'utf8'))[1];
const P=require('./own_program.js')(exe,port,'archivio'),{data,url,wait,kept}=P,start=()=>P.start(),stop=()=>P.stop(),until=(...a)=>P.until(...a);
(async()=>{const browser=await chromium.launch();let checks=0;const ok=(a,b,m)=>{assert.deepEqual(a,b,m);checks++;};
try{await start();const errors=[];
  const ctxOf=async seed=>{const c=await browser.newContext({viewport:{width:1366,height:768}});await c.route('**/*',r=>new URL(r.request().url()).origin===new URL(url).origin?r.continue():r.abort());
    await c.addInitScript(([v,seed])=>{if(localStorage.getItem('seme'))return;localStorage.setItem('seme','1');for(const k in seed)localStorage.setItem(k,seed[k]);if(!seed['pitwall:hist'])localStorage.setItem('pitwall:seenVer',JSON.stringify(v));},[version,seed||{}]);return c;};
  const open=async(c,hash='')=>{const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(url+hash);await p.waitForFunction(()=>typeof DEPOT!=='undefined'&&typeof BK!=='undefined');return p;};
  const closeModals=p=>p.evaluate(()=>document.querySelectorAll('.modal').forEach(m=>m.hidden=true));

  // ---- 1. the first time: what was in the browser goes to the program, and stays in the browser too
  const run=t=>({date:t,trk:'Prova',car:'Auto',best:100});
  const old={'pitwall:hist':JSON.stringify({a:run(1),b:run(2)}),'pitwall:note:prova':'"frenare </script> prima à €"','pitwall:su:Tab':'"grande"','pitwall:su:tab':'"piccola"','pitwall:lib:auto':'{"x.svm":"1"}','pitwall:rotta':'{non vale','altro':'non mio'};
  for(let i=0;i<30;i++)old['pitwall:note:'+i]=JSON.stringify('nota '+i);
  const one=await ctxOf(old),a=await open(one);
  await until(()=>a.evaluate(()=>!!localStorage.getItem('depot:done')),'passaggio al programma');
  let d=await kept();
  for(const k of ['pitwall:note:prova','pitwall:su:Tab','pitwall:su:tab','pitwall:note:29'])ok(d[k],old[k],k);
  ok(Object.keys(JSON.parse(d['pitwall:hist'])),['a','b']);
  ok(['altro','pitwall:rotta','pitwall:lib:auto'].filter(k=>k in d),[],'non vanno nell\'archivio');
  ok(await a.evaluate(k=>localStorage.getItem(k),'pitwall:note:prova'),old['pitwall:note:prova'],'il browser non si svuota');
  ok(await a.evaluate(()=>[LS.get('note:prova'),LS.get('su:Tab'),document.querySelector('#deStore')]),['frenare </script> prima à €','grande',null]);
  assert.match(await a.locator('#toastStack').innerText(),/cartella di questo PC/);checks++;

  // ---- 2. a change and the page closed at once; then a change too big to leave with the page
  await a.evaluate(()=>{LS.set('note:prova','due');});await a.close();
  await until(async()=>(await kept())['pitwall:note:prova']==='"due"','salvata chiudendo subito');checks++;
  const b=await open(one);ok(await b.evaluate(()=>LS.get('note:prova')),'due');
  await b.evaluate(()=>{LS.set('note:grande','x'.repeat(900000));LS.set('note:dopo','coda');});await b.close({runBeforeUnload:true});await wait(300);
  const c=await open(one);ok(await c.evaluate(()=>[LS.get('note:grande','').length,LS.get('note:dopo')]),[900000,'coda']);
  await until(async()=>(await kept())['pitwall:note:dopo']==='"coda"','ripartita alla riapertura');
  await until(()=>c.evaluate(()=>!Object.keys(localStorage).some(k=>k.startsWith('depot:wait'))),'attesa tolta');checks++;

  // ---- 3. two windows, also another browser with its own history; the settings already in the archive win
  const two=await ctxOf({'pitwall:hist':JSON.stringify({b:run(9),z:run(3)}),'pitwall:note:prova':'"vecchia"'}),e=await open(two);
  await until(async()=>Object.keys(JSON.parse((await kept())['pitwall:hist'])).length===3,'storici uniti');
  const h=JSON.parse((await kept())['pitwall:hist']);ok([h.b.date,h.z.date,JSON.parse((await kept())['pitwall:note:prova'])],[2,3,'due']);
  await until(()=>c.evaluate(()=>Object.keys(LS.get('hist',{})).length===3),'l\'altra finestra lo sa');checks++;
  await c.evaluate(()=>LS.set('note:prova','tre'));await until(()=>e.evaluate(()=>LS.get('note:prova')==='tre'),'piccola modifica nell\'altra finestra');checks++;
  await c.evaluate(()=>LS.set('note:grande','y'.repeat(400000)));await until(()=>e.evaluate(()=>LS.get('note:grande','')[0]==='y'),'grande modifica nell\'altra finestra');checks++;

  // an answer that left before a change of this window and arrives after it does not bring the old value back
  let free;const gate=new Promise(r=>free=r);await c.route('**/store?rev=*',async r=>{const x=await r.fetch();await gate;await r.fulfill({response:x});});
  await c.evaluate(()=>{const n=DEPOT.rev;DEPOT.rev=1;depotPull();DEPOT.rev=n;});await wait(300);await c.evaluate(()=>LS.set('note:prova','mia'));await until(async()=>(await kept())['pitwall:note:prova']==='"mia"','salvata');await wait(200);
  free();await wait(400);ok(await c.evaluate(()=>LS.get('note:prova')),'mia');await c.unroute('**/store?rev=*');
  ok(await c.evaluate(async()=>{await depotPull();return DEPOT.rev;}),(await (await fetch(url+'store')).json()).rev);await c.evaluate(()=>LS.set('note:prova','tre'));await until(()=>e.evaluate(()=>LS.get('note:prova')==='tre'),'di nuovo uguali');

  // two windows add to the history at the same moment, one without hearing the other: both stay, also after a wait with the program closed
  const deaf=await ctxOf();await deaf.route('**/live*',r=>r.abort());const g1=await open(deaf);
  await c.evaluate(()=>LS.set('hist',{...LS.get('hist',{}),x1:{date:11,trk:'Prova',car:'Auto',best:99}}));await until(async()=>/"x1"/.test((await kept())['pitwall:hist']),'prima aggiunta');
  ok(await g1.evaluate(()=>'x1' in LS.get('hist',{})),false);await g1.evaluate(()=>LS.set('hist',{...LS.get('hist',{}),x2:{date:12,trk:'Prova',car:'Auto',best:98}}));
  await until(async()=>/"x2"/.test((await kept())['pitwall:hist']),'seconda aggiunta');ok(Object.keys(JSON.parse((await kept())['pitwall:hist'])).sort(),['a','b','x1','x2','z']);
  await until(()=>g1.evaluate(()=>'x1' in LS.get('hist',{})),'lo sa anche chi non ascoltava');await until(()=>c.evaluate(()=>'x2' in LS.get('hist',{})),'e l\'altra');checks++;
  // a plain setting: the last one written counts
  await c.evaluate(()=>LS.set('note:insieme','prima'));await until(async()=>(await kept())['pitwall:note:insieme'],'nota');await g1.evaluate(()=>LS.set('note:insieme','dopo'));await until(async()=>(await kept())['pitwall:note:insieme']==='"dopo"','ultima nota');checks++;await deaf.close();

  // ---- 4. the pages for OBS read and never write
  const o=await open(one,'#ov');ok(await o.evaluate(()=>[DEPOT.ro,LS.get('note:prova')]),[true,'tre']);
  await o.evaluate(()=>LS.set('note:prova','da obs'));await wait(400);ok((await kept())['pitwall:note:prova'],'"tre"');await o.close();

  // ---- 5. the program closes: it is said, the change waits (also over a new page) and leaves when it is back
  await e.close();await stop();await c.evaluate(()=>LS.set('note:prova','quattro'));
  await c.waitForSelector('#toastStack .toast.sticky');assert.match(await c.locator('#toastStack .toast.sticky').innerText(),/è chiuso/);checks++;
  ok(await c.evaluate(()=>LS.get('note:prova')),'quattro');await start();
  await until(async()=>(await kept())['pitwall:note:prova']==='"quattro"','partita alla riapertura del programma',12000);
  await until(()=>c.evaluate(()=>!document.querySelector('#toastStack .toast.sticky')),'avviso tolto');checks++;
  await stop();await c.evaluate(()=>LS.set('note:prova','cinque'));await wait(1500);await c.close();await start();
  const f=await open(one);ok(await f.evaluate(()=>LS.get('note:prova')),'cinque');await until(async()=>(await kept())['pitwall:note:prova']==='"cinque"','partita dalla pagina nuova');

  // ---- 6. the program cannot write: said, tried again
  let full=true;await f.route('**/store?page=*',r=>full?r.fulfill({contentType:'application/json',body:JSON.stringify({ok:false,rev:0,bad:{'pitwall:note:prova':'disco pieno'}})}):r.continue());
  await f.evaluate(()=>LS.set('note:prova','sei'));await f.waitForSelector('#toastStack .toast.sticky');assert.match(await f.locator('#toastStack .toast.sticky').innerText(),/non è salvata.*disco pieno/s);checks++;
  await f.locator('#toastStack .toast.sticky [data-x]').click();full=false;await f.evaluate(()=>LS.set('note:altra',1));await until(async()=>(await kept())['pitwall:note:prova']==='"sei"','riprovata',20000);checks++;

  // ---- 7. a copy now, a copy of version 3.8.2 put back; the open page shows it
  await closeModals(f);ok(await f.evaluate(()=>bkSave(true)),true);
  const cp=path.join(data,'backup'),names=fs.readdirSync(cp).filter(n=>n.startsWith('000000-'));ok(names.length,1);
  const j=JSON.parse(fs.readFileSync(path.join(cp,names[0]),'utf8'));ok([j.app,j.v,j.ver,j.data['pitwall:note:prova']],['data-engineer',1,version,'"sei"']);
  fs.writeFileSync(path.join(cp,'abc123-20261230-100000.json'),JSON.stringify({app:'data-engineer',v:1,ver:'3.8.2',data:{'pitwall:hist':JSON.stringify({q:run(5)}),'pitwall:note:prova':'"dalla copia"'}}));
  await f.evaluate(()=>bkOpen());await f.waitForSelector('#mBackup:not([hidden]) [data-n="abc123-20261230-100000.json"]');
  assert.match(await f.locator('#mBackup').innerText(),/dalla memoria del browser/);checks++;
  await Promise.all([f.waitForEvent('load',{timeout:20000}),f.locator('#mBackup [data-n="abc123-20261230-100000.json"]').click()]);await f.waitForFunction(()=>typeof DEPOT!=='undefined'&&typeof BK!=='undefined');
  d=await kept();ok([d['pitwall:note:prova'],Object.keys(JSON.parse(d['pitwall:hist']))],['"dalla copia"',['q']]);ok(await f.evaluate(()=>LS.get('note:prova')),'dalla copia');

  // ---- 8. what is read again is not what was sent: the browser stays the one that counts, and it is said
  const three=await ctxOf({'pitwall:note:mia':'"mia"'});await three.route(url+'store',r=>r.request().method()==='GET'?r.fulfill({contentType:'application/json',body:JSON.stringify({id:'altro',rev:1,data:{},t:{}})}):r.continue());
  const g=await open(three);await g.waitForSelector('#toastStack .toast.sticky');assert.match(await g.locator('#toastStack .toast.sticky').innerText(),/restano nel browser/);checks++;
  await g.evaluate(()=>LS.set('note:mia','ancora mia'));ok(await g.evaluate(()=>[DEPOT.on,localStorage.getItem('pitwall:note:mia'),localStorage.getItem('depot:done')]),[false,'"ancora mia"',null]);
  ok(errors,[]);console.log(`Archivio nel programma: ${checks} controlli superati`);
}finally{await browser.close();await P.clean();}})().catch(e=>{console.error(e);process.exitCode=1;});
