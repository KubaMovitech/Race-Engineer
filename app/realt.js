// ================= AGAINST THE REAL TIMES: a race of WEC or ELMS from its official timing file (page Progressi) =================
// The user imports the «Analysis» table of the timing site (one line per lap). Kept: one short line per car. Never the drivers' names.
// Race pace = median of the clean laps: no yellow flag or safety car, no pit lap, no lap out of the pits; then the outliers (1.5 times the interquartile range, from 8 laps up).
const RT_MIN=5,RT_MAX=12;   // fewest clean laps for a pace; races kept
const rtSec=t=>{const p=String(t||'').trim();if(!/^\d+(:\d+)*([.,]\d+)?$/.test(p))return NaN;return p.replace(',','.').split(':').reduce((a,x)=>a*60+(+x),0);};
const rtQ=(s,q)=>s[Math.min(s.length-1,Math.floor(s.length*q))];
const rtMed=a=>{const s=a.filter(Number.isFinite).sort((x,y)=>x-y),n=s.length;return n?(n%2?s[n>>1]:(s[n/2-1]+s[n/2])/2):NaN;};
function rtClass(c){c=String(c||'');return /hyper|\bhyp\b|lmh|lmdh|\bgtp\b/i.test(c)?'HY':/gt3|gtd/i.test(c)?'GT3':/gte|gtlm/i.test(c)?'GTE':/lmp2/i.test(c)?'LMP2':/lmp3/i.test(c)?'LMP3':null;}
function rtParse(text){const L=String(text).replace(/^\uFEFF/,'').split(/\r?\n/);const sep=(L[0].match(/;/g)||[]).length>=(L[0].match(/,/g)||[]).length?';':',';
  const cut=l=>l.split(sep).map(x=>x.trim().replace(/^"|"$/g,'')),H=cut(L[0]).map(x=>x.toUpperCase()),at=k=>H.indexOf(k);
  if(['NUMBER','LAP_NUMBER','LAP_TIME'].some(k=>at(k)<0))return null;
  const G=new Map();for(let i=1;i<L.length;i++){if(!L[i].trim())continue;const c=cut(L[i]),v=k=>at(k)<0?'':c[at(k)]||'';const n=v('NUMBER');if(!n)continue;
    if(!G.has(n))G.set(n,{n,team:v('TEAM'),mf:v('MANUFACTURER'),raw:v('CLASS'),L:[]});
    G.get(n).L.push({lap:+v('LAP_NUMBER'),t:rtSec(v('LAP_TIME')),s:['S1','S2','S3'].map(k=>rtSec(v(k))),flag:v('FLAG_AT_FL').toUpperCase(),pit:v('PIT_TIME'),box:v('CROSSING_FINISH_LINE_IN_PIT').toUpperCase()==='B'});}
  const r3=x=>Number.isFinite(x)?+x.toFixed(3):null,cars=[];
  for(const g of G.values()){let K=g.L.filter((l,i)=>l.t>0&&l.lap!==1&&(!l.flag||l.flag==='GF'||l.flag==='FF')&&!l.pit&&!l.box&&!(i&&g.L[i-1].box));
    if(K.length>=8){const s=K.map(l=>l.t).sort((a,b)=>a-b),a=rtQ(s,.25),b=rtQ(s,.75),d=1.5*(b-a);K=K.filter(l=>l.t>=a-d&&l.t<=b+d);}
    if(K.length<RT_MIN)continue;const s=K.map(l=>l.t).sort((a,b)=>a-b);
    cars.push({n:g.n,team:g.team,mf:g.mf,raw:g.raw,cls:rtClass(g.raw),laps:K.length,best:r3(s[0]),med:r3(rtMed(s)),s:[0,1,2].map(i=>r3(rtMed(K.map(l=>l.s[i]))))});}
  return {cars:cars.sort((a,b)=>a.med-b.med),all:G.size,laps:[...G.values()].reduce((a,g)=>a+g.L.length,0)};}
// the class: median of the cars' medians, and the fastest lap
function rtField(cars,cls){const C=cars.filter(c=>c.cls===cls);return C.length?{n:C.length,med:rtMed(C.map(c=>c.med)),best:Math.min(...C.map(c=>c.best)),top:C[0].med,s:[0,1,2].map(i=>rtMed(C.map(c=>c.s[i]??NaN)))}:null;}
// sector by sector only if the lines are in the same place: each sector must take the same share of the lap, within one point in a hundred
function rtSectors(mine,ref){if(!mine||!ref||[...mine,...ref].some(x=>!(x>0)))return null;const a=mine.reduce((x,y)=>x+y),b=ref.reduce((x,y)=>x+y);
  return mine.every((x,i)=>Math.abs(x/a-ref[i]/b)<=.01)?mine.map((x,i)=>x-ref[i]):null;}
// the user's side: pace of the latest session with enough laps, best lap ever (page Progressi)
function rtMine(list){if(!list.length)return null;const L=[...list].sort((a,b)=>b.date-a.date),p=L.find(h=>h.n>=RT_MIN&&h.pace>0)||null,b=L.reduce((a,h)=>h.best<a.best?h:a);return {pace:p?p.pace:NaN,at:p,best:b.best};}

if(typeof RENDER!=='undefined')(function(){
  const trkOf=v=>bopTrack(v)||String(v||'').replace(/_/g,' '),pct=(a,b)=>`${numIt(Math.abs(a-b)/b*100,1)}%`,gap=(a,b)=>`${fsign(a-b,3)} s`,Q={race:'',cls:''};
  const trks=()=>[...new Set([...BOP_TRK.map(x=>x[1]),...Object.values(LS.get('hist',{})).map(h=>trkOf(h.key.split('|')[0]))])].filter(Boolean).sort();
  const pick=()=>{let i=$('#rtFile');if(!i){i=document.createElement('input');i.type='file';i.id='rtFile';i.accept='.csv';i.hidden=true;document.body.append(i);i.onchange=()=>{const f=i.files[0];i.value='';if(f)rtImport(f);};}i.click();};
  async function rtImport(f){let R=null;try{R=rtParse(await f.text());}catch(e){console.error(e);}
    if(!R)return toast(tr('Errore: questo CSV non è la tabella «Analysis» dei tempi ufficiali'));if(!R.cars.length)return toast(tr('Errore: in questo file nessuna macchina ha almeno 5 giri puliti'));
    let m=$('#mReal');if(!m){m=document.createElement('div');m.className='modal';m.id='mReal';m.hidden=true;document.body.append(m);}
    const nm=f.name.replace(/\.csv$/i,'').replace(/[_-]+/g,' ').replace(/^\d+ /,'').trim(),T=trks(),t=bopTrack(f.name)||trkOf(($('#pgKey')?.value||'').split('|')[0]);
    m.innerHTML=`<div class="mbox"><div class="panel-h"><h2>${tr('Tempi ufficiali')}</h2><button class="btn" type="button" data-close>${tr('Chiudi')}</button></div>
      <p>${R.cars.length} ${tr('macchine con un passo misurabile')}${R.all>R.cars.length?`, ${R.all-R.cars.length} ${tr('con meno di 5 giri puliti')}`:''}. ${tr('Il file non dice su che pista si è corso: controlla qui.')}</p>
      <div class="rtf"><label class="f">${tr('Pista')}<select id="rtTrk">${T.includes(t)?'':`<option value="" selected>${tr('Scegli la pista')}</option>`}${T.map(x=>`<option${x===t?' selected':''}>${esc(x)}</option>`).join('')}</select></label><label class="f">${tr('Nome della gara')}<input id="rtName" maxlength="60" value="${esc(nm)}"></label></div>
      <div class="row"><button class="btn primary" type="button" id="rtSave">${tr('Salva la gara')}</button></div></div>`;
    $('#rtSave').onclick=()=>{if(!$('#rtTrk').value){$('#rtTrk').focus();return toast(tr('Errore: scegli la pista della gara'));}   // the official file does not say it: never a guess
      const name=$('#rtName').value.trim()||tr('Gara'),trk=$('#rtTrk').value,L=LS.get('real',[]).filter(r=>!(r.name===name&&r.trk===trk)),id=Date.now();L.push({id,name,trk,cars:R.cars});
      LS.set('real',L.slice(-RT_MAX));Q.race=String(id);Q.cls='';closeModal(m);toast(tr('Salvata:')+' '+name);if(curView()==='prog')RENDER.prog();};
    openModal('#mReal');}
  window.rtImport=rtImport;
  function draw(){const body=$('#pgBody'),key=$('#pgKey')?.value;if(!body)return;body.querySelector('#rtBox')?.remove();if(!key)return;
    const [venue,car]=key.split('|'),trk=trkOf(venue),All=LS.get('real',[]),L=All.filter(r=>r.trk===trk),box=document.createElement('div');box.id='rtBox';box.className='panel';
    const head=x=>`<div class="panel-h"><h3>${tr('Contro i tempi veri')}</h3><div class="row">${x}<button class="btn" type="button" id="rtAdd">${tr('Importa una gara')}</button></div></div>`;
    if(!L.length){box.innerHTML=head('')+`<p>${tr('Confronta il tuo passo con una gara vera del WEC o dell\'ELMS')}${All.length?` ${tr('a')} ${esc(trk)}`:''}.</p>
        <ol class="rtw"><li>${tr('Apri il sito dei tempi ufficiali:')} <a href="https://fiawec.alkamelsystems.com/" target="_blank" rel="noopener">WEC</a> ${tr('o')} <a href="https://elms.alkamelsystems.com/" target="_blank" rel="noopener">ELMS</a>.</li><li>${tr('Scegli la gara, apri l\'ultima ora e accanto ad «Analysis» premi l\'icona della tabella: scarica un CSV.')}</li><li>${tr('Importalo qui. L\'app tiene solo squadre e tempi, mai i nomi dei piloti.')}</li></ol>`;}
    else{const R=L.find(r=>String(r.id)===Q.race)||L.at(-1),C=[...new Set(R.cars.map(c=>c.cls||c.raw))],me=bopCar(car),cl=C.includes(Q.cls)?Q.cls:C.includes(me?.cls)?me.cls:C[0],K=R.cars.filter(c=>(c.cls||c.raw)===cl),F=rtField(R.cars.map(c=>({...c,cls:c.cls||c.raw})),cl);
      const M=rtMine(Object.values(LS.get('hist',{})).filter(h=>h.key===key)),mf=String(me&&bopRow(me.cls,me.model,trk)?.mfr||'').toLowerCase(),same=c=>!!mf&&cl===me.cls&&String(c.mf).toLowerCase().includes(mf),has=Number.isFinite(M?.pace);
      const S=active()?.S;let sec=null,mine=null;if(S&&histKey(S)===key){const X=S.laps.filter(l=>l.complete&&l.type==='lanciato'&&!l.invalid&&l.time<=S.best?.time*1.05).map(l=>enLapSectors(S,l)).filter(Boolean);if(X.length>=RT_MIN){mine=[0,1,2].map(i=>rtMed(X.map(x=>x[i])));sec=rtSectors(mine,F.s);}}
      const name=c=>BOP_CLS[c]||c,row=c=>c.me?`<tr class="rtme"><td class="l"><b>${tr('Tu')}</b></td><td class="l">${esc(car)}</td><td>${c.laps}</td><td>${fmtLap(c.med)}</td><td>${tr('tuo passo')}</td><td>${fmtLap(M.best)}</td></tr>`
        :`<tr class="${same(c)?'rtsm':''}"><td class="l">#${esc(c.n)}</td><td class="l">${esc(c.team)}${c.mf?` <span class="muted">${esc(c.mf)}</span>`:''}</td><td>${c.laps}</td><td>${fmtLap(c.med)}</td><td>${has?gap(M.pace,c.med):'—'}</td><td>${fmtLap(c.best)}</td></tr>`;
      const rows=has?[...K,{me:1,med:M.pace,laps:M.at.n}].sort((a,b)=>a.med-b.med):K;
      box.innerHTML=head(`${L.length>1?`<select id="rtRace" aria-label="${tr('Gara')}">${L.map(r=>`<option value="${r.id}"${r===R?' selected':''}>${esc(r.name)}</option>`).join('')}</select>`:`<span class="muted">${esc(R.name)}</span>`}<select id="rtCls" aria-label="${tr('Classe')}">${C.map(c=>`<option value="${esc(c)}"${c===cl?' selected':''}>${esc(name(c))}</option>`).join('')}</select>`)
        +(me&&!C.includes(me.cls)?`<div class="note">${tr('In questa gara la tua classe non c\'è: scegli tu con chi confrontarti.')}</div>`:'')
        +`<p class="rth">${has?`<b>${gap(M.pace,F.med)}</b> ${tr('sul passo')} (${pct(M.pace,F.med)}): ${tr('il tuo')} ${fmtLap(M.pace)}, ${tr('la mediana')} ${esc(name(cl))} ${fmtLap(F.med)}`:tr('Il tuo passo non è misurabile: serve una sessione con almeno 5 giri lanciati validi.')}</p>
        <p class="muted">${tr('Sul giro secco:')} ${gap(M.best,F.best)} ${tr('dal più veloce della gara')} (${fmtLap(F.best)}).${sec?` ${tr('Per settore, sul passo:')} ${sec.map((d,i)=>`S${i+1} ${gap(d,0)}`).join(', ')}.`:mine?` ${tr('I settori del gioco non finiscono dove finiscono quelli veri: non li confronto.')}`:''}</p>
        <div class="tw rtt"><table><thead><tr><th class="l">N.</th><th class="l">${tr('Squadra')}</th><th>${tr('Giri')}</th><th>${tr('Passo')}</th><th>${tr('Tu')}</th><th>${tr('Migliore')}</th></tr></thead><tbody>${rows.map(row).join('')}</tbody></table></div>
        <p class="muted small">${tr('Passo = mediana dei giri puliti: senza bandiere gialle, safety car, soste e uscite dai box. In una gara vera ci sono traffico, consumi e più piloti, e il file non dice che tempo faceva: guarda il distacco, non la costanza.')} <button class="btn" type="button" id="rtDel">${tr('Togli questa gara')}</button></p>`;
      const on=(q,k)=>{const e=box.querySelector(q);if(e)e.onchange=()=>{Q[k]=e.value;if(k==='race')Q.cls='';draw();};};on('#rtRace','race');on('#rtCls','cls');
      box.querySelector('#rtDel').onclick=()=>{LS.set('real',LS.get('real',[]).filter(r=>r.id!==R.id));Q.race='';draw();toast(tr('Gara tolta'));};}
    box.querySelector('#rtAdd').onclick=pick;body.append(box);}
  const r0=RENDER.prog;RENDER.prog=(...a)=>{const r=r0(...a);try{draw();}catch(e){console.error(e);}return r;};
  // a timing file dropped with the others
  const h0=window.handleFiles;window.handleFiles=handleFiles=async function(files){const F=[...files],C=F.filter(f=>/\.csv$/i.test(f.name));if(!C.length)return h0(files);const O=F.filter(f=>!C.includes(f));if(O.length)await h0(O);await rtImport(C[0]);};
})();
