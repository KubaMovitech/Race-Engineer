// ================= AI ENGINEER: questions on numbers the app has already worked out =================
// The bridge holds the key and does the asking (bridge/ai.go). From here goes text only: lap times, corners, setup values,
// the findings of the app. Never a file, never a driver's name (aiAnon). Every question is one click: nothing starts by itself.
const AIS={can:false,ready:false,src:'',model:'',tw:{k:'',html:''}};
const AI_SAY={nokey:'Manca la chiave: premi «Attiva» e incollala.',key:'La chiave non è più valida. Creane una nuova e incollala nelle impostazioni dell\'IA.',credit:'Il credito del tuo account Anthropic è finito: ricaricalo dalla Console, poi riprova.',
  denied:'Questa chiave non ha il permesso di usare il modello.',model:'Il tuo account non vede questo modello.',retention:'Il tuo account ha la conservazione dei dati a zero: questo modello richiede 30 giorni.',rate:'Troppe domande ravvicinate per il tuo account: aspetta un minuto e riprova.',
  down:'Il servizio non risponde in questo momento. Riprova tra poco.',net:'Collegamento interrotto. Controlla internet e riprova.',refusal:'Il modello non ha voluto rispondere a questa domanda. Prova a scriverla in un altro modo.',
  busy:'Sta già rispondendo a un\'altra domanda: aspetta che finisca.',limit:'Hai fatto 40 domande in un\'ora, il massimo per non spendere senza accorgertene. Riprova più tardi.',form:'La domanda è troppo lunga o vuota.',bad:'Il servizio ha rifiutato la richiesta.',disk:'Non riesco a salvare la chiave su questo PC.'};
const aiErr=(code,text)=>Object.assign(new Error(tr(AI_SAY[code]||AI_SAY.bad)),{code,say:tr(AI_SAY[code]||AI_SAY.bad),text});
const aiCost=u=>!(u>0)?'':u<.01?tr('Costo: meno di un centesimo di dollaro.'):`${tr('Costo: circa')} ${numIt(u,2)} $.`;
const aiPost=(p,b)=>fetch(p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)});
async function aiState(){let d=null;if(isBridgeHost())try{const r=await fetch('/ai',{cache:'no-store'});if(r.ok)d=await r.json();}catch(e){}
  Object.assign(AIS,{can:!!d&&'ready' in d,ready:!!d?.ready,src:d?.src||'',model:d?.model||''});SAMPLE=AIS.ready?aiAsk:null;aiPanels();}
// names of drivers seen in the files or in the live session: out of the text before it leaves
function aiAnon(t){const N=new Set(),add=(n,w)=>{n=String(n||'').replace(/#\d+$/,'').trim();if(n.length>2)N.add(n+'\u0000'+w);};
  try{store.items.forEach(x=>{add(x.meta?.driver,'pilota');(x.merged?.drivers||[]).forEach(d=>add(d?.name||d,'pilota'));add(x.merged?.d?.name,'pilota');});}catch(e){}
  try{liveRows(LIVE.sc).forEach(r=>add(r.drv,r.veh===LIVE.focus?'pilota':'un avversario'));Object.values(LIVE.drivers).forEach(d=>add(d.hi?.name,'pilota'));}catch(e){}
  [...N].map(x=>x.split('\u0000')).sort((a,b)=>b[0].length-a[0].length).forEach(([n,w])=>{t=t.replace(new RegExp(`(?<![\\p{L}\\p{N}])${n.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}(?![\\p{L}\\p{N}])`,'gu'),w);});return t;}
// the answer arrives in pieces, one JSON a line
async function aiAsk(turns,{onText}={}){let r;try{r=await aiPost('/ai/ask',{turns:turns.map(t=>({role:t.role,content:t.role==='user'?aiAnon(t.content):t.content}))});}catch(e){throw aiErr('net');}
  if(!r.ok||!r.body)throw aiErr('net');const rd=r.body.getReader(),td=new TextDecoder();let buf='',text='',end=null;
  const line=l=>{if(!l.trim())return;const m=JSON.parse(l);if(m.t){text+=m.t;onText?.({text});}else end=m;};
  try{for(;;){const {done,value}=await rd.read();if(done)break;buf+=td.decode(value,{stream:true});let i;while((i=buf.indexOf('\n'))>=0){line(buf.slice(0,i));buf=buf.slice(i+1);}}line(buf);}catch(e){throw aiErr('net',text);}
  if(!end?.done){if(end?.error==='key'||end?.error==='nokey')aiState();throw aiErr(end?.error||'net',end?.error==='refusal'?'':text);}
  return {text:end.cut?text+'\n\n'+tr('(Risposta tagliata: era troppo lunga.)'):text,usd:end.usd||0};}
// what every AI panel says about itself: on or off, whose account, what leaves the PC
function aiPanels(){[['#suAI','#suAsk'],['#cmpAI','#cmpAsk'],['#twAI','#twAsk']].forEach(([p,b])=>{const e=$(p);if(!e)return;e.classList.toggle('noai',!AIS.can&&!SAMPLE);if(!AIS.can)return;
    let n=e.querySelector('.aist');if(!n){n=document.createElement('p');n.className='aist muted small';e.querySelector('.panel-h').after(n);}
    e.classList.toggle('aioff',!AIS.ready);$(b).hidden=!AIS.ready;
    n.innerHTML=`<span>${esc(AIS.ready?`${tr('Risponde')} ${AIS.model}, ${tr('di solito per pochi centesimi di dollaro a domanda, sul tuo account Anthropic. Partono solo numeri già calcolati: mai i file, mai i nomi. Può sbagliare: valgono le tabelle.')}`:tr('Spenta. Un modello IA legge i numeri già calcolati e ti scrive cosa provare. Serve una tua chiave Anthropic e si paga a consumo.'))}</span><button type="button" class="btn aiset">${tr(AIS.ready?'Impostazioni':'Attiva')}</button>`;
    n.querySelector('.aiset').onclick=aiSettings;});if(typeof twDeck==='function'&&$('#twBody .twdeck'))try{twDeck();}catch(e){}}
function aiSettings(){let m=$('#mAI');if(!m){m=document.createElement('div');m.className='modal';m.id='mAI';m.hidden=true;document.body.appendChild(m);}
  m.innerHTML=`<div class="mbox"><div class="panel-h"><h2>${tr('Ingegnere IA')}</h2><button class="btn" type="button" data-close>${tr('Chiudi')}</button></div>
    <p>${tr('L\'analisi la scrive un modello di Anthropic. Le domande le paghi tu, a consumo, sul tuo account: di solito pochi centesimi di dollaro l\'una, al massimo 40 all\'ora. Sotto ogni risposta leggi quanto è costata.')}</p>
    <ul class="aiwhat"><li><b>${tr('Cosa parte')}</b> ${tr('tempi, curve, valori del setup, diagnosi dell\'app e quello che scrivi tu')}</li><li><b>${tr('Cosa non parte')}</b> ${tr('i file di telemetria e i nomi dei piloti')}</li><li><b>${tr('Dove resta la chiave')}</b> ${tr('su questo PC, cifrata da Windows per il tuo utente. La pagina non la può rileggere')}</li></ul>
    ${AIS.src==='pc'?`<p>${tr('È già attiva: usa l\'accesso Anthropic di questo PC. Con una chiave qui sotto usa quella.')}</p>`:''}
    <label class="f">${tr('Chiave Anthropic')}<input id="aiKey" type="password" autocomplete="off" spellcheck="false" placeholder="${AIS.src==='key'?tr('salvata: incollane un\'altra per cambiarla'):'sk-ant-…'}"></label>
    <p class="muted small">${tr('Si crea nella Console di Anthropic, alla voce API keys.')} <a href="https://platform.claude.com/settings/keys" target="_blank" rel="noopener">${tr('Apri la Console')}</a></p>
    <div class="row"><button class="btn primary" type="button" id="aiSave">${tr('Salva e prova')}</button>${AIS.src==='key'?`<button class="btn" type="button" id="aiDrop">${tr('Togli la chiave')}</button>`:''}<span class="small" id="aiMsg" role="status"></span></div></div>`;
  const msg=(t,bad)=>{const e=$('#aiMsg');e.textContent=t;e.className='small '+(bad?'neg':'pos');},b=$('#aiSave');
  const send=async key=>{b.disabled=true;msg(tr('Un momento…'));let r=null;try{r=await (await aiPost('/ai/key',{key})).json();}catch(e){}b.disabled=false;
    if(r?.ok){await aiState();closeModal(m);toast(tr(key?'Ingegnere IA attivo':'Chiave tolta'));}else msg(tr({form:'Non sembra una chiave Anthropic: comincia con sk-ant-.',key:'Anthropic non riconosce questa chiave.',net:'Non riesco a provarla: controlla internet.'}[r?.error]||AI_SAY[r?.error]||'Non riesco a salvarla.'),true);};
  b.onclick=()=>{const k=$('#aiKey').value.trim();k?send(k):msg(tr('Incolla la chiave qui sopra.'),true);};$('#aiKey').onkeydown=e=>{if(e.key==='Enter')b.click();};if($('#aiDrop'))$('#aiDrop').onclick=()=>send('');
  openModal('#mAI');$('#aiKey').focus();}

// ---------- the numbers for the setup question: the findings of the engineer page, in its own words ----------
function aiFindings(S,su){try{const F=engFindings(DIAG,S,su,engLaps(S)).filter(f=>f.s>0).sort((a,b)=>b.s-a.s).slice(0,8);
    return F.map(f=>`- ${f.s>1?'IMPORTANTE':'da controllare'}: ${f.t}${f.ev.length?` (${f.ev.join('; ')})`:''}${f.fx.length?`. L'app propone: ${f.fx.filter(x=>!x.conflict).slice(0,2).map(x=>`${x.label} ${x.dir}${x.now?` (ora ${x.now})`:''}`).join('; ')}`:''}`).join('\n');}catch(e){return '';}}
// ---------- Telemetria: the two laps on screen (B = yours, A = the reference) ----------
function aiTwPrompt(){const D=TW.D,lB=TW.SA?.laps.find(l=>l.i===TW.a),lA=TW.SB?.laps.find(l=>l.i===TW.b);if(!D||!lA||!lB)return '';const n=(v,d=0)=>Number.isFinite(v)?v.toFixed(d):'n.d.',c=S=>`${S.cond?.label||''}, pista ${n(S.cond?.track?.avg,0)} °C`;
  const R=D.corners.filter(x=>x.B&&Number.isFinite(x.dt)).map(x=>{const p=x.dt>.005?twLossPick(x):null;return `T${x.k}: ${x.dt>0?'+':''}${n(x.dt,3)} s; frenata B ${n(x.brake)} m / A ${n(x.B.brake)} m; velocità minima B ${n(x.vMin)} / A ${n(x.B.vMin)} km/h; marcia B ${n(x.gear)} / A ${n(x.B.gear)}; gas pieno B ${n(x.fullThr)} m / A ${n(x.B.fullThr)} m; velocità in uscita B ${n(x.vExit)} / A ${n(x.B.vExit)} km/h${p?`; l'app indica: ${p.t}`:''}`;});
  return `Confronta due giri sulla stessa pista e spiega al pilota dove e come guadagnare tempo.

Pista: ${TW.SA.meta.venue}. Auto: ${TW.SA.meta.car||TW.SA.meta.carTwin||'n.d.'}${TW.SB.id!==TW.SA.id?` (B), ${TW.SB.meta.car||TW.SB.meta.carTwin||'n.d.'} (A)`:''}.
Giro B, quello del pilota: ${fmtLap(lB.time)} (${c(TW.SA)}). Giro A, il riferimento: ${fmtLap(lA.time)} (${c(TW.SB)}).
Curva per curva: tempo B meno A nel tratto (+ = il pilota perde), metri dal traguardo.
${R.join('\n')}

Formato: una riga con quanto si può recuperare; le 3 curve più importanti, ognuna con cosa fa di diverso il giro A (numeri) e cosa provare; un'abitudine generale solo se si ripete in più curve. Se le condizioni o le auto sono diverse, dillo.`;}
function aiTwPanel(w){if(!AIS.can||!TW.D?.gB)return $('#twAI')?.remove();const k=[TW.SA?.id,TW.a,TW.SB?.id,TW.b].join('|');let e=$('#twAI');if(AIS.tw.k!==k)AIS.tw={k,html:''};
  if(!e){e=document.createElement('div');e.id='twAI';e.className='panel ai';e.innerHTML=`<div class="panel-h"><h3>${tr('Ingegnere IA')}</h3><button class="btn" id="twAsk" type="button">${tr('Analizza i due giri')}</button></div><div id="twAnswer"></div>`;w.append(e);
    $('#twAsk').onclick=async()=>{const q=aiTwPrompt(),b=$('#twAsk'),key=AIS.tw.k;if(!q)return;$('#twAnswer').innerHTML='';b.disabled=true;const t=await runAI([{role:'user',content:q}],$('#twAnswer'));b.disabled=false;if(t&&AIS.tw.k===key)AIS.tw.html=$('#twAnswer').innerHTML;};aiPanels();}
  if(e.dataset.k!==k){e.dataset.k=k;$('#twAnswer').innerHTML=AIS.tw.html;}}
