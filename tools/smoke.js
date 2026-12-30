// Automatic test of the app: opens every screen in a real browser and fails on any JavaScript error.
// usage: node tools/smoke.js <app url> <fixture.ld>
// In CI the app is served by the bridge in demo mode (so the Muretto has live data) and the .ld is the
// synthetic one made by tools/make_fixture_ld.py. Desktop only (the phone layouts were removed in 2.28): Italian at
// 1366×768, 1920×1080, 2560×1440 and 3440×1440 (ultrawide), English at 1366×768; no screen may scroll sideways.
const {chromium}=require('playwright');
const [url,ld]=process.argv.slice(2);
(async()=>{const b=await chromium.launch();const errs=[];let ok=true;
  const RUNS=[['it',1366,768],['it',1920,1080],['it',2560,1440],['it',3440,1440],['en',1366,768]];
  // each size is a browser of its own: they run together, as many as half the processors, never more than five
  const one=async([lang,w,h])=>{
    const p=await (await b.newContext({viewport:{width:w,height:h}})).newPage();const tag=`${lang} ${w}×${h}`;const wide=[];
    const side=async v=>{if(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1))wide.push(v);};
    p.on('pageerror',e=>errs.push(`${tag}: ${e.message}`));
    await p.addInitScript(l=>{try{localStorage.setItem('pitwall:seenVer',JSON.stringify('9.9.9'));localStorage.setItem('pitwall:lang',JSON.stringify(l));}catch(e){}},lang);
    await p.goto(url);await p.waitForTimeout(1500);
    await p.setInputFiles('#fileIn',[ld]);await p.waitForTimeout(3000);
    await p.evaluate(()=>document.querySelectorAll('.modal').forEach(m=>m.hidden=true));
    for(const v of ['stint','tele','lap','cmp','coach','setup','diary','bop','prog']){await p.evaluate(v=>showView(v),v);await p.waitForTimeout(700);await side(v);}
    for(const t of ['eng','det','set','gen','gui']){await p.evaluate(t=>{LS.set('su:tab',t);showView('setup');},t);await p.waitForTimeout(400);}
    for(const s of ['ops','ov','lb','car','str','riv','wx','ev']){await p.evaluate(s=>{LS.set('live:sub',s);showView('live');document.querySelector(`#v-live .lvtabs [data-sub="${s}"]`)?.click();},s);await p.waitForTimeout(1500);await side('live:'+s);}
    for(const n of await p.evaluate(()=>[...document.querySelectorAll('#proNav .pn[data-n]')].map(b=>b.dataset.n))){await p.evaluate(n=>document.querySelector(`#proNav .pn[data-n="${n}"]`).click(),n);await p.waitForTimeout(600);await side('nav:'+n);}
    await p.evaluate(()=>{const m=document.querySelector('#proNav .pmore');if(m){m.click();m.click();}});
    const checks=await p.evaluate(()=>{showView('tele');return {tele:!!document.querySelector('#twMap'),lap:lds().some(S=>S.laps.some(l=>l.complete)),overflow:document.documentElement.scrollWidth>innerWidth+1};});
    if(!checks.tele||!checks.lap){ok=false;console.log(`${tag}: screen missing`,checks);}
    if(checks.overflow)wide.push('tele');if(wide.length){ok=false;console.log(`${tag}: scorrimento orizzontale in`,[...new Set(wide)].join(', '));}
    else console.log(`${tag}: OK`);
    await p.close();};
  const queue=RUNS.slice(),many=Math.max(1,Math.min(RUNS.length,Math.floor(require('os').cpus().length/2)));
  await Promise.all(Array.from({length:many},async()=>{while(queue.length)await one(queue.shift());}));
  await b.close();
  const real=errs.filter(e=>!/ServiceWorker|Failed to fetch|NetworkError/.test(e));
  real.forEach(e=>console.log('ERRORE',e));
  if(real.length||!ok){console.log('TEST FALLITO');process.exit(1);}console.log('Tutte le schermate aperte senza errori.');})();
