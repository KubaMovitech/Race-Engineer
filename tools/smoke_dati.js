// What must not be lost, and what every page must agree on: automatic copy on this PC and its restore, warnings when a save
// fails, A = reference and B = lap to look at, decimal comma, no assistant panel that cannot answer.
// node tools/smoke_dati.js <bridge URL> <fixture.ld>      (the demo bridge keeps no copies: here /backup is simulated in memory)
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const [url,fixture]=process.argv.slice(2);
const version=/const APP_VERSION='([^']+)'/.exec(fs.readFileSync(path.join(__dirname,'../app/ui17.js'),'utf8'))[1];
if(!url||!fixture)throw new Error('Usage: node tools/smoke_dati.js <bridge URL> <fixture.ld>');
(async()=>{const browser=await chromium.launch();let checks=0;
try{const files=[];let n=0;
  const open=async()=>{const ctx=await browser.newContext({viewport:{width:1366,height:768}});const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
    await ctx.route('**/*',r=>new URL(r.request().url()).origin===new URL(url).origin?r.continue():r.abort());
    await ctx.route('**/backup**',r=>{const q=r.request(),u=new URL(q.url()),js=b=>r.fulfill({contentType:'application/json',body:JSON.stringify(b)});
      if(q.method()==='POST'){assert.equal(q.headers()['content-type'],'application/json');const t=1798000000+60*++n;files.unshift({n:`${u.searchParams.get('id')}-20261231-1200${String(n).padStart(2,'0')}.json`,s:q.postData().length,t,b:q.postData()});return js({ok:true,t});}
      const f=u.searchParams.get('name');return f?r.fulfill({contentType:'application/json',body:files.find(x=>x.n===f).b}):js({ok:true,dir:'C:\\prova',files:files.map(({b,...x})=>x)});});
    await p.addInitScript(v=>{if(!localStorage.getItem('pitwall:seenVer'))localStorage.setItem('pitwall:seenVer',JSON.stringify(v));},version);
    await p.goto(url);await p.waitForFunction(()=>typeof store!=='undefined'&&typeof BK!=='undefined'&&document.querySelector('#proNav .pn[data-n="tel"]'));
    await p.evaluate(()=>document.querySelectorAll('.modal').forEach(m=>m.hidden=true));return {ctx,p,errors};};
  // ---- a file opened while the app starts and opens the saved ones: read once, and its sums are finished
  {const s=await open();const r=await s.p.evaluate(async b64=>{const buf=Uint8Array.from(atob(b64),c=>c.charCodeAt(0)).buffer,mk=()=>new File([buf],'avvio.ld');await handleFiles([mk()]);const mine=byId('ld:avvio.ld');
      const again=await savedOpen('avvio.ld');
      await addFile('avvio.ld',buf);return [again===mine,byId('ld:avvio.ld')===mine,store.items.filter(i=>i.file==='avvio.ld').length];},fs.readFileSync(fixture).toString('base64'));
    assert.deepEqual(r,[true,true,1]);await s.p.waitForFunction(()=>lds().every(x=>x.cal==='done'));checks++;await s.ctx.close();}
  // ---- a copy leaves after a change, not when nothing changed
  const a=await open();await a.p.setInputFiles('#fileIn',fixture);await a.p.waitForFunction(()=>lds().length>0&&lds().every(s=>s.cal==='done'));
  // the page writes its own state (open tab, library) for a couple of seconds after a file: wait until it is quiet
  await a.p.waitForFunction(()=>{const w=window;if(w.__n!==LS.n){w.__n=LS.n;w.__t=Date.now();}return Date.now()-w.__t>3000;},null,{polling:200});
  await a.p.evaluate(()=>LS.set('note:prova','frenare prima alla 3'));
  assert.equal(await a.p.evaluate(()=>bkSave()),true);assert.equal(files.length,1);checks++;
  assert.equal(await a.p.evaluate(()=>bkSave()),false);assert.equal(files.length,1);checks++;
  const saved=JSON.parse(files[0].b);assert.equal(JSON.parse(saved.data['pitwall:note:prova']),'frenare prima alla 3');assert(!('pitwall:bk:id' in saved.data));checks++;
  // ---- a save that fails is said, once, and stays until it is closed
  await a.p.evaluate(()=>{const real=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw new DOMException('x','QuotaExceededError');};LS.set('a',1);LS.set('b',2);Storage.prototype.setItem=real;});
  assert.equal(await a.p.locator('#toastStack .toast.sticky').count(),1);assert.match(await a.p.locator('#toastStack .toast.sticky').innerText(),/non è salvata/);checks++;
  await a.p.waitForTimeout(6000);assert.equal(await a.p.locator('#toastStack .toast.sticky').count(),1);await a.p.locator('#toastStack .toast.sticky [data-x]').click();assert.equal(await a.p.locator('#toastStack .toast.sticky').count(),0);checks++;
  assert.equal(await a.p.evaluate(async()=>{const db=IDB.db;IDB.db=null;const r=await IDB.put({id:'x',name:'prova.ld',buf:new ArrayBuffer(8)});IDB.db=db;return r;}),false);
  assert.match(await a.p.locator('#toastStack .toast.sticky').innerText(),/prova\.ld/);await a.p.locator('#toastStack .toast.sticky [data-x]').click();checks++;
  assert.equal(await a.p.evaluate(async()=>{const r=await IDB.put({id:'x',name:'prova.ld',buf:new ArrayBuffer(8)});const all=await IDB.all();IDB.del('x');return r&&all.some(x=>x.id==='x');}),true);checks++;
  // ---- A = the best lap, B = the one to look at, the same in Telemetria and in Confronto curve; comma in the times
  await a.p.evaluate(()=>proGo('tel'));await a.p.waitForSelector('#twMap');
  const ab=await a.p.evaluate(()=>{const S=TW.SA,L=S.laps.filter(l=>l.complete);return {n:L.length,best:S.best?.i,A:TW.b,B:TW.a,same:TW.SB===S};});
  assert(ab.n>1);assert.equal(ab.A,ab.best);assert.notEqual(ab.B,ab.best);assert(ab.same);checks++;
  await a.p.evaluate(()=>{TW.SA=null;TW.SB=null;proGo('lab');});await a.p.waitForFunction(()=>TW.SA&&TW.SB);
  assert.deepEqual(await a.p.evaluate(()=>[TW.b,TW.a]),[ab.A,ab.B]);checks++;
  await a.p.evaluate(()=>proGo('dash'));await a.p.waitForTimeout(400);
  const txt=await a.p.evaluate(()=>['dash','tel','eng','setb','ses'].map(v=>{try{proGo(v);}catch(e){}return document.querySelector('main')?.innerText||document.body.innerText;}).join('\n'));
  assert.deepEqual([...new Set(txt.match(/\b\d+:\d\d\.\d{3}\b|[+−-]\d+\.\d{2,3}\b/g)||[])],[],'numeri con il punto');checks++;
  // without a key no question can be asked: the buttons are out, only «Attiva» is there
  assert.deepEqual(await a.p.evaluate(()=>[AIS.can,AIS.ready,...['#suAsk','#cmpAsk'].map(id=>getComputedStyle(document.querySelector(id)).display)]),[true,false,'none','none']);checks++;
  assert.deepEqual(a.errors,[]);await a.ctx.close();
  // ---- another browser (or cleared data) is offered the copy and takes it back
  const b=await open();await b.p.waitForSelector('#toastStack .toast.sticky [data-go]',{timeout:15000});checks++;
  await b.p.locator('#toastStack .toast.sticky [data-go]').click();await b.p.waitForSelector('#mBackup:not([hidden]) [data-n]');
  await b.p.locator('#mBackup [data-n]').first().click();await b.p.waitForEvent('load',{timeout:20000});await b.p.waitForFunction(()=>typeof LS!=='undefined'&&typeof BK!=='undefined');
  assert.equal(await b.p.evaluate(()=>LS.get('note:prova','')),'frenare prima alla 3');checks++;
  assert.deepEqual(b.errors,[]);await b.ctx.close();
  console.log(`Dati e regole comuni: ${checks} controlli superati`);
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
