// ================= OPENING: the lap draws itself, once a day =================
// The first time the app (or the Muretto page) is opened in a day, the track of your last session draws itself in
// flame orange on carbon, the name rises under it, and the app — already loaded underneath — shows through.
// About 1.2 s; a click, a key or a touch skips it at once. Not shown with reduced motion, in the overlay pages
// (#ov, #tv), in a tab opened in the background, or a second time in the same day.
// The reading of the saved sessions (ui2.js boot) waits for it to leave (INTRO_GONE): that reading blocks the page,
// and the drawing of the line is done by the page, so in parallel the opening would stop half drawn. After it, the
// start screen (body.html, wait.js) shows the sessions being reopened on the same track.
// The track is the one ui47 draws on the welcome page, kept in LS (intro:trk) when it comes from a real session.
// Motion (Emil Kowalski's rules): a rare moment, so the delight budget; transform/opacity and the stroke of one
// path only; on-screen drawing with the strong ease-in-out, entrances and the exit with the strong ease-out.
(function(){
  const today=new Date().toISOString().slice(0,10);
  const rm=matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(rm||document.hidden||/^#(ov|tv)/.test(location.hash)||document.documentElement.classList.contains('ovmode')||LS.get('intro:day','')===today)return;
  LS.set('intro:day',today);
  const saved=LS.get('intro:trk',null);
  // a made-up circuit when no session has been opened yet on this address (always the case on the Muretto page)
  const P=saved&&saved.p&&saved.p.length>20?saved.p:(()=>{const Q=[];for(let i=0;i<=240;i++){const t=i/240*Math.PI*2;Q.push([300+230*Math.cos(t)+40*Math.cos(3*t)-18*Math.sin(2*t),130+92*Math.sin(t)-26*Math.sin(2*t)+10*Math.cos(5*t)]);}return Q;})();
  const d=`M${P.map(p=>(+p[0]).toFixed(1)+' '+(+p[1]).toFixed(1)).join('L')}Z`;
  const muretto=document.documentElement.dataset.app==='muretto'||window.MURETTO_PAGE;
  const cap=muretto?tr('Muretto'):saved&&saved.v?esc(saved.v):'';
  const el=document.createElement('div');el.id='intro';el.setAttribute('aria-hidden','true');
  el.innerHTML=`<svg class="in-trk" viewBox="0 0 600 260"><path class="in-bed" d="${d}"/><path class="in-line" d="${d}" pathLength="1000"/></svg>
    <div class="in-name"><svg class="in-mark" viewBox="0 0 48 48"><rect x="3" y="3" width="42" height="42" rx="8" fill="#FF5A1F"/><path d="M9 31 L15 31 L18 21 L22 35 L26 15 L30 29 L33 25 L39 25" fill="none" stroke="#0C0D0F" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg><b>Data Engineer</b></div>
    ${cap?`<div class="in-cap">${cap}</div>`:''}`;
  document.body.appendChild(el);
  let gone=false,done;window.INTRO_GONE=new Promise(r=>done=r);
  const leave=fast=>{if(gone)return;gone=true;el.classList.add(fast?'in-skip':'in-out');setTimeout(()=>el.remove(),fast?180:320);done();
    ['pointerdown','keydown','wheel'].forEach(t=>removeEventListener(t,skip,true));};
  const skip=()=>leave(true);
  ['pointerdown','keydown','wheel'].forEach(t=>addEventListener(t,skip,true));
  setTimeout(()=>leave(false),1250);
})();
// keep the track of the last real session for tomorrow's opening (ui47 computes it for the welcome page)
(function(){if(typeof welTrack!=='function')return;const keep=()=>{try{const {P,S}=welTrack();if(S&&P&&P.length>20){const step=Math.max(1,Math.floor(P.length/160));
  const o={p:P.filter((_,i)=>i%step===0).map(q=>[Math.round(q[0]*10)/10,Math.round(q[1]*10)/10]),v:S.meta?.venue||''};const j=JSON.stringify(o);if(j!==keep.last){keep.last=j;LS.set('intro:trk',o);}}}catch(e){}};
  const rh=renderHero;window.renderHero=renderHero=function(){rh();keep();};})();
(function(){const st=document.createElement('style');st.textContent=`
#intro{position:fixed;inset:0;z-index:1000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;
  background:var(--carbon,none) 0 0/16px 16px,#0C0D0F;cursor:default}
#intro .in-trk{position:relative;width:min(560px,82vw);height:auto;overflow:visible}
#intro .in-bed{fill:none;stroke:#1C1E22;stroke-width:12;stroke-linejoin:round}
#intro .in-line{fill:none;stroke:#FF5A1F;stroke-width:3;stroke-linejoin:round;stroke-linecap:round;stroke-dasharray:1000;stroke-dashoffset:1000;
  animation:inDraw 900ms cubic-bezier(0.77,0,0.175,1) forwards}
#intro .in-name{position:relative;display:flex;align-items:center;gap:12px;opacity:0;transform:translateY(8px);animation:inRise 300ms cubic-bezier(0.23,1,0.32,1) 480ms forwards}
#intro .in-mark{width:32px;height:32px}
#intro .in-name b{font:600 1.5rem/1 var(--f-body,system-ui);color:#F2F2F0}
#intro .in-cap{position:relative;font:400 .95rem var(--f-body,system-ui);color:#A6A8AD;opacity:0;transform:translateY(8px);animation:inRise 300ms cubic-bezier(0.23,1,0.32,1) 540ms forwards}
#intro.in-out{animation:inOut 300ms cubic-bezier(0.23,1,0.32,1) forwards}
#intro.in-skip{animation:inOut 160ms cubic-bezier(0.23,1,0.32,1) forwards}
@keyframes inDraw{to{stroke-dashoffset:0}}
@keyframes inRise{to{opacity:1;transform:none}}
/* the exit blurs a little, so the drawn track and the page under it never show as two pictures */
@keyframes inOut{to{opacity:0;filter:blur(6px);visibility:hidden}}`;document.head.appendChild(st);})();
