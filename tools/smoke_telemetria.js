// Browser test of the telemetry work (3.4.0): events on the map, section times and accelerations, min/max/average,
// ideal line (table, plan, three 3D views, playback, map), pedals in the Driver Coach, causes in the Race Engineer.
// usage: node tools/smoke_telemetria.js <bridge url> <fixture.ld> [screenshot directory]
// At 1366×768, 1920×1080, 2560×1440 and 3440×1440, side by side: no JavaScript error, no horizontal page scroll.
const {chromium}=require('playwright');const fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const [url,fixture,shots]=process.argv.slice(2);if(!url||!fixture)throw new Error('Usage: node tools/smoke_telemetria.js <bridge URL> <fixture.ld> [screenshots]');
let checks=0;const eq=(a,b,m)=>{assert.deepEqual(a,b,m);checks++;},ok=(v,m)=>{assert(v,m);checks++;};
async function one(browser,w,h){const p=await (await browser.newContext({viewport:{width:w,height:h}})).newPage(),errs=[],tag=w+'px';p.setDefaultTimeout(20000);
  p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text()))errs.push(m.text().slice(0,200));});
  await p.addInitScript(()=>{try{localStorage.setItem('pitwall:seenVer',JSON.stringify('9.9.9'));localStorage.setItem('pitwall:lang',JSON.stringify('it'));}catch(e){}});
  await p.goto(url);await p.waitForFunction(()=>typeof store!=='undefined'&&typeof proGo==='function'&&document.querySelector('#proNav'));
  const wide=async s=>ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`${tag}: scorrimento orizzontale in ${s}`);
  const shot=async n=>{if(shots){fs.mkdirSync(shots,{recursive:true});await p.screenshot({path:path.join(shots,`tel-${w}-${n}.png`)});}};
  await p.setInputFiles('#fileIn',fixture);await p.waitForFunction(()=>lds().length>0);await p.evaluate(()=>{document.querySelectorAll('.modal').forEach(m=>m.hidden=true);document.querySelector('#intro')?.remove();});
  await p.evaluate(()=>{proGo('tel');const S=active().S,L=S.laps.filter(l=>l.complete).sort((a,b)=>a.time-b.time);TW.SA=TW.SB=S;TW.b=L[0].i;TW.a=L[L.length-1].i;TW.auto=false;RENDER.tele();});
  await p.waitForSelector('#twMap');await p.waitForTimeout(700);
  // map: events and ideal line are modes like the others
  for(const m of ['ev','ln','line']){await p.selectOption('#twMode',m);await p.waitForTimeout(250);eq(await p.evaluate(()=>TW.map.mode),m,`${tag}: modo mappa ${m}`);}
  // min/max/average next to the graphs
  const a0=await p.evaluate(()=>document.querySelector('#twMma').getAttribute('aria-pressed'));await p.locator('#twTrB').click();await p.locator('#twMma').click();await p.waitForTimeout(200);
  ok(await p.evaluate(a=>document.querySelector('#twMma').getAttribute('aria-pressed')!==a,a0),`${tag}: minimo massimo media non si accende`);await p.locator('#twMma').click();await p.keyboard.press('Escape');eq(await p.locator('#twMma').isVisible(),false,`${tag}: Esc non chiude il menu dei grafici`);
  // section times, accelerations, brakings
  await p.locator('.twdk [data-k="sx"]').click();await p.locator('#twSx').scrollIntoViewIfNeeded();const tabs=await p.evaluate(()=>[...document.querySelectorAll('#twSx [data-sx]')].map(b=>b.dataset.sx));ok(tabs.length>=2,`${tag}: schede dei tratti`);
  for(const t of tabs){await p.locator(`#twSx [data-sx="${t}"]`).click();await p.waitForTimeout(150);ok(await p.evaluate(()=>document.querySelectorAll('#twSx tbody tr').length)>0,`${tag}: scheda ${t} vuota`);
    eq(await p.evaluate(()=>[...document.querySelectorAll('#twSx .tw')].filter(e=>e.scrollWidth>e.clientWidth+1).length),0,`${tag}: tabella ${t} più larga del riquadro`);}
  await wide('Telemetria');
  // ideal line: with the positions in the file it is calculated, without them it says why
  await p.locator('.twdk [data-k="ln"]').click();await p.evaluate(()=>document.querySelector('#twLn').scrollIntoView());await p.waitForFunction(()=>LNV.R,null,{timeout:45000});const R=await p.evaluate(()=>({ok:LNV.R.ok,why:LNV.R.why||'',n:LNV.R.C?.length,t:LNV.R.V?.time,o:LNV.R.own?.time}));
  if(R.ok){ok(R.t<=R.o+1e-6,`${tag}: linea ideale più lenta della tua`);await p.waitForSelector('.lnt tbody tr');eq(await p.locator('.lnt tbody tr').count(),R.n,`${tag}: una riga per curva`);
    await p.locator('.lnt tbody tr').nth(Math.min(1,R.n-1)).click();ok((await p.locator('#lnTx').innerText()).length>10,`${tag}: consigli della curva`);
    for(const v of ['pianta','dietro','abit','alto']){await p.locator(`#twLn [data-v="${v}"]`).click();await p.waitForTimeout(v==='dietro'?900:250);eq(await p.evaluate(()=>LNV.view),v);await shot('linea-'+v);}
    await p.locator('#lnPlay').click();await p.waitForTimeout(500);const t1=await p.evaluate(()=>LNV.tau);await p.waitForTimeout(500);ok(await p.evaluate(t=>LNV.tau!==t,t1),`${tag}: la riproduzione è ferma`);await p.locator('#lnPlay').click();
    eq(await p.evaluate(()=>[...document.querySelectorAll('#twLn .tw')].filter(e=>e.scrollWidth>e.clientWidth+3).length),0,`${tag}: tabella della linea più larga del riquadro`);}
  else ok(R.why.length>10&&(await p.locator('#twLn').innerText()).includes(R.why.slice(0,12)),`${tag}: motivo mancante (${R.why})`);
  await wide('Linea ideale');
  await p.evaluate(()=>proGo('coach'));await p.waitForTimeout(700);ok((await p.locator('#coPed').innerText()).length>40,`${tag}: pedali vuoti nel Driver Coach`);await wide('Driver Coach');await shot('coach');
  await p.evaluate(()=>proGo('eng'));await p.waitForTimeout(900);ok((await p.locator('#engWhy').innerText()).length>20,`${tag}: cause vuote nel Race Engineer`);await wide('Race Engineer');await shot('eng');
  await p.close();const real=errs.filter(e=>!/ServiceWorker|Failed to fetch|NetworkError/.test(e));assert.deepEqual(real,[],tag);return R;}
(async()=>{const b=await chromium.launch();try{const W=[[1366,768],[1920,1080],[2560,1440],[3440,1440]];let R;for(const k of [0,2])[R]=await Promise.all(W.slice(k,k+2).map(([w,h])=>one(b,w,h)));
  console.log(`Telemetria: ${checks} controlli superati · linea ideale ${R.ok?`calcolata (${R.n} curve)`:`non calcolata: ${R.why}`}`);}
  catch(e){console.error(String(e.stack||e).slice(0,1500));process.exitCode=1;}finally{await b.close();}})();
