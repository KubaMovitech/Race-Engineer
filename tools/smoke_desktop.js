// Desktop regression flow: historical setup, technical tabs, comparison layout and invitation clipboard.
// node tools/smoke_desktop.js <bridge URL> <fixture.ld> [screenshot directory]
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const [url,fixture,screens]=process.argv.slice(2);
const version=/const APP_VERSION='([^']+)'/.exec(fs.readFileSync(path.join(__dirname,'../app/ui17.js'),'utf8'))[1];
if(!url||!fixture)throw new Error('Usage: node tools/smoke_desktop.js <bridge URL> <fixture.ld> [screenshots]');
const setup=(name,p)=>({name,mimeType:'text/plain',buffer:Buffer.from('VehicleClassSetting="Test Car"\n'+['FRONTLEFT','FRONTRIGHT','REARLEFT','REARRIGHT'].map(w=>'['+w+']\nPressureSetting=1//'+p+' kPa\nCamberSetting=5//-2.5 deg\nFastBumpSetting=5//5\nSlowReboundSetting=5//5\n').join(''))});
(async()=>{const browser=await chromium.launch();let checks=0;
try{for(const lang of ['it'])for(const [width,height] of [[1366,768],[1920,1080]]){
  const ctx=await browser.newContext({viewport:{width,height}});const p=await ctx.newPage();const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await ctx.route('**/*',r=>new URL(r.request().url()).origin===new URL(url).origin?r.continue():r.abort());
  await p.addInitScript(({l,v})=>{localStorage.setItem('pitwall:lang',JSON.stringify(l));localStorage.setItem('pitwall:seenVer',JSON.stringify(v));},{l:lang,v:version});
  await p.goto(url);await p.waitForFunction(()=>typeof store!=='undefined'&&document.querySelector('#proNav .pn[data-n="tech"]'));
  await p.evaluate(()=>document.querySelectorAll('.modal').forEach(m=>m.hidden=true));
  await p.setInputFiles('#fileIn',fixture);await p.waitForFunction(()=>lds().length>0);
  await p.setInputFiles('#fileIn',[setup('Desktop-A.svm',150),setup('Desktop-B.svm',180)]);
  await p.waitForFunction(()=>svms().length===2);
  await p.evaluate(()=>document.querySelectorAll('.modal').forEach(m=>m.hidden=true));
  await p.evaluate(n=>proGo(n),'tech');await p.waitForSelector('#techSetup');
  await p.selectOption('#techSetup','svm:Desktop-A.svm');await p.locator('[data-ses="ok"]').click();
  await p.waitForFunction(()=>sesSetupGet(active().S)?.st==='confermato'&&!document.querySelector('[data-ses="ok"]'));
  await p.selectOption('#techSetup','svm:Desktop-B.svm');
  await p.waitForFunction(()=>DIAG?.su?.snapshot&&setupVal(DIAG.su,'PressureSetting','FRONTLEFT')==='150 kPa');checks++;
  await p.locator('[data-ses="selected"]').click({timeout:15000}).catch(async e=>{console.log('stato',JSON.stringify(await p.evaluate(()=>({scelto:document.querySelector('#suFile').value,pagina:document.querySelector('#techSetup')?.value,sessione:sesSetupGet(active().S)?.name,pulsanti:[...document.querySelectorAll('[data-ses]')].map(b=>b.dataset.ses),vista:curView(),scheda:LS.get('su:tab','')}))),errors);throw e;});
  await p.waitForFunction(()=>setupVal(DIAG.su,'PressureSetting','FRONTLEFT')==='180 kPa');checks++;
  await p.locator('[data-ses="saved"]').click();
  await p.waitForFunction(()=>setupVal(DIAG.su,'PressureSetting','FRONTLEFT')==='150 kPa');checks++;
  await p.setInputFiles('#fileIn',setup('Desktop-A.svm',220));
  await p.waitForFunction(()=>setupVal(byId('svm:Desktop-A.svm'),'PressureSetting','FRONTLEFT')==='220 kPa');
  assert.equal(await p.evaluate(()=>setupVal(DIAG.su,'PressureSetting','FRONTLEFT')),'150 kPa');checks++;
  await p.evaluate(n=>proGo(n),'setb');
  await p.locator('#pSetCar .pvr[data-id="svm:Desktop-B.svm"]').click();
  await p.waitForFunction(()=>setupVal(DIAG.su,'PressureSetting','FRONTLEFT')==='180 kPa');checks++;
  await p.locator('#setupContext [data-ses="saved"]').click();
  await p.waitForFunction(()=>setupVal(DIAG.su,'PressureSetting','FRONTLEFT')==='150 kPa');checks++;
  await p.evaluate(n=>proGo(n),'tech');await p.waitForSelector('#techSetup');
  for(const tab of ['q','damp','axle','plat','ev','diag']){
    await p.locator(`#techP .ttabs [data-tt="${tab}"]`).click();
    await p.waitForSelector(`#techP .ttabs [data-tt="${tab}"][aria-selected="true"]`);
    assert.equal(await p.locator('#techP>.warnbar').count(),0);checks++;
    if(screens){fs.mkdirSync(screens,{recursive:true});await p.screenshot({path:path.join(screens,`${lang}-${width}-${tab}.png`)});}
    const overflow=await p.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,offenders:[...document.querySelectorAll('#techP *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1).slice(0,8).map(e=>({tag:e.tagName,cls:e.className,right:e.getBoundingClientRect().right}))}));
    assert(overflow.scroll<=overflow.width+1,JSON.stringify({lang,width,tab,...overflow}));checks++;
  }
  if(screens){fs.mkdirSync(screens,{recursive:true});await p.screenshot({path:path.join(screens,`${lang}-${width}-technical.png`)});}
  await p.evaluate(n=>proGo(n),'tel');await p.waitForSelector('#twMap');
  assert.equal(await p.evaluate(()=>document.querySelector('#twMap').getBoundingClientRect().top<innerHeight),true);checks++;
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);checks++;
  if(screens)await p.screenshot({path:path.join(screens,`${lang}-${width}-telemetry.png`)});
  // map coloured by balance (same thresholds as the Race Engineer): the mode exists and draws without errors
  assert.equal(await p.evaluate(()=>{const s=document.querySelector('#twMode'),set=v=>{s.value=v;s.dispatchEvent(new Event('change',{bubbles:true}));return TW.map.mode===v;};return set('bal')&&set('line');}),true);checks++;
  // «Apri diagnosi» on the second corner of the list opens the Race Engineer on that corner (it opened the next one)
  const fo=await p.evaluate(async()=>{LS.set('tw:side','loss');const L=TW.SA.laps.filter(l=>l.complete).sort((a,b)=>a.time-b.time);TW.SB=TW.SA;TW.a=L[L.length-1].i;TW.b=L[0].i;TW.auto=false;RENDER.tele();
    await new Promise(r=>setTimeout(r,600));const it=document.querySelectorAll('#twLoss .twli');if(it.length<2)return {skip:true};it[1].click();await new Promise(r=>setTimeout(r,300));
    const k=+document.querySelector('#twLoss .twli.on')?.dataset.k;document.querySelector('#twLoss .twlgo').click();await new Promise(r=>setTimeout(r,1500));
    const f=document.querySelector('.engfocus .deeb')?.textContent||'';LS.set('eng:focus',null);return {k,f};});
  if(!fo.skip){assert(new RegExp('\\b'+fo.k+'\\b').test(fo.f),`Apri diagnosi: curva ${fo.k} attesa, banner «${fo.f}»`);checks++;}
  await p.evaluate(n=>proGo(n),'tel');await p.waitForSelector('#twMap');
  // replay: bar over the map, A/B panel with sectors, sync, details tab, keyboard
  await p.evaluate(()=>LS.set('tw:side','rp'));await p.evaluate(()=>RENDER.tele());await p.waitForSelector('#twCk .ck[data-s="A"]');
  assert.equal(await p.locator('#twCk .ck').count(),2);checks++;
  assert.equal(await p.locator('#twCk .cks tbody tr').count(),4);checks++;
  await p.locator('#twHome').click();assert.equal(await p.evaluate(()=>TW.cur),0);checks++;
  await p.selectOption('#twSpd','8');await p.locator('#twPlay').click();await p.waitForTimeout(700);
  const run=await p.evaluate(()=>({cur:TW.cur,play:!!TW.play,scrub:+document.querySelector('#twScrub').value,label:document.querySelector('#twPlay').getAttribute('aria-label')}));
  assert(run.play&&run.cur>50&&Math.abs(run.scrub-run.cur)<=40&&run.label==='Ferma il replay',JSON.stringify(run));checks++;
  await p.locator('#twPlay').click();assert.equal(await p.evaluate(()=>!!TW.play),false);checks++;
  await p.locator('#twSync button[data-s="t"]').click();assert.notEqual(await p.evaluate(()=>TW.map.ghost),null);checks++;
  await p.locator('#twSync button[data-s="d"]').click();assert.equal(await p.evaluate(()=>TW.map.ghost),null);checks++;
  await p.evaluate(()=>{const s=document.querySelector('#twScrub');s.value=Math.round(TW.D.n*0.8);s.dispatchEvent(new Event('input',{bubbles:true}));});
  assert.equal(await p.evaluate(()=>document.querySelector('.cks tbody tr.on td.l')?.textContent),'S3');checks++;
  // space plays and pauses even when a replay control has the focus, without pressing that control again
  await p.locator('#twSync button[data-s="d"]').focus();await p.keyboard.press('Space');assert.deepEqual(await p.evaluate(()=>[!!TW.play,TW.sync]),[true,'d']);
  await p.keyboard.press('Space');assert.equal(await p.evaluate(()=>!!TW.play),false);checks++;
  await p.locator('#twPlay').focus();await p.keyboard.press('Space');await p.waitForTimeout(100);assert.equal(await p.evaluate(()=>!!TW.play),true);await p.keyboard.press('Space');assert.equal(await p.evaluate(()=>!!TW.play),false);checks++;
  await p.locator('#twSide button[data-v="det"]').click();assert((await p.locator('#twIns').innerHTML()).length>200);assert.equal(await p.locator('#twCk').isHidden(),true);checks++;
  await p.locator('#twSide button[data-v="rp"]').click();
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);checks++;
  if(screens)await p.screenshot({path:path.join(screens,`${lang}-${width}-replay.png`)});
  // waits (wait.js): the start screen is gone; a busy button keeps its size, shows the spinner, ignores a second press
  // and comes back as it was; a connection being made reads «in corso», not «non risponde»
  assert.equal(await p.evaluate(()=>!!document.getElementById('boot')),false);checks++;
  const bz=await p.evaluate(async()=>{const b=document.querySelector('#btnLoad');const html=b.innerHTML,w=b.getBoundingClientRect().width;let mid;
    await withBusy(b,()=>new Promise(r=>setTimeout(()=>{mid={aria:b.getAttribute('aria-busy'),spin:!!b.querySelector('.spin'),w:b.getBoundingClientRect().width,again:withBusy(b,()=>1)};r();},300)));
    return {aria:mid.aria,spin:mid.spin,dw:Math.abs(mid.w-w),again:await mid.again,same:b.innerHTML===html,busy:b.classList.contains('is-busy')};});
  assert.deepEqual(bz,{aria:'true',spin:true,dw:0,again:undefined,same:true,busy:false});checks++;
  const cn=await p.evaluate(()=>{const was=LIVE.status.local;LIVE.status.local='connecting';const k=muSteps()[0].k;proSyncChip();const chip=document.querySelector('#proSync').className;
    LIVE.status.local=was;proSyncChip();return {k,chip};});
  assert.equal(cn.k,'wait');assert.match(cn.chip,/\bwait\b/);checks++;
  // the OBS overlay never gets the start screen and is transparent from the first frame
  if(width===1366){const o=await ctx.newPage();o.on('pageerror',e=>errors.push('#ov: '+e.message));
    await o.addInitScript(()=>document.addEventListener('DOMContentLoaded',()=>{window.__dcl={boot:!!document.getElementById('boot'),ov:document.documentElement.classList.contains('ovmode')};}));
    await o.goto(url+'#ov');await o.waitForFunction(()=>window.__dcl);assert.deepEqual(await o.evaluate(()=>window.__dcl),{boot:false,ov:true});checks++;await o.close();}
  await p.evaluate(n=>proGo(n),'live');await p.waitForSelector('#lvMenuB');
  // the invitation is in «Opzioni», with the other things of the team
  const invite=async()=>{await p.locator('#lvMenuB').click();await p.locator('#lvInviteLink').click();await p.waitForSelector('#mInvite:not([hidden])');};await invite();
  assert.equal(await p.locator('#inviteUrl').count(),0);checks++;
  await p.locator('#mInvite [data-close]').click();
  // A browser-only team fixture. No real team is created and liveStart is never called with this code.
  await p.evaluate(()=>{LS.set('live:team',teamMake({name:'Desktop Test',host:'example.invalid',wp:443,tp:8883}));});
  await invite();
  const link=await p.locator('#inviteUrl').inputValue();assert.match(link,/^http:\/\/localhost:8790\/#join&t=DE1-/);checks++;
  assert((await p.locator('#inviteMessage').inputValue()).includes(link));checks++;
  await p.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.__copied=text;}}}));
  await p.locator('#inviteLinkCopy').click();
  assert.equal(await p.evaluate(()=>window.__copied),link);checks++;
  await p.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw new Error('denied');}}}));
  await p.locator('#inviteMessageCopy').click();
  assert.equal(await p.evaluate(()=>document.activeElement.id),'inviteMessage');checks++;
  assert((await p.locator('#toastStack').innerText()).includes('Ctrl+C'));checks++;
  if(screens)await p.screenshot({path:path.join(screens,`${lang}-${width}-invite.png`)});
  await p.keyboard.press('Escape');assert.equal(await p.locator('#mInvite').isVisible(),false);checks++;
  assert.deepEqual(errors,[]);checks++;
  await ctx.close();console.log(`${lang} ${width}×${height}: OK`);
}
console.log(`${checks} desktop checks passed`);
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
