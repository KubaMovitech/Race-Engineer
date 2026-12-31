// ================= THE FRAME: side menu, top bar, session menu =================
// One drawing style: 24 px grid, 1.6 px line, one filled part (class f) that turns gold when the section is open
const PRO_ICONS={
  dash:'<path d="M4.2 18a9 9 0 1 1 15.6 0"/><path d="M5.6 11.4l1.5.6M9 7.2l.8 1.4M15 7.2l-.8 1.4M18.4 11.4l-1.5.6"/><path d="M12 14.6l3-4.4"/><circle class="f" cx="12" cy="15.2" r="1.9"/>',
  tel:'<path d="M3.6 4v16h16.8"/><path d="M6.6 15.4l2.7-6.2 3 4.4 2.7-7.2 2.4 5.7 2.8-2.7"/><circle class="f" cx="15" cy="6.4" r="1.5"/>',
  setb:'<path d="M6 4v4.6M6 13v7M12 4v8.6M12 17v3M18 4v2.6M18 11v9"/><circle class="f" cx="6" cy="10.8" r="2.1"/><circle class="f" cx="12" cy="14.8" r="2.1"/><circle class="f" cx="18" cy="8.8" r="2.1"/>',
  eng:'<path d="M5 13.4v-1.6a7 7 0 0 1 14 0v1.6"/><rect class="f" x="3.6" y="12.8" width="4" height="6" rx="1.6"/><rect class="f" x="16.4" y="12.8" width="4" height="6" rx="1.6"/><path d="M18.4 18.8c0 1.7-1.7 2.4-4.4 2.4"/>',
  coach:'<path d="M4 14.2c0-5 3.7-8.7 8.6-8.7 4.6 0 7.4 3.2 7.4 7.6v3.6a1.8 1.8 0 0 1-1.8 1.8H9.6L4.8 17z"/><path class="f" d="M20 11.2h-6.6a1.9 1.9 0 0 0 0 3.8H20z"/>',
  ses:'<path d="M6 3.6h10.6a1.8 1.8 0 0 1 1.8 1.8v13.2a1.8 1.8 0 0 1-1.8 1.8H6z"/><path d="M8.8 3.6v16.8"/><path d="M11.2 14.6l1.7-2.4 1.5 1.3 1.7-3"/><path class="f" d="M4.6 7h2.8M4.6 12h2.8M4.6 17h2.8"/>',
  bop:'<path d="M12 4v16M5 7.4h14"/><path class="f" d="M5 7.4l-2.6 6.4h5.2zM19 7.4l-2.6 6.4h5.2z"/><path d="M8.6 20h6.8"/>',
  prog:'<path d="M4 20V12M10 20V6M16 20v-9M22 20H2"/>',
  tech:'<path d="M3 18h18"/><path d="M6 18V9l3-3 3 3v9"/><path d="M14 18v-6l3-3 3 3v6"/><path d="M9 6V3M17 9V5"/>',
  live:'<rect x="3.4" y="4.6" width="17.2" height="11" rx="1.8"/><path d="M8.6 20h6.8M12 15.6V20"/><path d="M6.6 8.4h5.6M6.6 11.8h3.8"/><circle class="f" cx="16.6" cy="10.1" r="2"/>'};
// [id, title, subtitle, views, setup tab]
const PRO_NAV=[['dash','Panoramica','Analisi e panoramica',['stint']],
  ['tel','Telemetria','Giri e confronti',['tele','lap','cmp']],
  ['coach','Driver Coach','Guida curva per curva',['coach']],
  ['ses','Diario','Diario delle uscite',['diary']],
  ['prog','Progressi','Stagione e statistiche',['prog']],
  ['eng','Race Engineer','Diagnosi e piano di lavoro',['setup'],'eng'],
  ['tech','Analisi tecnica','Sospensioni, piattaforma, qualità dati',['setup'],'dyn'],
  ['setb','Setup Builder','Setup, confronto e generatore',['setup'],'set'],
  ['bop','BOP','Bilanciamento prestazioni',['bop']],
  ['live','Muretto','Live con la squadra',['live']]];
// the side menu (2.28): eight sections in the order of the work, top to bottom. A section with more than one page shows
// them as a slim row of tabs on top of the page. Every page keeps its own button (data-n), so code that opens a page by
// clicking it keeps working.
const PRO_SEC=[['libr','Libreria','Sessioni e file',['libr']],
  ['dash','Panoramica','Panoramica della sessione',['dash']],
  ['ses','Diario e progressi','Diario e statistiche',['ses','prog']],
  ['tel','Telemetria','Giri, confronti e replay',['tel']],
  ['coach','Driver Coach','Guida curva per curva',['coach']],
  ['eng','Race Engineer','Diagnosi e analisi tecnica',['eng','tech']],
  ['setb','Setup Builder','Setup, confronto e generatore',['setb','bop']],
  ['live','Muretto','Gara live con la squadra',['live']]];
const proSecOf=id=>PRO_SEC.find(s=>s[3].includes(id))||PRO_SEC.find(s=>s[0]==='dash')||PRO_SEC[0];
// open a page by its id (dash, tel, eng, tech, setb, live, libr …)
// the graphs of Telemetria, whatever tab of that section was open last
function teleGo(){LS.set('pgrp:tel','tele');proGo('tel');}
function proGo(id){const b=$(`#proNav .pn[data-n="${id}"]`);if(b)b.click();}
function proNavOf(v){if(v==='setup'){const t=LS.get('su:tab','eng');return t==='eng'?'eng':t==='dyn'?'tech':'setb';}return (PRO_NAV.find(n=>n[3].includes(v))||PRO_NAV[0])[0];}
function proSync(){const v=curView(),id=proNavOf(v);const g=PRO_NAV.find(n=>n[0]===id);
  $$('#proNav .pn[data-n]').forEach(b=>b.setAttribute('aria-current',b.dataset.n===id?'page':'false'));
  const sec=proSecOf(id);$$('#proNav .psec').forEach(e=>{const on=e.dataset.s===sec[0];e.classList.toggle('on',on);e.querySelector('.pmain')?.setAttribute('aria-current',on?'true':'false');});
  // the pages of this section as tabs at the top of the page (shown when the side menu is narrow)
  const st=$('#proSecTabs');if(st){const h=sec[3].length>1?sec[3].map(n=>{const g=PRO_NAV.find(x=>x[0]===n);return g?`<button type="button" class="pst" data-go="${n}" aria-current="${n===id?'page':'false'}">${tr(g[1])}</button>`:'';}).join(''):'';if(st._h!==h){st.innerHTML=h;st._h=h;st.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>proGo(b.dataset.go));}st.hidden=!h;}
  const nav=$('.tabs.subtabs');if(nav){$$('.tabs .tab').forEach(t=>t.hidden=!g[3].includes(t.dataset.view));nav.hidden=g[3].length<2;}
  const su=$('#suTabs');if(su){su.hidden=id==='eng'||id==='tech';su.querySelectorAll('button').forEach(b=>b.hidden=b.dataset.t==='eng'||b.dataset.t==='dyn');}
  document.documentElement.dataset.pnav=id;if(typeof pgHead==='function')pgHead();}
// first in the top bar, after the logo when the logo is there (Muretto page)
function topFirst(el){const b=$('.top-in .brand');if(b)b.after(el);else $('.top-in').prepend(el);}
function proBuild(){if($('#proNav'))return;
  const side=document.createElement('aside');side.id='proNav';side.setAttribute('aria-label',tr('Sezioni'));
  const page=id=>{const n=PRO_NAV.find(x=>x[0]===id);return n?`<button type="button" class="pn psb" data-n="${id}"><span><b>${tr(n[1])}</b></span></button>`:'';};
  const icon=PRO_ICONS;
  side.innerHTML=`<nav>${PRO_SEC.map(([s,t,d,ids])=>`<div class="psec" data-s="${s}">${[["libr","Sessioni"],["lab","Analisi"],["eng","Vettura"],["live","Squadra"]].map(([key,title])=>key===s?`<div class="deGroup">${title}</div>`:"").join("")}<button type="button" class="pn pmain" data-s="${s}" aria-label="${esc(t)}"><svg viewBox="0 0 24 24" aria-hidden="true">${icon[s]||''}</svg><span><b>${tr(t)}</b><small>${tr(d)}</small></span></button>
      <div class="psub" hidden>${ids.map(page).join('')}</div></div>`).join('')}</nav><div class="pfoot"></div>`;
  $('header.top').after(side);
  // 3.3: the menu takes the whole height and carries the logo; the Muretto page has no menu and keeps it in the top bar
  const brand=$('.top-in .brand');if(brand&&!window.MURETTO_PAGE)side.prepend(brand);
  // a section opens on the page used last in it
  side.querySelectorAll('.pmain').forEach(b=>b.onclick=()=>{const S=PRO_SEC.find(x=>x[0]===b.dataset.s);const last=LS.get('psec:'+S[0],S[3][0]);proGo(S[3].includes(last)?last:S[3][0]);});
  side.querySelectorAll('.pn[data-n]').forEach(b=>b.onclick=()=>{const g=PRO_NAV.find(n=>n[0]===b.dataset.n);LS.set('psec:'+proSecOf(g[0])[0],g[0]);
    if(g[4]){const cur=LS.get('su:tab','eng');if(g[4]==='eng'||g[4]==='dyn')LS.set('su:tab',g[4]);else if(cur==='eng'||cur==='dyn')LS.set('su:tab','set');}
    const last=LS.get('pgrp:'+g[0],g[3][0]);showView(g[3].includes(last)?last:g[3][0]);if(g[4]&&typeof suTabsApply==='function')suTabsApply();proSync();window.scrollTo({top:0});});
  // the second row of tabs goes on top of the page
  const sub=$('.tabs.subtabs');if(sub)$('main').prepend(sub);
  if(!$('#proSecTabs')){const t=document.createElement('nav');t.id='proSecTabs';t.className='psectabs';t.setAttribute('aria-label',tr('Pagine della sezione'));t.hidden=true;$('main').prepend(t);}
  // the session menu shows track, car and date in plain words; the menu of the system opens over it
  const g=$('#gSess');if(g&&!$('.top .psel')){const w=document.createElement('label');w.className='psel';w.innerHTML='<span class="sesl" aria-hidden="true"></span>';topFirst(w);w.append(g);}
  const st=document.createElement('div');st.id='proSync';st.className='psync';$('.hdr-tools').append(st);
  const lb=$('#btnLoad');if(lb)lb.textContent=tr('Importa');}
const proCarOf=S=>(S.merged?.d?.car||S.meta?.car||S.meta?.carTwin||'').trim()||tr('Auto non indicata');
const proTrackOf=S=>(S.meta?.venue||'').trim()||tr('Pista');
// the two filters only narrow the session menu; the session you pick is the same as before
function proFilter(pick){const g=$('#gSess'),c=$('#proCar'),t=$('#proTrack');if(!g||!c||!t)return;const L=lds();
  const cars=[...new Set(L.map(proCarOf))].sort(),tracks=[...new Set(L.filter(S=>!c.value||proCarOf(S)===c.value).map(proTrackOf))].sort();
  const keep=(sel,list,want)=>{sel.innerHTML=`<option value="">${tr(sel===c?'Tutte le auto':'Tutte le piste')}</option>`+list.map(x=>`<option>${esc(x)}</option>`).join('');sel.value=list.includes(want)?want:'';};
  keep(c,cars,LS.get('pro:car',''));keep(t,tracks,LS.get('pro:track',''));
  const ok=o=>{if(o.value.startsWith('xml:')||!o.value)return !c.value&&!t.value;const S=byId(o.value);return !S||(!c.value||proCarOf(S)===c.value)&&(!t.value||proTrackOf(S)===t.value);};
  [...g.options].forEach(o=>o.hidden=!ok(o));
  if(pick&&g.selectedOptions[0]?.hidden){const f=[...g.options].find(o=>!o.hidden);if(f){g.value=f.value;g.onchange&&g.onchange();}}sesLabel();}
// what the session menu shows closed: the track, then the car and the date
function sesLabel(){const el=$('.psel .sesl'),g=$('#gSess');if(!el||!g)return;const o=g.selectedOptions[0],S=o&&byId(o.value);
  const h=S&&!S.sample?`<b>${esc(proTrackOf(S))}</b> ${esc([archiveCar(proCarOf(S)),`${(S.meta?.date||'').slice(0,5)} ${(S.meta?.time||'').slice(0,5)}`.trim()].filter(Boolean).join(', '))}`:`<b>${esc(o?.textContent.trim()||tr('Nessuna sessione'))}</b>`;
  if(el.dataset.k!==h){el.dataset.k=h;el.innerHTML=h;}}
// the link to the bridge: collegato, being made (spinner) or lost. Checked every second, redrawn only when it changes,
// so the spinner keeps turning
function proSyncChip(){const el=$('#proSync');if(!el)return;const br=isBridgeHost();const st=br&&typeof LIVE!=='undefined'?LIVE.status?.local:'';const on=st==='on',wait=st==='connecting';
  const last=typeof LDSYNC!=='undefined'&&LDSYNC.last?new Date(LDSYNC.last):null;
  const cls='psync '+(on?'on':wait?'wait':br?'off':'file');const t=tr(on?'Collegato':wait?'Collego…':br?'Bridge non risponde':'Solo file');
  el.title=last?`${tr('Ultimo controllo della cartella di LMU')}: ${last.toTimeString().slice(0,5)}`:tr(br?'Telemetria dalla cartella di LMU':'Carica i file a mano');
  if(el.dataset.k===cls+t)return;el.dataset.k=cls+t;el.className=cls;el.innerHTML=`<b>${wait?spinHTML():'<i></i>'}${t}</b>`;}

// ---------- pace, reference and quality of the data, for every page ----------
// how much the numbers can be trusted, said in words with the reasons (no made-up percentage)
function dataQuality(S){const L=S.laps.filter(l=>l.complete&&l.type==='lanciato');const valid=L.filter(l=>!l.invalid).length;const c=S.cond||{};
  let lv=valid>=5?2:valid>=2?1:0;const why=[`${valid} ${valid===1?tr('giro lanciato valido'):tr('giri lanciati validi')}`];
  const tr_=c.track&&Number.isFinite(c.track.max-c.track.min)?c.track.max-c.track.min:0;
  if(tr_>4){lv=Math.max(0,lv-1);why.push(`${tr('pista cambiata di')} ${fx(tr_,0)} °C`);}else if(c.track)why.push(tr('pista stabile'));
  if(c.wet&&c.wet.max>0&&c.wet.min!=null&&c.wet.max-c.wet.min>0.1){lv=Math.max(0,lv-1);why.push(tr('asciutto e bagnato mischiati'));}
  why.push(S.merged?tr('giri non validi ufficiali dal .xml'):S.ch['Last Laptime']?tr('giri non validi secondo il gioco'):tr('senza .xml: giri non validi non segnalati'));
  return {lv,label:tr(['Bassa','Media','Alta'][lv]),why};}
// pace: median of the good flying laps (valid, within 107% of the best); one lap = that lap
function proPace(S){const b=S.best;if(!b)return null;let L=S.laps.filter(l=>l.complete&&l.type==='lanciato'&&!l.invalid&&l.time<=b.time*1.07);if(!L.length)L=[b];return {t:median(L.map(l=>l.time)),n:L.length};}
// the lap to measure against: a reference from «Riferimenti», else your fastest other session here with this car, else your best lap
function proRef(S){const v=S.meta?.venue,car=proCarOf(S);const O=lds().filter(x=>x!==S&&!x.sample&&x.best&&x.meta?.venue===v);
  const R=O.filter(x=>LS.get('ref:'+x.id,false)).sort((a,b)=>a.best.time-b.best.time)[0];if(R)return {t:R.best.time,k:'ref',name:R.label||R.id};
  const M=O.filter(x=>proCarOf(x)===car).sort((a,b)=>a.best.time-b.best.time)[0];if(M&&M.best.time<(S.best?.time??Infinity))return {t:M.best.time,k:'pb',name:M.label||M.id};
  return S.best?{t:S.best.time,k:'best'}:null;}
// with a session open the welcome box is not shown: its Report and Debrief buttons move beside the title (head.js)
function proStrip(){const h=$('#hero');if(!h||!active()?.S)return;h.classList.add('pstrip');h.replaceChildren(...h.querySelectorAll('#btnReport,#btnDebrief'));}
(function(){const rh=renderHero;window.renderHero=renderHero=function(){const h=$('#hero');h&&h.classList.remove('pstrip');rh();try{proStrip();wsCtx();if(typeof pgHead==='function')pgHead();}catch(e){console.error(e);}};})();
(function(){const sv=showView;window.showView=showView=function(v){sv(v);const id=proNavOf(v);LS.set('pgrp:'+id,v);proSync();};})();
(function(){const fs=fillSelects;window.fillSelects=fillSelects=function(){fs();try{proFilter(false);}catch(e){}};})();
(function(){const sa=window.suTabsApply;if(typeof sa==='function')window.suTabsApply=suTabsApply=function(){sa();proSync();};})();
// the store sets addedAt only on new files: mark the session that arrives while the app is open
(function(){const af=window.addFile;if(typeof af==='function')window.addFile=addFile=async function(...a){const it=await af(...a);try{if(it&&it.kind==='ld'&&!it.addedAt)it.addedAt=Date.now();}catch(e){}return it;};})();

// text size: the «Densità» of Personalizza (compact / normal / large) also scales the Pro layout; 2.10 kept it apart in «dens»
function proDens(){const u=LS.get('ui',{});const old=LS.get('dens',null);if(old&&!u.density){u.density=old==='compatta'?'compact':old==='comoda'?'large':'normal';LS.set('ui',u);}if(old)LS.set('dens',null);
  const d={compact:'compatta',large:'comoda'}[LS.get('ui',{}).density];if(d)document.documentElement.dataset.dens=d;else delete document.documentElement.dataset.dens;
}
(function(){const au=window.applyUI;if(typeof au==='function')window.applyUI=applyUI=function(){au();proDens();};})();
function proApply(){proBuild();proSync();proSyncChip();proFilter(false);proDens();
  const n=$('#proNav');if(n)n.hidden=false;
  // 2.28: the pages of the section are a slim row of tabs on top of the page, next to the views of the page
  const st=$('#proSecTabs');if(st&&!$('main').contains(st))$('main').prepend(st);const sub=$('.tabs.subtabs');if(sub&&!$('main').contains(sub))$('main').prepend(sub);
  wsChrome();}
// ---------- workstation frame (2.28): collapsible side menu, fullscreen, context of the open session in the top bar ----------
function wsMini(on){document.documentElement.classList.toggle('navmini',on);LS.set('nav:mini',on);const b=$('#wsMini');if(b){b.setAttribute('aria-expanded',String(!on));b.title=tr(on?'Apri il menu':'Riduci il menu');b.setAttribute('aria-label',b.title);}}
function wsFullSync(){const b=$('#wsFull');if(b)b.setAttribute('aria-pressed',String(!!document.fullscreenElement));}
function wsChrome(){const nav=$('#proNav');
  if(nav&&!$('#wsMini')){const b=document.createElement('button');b.type='button';b.id='wsMini';b.className='wsmini';
    b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.6" y="4.6" width="16.8" height="14.8" rx="2"/><path d="M9 4.6v14.8M15.6 9.4L13 12l2.6 2.6"/></svg>';b.onclick=()=>wsMini(!document.documentElement.classList.contains('navmini'));b.insertAdjacentHTML('beforeend',`<span>${tr('Riduci menu')}</span>`);nav.append(b);}
  if(nav)nav.querySelectorAll('.pmain').forEach(b=>{if(!b.title)b.title=b.querySelector('b')?.textContent.trim()||'';});
  wsMini(LS.get('nav:mini',false)===true);
  const tools=$('.hdr-tools');
  if(tools&&!$('#wsCtx')){const c=document.createElement('div');c.id='wsCtx';c.className='wsctx';c.setAttribute('aria-live','polite');topFirst(c);}
  if(tools&&!$('#wsFull')&&document.documentElement.requestFullscreen){const b=document.createElement('button');b.type='button';b.id='wsFull';b.className='btn dark icon';
    b.title=tr('Schermo intero');b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed','false');
    b.onclick=()=>{try{document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();}catch(e){}};
    tools.append(b);document.addEventListener('fullscreenchange',wsFullSync);}
  topMenu();wsCtx();}
// ---------- one kind of menu: a button that opens a panel over the page (native popover: Esc and a click outside close it) ----------
function popMenu(b,p){const at=()=>{const r=b.getBoundingClientRect(),w=p.offsetWidth;p.style.left=Math.max(8,Math.min(r.right-w,innerWidth-w-8))+'px';p.style.top=Math.max(8,Math.min(r.bottom+6,innerHeight-p.offsetHeight-8))+'px';};
  p.classList.add('pop');b.setAttribute('aria-expanded','false');b.setAttribute('aria-controls',p.id);
  if(p.showPopover){p.popover='auto';b.popoverTargetElement=p;p.addEventListener('beforetoggle',e=>{if(e.newState==='open')p.style.opacity=0;});p.addEventListener('toggle',e=>{const o=e.newState==='open';b.setAttribute('aria-expanded',String(o));if(o)at();p.style.opacity='';});}
  else{p.hidden=true;const set=o=>{p.hidden=!o;b.setAttribute('aria-expanded',String(o));if(o)at();};b.addEventListener('click',()=>set(p.hidden));document.addEventListener('pointerdown',e=>{if(!p.hidden&&!p.contains(e.target)&&!b.contains(e.target))set(false);});p.hidePopover=()=>set(false);}
  // a command closes the menu, a choice (select, checkbox, a button marked data-stay) leaves it open
  p.addEventListener('click',e=>{const x=e.target.closest('button');if(x&&!('stay' in x.dataset))p.hidePopover();});return p;}
const DOTS='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01"/></svg>';
// «⋯» in the top bar: what is used now and then
function topMenu(){const tools=$('.hdr-tools');if(!tools||$('#topMore'))return;const b=document.createElement('button');b.type='button';b.id='topMore';b.className='btn icon more';b.title=tr('Altro');b.setAttribute('aria-label',b.title);b.innerHTML=DOTS;
  const p=document.createElement('div');p.id='topMenu';p.innerHTML=`<div class="popf"><label class="f">${tr('Auto')}<select id="proCar"></select></label><label class="f">${tr('Pista')}<select id="proTrack"></select></label></div>`;
  const say=(q,t)=>{const e=$(q);if(e){e.className='popi';if(t)e.textContent=t;p.append(e);}return e;};
  const f=say('#btnFiles');if(f)f.innerHTML=`${tr('File aperti')} <span id="nFiles">${$('#nFiles')?.textContent||0}</span>`;say('#btnSync');say('#proInvite');say('#wsFull',tr('Schermo intero'));say('#btnSettings',tr('Personalizza'));say('#verChip');
  const sy=$('#proSync');sy?sy.before(b):tools.append(b);document.body.append(p);popMenu(b,p);
  $('#proCar').onchange=$('#proTrack').onchange=()=>{LS.set('pro:car',$('#proCar').value);LS.set('pro:track',$('#proTrack').value);proFilter(true);};
  if(typeof updRender==='function')updRender();proFilter(false);}
// the context bar (2.29): in the Muretto, track · session, our car, air and track temperature, lap and time left of the
// live race; elsewhere car · track · session of the open session. «Dati simulati» when the bridge runs in demo mode.
const WS_SUN='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
const WS_CLK='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6M12 2v3"/></svg>';
// «Cadillac V-Series.R #35 · Team» → number and model, as the context bar and the hero show them
function deCar(v){const m=/#\s*(\d+)/.exec(v||'');return {num:m?'#'+m[1]:'',model:String(v||'').replace(/#\s*\d+/,'').split('·')[0].trim()};}
function wsCtx(){const el=$('#wsCtx');if(!el)return;let h='';
  const live=window.MURETTO_PAGE||(typeof curView==='function'&&curView()==='live');const sc=typeof LIVE!=='undefined'?LIVE.sc:null;
  if(live&&sc&&sc.i){const I=sc.i;const me=typeof liveRows==='function'?liveRows(sc).find(r=>r.veh===LIVE.focus):null;const car=me?deCar(me.veh):null;
    h=`<span class="w0"><b>${esc(I.trk||tr('Pista'))}</b> <small>${esc(SESN(I.ses))}</small></span>${car?`<span class="wcar"><b>${esc(car.num)}</b> ${esc(car.model)}</span>`:''}
      <span class="wsp"></span><span class="wwx">${WS_SUN}${tr('Aria')} <b>${fx(I.air,0)}°</b> ${tr('Asfalto')} <b>${fx(I.tt,0)}°</b></span>${me?`<span class="wlap">${tr('Giro')} <b>${me.laps+1}</b></span>`:''}<span class="wtime">${WS_CLK}<b>${hms(I.rem)}</b></span>`;}
  if(el.dataset.k!==h){el.dataset.k=h;el.innerHTML=h;}
  const dm=$('#wsDemo');if(dm)dm.hidden=!live;sesLabel();}
// the bridge says whether it runs on simulated data
setTimeout(()=>{if(!/^https?:/.test(location.protocol))return;fetch('/status',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(j=>{if(!j||!j.demo)return;
  document.documentElement.dataset.demo='1';const t=$('.top-in');if(t&&!$('#wsDemo')){const d=document.createElement('span');d.id='wsDemo';d.className='wsdemo';d.textContent=tr('Dati simulati');(t.querySelector('.hdr-tools')||t).before(d);}}).catch(()=>{});},0);
// the decision of the desk: its state, one sentence, why; beside it the numbers it rests on
function deHero(o){const n=String(o.t||'').replace(/<[^>]+>/g,'').length,k=(o.kpi||[]).filter(Boolean).map(x=>`<div class="dhk${x.cls?' '+x.cls:''}"${x.title?` title="${esc(x.title)}"`:''}><b>${x.v}${x.u?` <small>${x.u}</small>`:''}</b><span>${x.l}</span></div>`).join('');
  return `<div class="dhero${o.lvl?' '+o.lvl:''}"><i class="phk ${o.lvl||''}"></i><div class="dhl"><b class="dht${n>32?' long':''}">${o.t||''}</b>${o.eb||o.sub?`<small class="dhs">${o.eb?`<span class="dhe">${o.eb}</span> `:''}${o.sub||''}</small>`:''}</div><div class="dhr">${k}</div></div>`;}
setTimeout(()=>{proApply();renderHero();setInterval(()=>{proSyncChip();wsCtx();},1000);},0);

// ---------- Personalizza: the row where later files add their switches (live on/off, invite) ----------
setTimeout(()=>{const h=$('#mSettings .mbox>.panel-h');if(h&&!$('#mSettings .lookrow'))h.insertAdjacentHTML('afterend','<div class="lookrow"></div>');},0);

// ---------- team logo (Personalizza): in Pro it sits at the bottom of the side menu, where there is room for it ----------
(function(){const al=window.applyTeamLogo;if(typeof al!=='function')return;window.applyTeamLogo=applyTeamLogo=function(){al();const nav=$('#proNav');if(!nav)return;const u=LS.get('teamLogo','');let w=$('#proLogo');
  if(!u){w&&w.remove();return;}if(!w){w=document.createElement('div');w.id='proLogo';w.innerHTML='<img alt="">';nav.querySelector('.pfoot')?.before(w);}w.querySelector('img').src=u;};
  setTimeout(()=>applyTeamLogo(),0);})();

// ---------- data states: an empty value says «manca» in its own style, not a grey dash that looks like a number ----------
function proMissing(root){(root||document).querySelectorAll('.view:not(#v-live) .kpi .v,.pcw b,.pcb b').forEach(e=>{if(e.children.length)return;const t=e.textContent.trim();if(t==='—'||t==='-'||t==='–'){e.innerHTML=`<span class="dmiss" title="${esc(tr('Il dato non c\'è in questi file'))}">${tr('manca')}</span>`;}});}
setTimeout(()=>{const m=$('main');if(!m)return;let q=0;new MutationObserver(()=>{if(q)return;q=requestAnimationFrame(()=>{q=0;proMissing(m);});}).observe(m,{childList:true,subtree:true});proMissing(m);},0);
