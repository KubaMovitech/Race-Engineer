// Library: list + detail. Paths identify bridge files. Only srcLink may join
// actual recordings. A suggested pair is one run by time and track (runinfo.js); the signals confirm it when both are read.
// Nothing opens by itself: a new session shows up in the list, its preview says what it was, and the user picks the files.
const ARCH={q:'',filter:'mine',key:'',files:false,limit:60,short:false,su:new Map(),info:new Map(),infoAt:0};
const archiveFmt=f=>extOf(f.p)==='duckdb'?'DuckDB':'MoTeC';
const archiveTrack=v=>libTrack(v)?.[1]||v||'Pista sconosciuta';
const archiveCar=v=>String(v||'').replace(/\s+Custom Team\s+\d{4}/i,'').trim();
const archiveStem=p=>String(p||'').replace(/\.[^./]+$/,'').replace(/[ _-]*\b(motec|duckdb)\b/ig,'').toLowerCase();
// a reference is told by its file name: car, session and style are written there
const archiveRefName=r=>ldName(r.group[0]?.p||'').replace(/\.[^.]+$/,'').replace(/[ _-]*\b(motec|duckdb)\b/ig,'').trim();
// MoTeC and DuckDB of the same run: same track, no different car, started within RUN_TOL seconds, and no other candidate.
function archiveCandidates(files){
  const out=new Map(),dec=LS.get('src:pairs',{}),M=[],D=[];
  for(const f of files){
    if(f.collision||f.changed||f.w||!f.venue||!f.date||!f.time||ldIsRef(f.p))continue;
    const time=srcAbs({meta:f});if(Number.isFinite(time))(archiveFmt(f)==='MoTeC'?M:D).push({f,time});
  }
  // references of a shop: the two formats have the same name («GO V1.4 … MOTEC.ld», «GO V1.4 … DuckDB.duckdb») and no common date
  const names=new Map();
  for(const f of files)if(!f.collision&&!f.changed&&!f.w&&ldIsRef(f.p)){const k=archiveStem(f.p);if(!names.has(k))names.set(k,[]);names.get(k).push(f);}
  for(const g of names.values())if(g.length===2&&archiveFmt(g[0])!==archiveFmt(g[1])){out.set(g[0].p,g[1]);out.set(g[1].p,g[0]);}
  M.sort((a,b)=>a.time-b.time);D.sort((a,b)=>a.time-b.time);
  const near=new Map();let from=0;
  const add=(a,b)=>{if(!near.has(a))near.set(a,[]);near.get(a).push(b);};
  for(const d of D){
    while(from<M.length&&M[from].time<d.time-RUN_TOL)from++;
    for(let i=from;i<M.length&&M[i].time<=d.time+RUN_TOL;i++){
      const m=M[i];if(!runSameTrack(m.f.venue,d.f.venue)||carSame(m.f.car,d.f.car)===false)continue;
      add(m.f,d.f);add(d.f,m.f);
    }
  }
  for(const {f:d} of D){
    const a=near.get(d);if(a?.length!==1||near.get(a[0]).length!==1)continue;
    if(dec[srcKey({id:'ld:'+ldName(a[0].p)},{id:'ld:'+ldName(d.p)})]?.st==='split')continue;
    out.set(d.p,a[0]);out.set(a[0].p,d);
  }
  return out;
}
// what is known of a run, kept until the lists are read again or its session is opened
function archiveInfo(group,s){
  if(ARCH.infoAt!==LIBV.at){ARCH.info.clear();ARCH.infoAt=LIBV.at;}
  const k=group.map(f=>f.p).join('|')+'|'+(s?s.id+(s.best?.time||''):'');
  if(!ARCH.info.has(k))ARCH.info.set(k,runInfo(group,s,LIBV.res,LIBV.diary));
  return ARCH.info.get(k);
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
  // kept by the program or in this browser, still closed; gone = it was in the folders of the game and is not there any more
  for(const f of savedClosed())if(!byName.has(f.p))sources.push({...f,local:true});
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
    const info=archiveInfo(group,s);
    const m=s?.meta||group[0],venue=info.track||m.venue||group.map(x=>x.venue).find(Boolean)||(/^SET:\/([^/]+)\//.exec(f.p)||[])[1]||f.venue,car=info.car;
    const time=srcAbs({meta:m});
    const key=group.map(x=>(x.local?'mem:':'pc:')+x.p).join('|');
    const formats=group.map(archiveFmt),ref=!!(s&&typeof isRef==='function'&&isRef(s))||group.some(x=>ldIsRef(x.p));
    const date=m.date&&m.time?m.date+'  '+m.time.slice(0,5):f.t?libDate(f.t):'Data assente';
    if(info.res)used.add(info.res.r.p);
    rows.push({key,group,link,s,suggested,formats,ref,venue,car,date,info,short:info.short&&!s,time:Number.isFinite(time)?time:f.t||0,
      text:libNorm([venue,archiveTrack(venue),car,date,info.kind,...info.tyres,info.setup?.name,m.driver,...formats,...group.map(x=>x.p)].join(' '))});
  }
  // sessions with only the results: driven without recording the telemetry
  for(const r of LIBV.res||[]){
    const me=(r.me||[]).find(m=>m.laps?.some(l=>l[0]!=null));if(!me||used.has(r.p))continue;
    const d=new Date((me.t0||r.t)*1000),date=d.toLocaleDateString('it-IT',{day:'2-digit',month:'2-digit',year:'numeric'})+'  '+d.toTimeString().slice(0,5);
    const laps=me.laps.map(([time,et,tyre],i)=>({num:i,time,et,tyre})),times=laps.filter(l=>l.time!=null).map(l=>l.time),track=r.course||r.venue;
    const info={res:{r,me,sure:true,laps},setup:null,track,kind:resSessName(me.s),car:me.car,cls:me.cls,laps:laps.length,best:Math.min(...times),tyres:[...new Set(laps.map(l=>l.tyre).filter(Boolean))],pos:me.cpos||me.pos||null,n:me.n,times:laps,short:false};
    rows.push({key:'xml:'+r.p,xml:r,group:[],link:null,s:null,suggested:false,formats:[],ref:false,venue:track,car:me.car,date,info,short:false,
      time:Date.UTC(d.getFullYear(),d.getMonth(),d.getDate(),d.getHours(),d.getMinutes(),d.getSeconds())/1000,text:libNorm([track,r.venue,archiveTrack(track),me.car,date,info.kind,...info.tyres,'xml risultati',r.p].join(' '))});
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
  if($('#arSync'))$('#arSync').onclick=async e=>{const done=busyOn(e.currentTarget);try{await libLoad(true);}finally{done();}RENDER.lib();};
}
// Keep a selection per in-memory run. Do not retain obsolete lap indices on reimport.
const archivePicks=new WeakMap();
function archivePair(S,laps){
  const pair=archivePicks.get(S);
  if(pair&&pair.A!==pair.B&&[pair.A,pair.B].every(l=>laps.includes(l)))return pair;
  return lapPair(S,null,laps);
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

// an open reference of the same track (and not of another car, when both cars are known): the fastest one
const archiveRefFor=S=>lds().filter(R=>R!==S&&!R.sample&&isRef(R)&&R.best&&runSameTrack(S.meta.venue,R.meta.venue)&&
  (typeof carSame!=='function'||carSame(S.meta.car,R.meta.car)!==false)).sort((a,b)=>a.best.time-b.best.time)[0]||null;
function archiveFocus(S){
  const best=S.best||S.laps.find(l=>l.complete);
  if(!best){TW.SA=null;TW.SB=null;LAB.D=null;return;}
  const ref=isRef(S)?null:archiveRefFor(S);
  if(ref){Object.assign(TW,{SA:S,a:best.i,SB:ref,b:ref.best.i,cur:0,range:null,auto:false});
    Object.assign(LAB,{saved:null,D:null,z:0,d:null,peak:null,range:null,view:null,ask:null,lock:false,edit:false,cf:null,tab:0,mode:0});return;}
  twPair(S);Object.assign(TW,{cur:0,range:null,auto:!!TW.SB});
  Object.assign(LAB,{saved:null,D:null,z:0,d:null,peak:null,range:null,view:null,ask:null,lock:false,edit:false,cf:null,tab:0,mode:0});
}
function archiveOpen(S,page){
  $('#gSess').value=S.id;LS.set('sess',S.id);
  if($('#gSess').selectedOptions[0]?.hidden){LS.set('pro:car','');LS.set('pro:track','');proFilter(false);}
  if(TW.SA!==S||!S.laps.some(l=>l.i===TW.a&&l.complete))archiveFocus(S);
  if(page==='lab'||page==='sources'){LAB.tab=page==='lab'?0:2;LAB.mode=0;LAB.garage=false;proGo('lab');}
  else if(page==='ref')archiveUseRef(S);
  else if(page==='tel'){LS.set('pgrp:tel','tele');proGo('tel');}
  else proGo('dash');
}
// The user's own session to lay a reference on: the one in use, else the latest on the same track.
const archiveMine=R=>[active()?.S,...lds().slice().sort((a,b)=>srcAbs(b)-srcAbs(a))].find(S=>S&&S!==R&&!S.sample&&!isRef(S)&&S.best&&runSameTrack(S.meta.venue,R.meta.venue));
function archiveUseRef(R){
  const S=archiveMine(R),lap=R.best||R.laps.find(l=>l.complete);if(!S||!lap)return;
  $('#gSess').value=S.id;LS.set('sess',S.id);archiveFocus(S);LAB.D=null;
  Object.assign(TW,{SA:S,a:S.best.i,SB:R,b:lap.i,auto:false});LS.set('pgrp:tel','tele');proGo('tel');
}
// Read the ticked files, then open the session. Nothing else is read.
async function archiveLoad(row,btn,take){
  if(LIBV.opening)return;
  LIBV.opening=true;const done=busyOn(btn);await nextPaint();
  try{
    const opened=[],fail=(what,e)=>toast(what+' · '+e.message);
    for(const f of row.group){
      if(f.loaded||f.w||f.gone||f.changed||f.collision||!take[archiveFmt(f)==='DuckDB'?'db':'ld'])continue;
      try{
        const file=f.saved?null:await ldFetch(f.p);
        if(file&&file.size!==f.s)throw new Error('Il file è cambiato. Aggiorna la libreria e riprova.');
        const item=file?await addFile(file.name,await file.arrayBuffer(),{persist:true,from:file.from}):await savedOpen(f.p);
        if(ldIsRef(f.p))LS.set('ref:'+item.id,true);
        if(file){const seen=LS.get('ld:seen',{});seen[f.p]=f.t+':'+f.s;LS.set('ld:seen',seen);}
        opened.push(item);
      }catch(e){fail(archiveFmt(f),e);}
    }
    const xf=row.xml||row.info.res?.r;let xml=null;
    if(take.xml&&xf)try{xml=await addFile(ldName(xf.p),await resFetch(xf.p),{persist:true});}catch(e){fail('XML',e);}
    relink();learnPitLoss();
    let su=null;
    if(take.su&&take.svm)try{su=await libOpenSetup(take.svm);}catch(e){fail('Setup',e);}
    fillSelects();renderLib();if(su)$('#suFile').value=su.id;
    const loaded=row.group.map(f=>byId('ld:'+ldName(f.p))).filter(Boolean);
    const main=loaded.map(s=>byId(s.dupOf)||s),unique=[...new Set(main)];
    for(const s of unique){try{recordHistory(s);}catch(e){}if(su)archiveSetup(s,su,row.info.setup);}
    if(curView()!=='lib')return;
    const s=unique[0];
    if(!s){if(xml){$('#gSess').value=xml.id+'|0';LS.set('sess',xml.id+'|0');proGo('dash');}return;}
    ARCH.key=archiveRows().find(x=>x.s===s)?.key||'';
    if(!opened.length&&!xml&&!su)return;
    if(unique.length>1)toast('MoTeC e DuckDB non coincidono nella velocità: restano due sessioni separate');
    // a reference never takes the place of the session in use: it goes under the own session of the same track, or it waits
    if(!row.ref)archiveOpen(s,'dash');
    else if(archiveMine(s))archiveOpen(s,'ref');
    else toast('Riferimento pronto: sarà A quando apri una tua sessione a '+archiveTrack(row.venue));
  }finally{LIBV.opening=false;done();if(curView()==='lib')RENDER.lib();}
}
// The setup of the diary is certain when its values are the ones of the file: changed in the garage without saving, or saved
// again later, it stays a suggestion and Setup Builder shows the differences.
function archiveSetup(S,su,seen){
  const f=(LIBV.svm||[]).find(x=>x.p.split('/').pop()===su.name),same=seen&&archiveSvm(seen.name)?.p===f?.p;
  if(same&&f&&!suUsedDiff(su,seen.vals).length)sesSetupSet(S,su,'confermato');else sesSetupSuggest(S,su);
}
const archiveSvm=name=>name?(LIBV.svm||[]).find(f=>f.p.replace(/\.svm$/i,'').toLowerCase()===String(name).toLowerCase())||null:null;
// setups that can go with the run: same track folder, no other car; the ones in use then first
function archiveSetups(r){
  const at=r.group[0]?.t||r.time;
  return (LIBV.svm||[]).filter(f=>f.p.includes('/')&&runSameTrack(f.p.split('/')[0],r.venue)&&(!r.car||libCarMatch(f.car,r.car)!==false))
    .sort((a,b)=>Number(a.t>at)-Number(b.t>at)||b.t-a.t).slice(0,80);
}
const ARCH_GIVES={
  ld:'Carico e grip delle gomme, forze delle sospensioni, camber e convergenza',
  db:'Energia virtuale, recupero, livelli di TC e ABS',
  xml:'Tempi ufficiali, mescola, contatti, avversari',
  su:'I valori dell\'assetto accanto alla telemetria'};
function archiveSources(r){
  const {ld,db,res,setup}=r.info,S=r.s,mb=f=>labF(f.s/1048576,f.s<10485760?1:0)+' MB',rows=[];
  const row=(k,name,note,state,extra='')=>rows.push(`<div class="arTake${state==='open'?' on':''}"><label><input type="checkbox" data-take="${k}"${state==='off'?' disabled':state==='open'?' checked disabled':ARCH_TAKE()[k]===false?'':' checked'}>
    <span><b>${name}</b><small>${esc(note)}</small><em>${ARCH_GIVES[k]}</em></span></label>${extra}</div>`);
  const file=(k,name,f)=>f&&row(k,name,f.loaded?'aperto':f.gone?'non è più sul PC':f.w?'LMU sta ancora scrivendo':f.changed||f.collision?'un file con lo stesso nome è già aperto':mb(f),f.loaded?'open':f.w||f.gone||f.changed||f.collision?'off':'');
  file('ld','MoTeC',ld);file('db','DuckDB',db);
  const x=r.xml||res?.r;
  if(S?.merged)row('xml','Risultati XML','uniti','open');
  else if(x)row('xml','Risultati XML',r.xml||res.sure?mb(x):mb(x)+' · stessa pista e ora, giri da verificare','');
  if(r.group.length&&!r.ref){
    const now=S?sesSetupGet(S):null,seen=archiveSvm(setup?.name),L=archiveSetups(r);
    if(now)row('su','Setup',now.name.replace(/\.svm$/i,'')+(now.st==='confermato'?'':' · da confermare'),'open');
    else if(L.length||setup){
      const cur=ARCH.su.get(r.key)??seen?.p??'',opts=[...(seen&&!L.includes(seen)?[seen]:[]),...L];
      row('su','Setup',setup?(seen?`usato in questa uscita`:`usato: ${setup.name.split('/').pop()}, file non trovato`):'scegli quello che avevi',cur?'':'off',
        opts.length?`<select id="arSu" aria-label="Setup della sessione"><option value="">Nessun setup</option>${opts.map(f=>`<option value="${esc(f.p)}"${f.p===cur?' selected':''}>${esc(f.p.split('/').pop().replace(/\.svm$/i,''))}${f===seen?' · in uso nel gioco':''}</option>`).join('')}</select>`:'');
    }
  }
  return rows;
}
const ARCH_TAKE=()=>LS.get('lib:take',{});
const archiveShop=r=>r.group.map(f=>shopOfFile(f.p)).find(Boolean)||'';
const archiveDay=r=>{
  const d=new Date(r.time*1000),day=x=>Date.UTC(x.getFullYear(),x.getMonth(),x.getDate())/864e5,n=day(new Date())-Math.floor(r.time/86400);
  return n===0?'Oggi':n===1?'Ieri':d.toLocaleDateString('it-IT',{timeZone:'UTC',weekday:'long',day:'numeric',month:'long',...(d.getUTCFullYear()===new Date().getFullYear()?{}:{year:'numeric'})});
};
const archiveClass=c=>({hyper:'Hypercar',gt3:'LMGT3',lmgt3:'LMGT3'})[String(c||'').toLowerCase()]||c||'';
// one line that says what the session was
function archiveFacts(r){
  const i=r.info,S=r.s;
  return [i.kind,r.date.replace(/\s+/,' '),i.tyres.length?i.tyres.join(' e '):'',S?.cond?.label||'',i.pos&&i.n>1?`${i.pos}° di ${i.n}`:''].filter(Boolean);
}
function archiveDetail(r){
  const {s,group,link}=r,i=r.info;
  const complete=s?s.laps.filter(l=>l.complete&&!l.dup):[],timed=s?archiveTimed(s):[],pair=s&&timed.length>1?archivePair(s,timed):null;
  const src=archiveSources(r),left=src.some(h=>!/ disabled/.test(h)),files=[...group.map(f=>f.p),...(i.res?[i.res.r.p]:[])];
  const plot=timed.length?archivePace(timed,s):archivePreview(r);
  const go=s?`<div class="arInfo"><div class="arLine"><h3>Vai a</h3>${complete.length?'<button class="arLink" data-open="sources" type="button">Confronta le fonti</button>':''}</div>
    <div class="arActions">${r.ref&&archiveMine(s)?'<button type="button" class="btn primary" data-open="ref">Usa come riferimento A</button>':''}
    <button type="button" class="btn${r.ref&&archiveMine(s)?'':' primary'}" data-open="${complete.length?'tel':'dash'}">${complete.length?'Telemetria':'Panoramica'}</button>
    ${pair?`<button type="button" class="btn" data-open="lab">Confronta G${pair.A.num} e G${pair.B.num}</button>`:''}${complete.length?'<button type="button" class="btn" data-open="dash">Panoramica</button>':''}</div>
    ${s.srcAmbiguous?'<p>Più registrazioni compatibili: scegli la coppia in Confronta le fonti</p>':''}</div>`:'';
  return `<div class="arInfo"><div class="arLine"><span>${esc(archiveDay(r))}${r.ref?' · Riferimento '+esc(archiveShop(r)):''}</span><strong>${s?'Aperta':r.xml?'Solo risultati':'Non aperta'}</strong></div>
    <h2>${esc(i.track||archiveTrack(r.venue))}</h2>
    <p class="arCar">${esc(r.ref?archiveRefName(r):[archiveCar(r.car)||'Auto non ancora scritta dal gioco',archiveClass(i.cls)].filter(Boolean).join(' · '))}</p><p class="arFacts">${archiveFacts(r).map(esc).join(' · ')}</p>${plot}</div>
    ${go}<div class="arInfo"><div class="arLine"><h3>${s?'Fonti':'Cosa vuoi aprire'}</h3>${left?`<button id="arRead" type="button" class="btn${s?'':' primary'}"${LIBV.opening?' disabled':''}>${s?'Aggiungi scelti':'Apri scelti'}</button>`:link?`<span>${link.P.src.pairs.length?link.P.src.pairs.length===1?'1 giro in comune':link.P.src.pairs.length+' giri in comune':'stessa uscita, senza giri completi'}</span>`:''}</div>
    <div class="arTakes">${src.join('')}</div>
    <details class="arFiles"><summary>File sul PC</summary>${files.map(p=>`<span>${esc(p)}</span>`).join('')}</details></div>`;
}
// laps, best lap and bars from the lists, before opening anything
function archivePreview(r){
  const i=r.info,arr=i.times.slice(-32),t=arr.filter(l=>l.time!=null).map(l=>l.time),lo=Math.min(...t),hi=Math.min(Math.max(...t),lo*1.07);
  const stat=`<div class="arLine arStat"><div><small>Miglior giro</small><b>${i.best?labTm(i.best):'—'}</b></div><div><small>Giri</small><b>${i.laps??'—'}</b></div></div>`;
  if(t.length<2)return stat+(i.best||r.ref?'':`<p>${i.laps===0||r.short?'Nessun giro cronometrato in questa uscita':'Giri e tempi compaiono quando apri il file'}</p>`);
  return stat+`<div class="arPace arStill" role="img" aria-label="Tempi dei giri: barre più alte per i giri più veloci">${arr.map(l=>`<span class="${l.time===lo?'arBest':l.time==null?'arNo':''}" title="G${l.num} · ${l.time!=null?labTm(l.time):'senza tempo'}"><i style="height:${l.time==null?4:Math.round(10+25*Math.max(0,Math.min(1,(hi-l.time)/Math.max(.001,hi-lo))))}px"></i><small>${arr.length<13?'G'+l.num:''}</small></span>`).join('')}</div>`;
}
function archivePace(laps,s){
  const arr=laps.slice(-32),good=arr.filter(l=>!l.invalid&&l.type==='lanciato');
  const times=(good.length?good:arr).map(l=>l.time),lo=Math.min(...times),hi=Math.max(...times);
  return `<div class="arLine arStat"><div><small>Miglior giro</small><b>${s.best?labTm(s.best.time):'—'}</b></div><div><small>Giri completi</small><b>${laps.length}</b></div></div>
    <div class="arPace" aria-label="${laps.length>32?'Ultimi 32 giri':'Tempi sul giro'}. Barre più alte per i giri più veloci">${arr.map(l=>`<button type="button" class="${l===s.best?'arBest':l.invalid?'arInv':''}" data-lap="${l.i}" title="Apri G${l.num} · ${labTm(l.time)}${l.invalid?' · non valido':''}" aria-label="Apri giro ${l.num} in telemetria">
    <i style="height:${Math.round(10+25*Math.max(0,Math.min(1,(hi-l.time)/Math.max(.001,hi-lo))))}px"></i><small>${arr.length<13?'G'+l.num:''}</small></button>`).join('')}</div>`;
}
// the two recordings of one run are one thing: «MoTeC + DuckDB»
const ARCH_CHIPS=r=>[...(r.formats.length===2&&(r.link||r.suggested)?[r.formats.join(' + ')]:r.formats),...(r.s?.merged||r.xml||r.info.res?['XML']:[])];
function archiveRender(el){
  if(ARCH.files&&isBridgeHost())return false;
  const rows=archiveRows(),q=libNorm(ARCH.q);
  const filters=[['mine','Le mie sessioni',r=>!r.ref],['both','MoTeC e DuckDB',r=>!r.ref&&(r.link||r.suggested)],['open','Aperte',r=>!r.ref&&r.s],['ref','Riferimenti',r=>r.ref]];
  const found=rows.filter(r=>!q||q.split(' ').every(t=>r.text.includes(t))),nShort=found.filter(r=>r.short&&!r.ref).length;
  const matches=ARCH.short?found:found.filter(r=>!r.short||r.ref);
  const list=matches.filter((filters.find(x=>x[0]===ARCH.filter)||filters[0])[2]),S=active()?.S||null;
  // a session just opened or imported is the one shown, wherever it stands in the list
  const at=S&&S!==ARCH.act?list.findIndex(r=>r.s===S):-1;ARCH.act=S;if(at>=0){ARCH.key=list[at].key;ARCH.limit=Math.max(ARCH.limit,at+1);}
  const shown=list.slice(0,ARCH.limit);
  const cur=shown.find(r=>r.key===ARCH.key)||shown.find(r=>r.s&&r.s===active()?.S)||shown[0];
  const scroll=$('#arList')?.scrollTop||0;
  if(cur)ARCH.key=cur.key;
  const row=(r,i)=>`${!i||archiveDay(shown[i-1])!==archiveDay(r)?`<div class="arDay">${esc(archiveDay(r))}</div>`:''}<button class="arEntry" type="button" data-row="${i}" aria-pressed="${r===cur}">
    <span><b>${esc(archiveTrack(r.venue))}</b><small>${esc(r.ref?archiveRefName(r):archiveCar(r.car)||'—')}</small></span>
    <span>${esc(r.date.split(' ').pop())}<small>${esc(r.info.kind||'')}</small></span>
    <span class="arChips">${ARCH_CHIPS(r).map(c=>`<i>${c}</i>`).join('')}<small class="${r.s?.srcAmbiguous?'arFlag':r.s?'arOk':''}">${r.s?.srcAmbiguous?'Da verificare':r.group.some(f=>f.w)?'In scrittura':r.s?'Aperta':r.group.every(f=>f.gone)?'Non più sul PC':''}</small></span>
    <span class="arTime">${r.info.best?labTm(r.info.best):'—'}<small>${r.info.laps==null?'':r.info.laps===1?'1 giro':r.info.laps+' giri'}</small></span><span class="arArrow" aria-hidden="true">›</span></button>`;
  const empty=rows.length?`<h2>Nessuna corrispondenza</h2><p>Cambia la ricerca o rimuovi i filtri.</p><button class="btn" type="button" id="arClear">Rimuovi filtri</button>`:
    `<h2>Apri la prima sessione</h2><p>Trascina un file MoTeC (.ld) o DuckDB. Se hai entrambi, importali insieme. I risultati XML e il setup SVM sono facoltativi.</p>${isBridgeHost()?'<button type="button" class="btn" data-archive="files">Controlla cartelle LMU</button>':'<button type="button" class="btn" id="arFirst">Scegli telemetria</button>'}`;
  el.innerHTML=archiveHeader()+`${LIBV.err&&LIBV.err!=='nobridge'?'<p role="status" class="warnbar"><b>Cartelle LMU non lette.</b> '+esc(LIBV.err.charAt(0).toUpperCase()+LIBV.err.slice(1))+(/[.!?]$/.test(LIBV.err)?'':'.')+'</p>':''}
    <div class="arFilters"><label>Cerca<input type="search" id="arQ" placeholder="Pista, pilota, data o file" value="${esc(ARCH.q)}"></label>
    <div class="arTabs" role="group" aria-label="Filtra sessioni">${filters.map(([id,n,p])=>`<button type="button" data-fil="${id}" aria-pressed="${ARCH.filter===id}">${n} <small>${matches.filter(p).length}</small></button>`).join('')}</div>
    ${nShort?`<label class="chk arShort"><input type="checkbox" id="arShort"${ARCH.short?' checked':''}> Anche le uscite senza giri <small>${nShort}</small></label>`:''}</div>
    ${cur?`<div class="arGrid"><section class="arStack" aria-label="Elenco delle sessioni">
    <div class="arPane"><div class="arEntry arCols"><span>Pista e auto</span><span>Ora</span><span>Fonti</span><span>Miglior giro</span><span></span></div>
    <div id="arList">${shown.map(row).join('')}${list.length>shown.length?'<button id="arMore" type="button" class="btn">Mostra altre sessioni</button>':''}</div>
    <div class="arFoot">${shown.length} di ${list.length}${SAVED.left?` · riapro altri ${SAVED.left} file`:''} · ${isBridgeHost()?'Cartelle LMU e importazioni':'Importazioni di questo browser'}</div></div>${archiveLapTable(cur)}</section>
    <aside class="arPane" id="arDetail" aria-label="Sessione selezionata">${archiveDetail(cur)}</aside></div>`:`<div class="arPane arEmpty">${empty}</div>`}`;
  archiveBindHeader(el);
  const render=(selector)=>{RENDER.lib();if(selector)$(selector)?.focus({preventScroll:true});};
  const L=$('#arList');if(L){L.scrollTop=scroll;const b=at>=0&&L.querySelector('[aria-pressed="true"]');if(b){const y=b.getBoundingClientRect().top-L.getBoundingClientRect().top;if(y<0||y+b.offsetHeight>L.clientHeight)L.scrollTop+=y-L.clientHeight/3;}}
  el.querySelectorAll('[data-row]').forEach(b=>b.onclick=()=>{ARCH.key=shown[+b.dataset.row].key;render(`[data-row="${b.dataset.row}"]`);});
  el.querySelectorAll('[data-fil]').forEach(b=>b.onclick=()=>{ARCH.filter=b.dataset.fil;ARCH.limit=60;render(`[data-fil="${ARCH.filter}"]`);if($('#arList'))$('#arList').scrollTop=0;});
  $('#arQ').oninput=e=>{const i=e.target.selectionStart;ARCH.q=e.target.value;ARCH.limit=60;render('#arQ');$('#arQ').setSelectionRange(i,i);if($('#arList'))$('#arList').scrollTop=0;};
  if($('#arMore'))$('#arMore').onclick=()=>{ARCH.limit+=60;render(`[data-row="${shown.length}"]`);$('#arList [data-row]:focus')?.scrollIntoView({block:'nearest'});};
  if($('#arClear'))$('#arClear').onclick=()=>{ARCH.q='';ARCH.filter='mine';ARCH.short=true;render('#arQ');};
  if($('#arFirst'))$('#arFirst').onclick=()=>$('#fileIn').click();
  if($('#arShort'))$('#arShort').onchange=e=>{ARCH.short=e.target.checked;render('#arShort');};
  if($('#arSu'))$('#arSu').onchange=e=>{ARCH.su.set(cur.key,e.target.value);render('#arSu');};
  const takes=[...el.querySelectorAll('[data-take]:not(:disabled)')],ready=()=>{const b=$('#arRead');if(b)b.disabled=LIBV.opening||!takes.some(t=>t.checked);};
  takes.forEach(t=>t.onchange=()=>{LS.set('lib:take',{...ARCH_TAKE(),[t.dataset.take]:t.checked});ready();});ready();
  if($('#arRead'))$('#arRead').onclick=e=>archiveLoad(cur,e.currentTarget,{...Object.fromEntries(takes.map(t=>[t.dataset.take,t.checked])),svm:$('#arSu')?.value||''});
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
    archiveFocus(cur.s);twPair(cur.s,cur.s.laps.find(l=>l.i===+b.dataset.lap));archiveOpen(cur.s,'tel');
  });
  return true;
}
