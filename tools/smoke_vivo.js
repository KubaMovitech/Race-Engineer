// The live gap of the lap in progress, the AI engineer (on the demo bridge: no question leaves the PC), the comparison with real races
// and a team on the user's own server (no request leaves the PC either).
// node tools/smoke_vivo.js <bridge URL> <fixture.ld> <muretto-test.html>
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const [url,fixture,muretto]=process.argv.slice(2),shots=process.env.SHOTS;
if(!url||!fixture||!muretto)throw new Error('Usage: node tools/smoke_vivo.js <bridge URL> <fixture.ld> <muretto-test.html>');
const version=/const APP_VERSION='([^']+)'/.exec(fs.readFileSync(path.join(__dirname,'../app/ui17.js'),'utf8'))[1];
(async()=>{const browser=await chromium.launch();let checks=0;const ok=(c,m)=>{assert(c,m);checks++;},eq=(a,b,m)=>{assert.deepEqual(a,b,m);checks++;};
try{
  const open=async at=>{const ctx=await browser.newContext({viewport:{width:1366,height:900}}),p=await ctx.newPage(),errors=[],out=[];p.on('pageerror',e=>errors.push(e.message));
    await ctx.route('**/*',r=>{if(new URL(r.request().url()).origin===new URL(url).origin)return r.continue();out.push(r.request().url());return r.abort();});
    if(at)await p.route('**/muretto.html',r=>r.fulfill({status:200,contentType:'text/html; charset=utf-8',body:fs.readFileSync(muretto,'utf8')}));
    await p.addInitScript(v=>{if(!localStorage.getItem('pitwall:seenVer'))localStorage.setItem('pitwall:seenVer',JSON.stringify(v));},version);
    await p.goto(url+(at||''));return {ctx,p,errors,out};};
  const shot=(p,n,q)=>shots?(q?p.locator(q).first():p).screenshot({path:path.join(shots,n+'.png')}):null;
  const hush=p=>p.evaluate(()=>document.querySelectorAll('.modal').forEach(m=>m.hidden=true));

  // ---------- the gap of the lap in progress ----------
  const gap=async()=>{const {ctx,p,errors}=await open('muretto.html');await p.waitForFunction(()=>typeof LIVE!=='undefined'&&LIVE.sc&&LIVE.focus,null,{timeout:30000});
    await p.evaluate(()=>LS.set('dl:pb',{}));await p.click('#v-live .lvtabs [data-sub="car"]');await p.waitForSelector('#lvDl > .muted');
    eq(await p.locator('#lvDlR button').allInnerTexts(),['Sessione','Record','Ultimo']);
    await p.waitForFunction(()=>/^[+−±]\d+,\d\d s$/.test(document.querySelector('#lvDl .dln b')?.textContent||''),null,{timeout:90000});checks++;
    const r=await p.evaluate(()=>{const D=Object.values(DLV.cars)[0],c=document.querySelector('#lvDl canvas');return {best:D.best.time,L:D.L,n:D.best.t.length,chips:document.querySelectorAll('#lvDl .dls span').length,cs:D.best.cs.length,label:c.getAttribute('aria-label'),
      small:document.querySelector('#lvDl .dln small').textContent,pb:Object.values(LS.get('dl:pb',{})).length};});
    ok(r.best>50&&r.best<75,'tempo '+r.best);eq(r.n,Math.round(r.L/10)+1);ok(r.chips===r.cs&&r.cs>=2,'curve '+r.cs);ok(/^Distacco lungo il giro: /.test(r.label));
    // at the start of a lap the line is still short: wait for it to grow
    await p.waitForFunction(()=>{const c=document.querySelector('#lvDl canvas');return c&&c.width&&[...c.getContext('2d').getImageData(0,0,c.width,c.height).data].filter((v,i)=>i%4===3&&v>200).length>300;},null,{timeout:40000});checks++;ok(/miglior giro della sessione/.test(r.small),r.small);eq(r.pb,1);
    await p.click('#lvDlR [data-r="pb"]');await p.waitForFunction(()=>/record del /.test(document.querySelector('#lvDl .dln small')?.textContent||''));eq(await p.locator('#lvDlR [aria-pressed="true"]').allInnerTexts(),['Record']);
    await shot(p,'distacco','#v-live .panel:has(> #lvDl)');
    // the decision of the Postazione: the longest one is read in full, inside its box
    await p.click('#v-live .lvtabs [data-sub="ops"]');await p.waitForSelector('#opDec .dht');
    for(const t of ['Risparmia 0,06% VE a giro per evitare una sosta','Risparmia 0,12 L a giro per evitare una sosta','Box in questo giro']){const m=await p.evaluate(t=>{const e=document.querySelector('#opDec .dht'),h=deHero({eb:'Adesso · +2 avvisi',t,sub:'una sosta in meno: 8 invece di 9, rischio medio · <span class="dhalt">in alternativa box al giro 124 con cambio gomme e pilota</span><br>In arrivo: 3 auto di un\'altra classe nei prossimi 60 s, la prima alla curva 7',kpi:[1,2,3,4].map(i=>({l:'Autonomia',v:'12,3',u:' giri',s:'energia virtuale'}))});e.closest('.dhero').outerHTML=h;
        const d=document.querySelector('#opDec .dht'),b=document.querySelector('#opDec').getBoundingClientRect(),r=d.closest('.dhl').getBoundingClientRect();const s=document.querySelector('#opDec .dhs');return {cut:Math.max(d.scrollWidth-d.clientWidth,s.scrollHeight-s.clientHeight),out:Math.round(r.bottom-b.bottom),long:d.classList.contains('long')};},t);
      ok(m.cut<=1&&m.out<=1&&m.long===(t.length>32),t+' '+JSON.stringify(m));}
    eq(errors,[]);await ctx.close();};

  // ---------- the AI engineer ----------
  const ai=async()=>{const {ctx,p,errors,out}=await open();const asked=[];p.on('request',r=>{if(/\/ai\/ask$/.test(r.url()))asked.push(JSON.parse(r.postData()));});
    await p.waitForFunction(()=>typeof store!=='undefined'&&!document.getElementById('boot')&&document.querySelector('#proNav .pn[data-n="tel"]'));
    await p.setInputFiles('#fileIn',[fixture]);await p.waitForFunction(()=>lds().length===1,null,{timeout:60000});await p.waitForTimeout(500);await hush(p);
    await p.evaluate(()=>{const m=lds()[0].meta;m.driver='Mario Nomefinto';proGo('eng');});await p.waitForSelector('#suEng .ehead',{state:'attached'});
    await p.evaluate(()=>{LS.set('adv:setup:eng',true);RENDER.setup();advApply();});await p.waitForSelector('#suAI .aiset');
    ok(/^Spenta\./.test(await p.locator('#suAI .aist').innerText()));eq(await p.locator('#suAsk').isVisible(),false);await shot(p,'ia-spenta','#suAI');
    await p.click('#suAI .aiset');await p.waitForSelector('#mAI:not([hidden])');eq(await p.locator('#aiKey').getAttribute('type'),'password');await shot(p,'ia-chiave');
    await p.click('#aiSave');ok(/Incolla la chiave/.test(await p.locator('#aiMsg').innerText()));
    await p.fill('#aiKey','ciao');await p.click('#aiSave');await p.waitForFunction(()=>/sk-ant/.test(document.querySelector('#aiMsg').textContent));checks++;
    await p.fill('#aiKey','sk-ant-prova-di-schermata-0123456789');await p.press('#aiKey','Enter');await p.waitForSelector('#suAsk',{state:'visible'});await p.waitForSelector('#mAI',{state:'hidden'});checks++;
    ok(!/prova-di-schermata/.test(await p.evaluate(()=>JSON.stringify(localStorage)+document.documentElement.outerHTML)),'la chiave non resta nella pagina');
    ok(/Claude Opus 5\.6/.test(await p.locator('#suAI .aist').innerText()));eq(asked.length,0);
    await p.fill('#suText','Mario Nomefinto dice che in uscita scoda');await p.click('#suAsk');await p.waitForSelector('#suFollowWrap',{state:'visible'});ok(/Risposta di prova/.test(await p.locator('#suAnswer').innerText()));await shot(p,'ia-risposta','#suAI');
    const q=asked[0].turns[0].content;eq(asked[0].turns.length,1);ok(!/Nomefinto/.test(q),'nessun nome nella domanda');ok(/pilota dice che in uscita scoda/.test(q));ok(/TELEMETRIA \(/.test(q)&&/Bilanciamento per fase/.test(q),q.slice(0,400));
    await p.fill('#suFollow','E se piove?');await p.press('#suFollow','Enter');await p.waitForFunction(()=>document.querySelectorAll('#suAnswer .answer').length===2);await p.waitForTimeout(300);
    eq(asked[1].turns.map(t=>t.role),['user','assistant','user']);eq(asked[1].turns[0].content,q);
    // Telemetria: the two laps on screen
    await p.evaluate(()=>proGo('tel'));await p.waitForFunction(()=>TW.D?.gB&&document.querySelector('.twdk [data-k="ai"]'),null,{timeout:30000});await p.click('.twdk [data-k="ai"]');await p.waitForSelector('#twAsk',{state:'visible'});
    await p.click('#twAsk');await p.waitForFunction(()=>/Risposta di prova/.test(document.querySelector('#twAnswer').innerText));await shot(p,'ia-telemetria','.twdeck');
    const t=asked[2].turns[0].content;ok(/Giro B, quello del pilota: \d/.test(t)&&/T1: [+-]?\d/.test(t)&&!/Nomefinto|NaN|undefined|null/.test(t),t.slice(0,900));
    // each reason has its words, and half an answer stays on screen
    for(const [lines,want,keep] of [[[{t:'Mezza '},{error:'net'}],/Collegamento interrotto/,true],[[{error:'credit'}],/credito/,false],[[{t:'Mezza '},{error:'refusal'}],/non ha voluto rispondere/,false],[[{error:'limit'}],/40 domande/,false]]){
      await p.route('**/ai/ask',r=>r.fulfill({contentType:'application/x-ndjson',body:lines.map(l=>JSON.stringify(l)).join('\n')+'\n'}));await p.click('#twAsk');await p.waitForFunction(()=>document.querySelector('#twAnswer .note'));
      const x=await p.locator('#twAnswer').innerText();ok(want.test(x)&&/Mezza/.test(x)===keep,x);await p.unroute('**/ai/ask');}
    await p.route('**/ai/ask',r=>r.fulfill({contentType:'application/x-ndjson',body:'{"t":"Perdi in **T3**"}\n{"done":true,"usd":0.043}\n'}));await p.click('#twAsk');await p.waitForFunction(()=>/Costo: circa 0,04 \$/.test(document.querySelector('#twAnswer').innerText));checks++;await p.unroute('**/ai/ask');
    // cold tyres: softer, not harder; nothing on the pressure when it is already at the bottom of the window
    const cold=await p.evaluate(()=>{const S=active().S,laps=engLaps(S),old=LS.get('cfg',{}),T=q=>Object.fromEntries(['FL','FR','RL','RR'].map(w=>[w,{I:62,C:60,O:58,carc:60,p:q}]));const run=(pmin,q)=>{LS.set('cfg',{...old,pmin,pmax:pmin?pmin+30:''});_cfg=null;
        return engFindings({...DIAG,raw:{...DIAG.raw,T:T(q)}},S,null,laps).filter(f=>/^Gomme .* fredde$/.test(f.t)).map(f=>f.fx.map(x=>x.key+' '+x.dir));};const r=[run('',170),run(160,175),run(160,160)];LS.set('cfg',old);_cfg=null;return r;});
    for(const i of [0,1]){eq(cold[i].length,2);ok(cold[i].every(f=>/^PressureSetting −1 click/.test(f[0])&&/più chiuse/.test(f[1])),JSON.stringify(cold));}ok(cold[2].length===2&&cold[2].every(f=>f.length===1&&/^BrakeDuct/.test(f[0])),JSON.stringify(cold[2]));
    // key removed: off again everywhere
    await p.click('#twAI .aiset');await p.waitForSelector('#aiDrop');await p.click('#aiDrop');await p.waitForFunction(()=>!AIS.ready&&document.querySelector('#twAsk').hidden);checks++;
    eq(out.filter(u=>/anthropic|claude/.test(u)),[]);eq(errors,[]);await ctx.close();
    // a bridge of an older version, or a page opened as a file: nothing is shown
    const o=await open();await o.p.route('**/ai',r=>r.fulfill({status:404,body:''}));await o.p.reload();await o.p.waitForFunction(()=>typeof AIS!=='undefined'&&typeof store!=='undefined'&&!document.getElementById('boot'));await o.p.waitForTimeout(500);
    eq(await o.p.evaluate(()=>[AIS.can,document.querySelector('#suAI').classList.contains('noai')]),[false,true]);eq(o.errors,[]);await o.ctx.close();};

  // ---------- against the real times ----------
  const real=async()=>{const {ctx,p,errors}=await open();await p.waitForFunction(()=>typeof store!=='undefined'&&!document.getElementById('boot')&&document.querySelector('#proNav .pn[data-n="prog"]'));
    await p.evaluate(()=>{const h=(d,best,pace,n)=>({key:'Autodromo Nazionale Monza|Ferrari 499P Custom Team 2026',date:d,label:'01/12/2026',file:'x.ld',driver:'',best,pace,n,track:30,cond:'asciutto',segs:[]});LS.set('hist',{a:h(1,97,97.8,12),b:h(2,96.4,97.2,9),c:h(3,96.9,99,2)});});
    await p.reload();await p.waitForFunction(()=>typeof store!=='undefined'&&!document.getElementById('boot')&&document.querySelector('#proNav .pn[data-n="prog"]'));await hush(p);await p.evaluate(()=>{proGo('prog');});await p.waitForSelector('#rtBox');
    ok(/fiawec\.alkamelsystems\.com/.test(await p.locator('#rtBox a').first().getAttribute('href')));await shot(p,'veri-vuoto','#rtBox');
    const t=s=>`${Math.floor(s/60)}:${(s%60).toFixed(3).padStart(6,'0')}`,rows=['\uFEFFNUMBER; DRIVER_NUMBER; LAP_NUMBER; LAP_TIME; CROSSING_FINISH_LINE_IN_PIT; S1; S2; S3;DRIVER_NAME;PIT_TIME;CLASS;TEAM;MANUFACTURER;FLAG_AT_FL'];
    [['50',94.5,'HYPERCAR','Squadra Rossa','Ferrari'],['8',94.9,'HYPERCAR','Squadra Bianca','Toyota'],['5',99,'HYPERCAR','Squadra Lenta','Porsche'],['46',105,'LMGT3','Squadra Gialla','BMW']].forEach(([n,b,c,tm,mf])=>{for(let i=1;i<=20;i++){const x=b+(i===1?12:(i%4)*.2);rows.push([n,1,i,t(x),'',t(x*.35),t(x*.33),t(x*.32),'Nome Inventato','',c,tm,mf,i===9?'FCY':'GF'].join(';'));}});
    const csv={name:'23_Analysis_Race_Monza.csv',mimeType:'text/csv',buffer:Buffer.from(rows.join('\r\n'))};
    await p.setInputFiles('#fileIn',[{name:'altro.csv',mimeType:'text/csv',buffer:Buffer.from('a;b\n1;2')}]);await p.waitForFunction(()=>/non è la tabella/.test(document.querySelector('#toastStack')?.textContent||''));checks++;
    // the real files are called like this, with no track in the name: it is asked, never guessed
    const keep=await p.evaluate(()=>{const k=document.querySelector('#pgKey'),h=k?.innerHTML||'';if(k)k.innerHTML='';return h;});await p.setInputFiles('#fileIn',[{...csv,name:'23_Analysis_Race_Hour 6.CSV'}]);await p.waitForSelector('#mReal:not([hidden])');
    eq(await p.locator('#rtTrk').inputValue(),'');eq(await p.locator('#rtName').inputValue(),'Analysis Race Hour 6');await p.click('#rtSave');ok(await p.locator('#mReal').isVisible());eq(await p.evaluate(()=>LS.get('real',[]).length),0);
    await p.evaluate(h=>{document.querySelector('#mReal').hidden=true;const k=document.querySelector('#pgKey');if(k)k.innerHTML=h;},keep);
    await p.setInputFiles('#fileIn',[csv]);await p.waitForSelector('#mReal:not([hidden])');eq(await p.locator('#rtTrk').inputValue(),'Monza');eq(await p.locator('#rtName').inputValue(),'Analysis Race Monza');await shot(p,'veri-importa');
    await p.fill('#rtName','6 Ore di prova');await p.click('#rtSave');await p.waitForSelector('#rtBox table');
    ok(/^\+1,900 s sul passo \(2,0%\): il tuo 1:37,200, la mediana Hypercar 1:35,300/.test(await p.locator('.rth').innerText()),await p.locator('.rth').innerText());
    eq(await p.locator('#rtBox tbody tr td:first-child').allInnerTexts(),['#50','#8','Tu','#5']);eq(await p.locator('#rtBox tr.rtsm').count(),1);
    ok(/\+1,900 s dal più veloce della gara/.test(await p.locator('#rtBox').innerText()),await p.locator('#rtBox').innerText());ok(!/Inventato/.test(await p.evaluate(()=>JSON.stringify(localStorage)+document.body.innerText)),'nessun nome di pilota');await shot(p,'veri','#rtBox');await shot(p,'veri-pagina');
    await p.selectOption('#rtCls','GT3');eq(await p.locator('#rtBox tbody tr td:first-child').allInnerTexts(),['Tu','#46']);
    await p.reload();await p.waitForFunction(()=>typeof store!=='undefined'&&!document.getElementById('boot')&&document.querySelector('#proNav .pn[data-n="prog"]'));await hush(p);await p.evaluate(()=>{proGo('prog');});await p.waitForSelector('#rtBox table');checks++;
    await p.setViewportSize({width:420,height:900});await p.waitForTimeout(300);await shot(p,'veri-420','#rtBox');await p.setViewportSize({width:1366,height:900});
    await p.click('#rtDel');await p.waitForSelector('#rtBox .rtw');eq(await p.evaluate(()=>LS.get('real',[])),[]);eq(errors,[]);await ctx.close();};

  // ---------- a team on the user's own server (server/): address checked, kept in the code, used by page and bridge ----------
  const team=async()=>{const {ctx,p,errors}=await open('muretto.html'),R='https://de-prova.example.workers.dev',asked=[];let up=true;
    await ctx.route(R+'/**',r=>{asked.push(r.request().url());return up?r.fulfill({contentType:'text/plain',headers:{'access-control-allow-origin':'*'},body:'Data Engineer relay: ok'}):r.abort();});
    await p.route('**/team',r=>r.request().method()==='POST'?r.fulfill({json:{ok:true}}):r.continue());
    await p.addInitScript(R=>{const W=window.WebSocket;window.__ws=[];window.WebSocket=class extends EventTarget{constructor(u,q){super();if(!u.startsWith(R))return new W(u,q);window.__ws.push(u);this.readyState=0;}send(){}close(){}};},R.replace('https','wss'));
    await p.reload();await p.waitForFunction(()=>typeof LIVE!=='undefined'&&document.querySelector('#lvProbe')&&document.querySelector('#v-live').dataset.ok);
    const asks=[];p.on('dialog',d=>{asks.push(d.message());d.dismiss();});const res=()=>p.locator('#lvProbeR').innerText();
    await p.evaluate(()=>{liveNewTeam();document.querySelector('#mLive details').open=true;});ok(await p.locator('#lvRelayBox').isHidden());await p.selectOption('#lvBroker','r');ok(await p.locator('#lvRelayBox').isVisible()&&await p.locator('#lvCustom').isHidden());await shot(p,'squadra','#mLive .mbox');
    for(const bad of ['','http://esempio.it','ftp://a.b','workers']){await p.fill('#lvRelay',bad);await p.click('#lvMake');await p.waitForFunction(()=>/comincia con https/.test(document.querySelector('#lvProbeR').textContent));checks++;await p.evaluate(()=>{document.querySelector('#lvProbeR').textContent='';});}
    eq(asked,[]);up=false;await p.fill('#lvRelay',R);await p.click('#lvMake');await p.waitForFunction(()=>/non risponde il server/.test(document.querySelector('#lvProbeR').textContent));await p.waitForTimeout(100);eq(asks.length,1);ok(await p.locator('#mLive').isVisible(),'non creata');eq(await p.evaluate(()=>LS.get('live:team','')),'');
    up=true;await p.fill('#lvRelay','de-prova.example.workers.dev/');await p.click('#lvProbe');await p.waitForFunction(()=>/risponde da questo PC/.test(document.querySelector('#lvProbeR').textContent));checks++;
    await p.fill('#lvTName','Prova');await p.click('#lvMake');await p.waitForSelector('#mCode:not([hidden])');
    eq(await p.evaluate(()=>{const t=teamParse(LS.get('live:team',''));return [t.r,t.h,t.n,t.wp];}),[R,'de-prova.example.workers.dev','Prova',443]);ok(await p.evaluate(()=>/^DE1-/.test(document.querySelector('#mCode textarea').value)));
    await p.waitForFunction(()=>window.__ws.length);ok(new RegExp('^wss://de-prova\\.example\\.workers\\.dev/ws\\?room=').test(await p.evaluate(()=>window.__ws[0])),await p.evaluate(()=>window.__ws[0]));
    await p.evaluate(()=>{document.querySelectorAll('.modal').forEach(m=>m.hidden=true);liveNewTeam();});eq(await p.evaluate(()=>[document.querySelector('#lvBroker').value,document.querySelector('#lvRelay').value]),['r',R]);
    eq(errors,[]);await ctx.close();};

  // ---------- the bar on top in the Muretto, and the way a track is turned ----------
  const bar=async()=>{const {ctx,p,errors}=await open();await p.waitForFunction(()=>typeof store!=='undefined'&&!document.getElementById('boot')&&typeof proGo==='function');await hush(p);
    const tools=()=>p.evaluate(()=>['.top .psel','#btnFiles','#btnLoad'].map(q=>!!document.querySelector(q)?.checkVisibility()));
    await p.evaluate(()=>proGo('dash'));eq(await tools(),[true,true,true]);await p.evaluate(()=>proGo('live'));await p.waitForSelector('#wsCtx .wlap',{timeout:30000});eq(await tools(),[false,false,false]);
    for(const [w,h] of [[1366,768],[1600,900],[1920,1080]]){await p.setViewportSize({width:w,height:h});await p.waitForTimeout(350);
      const r=await p.evaluate(()=>{const E=[...document.querySelectorAll('#wsCtx span')].filter(e=>e.checkVisibility()),x=document.querySelector('#wsCtx');return {cut:E.filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className+' '+e.textContent.trim()),out:x.scrollWidth-x.clientWidth,seen:E.map(e=>e.className)};});
      await shot(p,'barra-'+w,'header.top');eq(r.cut,[],w+'px');ok(r.out<=1,w+'px: '+r.out);for(const c of ['w0','wcar','wlap','wtime'])ok(r.seen.includes(c),w+'px senza '+c);}
    // the longest names of the game
    for(const w of [1366,1600,1920]){await p.setViewportSize({width:w,height:900});await p.waitForTimeout(200);const r=await p.evaluate(()=>{const I=LIVE.sc.i,me=liveRows(LIVE.sc).find(r=>r.veh===LIVE.focus),keep=I.trk,rows=liveRows;I.trk='Autódromo José Carlos Pace';
        liveRows=sc=>rows(sc).map(r=>r.veh===LIVE.focus?{...r,veh:LIVE.focus}:r);const de=deCar;deCar=()=>({num:'#007',model:'Aston Martin Valkyrie AMR-LMH'});wsCtx();const x=document.querySelector('#wsCtx'),b=x.getBoundingClientRect(),q=c=>x.querySelector(c),t=q('.wtime').getBoundingClientRect();
        const o={full:q('.w0').scrollWidth<=q('.w0').clientWidth+1,time:t.right<=b.right+1&&t.width>40,lap:!!q('.wlap')?.checkVisibility(),car:q('.wcar').getBoundingClientRect().width>90};I.trk=keep;liveRows=rows;deCar=de;wsCtx();return o;});await shot(p,'barra-lunga-'+w,'header.top');
      eq(r,{full:true,time:true,lap:true,car:true},w+'px nomi lunghi');}
    // turned maps: read from where they were kept before 3.8.3, then saved with everything else, so they are in the copies
    eq(await p.evaluate(()=>{localStorage.setItem('map:Prova vecchia',JSON.stringify({rot:2,flip:true}));const old={...getMapView('Prova vecchia')};getMapView('Prova nuova').rot=3;saveMapView('Prova vecchia');saveMapView('Prova nuova');const d=bkData();
      return [old,JSON.parse(d['pitwall:map:Prova vecchia']||'null'),JSON.parse(d['pitwall:map:Prova nuova']||'null'),localStorage.getItem('map:Prova vecchia')];}),[{rot:2,flip:true},{rot:2,flip:true},{rot:3,flip:false},null]);
    eq(errors,[]);await ctx.close();};

  const only=process.env.ONLY,T={gap,ai,real,team,bar};
  await Promise.all(Object.entries(T).filter(([k])=>!only||only.split(',').includes(k)).map(async([k,f])=>{try{await f();}catch(e){e.message=k+': '+e.message;throw e;}}));
  console.log(`OK: ${checks} controlli su distacco dal vivo, ingegnere IA, tempi veri, server della squadra e barra del Muretto`);
}finally{await browser.close();}})().catch(e=>{console.error(e.message,'\n',String(e.stack).split('\n').filter(l=>/smoke_vivo/.test(l)).slice(0,3).join('\n'));process.exit(1);});
