// ================= THE HEAD OF EVERY PAGE (3.6): title, session in one line, tabs, and one answer =================
// Every page starts the same way and first says the one thing it knows about this session, with the button that acts on it.
// The answers read what the pages have already computed; when a number is missing the page says what is needed instead.
// {k: ok | warn | bad | info, t: the answer, s: why, b: [label, action]}
const PG_ANS={
  dash(S){const F=pgTop(S),P=proPace(S),R=proRef(S);if(!P)return {k:'info',t:'Serve almeno un giro completo',s:'Con un giro lanciato qui trovi passo, distacco e problemi.'};
    const d=R?P.t-R.t:NaN,how=R?.k==='ref'?'dal riferimento':R?.k==='pb'?'dal tuo record qui':'dal tuo miglior giro';
    const X=F==='ok'&&typeof dashLoss==='function'?dashLoss(S):null,w=X?.top;
    if(w){const p=twLossPick(w);return {k:'bad',t:w.dt>.6*X.lost?`Perdi quasi tutto in T${w.k}`:`Il punto peggiore è T${w.k}`,s:`+${numIt(w.dt,3)} s: ${p.t[0].toLowerCase()+p.t.slice(1)}. La macchina è a posto.`,b:[`Apri T${w.k} in Telemetria`,()=>dashOpen(S,w.k)]};}
    if(F==='ok')return {k:'ok',t:'La macchina è a posto: il tempo è nella guida',s:Number.isFinite(d)?`Il tuo passo è a ${numIt(Math.max(0,d),3)} s ${how}.`:'',b:['Vedi dove perdi tempo',()=>proGo('tel')]};
    return F?{k:F.s>1?'bad':'warn',t:F.t,s:F.ev[0]||F.why||'',b:['Apri la diagnosi',()=>proGo('eng')]}:null;},
  ses(S){const L=lds().filter(x=>!x.sample&&x.meta?.venue===S.meta?.venue&&proCarOf(x)===proCarOf(S)&&x.best).sort((a,b)=>sessDate(a)-sessDate(b)),i=L.indexOf(S),P=L[i-1];
    if(i<0)return null;if(!P)return {k:'info',t:L.length>1?'È la prima delle tue prove aperte qui':'Una prova sola su questa pista',s:'Apri un\'altra uscita con la stessa auto: qui vedi cosa hai cambiato e quanto ha reso.'};
    const d=S.best.time-P.best.time;return {k:d<0?'ok':'warn',t:`${numIt(Math.abs(d),3)} s ${d<0?'più veloce':'più lento'} della prova prima`,s:`Miglior giro ${fmtLap(S.best.time)} contro ${fmtLap(P.best.time)} del ${P.meta.date||''}.`};},
  prog(){const L=Object.values(LS.get('hist',{})).filter(h=>h.key===$('#pgKey')?.value).sort((a,b)=>a.date-b.date);if(!L.length)return null;const a=L[0],z=L.at(-1),b=Math.min(...L.map(h=>h.best));
    if(L.length<2)return {k:'info',t:`${fmtLap(b)} è il tempo da battere`,s:'È la prima sessione registrata qui: dalla prossima vedi il progresso.'};
    const d=b-a.best;return d<-5e-4?{k:'ok',t:`Sei migliorato di ${numIt(-d,3)} s`,s:`Dal ${fmtLap(a.best)} della prima sessione al ${fmtLap(b)}, in ${L.length} sessioni.${z.best>b+5e-4?` L'ultima è a ${numIt(z.best-b,3)} s dal record.`:' L\'ultima è il tuo record.'}`}
      :{k:'warn',t:'Il tuo record resta quello della prima sessione',s:`${fmtLap(a.best)}. L'ultima è a ${numIt(z.best-b,3)} s.`};},
  tel(){const D=TW.D,lB=TW.SA?.laps.find(l=>l.i===TW.a),lA=TW.SB?.laps.find(l=>l.i===TW.b);if(!D||!lB)return null;if(!lA)return {k:'info',t:`Giro ${lB.num}: ${fmtLap(lB.time)}`,s:'Scegli un riferimento A: qui leggi quanto perdi e dove.'};
    const d=lB.time-lA.time,C=D.corners.filter(c=>c.B&&Number.isFinite(c.dt)).sort((a,b)=>b.dt-a.dt),w=C[0],p=w&&w.dt>.005?twLossPick(w):null;
    const why=p?`Il punto peggiore è T${w.k}, +${numIt(w.dt,3)} s: ${p.t[0].toLowerCase()+p.t.slice(1)}.`:'In nessuna curva perdi tempo.';const odd=$('#twPopA .pcw2')?' I due giri non sono nelle stesse condizioni.':'';
    return {k:d>5e-4?'bad':'ok',t:Math.abs(d)<5e-4?'A e B valgono lo stesso tempo':d>0?`Perdi ${numIt(d,3)} s su A`:`Guadagni ${numIt(-d,3)} s su A`,s:why+odd,b:p?[`Vai a T${w.k}`,()=>twZoomCorner(TW.D.corners.find(c=>c.k===w.k))]:null};},
  coach(S){const C=window.COI;if(!C||C.S!==S)return {k:'info',t:'Servono due giri validi per il giro ideale',s:'Con due giri lanciati l\'app unisce i tuoi tratti migliori e dice quanto vale.'};
    const w=C.top;return C.pot<.02?{k:'ok',t:'Hai già messo insieme i tuoi tratti migliori',s:`Il giro ideale è ${fmtLap(C.ideal)}, a ${numIt(C.pot,3)} s dal tuo migliore. Per andare oltre serve un riferimento più veloce.`}
      :{k:'warn',t:`${numIt(C.pot,3)} s da recuperare con la sola guida`,s:w.gain<.005?'È sparso un po\' ovunque: nessun tratto da solo vale più di 5 millesimi.':`Il pezzo più grande è ${w.name}: ${numIt(w.gain,3)} s in più di quanto sai già fare.`};},
  eng(S){const F=pgTop(S);if(!F)return {k:'info',t:'Servono giri completi per la diagnosi',s:''};if(F==='ok')return {k:'ok',t:'Niente di urgente nel setup',s:'Gomme, freni e altezze lavorano nella finestra giusta su questi giri.'};
    const x=F.fx.find(q=>!q.conflict);return {k:F.s>1?'bad':'warn',t:F.t,s:[F.ev[0],x?`Prova: ${tr(x.label)}, ${x.dir}`:''].filter(Boolean).join('. ')};},
  tech(S){const T=TECH.sum;if(!T||T.S!==S)return null;const q=`${T.ok} analisi su ${T.tot} possibili con questo file.`;
    return T.ev?{k:'warn',t:T.ev===1?'Un evento si ripete giro dopo giro':`${T.ev} eventi si ripetono giro dopo giro`,s:q,b:TECH.tab==='ev'?null:['Vedi gli eventi',()=>{TECH.tab='ev';LS.set('vd:tab','ev');renderTech();}]}:{k:'ok',t:'Nessun evento che si ripete',s:'Sospensioni e altezze non danno segnali su questi giri. '+q};},
  setb(S){const su=analysisSetup();if(!su)return {k:'info',t:'Nessun setup aperto',s:'Con un file .svm vedi l\'assetto sulla macchina, lo confronti e ne prepari una copia.',b:['Apri un setup',()=>$('#btnLoad').click()]};
    const run=S&&typeof suRunOf==='function'?suRunOf(S):null,n=run?suUsedDiff(su,run.vals).length:-1;
    return n>0?{k:'warn',t:n===1?'In pista un valore era diverso dal file':`In pista ${n} valori erano diversi dal file`,s:`${su.label||su.name}: controlla sotto quali, prima di fidarti del confronto.`}:{k:n===0?'ok':'info',t:su.label||su.name,s:n===0?'È lo stesso assetto usato in questa uscita.':'Il gioco non ha annotato l\'assetto di questa uscita: il file è quello scelto da te.'};},
  bop(S){if(typeof BOPV==='undefined'||!BOPV)return null;const [c,m]=bopMine().split('|'),t=$('#bopTrk')?.value||bopTrack(S?.meta?.venue)||LS.get('bop:trk',null),r=t&&bopRow(c,m,t);if(!r)return null;const w=x=>bopPow(c,x)/x.kg,L=BOPV.tracks[t].cls[c].filter(x=>Number.isFinite(w(x))).sort((a,b)=>w(b)-w(a)),i=L.findIndex(x=>x.model===m);
    return {k:'info',t:`${r.mfr} ${r.model}: ${i+1}ª su ${L.length} per potenza e peso`,s:`${t}, ${BOP_CLS[c]}. ${r.d?'Il suo BOP è cambiato rispetto al precedente.':'Il suo BOP non è cambiato rispetto al precedente.'}`};}};
// nothing open: what the page will show, and where to choose a session
const PG_NONE={lab:'Qui confronti due giri curva per curva, l\'assetto e la vettura in 3D.',tel:'Qui confronti due giri metro per metro: traiettoria, pedali, sospensioni e dove nasce il distacco.',
  coach:'Qui trovi il giro ideale, i consigli curva per curva e quanto sei costante.',ses:'Qui ogni uscita resta con il setup usato, le tue note e l\'effetto di ogni modifica.',
  prog:'Qui vedi come migliori, sessione dopo sessione, sulla stessa pista.',eng:'Qui l\'ingegnere legge telemetria e setup insieme e ti dice la prima cosa da cambiare.',
  tech:'Qui vedi ammortizzatori, molle, piattaforma e aerodinamica misurati dai sensori dell\'auto.'};
// the first finding of the Race Engineer for this session: the finding, 'ok' when there is none, null without laps
function pgTop(S){try{const X=proFindings(S);return X?[...X.F].filter(f=>f.s>0).sort((a,b)=>b.s-a.s||ENG_ORDER.indexOf(a.a)-ENG_ORDER.indexOf(b.a))[0]||'ok':null;}catch(e){return null;}}
let pgQ=0;
function pgHead(){if(pgQ)return;pgQ=requestAnimationFrame(()=>{pgQ=0;try{pgDraw();}catch(e){console.error(e);}});}
function pgDraw(){const m=$('main');if(!m)return;let h=$('#pgHead');
  if(!h){h=document.createElement('div');h.id='pgHead';h.className='phd';h.innerHTML='<div class="pht"><h1></h1><p class="phc"></p></div><div class="phr"></div><div class="phw"><div class="pha" role="status"></div><div class="phx"></div></div>';m.prepend(h);
    const r=h.querySelector('.phr');for(const e of [$('.tabs.subtabs'),$('#proSecTabs')])if(e)r.append(e);r.insertAdjacentHTML('beforeend','<span class="phb"></span>');}
  const id=proNavOf(curView()),S=active()?.S,none=!S&&!(id==='prog'&&$('#pgKey')?.value)&&PG_NONE[id],R=document.documentElement;
  R.toggleAttribute('data-open',!!active()||id!=='libr');R.toggleAttribute('data-none',!!none);R.toggleAttribute('data-nosu',id==='setb'&&!analysisSetup());
  const own=id==='live'||id==='libr'||id==='lab'&&!none||!!active()?.xml||!S&&id==='dash';h.hidden=own;if(own)return;
  const set=(q,x)=>{const e=h.querySelector(q);if(e.dataset.k!==x){e.dataset.k=x;e.innerHTML=x;}return e;};
  const sec=proSecOf(id);set('h1',esc(tr(sec[1])));
  const c=S?.cond||{},Q=S?dataQuality(S):null;
  const pc=set('.phc',S?esc([c.label?.toLowerCase(),c.track?`pista ${fx(c.track.avg,0)}°`:'',c.air?`aria ${fx(c.air.avg,0)}°`:''].filter(Boolean).join(', ')):'Nessuna sessione aperta');
  pc.title=Q?`Dati: ${Q.label.toLowerCase()}, ${Q.why.join(', ')}. File ${S.src?.twin?'MoTeC + DuckDB':S.meta?.fmt==='duckdb'?'DuckDB':'MoTeC'}.`:'';pc.classList.toggle('poor',Q?.lv===0);
  let A=null;try{A=none?{k:'info',t:'Apri una sessione',s:none,b:['Vai alla Libreria',()=>proGo('libr')]}:PG_ANS[id]?.(S);}catch(e){console.error(e);}
  const x=h.querySelector('.phx'),pair=id==='tel'&&curView()==='tele'&&!none?TW.head:null;if(x.firstChild!==(pair||null))x.replaceChildren(...(pair?[pair]:[]));
  const a=set('.pha',A?`<i class="phk ${A.k}" aria-hidden="true"></i><div><b>${esc(A.t)}</b>${A.s?`<span>${esc(A.s[0].toUpperCase()+A.s.slice(1))}</span>`:''}</div>${A.b?`<button type="button" class="btn primary">${esc(A.b[0])}</button>`:''}`:'');a.hidden=!A;const w=h.querySelector('.phw');w.hidden=!A&&!w.querySelector('.phx').childElementCount;w.classList.toggle('noact',!A?.b);
  const b=a.querySelector('button');if(b)b.onclick=A.b[1];
  // Report and Debrief belong to the session: they stay beside the title of its overview
  const t=h.querySelector('.phb');$$('#hero #btnReport,#hero #btnDebrief').forEach(e=>{t.querySelector('#'+e.id)?.remove();t.append(e);});t.hidden=id!=='dash';}
// the pages say when their numbers are ready
setTimeout(()=>{for(const k of ['tele','coach','prog','diary','bop','setup','lap','cmp']){const f=RENDER[k];if(f)RENDER[k]=(...a)=>{const r=f(...a);pgHead();return r;};}pgHead();},0);
