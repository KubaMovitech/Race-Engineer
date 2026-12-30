// ================= APP: base =================
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fmtLap=s=>Number.isFinite(s)&&s>0?`${Math.floor(s/60)}:${(s%60).toFixed(3).padStart(6,'0').replace('.',',')}`:'—';
const fx=(v,d=1,u='')=>Number.isFinite(v)?numIt(v,d)+(u?' '+u:''):'—';
const fsign=(v,d=3)=>Number.isFinite(v)?(v>0?'+':'')+numIt(v,d):'—';
const WL={FL:'Ant. sx',FR:'Ant. dx',RL:'Post. sx',RR:'Post. dx'};
const COLS4=()=>[tok('lapA'),tok('lapB'),tok('good'),tok('warn')];
// toasts stack one above the other; the same text twice in a row shows once
let toastLast='',toastAt=0;
function toast(m){const now=Date.now();if(m===toastLast&&now-toastAt<1500)return;toastLast=m;toastAt=now;
  let s=$('#toastStack');if(!s){s=document.createElement('div');s.id='toastStack';s.setAttribute('role','status');s.setAttribute('aria-live','polite');document.body.appendChild(s);}
  const t=document.createElement('div');t.className='toast';t.textContent=m;s.appendChild(t);while(s.children.length>3)s.firstChild.remove();setTimeout(()=>t.remove(),3400);}
const LS={get(k,d){try{const v=rawGet('pitwall:'+k);return v==null?d:JSON.parse(v);}catch(e){return d;}},// n counts the changes: backup.js copies them to the PC
  n:0,set(k,v){try{const j=JSON.stringify(v);if(rawGet('pitwall:'+k)!==j){rawSet('pitwall:'+k,j);this.n++;}return true;}catch(e){saveFail(tr('Lo spazio del browser è pieno: l\'ultima modifica non è salvata. Togli qualche telemetria dai file.'));return false;}}};
// a message that stays until it is closed: something was not saved, or needs a choice. The same text is shown once.
function stickyToast(text,label,go){let s=$('#toastStack');if(!s){toast(text);s=$('#toastStack');s.lastChild.remove();}
  if([...s.children].some(x=>x.dataset.sticky===text))return;const t=document.createElement('div');t.className='toast sticky';t.dataset.sticky=text;t.innerHTML=`<span>${esc(text)}</span>${label?`<button type="button" class="btn" data-go>${esc(label)}</button>`:''}<button type="button" class="btn" data-x>${tr('Chiudi')}</button>`;
  t.querySelector('[data-x]').onclick=()=>t.remove();if(label)t.querySelector('[data-go]').onclick=()=>{t.remove();go();};s.appendChild(t);}
function saveFail(text){try{stickyToast(text);}catch(e){console.warn(text);}}

const store={items:[]};
const CFG_DEF={pmin:'',pmax:'',iomin:3,iomax:12,bmax:'',rh:3,tmin:75,tmax:95};
let _cfg=null;function cfg(){if(!_cfg)_cfg={...CFG_DEF,...LS.get('cfg',{})};return _cfg;}
function saveCfg(){LS.set('cfg',_cfg);}
const num=v=>v===''||v==null?NaN:+v;

// ---------- local library (IndexedDB, only in this browser; with the program the telemetries are not here but on the PC: depot.js)
const IDB={db:null,
  open(){return new Promise(res=>{try{const r=indexedDB.open('pitwall',1);r.onupgradeneeded=()=>r.result.createObjectStore('files',{keyPath:'name'});r.onsuccess=()=>{this.db=r.result;res(true);};r.onerror=()=>res(false);}catch(e){res(false);}});},
  tx(m){return this.db.transaction('files',m).objectStore('files');},
  all(){return new Promise(res=>{if(!this.db)return res([]);try{const r=this.tx('readonly').getAll();r.onsuccess=()=>res(r.result||[]);r.onerror=()=>res([]);}catch(e){res([]);}});},
  // true when the file is really on disk: the space can run out while it is written
  put(o){if(teleHere(o.name))return teleKeep(o).then(()=>{this.drop(o.name);return true;},e=>{saveFail(`${tr('File aperto ma non salvato')}: ${o.name}. ${e.message}`);return false;});
    delete o.from;return new Promise(res=>{const no=e=>{saveFail(`${tr('File aperto ma non salvato')}: ${o.name}. ${/quota/i.test(e?.name||'')?tr('Lo spazio del browser è pieno: togli qualche telemetria.'):tr('Alla prossima apertura andrà ricaricato.')}`);res(false);};
    if(!this.db)return no();try{const t=this.db.transaction('files','readwrite');t.oncomplete=()=>res(true);t.onabort=()=>no(t.error);t.objectStore('files').put(o);}catch(e){no(e);}});},
  del(n){SAVED.names.delete(n);teleDrop(n);this.drop(n);},
  drop(n){return new Promise(res=>{if(!this.db)return res();try{const t=this.db.transaction('files','readwrite');t.oncomplete=t.onabort=()=>res();t.objectStore('files').delete(n);}catch(e){res();}});},
  async names(){return [...new Set([...Object.keys(teleRefs()),...await this.copies()])];},
  copies(){return new Promise(res=>{if(!this.db)return res([]);try{const r=this.tx('readonly').getAllKeys();r.onsuccess=()=>res(r.result||[]);r.onerror=()=>res([]);}catch(e){res([]);}});},
  // {name,buf,added}; without buf, why says what is wrong
  async get(n){const r=teleRefs()[n];if(!r)return this.copy(n);try{return {name:n,buf:await teleRead(n),added:r.added};}catch(e){return {name:n,why:e instanceof TypeError?tr('Data Engineer è chiuso'):e.message};}},
  copy(n){return new Promise(res=>{if(!this.db)return res(null);try{const r=this.tx('readonly').get(n);r.onsuccess=()=>res(r.result||null);r.onerror=()=>res(null);}catch(e){res(null);}});}
};
// ---------- the files kept in this browser ----------
// A telemetry takes time and memory. At the start only the session in use is opened before the app shows; the others open
// after, one at a time while the page is idle, up to SAVED_OPEN telemetries. The rest stay closed: the Libreria lists them
// from what was written down the last time they were open ('files:meta') and opens them on request.
const SAVED={names:new Set(),left:0},SAVED_OPEN=10,isTele=n=>/\.(ld|duckdb)(\.gz)?$/i.test(n);
// names: every saved file · meta: what is known of them · want: ids of the sessions in use · refs: ids of the references
function savedPlan(names,meta,want=[],refs=[]){const has=new Set(names),first=[],add=(L,n)=>{if(has.has(n)&&!first.includes(n)&&!L.includes(n))L.push(n);};
  const age=n=>meta[n]?meta[n].added||0:Infinity,tele=names.filter(isTele).sort((a,b)=>refs.includes('ld:'+b)-refs.includes('ld:'+a)||age(b)-age(a));
  for(const id of want){const n=String(id||'').replace(/^(ld|xml):/,'').replace(/\|\d+$/,'');add(first,n);}
  if(!first.some(isTele)&&tele.length)add(first,tele[0]);
  for(const n of [...first])for(const w of meta[n]?.with||[])add(first,w);
  const rest=[];names.filter(n=>!isTele(n)).forEach(n=>add(rest,n));let k=first.filter(isTele).length;const closed=[];
  // a file never opened by this version is read once, to know what it is; the two recordings of a run open together
  for(const n of tele){if(first.includes(n)||rest.includes(n))continue;const g=[n,...(meta[n]?.with||[]).filter(w=>isTele(w)&&has.has(w)&&!first.includes(w)&&!rest.includes(w))];
    if(meta[n]&&k+g.length>SAVED_OPEN)continue;g.forEach(x=>add(rest,x));k+=g.length;}
  tele.forEach(n=>{if(!first.includes(n)&&!rest.includes(n))closed.push(n);});return {first,rest,closed};}
// what the lists need of a file that stays closed
function savedNote(){const old=LS.get('files:meta',{}),m={};for(const n of SAVED.names){if(old[n])m[n]=old[n];}
  for(const S of store.items)if(S.kind==='ld'&&!S.sample&&SAVED.names.has(S.file)){const x=S.meta,o=srcOf(S),L=S.laps.filter(l=>l.complete);
    m[S.file]={date:x.date,time:x.time,driver:x.driver,car:x.car,venue:x.venue,s:S.size,laps:L.length,...(S.best?{best:+S.best.time.toFixed(3)}:{}),added:S.addedAt||old[S.file]?.added||0,
      with:[o?(o.P===S?o.D:o.P).file:'',(S.merged||(o?.P.merged))?.R.file||''].filter(n=>n&&SAVED.names.has(n))};}
  if(JSON.stringify(m)!==JSON.stringify(old))LS.set('files:meta',m);}
const savedClosed=()=>{const m=LS.get('files:meta',{}),R=teleRefs();return [...SAVED.names].filter(n=>isTele(n)&&m[n]&&!byId('ld:'+n)).map(n=>({...m[n],p:n,saved:true,gone:teleGone(R[n])}));};
const savedIdle=()=>new Promise(r=>window.requestIdleCallback?requestIdleCallback(()=>r(),{timeout:600}):setTimeout(r,40));
async function savedOpen(name){const f=await IDB.get(name);if(!f?.buf)throw new Error(f?.why||tr('il file non è più nel browser: caricalo di nuovo'));const it=await addFile(name,f.buf);it.addedAt=f.added;return it;}
async function gunzip(buf){const ds=new DecompressionStream('gzip');return await new Response(new Blob([buf]).stream().pipeThrough(ds)).arrayBuffer();}
function extOf(n){const m=n.toLowerCase().match(/\.(ld|duckdb|xml|svm)(\.gz)?$/);return m?m[1]:null;}

async function addFile(name,buf,{persist=false,sample=false,from}={}){
  const orig=buf; // saved as it came: a .gz stays compressed, so it opens again next time
  if(/\.gz$/i.test(name))buf=await gunzip(buf);
  const ext=extOf(name);let item;
  if(ext==='ld'){item=buildSession(parseLD(buf),name);item.label=sessLabel(item);}
  // LMU's own telemetry database: read into the same channels as the .ld (duck.js), then the same session
  else if(ext==='duckdb'&&typeof parseDuck==='function'){item=buildSession(await parseDuck(buf),name);item.label=sessLabel(item);}
  else if(ext==='xml'){item=parseResultsXML(new TextDecoder().decode(buf),name);item.label=`${item.venue} · risultati ${item.time.slice(0,10)}`;}
  else if(ext==='svm'){item=parseSVM(svmText(buf),name);item.label=name.replace(/\.svm$/i,'');}
  else throw new Error('Formato non supportato: usa .ld, .duckdb, .xml o .svm');
  item.sample=sample;item.file=name;item.size=orig.byteLength;
  // a saved file that the user opened in the meantime (the app was starting) stays as it is, with its sums done
  const old=store.items.findIndex(x=>x.id===item.id);if(old>=0&&!persist&&!sample&&!store.items[old].sample)return store.items[old];
  // A re-import may reuse the filename. Never reuse a match referencing an earlier recording.
  if(typeof SRC!=='undefined')for(const [k,r] of SRC.m)if(r.P.id===item.id||r.D.id===item.id)SRC.m.delete(k);
  if(old>=0)store.items.splice(old,1,item);else store.items.push(item);
  if(persist){item.addedAt=Date.now();SAVED.names.add(name);IDB.put({name,buf:orig,added:item.addedAt,from});}
  return item;
}
function sessLabel(S){const m=S.meta;return `${m.venue||'Pista'}${m.car?' · '+m.car:''} · ${m.date?m.date.slice(0,5):''} ${m.time?m.time.slice(0,5):''}`.trim();}
const lds=()=>store.items.filter(x=>x.kind==='ld'&&!x.dupOf),   // 2.33: a file joined to another (srcmatch.js) is counted once
      xmls=()=>store.items.filter(x=>x.kind==='xml'),svms=()=>store.items.filter(x=>x.kind==='svm');
const byId=id=>store.items.find(x=>x.id===id);
function relink(){if(typeof srcLink==='function')srcLink();lds().forEach(S=>{mergeResults(S,xmls());});if(typeof srcOf==='function')savedNote();}
const active=()=>{const v=$('#gSess').value;if(!v)return null;if(v.startsWith('xml:')){const [id,si]=v.split('|');return {xml:byId(id),si:+si};}return {S:byId(v)};};

// ---------- the files panel: three groups, what each one is for, where LMU saves them ----------
const LIB_KINDS=[
  ['ld','Telemetria','.ld · .duckdb','Giri, tracce, mappa, Coach e Confronto. Un file per sessione: MoTeC (.ld) o il formato di LMU (.duckdb).','Le Mans Ultimate\\LOG (MoTeC) · UserData\\Telemetry (.duckdb)'],
  ['xml','Risultati','.xml','Tempi ufficiali, energia virtuale e tempi di tutti i piloti. Si unisce da solo alla telemetria della stessa sessione.','Le Mans Ultimate\\UserData\\Log\\Results'],
  ['svm','Setup','.svm','Per la scheda Setup: leggerlo, confrontarlo, chiedere consigli.','Le Mans Ultimate\\UserData\\player\\Settings\\<pista>']];
const mb=n=>n>0?(n/1048576>=1?fx(n/1048576,1)+' MB':Math.max(1,Math.round(n/1024))+' KB'):'';
function libRemove(list){const set=new Set(list);store.items=store.items.filter(x=>!set.has(x));list.forEach(it=>{if(!it.sample)IDB.del(it.file);});relink();refreshAll();}
function renderLib(){
  const closed=savedClosed();const el=$('#lib');$('#nFiles').textContent=store.items.filter(x=>!x.sample).length+closed.length;const cur=$('#gSess')?.value||'';
  const card=([k,title,ext,what,where])=>{const its=store.items.filter(x=>x.kind===k).sort((a,b)=>(a.sample?1:0)-(b.sample?1:0));
    const row=it=>{const on=k==='ld'?it.id===cur:k==='xml'?cur.startsWith(it.id+'|')||lds().some(S=>S.merged?.R===it&&S.id===cur):false;
      const tw=k==='ld'&&typeof srcOf==='function'?srcOf(it):null;const info=k==='ld'?(it.dupOf&&tw?`${tr('stessa sessione di')} ${esc(tw.P.label)} · ${tr('i giri contano una volta')}`:`${(tw?it.src.pairs.length+' '+tr('giri unici')+' · MoTeC + DuckDB':it.laps.filter(l=>l.complete).length+' '+tr('giri'))}${it.merged?' · '+tr('con risultati'):''}`):k==='xml'?(lds().some(S=>S.merged?.R===it)?tr('unito alla telemetria'):tr('solo risultati')):'';
      return `<div class="lbrow${on?' on':''}" data-id="${esc(it.id)}"><div class="lbn"><b title="${esc(it.file)}">${esc(it.label)}</b><small>${[info,mb(it.size),it.sample?tr('esempio'):''].filter(Boolean).join(' · ')}</small></div>
        ${tw&&!it.dupOf?`<button type="button" class="btn" data-a="split" title="${esc(tr('Torna a due sessioni distinte'))}">${tr('Separa')}</button>`:''}${k!=='svm'&&!it.dupOf?`<button type="button" class="btn" data-a="open">${tr('Apri')}</button>`:''}${k==='ld'?`<button type="button" class="btn${isRef(it)?' on':''}" data-a="ref" title="${esc(tr('Giro di riferimento nel Coach'))}">${isRef(it)?'★':'☆'}</button>`:''}<button type="button" class="btn" data-a="del" aria-label="${esc(tr('Rimuovi'))}">×</button></div>`;};
    return `<div class="lbcard" data-k="${k}"><div class="lbh"><b>${tr(title)}</b><span class="mono">${ext} · ${its.length+(k==='ld'?closed.length:0)}</span></div><p class="muted small">${tr(what)}</p>
      <div class="lblist">${its.map(row).join('')+(k==='ld'?closed.map(f=>`<div class="lbrow" data-saved="${esc(f.p)}"><div class="lbn"><b title="${esc(f.p)}">${esc([f.venue,f.car,(f.date||'').slice(0,5)+' '+(f.time||'').slice(0,5)].filter(x=>x&&x.trim()).join(' · '))}</b><small>${f.gone?`<span style="color:var(--warn)">${tr('non è più sul PC')}</span>`:tr('chiusa')} · ${f.laps} ${tr('giri')} · ${mb(f.s)}</small></div>${f.gone?'':`<button type="button" class="btn" data-a="open">${tr('Apri')}</button>`}<button type="button" class="btn" data-a="del" aria-label="${esc(tr('Rimuovi'))}">×</button></div>`).join(''):'')||`<div class="muted small">${tr('Nessun file')}</div>`}</div><p class="small" style="color:var(--faint)">${tr('In LMU di solito in')}: <span class="mono">${esc(where)}</span></p></div>`;};
  const samples=store.items.filter(x=>x.sample);
  el.innerHTML=`<div class="lbtop"><button type="button" class="btn primary" data-a="add">${tr('Aggiungi file')}</button><span class="muted small">${tr('oppure trascinali qui (.ld · .duckdb · .xml · .svm, anche più insieme)')}</span><span class="sp"></span>
      ${samples.length?`<button type="button" class="btn" data-a="nosamples">${tr('Togli gli esempi')}</button>`:''}${store.items.some(x=>!x.sample)?`<button type="button" class="btn" data-a="clear">${tr('Togli tutti i miei file')}</button>`:''}</div>
    ${closed.length?`<p class="muted small">${tr('All\'avvio si riaprono le ultime')} ${SAVED_OPEN} ${tr('telemetrie. Le altre restano salvate e chiuse: si aprono da qui o dalla Libreria.')}</p>`:''}
    <div class="lbgrid">${LIB_KINDS.map(card).join('')}</div>
    <p class="muted small" style="margin:6px 0 0">${tr(DEPOT.on?'Le telemetrie si leggono dalle cartelle di LMU: se le cancelli da lì non si riaprono più. Quelle che importi da altrove e i riferimenti ★ li tiene Data Engineer.':'I file restano solo in questo browser.')} ${tr('Progressi, tempo di sosta per pista e passo sul bagnato si salvano a parte: restano anche se togli i file.')}</p>`;
  el.querySelector('[data-a="add"]').onclick=()=>$('#fileIn').click();
  const ns=el.querySelector('[data-a="nosamples"]');if(ns)ns.onclick=()=>libRemove(samples);
  const cl=el.querySelector('[data-a="clear"]');if(cl)cl.onclick=()=>{if(confirm(tr('Togliere tutti i file caricati? Progressi e dati imparati restano.'))){savedClosed().forEach(f=>IDB.del(f.p));libRemove(store.items.filter(x=>!x.sample));}};
  el.querySelectorAll('[data-saved]').forEach(r=>{const n=r.dataset.saved;r.querySelector('[data-a="del"]').onclick=()=>{IDB.del(n);savedNote();renderLib();};
    const op=r.querySelector('[data-a="open"]');if(op)op.onclick=e=>withBusy(e.currentTarget,async()=>{try{const it=await savedOpen(n);relink();const v=it.dupOf||it.id;$('#gSess').dataset.want=v;LS.set('sess',v);refreshAll();}catch(x){toast(n+': '+x.message);}});});
  el.querySelectorAll('.lbrow[data-id]').forEach(r=>{const it=byId(r.dataset.id);if(!it)return;
    r.querySelectorAll('button').forEach(b=>b.onclick=()=>{const a=b.dataset.a;
      if(a==='del')libRemove([it]);
      else if(a==='split'){const o=srcOf(it);if(o&&confirm(tr('Separare MoTeC e DuckDB? Torneranno due sessioni distinte.'))){srcSet(o.P,o.D,'split');relink();refreshAll();}}
      else if(a==='ref'){LS.set('ref:'+it.id,!isRef(it));if(isRef(it))teleStar(it.file);$('#coRef').dataset.sess='';renderLib();if(curView()==='coach')RENDER.coach();}
      else if(a==='open'){const v=it.kind==='ld'?it.id:(lds().find(S=>S.merged?.R===it)?.id||it.id+'|0');$('#gSess').value=v;LS.set('sess',v);renderHero();RENDER[curView()]();renderLib();}});});
}
async function handleFiles(files){
  for(const f of files){try{if(/\.duckdb(\.gz)?$/i.test(f.name))toast(`Apro ${f.name}…`);const it=await addFile(f.name,await f.arrayBuffer(),{persist:true,from:f.from});toast('Caricato: '+it.label);if(it.kind==='ld'){$('#gSess').dataset.want=it.id;if(typeof ARCH!=='undefined')ARCH.key='';}if(it.kind==='xml'){relink();if(!lds().some(S=>S.merged?.R===it))$('#gSess').dataset.want=it.id+'|0';}}catch(e){console.error(e);toast(`${f.name}: ${e.message}`);}}
  relink();learnPitLoss();lds().forEach(S=>{try{recordHistory(S);}catch(e){}});refreshAll();
  // later, one at a time: what these runs say about the normal balance of their car (engine.js) and their record for the live gap (dlive.js)
  (async()=>{for(const S of lds()){if(S.cal)continue;S.cal='wait';await savedIdle();try{if(typeof enRecord==='function'&&enRecord(S))lds().forEach(o=>o.cache.delete('en:base'));}catch(e){console.error(e);}try{dlFromSession(S);}catch(e){console.error(e);}S.cal='done';}})();
}

// ---------- tabs + selects
const RENDER={};
function showView(v){$$('.tab').forEach(t=>t.setAttribute('aria-selected',t.dataset.view===v));$$('.view').forEach(s=>s.hidden=s.id!=='v-'+v);LS.set('tab',v);renderHero();RENDER[v]&&RENDER[v]();}
function curView(){return $('.tab[aria-selected="true"]').dataset.view;}
function refreshAll(){renderLib();fillSelects();renderHero();RENDER[curView()]();}
function opt(sel,items,keep=true){const prev=keep?sel.value:null;sel.innerHTML=items.map(([v,l])=>`<option value="${esc(v)}">${esc(l)}</option>`).join('');if(prev&&items.some(i=>i[0]===prev))sel.value=prev;}
function lapOptions(S){const b=S.best;return S.laps.map(l=>[String(l.i),`Giro ${l.num} · ${l.complete||l.start?fmtLap(l.time):'parziale'}${l.invalid?' · NON VALIDO':''} · ${l.type}${b&&l===b?' ★':''}`]);}
function defaultLap(S){return S.best?S.best.i:(S.laps.find(l=>l.complete)||S.laps[0]).i;}
function fillSelects(){
  const L=lds().map(s=>[s.id,s.label]);
  const merged=new Set(lds().map(S=>S.merged?.R.id).filter(Boolean));
  const X=xmls().flatMap(x=>x.sessions.map((s,i)=>[x.id+'|'+i,`${x.venue} · ${s.name} (solo risultati${merged.has(x.id)?', già unito':''})`]));
  const g=$('#gSess');
  const want=byId(g.dataset.want||g.value);
  if(want?.dupOf)g.dataset.want=want.dupOf;
  opt(g,[...L,...X]);
  if(g.dataset.want&&[...g.options].some(o=>o.value===g.dataset.want)){g.value=g.dataset.want;delete g.dataset.want;}
  for(const id of ['#cmpSessA','#cmpSessB'])opt($(id),L);
  $('#coRef').dataset.sess='';$('#coLap').dataset.sess='';
  opt($('#suFile'),[['','— nessun file setup —'],...svms().map(s=>[s.id,s.label])]);
  if(!$('#suFile').value&&svms().length)$('#suFile').value=svms()[0].id;
}

// ---------- hero with track conditions
function renderHero(){
  const h=$('#hero'),a=active();
  if(!a){h.innerHTML=`<div><div class="ey">Nessuna sessione</div><h1>Carica una sessione</h1><div class="meta">Importa una telemetria <b>MoTeC</b> o <b>DuckDB</b>. Se hai entrambe le registrazioni, aprile insieme. Puoi aggiungere i risultati XML e il setup SVM anche dopo.</div></div>`;return;}
  if(a.xml){const R=a.xml,s=R.sessions[a.si];h.innerHTML=`<div><div class="ey">Risultati ufficiali · ${esc(s.name)}</div><h1>${esc(R.venue)}</h1><div class="meta">${[R.event,R.time,'senza telemetria: niente condizioni pista, tracce o setup'].filter(x=>x&&String(x).trim()).map(esc).join(' · ')}</div></div><div class="cond"><button class="btn primary" type="button" id="btnReport">Report</button></div>`;$('#btnReport').onclick=openReport;return;}
  const S=a.S,m=S.meta,c=S.cond,fl=S.laps.filter(l=>l.complete).length;
  const rng=(r,d=1,u='°C')=>!r?'—':Math.abs(r.max-r.min)<0.2?fx(r.avg,d)+u:`${fx(r.start,d)}→${fx(r.end,d)}${u}`;
  const chips=[['Aria',rng(c.air)],['Pista',rng(c.track)],['Meteo',c.label,c.state],c.wet&&c.wet.max>0?['Bagnato',fx(c.wet.max*100,0)+'%','wet']:null,c.cloud?['Nuvole',fx(c.cloud.avg*100,0)+'%']:null,c.wind?['Vento',fx(c.wind.avg,1)+' m/s']:null].filter(Boolean);
  const mg=S.merged?`<span class="badge">● Risultati ufficiali uniti · ${S.merged.hits} giri</span>`:`<span class="badge off">Senza .xml: niente giri invalidi ufficiali né energia virtuale</span>`;
  h.innerHTML=`<div><div class="ey">${m.fmt==='duckdb'?'Telemetria LMU':'Telemetria MoTeC'} · ${esc(m.date)} ${esc(m.time.slice(0,5))}</div><h1>${esc(m.venue||'Pista')}</h1><div class="meta">${esc(m.car||S.merged?.d.car||'Auto non indicata')} · ${esc((m.driver||'').replace(/#\d+$/,''))} · ${fl} giri completi · ${fx(S.trackLen,0)} m &nbsp;${mg}</div></div>
  <div class="cond"><button class="btn primary" type="button" id="btnReport" style="align-self:center">Report</button>${chips.map(([k,v,cl])=>`<div class="cchip ${cl||''}"><span>${k}</span><b>${esc(v)}</b></div>`).join('')}</div>`;
  $('#btnReport').onclick=openReport;
}

// ---------- chart toolbar
function buildToolbar(el,chart,{channels,key,onChange,expandPanel}){
  const on=LS.get('ch:'+key,channels.filter(c=>c.def!==false).map(c=>c.id));
  const size=LS.get('size:'+key,1);chart.scale=size;
  el.innerHTML=`<button class="btn icon" data-a="out" title="Riduci zoom">−</button><button class="btn icon" data-a="in" title="Aumenta zoom">+</button><button class="btn icon" data-a="l" title="Scorri indietro">◀</button><button class="btn icon" data-a="r" title="Scorri avanti">▶</button><button class="btn" data-a="reset">Giro intero</button><span class="sep"></span>
    <span class="seg" role="group" aria-label="Altezza grafici">${[[0.8,'S'],[1,'M'],[1.35,'L'],[1.8,'XL']].map(([v,l])=>`<button type="button" data-s="${v}" aria-pressed="${v===size}">${l}</button>`).join('')}</span>
    <button class="btn" data-a="exp">Espandi</button><span class="sep"></span>
    ${channels.map(c=>`<button type="button" class="tog" data-c="${c.id}" aria-pressed="${on.includes(c.id)}">${c.label}</button>`).join('')}`;
  el.querySelectorAll('[data-a]').forEach(b=>b.onclick=()=>{const a=b.dataset.a;if(a==='in')chart.zoomIn();if(a==='out')chart.zoomOut();if(a==='l')chart.pan(-0.5);if(a==='r')chart.pan(0.5);if(a==='reset')chart.reset();
    if(a==='exp'){const p=expandPanel;const ex=!p.classList.contains('expanded');p.classList.toggle('expanded',ex);document.body.classList.toggle('has-expanded',ex);b.textContent=ex?'Chiudi':'Espandi';chart.draw();}});
  el.querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>{chart.scale=+b.dataset.s;LS.set('size:'+key,chart.scale);el.querySelectorAll('[data-s]').forEach(x=>x.setAttribute('aria-pressed',x===b));chart.draw();});
  el.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>{const p=b.getAttribute('aria-pressed')!=='true';b.setAttribute('aria-pressed',p);LS.set('ch:'+key,[...el.querySelectorAll('[data-c][aria-pressed="true"]')].map(x=>x.dataset.c));onChange();});
  return ()=>[...el.querySelectorAll('[data-c][aria-pressed="true"]')].map(x=>x.dataset.c);
}
document.addEventListener('keydown',e=>{if(e.key==='Escape'){const p=$('.panel.expanded');if(p){p.classList.remove('expanded');document.body.classList.remove('has-expanded');p.querySelector('[data-a="exp"]').textContent='Espandi';}}});

// ================= SESSION / STINT =================
RENDER.stint=()=>{
  const a=active(),body=$('#stBody');
  if(!a){body.innerHTML='<div class="panel empty">Carica una telemetria .ld (e se vuoi il .xml dei risultati della stessa sessione).</div>';return;}
  if(a.xml)stintXML(a.xml,a.xml.sessions[a.si],body);else stintLD(a.S,body);
};
function stintXML(R,sess,body){
  const di=myDriverIdx(R,sess);const D=sess.drivers[di],laps=D.laps;
  if(!laps.length){body.innerHTML=(sess.drivers.length>1?driverPicker(R,sess,di):'')+'<div class="panel empty">Questo pilota non ha giri registrati in questa sessione</div>';if(sess.drivers.length>1){body.insertAdjacentHTML('beforeend',paceHTML(sess,D));wirePace(sess,D);$('#xDrv').onchange=e=>{LS.set('xmldrv:'+R.id+'|'+sess.name,e.target.value);RENDER.stint();};}return;}
  const A=stintAnalysis(laps);
  const wearAvg=mean(W.map(w=>A.wear[w])),wearMax=Math.max(...W.map(w=>A.wear[w]).filter(Number.isFinite));
  const lapsFuel=1/A.fuelPerLap,lapsVE=1/A.vePerLap;
  const lim=[['carburante',lapsFuel],['energia virtuale',lapsVE]].filter(x=>Number.isFinite(x[1])&&x[1]>0).sort((a,b)=>a[1]-b[1])[0];
  const bS=k=>Math.min(...laps.filter(x=>!x.invalid&&Number.isFinite(x[k])).map(x=>x[k]));
  const hasF=laps.some(l=>Number.isFinite(l.fuel)),hasT=laps.some(l=>Number.isFinite(l.tw.FL));
  body.innerHTML=`
  <div class="panel"><p class="muted small" style="margin:0 0 10px">${esc(D.car)} (${esc(D.cls)}) · ${esc(D.name.replace(/#\d+$/,''))} · ${laps.length} giri${D.aids?' · aiuti: '+esc(D.aids.replace('PlayerControl,','')):''}</p>
  <div class="kpis">
    <div class="kpi"><div class="l">Posizione</div><div class="v">${Number.isFinite(D.cpos)?'P'+D.cpos:Number.isFinite(D.pos)?'P'+D.pos:'—'}</div><div class="s">${Number.isFinite(D.pos)?'P'+D.pos+' assoluto':''}${D.stops?' · '+D.stops+(D.stops===1?' sosta':' soste'):''}</div></div>
    <div class="kpi hl"><div class="l">Miglior giro</div><div class="v">${fmtLap(A.best)}</div></div>
    <div class="kpi"><div class="l">Passo medio · ${A.paceLaps.length} giri</div><div class="v">${fmtLap(A.avg)}</div><div class="s">σ ${fx(A.sd,3)} s</div></div>
    <div class="kpi xadv"><div class="l">Carburante / giro</div><div class="v">${fx(A.fuelPerLap*100,1)} %</div><div class="s">≈ ${fx(lapsFuel,1)} giri col pieno</div></div>
    <div class="kpi xadv"><div class="l">Energia virtuale / giro</div><div class="v">${fx(A.vePerLap*100,1)} %</div><div class="s">≈ ${fx(lapsVE,1)} giri al 100%</div></div>
    <div class="kpi xadv"><div class="l">Usura / giro</div><div class="v">${fx(wearAvg*100,2)} %</div><div class="s">peggiore ${fx(wearMax*100,2)} %</div></div>
    <div class="kpi"><div class="l">Autonomia</div><div class="v txt">${lim?'≈ '+fx(lim[1],1)+' giri':'—'}</div><div class="s">${lim?'limitata da '+lim[0]:''}</div></div>
  </div></div>
  ${xmlStripHTML(D)}${eventsSummaryHTML(D,sess)}
  <div class="panel xlaps${LS.get('xml:full',false)?' xfull':''}"><div class="panel-h"><h3>Giri</h3><label class="chk"><input type="checkbox" id="xFull"${LS.get('xml:full',false)?' checked':''}> consumi, usura e velocità</label></div><div class="tw"><table><thead><tr><th>Giro</th><th class="l">Tipo</th><th>Tempo</th><th>S1</th><th>S2</th><th>S3</th><th class="xadv">Vel. max</th><th>Pos</th>${hasF?'<th class="xadv">Carb. usato</th><th class="xadv">Carb.</th><th class="xadv">VE usata</th><th class="xadv">VE</th>':''}${hasT?W.map(w=>`<th class="xadv">${w}</th>`).join(''):''}<th class="l">Note</th></tr></thead><tbody>
  ${A.stints.map((s,si)=>`${si?`<tr class="sep"><td colspan="20">Stint ${si+1} · ${s.laps[0].kind==='uscita garage'||(A.stints[si-1]?.laps.slice(-1)[0]?.kind==='rientro garage')?'dopo rientro in garage':A.stints[si-1]?.laps.slice(-1)[0]?.pit?'dopo la sosta ai box':'dopo rifornimento / reset / cambio gomme'}</td></tr>`:''}${s.laps.map(l=>{
    const t=Number.isFinite(l.time)?l.time:l.estTime;const sv=k=>Number.isFinite(l[k])?`<span${l[k]===bS(k)?' style="color:var(--best)"':''}>${numIt(l[k],3)}</span>`:'—';
    return `<tr class="${l.best?'best':''} ${l.invalid?'inv':''} ${l.kind!=='lanciato'&&l.kind!=='partenza'?'out':''}"><td>${l.num}</td><td class="l">${kindBadge(l.kind)}</td><td class="lt"${l.noTime?` title="${esc(l.noTime)}"`:''}>${Number.isFinite(l.time)?fmtLap(t):Number.isFinite(t)?(l.invalid?fmtLap(t):`<span class="muted" style="font-style:italic">≈${fmtLap(t)}</span>`):'—'}</td><td>${sv('s1')}</td><td>${sv('s2')}</td><td>${sv('s3')}</td><td class="xadv">${l.top>0?fx(l.top,1):'—'}</td><td>${Number.isFinite(l.pos)?l.pos:'—'}</td>${hasF?`<td class="xadv">${l.fuelUsed>0?fx(l.fuelUsed*100,1)+'%':'—'}</td><td class="xadv">${fx(l.fuel*100,1)}%</td><td class="xadv">${l.veUsed>0?fx(l.veUsed*100,1)+'%':'—'}</td><td class="xadv">${fx(l.ve*100,1)}%</td>`:''}${hasT?W.map(w=>`<td class="xadv">${fx(l.tw[w]*100,1)}</td>`).join(''):''}<td class="l">${l.best?'<span class="tag best">best</span>':''}${evTags(l)}${l.noTime&&!l.invalid&&l.kind==='lanciato'?` <span class="muted small">${esc(l.noTime)}</span>`:''}</td></tr>`;}).join('')}`).join('')}
  </tbody></table></div><details class="xinfo"><summary>ⓘ Giri senza tempo</summary><p class="muted small">Per i giri invalidati il gioco scrive «--.----»: il tempo è ricostruito dall'inizio del giro successivo (in rosso). In corsivo «≈» i giri senza tempo per altri motivi; «—» uscite, box e giri interrotti. I tempi ricostruiti non entrano nelle medie.</p></details></div>`;
  const xf=$('#xFull');if(xf)xf.onchange=()=>{LS.set('xml:full',xf.checked);xf.closest('.xlaps').classList.toggle('xfull',xf.checked);$$('#stBody .kpi.xadv').forEach(k=>k.hidden=!xf.checked);};
  $$('#stBody .kpi.xadv').forEach(k=>k.hidden=!LS.get('xml:full',false));
  if(sess.drivers.length>1){body.insertAdjacentHTML('afterbegin',driverPicker(R,sess,di));body.insertAdjacentHTML('beforeend',rivalsHTML(sess,D));drawRivals(sess,D);body.insertAdjacentHTML('beforeend',paceHTML(sess,D));wirePace(sess,D);$('#xDrv').onchange=e=>{LS.set('xmldrv:'+R.id+'|'+sess.name,e.target.value);RENDER.stint();};}
}

// ================= LAP =================
let lapChart,lapMap,lapCur={},lapChannels;
const LAP_CH=[{id:'speed',label:'Velocità'},{id:'delta',label:'Delta vs best'},{id:'ped',label:'Gas/freno'},{id:'gear',label:'Marcia'},{id:'steer',label:'Sterzo'},{id:'rpm',label:'Giri motore'},{id:'g',label:'Forze G'},{id:'slip',label:'Slittamento ruote',def:false},{id:'rh',label:'Altezze',def:false},{id:'bt',label:'Temp. freni',def:false}];
RENDER.lap=()=>{
  const a=active(),S=a?.S;
  if(!S){$('#lapHead').innerHTML='<div class="kpi"><div class="empty">Scegli una telemetria .ld in alto</div></div>';return;}
  const sel=$('#lapSel');if(sel.dataset.sess!==S.id){opt(sel,lapOptions(S),false);sel.value=String(defaultLap(S));sel.dataset.sess=S.id;}
  drawLap(S,S.laps[+sel.value]);
};
function sectorTimes(g){const cs=g.get('Current Sector');if(!cs)return [];const out=[];let st=0,prev=cs[0];for(let i=1;i<g.n;i++){if(cs[i]!==prev){out.push(g.t[i]-st);st=g.t[i];prev=cs[i];}}out.push(g.t[g.n-1]-st);return out.length>=2&&out.length<=4?out:[];}
function sectorMarks(g){const cs=g.get('Current Sector');const m=[];if(!cs)return m;let prev=cs[0],k=1;for(let i=1;i<g.n;i++){if(cs[i]!==prev){k++;m.push({x:g.d[i],label:'S'+k});prev=cs[i];}}return m;}
function slipSeries(g,wheels){const sp=g.get('Ground Speed');const R={};wheels.forEach(w=>R[w]=wheelRadius(g,w));return wheels.map(w=>{const ws=g.get('Wheel Rot Speed '+w);if(!ws)return null;const o=new Float32Array(g.n);for(let i=0;i<g.n;i++){const v=sp[i]/3.6;o[i]=v>8?Math.max(-60,Math.min(60,(Math.abs(ws[i])*R[w]-v)/v*100)):NaN;}return o;});}
function drawLap(S,lap){
  const g=lapGrid(S,lap,2),v=g.get('Ground Speed'),th=g.get('Throttle Pos'),br=g.get('Brake Pos');
  const corners=detectCorners(g);lapCur={S,lap,g,corners};
  const secs=lap.s&&lap.s.every(Number.isFinite)?lap.s:sectorTimes(g),stt=lapStats(S,lap);
  const full=th?[...th].filter(x=>x>=98).length/g.n:NaN,brk=br?[...br].filter(x=>x>5).length/g.n:NaN;
  let gch=0;const ge=g.get('Gear');if(ge)for(let i=1;i<g.n;i++)if(ge[i]!==ge[i-1])gch++;
  const lc=lapConditions(S,lap);
  $('#lapHead').innerHTML=`
    <div class="kpi ${lap.invalid?'inv':'hl'}"><div class="l">Giro ${lap.num} · ${lap.type}${lap.invalid?' · non valido':''}</div><div class="v">${lap.complete?fmtLap(lap.time):'parziale'}</div><div class="s">${S.best&&lap!==S.best&&lap.complete?fsign(lap.time-S.best.time,3)+' s dal best':S.best===lap?'miglior giro della sessione':''}</div></div>
    ${secs.map((s,i)=>`<div class="kpi"><div class="l">Settore ${i+1}</div><div class="v">${fx(s,3)}</div></div>`).join('')}
    <div class="kpi"><div class="l">Velocità max / min</div><div class="v">${fx(pct(v,1),0)} / ${fx(pct(v,0),0)}</div><div class="s">km/h</div></div>
    <div class="kpi"><div class="l">Gas pieno · frenata</div><div class="v">${fx(full*100,0)}% · ${fx(brk*100,0)}%</div><div class="s">${gch} cambi marcia</div></div>
    <div class="kpi"><div class="l">Carburante</div><div class="v">${fx(stt.fuel,2)} L</div><div class="s">${Number.isFinite(stt.batMax)?'batteria '+fx(stt.batMin,0)+'–'+fx(stt.batMax,0)+'%':''}</div></div>
    <div class="kpi"><div class="l">Pista / aria</div><div class="v">${fx(lc.track,1)}° / ${fx(lc.air,0)}°</div><div class="s">${lc.rain>0.05?'pioggia':lc.wet>0.05?'umida':'asciutta'}</div></div>`;
  const lat=g.get('GPS Latitude'),lon=g.get('GPS Longitude');
  const mode=$('#lapMapCh').value;const vmin=pct(v,0),vmax=pct(v,1),gl=g.get('G Force Lat');const gmax=Math.max(...(ge||[1]));
  const colors=Array.from({length:g.n},(_,i)=>mode==='speed'?ramp((v[i]-vmin)/(vmax-vmin)):mode==='pedals'?(br&&br[i]>5?tok('bad'):th&&th[i]>=95?tok('good'):th&&th[i]>5?tok('warn'):tok('faint')):mode==='gear'?ramp((ge?ge[i]:0)/gmax):ramp(Math.abs(gl?gl[i]:0)/2.5));
  lapMap.set(lat,lon,colors,S.meta.venue,corners.map(c=>({i:c.apex,label:c.k})));
  drawLapChart(true);
  lapReadout(null);
  $('#lapCorners').innerHTML=corners.length?`<table><thead><tr><th>Curva</th><th>Apice m</th><th>Frenata m</th><th>Vel. frenata</th><th>Freno max</th><th>Vel. min</th><th>Marcia</th><th>Gas pieno m</th><th>Uscita</th><th>Tratto s</th></tr></thead><tbody>
    ${corners.map(c=>`<tr class="clickable" data-d="${c.dApex}"><td>T${c.k}</td><td>${fx(c.dApex,0)}</td><td>${c.brake!=null?fx(c.brake,0):'<span class="muted">lift</span>'}</td><td>${fx(c.brakeV,0)}</td><td>${c.brakePeak?fx(c.brakePeak,0)+'%':'—'}</td><td><b>${fx(c.vMin,0)}</b></td><td>${fx(c.gear,0)}</td><td>${fx(c.fullThr,0)}</td><td>${fx(c.vExit,0)}</td><td>${fx(c.time,2)}</td></tr>`).join('')}</tbody></table>`:'<div class="empty">Nessuna curva rilevata</div>';
  $$('#lapCorners tr.clickable').forEach(tr=>tr.onclick=()=>{const d=+tr.dataset.d;lapChart.setRange(d-300,d+250);$('#lapChartPanel').scrollIntoView({behavior:'smooth',block:'start'});});
  $('#lapTyres').innerHTML=tyreBlock(stt);
  drawLimits(S);
}
function drawLapChart(reset){
  const {S,lap,g,corners}=lapCur;if(!g)return;const on=lapChannels();const v=g.get('Ground Speed');
  const best=S.best&&S.best!==lap&&lap.complete?lapGrid(S,S.best,2,g.len):null;
  const P=[];
  if(on.includes('speed'))P.push({label:'Velocità km/h',h:170,series:[{data:v,color:tok('lapA'),w:1.9}],dp:0,overview:true});
  if(on.includes('delta')&&best)P.push({label:'Delta vs best (giro '+S.best.num+') s',h:90,zero:true,series:[{data:g.t.map((t,i)=>t-best.t[i]),color:tok('gold'),fill:true}],dp:3});
  if(on.includes('ped'))P.push({label:'Gas / freno %',h:100,min:-3,max:103,series:[{data:g.get('Throttle Pos'),color:tok('good'),name:'gas'},{data:g.get('Brake Pos'),color:tok('bad'),name:'freno'}],dp:0});
  if(on.includes('gear')&&g.get('Gear'))P.push({label:'Marcia',h:75,series:[{data:g.get('Gear'),color:tok('ink'),step:true}],dp:0});
  if(on.includes('steer')&&g.get('Steering'))P.push({label:'Sterzo %',h:90,zero:true,series:[{data:g.get('Steering'),color:tok('lapB')}],dp:0});
  if(on.includes('rpm')&&g.get('Engine RPM'))P.push({label:'Giri motore',h:85,series:[{data:g.get('Engine RPM'),color:tok('muted')}],dp:0});
  if(on.includes('g')&&g.get('G Force Lat'))P.push({label:'G lat / long',h:95,zero:true,series:[{data:g.get('G Force Lat'),color:tok('lapA'),name:'lat'},{data:g.get('G Force Long'),color:tok('warn'),name:'long'}],dp:2});
  if(on.includes('slip')&&g.get('Wheel Rot Speed FL')){const s=slipSeries(g,W);P.push({label:'Slittamento ruote % (− bloccaggio, + pattinamento)',h:110,zero:true,series:W.map((w,i)=>({data:s[i],color:COLS4()[i],name:w,w:1.2})),dp:0});}
  if(on.includes('rh')&&g.get('Ride Height FL'))P.push({label:'Altezza da terra mm',h:100,series:W.map((w,i)=>({data:g.get('Ride Height '+w),color:COLS4()[i],name:w,w:1.2})),dp:0});
  if(on.includes('bt')&&g.get('Brake Temp FL'))P.push({label:'Temperatura freni °C',h:100,series:W.map((w,i)=>({data:g.get('Brake Temp '+w),color:COLS4()[i],name:w,w:1.2})),dp:0});
  if(!P.length)P.push({label:'Velocità km/h',h:170,series:[{data:v,color:tok('lapA')}],dp:0});
  lapChart.set(g.d,P,[...sectorMarks(g),...corners.map(c=>({x:c.dApex,label:'T'+c.k}))],!reset);
}
function lapReadout(i){
  const {g}=lapCur;if(!g)return;const el=$('#lapReadout');if(i==null){el.innerHTML='<span class="hint" style="grid-column:1/-1">Passa sopra mappa o grafici per leggere i valori</span>';return;}
  const r=(n,d=0,u='')=>{const a=g.get(n);return a?fx(a[i],d,u):'—';};
  el.innerHTML=`<span>Dist <b>${fx(g.d[i],0)} m</b></span><span>Tempo <b>${fx(g.t[i],2)} s</b></span><span>Vel <b>${r('Ground Speed',0,'km/h')}</b></span><span>Marcia <b>${r('Gear')}</b></span><span>Gas <b>${r('Throttle Pos',0,'%')}</b></span><span>Freno <b>${r('Brake Pos',0,'%')}</b></span><span>RPM <b>${r('Engine RPM')}</b></span><span>G lat <b>${r('G Force Lat',2)}</b></span>`;
}
function tyreBlock(s){
  const all=W.flatMap(w=>[s.w[w].I,s.w[w].C,s.w[w].O]).filter(Number.isFinite);const lo=Math.min(...all)-5,hi=Math.max(...all)+5;
  const box=w=>{const x=s.w[w];const left=w.endsWith('L');const cells=left?[['E',x.O],['C',x.C],['I',x.I]]:[['I',x.I],['C',x.C],['E',x.O]];
    return `<div class="tyre"><div class="hd"><span>${w}</span><span class="muted small">${WL[w]}</span></div>
    <div class="ico">${cells.map(([k,t])=>`<span style="background:${tHeat(t)}" title="${k}">${k} ${fx(t,0)}</span>`).join('')}</div>
    <dl><dt>Pressione</dt><dd>${fx(x.p,1)} kPa</dd><dt>Carcassa</dt><dd style="color:${tHeat(x.carc)}">${fx(x.carc,0)} °C</dd><dt>Superficie</dt><dd>${fx(mean([x.sI,x.sC,x.sO]),0)} °C</dd><dt>Usura giro</dt><dd>${fx(x.wear,2)} %</dd><dt>Freno max</dt><dd>${fx(x.bMax,0)} °C</dd><dt>Altezza min</dt><dd>${fx(x.rhMin,1)} mm</dd></dl></div>`;};
  return `<div class="car">${W.map(box).join('')}</div><p class="muted small" style="text-align:center">Strato interno della gomma (E/C/I) e carcassa, medie sopra i 50 km/h. Colori rispetto alla finestra impostata: blu sotto, verde dentro, rosso sopra.</p>`;
}

// ================= COMPARE =================
let cmpChart,cmpMap,cmpCur={},cmpChannels;
const CMP_CH=[{id:'delta',label:'Delta'},{id:'speed',label:'Velocità'},{id:'thr',label:'Gas'},{id:'brk',label:'Freno'},{id:'gear',label:'Marcia'},{id:'steer',label:'Sterzo'},{id:'line',label:'Traiettoria'},{id:'rpm',label:'Giri motore',def:false},{id:'glat',label:'G laterale',def:false},{id:'glon',label:'G long.',def:false}];
RENDER.cmp=()=>{
  const g=active();const def=g?.S?.id;
  for(const id of ['#cmpSessA','#cmpSessB'])if(!$(id).value&&def)$(id).value=def;
  const A=byId($('#cmpSessA').value),B=byId($('#cmpSessB').value);
  if(!A||!B){$('#cmpHead').innerHTML='<div class="kpi"><div class="empty">Carica almeno una telemetria .ld</div></div>';return;}
  for(const [ls,S,which] of [['#cmpLapA',A,'A'],['#cmpLapB',B,'B']]){const sel=$(ls);if(sel.dataset.sess!==S.id){opt(sel,lapOptions(S),false);let d=defaultLap(S);if(which==='B'&&A===B){const alt=S.laps.filter(l=>l.complete&&l.i!==d&&l.type==='lanciato').sort((a,b)=>a.time-b.time)[0];if(alt)d=alt.i;}sel.value=String(d);sel.dataset.sess=S.id;}}
  drawCmp(A,A.laps[+$('#cmpLapA').value],B,B.laps[+$('#cmpLapB').value]);
};
function drawCmp(SA,la,SB,lb){
  const ga=lapGrid(SA,la,2),gb=lapGrid(SB,lb,2,ga.len);
  const warn=[];if(SA.meta.venue!==SB.meta.venue)warn.push(`Piste diverse (${SA.meta.venue} / ${SB.meta.venue}): il confronto non ha senso.`);
  else if(Math.abs(lapTrace(SB,lb).len-ga.len)/ga.len>0.03)warn.push('Le lunghezze dei due giri differiscono più del 3%: uno dei due potrebbe essere incompleto o avere un taglio.');
  if(!la.complete||!lb.complete)warn.push('Uno dei due giri è parziale.');
  const ca=SA.cond,cb=SB.cond;if(ca.track&&cb.track&&Math.abs(ca.track.avg-cb.track.avg)>3)warn.push(`Temperatura pista diversa: ${fx(ca.track.avg,1)} °C (A) contro ${fx(cb.track.avg,1)} °C (B). Parte della differenza può venire dalle condizioni.`);
  if(ca.state!==cb.state)warn.push(`Condizioni diverse: ${ca.label} (A) contro ${cb.label} (B).`);
  $('#cmpWarn').innerHTML=warn.map(w=>`<div class="warnbar" style="margin-top:10px">${esc(w)}</div>`).join('');
  const delta=ga.t.map((t,i)=>gb.t[i]-t);
  const cr=detectCorners(ga);
  const rows=cr.map(c=>{const tA=ga.t[c.e]-ga.t[c.s],tB=gb.t[c.e]-gb.t[c.s];
    const vb=gb.get('Ground Speed'),bb=gb.get('Brake Pos'),tb=gb.get('Throttle Pos');
    let minB=Infinity,iMin=c.apex;for(let i=c.s;i<=c.e;i++)if(vb[i]<minB){minB=vb[i];iMin=i;}
    let bsB=null;if(bb){let gap=0;for(let j=iMin;j>=Math.max(0,iMin-300);j--){if(bb[j]>8){bsB=gb.d[j];gap=0;}else if(bsB!=null&&bb[j]<=2){if(++gap>15)break;}}}
    let ftB=null;if(tb){for(let j=iMin;j<=c.e;j++)if(tb[j]>=95){ftB=gb.d[j];break;}}
    return {...c,tA,tB,dt:tB-tA,vMinB:minB,brakeB:bsB,fullB:ftB};});
  cmpCur={SA,SB,la,lb,ga,gb,rows,delta,cr};
  const tot=la.complete&&lb.complete?lb.time-la.time:gb.t[gb.n-1]-ga.t[ga.n-1];   // complete laps: from the lap times (exact), not from the last point of the 2 m grid
  const worst=[...rows].sort((a,b)=>Math.abs(b.dt)-Math.abs(a.dt)).slice(0,3);
  $('#cmpHead').innerHTML=`
    <div class="kpi ${la.invalid?'inv':''}"><div class="l" style="color:var(--lapB)">A · riferimento · ${esc((SA.meta.driver||'').replace(/#\d+$/,''))}</div><div class="v">${fmtLap(la.time)}</div><div class="s">giro ${la.num}${la.invalid?' · non valido':''} · ${esc(SA.label)}</div></div>
    <div class="kpi ${lb.invalid?'inv':''}"><div class="l" style="color:var(--lapA)">B · il tuo giro · ${esc((SB.meta.driver||'').replace(/#\d+$/,''))}</div><div class="v">${fmtLap(lb.time)}</div><div class="s">giro ${lb.num}${lb.invalid?' · non valido':''} · ${esc(SB.label)}</div></div>
    <div class="kpi"><div class="l">Distacco B − A</div><div class="v" style="color:${tot>0?'var(--bad)':'var(--good)'}">${fsign(tot,3)} s</div><div class="s">${tot>0?'B perde (più lento di A)':'B guadagna (più veloce di A)'}</div></div>
    <div class="kpi"><div class="l">Tratti decisivi</div><div class="v txt" style="font-size:var(--t4)">${worst.map(r=>`T${r.k} <span class="mono" style="color:${r.dt>0?'var(--bad)':'var(--good)'}">${fsign(r.dt,2)}</span>`).join(' · ')}</div></div>`;
  $('#cmpLegend').innerHTML=`<span><i style="background:var(--good)"></i>B guadagna</span><span><i style="background:var(--bad)"></i>B perde</span>`;
  const step=25,colors=new Array(ga.n);for(let i=0;i<ga.n;i+=step){const j=Math.min(ga.n-1,i+step);const d=delta[j]-delta[i];const col=Math.abs(d)<0.005?tok('faint'):d>0?tok('bad'):tok('good');for(let k=i;k<=j;k++)colors[k]=col;}
  cmpMap.zoomFit=true;cmpMap.me2=true;cmpMap.set(ga.get('GPS Latitude'),ga.get('GPS Longitude'),colors,SA.meta.venue,cr.map(c=>({i:c.apex,label:c.k})),{lat:gb.get('GPS Latitude'),lon:gb.get('GPS Longitude')});
  drawCmpChart(true);
  cmpReadout(null);
  $('#cmpCorners').innerHTML=rows.length?`<table><thead><tr><th>Curva</th><th>Tratto m</th><th>Frenata A</th><th>Frenata B</th><th>Vel. min A</th><th>Vel. min B</th><th>Gas pieno A</th><th>Gas pieno B</th><th>Tempo A</th><th>Tempo B</th><th>Δ</th></tr></thead><tbody>
  ${rows.map(r=>`<tr class="clickable" data-d="${r.dApex}"><td>T${r.k}</td><td>${fx(r.dS,0)}–${fx(r.dE,0)}</td><td>${r.brake!=null?fx(r.brake,0):'lift'}</td><td>${r.brakeB!=null?fx(r.brakeB,0):'lift'}${r.brake!=null&&r.brakeB!=null?` <span class="muted small">(${fsign(r.brakeB-r.brake,0)})</span>`:''}</td><td>${fx(r.vMin,0)}</td><td>${fx(r.vMinB,0)} <span class="muted small">(${fsign(r.vMinB-r.vMin,0)})</span></td><td>${fx(r.fullThr,0)}</td><td>${fx(r.fullB,0)}</td><td>${fx(r.tA,2)}</td><td>${fx(r.tB,2)}</td><td><b style="color:${r.dt>0.02?'var(--lapA)':r.dt<-0.02?'var(--lapB)':'inherit'}">${fsign(r.dt,3)}</b></td></tr>`).join('')}</tbody></table>`:'<div class="empty">Nessuna curva rilevata</div>';
  $$('#cmpCorners tr.clickable').forEach(tr=>tr.onclick=()=>{const d=+tr.dataset.d;cmpChart.setRange(d-300,d+250);$('#cmpChartPanel').scrollIntoView({behavior:'smooth',block:'start'});});
}
function drawCmpChart(reset){
  const {ga,gb,delta,cr}=cmpCur;if(!ga)return;const on=cmpChannels();const A=tok('lapB'),B=tok('lapA');   // A = reference (silver, dashed), B = your lap (gold)
  const pair=(n,label,h,extra={})=>{const a=ga.get(n),b=gb.get(n);return a||b?{label,h,series:[{data:a,color:A,name:'A',...(extra.s||{})},{data:b,color:B,name:'B',...(extra.s||{})}],dp:extra.dp??0,...extra.p}:null;};
  const P=[];
  if(on.includes('delta'))P.push({label:'Delta B − A s (sopra zero = B perde)',h:110,zero:true,series:[{data:delta,color:tok('gold'),w:2,fill:true}],dp:3});
  if(on.includes('speed'))P.push({...pair('Ground Speed','Velocità km/h',190),overview:true});
  if(on.includes('thr'))P.push(pair('Throttle Pos','Gas %',95,{p:{min:-3,max:103}}));
  if(on.includes('brk'))P.push(pair('Brake Pos','Freno %',95,{p:{min:-3,max:103}}));
  if(on.includes('gear'))P.push(pair('Gear','Marcia',80,{s:{step:true}}));
  if(on.includes('steer'))P.push(pair('Steering','Sterzo %',95,{p:{zero:true}}));
  if(on.includes('line'))P.push(pair('Path Lateral','Traiettoria · distanza dal centro pista m',110,{p:{zero:true},dp:1}));
  if(on.includes('rpm'))P.push(pair('Engine RPM','Giri motore',90));
  if(on.includes('glat'))P.push(pair('G Force Lat','G laterale',90,{p:{zero:true},dp:2}));
  if(on.includes('glon'))P.push(pair('G Force Long','G longitudinale',90,{p:{zero:true},dp:2}));
  const ps=P.filter(Boolean);if(!ps.length)ps.push(pair('Ground Speed','Velocità km/h',190));
  cmpChart.set(ga.d,ps,cr.map(c=>({x:c.dApex,label:'T'+c.k})),!reset);
}
function cmpReadout(i){const {ga,gb,delta}=cmpCur;const el=$('#cmpReadout');if(!ga)return;if(i==null){el.innerHTML='<span class="hint" style="grid-column:1/-1">Passa sopra mappa o grafici per leggere i valori</span>';return;}
  const r=(g,n,d=0)=>{const a=g.get(n);return a?fx(a[i],d):'—';};
  el.innerHTML=`<span>Dist <b>${fx(ga.d[i],0)} m</b></span><span>Δ <b>${fsign(delta[i],3)} s</b></span><span>Vel <b>${r(ga,'Ground Speed')}/${r(gb,'Ground Speed')}</b></span><span>Marcia <b>${r(ga,'Gear')}/${r(gb,'Gear')}</b></span><span>Gas <b>${r(ga,'Throttle Pos')}/${r(gb,'Throttle Pos')}</b></span><span>Freno <b>${r(ga,'Brake Pos')}/${r(gb,'Brake Pos')}</b></span>`;}
// 2.28: colours saved with the old orange/blue identity are dropped once (the palette now gives reference and your lap their colours)
function applyColors(){if(!LS.get('colors:28',false)){LS.set('colors',{});LS.set('colors:28',true);}const c=LS.get('colors',{});const r=document.documentElement.style;if(c.A)r.setProperty('--lapA',c.A);else r.removeProperty('--lapA');if(c.B)r.setProperty('--lapB',c.B);else r.removeProperty('--lapB');}
function toHex(c){if(c.startsWith('#'))return c.length===4?'#'+[...c.slice(1)].map(x=>x+x).join(''):c.slice(0,7);const m=c.match(/\d+/g);return m?'#'+m.slice(0,3).map(x=>(+x).toString(16).padStart(2,'0')).join(''):'#888888';}
