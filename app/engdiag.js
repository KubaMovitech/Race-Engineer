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
  const cell=(g,cl)=>{const L=items.filter(i=>i.grp===g&&i.cls===cl);const real=L.filter(i=>i.verdict!=='dati');if(!L.length)return `<td class="ok">—</td>`;
    const us=real.filter(i=>i.kind==='us').length,os=real.filter(i=>i.kind==='os').length,nd=L.length-real.length;
    return `<td class="${os?'os':us?'us':'nd'}">${us?`<b class="cus">${us} ${tr(us===1?'curva in sottosterzo':'curve in sottosterzo')}</b>`:''}${os?`<b class="cos">${os} ${tr(os===1?'curva in sovrasterzo':'curve in sovrasterzo')}</b>`:''}${nd?`<small>${nd} ${tr('da confermare')}</small>`:''}</td>`;};
  const mat=`<table class="engmat"><thead><tr><th></th>${['lenta','media','veloce'].map(c=>`<th>${tr('Curve')} ${tr(ENGD_CLP[c])}</th>`).join('')}</tr></thead><tbody>
    ${Object.keys(ENGD_PH).map(g=>`<tr><th>${tr(ENGD_PH[g][0])}<small>${tr(ENGD_PH[g][1])}</small></th>${['lenta','media','veloce'].map(c=>cell(g,c)).join('')}</tr>`).join('')}</tbody></table>`;
  const real=items.filter(i=>i.verdict!=='dati').slice(0,8),weak=items.filter(i=>i.verdict==='dati');
  box.innerHTML=`<div class="panel-h"><h3>${tr('Bilanciamento per fase')}</h3><span class="muted small">${tr('sottosterzo da sterzo e G laterale, sovrasterzo da imbardata e G laterale')} · ${esc(engLapsText(laps))} · ${tr('affidabilità')} <span title="${esc(RL.why.join(' · '))}">${tr(RL.label)}</span></span></div>
    <div class="engsum">${Object.keys(ENGD_V).map(k=>`<span class="ev-${k}" title="${esc(tr(ENGD_V[k][1]))}"><b>${cnt[k]||0}</b>${tr(ENGD_V[k][0])}</span>`).join('')}</div>
    ${!H.yaw||!H.steer?`<p class="muted small">${!H.yaw?tr('Imbardata non disponibile o di verso incerto: il sovrasterzo non è misurabile in questa telemetria.'):tr('Sterzo non disponibile o di verso incerto: il sottosterzo non è misurabile in questa telemetria.')}</p>`:''}
    ${mat}
    ${real.length?`<div class="engcards">${real.map(i=>engCard(i,S,laps,su,prof,H)).join('')}</div>`:`<p class="small">${items.length?tr('Nessun sintomo ripetuto abbastanza da dare un verdetto.'):tr('Nessun sotto o sovrasterzo oltre le soglie in questi giri.')}</p>`}
    ${weak.length?`<details class="engweak"><summary>${weak.length} ${tr('sintomi da confermare (dati insufficienti)')}</summary>${weak.map(i=>`<div class="eokr"><b>${tr(ENGD_K[i.kind])} · ${tr(ENGD_PH[i.grp][0]).toLowerCase()} · ${tr('curva')} ${i.k}</b><span>${i.hit}/${i.n} ${tr('giri')} · ${engSize(i)}</span></div>`).join('')}</details>`:''}
    ${profHTML}`;
  at.after(box);engProfBind(box);
  box.querySelectorAll('.etl').forEach(b=>b.onclick=()=>{const d=+b.dataset.d;showView('tele');setTimeout(()=>{const D2=TW.D;if(!D2)return;const c=D2.corners.reduce((m,x)=>!m||Math.abs(x.dApex-d)<Math.abs(m.dApex-d)?x:m,null);if(c)twZoomCorner(c);},500);});
  box.querySelectorAll('[data-gen]').forEach(b=>b.onclick=()=>{LS.set('su:tab','gen');$('#proNav .pn[data-n="setb"]')?.click();});}
function engProfBind(box){box.querySelectorAll('[data-pf]').forEach(i=>i.onchange=()=>{const p=LS.get('eng:prof',{});p[i.dataset.pf]=i.checked?EN_PROF_DEF[i.dataset.pf]:'libero';LS.set('eng:prof',p);
  const op=box.querySelector('.engprof')?.open;renderEng();if(op)$('#engPh .engprof')?.setAttribute('open','');});}
const engSize=i=>`${i.kind==='us'?tr('sterzo'):tr('imbardata')} ${i.size>=0?'+':'−'}${Math.round(Math.abs(i.size)*100)}%`;
function engCard(i,S,laps,su,prof,H){const ph=ENGD_PH[i.grp];const lim=i.kind==='os'?EN_OS:EN_US;
  const inp=i.grp==='usc'?tr('il tempo per arrivare a gas pieno'):tr('la velocità in frenata');
  const RL=i.verdict==='dati'?{label:'bassa',why:[tr('sintomo non ripetuto o troppo pochi giri')]}:chqReliability(S,laps,'bal',{perLap:i.vals.map(v=>v*100),tol:Math.max(8,Math.abs(i.size)*50),dec:0,unit:'%'});
  // 2. evidence, in the units of the data
  const ev=[i.kind==='us'?`${tr('sterzo')} +${Math.round(i.size*100)}% ${tr('a parità di G laterale')} (${tr('rispetto alle curve')} ${tr(ENGD_CLP[i.cls]||i.cls)} ${tr('dello stesso giro')}; ${tr('soglia')} ${Math.round(lim*100)}%)`
      :`${tr('imbardata')} +${Math.round(i.size*100)}% ${tr('oltre quella attesa dalla G laterale')} (${tr('soglia')} ${Math.round(lim*100)}%)`,
    `${tr('mediana su')} ${i.n} ${tr('giri')}`,Number.isFinite(i.corr)?`${tr('legame con')} ${inp}: r = ${i.corr.toFixed(2)}`:''].filter(Boolean);
  const src=i.kind==='us'?tr('derivato da sterzo e G laterale misurati'):tr('derivato da imbardata e G laterale misurate');
  // 5. probable cause from the verdict, with what the data cannot separate
  const C=H.C||{};const cause={setup:`${tr('si ripete in')} ${i.hit} ${tr('giri su')} ${i.n} ${tr('e non segue')} ${inp}: ${tr('bilanciamento del setup in questa fase')}`,
    misto:`${tr('si ripete in')} ${i.hit} ${tr('giri su')} ${i.n} ${tr('e cresce con')} ${inp}: ${tr('setup e guida insieme')}`,
    guida:`${tr('compare in')} ${i.hit} ${tr('giri su')} ${i.n} ${tr('e segue')} ${inp}: ${tr('dipende da come guidi la curva')}`,
    esterno:C.wetMix?tr('giri con asciutto e bagnato mischiati: non attribuibile al setup'):`${tr('pista cambiata di')} ${fx(C.tSpread,0)} °C ${tr('tra i giri: non attribuibile al setup')}`,
    dati:tr('troppo pochi giri confrontabili')}[i.verdict];
  const notes=[i.kerb?tr('in buona parte su cordolo: può essere il cordolo più che il bilanciamento'):'',i.dir?tr('cambio di direzione (chicane): il carico passa da un lato all\'altro'):''].filter(Boolean);
  // 7–9. current value and change: only for setup / misto; the profile orders the options
  const F=enFixes(i,prof);const withV=su?F.filter(f=>setupVal(su,f.key)!=null):F;const fx0=(i.verdict==='setup'||i.verdict==='misto')?(withV[0]||null):null;
  const now=fx0&&su?setupVal(su,fx0.key):null;
  const change=fx0?`<b>${esc(tr(fx0.label))}: ${esc(tr(fx0.dir))}</b>${i.verdict==='misto'?`<br><span class="muted">${tr('e in guida')}: ${esc(tr(ENGD_DRIVE[i.kind+':'+i.grp]))}</span>`:''}`
    :i.verdict==='guida'?`<b>${tr('Guida')}: ${esc(tr(ENGD_DRIVE[i.kind+':'+i.grp]))}</b><br><span class="muted">${tr('nessuna modifica al setup')}</span>`
    :`<span class="muted">${tr('Nessuna modifica: prima 3–5 giri puliti nelle stesse condizioni')}</span>`;
  const alt=fx0?withV.slice(1,3).map(f=>`${tr(f.label)}: ${tr(f.dir)}${f.clash?' ⚠':''}`).join(' · '):'';
  const verify=`${tr('Una modifica alla volta, poi 3–5 giri puliti nelle stesse condizioni e ricarica la telemetria')}: ${tr('in curva')} ${i.k} (${tr(ph[0]).toLowerCase()}) ${tr('il valore deve scendere sotto')} ${Math.round(lim*100)}% ${tr('in almeno 4 giri su 5')}${fx0?`; ${tr('controlla anche')}: ${tr(fx0.cost)}`:''}.`;
  const row=(n,l,v)=>`<li><span>${n}. ${tr(l)}</span><div>${v}</div></li>`;
  return `<div class="engc ev-${i.verdict}"><div class="engch"><b>${tr(ENGD_K[i.kind])} ${tr('in')} ${tr(ph[0]).toLowerCase()}</b><span class="engv" title="${esc(tr(ENGD_V[i.verdict][1]))}">${tr(ENGD_V[i.verdict][0])}</span>
      <button class="btn icon etl" type="button" data-d="${Math.round(i.dApex)}" title="${esc(tr('Apri la curva in Telemetria'))}">⌖</button></div><ol>
    ${row(1,'Problema',`${tr(ENGD_K[i.kind])} ${tr('in')} ${tr(ph[0]).toLowerCase()} (${tr(ph[1])})`)}
    ${row(2,'Curva, fase e velocità',`${tr('curva')} ${i.k} ${tr('a')} ${Math.round(i.dApex)} m · ${tr(ph[0]).toLowerCase()} · ${tr('curva')} ${tr(i.cls)}, ${Number.isFinite(i.vMin)?Math.round(i.vMin)+' km/h '+tr('al minimo'):''}`)}
    ${row(3,'Evidenza',`${ev.map(esc).join(' · ')}<small class="muted"> · ${esc(src)}</small>`)}
    ${row(4,'Frequenza',`${i.hit} ${tr('giri su')} ${i.n} (${Math.round(i.freq*100)}%)`)}
    ${row(5,'Causa probabile',esc(cause)+(notes.length?`<small class="warnc"> · ${esc(notes.join(' · '))}</small>`:''))}
    ${row(6,'Affidabilità',`<span title="${esc(RL.why.join(' · '))}">${tr(RL.label)}</span><small class="muted"> · ${esc(RL.why.slice(0,2).join(' · '))}</small>`)}
    ${row(7,'Valore attuale',fx0?(now?`${esc(tr(fx0.label))}: <span class="mono">${esc(now)}</span>`:`<span class="muted">${su?tr('non regolabile o non presente nel setup caricato'):tr('carica il setup (.svm) della sessione per vederlo')}</span>`):'<span class="muted">—</span>')}
    ${row(8,'Modifica consigliata',change+(alt?`<small class="muted"><br>${tr('in alternativa')}: ${esc(alt)}</small>`:''))}
    ${row(9,'Benefici e compromessi',fx0?`<span class="good">+ ${esc(tr(fx0.gain))}</span><br><span class="bad">− ${esc(tr(fx0.cost))}</span>${fx0.clash?`<small class="warnc"><br>⚠ ${tr('in contrasto con il profilo pilota')}</small>`:''}`:'<span class="muted">—</span>')}
    ${row(10,'Come verificare',esc(verify)+(fx0?` <button class="btn sm" type="button" data-gen="1">${tr('Prepara una copia del setup')} →</button>`:''))}</ol></div>`;}

(function(){const st=document.createElement('style');st.textContent=`
.engph{margin-bottom:14px}.engph>.panel-h{display:flex;align-items:baseline;gap:12px;flex-wrap:wrap}
.engsum{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0 12px}.engsum span{display:flex;align-items:baseline;gap:6px;padding:4px 10px;border:1px solid var(--line);border-radius:3px;font-size:.78rem;color:var(--muted)}.engsum b{font:700 1.05rem var(--f-mono);color:var(--ink)}
.engsum .ev-setup b,.engc.ev-setup .engv{color:var(--ruby,#BD3957)}.engsum .ev-guida b,.engc.ev-guida .engv{color:var(--silver,#BEC3CB)}.engsum .ev-misto b,.engc.ev-misto .engv{color:var(--warn)}.engsum .ev-esterno b,.engc.ev-esterno .engv{color:#7FA7D9}
table.engmat{border-collapse:collapse;width:100%;margin-bottom:12px;font-size:.8rem}table.engmat th,table.engmat td{border:1px solid var(--line);padding:6px 8px;text-align:left;vertical-align:top}
table.engmat thead th{color:var(--muted);font-weight:600;font-size:.72rem}table.engmat tbody th{width:22%}table.engmat tbody th small{display:block;color:var(--muted);font-weight:400;font-size:.7rem}
table.engmat td b{display:block}table.engmat td small{color:var(--muted)}table.engmat td.os{background:rgba(255,90,95,.08)}table.engmat td.us{background:rgba(190,195,203,.07)}table.engmat .cos{color:#FF7A72}table.engmat .cus{color:var(--ink)}table.engmat td.ok{color:var(--faint)}
.engcards{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,520px),1fr));gap:10px}
.engc{border:1px solid var(--line);border-left:3px solid var(--line);border-radius:3px;background:var(--panel2);padding:8px 12px}
.engc.ev-setup{border-left-color:var(--ruby,#BD3957)}.engc.ev-misto{border-left-color:var(--warn)}.engc.ev-guida{border-left-color:var(--silver,#BEC3CB)}.engc.ev-esterno{border-left-color:#7FA7D9}
.engch{display:flex;align-items:center;gap:10px}.engch b{font-size:.95rem}.engv{font-size:.72rem;font-weight:600;padding:2px 8px;border:1px solid currentColor;border-radius:3px}.engch .etl{margin-left:auto}
.engc ol{list-style:none;margin:6px 0 0;padding:0;display:grid;gap:3px}.engc li{display:grid;grid-template-columns:170px 1fr;gap:8px;font-size:.82rem;line-height:1.35;padding:3px 0;border-top:1px solid var(--grid)}
.engc li>span{color:var(--muted);font-size:.76rem}.engc .good{color:var(--good)}.engc .bad{color:var(--bad)}.engc .btn.sm{height:24px;padding:0 8px;font-size:.74rem;margin-left:6px}
.engweak,.engprof{margin-top:10px;border-top:1px solid var(--line);padding-top:8px}.engweak summary,.engprof summary{cursor:pointer;font-weight:600;font-size:.84rem}
.engprofl{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:4px 14px}.engprofl label{font-size:.82rem}
@media (max-width:1300px){.engc li{grid-template-columns:130px 1fr}}
`;document.head.appendChild(st);})();
