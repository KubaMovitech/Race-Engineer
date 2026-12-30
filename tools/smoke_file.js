// The telemetries are read from where they are (bridge/files.go, app/depot.js): no second copy in the browser, the old copies go
// away only when the file on the PC is the same, byte by byte, and what is not in the game's folders is kept by the program.
// It starts its own simulated program, with a folder of its own: it never touches the real data.
// node tools/smoke_file.js <the program> <fixture.ld> [port]
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const [exe,fixture,port='8795']=process.argv.slice(2);if(!exe||!fixture)throw new Error('Usage: node tools/smoke_file.js <program> <fixture.ld> [port]');
const version=/const APP_VERSION='([^']+)'/.exec(fs.readFileSync(path.join(__dirname,'../app/ui17.js'),'utf8'))[1];
const P=require('./own_program.js')(exe,port,'file'),{url,wait,kept,until}=P,mine=path.join(P.data,'file');
const ld=fs.readFileSync(fixture),other=Buffer.from(ld);other[other.length-5]^=1;   // same length, one bit apart at the end
(async()=>{const browser=await chromium.launch();let checks=0;const ok=(a,b,m)=>{assert.deepEqual(a,b,m);checks++;};
try{await P.start();const errors=[];
  const ctxOf=async()=>{const c=await browser.newContext({viewport:{width:1366,height:768}});await c.route('**/*',r=>new URL(r.request().url()).origin===new URL(url).origin?r.continue():r.abort());
    await c.addInitScript(v=>{if(!localStorage.getItem('pitwall:seenVer')&&!localStorage.getItem('depot:done'))localStorage.setItem('pitwall:seenVer',JSON.stringify(v));},version);return c;};
  const open=async c=>{const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(url);await p.waitForFunction(()=>typeof BK!=='undefined'&&IDB.db&&!document.querySelector('#boot'));await p.waitForFunction(()=>LDSYNC.last>0||LDSYNC.err,null,{timeout:12000});
    await p.evaluate(()=>document.querySelectorAll('.modal').forEach(m=>m.hidden=true));return p;};
  const refs=async()=>JSON.parse((await kept())['pitwall:files:ref']||'{}'),copies=p=>p.evaluate(async()=>(await IDB.copies()).filter(isTele).sort());
  const bytes=(p,n)=>p.evaluate(async n=>{const f=await IDB.get(n);if(!f?.buf)return f?.why||null;const h=await crypto.subtle.digest('SHA-256',f.buf);return [...new Uint8Array(h)].map(x=>x.toString(16).padStart(2,'0')).join('');},n);
  const sum=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');

  // ---- 1. the copies left in the browser by the versions before: A is on the PC, C is not, D has the name and size of one on the PC but is another
  fs.writeFileSync(path.join(P.tele,'A.ld'),ld);fs.writeFileSync(path.join(P.log,'B.ld'),ld);fs.writeFileSync(path.join(P.tele,'D.ld'),ld);
  const one=await ctxOf(),s=await one.newPage();await one.route(url+'seme',r=>r.fulfill({contentType:'text/html',body:'<p>'}));await s.goto(url+'seme');
  await s.evaluate(async([a,d])=>{const un=x=>Uint8Array.from(atob(x),c=>c.charCodeAt(0)).buffer;const db=await new Promise(r=>{const q=indexedDB.open('pitwall',1);q.onupgradeneeded=()=>q.result.createObjectStore('files',{keyPath:'name'});q.onsuccess=()=>r(q.result);});
    await new Promise(r=>{const t=db.transaction('files','readwrite'),o=t.objectStore('files');o.put({name:'A.ld',buf:un(a),added:1});o.put({name:'C.ld',buf:un(a),added:2});o.put({name:'D.ld',buf:un(d),added:3});t.oncomplete=r;});db.close();},[ld.toString('base64'),other.toString('base64')]);await s.close();
  let a=await open(one);ok(await copies(a),['A.ld','C.ld','D.ld']);
  // what is read again is not the same: the copy stays where it is
  await a.route('**/files?name=C.ld',r=>r.request().method()==='GET'?r.fulfill({contentType:'application/octet-stream',body:Buffer.concat([ld.subarray(0,-1),Buffer.from([ld.at(-1)^1])])}):r.continue());
  await a.evaluate(()=>teleTidy(0));ok(await copies(a),['C.ld']);ok(await a.evaluate(()=>[TIDY.n,TIDY.left]),[2,1]);await a.unroute('**/files?name=C.ld');
  await a.evaluate(()=>teleTidy(0));ok(await copies(a),[]);
  let R=await refs();ok([R['A.ld'].src,R['A.ld'].p,R['C.ld'].src,R['D.ld'].src,R['A.ld'].added],['ld','A.ld','files','files',1]);ok(fs.readdirSync(mine).sort(),['C.ld','D.ld']);
  ok([await bytes(a,'A.ld'),await bytes(a,'C.ld'),await bytes(a,'D.ld')],[sum(ld),sum(ld),sum(other)]);
  assert.match(await a.locator('#toastStack').innerText(),/si leggono dal PC/);checks++;

  // ---- 2. from the Libreria: nothing is copied; it opens again at the next start and in another browser
  await a.evaluate(()=>ldOpen('LOG:/B.ld'));ok(await copies(a),[]);R=await refs();ok([R['B.ld'].src,R['B.ld'].p,R['B.ld'].s],['ld','LOG:/B.ld',ld.length]);ok(fs.readdirSync(mine).length,2);
  await a.evaluate(()=>depotFlush());await a.reload();await a.waitForFunction(()=>typeof BK!=='undefined'&&byId('ld:B.ld'));checks++;
  await a.waitForFunction(()=>['A.ld','C.ld','D.ld'].every(n=>byId('ld:'+n)),null,{timeout:20000});checks++;
  const two=await ctxOf(),b=await open(two);await b.waitForFunction(()=>['A.ld','B.ld','C.ld','D.ld'].every(n=>byId('ld:'+n)),null,{timeout:20000});ok(await copies(b),[]);await two.close();

  // ---- 3. dragged in: one that the game has becomes a link, one from somewhere else is kept by the program
  fs.writeFileSync(path.join(P.tele,'E.ld'),ld);
  await a.setInputFiles('#fileIn',[{name:'E.ld',mimeType:'',buffer:ld},{name:'F.ld',mimeType:'',buffer:ld}]);await a.waitForFunction(()=>byId('ld:F.ld'));
  await until(async()=>(await refs())['F.ld'],'F salvata');R=await refs();ok([R['E.ld'].src,R['E.ld'].p,R['F.ld'].src],['ld','E.ld','files']);ok(await copies(a),[]);

  // ---- 4. deleted from the folders of the game: said, and what is known stays. A reference ★ is kept by the program and still opens
  await a.evaluate(()=>{LS.set('ref:ld:E.ld',true);return teleStar('E.ld').then(()=>depotFlush());});R=await refs();ok(R['E.ld'].src,'files');
  await a.evaluate(()=>relink());for(const n of ['A.ld','E.ld'])fs.unlinkSync(path.join(P.tele,n));
  await a.evaluate(async()=>{await depotFlush();LS.set('sess','ld:B.ld');store.items=store.items.filter(x=>!['ld:A.ld','ld:E.ld'].includes(x.id));await ldSync();renderLib();});
  ok(await a.evaluate(()=>savedClosed().map(f=>[f.p,!!f.gone,f.laps>0]).sort()),[['A.ld',true,true],['E.ld',false,true]]);
  const row=a.locator('#lib [data-saved="A.ld"]');assert.match(await row.evaluate(e=>e.textContent),/non è più sul PC/);ok(await row.locator('[data-a="open"]').count(),0);
  ok([await bytes(a,'A.ld'),await bytes(a,'E.ld')],['non è più sul PC',sum(ld)]);
  // moved to a subfolder: found again
  fs.mkdirSync(path.join(P.log,'vecchie'));fs.renameSync(path.join(P.log,'B.ld'),path.join(P.log,'vecchie','B.ld'));await a.evaluate(()=>ldSync());ok(await bytes(a,'B.ld'),sum(ld));ok((await a.evaluate(()=>teleRefs()['B.ld'].p)),'LOG:/vecchie/B.ld');

  // ---- 5. taken off the list: the file of the game is never touched, the one kept by the program goes
  await a.evaluate(()=>libRemove(['ld:B.ld','ld:C.ld'].map(byId)));await until(()=>!fs.existsSync(path.join(mine,'C.ld')),'C tolta');ok(fs.existsSync(path.join(P.log,'vecchie','B.ld')),true);
  await until(async()=>{const r=await refs();return !r['B.ld']&&!r['C.ld'];},'fuori dall\'elenco');checks++;

  // ---- 6. the program is closed: said
  await P.stop();ok(await bytes(a,'D.ld'),'Data Engineer è chiuso');
  ok(errors,[]);console.log(`Telemetrie sul PC: ${checks} controlli superati`);
}finally{await browser.close();await P.clean();}})().catch(e=>{console.error(e);process.exitCode=1;});
