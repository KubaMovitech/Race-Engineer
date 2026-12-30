// Automatic test of the engineer's page (Muretto.html, built by app/build.sh as app/muretto-test.html).
// usage: node tools/smoke_muretto.js <bridge url> <muretto page file>
// The page is served at <bridge url>muretto.html by the test itself, so it reads the live data of the bridge in demo
// mode exactly as the full app does (/live on the same address). Checks, at 1366×768, 1920×1080, 2560×1440 and 3440×1440:
//   no JavaScript error; only the Muretto (app chrome hidden, other views refused); every tab of the Muretto opens;
//   the Postazione (the one-screen race view) fills the window without page scroll, with the decision bar, the standings,
//   our car, the strategy and the drivers (2.33: a dock of panels; those sharing a cell open by their tab: Traffico,
//   Rivali, Confronto soste, Risorse, Piloti, Eventi); race mode, invite and car detail open; no horizontal scroll at any width;
//   the engineer link points to Muretto.html.
const {chromium}=require('playwright');const fs=require('fs');const assert=require('assert');
const [base,file]=process.argv.slice(2);const html=fs.readFileSync(file,'utf8');
(async()=>{const b=await chromium.launch();const errs=[];let checks=0;
  // two widths at a time, each in its own window with its own settings
  const one=async([w,h])=>{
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
    // the Postazione opens first and fits the window
    assert.equal(await p.evaluate(()=>LS.get('live:sub','ops')),'ops');checks++;
    const ops=await p.evaluate(()=>({sh:document.documentElement.scrollHeight,sw:document.documentElement.scrollWidth,
      blocks:['#opDec','#opLb','#opMap','#opCar','#opStr','#opWx'].filter(s=>{const e=document.querySelector(s);return !e||e.getBoundingClientRect().height<8;}),
      rows:document.querySelectorAll('#opLb tbody tr').length,dec:document.querySelector('#opDec')?.textContent.trim().length||0}));
    assert(ops.sh<=h+1,`${tag}: la Postazione scorre (${ops.sh} > ${h})`);assert(ops.sw<=w+1,`${tag}: scorrimento orizzontale`);
    assert.deepEqual(ops.blocks,[],`${tag}: blocchi mancanti o schiacciati`);assert(ops.rows>0,'classifica vuota');assert(ops.dec>0,'nessuna decisione');checks+=5;
    // every panel of the dock (2.33): opened by its tab when it shares a cell, never scrolling the page
    for(const [t,s] of [['riv','#opRiv'],['ev','#opEv'],['drv','#opDrv'],['trf','#opTrfL'],['stp','#opStp'],['res','#opRes'],['fin','#opFin'],['dur','#opDur'],['gir','#opGir'],['lb','#opLb']]){
      const r=await p.evaluate(([t,s])=>{const i=OPS.lay.findIndex(c=>c.p.includes(t));const j=OPS.lay[i].p.indexOf(t);if(OPS.lay[i].p.length>1)document.querySelector(`section.opb:not([hidden]) [data-ptab="${i}:${j}"]`).click();
        const e=document.querySelector(s);return {h:e?e.getBoundingClientRect().height:0,sh:document.documentElement.scrollHeight};},[t,s]);
      assert(r.h>=8,`${tag}: ${s} non visibile`);assert(r.sh<=h+1,`${tag}: la Postazione scorre con la scheda ${t}`);checks++;}
    for(const s of ['ov','lb','car','str','riv','wx','ev','ops']){await p.evaluate(s=>document.querySelector(`#v-live .lvtabs [data-sub="${s}"]`)?.click(),s);await p.waitForTimeout(900);
      assert.equal(await p.evaluate(s=>LS.get('live:sub',''),s),s);checks++;}
    // Strategia: the plan stop by stop and the manual stops (a lap already run is ignored and said so)
    await p.evaluate(()=>document.querySelector('#v-live .lvtabs [data-sub="str"]')?.click());await p.waitForTimeout(900);
    const pl=await p.evaluate(async()=>{const t=document.querySelector('#lvPlanT')?.innerText||'';const inp=document.querySelector('#lvManIn');if(!inp)return {t,inp:false};
      inp.value='1';document.querySelector('#lvManGo').click();await new Promise(r=>setTimeout(r,900));const m=document.querySelector('#lvManR')?.innerText||'';LS.set('st:man','');return {t,inp:true,m};});
    assert(pl.t.length>10,`${tag}: piano sosta per sosta vuoto`);assert(pl.inp,`${tag}: campo delle soste a mano mancante`);
    assert(/ignorati|non possibile|Servono/.test(pl.m)||/Servono|Giri alla bandiera/.test(pl.t),`${tag}: sosta a mano su un giro passato non segnalata (${pl.m})`);checks+=3;
    await p.evaluate(()=>document.querySelector('#v-live .lvtabs [data-sub="ops"]')?.click());await p.waitForTimeout(600);
    // fuel effect and tyre degradation: from the archive until the engineer writes their own; a form saved as it is changes nothing
    const cf=await p.evaluate(()=>{const old=LS.get('st:cfg',null),out={};const R=[];for(let r=0;r<30;r++){const l=[];let f=100;for(let i=0;i<14;i++){l.push([i+1,100+(r%5)*.1+.03*(f-1.25)+.08*i+((r*7+i*13)%11-5)*.01,f,f-2.5,i,i+1]);f-=2.5;}R.push({car:LIVE.focus,trk:LIVE.sc.i.trk,l});}
      CAL.runs=R;CAL.at=Date.now();CAL.memo.clear();LS.set('st:cfg',{fuelK:.03,deg:0,pitLane:27});OPS_CAL.k='';let c=opsCfg();out.auto=[c.degSrc,c.deg,c.pitLane];
      opsSettings();document.querySelector('#opSetOk').click();c=opsCfg();out.same=[c.degSrc,c.deg];opsSettings();document.querySelector('#mOpsSet [data-k="deg"]').value='0.2';document.querySelector('#opSetOk').click();c=opsCfg();out.own=[c.degSrc,c.deg];
      LS.set('st:cfg',old||{});CAL.runs=null;CAL.memo.clear();OPS_CAL.k='';return out;});
    assert(cf.auto[0]==='a'&&Math.abs(cf.auto[1]-.08)<.02&&cf.auto[2]===27,`${tag}: degrado dall'archivio non usato (${JSON.stringify(cf)})`);
    assert.deepEqual(cf.same,cf.auto.slice(0,2));assert.deepEqual(cf.own,['s',.2]);checks+=3;
    await p.evaluate(()=>raceMode(true));await p.waitForTimeout(600);assert.equal(await p.evaluate(()=>!!document.querySelector('#raceMode')),true);checks++;
    const rm=await p.evaluate(()=>({t:document.querySelector('#rmGrid').innerText,n:document.querySelectorAll('#raceMode .dhk').length}));
    assert(!/Nessun dato in diretta/.test(rm.t)&&rm.n>=3&&/Autonomia/.test(rm.t)&&/Gomme/.test(rm.t),`${tag}: Modalità gara vuota (${rm.t.slice(0,80)})`);checks++;
    await p.evaluate(()=>raceMode(false));
    await p.evaluate(()=>document.querySelector('#lvInviteLink')?.click());await p.waitForTimeout(500);
    await p.evaluate(()=>document.querySelectorAll('.modal').forEach(m=>m.hidden=true));
    await p.evaluate(()=>{LS.set('live:sub','lb');document.querySelector('#v-live .lvtabs [data-sub="lb"]')?.click();});await p.waitForTimeout(900);
    await p.evaluate(()=>document.querySelector('#lvStand tr[data-car]')?.click());await p.waitForTimeout(500);
    await p.evaluate(()=>document.querySelectorAll('.modal').forEach(m=>m.hidden=true));
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`${tag}: scorrimento orizzontale`);checks++;
    // the engineer link opens the Muretto page (a browser-only team: nothing is created on a server)
    const url=await p.evaluate(()=>{LS.set('live:team',teamMake({name:'Test',host:'example.invalid',wp:443,tp:8883}));return engineerUrl();});
    assert(/\/Muretto\.html#muretto&t=/.test(url),url);checks++;
    await p.close();};
  await Promise.all([[[1366,768],[3440,1440]],[[1920,1080],[2560,1440]]].map(async g=>{for(const x of g)await one(x);}));
  await b.close();
  const real=errs.filter(e=>!/ServiceWorker|Failed to fetch|NetworkError/.test(e));
  real.forEach(e=>console.log('ERRORE',e));
  if(real.length){console.log('TEST FALLITO');process.exit(1);}console.log(`Muretto: ${checks} controlli superati`);})();
