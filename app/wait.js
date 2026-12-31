// ================= WAITS: start screen, spinner, busy controls (styles in componenti.css) =================
// Only real waits get feedback, and only when they last: under 100 ms nothing appears (loaders: no flash for fast
// work, feedback on the control that started the wait, never a page-wide spinner for content).
// The work that makes us wait is often the reading of a .ld, which blocks the page until it is done. So the feedback
// is put on screen first (nextPaint) and the heavy work starts after, and everything that moves is a CSS animation
// of transform or opacity, which the browser keeps running by itself while the page is blocked.
// All spinners turn with the same period and take their phase from the clock: one that is redrawn every second
// (the Muretto) goes on turning instead of jumping back to the start.
const SPIN_MS=800;
const spinHTML=()=>`<i class="spin" aria-hidden="true" style="animation-delay:-${Math.round(performance.now()%SPIN_MS)}ms"></i>`;
// resolves once the browser has drawn what is on screen now. In a background tab nothing is drawn and timers are
// slowed to one a second, so it does not wait there.
function nextPaint(){if(document.hidden)return Promise.resolve();
  return new Promise(r=>{const t=setTimeout(r,100);requestAnimationFrame(()=>{clearTimeout(t);setTimeout(r,0);});});}
// a button that starts a wait: at once it cannot be pressed again; after 100 ms the spinner takes the place of the
// label (the button keeps its size, nothing moves). Returns the function that gives the button back.
function busyOn(el){if(!el)return ()=>{};const was=el.innerHTML;
  el.innerHTML=`<span class="bz-l">${was}</span><i class="bz-s" aria-hidden="true">${spinHTML()}</i>`;el.classList.add('is-busy');el.setAttribute('aria-busy','true');
  return ()=>{if(!el.classList.contains('is-busy'))return;el.innerHTML=was;el.classList.remove('is-busy');el.removeAttribute('aria-busy');};}
// runs fn with the button busy; a second press while it works does nothing
async function withBusy(el,fn){if(el?.classList.contains('is-busy'))return;const done=busyOn(el);try{await nextPaint();return await fn();}finally{done();}}
// the text of a wait next to the control that started it (fades in after 100 ms)
const waitLine=t=>`<span class="waitline" role="status">${spinHTML()}${esc(t)}</span>`;

// ---------- the start screen (#boot in body.html) ----------
// boot (ui2.js) says how many saved sessions it is reopening; the track fills by the same share. If a step never
// comes (a browser database that does not answer), the app shows anyway after 15 s.
const BOOT={t:setTimeout(()=>bootEnd(),15000)};
function bootStep(i,n){const el=document.getElementById('boot');if(!el)return;clearTimeout(BOOT.t);BOOT.t=setTimeout(()=>bootEnd(),15000);
  const line=el.querySelector('.bt-line');if(line)line.style.strokeDashoffset=String(Math.round(1000*(1-(n?Math.min(1,i/n):0))));
  const m=el.querySelector('.bt-msg span');if(m&&n)m.innerHTML=i>=n?esc(tr('Pronto')):n===1?esc(tr('Apro la sessione salvata')):`${esc(tr('Apro le sessioni salvate'))} · <b>${i+1} ${tr('di')} ${n}</b>`;}
function bootEnd(){clearTimeout(BOOT.t);const el=document.getElementById('boot');if(!el||el.classList.contains('bt-out'))return;
  el.classList.add('bt-out');el.removeAttribute('aria-busy');setTimeout(()=>el.remove(),220);}
