// The 3D car in the corner comparison, end to end: recognition from the file, the shared cursor, A/B, theme, the way back from
// Telemetria, what stays readable without WebGL / heights / models, and the measures of time, memory and buffer traffic.
// python3 tools/make_fixture_ld.py f.ld --car "Ferrari 499P" --vary
// node tools/smoke_vettura.js <bridge URL> <f.ld> [screenshot directory]
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const [url,fixture,screens]=process.argv.slice(2);
if(!url||!fixture)throw new Error('Usage: node tools/smoke_vettura.js <bridge URL> <fixture.ld> [screenshots]');
const version=/const APP_VERSION='([^']+)'/.exec(fs.readFileSync(path.join(__dirname,'../app/ui17.js'),'utf8'))[1];
let checks=0;const ok=(v,m)=>{assert(v,m);checks++;},same=(a,b,m)=>{assert.deepEqual(a,b,m);checks++;};
// counts of the WebGL work, installed before the app: what a replay frame sends to the GPU
const spy=()=>{const P=WebGLRenderingContext.prototype;window.GLN={bufferData:0,bufferSubData:0,drawElements:0,drawArrays:0,createBuffer:0,deleteBuffer:0};
  for(const k in window.GLN){const f=P[k];P[k]=function(...a){window.GLN[k]++;return f.apply(this,a);};}};
(async()=>{
  const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
  const outside=[],errors=[];
  const open=async({width=1920,height=1080,init,go='3'}={})=>{
    const ctx=await browser.newContext({viewport:{width,height}}),p=await ctx.newPage();
    p.on('pageerror',e=>errors.push(e.message));
    await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===new URL(url).origin||/^(blob|data):$/.test(u.protocol))return r.continue();outside.push(u.href);return r.abort();});
    await p.addInitScript(v=>localStorage.setItem('pitwall:seenVer',JSON.stringify(v)),version);
    await p.addInitScript(spy);if(init)await p.addInitScript(init);
    await p.goto(url);await p.waitForFunction(()=>typeof store!=='undefined'&&document.querySelector('#proNav .pn[data-n="tech"]'));
    await p.setInputFiles('#fileIn',fixture);await p.waitForFunction(()=>lds().length>0);
    await p.evaluate(()=>document.querySelectorAll('.modal').forEach(m=>m.hidden=true));
    if(go){await p.evaluate(()=>proGo('lab'));await p.waitForSelector('.labtabs');await p.click(`.labtabs [data-tab="${go}"]`);}
    return {ctx,p};
  };
  const cap=p=>p.evaluate(()=>[document.querySelector('#garType').textContent,document.querySelector('#garFile').textContent]);
  const ready=(p,m)=>p.waitForFunction(m=>CW_LIB[m]?.parts&&GAR.gl?.stage?.cars[m]&&!document.querySelector('#garFile').textContent.includes('Carico'),m);
  const table=p=>p.evaluate(()=>document.querySelector('.garTable').innerText+document.querySelector('.garTyres').innerText);
  const paint=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  // share of the canvas covered by the car, read in the same task as the drawing
  const cover=p=>p.evaluate(()=>{const cv=document.querySelector('#garModel'),gl=GAR.gl.gl;p3Render(GAR,cv,document.querySelector('#garLabels'));const b=new Uint8Array(cv.width*cv.height*4);gl.readPixels(0,0,cv.width,cv.height,gl.RGBA,gl.UNSIGNED_BYTE,b);let n=0;for(let i=0;i<b.length;i+=4)if(b[i+3]>250&&b[i]+b[i+1]+b[i+2]>60)n++;return n/(cv.width*cv.height);});
  const measures={};
  try{
    // ---------- from the Library: one session, two different laps, no duplicates ----------
    {const {ctx,p}=await open({go:null});
      await p.evaluate(()=>proGo('libr'));await p.waitForSelector('#arLaps');
      const lib=await p.evaluate(()=>({rows:document.querySelectorAll('#arList [data-row]').length,laps:lds()[0].laps.filter(l=>l.complete).length,shown:document.querySelectorAll('#arLaps tbody tr').length,d:[...document.querySelectorAll('#arLaps tbody td:nth-last-child(2)')].map(x=>x.textContent)}));
      same(lib.rows,1);same(lib.shown,lib.laps);
      ok(lib.d.every(x=>x==='riferimento'||/^[+−±]\d+,\d{3} s$/.test(x)),'delta senza segno o unità: '+lib.d);
      if(screens){fs.mkdirSync(screens,{recursive:true});await p.screenshot({path:path.join(screens,'libreria.png')});}
      same(await p.evaluate(()=>Object.keys(CW_LIB)),[],'nessun modello letto prima della vista 3D');
      await p.click('#arDetail [data-open="lab"]');await p.waitForSelector('.labchips [data-z]');
      const pair=await p.evaluate(()=>{const D=labData();return D.A.l.i!==D.B.l.i&&D.A.S===D.B.S;});ok(pair,'A e B devono essere due giri diversi della stessa sessione');
      ok((await p.locator('.labchips [data-z] .mono').allTextContents()).every(x=>/^[+−±]\d+,\d{3} s$/.test(x)),'curve senza segno o unità');
      await ctx.close();}

    // ---------- recognition, first display, model by hand, camera, A/B, scale ----------
    const {ctx,p}=await open({go:'0'});
    await p.waitForSelector('.labchips [data-z]');
    measures['prima vista 499P, ms']=await p.evaluate(()=>new Promise(res=>{const t=performance.now();document.querySelector('.labtabs [data-tab="3"]').click();
      const f=()=>GAR.gl?.stage?.cars.f499?requestAnimationFrame(()=>res(Math.round(performance.now()-t))):setTimeout(f,4);f();}));
    await ready(p,'f499');same(await cap(p),['Ferrari 499P','Modello riconosciuto · Dati B · MoTeC']);
    same(await p.evaluate(()=>Object.keys(CW_LIB)),['f499'],'si legge solo la vettura che serve');
    ok(await cover(p)>.06,'vettura non disegnata');
    const d0=await p.evaluate(()=>LAB.d),t0=await table(p);
    for(const v of ['side','front','tail','top','tq']){await p.click(`.garCam [data-cam="${v}"]`);await paint(p);ok(await cover(p)>.03,'vista '+v);}
    await p.selectOption('#garSpec','p992');await ready(p,'p992');same((await cap(p)).join(' | '),'Porsche 911 GT3 R (992) | Anteprima · Dati B · Ferrari 499P · MoTeC');
    await p.selectOption('#garSpec','proto');await ready(p,'proto');same((await cap(p))[0],'Prototipo generico');
    await p.selectOption('#garSpec','auto');await paint(p);same((await cap(p))[0],'Ferrari 499P');
    await p.click('#garScale');await paint(p);same(await p.locator('#garScale').getAttribute('aria-pressed'),'true');
    same(await table(p),t0,'×5, vista e modello non devono cambiare le misure');same(await p.evaluate(()=>LAB.d),d0);
    // the floor line drawn on the car is the plane of the four heights, enlarged only when ×5 is on
    ok(await p.evaluate(()=>{const w=cwWheel('f499','RL'),f=p3Plane(GAR.cur);return Math.abs(p3Floor(GAR.cur,w.x,w.z,GAR)-5*f.RL/1000)<1e-9;}),'piano delle altezze ×5');
    await p.click('#garScale');await p.click('.garChoose [data-car="A"]');await paint(p);
    same((await cap(p))[1],'Modello riconosciuto · Dati A · MoTeC');same(await p.evaluate(()=>[GAR.ink,GAR.refInk,!!GAR.ref]),['--lapB','--lapA',true]);
    await p.click('.garChoose [data-car="B"]');await paint(p);

    // ---------- the cursor is one: arrows, replay, charts and map ----------
    await p.keyboard.press('ArrowRight');await paint(p);same(await p.evaluate(()=>LAB.d),d0+2);
    same(await p.locator('#garDist').textContent(),(d0+2)+' m');same(await p.locator('#labMeter').textContent(),(d0+2)+' m');
    const yaw=await p.evaluate(()=>GAR.yaw);await p.focus('#garModel');await p.keyboard.press('ArrowLeft');await paint(p);
    ok(await p.evaluate(()=>GAR.yaw)!==yaw,'con il fuoco sulla vettura le frecce la ruotano');same(await p.evaluate(()=>LAB.d),d0+2);
    await p.evaluate(()=>document.activeElement.blur());await p.click('.garCam [data-cam="tq"]');
    await p.evaluate(()=>labSetD(labZ().s,true));await paint(p);await p.evaluate(()=>{for(const k in GLN)GLN[k]=0;window.RP={n:0,ms:0,at:[]};const f=p3Render;window.p3Render=p3Render=(...a)=>{const t=performance.now();f(...a);RP.ms+=performance.now()-t;RP.n++;RP.at.push(t);};});
    await p.click('#labPlay');await p.waitForTimeout(2500);const rp=await p.evaluate(()=>{labStop();const a=RP.at,g=a.slice(1).map((t,i)=>t-a[i]).sort((x,y)=>x-y);return {n:RP.n,cpu:RP.ms/RP.n,med:g[g.length>>1],p95:g[Math.floor(g.length*.95)],GLN:{...GLN}};});
    ok(rp.n>5,'il replay non disegna la vettura');same(rp.GLN.bufferData+rp.GLN.bufferSubData+rp.GLN.createBuffer,0,'il replay non deve caricare buffer');
    Object.assign(measures,{'replay, fotogrammi in 2,5 s':rp.n,'replay, ms di CPU per fotogramma':+rp.cpu.toFixed(2),'replay, intervallo mediano ms':+rp.med.toFixed(1),'replay, intervallo p95 ms':+rp.p95.toFixed(1),'disegni per fotogramma':(rp.GLN.drawElements+rp.GLN.drawArrays)/rp.n});

    // ---------- 20 switches: same buffers, same memory ----------
    const cdp=await ctx.newCDPSession(p),heap=async()=>{await cdp.send('HeapProfiler.collectGarbage');return (await cdp.send('Runtime.getHeapUsage')).usedSize/1048576;};
    const s0=await p.evaluate(()=>({b:GLN.createBuffer-GLN.deleteBuffer,bytes:GAR.gl.stage.bytes})),h0=await heap();
    for(let i=0;i<20;i++){await p.selectOption('#garSpec',['p992','f499','proto'][i%3]);await paint(p);}
    const s1=await p.evaluate(()=>({b:GLN.createBuffer-GLN.deleteBuffer,bytes:GAR.gl.stage.bytes})),h1=await heap();same(s1,s0,'20 cambi non devono creare buffer');ok(h1-h0<2,`memoria JS +${(h1-h0).toFixed(1)} MB dopo 20 cambi`);
    Object.assign(measures,{'buffer GPU delle tre vetture, MB':+(s1.bytes/1048576).toFixed(2),'memoria JS prima dei 20 cambi, MB':+h0.toFixed(1),'memoria JS dopo, MB':+h1.toFixed(1)});
    await p.selectOption('#garSpec','auto');await paint(p);

    // ---------- lost and restored context ----------
    await p.evaluate(()=>{window.LC=GAR.gl.gl.getExtension('WEBGL_lose_context');LC.loseContext();});await p.waitForFunction(()=>!GAR.gl&&!document.querySelector('#garEmpty').hidden);checks++;
    same(await table(p),await table(p));await p.evaluate(()=>LC.restoreContext());await p.waitForFunction(()=>GAR.gl?.stage?.cars.f499&&document.querySelector('#garEmpty').hidden);ok(await cover(p)>.06,'vettura dopo il ripristino di WebGL');

    // ---------- full screen ----------
    const small=await p.evaluate(()=>{const c=document.querySelector('#garModel');return [c.width,c.height];});
    await p.click('#labFs');await p.waitForFunction(()=>document.fullscreenElement);await p.waitForTimeout(300);
    const cost=()=>p.evaluate(()=>{const cv=document.querySelector('#garModel'),gl=GAR.gl.gl,px=new Uint8Array(4),t=performance.now();for(let i=0;i<5;i++){GAR.yaw+=.01;p3Render(GAR,cv,document.querySelector('#garLabels'));gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);}return {ms:(performance.now()-t)/5,w:cv.width,h:cv.height};});
    const full=await cost();if(screens)await p.screenshot({path:path.join(screens,'schermo-intero.png')});
    await p.evaluate(()=>document.exitFullscreen());await p.waitForFunction(()=>!document.fullscreenElement);await p.waitForTimeout(300);const win=await cost();
    ok(full.w>small[0],'schermo intero');Object.assign(measures,{'costo di un fotogramma nella pagina, ms':+win.ms.toFixed(1)+` (${win.w}×${win.h})`,'costo a schermo intero, ms':+full.ms.toFixed(1)+` (${full.w}×${full.h})`});

    // ---------- the colour chosen for lap B in Personalizza: the line follows it, the car stays the same; reset brings the gold back ----------
    const ink=()=>p.evaluate(()=>p3Ink().of('--lapA')),gold=await ink();ok(/edc37c|237, ?195, ?124/i.test(gold),'colore del giro B: '+gold);
    await p.evaluate(()=>{const c=document.querySelector('#cA2');c.value='#4fb8ff';c.dispatchEvent(new Event('input',{bubbles:true}));c.dispatchEvent(new Event('change',{bubbles:true}));labDraw();});await paint(p);
    const mine=await ink();ok(mine!==gold,'colore del giro B non aggiornato: '+mine);same((await cap(p))[0],'Ferrari 499P');
    await p.evaluate(()=>document.querySelector('#uiReset').click());await p.evaluate(()=>labDraw());await paint(p);same(await ink(),gold);

    // ---------- back from Telemetria on the same point (inside a corner; from a straight it goes to the nearest one) ----------
    await p.evaluate(()=>proGo('tel'));await p.waitForSelector('#twTrB');
    const want=await p.evaluate(()=>{const i=TW.D.gA.d.findIndex(d=>d>=1501);TW.cur=i;return TW.D.gA.d[i];});await p.click('#twTrB');await p.click('.deJump');await p.waitForSelector('.labchips [data-z]');await paint(p);
    const got=await p.evaluate(()=>LAB.d);ok(Math.abs(got-want)<=2,`Analizza curva: ${want} m in Telemetria, ${got} m nel confronto`);
    if(await p.evaluate(()=>!LAB.garage))await p.click('.labtabs [data-tab="3"]');await p.waitForSelector('#garDist');await paint(p);ok(Math.abs(parseFloat(await p.locator('#garDist').textContent())-want)<=2);

    // ---------- missing heights: the numbers stay, the reason is written ----------
    const miss=await p.evaluate(async()=>{const S=labData().B.S;(S.deadCh||(S.deadCh={}))['Ride Height RR']=true;
      // drawn on the next frame: with software WebGL that can take longer than a fixed pause, so wait for it (5 s at most)
      const e=document.querySelector('#garEmpty'),t=performance.now();labDraw();while(e.hidden&&performance.now()-t<5000)await new Promise(r=>setTimeout(r,10));
      return {ms:Math.round(performance.now()-t),why:document.querySelector('#garEmpty').textContent,vis:!document.querySelector('#garEmpty').hidden,fl:document.querySelector('#garB0').textContent,rr:document.querySelector('#garB3').textContent};});
    ok(miss.vis&&/quattro ruote/.test(miss.why),'motivo delle altezze mancanti '+JSON.stringify(miss));measures['motivo delle altezze mancanti, ms']=miss.ms;ok(/\d/.test(miss.fl)&&miss.rr==='—',JSON.stringify(miss));
    await ctx.close();

    // ---------- without WebGL, without models, with a damaged model ----------
    {const {ctx,p}=await open({init:()=>{const g=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(k,...a){return /webgl/.test(k)?null:g.call(this,k,...a);};}});
      await p.waitForSelector('#garEmpty:not([hidden])');ok(/WebGL non disponibile/.test(await p.locator('#garEmpty').textContent()));ok(/\d/.test(await p.locator('#garA0').textContent()));same((await cap(p))[0],'Ferrari 499P');
      if(screens)await p.screenshot({path:path.join(screens,'senza-webgl.png')});await ctx.close();}
    for(const how of ['assente','rovinato']){const {ctx,p}=await open({go:null});
      await p.evaluate(h=>{const e=document.getElementById('car-f499');if(h==='assente')e.remove();else e.textContent=e.textContent.slice(0,4000);},how);
      await p.evaluate(()=>proGo('lab'));await p.click('.labtabs [data-tab="3"]');await p.waitForFunction(()=>CW_LIB.f499?.fail&&/semplificato/.test(document.querySelector('#garFile')?.textContent||''));
      ok(await cover(p)>.06,'generatore di riserva, asset '+how);if(screens)await p.screenshot({path:path.join(screens,`riserva-${how}.png`)});await ctx.close();}

    // ---------- the three windows of the brief ----------
    for(const [width,height] of [[1366,768],[1920,1080],[3440,1440]]){const {ctx,p}=await open({width,height});await ready(p,'f499');await p.waitForTimeout(150);
      ok(await p.evaluate(()=>{const cv=document.querySelector('#garLabels'),r=cv.getBoundingClientRect(),c=document.querySelector('#garCaption').getBoundingClientRect(),k=cv.width/r.width,x=cv.getContext('2d');
        return x.getImageData(Math.max(0,(c.left-r.left)*k),(c.top-r.top)*k,c.width*k,c.height*k).data.every(v=>!v);}),'linee o etichette sotto la didascalia a '+width);
      const L=await p.evaluate(()=>{const r=q=>document.querySelector(q).getBoundingClientRect(),hit=(a,b)=>a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1,c=r('#garCaption');
        return {over:document.documentElement.scrollWidth-innerWidth,tall:document.documentElement.scrollHeight-innerHeight,zoom:hit(c,r('.garZoom')),cam:hit(r('.garCam'),r('.garSource')),name:document.querySelector('#garType').offsetHeight,small:[...document.querySelectorAll('#v-lab .garage *,#v-lab .garInfo *')].filter(e=>e.offsetParent&&e.textContent.trim()&&parseFloat(getComputedStyle(e).fontSize)<12).length};});
      ok(L.over<=0&&!L.zoom&&!L.cam&&L.name>0&&!L.small,JSON.stringify({width,...L}));
      if(screens)await p.screenshot({path:path.join(screens,`vettura-${width}.png`)});await ctx.close();}
    same(outside,[],'richieste esterne');same(errors,[],'errori della pagina');
    console.log(Object.entries(measures).map(([k,v])=>`  ${k}: ${v}`).join('\n'));
    console.log(`${checks} controlli della vettura 3D superati`);
    if(process.env.GITHUB_ACTIONS)console.log('::notice::Vettura 3D, '+checks+' controlli%0A'+Object.entries(measures).map(([k,v])=>k+': '+v).join('%0A'));
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;
  // on GitHub the reason is also written in the summary of the check, readable without the full log
  if(process.env.GITHUB_ACTIONS)console.log('::error::Vettura 3D: '+String(e.stack||e).slice(0,700).replace(/%/g,'%25').replace(/\r?\n/g,'%0A'));});
