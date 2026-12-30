// ================= THE LAP, DRAWN: the one animated moment of the app =================
// Welcome page: the track of your last session draws itself and a dot runs it once.
// Dashboard: «Guarda il giro» runs the best lap on the map with its real speed and gear, 8× faster than real time.
// Both come from the telemetry; nothing loops by itself, and with reduced motion the welcome track is shown still.

// a made-up circuit for the very first start, when no telemetry has been loaded yet
const WEL_TRACK=(()=>{const P=[];for(let i=0;i<=240;i++){const t=i/240*Math.PI*2;P.push([300+230*Math.cos(t)+40*Math.cos(3*t)-18*Math.sin(2*t),130+92*Math.sin(t)-26*Math.sin(2*t)+10*Math.cos(5*t)]);}return P;})();
function welTrack(){const S=[...lds()].filter(x=>!x.sample&&x.best).pop();if(!S)return {P:WEL_TRACK,S:null};
  try{const d=dashData(S);if(d?.xy)return {P:dashFit(d.xy,600,260,24),S,d};}catch(e){}return {P:WEL_TRACK,S:null};}
function welHeroHTML(){const {P,S}=welTrack();const path=`M${P.map(p=>p[0].toFixed(1)+' '+p[1].toFixed(1)).join('L')}Z`;
  const cap=S?`${esc(S.meta?.venue||'')} · ${tr('miglior giro')} <b class="mono">${fmtLap(S.best.time)}</b>`:tr('Carica una telemetria: qui comparirà il tuo giro');
  return `<figure class="whero" aria-label="${esc(tr('Il tracciato dell\'ultima sessione'))}"><svg viewBox="0 0 600 260" role="img"><path class="wh-bed" d="${path}"/><path class="wh-line" d="${path}" pathLength="1000"/><circle class="wh-dot" r="6"/></svg>
    <figcaption>${cap}</figcaption><button type="button" class="btn wh-again" hidden>${tr('Rivedi')}</button></figure>`;}
function welRun(fig){const svg=fig.querySelector('svg'),line=svg.querySelector('.wh-line'),dot=svg.querySelector('.wh-dot'),again=fig.querySelector('.wh-again');
  const L=line.getTotalLength(),p0=line.getPointAtLength(0);dot.setAttribute('cx',p0.x);dot.setAttribute('cy',p0.y);
  if(!MOTION_OK()){fig.classList.add('wh-done');return;}
  fig.classList.remove('wh-done','wh-go');void fig.offsetWidth;fig.classList.add('wh-go');again.hidden=true;
  // the line draws itself (CSS, 1.2 s), then the dot runs the lap once in 6 s
  setTimeout(()=>{const t0=performance.now(),T=6000;const step=now=>{if(!fig.isConnected)return;const k=Math.min(1,(now-t0)/T);const q=line.getPointAtLength(k*L);dot.setAttribute('cx',q.x);dot.setAttribute('cy',q.y);
    if(k<1)requestAnimationFrame(step);else{fig.classList.add('wh-done');again.hidden=false;}};requestAnimationFrame(step);},1200);
  again.onclick=()=>welRun(fig);}
(function(){const rh=renderHero;window.renderHero=renderHero=function(){rh();const h=$('#hero');if(!h||!h.classList.contains('welcome')||!proLook())return;
  const top=h.querySelector('.wtop');if(!top||top.querySelector('.whero'))return;try{top.insertAdjacentHTML('beforeend',welHeroHTML());welRun(top.querySelector('.whero'));}catch(e){console.error(e);}};})();

// ---------- Dashboard: run the best lap on the map ----------
const DREP={raf:0,on:false,k:0};
function drepStop(){cancelAnimationFrame(DREP.raf);DREP.on=false;}
function drepButton(S){const m=$('#stBody .dmap');if(!m||m.querySelector('.drep'))return;
  m.insertAdjacentHTML('beforeend',`<div class="drep"><button type="button" class="btn" aria-pressed="false">▶ ${tr('Guarda il giro')}</button><span class="drep-r" aria-live="off"></span></div>`);
  const b=m.querySelector('.drep button');b.onclick=()=>{if(DREP.on){drepStop();b.setAttribute('aria-pressed','false');b.textContent='▶ '+tr('Riprendi');return;}drepPlay(S,b);};}
function drepPlay(S,b){const d=dashData(S),svg=$('#dashMap');if(!d?.xy||!svg)return;const vb=svg.viewBox.baseVal;const W=vb.width,H=vb.height;
  const P=dashFit(d.xy,W,H,Math.min(110,W*0.12));const t=d.g.t,n=Math.min(P.length,t.length);const gear=d.g.get('Gear');const lap=t[n-1]-t[0];
  let g=svg.querySelector('#dRep');if(!g){svg.insertAdjacentHTML('beforeend','<g id="dRep"><circle r="13" class="dr-halo"/><circle r="6.5" class="dr-dot"/><text class="dr-lbl" dy="-18" text-anchor="middle"></text></g>');g=svg.querySelector('#dRep');}
  const readout=$('#stBody .drep-r');if(DREP.k>=1)DREP.k=0;DREP.on=true;b.setAttribute('aria-pressed','true');b.textContent='❚❚ '+tr('Pausa');
  const SPEED=8;let last=performance.now();let i=0;
  const step=now=>{if(!DREP.on||!svg.isConnected){DREP.on=false;return;}DREP.k=Math.min(1,DREP.k+(now-last)/1000*SPEED/lap);last=now;
    const tt=t[0]+DREP.k*lap;while(i<n-1&&t[i+1]<tt)i++;while(i>0&&t[i]>tt)i--;const p=P[i];if(p){g.setAttribute('transform',`translate(${p[0].toFixed(1)},${p[1].toFixed(1)})`);
      const v=Math.round(d.speed[i]),gr=gear?Math.round(gear[i]):null;g.querySelector('text').textContent=`${v} km/h${gr!=null?' · '+gr+'ª':''}`;
      if(readout)readout.textContent=`${fmtLap(tt-t[0])} / ${fmtLap(lap)} · ×${SPEED}`;g.classList.toggle('brk',d.brk[i]>5);}
    if(DREP.k<1)DREP.raf=requestAnimationFrame(step);else{DREP.on=false;b.setAttribute('aria-pressed','false');b.textContent='↻ '+tr('Rivedi');}};
  DREP.raf=requestAnimationFrame(step);}
(function(){const rs=RENDER.stint;RENDER.stint=()=>{drepStop();rs();const S=active()?.S;if(S&&proLook()&&$('#dashMap'))try{DREP.k=0;drepButton(S);}catch(e){console.error(e);}};})();
(function(){const sv=showView;window.showView=showView=function(v){if(v!=='stint')drepStop();sv(v);};})();
