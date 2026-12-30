// The two recordings of one run become one session, each signal from the file that records it better, without internet once
// the reader is on the PC; and the start opens only what is needed, the rest after, the oldest ones on request.
// node tools/smoke_fonti.js <bridge URL> <fixture.ld> <fixture.duckdb>
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const [url,fixture,duck]=process.argv.slice(2);
const version=/const APP_VERSION='([^']+)'/.exec(fs.readFileSync(path.join(__dirname,'../app/ui17.js'),'utf8'))[1];
if(!url||!fixture||!duck)throw new Error('Usage: node tools/smoke_fonti.js <bridge URL> <fixture.ld> <fixture.duckdb>');
(async()=>{const browser=await chromium.launch();let checks=0;
try{
  const open=async()=>{const ctx=await browser.newContext({viewport:{width:1366,height:768}}),p=await ctx.newPage(),errors=[],out=[];p.on('pageerror',e=>errors.push(e.message));
    await ctx.route('**/*',r=>{if(new URL(r.request().url()).origin===new URL(url).origin)return r.continue();out.push(r.request().url());return r.abort();});
    await p.addInitScript(v=>{if(!localStorage.getItem('pitwall:seenVer'))localStorage.setItem('pitwall:seenVer',JSON.stringify(v));},version);
    await p.goto(url);await ready(p);return {ctx,p,errors,out};};
  const ready=p=>p.waitForFunction(()=>typeof store!=='undefined'&&typeof SAVED!=='undefined'&&!document.getElementById('boot')&&document.querySelector('#proNav .pn[data-n="tel"]'));
  const joined=async()=>{const a=await open();
    await a.p.setInputFiles('#fileIn',[fixture,duck]);await a.p.waitForFunction(()=>lds()[0]?.src?.twin,null,{timeout:90000});
    const J=await a.p.evaluate(()=>{const S=lds()[0],l=S.laps.find(l=>l.complete),D=srcOf(S).D;return {n:lds().length,fmt:srcFmt(S),fuel:S.ch['Fuel Level'].from,wind:S.ch['Wind Speed'].from,ve:!!S.ch['Virtual Energy'],speed:S.ch['Ground Speed'].from||'',lon:S.ch['GPS Longitude'].from,ev:S.src.r.ev,off:S.src.off,time:l.time,game:D.laps.find(x=>x.i===l.twin).time,note:LS.get('files:meta',{})};});
    assert.equal(J.n,1);assert.equal(J.fmt,'MoTeC');assert.deepEqual([J.fuel,J.wind,J.lon,J.speed],['DuckDB','DuckDB','DuckDB','']);assert(J.ve);assert(J.ev<.05,'scarto '+J.ev);assert(Math.abs(J.off)<.03);assert.equal(J.time,J.game);checks+=5;
    assert.equal(Object.values(J.note).filter(x=>x.with.length===1).length,2);checks++;
    assert.deepEqual(a.out.filter(u=>/duckdb/.test(u)),[],'il lettore DuckDB arriva dal PC');checks++;
    await a.p.evaluate(()=>{document.querySelectorAll('.modal').forEach(m=>m.hidden=true);proGo('libr');});await a.p.waitForSelector('#arList .arEntry');
    assert.deepEqual(await a.p.locator('#arList .arEntry .arChips i').allInnerTexts(),['MoTeC + DuckDB']);checks++;
    await a.p.locator('[data-open="sources"]').click();await a.p.waitForSelector('#labWho table');
    const use=async q=>{await a.p.fill('#labSq',q);return a.p.locator('#labWho tbody tr').first().evaluate(r=>[...r.cells].map(c=>c.innerText.trim()));};
    assert.equal((await use('Carburante'))[1],'DuckDB');assert.equal((await use('Velocità'))[1],'MoTeC');checks+=2;
    // reopened: the two are on screen together from the start
    await a.p.reload();await ready(a.p);assert(await a.p.evaluate(()=>!!lds()[0]?.src?.twin));checks++;
    assert.deepEqual(a.errors,[]);await a.ctx.close();};
  const start=async()=>{const b=await open(),bytes=fs.readFileSync(fixture).toString('base64');
    await b.p.evaluate(async b64=>{const s=atob(b64),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);for(let k=0;k<13;k++)await IDB.put({name:`uscita ${String(k).padStart(2,'0')}.ld`,buf:u.buffer.slice(0),added:1000+k});},bytes);
    const reload=async()=>{await b.p.addInitScript(()=>{document.addEventListener('saved-open',()=>{window.REOPENED=true;});});await b.p.reload();await ready(b.p);const n=await b.p.evaluate(()=>({open:lds().length,left:SAVED.left,done:!!window.REOPENED}));await b.p.waitForFunction(()=>window.REOPENED,null,{timeout:60000});return n;};
    await reload();assert.equal(await b.p.evaluate(()=>lds().length),13);checks++;   // unknown files: read once
    const n=await reload();assert(n.done||n.open<10,'la pagina si vede prima che i file siano tutti aperti: '+JSON.stringify(n));checks++;
    const m=await b.p.evaluate(()=>({open:lds().map(s=>s.file).sort(),closed:savedClosed().map(f=>f.p).sort()}));
    assert.equal(m.open.length,10);assert.deepEqual(m.closed,['uscita 00.ld','uscita 01.ld','uscita 02.ld']);checks+=2;
    await b.p.evaluate(()=>{document.querySelectorAll('.modal').forEach(m=>m.hidden=true);proGo('libr');});await b.p.waitForSelector('#arList .arEntry');assert.equal(await b.p.locator('#arList .arEntry').count(),13);checks++;
    const at=await b.p.evaluate(()=>archiveRows().findIndex(r=>r.group[0].p==='uscita 01.ld'));await b.p.locator(`#arList [data-row="${at}"]`).click();await b.p.locator('#arRead').click();
    await b.p.waitForFunction(()=>byId('ld:uscita 01.ld')&&active()?.S?.file==='uscita 01.ld',null,{timeout:20000});checks++;
    assert.deepEqual(b.errors,[]);await b.ctx.close();};
  await Promise.all([joined(),start()]);
  console.log(`Fonti e avvio: ${checks} controlli superati`);
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
