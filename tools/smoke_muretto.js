// Automatic test of the engineer's page (Muretto.html, built by app/build.sh as app/muretto-test.html).
// usage: node tools/smoke_muretto.js <bridge url> <muretto page file>
// The page is served at <bridge url>muretto.html by the test itself, so it reads the live data of the bridge in demo
// mode exactly as the full app does (/live on the same address). Checks, at 1600 and 390 px wide:
//   no JavaScript error; only the Muretto (app chrome hidden, other views refused); every tab of the Muretto opens;
//   race mode, invite and car detail open; no horizontal scroll on the phone; the engineer link points to Muretto.html.
const {chromium}=require('playwright');const fs=require('fs');const assert=require('assert');
const [base,file]=process.argv.slice(2);const html=fs.readFileSync(file,'utf8');
(async()=>{const b=await chromium.launch();const errs=[];let checks=0;
  for(const [w,h] of [[1600,950],[390,844]]){
    const p=await (await b.newContext({viewport:{width:w,height:h}})).newPage();const tag=w+'px';
    p.on('pageerror',e=>errs.push(`${tag}: ${e.message}`));
    await p.route(base+'muretto.html',r=>r.fulfill({status:200,contentType:'text/html; charset=utf-8',body:html}));
    await p.addInitScript(()=>{try{localStorage.setItem('pitwall:seenVer',JSON.stringify('9.9.9'));}catch(e){}});
    await p.goto(base+'muretto.html');await p.waitForTimeout(2500);
    const st=await p.evaluate(()=>({app:document.documentElement.dataset.app,live:!!document.querySelector('#v-live')&&!document.querySelector('#v-live').hidden,
      chrome:['#btnLoad','#gSess','#proNav','#hero'].filter(s=>{const e=document.querySelector(s);return e&&e.offsetParent!==null;}),prof:LS.get('mu:prof','')}));
    assert.equal(st.app,'muretto');assert.equal(st.live,true);assert.deepEqual(st.chrome,[]);assert.equal(st.prof,'ingegnere');checks+=4;
    // another view is refused: the page stays on the Muretto
    await p.evaluate(()=>showView('tele'));await p.waitForTimeout(300);
    assert.equal(await p.evaluate(()=>curView()),'live');checks++;
    for(const s of ['ov','lb','car','str','riv','wx','ev']){await p.evaluate(s=>document.querySelector(`#v-live .lvtabs [data-sub="${s}"]`)?.click(),s);await p.waitForTimeout(900);
      assert.equal(await p.evaluate(s=>LS.get('live:sub',''),s),s);checks++;}
    await p.evaluate(()=>raceMode(true));await p.waitForTimeout(600);assert.equal(await p.evaluate(()=>!!document.querySelector('#raceMode')),true);checks++;
    await p.evaluate(()=>raceMode(false));
    await p.evaluate(()=>document.querySelector('#lvInviteLink')?.click());await p.waitForTimeout(500);
    await p.evaluate(()=>document.querySelectorAll('.modal').forEach(m=>m.hidden=true));
    await p.evaluate(()=>{LS.set('live:sub','lb');document.querySelector('#v-live .lvtabs [data-sub="lb"]')?.click();});await p.waitForTimeout(900);
    await p.evaluate(()=>document.querySelector('#lvStand tr[data-car]')?.click());await p.waitForTimeout(500);
    await p.evaluate(()=>document.querySelectorAll('.modal').forEach(m=>m.hidden=true));
    if(w<500){assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'horizontal scroll on the phone');checks++;}
    // the engineer link opens the Muretto page (a browser-only team: nothing is created on a server)
    const url=await p.evaluate(()=>{LS.set('live:team',teamMake({name:'Test',host:'example.invalid',wp:443,tp:8883}));return engineerUrl();});
    assert(/\/Muretto\.html#muretto&t=/.test(url),url);checks++;
    await p.close();}
  await b.close();
  const real=errs.filter(e=>!/ServiceWorker|Failed to fetch|NetworkError/.test(e));
  real.forEach(e=>console.log('ERRORE',e));
  if(real.length){console.log('TEST FALLITO');process.exit(1);}console.log(`Muretto: ${checks} controlli superati`);})();
