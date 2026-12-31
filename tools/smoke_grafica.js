// The look of every screen, measured in a real browser: node tools/smoke_grafica.js <app url> <fixture.ld> <muretto page file> [file with different laps] [--misura]
// At 1920×1080 and 1366×768, on every page of the menu with its tabs and on every tab of the Muretto:
//   the text sizes are the steps of the scale (--t1…--t7), two typefaces, three corner radii (plus round ones);
//   no text cut by its box (ellipsis or clipping), contrast of at least 4.5 (3 for large text), one filled gold button at most.
// On 1366×768, 1600×900 and 1920×1080, what a person sees without scrolling: at least 300 px of the graphs of Telemetria,
//   not too many controls besides the side menu, and the corner named by Panoramica is the first one of Telemetria (needs a file whose laps differ).
// --misura prints the totals of each page and never fails.
const {chromium}=require('playwright'),fs=require('fs');
const [url,ld,mur,vary]=process.argv.slice(2).filter(a=>!a.startsWith('--')),only=process.argv.includes('--misura'),show=process.argv.find(a=>a.startsWith('--pagina='))?.slice(9);
const measure=()=>{
  const lum=c=>{const f=x=>{x/=255;return x<=.03928?x/12.92:((x+.055)/1.055)**2.4;};return .2126*f(c[0])+.7152*f(c[1])+.0722*f(c[2]);};
  const rgb=s=>{const k=/color\(srgb ([^)]+)\)/.exec(s);if(k){const a=k[1].split(/[ /]+/).filter(Boolean).map(Number);return [a[0]*255,a[1]*255,a[2]*255,a[3]??1];}const m=/rgba?\(([^)]+)\)/.exec(s);if(!m)return null;const a=m[1].split(/[ ,/]+/).filter(Boolean).map(Number);return [a[0],a[1],a[2],a[3]??1];};
  const over=(a,b)=>[0,1,2].map(i=>a[i]*a[3]+b[i]*(1-a[3])).concat(1);
  // the background behind an element: solid colours stacked; a gradient counts as the mean of its stops
  const back=e=>{const st=[];for(let x=e;x;x=x.parentElement){const s=getComputedStyle(x);const g=s.backgroundImage;if(g!=='none'&&/gradient/.test(g)){const cs=[...g.matchAll(/rgba?\([^)]+\)|color\(srgb [^)]+\)/g)].map(m=>rgb(m[0]));if(cs.length)st.push([0,1,2,3].map(i=>cs.reduce((t,c)=>t+c[i],0)/cs.length));}
      else if(/url\(/.test(g))return null;const c=rgb(s.backgroundColor);if(c&&c[3]>0){st.push(c);if(c[3]===1)break;}}let b=[10,9,8,1];while(st.length)b=over(st.pop(),b);return b;};
  // a notice that is appearing or going away is half transparent for a moment: its contrast is not the one to read
  const fading=e=>{for(let x=e;x;x=x.parentElement)if(x.getAnimations().some(a=>a.playState==='running'&&a.effect.getTiming().iterations!==Infinity&&a.effect.getKeyframes().some(k=>'opacity' in k)))return true;return false;};
  const vis=e=>{if(!e.checkVisibility||!e.checkVisibility({opacityProperty:true,visibilityProperty:true}))return false;const r=e.getBoundingClientRect();return r.width>1&&r.height>1;};
  const name=e=>{const p=e.closest('[id]');return (p&&p!==e?'#'+p.id+' ':'')+e.tagName.toLowerCase()+(e.id?'#'+e.id:'')+(typeof e.className==='string'&&e.className?'.'+e.className.trim().split(/\s+/).slice(0,3).join('.'):'')+' «'+(e.textContent||'').trim().replace(/\s+/g,' ').slice(0,38)+'»';};
  const R={size:{},font:{},rad:{},cut:[],low:[],gold:[],h:document.documentElement.scrollHeight},add=(o,k,e)=>{(o[k]=o[k]||{n:0,ex:[]}).n++;if(o[k].ex.length<4)o[k].ex.push(name(e));};
  const probe=document.createElement('i');document.body.append(probe);R.scale=[1,2,3,4,5,6,7].map(i=>{probe.style.fontSize=`var(--t${i})`;return getComputedStyle(probe).fontSize;});probe.remove();
  // tabs and small choices in the title of a panel: all of them in sight, none half covered
  for(const e of document.querySelectorAll('.opb>header :is(.optabs,.opchips,.seg)'))if(vis(e)&&e.scrollWidth>e.clientWidth+1)R.cut.push(name(e));
  for(const e of document.body.querySelectorAll('*')){if(e.closest('svg,.modal[hidden],script,style,canvas,#toast,.toast'))continue;const s=getComputedStyle(e);
    if(s.borderTopLeftRadius!=='0px'&&vis(e)&&(s.borderTopWidth!=='0px'||s.backgroundColor!=='rgba(0, 0, 0, 0)'||s.backgroundImage!=='none')){const r=s.borderTopLeftRadius,b=e.getBoundingClientRect();if(!/%/.test(r)&&parseFloat(r)<Math.min(b.width,b.height)/2-.5)add(R.rad,r,e);}
    if(e.matches('button,a,.btn,label')&&vis(e)&&/gradient/.test(s.backgroundImage)){const c=rgb((s.backgroundImage.match(/rgba?\([^)]+\)|color\(srgb [^)]+\)/)||[''])[0]);if(c&&c[3]>.9&&c[0]>190&&c[0]-c[2]>50&&lum(c)>.4)R.gold.push(name(e));}
    const own=[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())||(e.matches('input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]),select,textarea')&&(e.value||e.placeholder));if(!own||!vis(e))continue;
    if(e.closest('.sr,.vh,[aria-hidden="true"].ghost'))continue;
    add(R.size,parseFloat(s.fontSize).toFixed(1).replace('.0',''),e);add(R.font,s.fontFamily.split(',')[0].replace(/["']/g,''),e);
    // cut: the text needs more room than its box shows
    if(!e.matches('input,textarea,select')){const x=s.overflowX!=='visible'&&e.scrollWidth>e.clientWidth+1&&(s.overflowX==='hidden'||s.overflowX==='clip'),y=(s.overflowY==='hidden'||s.overflowY==='clip')&&e.scrollHeight>e.clientHeight+3&&e.clientHeight>0;if((x||y)&&!e.title&&!e.closest('[title]'))R.cut.push(name(e));}
    const fg=rgb(s.color),bg=fg&&!fading(e)&&back(e);if(fg&&bg){let op=1;for(let x=e;x;x=x.parentElement)op*=+getComputedStyle(x).opacity;const f=over([fg[0],fg[1],fg[2],fg[3]*op],bg),a=lum(f),b=lum(bg),c=(Math.max(a,b)+.05)/(Math.min(a,b)+.05),px=parseFloat(s.fontSize),big=px>=24||(px>=18.6&&+s.fontWeight>=700);
      if(c<(big?3:4.5)-.05&&!e.disabled&&!e.closest(':disabled,[aria-disabled="true"]'))R.low.push(c.toFixed(1)+' '+name(e));}
  }
  return R;};
(async()=>{const b=await chromium.launch(),bad=[],tot={size:new Set(),font:new Set(),rad:new Set()};let n=0;
  const judge=(tag,r)=>{n++;const S=new Set(r.scale.filter(Boolean).map(x=>String(parseFloat(x)))),off=Object.entries(r.size).filter(([k])=>k!=='0'&&!S.has(k));
    for(const k of ['size','font','rad'])Object.keys(r[k]).forEach(x=>tot[k].add(x));
    const P=[];if(off.length)P.push(`misure fuori scala: ${off.map(([k,v])=>`${k}px ×${v.n} (${v.ex[0]})`).join(' · ')}`);
    if(Object.keys(r.font).length>2)P.push('caratteri: '+Object.entries(r.font).map(([k,v])=>`${k} ×${v.n} (${v.ex[0]})`).join(' · '));
    const rr=Object.entries(r.rad).filter(([k])=>!['4px','8px','12px'].includes(k));if(rr.length)P.push('angoli: '+rr.map(([k,v])=>`${k} ×${v.n} (${v.ex[0]})`).join(' · '));
    if(r.cut.length)P.push(`testi tagliati ${r.cut.length}: ${[...new Set(r.cut)].slice(0,8).join(' · ')}`);if(r.low.length)P.push(`contrasto basso ${r.low.length}: ${[...new Set(r.low)].slice(0,8).join(' · ')}`);
    if(r.gold.length>1)P.push(`pulsanti oro pieni ${r.gold.length}: ${[...new Set(r.gold)].slice(0,6).join(' · ')}`);
    if(only)console.log(`${tag}: altezza ${r.h} · misure ${Object.keys(r.size).length} · caratteri ${Object.keys(r.font).length} · angoli ${Object.keys(r.rad).length} · tagliati ${r.cut.length} · contrasto ${r.low.length} · oro ${r.gold.length}`+(show&&tag.includes(show)?'\n   '+P.join('\n   '):''));
    else if(P.length)bad.push(`${tag}\n   ${P.join('\n   ')}`);};
  const app=async(w,h,half)=>{const p=await (await b.newContext({viewport:{width:w,height:h}})).newPage();p.on('pageerror',e=>bad.push('errore: '+e.message));
    await p.addInitScript(()=>{try{localStorage.setItem('pitwall:seenVer',JSON.stringify('9.9.9'));}catch(e){}});await p.goto(url);await p.waitForFunction(()=>typeof store!=='undefined'&&!document.getElementById('boot'));await p.waitForTimeout(600);
    if(!half)judge(`${w} avvio vuoto`,await p.evaluate(measure));
    await p.setInputFiles('#fileIn',[ld]);await p.waitForFunction(()=>lds().some(S=>!S.sample&&S.laps.some(l=>l.complete)));await p.waitForTimeout(1200);
    await p.evaluate(()=>{document.querySelectorAll('.modal').forEach(m=>m.hidden=true);document.querySelectorAll('.toast,#toast').forEach(t=>t.remove());});
    const done=new Set(['prog','tech','bop']); // pages that are a tab of the one before
    const all=(await p.evaluate(()=>[...document.querySelectorAll('#proNav .pn[data-n]')].map(b=>b.dataset.n))).filter(k=>!done.has(k));
    for(const k of all.filter((k,i)=>i%2===half)){
      await p.evaluate(k=>document.querySelector(`#proNav .pn[data-n="${k}"]`).click(),k);await p.waitForTimeout(700);judge(`${w} ${k}`,await p.evaluate(measure));
      // the tabs of the page
      const tabs=done.has(k)?[]:await p.evaluate(()=>[...document.querySelectorAll('.psectabs button,.subtabs button,.sutabs button,#v-lab .labtabs button,.deTabs button')].filter(b=>b.offsetParent&&b.getAttribute('aria-selected')!=='true'&&b.getAttribute('aria-current')!=='true').map((b,i)=>{b.dataset.gt=i;return b.textContent.trim().slice(0,24);}));
      for(let i=0;i<tabs.length&&k!=='live';i++){const t=tabs[i];const ok=await p.evaluate(t=>{const b=[...document.querySelectorAll('.psectabs button,.subtabs button,.sutabs button,#v-lab .labtabs button,.deTabs button')].find(b=>b.offsetParent&&b.textContent.trim().slice(0,24)===t);if(!b)return false;b.click();return true;},t);if(!ok)continue;await p.waitForTimeout(600);judge(`${w} ${k} › ${t}`,await p.evaluate(measure));}}
    await p.close();};
  const wall=async(w,h)=>{const p=await (await b.newContext({viewport:{width:w,height:h}})).newPage();p.on('pageerror',e=>bad.push('errore: '+e.message));const html=fs.readFileSync(mur,'utf8');
    await p.route(url+'muretto.html',r=>r.fulfill({status:200,contentType:'text/html; charset=utf-8',body:html}));await p.addInitScript(()=>{try{localStorage.setItem('pitwall:seenVer',JSON.stringify('9.9.9'));}catch(e){}});
    await p.goto(url+'muretto.html');await p.waitForTimeout(2500);
    for(const s of ['ops','ov','lb','car','str','riv','wx','ev']){await p.evaluate(s=>document.querySelector(`#v-live .lvtabs [data-sub="${s}"]`)?.click(),s);await p.waitForTimeout(1100);judge(`${w} muretto ${s}`,await p.evaluate(measure));}
    await p.close();};
  // the overlay has its own sizes (em, chosen by who streams): here only that every text can be read
  const overlay=async()=>{const p=await (await b.newContext({viewport:{width:1280,height:720}})).newPage();p.on('pageerror',e=>bad.push('errore: '+e.message));await p.goto(url+'#ov');await p.waitForSelector('.ovb .ovr',{timeout:30000});await p.waitForTimeout(1500);
    const r=await p.evaluate(measure);judge('overlay',{...r,size:{},font:{},rad:{},cut:[]});await p.close();};
  const first=()=>{const r=q=>document.querySelector(q)?.getBoundingClientRect(),t=r('#twTr');return {n:[...document.querySelectorAll('button,a,select,input,summary')].filter(e=>{if(e.closest('#proNav')||!e.checkVisibility({opacityProperty:true,visibilityProperty:true}))return false;const b=e.getBoundingClientRect();return b.width>1&&b.height>1&&b.top<innerHeight&&b.bottom>0&&b.left<innerWidth&&b.right>0;}).length,
    graph:t?Math.round(Math.min(t.bottom,innerHeight)-t.top):0,wide:document.documentElement.scrollWidth-innerWidth};};
  const fold=async(w,h)=>{const p=await (await b.newContext({viewport:{width:w,height:h}})).newPage(),say=(t,x)=>{if(only)console.log(`${w} ${t}`);if(x)bad.push(`${w} ${t}`);};p.on('pageerror',e=>bad.push('errore: '+e.message));
    await p.addInitScript(()=>{try{localStorage.setItem('pitwall:seenVer',JSON.stringify('9.9.9'));}catch(e){}});await p.goto(url);await p.waitForFunction(()=>typeof store!=='undefined'&&!document.getElementById('boot'));
    await p.setInputFiles('#fileIn',[vary||ld]);await p.waitForFunction(()=>lds().some(S=>!S.sample&&S.laps.some(l=>l.complete)));await p.waitForTimeout(900);
    await p.evaluate(()=>{document.querySelectorAll('.modal').forEach(m=>m.hidden=true);document.querySelectorAll('.toast,#toast').forEach(t=>t.remove());proGo('dash');});await p.waitForTimeout(500);
    const d=await p.evaluate(()=>{const X=dashLoss(active().S);return {k:X&&X.top?X.top.k:null,dt:X&&X.top?X.top.dt:0,head:document.querySelector('.phero,#pgHead,.pghead')?.textContent||document.querySelector('main')?.textContent||''};});
    if(vary&&d.k===null)say('panoramica: nessuna curva persa con giri diversi',true);
    // the button opens the graphs also when the last tab of Telemetria was another one
    await p.evaluate(k=>{LS.set('pgrp:tel',k===null?'tele':'cmp');if(k===null)proGo('tel');else dashOpen(active().S,k);},d.k);await p.waitForSelector('#twTr');await p.waitForTimeout(700);
    const t=await p.evaluate(first);say(`telemetria: ${t.graph}px di grafici, ${t.n} comandi`,t.graph<300||t.n>35||t.wide>1);
    if(d.k!==null){const T=await p.evaluate(()=>{const e=document.querySelector('#twLoss .twli');return e?+e.dataset.k:null;});say(`curva peggiore: ${d.k} in Panoramica, ${T} in Telemetria`,T!==d.k||!new RegExp('T'+d.k+'\\b').test(d.head));}
    await p.evaluate(()=>{LS.set('live:sub','ops');proGo('live');});await p.waitForSelector('#opDec .dht',{timeout:30000});await p.waitForTimeout(600);const m=await p.evaluate(first);say(`muretto: ${m.n} comandi`,m.n>45||m.wide>1);n+=2;await p.close();};
  await Promise.all([[1920,1080],[1366,768]].flatMap(([w,h])=>[app(w,h,0),app(w,h,1),wall(w,h)]).concat(overlay()));await Promise.all([[1366,768],[1600,900],[1920,1080]].map(([w,h])=>fold(w,h)));await b.close();
  console.log(`misure ${[...tot.size].map(Number).sort((a,b)=>a-b).join(' ')} · caratteri ${[...tot.font].join(', ')} · angoli ${[...tot.rad].join(' ')}`);
  if(bad.length&&!only){console.log(bad.join('\n'));
    // the online log needs a GitHub login, the notes of a check do not: the reason goes there too
    if(process.env.GITHUB_ACTIONS)console.log('::error title=Grafica::'+bad.join('\n').slice(0,3500).replace(/%/g,'%25').replace(/\r/g,'').replace(/\n/g,'%0A'));
    console.log(`Grafica: ${bad.length} schermate da sistemare su ${n}`);process.exit(1);}console.log(`Grafica: ${n} schermate controllate`);})().catch(e=>{console.error(e);process.exit(1);});
