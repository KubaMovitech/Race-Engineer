// ================= 2.28: Race Engineer › bilanciamento per fase =================
// Understeer and oversteer read from the data, corner by corner and phase by phase (enHandling, engine.js), shown as:
//  · a table phase × corner speed, so you see at once where the car is out of balance;
//  · one card per symptom, ten points each: problem · corner, phase and speed · numeric evidence · frequency ·
//    probable cause · reliability · current setup value · recommended change · benefits and trade-offs · how to verify;
//  · the class of each finding: guida · setup · misto · esterno · dati insufficienti. Only «setup» and «misto» get a setup
//    change; the others get a driving note or nothing. Changes are directions read from EN_FIX (never values or clicks);
//    the current value comes from the loaded .svm, when it is there;
//  · the driver's profile (saved): it reorders the proposed changes, it never hides a measured symptom.
// Reliability is the shared one (chqReliability, chq.js), with the symptom's lap-to-lap values as repeatability.
// Called by the Race Engineer renderer (ui44.js) after its own blocks; it wraps nothing.

const ENGD_K={us:'Sottosterzo',os:'Sovrasterzo'};
const ENGD_V={guida:['Guida','dipende da come guidi la curva'],setup:['Setup','ripetuto e indipendente dalla guida'],misto:['Misto','ripetuto e legato anche alla guida'],
  esterno:['Esterno','condizioni diverse tra i giri'],dati:['Dati insufficienti','troppo pochi giri o sintomo non ripetuto']};
const ENGD_PH={ing:['Ingresso','frenata, rilascio e inserimento'],cen:['Centro curva','percorrenza e corda'],usc:['Uscita','trazione']};
const engIn=g=>g==='cen'?tr('a centro curva'):tr('in')+' '+tr(ENGD_PH[g][0]).toLowerCase();
const ENGD_DRIVE={'us:ing':'frena un filo prima e rilascia il freno più gradualmente fino all\'inserimento','us:cen':'porta meno velocità a centro curva e sterza in modo più progressivo',
  'us:usc':'apri il gas più gradualmente finché le ruote non sono dritte','os:ing':'rilascia il freno più dolcemente e scala le marce con meno aggressività',
  'os:cen':'tieni il gas più costante in percorrenza','os:usc':'apri il gas più gradualmente in uscita'};
const ENGD_CLP={lenta:'lente',media:'medie',veloce:'veloci'};
const engProf=()=>Object.assign({},EN_PROF_DEF,LS.get('eng:prof',{}));

function engDiag(el,S,D,laps){const old=el.querySelector('#engPh');if(old)old.remove();
  const at=el.querySelector('.pre')||el.querySelector('.ehead');if(!at||!laps.length)return;
  let H;try{H=enHandling(S,laps,laps[0]);}catch(e){console.error(e);return;}
  const prof=engProf();const RL=chqReliability(S,laps,'bal',{});const su=D.su||null;
  const box=document.createElement('div');box.id='engPh';box.className='panel engph';
  const profHTML=`<details class="engprof"><summary>${tr('Profilo pilota')}</summary><p class="muted small">${tr('Le priorità riordinano le modifiche proposte: quelle che vanno contro il profilo scendono in fondo e sono segnalate. Un problema misurato non viene mai nascosto.')}</p>
    <div class="engprofl">${Object.entries(EN_PROF_L).map(([k,[n,d]])=>`<label class="chk"><input type="checkbox" data-pf="${k}"${prof[k]===EN_PROF_DEF[k]?' checked':''}> <b>${tr(n)}</b> <span class="muted">${tr(d)}</span></label>`).join('')}</div></details>`;
  if(!H.ok){box.innerHTML=`<div class="panel-h"><h3>${tr('Bilanciamento per fase')}</h3></div><p class="muted">${tr(H.why||'dati non sufficienti')}</p>${profHTML}`;at.after(box);engProfBind(box);return;}
  const items=H.items;const cnt={};items.forEach(i=>cnt[i.verdict]=(cnt[i.verdict]||0)+1);
  // phase × speed: how many corners show each symptom (dati insufficienti counted apart)
  const cell=(g,cl)=>{const L=items.filter(i=>i.grp===g&&i.cls===cl);const real=L.filter(i=>i.verdict!=='dati');const bt=x=>`<button type="button" class="engcell" data-why="${g}|${cl}" title="${esc(tr('Cause possibili e cosa provare in questa fase'))}">${x}</button>`;if(!L.length)return `<td class="ok">${bt('—')}</td>`;
    const us=real.filter(i=>i.kind==='us').length,os=real.filter(i=>i.kind==='os').length,nd=L.length-real.length;
    return `<td class="${os?'os':us?'us':'nd'}">${bt(`${us?`<b class="cus">${us} ${tr(us===1?'curva in sottosterzo':'curve in sottosterzo')}</b>`:''}${os?`<b class="cos">${os} ${tr(os===1?'curva in sovrasterzo':'curve in sovrasterzo')}</b>`:''}${nd?`<small>${nd} ${tr('da confermare')}</small>`:''}`)}</td>`;};
  const mat=`<table class="engmat"><thead><tr><th></th>${['lenta','media','veloce'].map(c=>`<th>${tr('Curve')} ${tr(ENGD_CLP[c])}</th>`).join('')}</tr></thead><tbody>
    ${Object.keys(ENGD_PH).map(g=>`<tr><th>${tr(ENGD_PH[g][0])}<small>${tr(ENGD_PH[g][1])}</small></th>${['lenta','media','veloce'].map(c=>cell(g,c)).join('')}</tr>`).join('')}</tbody></table>`;
  const real=items.filter(i=>i.verdict!=='dati').slice(0,8),weak=items.filter(i=>i.verdict==='dati');
  // a corner chosen in Telemetria («Apri diagnosi»): its card first, or why there is none
  const fo=LS.get('eng:focus',null);const focus=fo&&Date.now()-fo.at<30*60e3?fo:null;const near=i=>focus&&Math.abs(i.dApex-focus.d)<60;
  const fi=focus?real.findIndex(near):-1;const fw=focus&&fi<0?weak.find(near):null;if(fi>=0)LS.set('eng:sel',fi);
  const sel=Math.min(+LS.get('eng:sel',0)||0,Math.max(0,real.length-1));
  const fban=focus?`<div class="engfocus"><span class="deeb">${tr('Da Telemetria')} · ${tr('curva')} ${focus.k} · ${focus.d} m</span><p>${fi>=0?tr('La diagnosi di questa curva è selezionata qui sotto.')
    :fw?`${tr(ENGD_K[fw.kind])} ${engIn(fw.grp)} ${tr('da confermare')}: ${esc(tr(fw.why||''))}.`
    :`${tr('In questa curva non c\'è sotto o sovrasterzo oltre le soglie nei giri analizzati')} (${esc(engLapsText(laps))}): ${tr('la causa della perdita')}${focus.ph?' '+tr('in')+' '+esc(tr(focus.ph).toLowerCase()):''} ${tr('resta indeterminata: nessuna prova la attribuisce alla guida o al setup. Confronta frenata, linea e gas in Driver Coach e ripeti tre passaggi comparabili.')}`}</p><button type="button" class="btn sm" data-unfocus>${tr('Chiudi')}</button></div>`:'';
  const tests=engTestsSync(S,H,laps,su);
  box.innerHTML=`<div class="panel-h"><h3>${tr('Bilanciamento per fase')}</h3><span class="muted small">${H.unit==='deg'?`${tr('angolo di deriva davanti meno dietro, rispetto ai')} ${esc(tr(H.cal.t))}`.replace('rispetto ai normale','rispetto al normale'):tr('sottosterzo da sterzo e G laterale, sovrasterzo da imbardata e G laterale')} · ${esc(engLapsText(laps))} · ${tr('affidabilità')} <span title="${esc(RL.why.join(' · '))}">${tr(RL.label)}</span></span></div>
    <div class="engsum">${Object.keys(ENGD_V).map(k=>`<span class="ev-${k}" title="${esc(tr(ENGD_V[k][1]))}"><b>${cnt[k]||0}</b>${tr(ENGD_V[k][0])}</span>`).join('')}</div>
    ${!H.yaw||!H.steer?`<p class="muted small">${!H.yaw?tr('Imbardata non disponibile o di verso incerto: il sovrasterzo non è misurabile in questa telemetria.'):tr('Sterzo non disponibile o di verso incerto: il sottosterzo non è misurabile in questa telemetria.')}</p>`:''}
    ${mat}
    <div id="engWhy"></div>
    ${fban}
    ${real.length?`<div class="engmd"><div class="engpri"><div class="engpri-h"><b>${tr('Priorità')}</b><span class="muted small">${esc(engLapsText(laps))}</span></div>
        ${real.map((i,n)=>`<button type="button" class="engpi${n===sel?' on':''}" data-n="${n}"><span><b>${tr(ENGD_K[i.kind])} · ${tr(ENGD_PH[i.grp][0]).toLowerCase()}</b><small>${tr('curva')} ${i.k} · ${tr('curve')} ${tr(ENGD_CLP[i.cls]||i.cls)} · ${i.hit}/${i.n} ${tr('giri')}</small></span><em class="ev-${i.verdict}">${tr(ENGD_V[i.verdict][0])}</em></button>`).join('')}
        <div class="engpp"><span class="deeb">${tr('Profilo pilota')}</span><p>${esc(engProfText(prof))}</p></div></div>
      <div class="engcards">${real.map((i,n)=>engCard(Object.assign(i,{_n:n}),S,laps,su,prof,H).replace('<div class="engc ','<div'+(n===sel?'':' hidden')+' data-n="'+n+'" class="engc ')).join('')}</div></div>`
      :`<p class="small">${items.length?tr('Nessun sintomo ripetuto abbastanza da dare un verdetto.'):tr('Nessun sotto o sovrasterzo oltre le soglie in questi giri.')}</p>`}
    ${engTestsHTML(tests,S)}
    ${weak.length?`<details class="engweak"><summary>${weak.length} ${tr(weak.length===1?'sintomo da confermare (prove non sufficienti)':'sintomi da confermare (prove non sufficienti)')}</summary>${weak.map(i=>`<div class="eokr"><b>${tr(ENGD_K[i.kind])} · ${tr(ENGD_PH[i.grp][0]).toLowerCase()} · ${tr('curva')} ${i.k}</b><span>${i.hit}/${i.n} ${tr('giri')} · ${engSize(i)}</span>${i.why?`<small>${esc(tr(i.why))}</small>`:''}</div>`).join('')}</details>`:''}
    ${profHTML}`;
  at.after(box);engProfBind(box);engWhyBind(box,items,su,prof);
  box.querySelector('[data-unfocus]')?.addEventListener('click',()=>{LS.set('eng:focus',null);box.querySelector('.engfocus')?.remove();});
  box.querySelectorAll('[data-plan]').forEach(b=>b.onclick=()=>{const i=real[+b.dataset.plan];if(!i)return;const F=enFixes(i,prof);const withV=su?F.filter(f=>setupVal(su,f.key,f.sec)!=null):F;
    const fx0=i.verdict==='setup'||i.verdict==='misto'?withV[0]||null:null;const T=LS.get('eng:tests',[]);
    if(T.some(t=>t.status==='da provare'&&t.car===(S.meta?.car||'')&&t.trk===(S.meta?.venue||'')&&t.kind===i.kind&&t.grp===i.grp&&Math.abs(t.d-i.dApex)<60)){toast(tr('Questa prova è già nel programma'));return;}
    T.push(enTestNew(i,S,fx0,fx0&&su?setupVal(su,fx0.key,fx0.sec):null));LS.set('eng:tests',T.slice(-40));toast(tr('Prova aggiunta al programma: si controlla da sola alla prossima sessione con questa auto e pista'));renderEng();});
  box.querySelectorAll('[data-tdel]').forEach(b=>b.onclick=()=>{LS.set('eng:tests',LS.get('eng:tests',[]).filter(t=>t.id!==b.dataset.tdel));renderEng();});
  box.querySelectorAll('.engpi').forEach(b=>b.onclick=()=>{const n=b.dataset.n;LS.set('eng:sel',+n);LS.set('eng:focus',null);box.querySelectorAll('.engpi').forEach(x=>x.classList.toggle('on',x===b));box.querySelectorAll('.engcards>[data-n]').forEach(c=>c.hidden=c.dataset.n!==n);});
  box.querySelectorAll('.etl').forEach(b=>b.onclick=()=>{const d=+b.dataset.d;showView('tele');setTimeout(()=>{const D2=TW.D;if(!D2)return;const c=D2.corners.reduce((m,x)=>!m||Math.abs(x.dApex-d)<Math.abs(m.dApex-d)?x:m,null);if(c)twZoomCorner(c);},500);});
  box.querySelectorAll('[data-gen]').forEach(b=>b.onclick=()=>{LS.set('su:tab','gen');$('#proNav .pn[data-n="setb"]')?.click();});}
// the test program: checked against this session (another session of the same car and track), saved with the result
const ENGT_ST={'da provare':['Da provare','info'],migliorata:['Migliorata','good'],peggiorata:['Peggiorata','bad'],inconcludente:['Inconcludente','warn']};
function engTestsSync(S,H,laps,su){const T=LS.get('eng:tests',[]);let ch=false;
  T.forEach(t=>{if(t.status!=='da provare')return;const r=t.lab&&typeof labTestCheck==='function'?labTestCheck(t,S):t.lab?null:enTestCheck(t,S,H,laps,su);if(r&&laps.length>=3){t.status=r.status;t.res={...r,at:Date.now()};ch=true;}});
  if(ch)LS.set('eng:tests',T);return T.filter(t=>(!t.car||t.car===(S.meta?.car||''))&&(!t.trk||t.trk===(S.meta?.venue||'')));}
function engTestsHTML(T,S){if(!T.length)return '';const d=ms=>new Date(ms).toLocaleDateString('it-IT',{day:'2-digit',month:'2-digit'});
  return `<div class="engtests"><div class="engpri-h"><b>${tr('Programma prove')}</b><span class="muted small">${tr('si controllano da sole alla prossima sessione con questa auto e pista')}</span></div>
    ${T.slice().reverse().map(t=>{const [sl,sc]=ENGT_ST[t.status]||[t.status,''];const r=t.res;
      return `<div class="engt"><em class="engts ${sc}">${tr(sl)}</em><div><b>${t.lab?esc(t.title||t.k):`${tr(ENGD_K[t.kind])} · ${tr(ENGD_PH[t.grp][0]).toLowerCase()} · ${tr('curva')} ${t.k}`}</b>
        <small>${t.fix?`${esc(tr(t.fix.label))}: ${esc(tr(t.fix.dir))}${t.fix.now!=null?` (${tr('era')} ${esc(t.fix.now)})`:''}`:tr('prova di guida')} · ${t.lab?`${tr('prima')}: ${tr('mediana')} ${fx(median(t.lab.before||[]),3)} s ${tr('su')} ${(t.lab.before||[]).length} ${tr('giri')}`:`${tr('prima')} ${enSz(t.before.size,t.unit)} ${tr('in')} ${Math.round(t.before.freq*100)}% ${tr('dei giri')}`} · ${tr('pianificata il')} ${d(t.at)}</small>
        ${r?`<small>${tr('Controllata il')} ${d(r.at)}: ${esc(tr(r.why||''))}${r.after?` · ${tr('ora')} ${enSz(r.after.size,t.unit)}`:''}${r.applied===false?` · <span class="warnc">${tr('il valore risulta ancora')} ${esc(r.value)}: ${tr('modifica non applicata?')}</span>`:r.applied?` · ${tr('valore')} ${esc(t.fix.now)} → ${esc(r.value)}`:''}</small>`
          :t.sid===S.id?`<small class="muted">${tr('Applica la modifica, fai 3–5 giri puliti e carica la nuova telemetria con il suo setup.')}</small>`:''}</div>
        <button type="button" class="btn icon sm" data-tdel="${esc(t.id)}" title="${esc(tr('Rimuovi dal programma'))}" aria-label="${esc(tr('Rimuovi dal programma'))}">✕</button></div>`;}).join('')}</div>`;}
// the driver profile in one sentence (what the priorities are ordered by)
function engProfText(prof){const L=Object.entries(EN_PROF_L).filter(([k])=>prof[k]===EN_PROF_DEF[k]).map(([k,[n,d]])=>(tr(n)+' '+tr(d)).toLowerCase());return L.length?L.join(', ').replace(/^./,c=>c.toUpperCase())+'.':tr('Nessuna preferenza: le modifiche sono in ordine di effetto.');}
function engProfBind(box){box.querySelectorAll('[data-pf]').forEach(i=>i.onchange=()=>{const p=LS.get('eng:prof',{});p[i.dataset.pf]=i.checked?EN_PROF_DEF[i.dataset.pf]:'libero';LS.set('eng:prof',p);
  const op=box.querySelector('.engprof')?.open;renderEng();if(op)$('#engPh .engprof')?.setAttribute('open','');});}
// what the laps show in that corner (hdAttach, cause.js): measured facts, not guesses
const engCauses=i=>(i.causes||[]).length?`<ul class="engca">${i.causes.map(c=>`<li>${esc(tr(c.t))}${c.ev?` <small>${esc(c.ev)}</small>`:''}</li>`).join('')}</ul>`:'';
// the panel under the table: one phase and one speed, possible causes · what these laps show · what to try, in order
function engWhyBind(box,items,su,prof){const el=box.querySelector('#engWhy');if(!el||typeof hdWhy!=='function')return;const LSK='eng:why';
  const real=items.filter(i=>i.verdict!=='dati');const f0=real[0]||items[0];let st=(LS.get(LSK,'')||'').split('|');if(!(ENGD_K[st[0]]&&ENGD_PH[st[1]]&&ENGD_CLP[st[2]]))st=f0?[f0.kind,f0.grp,f0.cls]:['us','cen','lenta'];
  const draw=()=>{const [kind,g,cl]=st,L=items.filter(i=>i.kind===kind&&i.grp===g&&i.cls===cl);const spin=L.map(i=>i.spin).find(Boolean)||null,tcOn=L.some(i=>i.tcOn);
    const F=enFixes({kind,grp:g,cls:cl,spin,tcOn},prof).filter(f=>!su||setupVal(su,f.key,f.sec)!=null);const W=hdWhy(kind,g,cl);
    box.querySelectorAll('.engcell').forEach(b=>b.setAttribute('aria-pressed',b.dataset.why===g+'|'+cl));
    el.innerHTML=`<div class="engwhy"><div class="engwh"><b>${tr(ENGD_K[kind])} ${engIn(g)} · ${tr('curve')} ${tr(ENGD_CLP[cl])}</b><div class="seg" role="group" aria-label="${esc(tr('Sintomo'))}">${Object.keys(ENGD_K).map(k=>`<button type="button" data-k="${k}" aria-pressed="${k===kind}">${tr(ENGD_K[k])}</button>`).join('')}</div></div>
      <div class="engwg"><section><h4>${tr('Cause possibili')}</h4><ul>${W.map(x=>`<li><em class="${x[1]}">${tr(x[1]==='guida'?'Guida':'Setup')}</em>${esc(tr(x[0]))}</li>`).join('')}</ul></section>
      <section><h4>${tr('Nei tuoi giri')}</h4>${L.length?L.slice(0,5).map(i=>`<div class="engwc"><b>${tr('Curva')} ${i.k}</b> <span class="muted">${engSize(i)} · ${i.hit}/${i.n} ${tr('giri')}${i.verdict==='dati'?' · '+tr('da confermare'):''}</span>${engCauses(i)||`<p class="muted small">${tr('Nessuna causa misurata: né bloccaggi, né pattinamento, né pedali fermi.')}</p>`}</div>`).join(''):`<p class="muted">${tr('In questi giri il sintomo non c’è in nessuna curva di questo tipo.')}</p>`}</section>
      <section><h4>${tr('Cosa provare, in ordine')}</h4><ol>${F.slice(0,6).map(f=>{const v=su?setupVal(su,f.key,f.sec):null;return `<li${f.clash?' class="clash"':''}><b>${esc(tr(f.label).replace(/^./,c=>c.toUpperCase()))}: ${esc(tr(f.dir))}</b>${v?` <span class="mono">${tr('ora')} ${esc(v)}</span>`:''}<small>+ ${esc(tr(f.gain))} · − ${esc(tr(f.cost))}${f.clash?' · '+tr('contro il tuo profilo'):''}</small></li>`;}).join('')}</ol>
        ${g==='usc'&&!spin?`<p class="muted small">${tr('Il differenziale in trazione non è in elenco: serve sapere quale ruota pattina, e in queste curve non si è visto pattinamento che si ripete.')}</p>`:''}</section></div>
      <p class="muted small engws">${tr('Una modifica alla volta. Le cause possibili e le direzioni vengono da')} ${HD_SRC.map(([n,u])=>`<a href="${u}" target="_blank" rel="noopener">${esc(n)}</a>`).join(' '+tr('e')+' ')}; ${tr('«Nei tuoi giri» è misurato sulla tua telemetria.')}</p></div>`;
    el.querySelectorAll('.seg button').forEach(b=>b.onclick=()=>{st=[b.dataset.k,g,cl];LS.set(LSK,st.join('|'));draw();el.querySelector(`[data-k="${b.dataset.k}"]`)?.focus();});};
  box.querySelectorAll('.engcell').forEach(b=>b.onclick=()=>{const [g,cl]=b.dataset.why.split('|');const here=items.filter(i=>i.grp===g&&i.cls===cl);const kind=here.length?(here.find(i=>i.verdict!=='dati')||here[0]).kind:st[0];st=[kind,g,cl];LS.set(LSK,st.join('|'));draw();});
  draw();}
const engSize=i=>i.unit==='deg'?`${tr(i.kind==='us'?'davanti':'dietro')} +${enSz(i.size,'deg')}`:`${i.kind==='us'?tr('sterzo'):tr('imbardata')} ${i.size>=0?'+':'−'}${enSz(i.size)}`;
function engCard(i,S,laps,su,prof,H){const ph=ENGD_PH[i.grp];const deg=i.unit==='deg',lim=enSz(i.lim,i.unit);
  const inp=i.grp==='usc'?tr('il tempo per arrivare a gas pieno'):tr('la velocità in frenata');
  const RL=i.verdict==='dati'?{label:'bassa',why:[tr('sintomo non ripetuto o troppo pochi giri')]}:chqReliability(S,laps,'bal',deg?{perLap:i.vals.slice(),tol:Math.max(.4,Math.abs(i.size)/2),dec:1,unit:'°'}:{perLap:i.vals.map(v=>v*100),tol:Math.max(8,Math.abs(i.size)*50),dec:0,unit:'%'});
  // 2. evidence, in the units of the data
  const ev=[deg?`${tr('in')} ${i.hit} ${tr('giri su')} ${i.n} ${tr(i.kind==='us'?'le ruote davanti scivolano':'le ruote dietro scivolano')} ${tr('oltre')} ${lim} ${tr('più del normale')} (${tr('di solito')} ${i.size>=0?'+':'−'}${enSz(i.size,'deg')}; ${esc(tr(H.cal.t))})`
      :i.kind==='us'?`${tr('sterzo')} +${enSz(i.size)} ${tr('a parità di traiettoria')} (${tr('rispetto alle altre curve dello stesso giro')}; ${tr('soglia')} ${lim})`
      :`${tr('imbardata')} +${enSz(i.size)} ${tr('oltre quella attesa dalla G laterale')} (${tr('soglia')} ${lim})`,
    deg?'':`${tr('mediana su')} ${i.n} ${tr('giri')}`,Number.isFinite(i.corr)?`${tr('legame con')} ${inp}: r = ${numIt(i.corr,2)}`:''].filter(Boolean);
  const src=deg?tr('misurato: velocità di ogni ruota sull\'asfalto'):i.kind==='us'?tr('derivato da sterzo e G laterale misurati'):tr('derivato da imbardata e G laterale misurate');
  // 5. probable cause from the verdict, with what the data cannot separate
  const C=H.C||{};const cause={setup:`${tr('si ripete in')} ${i.hit} ${tr('giri su')} ${i.n} ${tr('e non segue')} ${inp}: ${tr('bilanciamento del setup in questa fase')}`,
    misto:`${tr('si ripete in')} ${i.hit} ${tr('giri su')} ${i.n} ${tr('e cresce con')} ${inp}: ${tr('setup e guida insieme')}`,
    guida:`${tr('compare in')} ${i.hit} ${tr('giri su')} ${i.n} ${tr('e segue')} ${inp}: ${tr('dipende da come guidi la curva')}`,
    esterno:C.wetMix?tr('giri con asciutto e bagnato mischiati: non attribuibile al setup'):`${tr('pista cambiata di')} ${fx(C.tSpread,0)} °C ${tr('tra i giri: non attribuibile al setup')}`,
    dati:tr('troppo pochi giri confrontabili')}[i.verdict];
  const notes=[i.kerb?tr('in buona parte su cordolo: può essere il cordolo più che il bilanciamento'):'',i.dir?tr('cambio di direzione (chicane): il carico passa da un lato all\'altro'):''].filter(Boolean);
  // 7–9. current value and change: only for setup / misto; the profile orders the options
  const F=enFixes(i,prof);const withV=su?F.filter(f=>setupVal(su,f.key,f.sec)!=null):F;const fx0=(i.verdict==='setup'||i.verdict==='misto')?(withV[0]||null):null;
  const now=fx0&&su?setupVal(su,fx0.key,fx0.sec):null;
  const change=fx0?`<b>${esc(tr(fx0.label))}: ${esc(tr(fx0.dir))}</b>${i.verdict==='misto'?`<br><span class="muted">${tr('e in guida')}: ${esc(tr(ENGD_DRIVE[i.kind+':'+i.grp]))}</span>`:''}`
    :i.verdict==='guida'?`<b>${tr('Guida')}: ${esc(tr(ENGD_DRIVE[i.kind+':'+i.grp]))}</b><br><span class="muted">${tr('nessuna modifica al setup')}</span>`
    :`<span class="muted">${tr('Nessuna modifica: prima 3–5 giri puliti nelle stesse condizioni')}</span>`;
  const alt=fx0?withV.slice(1,3).map(f=>`${tr(f.label)}: ${tr(f.dir)}${f.clash?' ⚠':''}`).join(' · '):'';
  const verify=`${tr('Una modifica alla volta, poi 3–5 giri puliti nelle stesse condizioni e ricarica la telemetria')}: ${tr('in curva')} ${i.k} (${tr(ph[0]).toLowerCase()}) ${tr('il valore deve scendere sotto')} ${lim} ${tr('in almeno 4 giri su 5')}${fx0?`; ${tr('controlla anche')}: ${tr(fx0.cost)}`:''}.`;
  const row=(n,l,v)=>`<li><span>${n}. ${tr(l)}</span><div>${v}</div></li>`;
  const first={guida:'Prima prova · guida',setup:'Prima prova · setup',misto:'Prima prova · guida, poi setup',esterno:'Da verificare · condizioni esterne'}[i.verdict]||'Da verificare';
  return `<div class="engc ev-${i.verdict}"><div class="engch"><span class="deeb">${tr(first)}</span><b>${tr(ENGD_K[i.kind])} ${engIn(i.grp)} · ${tr('curva')} ${i.k}</b><span class="engv" title="${esc(tr(ENGD_V[i.verdict][1]))}">${tr(ENGD_V[i.verdict][0])}</span><span class="muted small">${i.hit} ${tr('giri su')} ${i.n}</span></div><ol>
    ${row(1,'Problema',`${tr(ENGD_K[i.kind])} ${engIn(i.grp)} (${tr(ph[1])})`)}
    ${row(2,'Curva, fase e velocità',`${tr('curva')} ${i.k} ${tr('a')} ${Math.round(i.dApex)} m · ${tr(ph[0]).toLowerCase()} · ${tr('curva')} ${tr(i.cls)}, ${Number.isFinite(i.vMin)?Math.round(i.vMin)+' km/h '+tr('al minimo'):''}`)}
    ${row(3,'Evidenza',`${ev.map(esc).join(' · ')}<small class="muted"> · ${esc(src)}</small>`)}
    ${row(4,'Frequenza',`${i.hit} ${tr('giri su')} ${i.n} (${Math.round(i.freq*100)}%)`)}
    ${row(5,'Causa probabile',esc(cause)+(notes.length?`<small class="warnc"> · ${esc(notes.join(' · '))}</small>`:'')+engCauses(i))}
    ${row(6,'Affidabilità',`<span title="${esc(RL.why.join(' · '))}">${tr(RL.label)}</span><small class="muted"> · ${esc(RL.why.slice(0,2).join(' · '))}</small>`)}
    ${row(7,'Valore attuale',fx0?(now?`${esc(tr(fx0.label))}: <span class="mono">${esc(now)}</span>`:`<span class="muted">${su?tr('non regolabile o non presente nel setup caricato'):tr('carica il setup (.svm) della sessione per vederlo')}</span>`):'<span class="muted">—</span>')}
    ${row(8,'Modifica consigliata',change+(alt?`<small class="muted"><br>${tr('in alternativa')}: ${esc(alt)}</small>`:''))}
    ${row(9,'Benefici e compromessi',fx0?`<span class="good">+ ${esc(tr(fx0.gain))}</span><br><span class="bad">− ${esc(tr(fx0.cost))}</span>${fx0.clash?`<small class="warnc"><br>⚠ ${tr('in contrasto con il profilo pilota')}</small>`:''}`:'<span class="muted">—</span>')}
    ${row(10,'Come verificare',esc(verify))}</ol>
    <div class="engcf"><button class="btn etl" type="button" data-d="${Math.round(i.dApex)}" title="${esc(tr('Apri la curva in Telemetria'))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h4l3-8 4 16 3-8h4"/></svg>${tr('Vedi tracce')}</button>
      ${fx0?`<button class="btn" type="button" data-gen="1" title="${esc(tr('Prepara una copia del setup con questa modifica'))}">${tr('Prepara il setup')}</button>`:''}
      ${i.verdict!=='esterno'?`<button class="btn primary" type="button" data-plan="${i._n}" title="${esc(tr('Salva la prova nel programma: alla prossima sessione con questa auto e pista il sintomo viene rimisurato'))}">${tr('Pianifica prova')}</button>`:''}</div></div>`;}

(function(){const st=document.createElement('style');st.textContent=`
.engph{margin-bottom:14px}.engph>.panel-h{display:flex;align-items:baseline;gap:12px;flex-wrap:wrap}
.engsum{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0 12px}.engsum span{display:flex;align-items:baseline;gap:6px;padding:4px 10px;border:1px solid var(--line);border-radius:var(--r1);font-size:var(--t2);color:var(--muted)}.engsum b{font:700 var(--t4) var(--f-mono);color:var(--ink)}
.engsum .ev-setup b,.engc.ev-setup .engv{color:var(--gold)}.engsum .ev-guida b,.engc.ev-guida .engv{color:var(--lapB,var(--ink2))}.engsum .ev-misto b,.engc.ev-misto .engv{color:var(--warn)}.engsum .ev-esterno b,.engc.ev-esterno .engv{color:#7FA7D9}
table.engmat{border-collapse:collapse;width:100%;margin-bottom:12px;font-size:var(--t2)}table.engmat th,table.engmat td{border:1px solid var(--line);padding:6px 8px;text-align:left;vertical-align:top}
table.engmat thead th{color:var(--muted);font-weight:600;font-size:var(--t1)}table.engmat tbody th{width:22%}table.engmat tbody th small{display:block;color:var(--muted);font-weight:400;font-size:var(--t1)}
table.engmat td b{display:block}table.engmat td small{color:var(--muted)}table.engmat td.os{background:rgba(255,90,95,.08)}table.engmat td.us{background:rgba(200,194,186,.07)}table.engmat .cos{color:#FF7A72}table.engmat .cus{color:var(--ink)}table.engmat td.ok{color:var(--faint)}
.engcards{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,520px),1fr));gap:10px}
.engc{border:1px solid var(--line);border-left:3px solid var(--line);border-radius:var(--r1);background:var(--panel2);padding:8px 12px}
.engc.ev-setup{border-left-color:var(--gold)}.engc.ev-misto{border-left-color:var(--warn)}.engc.ev-guida{border-left-color:var(--lapB)}.engc.ev-esterno{border-left-color:#7FA7D9}
.engch{display:flex;align-items:center;gap:10px}.engch b{font-size:var(--t4)}.engv{font-size:var(--t1);font-weight:600;padding:2px 8px;border:1px solid currentColor;border-radius:var(--r1)}.engch .etl{margin-left:auto}
.engc ol{list-style:none;margin:6px 0 0;padding:0;display:grid;gap:3px}.engc li{display:grid;grid-template-columns:170px 1fr;gap:8px;font-size:var(--t2);line-height:1.35;padding:3px 0;border-top:1px solid var(--grid)}
.engc li>span{color:var(--muted);font-size:var(--t1)}.engc .good{color:var(--good)}.engc .bad{color:var(--bad)}.engc .btn.sm{height:24px;padding:0 8px;font-size:var(--t1);margin-left:6px}
.engweak,.engprof{margin-top:10px;border-top:1px solid var(--line);padding-top:8px}.engweak summary,.engprof summary{cursor:pointer;font-weight:600;font-size:var(--t2)}
.engprofl{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:4px 14px}.engprofl label{font-size:var(--t2)}
@media (max-width:1300px){.engc li{grid-template-columns:130px 1fr}}
.engmd{display:grid;grid-template-columns:minmax(250px,1fr) minmax(0,2.1fr);gap:12px;align-items:start}
.engpri{display:flex;flex-direction:column;gap:4px;border:1px solid var(--line);border-radius:var(--r3);background:var(--panel2);padding:10px}
.engpri-h{display:flex;align-items:baseline;justify-content:space-between;gap:8px;padding:2px 4px 8px}.engpri-h b{font-size:var(--t4)}
.engpi{display:flex;align-items:center;gap:10px;width:100%;text-align:left;font:inherit;color:inherit;background:transparent;border:1px solid transparent;border-left:3px solid transparent;border-radius:var(--r2);padding:8px 10px;cursor:pointer}
.engpi:hover{background:rgba(255,255,255,.04)}.engpi.on{background:rgba(99,72,18,.32);border-color:rgba(139,106,47,.45);border-left-color:var(--gold)}
.engpi>span{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}.engpi b{font-size:var(--t3);font-weight:700}.engpi small{color:var(--muted);font-size:var(--t1);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.engpi em{font-style:normal;font-size:var(--t1);font-weight:700;padding:2px 7px;border:1px solid currentColor;border-radius:var(--r1);flex:none}
.engpi em.ev-setup{color:var(--gold)}.engpi em.ev-guida{color:var(--lapB,var(--ink2))}.engpi em.ev-misto{color:var(--warn)}.engpi em.ev-esterno{color:#7FA7D9}
.engpp{margin-top:8px;border-top:1px solid var(--line);padding:8px 4px 0}.engpp p{margin:4px 0 0;font-size:var(--t2);line-height:1.4;color:var(--muted)}
.engmd .engcards{grid-template-columns:1fr}.engmd .engc{border-radius:var(--r3);padding:12px 16px}
.engch{flex-wrap:wrap}.engch .deeb{flex:1 0 100%}.engch>.muted{margin-left:auto}
.deeb{font:700 var(--t1)/1.2 var(--f-body);letter-spacing:.14em;text-transform:uppercase;color:var(--gold)}
.engcf{display:flex;justify-content:flex-end;gap:8px;margin-top:10px;padding-top:10px;border-top:1px solid var(--line)}
.engcf .btn{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 14px;border-radius:var(--r2)}.engcf svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:2}
.dhero.ehero{margin-bottom:14px}.ehero .eset>b{font-size:var(--t4);line-height:1.25;white-space:normal;overflow-wrap:anywhere}
.engfocus{display:flex;flex-wrap:wrap;align-items:center;gap:4px 12px;margin:0 0 12px;padding:10px 14px;border:1px solid rgba(139,106,47,.45);border-left:3px solid var(--gold);border-radius:var(--r3);background:rgba(99,72,18,.16)}
.engfocus .deeb{flex:1 0 100%}.engfocus p{flex:1;margin:0;font-size:var(--t2)}
.engtests{margin-top:12px;border:1px solid var(--line);border-radius:var(--r3);background:var(--panel2);padding:10px 12px}
.engt{display:grid;grid-template-columns:auto 1fr auto;gap:10px;align-items:start;padding:8px 2px;border-top:1px solid var(--grid)}.engt b{font-size:var(--t3)}.engt small{display:block;color:var(--muted);font-size:var(--t1);line-height:1.4}
.engts{font-style:normal;font-size:var(--t1);font-weight:700;padding:2px 8px;border:1px solid currentColor;border-radius:var(--r1);white-space:nowrap}.engts.good{color:var(--good)}.engts.bad{color:var(--bad)}.engts.warn{color:var(--warn)}.engts.info{color:var(--lapB,var(--ink2))}
.engcell{display:block;width:100%;min-height:34px;padding:2px 4px;font:inherit;color:inherit;text-align:left;background:none;border:1px solid transparent;border-radius:var(--r1);cursor:pointer}.engcell:hover{background:rgba(237,195,124,.07)}.engcell[aria-pressed="true"]{border-color:rgba(237,195,124,.55);background:rgba(237,195,124,.08)}
.engwhy{margin:0 0 14px;padding:12px 14px;border:1px solid rgba(237,195,124,.28);border-radius:var(--r3);background:var(--panel2)}.engwh{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.engwh>b{font-size:var(--t4)}
.engwg{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px;margin-top:10px}.engwg h4{margin:0 0 6px;font-size:var(--t2);font-weight:600;color:var(--muted)}.engwg ul,.engwg ol{margin:0;padding:0;list-style:none;display:grid;gap:7px}.engwg li{font-size:var(--t2);line-height:1.4}
.engwg section>ul em{display:inline-block;margin-right:7px;padding:0 6px;border:1px solid currentColor;border-radius:var(--r1);font:600 var(--t1)/1.5 inherit;font-style:normal;color:var(--ink2)}.engwg section>ul em.setup{color:#edc37c}
.engwg ol{counter-reset:p}.engwg ol li{position:relative;padding-left:22px;counter-increment:p}.engwg ol li::before{content:counter(p);position:absolute;left:0;top:0;color:#edc37c;font-weight:700}.engwg ol small{display:block;color:var(--muted);font-size:var(--t1)}.engwg ol .mono{font-size:var(--t1);color:var(--muted)}.engwg ol li.clash b{color:var(--muted)}
.engwc+.engwc{margin-top:9px;padding-top:9px;border-top:1px solid var(--grid)}.engwc{font-size:var(--t2)}.engwhy .engca{gap:4px;margin-top:4px}.engca{margin:4px 0 0;padding:0;list-style:none;display:grid;gap:3px}.engca li{display:block;grid-template-columns:none;border:0;padding:0 0 0 12px;position:relative}.engca li::before{content:"";position:absolute;left:0;top:.6em;width:5px;height:5px;border-radius:50%;background:#edc37c}.engca small{color:var(--muted)}
.engws{margin:10px 0 0}.engws a{color:#edc37c}
@media (max-width:1100px){.engmd{grid-template-columns:1fr}}
`;document.head.appendChild(st);})();
