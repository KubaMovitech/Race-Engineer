// ================= TELEMETRIA, UNDER THE CHARTS (3.6): one deck with tabs instead of eight panels in a row =================
// Each file still draws its own panel; here they are gathered into one box and only the chosen one is shown.
const TW_DECK=[['gap','Dove nasce il distacco','#twEng'],['cur','Curva per curva','.pccp,.twlow'],['ev','Eventi','.pevp'],['ln','Linea ideale','#twLn'],
  ['sx','Tratti e accelerazioni','#twSx'],['laps','Confronto giri','.pcmpr'],['all','Tutti i dati','#twAll'],['ai','Ingegnere IA','#twAI']];
function twDeck(){const w=$('#twBody .tw2'),top=w?.querySelector('.twtop');if(!top)return;let d=w.querySelector('.twdeck');
  if(!d){d=document.createElement('section');d.className='twdeck';d.innerHTML=`<nav class="twdk" role="tablist" aria-label="${esc(tr('Analisi del giro'))}"></nav>`;top.after(d);}
  if(typeof aiTwPanel==='function')aiTwPanel(w);
  const has=TW_DECK.filter(([k,,q])=>{const L=[...w.querySelectorAll(q)].filter(e=>e.id!=='twAll'||!e.hidden);L.forEach(e=>{e.dataset.dk=k;if(e.parentNode!==d)d.append(e);});return L.length;});
  const cur=has.some(h=>h[0]===LS.get('tw:deck','gap'))?LS.get('tw:deck','gap'):has[0]?.[0];
  d.querySelector('nav').innerHTML=has.map(([k,l])=>`<button type="button" role="tab" data-k="${k}" aria-selected="${k===cur}">${tr(l)}</button>`).join('');
  const show=k=>{d.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-selected',b.dataset.k===k));d.querySelectorAll('[data-dk]').forEach(e=>e.classList.toggle('dk-off',e.dataset.dk!==k));};show(cur);
  d.querySelectorAll('nav button').forEach(b=>b.onclick=()=>{LS.set('tw:deck',b.dataset.k);show(b.dataset.k);if(b.dataset.k==='cur'&&TW.D)twGG($('#twGG'),TW.D,TW.range);});}
(function(){const rt=RENDER.tele;RENDER.tele=()=>{rt();try{twDeck();}catch(e){console.error(e);}};
  const te=twEngine;window.twEngine=twEngine=D=>{te(D);twDeck();};})();
