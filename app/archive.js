// Library: list + detail. Paths identify bridge files. Only srcLink may join
// actual recordings. A suggested pair is always explicitly marked as provisional.
const ARCH={q:'',filter:'all',key:'',files:false,limit:60};
const archiveFmt=f=>extOf(f.p)==='duckdb'?'DuckDB':'MoTeC';
const archiveTrack=v=>libTrack(v)?.[1]||v||'Pista sconosciuta';
const archiveCar=v=>String(v||'').replace(/\s+Custom Team\s+\d{4}/i,'').trim();
function archiveCandidates(files){
  const groups=new Map(),out=new Map(),dec=LS.get('src:pairs',{});
  for(const f of files){
    if(f.collision||f.changed||f.w||!f.venue||!f.date||!f.time||ldIsRef(f.p))continue;
    const time=srcAbs({meta:f});if(!Number.isFinite(time))continue;
    const k=libNorm(f.venue)+'|'+time;
    if(!groups.has(k))groups.set(k,[]);
    groups.get(k).push(f);
  }
  for(const group of groups.values()){
    if(group.length!==2)continue;
    const [a,b]=group;
    if(archiveFmt(a)===archiveFmt(b)||carSame(a.car,b.car)===false)continue;
    const k=srcKey({id:'ld:'+ldName(a.p)},{id:'ld:'+ldName(b.p)});
    if(dec[k]?.st==='split')continue;
    out.set(a.p,b);out.set(b.p,a);
  }
  return out;
}
function archiveRows(){
  const mine=store.items.filter(s=>s.kind==='ld'&&!s.sample);
  const local=new Map(mine.map(s=>[s.file,s])),disk=LIBV.ld||[],used=new Set();
  const byName=new Map();
  for(const f of disk){const name=ldName(f.p);byName.set(name,(byName.get(name)||0)+1);}
  const sources=disk.map(f=>{
    const name=ldName(f.p),s=local.get(name),collision=byName.get(name)>1;
    const loaded=!collision&&!f.w&&s?.size===f.s?s:null;
    if(loaded)used.add(s.id);
    return {...f,loaded,collision,changed:!!s&&!loaded&&!collision};
  });
  for(const s of mine)if(!used.has(s.id))sources.push({...s.meta,p:s.file,loaded:s,s:s.size,local:true});
  const candidates=archiveCandidates(sources);
  const byIdMap=new Map(sources.filter(x=>x.loaded).map(x=>[x.loaded.id,x])),seen=new Set(),rows=[];
  for(const f of sources){
    if(seen.has(f))continue;
    const link=f.loaded?srcOf(f.loaded):null;
    let group=link?[byIdMap.get(link.P.id),byIdMap.get(link.D.id)].filter(Boolean):[f];
    let suggested=false;
    const o=candidates.get(f.p);
    if(!link&&o&&!seen.has(o)&&!f.collision&&!o.collision&&!o.loaded?.src&&!(f.loaded&&o.loaded)&&!f.changed&&!o.changed){
      group=[f,o].sort((a,b)=>Number(archiveFmt(a)==='DuckDB')-Number(archiveFmt(b)==='DuckDB'));
      suggested=true;
    }
    group.forEach(x=>seen.add(x));
    const s=link?.P||group.find(x=>x.loaded)?.loaded;
    const m=s?.meta||group[0],venue=m.venue||f.venue,car=s?.meta?.carTwin||m.car||group.find(x=>x.car)?.car;
    const time=srcAbs({meta:m});
    const key=group.map(x=>(x.local?'mem:':'pc:')+x.p).join('|');
    const formats=group.map(archiveFmt),ref=!!(s&&LS.get('ref:'+s.id,false))||group.some(x=>ldIsRef(x.p));
    const date=m.date&&m.time?m.date+'  '+m.time.slice(0,5):f.t?libDate(f.t):'Data assente';
    rows.push({key,group,link,s,suggested,formats,ref,venue,car,date,time:Number.isFinite(time)?time:f.t||0,
      text:libNorm([venue,archiveTrack(venue),car,date,m.driver,...formats,...group.map(x=>x.p)].join(' '))});
  }
  return rows.sort((a,b)=>b.time-a.time);
}
function archiveHeader(files=false){
  return `<div class="arTop"><h1>Libreria</h1><div class="arTabs" role="group" aria-label="Vista della libreria">
    <button type="button" data-archive="runs" aria-pressed="${!files}">Sessioni</button>
    <button type="button" data-archive="files" aria-pressed="${files}">${isBridgeHost()?'File e cartelle':'Gestisci file'}</button>
    </div><span class="arFill"></span>${isBridgeHost()&&!files?'<button class="btn" type="button" id="arSync">Aggiorna</button>':''}
</div>`;
}
function archiveBindHeader(el){
  el.querySelectorAll('[data-archive]').forEach(b=>b.onclick=()=>{
    if(!isBridgeHost()&&b.dataset.archive==='files'){if($('#drawer').hidden)$('#btnFiles').click();return;}
    ARCH.files=b.dataset.archive==='files';RENDER.lib();
  });
  if($('#arSync'))$('#arSync').onclick=async()=>{await libLoad(true);RENDER.lib();};
}
// Keep a selection per in-memory run. Do not retain obsolete lap indices on reimport.
const archivePicks=new WeakMap();
function archivePair(S,laps){
  const pair=archivePicks.get(S);
  if(pair&&pair.A!==pair.B&&[pair.A,pair.B].every(l=>laps.includes(l)))return pair;
  const ranked=laps.slice().sort((x,y)=>Number(!!x.invalid)-Number(!!y.invalid)||
    Number(y.type==='lanciato')-Number(x.type==='lanciato')||x.time-y.time);
  const A=laps.includes(S.best)?S.best:ranked[0];
  const B=ranked.find(l=>l!==A);
  return {A,B};
}
function archiveChoose(S,laps,side,lap){
  const old=archivePair(S,laps),other=side==='A'?'B':'A';
  if(!old.B||!laps.includes(lap))return;
  archivePicks.set(S,{[side]:lap,[other]:old[other]===lap?old[side]:old[other]});
}
function archiveTimed(S){
  return S.laps.filter(l=>l.complete&&!l.dup&&Number.isFinite(l.time));
}
function archiveLapTable(r){
  if(!r.s||r.suggested)return '';
  const S=r.s,laps=archiveTimed(S);
  if(laps.length<2)return '';
  const {A,B}=archivePair(S,laps),sec=laps.map(l=>enLapSectors(S,l));
  const sectors=sec.some(Boolean),best=[0,1,2].map(n=>Math.min(...sec.map((x,i)=>x&&!laps[i].invalid?x[n]:Infinity)));
  return `<div class="arPane arLapPane"><div class="arLine"><h3>Giri della sessione</h3><span>A · Riferimento &nbsp; B · Analisi</span></div>
    <div id="arLaps"><table><thead><tr><th>Giro</th><th>Tempo</th>${sectors?'<th>S1</th><th>S2</th><th>S3</th>':''}<th>Δ B − A</th><th>Scegli</th></tr></thead><tbody>
    ${laps.map((l,i)=>`<tr class="${l===A?'arOnA':l===B?'arOnB':''}">
      <td>G${l.num}${l.invalid?'<small> · invalido</small>':''}</td><td>${labTm(l.time)}</td>
      ${sectors?[0,1,2].map(k=>`<td class="${!l.invalid&&Math.abs(sec[i]?.[k]-best[k])<.0005?'arFast':''}">${labF(sec[i]?.[k],2)}</td>`).join(''):''}
      <td class="${l===A?'':labCl(l.time-A.time)}">${l===A?'riferimento':labSg(l.time-A.time)+' s'}</td>
      <td>${['A','B'].map(side=>`<button type="button" aria-label="Giro ${l.num} come ${side}" aria-pressed="${l===(side==='A'?A:B)}" data-side="${side}" data-pick="${i}">${side}</button>`).join('')}</td>
      </tr>`).join('')}</tbody></table></div></div>`;
}

function archiveFocus(S){
  const best=S.best||S.laps.find(l=>l.complete);
  if(!best){TW.SA=null;TW.SB=null;LAB.D=null;return;}
  const alt=S.laps.filter(l=>l.complete&&!l.invalid&&l.i!==best.i&&l.type==='lanciato').sort((a,b)=>a.time-b.time)[0]
    ||S.laps.find(l=>l.complete&&l.i!==best.i);
  Object.assign(TW,{SA:S,a:(alt||best).i,SB:alt?S:null,b:alt?best.i:null,cur:0,range:null,auto:!!alt});
  Object.assign(LAB,{saved:null,D:null,z:0,d:null,peak:null,range:null,view:null,ask:null,lock:false,edit:false,cf:null,tab:0,mode:0});
}
function archiveOpen(S,page){
  $('#gSess').value=S.id;LS.set('sess',S.id);
  if($('#gSess').selectedOptions[0]?.hidden){LS.set('pro:car','');LS.set('pro:track','');proFilter(false);}
  if(TW.SA!==S||!S.laps.some(l=>l.i===TW.a&&l.complete))archiveFocus(S);
  if(page==='lab'||page==='sources'){LAB.tab=page==='lab'?0:2;LAB.mode=0;LAB.garage=false;proGo('lab');}
  else if(page==='tel'){LS.set('pgrp:tel','tele');proGo('tel');}
  else proGo('dash');
}
async function archiveLoad(row,btn){
  if(LIBV.opening)return;
  LIBV.opening=true;const done=busyOn(btn);await nextPaint();
  try{
    const pending=row.group.filter(x=>!x.loaded);
    const opened=[];
    for(const f of pending){
      if(f.w||f.changed||f.collision)continue;
      try{
        const file=await ldFetch(f.p);
        if(file.size!==f.s)throw new Error('Il file è cambiato. Aggiorna la libreria e riprova.');
        const item=await addFile(file.name,await file.arrayBuffer(),{persist:true});
        if(ldIsRef(f.p))LS.set('ref:'+item.id,true);
        const seen=LS.get('ld:seen',{});seen[f.p]=f.t+':'+f.s;LS.set('ld:seen',seen);
        opened.push(item);
      }catch(e){toast(archiveFmt(f)+' · '+e.message);}
    }
    relink();learnPitLoss();fillSelects();renderLib();
    const loaded=row.group.map(f=>byId('ld:'+ldName(f.p))).filter(Boolean);
    const main=loaded.map(s=>byId(s.dupOf)||s);const unique=[...new Set(main)];
    for(const s of unique){try{recordHistory(s);}catch(e){}const f=row.group.find(x=>ldName(x.p)===s.file);if(f?.t)resAttach(s,f.t);}
    if(curView()!=='lib'||!opened.length)return;
    const s=unique[0];ARCH.key=archiveRows().find(x=>x.s===s)?.key||'';
    if(row.suggested){toast(loaded.length<2?'Una fonte non è disponibile. Puoi usare quella già letta.':unique.length===1?'Abbinamento verificato sui giri e sui segnali.':'I segnali non confermano la coppia. Le uscite restano separate.');return;}
    if(s)archiveOpen(s,'dash');
  }finally{LIBV.opening=false;done();if(curView()==='lib')RENDER.lib();}
}
function archiveDetail(r){
  const {s,group,link,suggested}=r;
  const ready=!!s&&!suggested,complete=s?s.laps.filter(l=>l.complete&&!l.dup):[],timed=s?archiveTimed(s):[];
  const pair=s&&timed.length>1?archivePair(s,timed):null;
  const setup=s?sesSetupGet(s):null;
  const f=group[0],blocked=f.w||f.changed||f.collision;
  const source=x=>`<div class="arSource"><b>${archiveFmt(x)}</b><small>${labF(x.s/1048576)} MB</small>
    <span>${esc(x.p)}</span></div>`;
  const text=link?`${link.P.src.pairs.length} giri in comune. I tempi vengono da MoTeC. DuckDB aggiunge ${link.P.src.filled.length} canali.`:
    s?.srcAmbiguous?'Più registrazioni compatibili. Apri Esamina fonti per scegliere la coppia.':
    suggested?'Pista e orario coincidono. Verifica giri e segnali prima di unirli.':
    f.w?'LMU sta scrivendo. Attendi la fine della registrazione.':
    f.collision||f.changed?'Un file con lo stesso nome è già presente. Usa File e cartelle per controllare i percorsi.':
    ready?(r.formats[0]==='DuckDB'?'Sessione nativa LMU. Puoi analizzarla anche senza MoTeC.':'Telemetria MoTeC. Puoi aggiungere il DuckDB della stessa uscita.'):'Apri la telemetria per vedere i giri e i canali disponibili.';
  const plot=timed.length?archivePace(timed,s):'';
  const actions=ready?`<div class="arActions"><button type="button" class="btn primary" data-open="${pair?'lab':complete.length?'tel':'dash'}">${pair?`Confronta G${pair.A.num} e G${pair.B.num}`:complete.length?'Apri telemetria':'Apri panoramica'}</button>
    ${complete.length?'<button type="button" class="btn" data-open="dash">Panoramica</button>':''}</div>`:
    `<button id="arRead" type="button" class="btn primary" ${blocked||LIBV.opening?'disabled':''}>${suggested?'Verifica le due fonti':f.w?'Scrittura in corso':'Apri sessione'}</button>${suggested&&s?`<button type="button" class="btn" data-open="dash">Apri solo ${srcFmt(s)}</button>`:''}`;
  return `<div class="arInfo"><div class="arLine"><span>${esc(r.date)}</span><strong>${link?'Fonti unite':suggested||s?.srcAmbiguous?'Da verificare':ready?'Disponibile':'Sul PC'}</strong></div>
    <h2>${esc(archiveTrack(r.venue))}</h2><p>${esc(r.car||'Auto non indicata')}</p>
    ${plot}${actions}</div><div class="arInfo"><div class="arLine"><h3>Registrazioni</h3>${ready&&complete.length?'<button class="arLink" data-open="sources" type="button">Esamina fonti</button>':''}</div>
    <p>${text}</p>${group.map(source).join('')}</div>
    ${ready?`<div class="arInfo"><div class="arLine"><h3>Setup</h3><span>${esc(setup?.name||((s.meta.setup||s.src?.setup)?'Dati nel DuckDB':'Non associato'))}</span></div>
    <div class="arLine"><h3>Risultati XML</h3><span>${s.merged?'Associati':'Facoltativi'}</span></div></div>`:''}`;
}
function archivePace(laps,s){
  const arr=laps.slice(-32),good=arr.filter(l=>!l.invalid&&l.type==='lanciato');
  const times=(good.length?good:arr).map(l=>l.time),lo=Math.min(...times),hi=Math.max(...times);
  return `<div class="arLine arStat"><div><small>Miglior giro</small><b>${s.best?labTm(s.best.time):'—'}</b></div><div><small>Giri completi</small><b>${laps.length}</b></div></div>
    <div class="arPace" aria-label="${laps.length>32?'Ultimi 32 giri':'Tempi sul giro'}. Barre più alte per i giri più veloci">${arr.map(l=>`<button type="button" class="${l===s.best?'arBest':l.invalid?'arInv':''}" data-lap="${l.i}" title="Apri G${l.num} · ${labTm(l.time)}${l.invalid?' · non valido':''}" aria-label="Apri giro ${l.num} in telemetria">
    <i style="height:${Math.round(10+25*Math.max(0,Math.min(1,(hi-l.time)/Math.max(.001,hi-lo))))}px"></i><small>${arr.length<13?'G'+l.num:''}</small></button>`).join('')}</div>`;
}
function archiveRender(el){
  if(ARCH.files&&isBridgeHost())return false;
  const rows=archiveRows(),q=libNorm(ARCH.q);
  const filters=[['all','Tutte',()=>true],['both','Fonti unite',r=>r.link],['check','Da verificare',r=>r.suggested||r.s?.srcAmbiguous],['ref','Riferimenti',r=>r.ref],['ld','MoTeC',r=>r.formats.includes('MoTeC')],['db','DuckDB',r=>r.formats.includes('DuckDB')]];
  const matches=rows.filter(r=>!q||q.split(' ').every(t=>r.text.includes(t)));
  const list=matches.filter(filters.find(x=>x[0]===ARCH.filter)[2]),shown=list.slice(0,ARCH.limit);
  const cur=shown.find(r=>r.key===ARCH.key)||shown.find(r=>r.s&&r.s===active()?.S)||shown[0];
  const scroll=$('#arList')?.scrollTop||0;
  if(cur)ARCH.key=cur.key;
  const row=(r,i)=>`<button class="arEntry" type="button" data-row="${i}" aria-pressed="${r===cur}">
    <span><b>${esc(archiveTrack(r.venue))}</b><small>${esc(archiveCar(r.car)||'Auto non indicata')}</small></span>
    <span>${esc(r.date.split(' ')[0])}<small>${esc(r.date.split(' ').pop())}${r.ref?' · Riferimento':''}</small></span>
    <span>${r.formats.join(' + ')}<small class="${r.link?'arOk':r.suggested||r.s?.srcAmbiguous?'arFlag':''}">${r.link?'Unite':r.suggested||r.s?.srcAmbiguous?'Da verificare':r.group[0].w?'In scrittura':r.s?'Importata':'Sul PC'}</small></span>
    <span class="arTime">${r.s?.best?labTm(r.s.best.time):'—'}</span><span class="arArrow" aria-hidden="true">›</span></button>`;
  const empty=rows.length?`<h2>Nessuna corrispondenza</h2><p>Cambia la ricerca o rimuovi i filtri.</p><button class="btn" type="button" id="arClear">Rimuovi filtri</button>`:
    `<h2>Apri la prima sessione</h2><p>Trascina un file MoTeC (.ld) o DuckDB. Se hai entrambi, importali insieme. I risultati XML e il setup SVM sono facoltativi.</p>${isBridgeHost()?'<button type="button" class="btn" data-archive="files">Controlla cartelle LMU</button>':'<button type="button" class="btn" id="arFirst">Scegli telemetria</button>'}`;
  el.innerHTML=archiveHeader()+`${LIBV.err&&LIBV.err!=='nobridge'?'<p role="status" class="warnbar"><b>Cartelle LMU non lette.</b> '+esc(LIBV.err.charAt(0).toUpperCase()+LIBV.err.slice(1))+(/[.!?]$/.test(LIBV.err)?'':'.')+'</p>':''}
    <div class="arFilters"><label>Cerca<input type="search" id="arQ" placeholder="Pista, pilota, data o file" value="${esc(ARCH.q)}"></label>
    <div class="arTabs" role="group" aria-label="Filtra sessioni">${filters.map(([id,n,p])=>`<button type="button" data-fil="${id}" aria-pressed="${ARCH.filter===id}">${n} <small>${matches.filter(p).length}</small></button>`).join('')}</div></div>
    ${cur?`<div class="arGrid"><section class="arStack" aria-label="Elenco delle sessioni">
    <div class="arPane"><div class="arEntry arCols"><span>Pista e auto</span><span>Data</span><span>Fonti</span><span>Miglior giro</span><span></span></div>
    <div id="arList">${shown.map(row).join('')}${list.length>shown.length?'<button id="arMore" type="button" class="btn">Mostra altre sessioni</button>':''}</div>
    <div class="arFoot">${shown.length} di ${list.length} · ${isBridgeHost()?'Cartelle LMU e importazioni':'Importazioni di questo browser'}</div></div>${archiveLapTable(cur)}</section>
    <aside class="arPane" id="arDetail" aria-label="Sessione selezionata">${archiveDetail(cur)}</aside></div>`:`<div class="arPane arEmpty">${empty}</div>`}`;
  archiveBindHeader(el);
  const render=(selector)=>{RENDER.lib();if(selector)$(selector)?.focus({preventScroll:true});};
  if($('#arList'))$('#arList').scrollTop=scroll;
  el.querySelectorAll('[data-row]').forEach(b=>b.onclick=()=>{ARCH.key=shown[+b.dataset.row].key;render(`[data-row="${b.dataset.row}"]`);});
  el.querySelectorAll('[data-fil]').forEach(b=>b.onclick=()=>{ARCH.filter=b.dataset.fil;ARCH.limit=60;render(`[data-fil="${ARCH.filter}"]`);if($('#arList'))$('#arList').scrollTop=0;});
  $('#arQ').oninput=e=>{const i=e.target.selectionStart;ARCH.q=e.target.value;ARCH.limit=60;render('#arQ');$('#arQ').setSelectionRange(i,i);if($('#arList'))$('#arList').scrollTop=0;};
  if($('#arMore'))$('#arMore').onclick=()=>{ARCH.limit+=60;render(`[data-row="${shown.length}"]`);$('#arList [data-row]:focus')?.scrollIntoView({block:'nearest'});};
  if($('#arClear'))$('#arClear').onclick=()=>{ARCH.q='';ARCH.filter='all';render('#arQ');};
  if($('#arFirst'))$('#arFirst').onclick=()=>$('#fileIn').click();
  if($('#arRead'))$('#arRead').onclick=e=>archiveLoad(cur,e.currentTarget);
  el.querySelectorAll('[data-pick]').forEach(b=>b.onclick=()=>{
    const laps=archiveTimed(cur.s),i=+b.dataset.pick,top=$('#arLaps').scrollTop;
    archiveChoose(cur.s,laps,b.dataset.side,laps[i]);
    render(`[data-pick="${i}"][data-side="${b.dataset.side}"]`);
    $('#arLaps').scrollTop=top;
  });
  el.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>{
    if(b.dataset.open==='lab'){
      const {A,B}=archivePair(cur.s,archiveTimed(cur.s));
      if(A&&B){archiveFocus(cur.s);Object.assign(TW,{SA:cur.s,SB:cur.s,a:B.i,b:A.i,auto:false});}
    }
    archiveOpen(cur.s,b.dataset.open);
  });
  el.querySelectorAll('[data-lap]').forEach(b=>b.onclick=()=>{
    archiveFocus(cur.s);TW.a=+b.dataset.lap;
    const a=cur.s.laps.filter(l=>l.complete&&l.i!==TW.a).sort((a,b)=>Number(!!a.invalid)-Number(!!b.invalid)||a.time-b.time)[0];
    TW.SB=a?cur.s:null;TW.b=a?.i??null;archiveOpen(cur.s,'tel');
  });
  return true;
}
