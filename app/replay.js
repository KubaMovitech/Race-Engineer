// ================= TELEMETRIA · REPLAY: bar over the map, A/B cockpit, live sectors =================
// The replay moves the cursor on A's distance grid (1 m). B is read at the same point of the track (distance sync)
// or where B was at the same moment of the lap (time sync); the choice also moves B's marker on the map.
// Everything here is built once per render and then only updated (text, widths, transforms) so it keeps up at 60 fps.

const twSide=()=>{const v=LS.get('tw:side','loss');return v==='det'||v==='loss'?v:'rp';};
TW.sync=LS.get('tw:sync','d')==='t'?'t':'d';

// index of B where B was at A's time at index i (B's time on A's distance grid is increasing)
function twTimeIdx(D,i){const tb=D.gB.t,t=D.gA.t[i];let lo=0,hi=D.n-1;if(t<=tb[0])return 0;if(t>=tb[hi])return hi;
  while(hi-lo>1){const m=(lo+hi)>>1;if(tb[m]<t)lo=m;else hi=m;}return t-tb[lo]<tb[hi]-t?lo:hi;}
// B's index for A's index i, following the chosen sync
function twBIdx(D,i){return D.gB?(TW.sync==='t'?twTimeIdx(D,i):i):null;}

// ---------- sectors ----------
const twSecB=D=>[0,...D.sec,D.n-1];
function twSecOf(D,i){let k=0;while(k<D.sec.length&&i>=D.sec[k])k++;return k;}
// the game's sector times when the lap has them (same numbers as the lap buttons), otherwise from the grid
function twSecTimes(D){const n=D.sec.length+1,b=twSecB(D);const grid=g=>Array.from({length:n},(_,k)=>g.t[b[k+1]]-g.t[b[k]]);
  const off=(S,l)=>{const s=S&&l?twLapSectors(S,l):null;return s&&s.length===n?s:null;};
  return {A:off(TW.SA,D.lA)||grid(D.gA),B:D.gB?(off(TW.SB,D.lB)||grid(D.gB)):null};}
const twSecFmt=s=>!Number.isFinite(s)?'—':s>=60?fmtLap(s):s.toFixed(3);
const twSgn=(d,dec=3)=>!Number.isFinite(d)?'—':Math.abs(d)<0.5*Math.pow(10,-dec)?(0).toFixed(dec):(d>0?'+':'−')+Math.abs(d).toFixed(dec);
const twDcls=d=>!Number.isFinite(d)||Math.abs(d)<0.0005?'':d>0?'bad':'good';

// ---------- steering: degrees of the wheel when the file has them, else % of lock drawn on a 540° wheel ----------
function twSteer(g){const k='tw:@steer';if(g._c[k])return g._c[k];let o=null;const W=g.get('Steering Wheel Position');
  if(W)o={a:W,deg:true};else{const s=g.get('Steering');if(s){const u=(g.S.ch['Steering']?.u||'').toLowerCase();let mx=0;for(const v of s)mx=Math.max(mx,Math.abs(v));
    const deg=/deg|°/.test(u)||mx>110;o={a:s,deg,k:deg?1:2.7};}}
  g._c[k]=o;return o;}

// ---------- the bar over the map ----------
const TWI={home:'<path d="M6 5v14M18 6l-9 6 9 6z"/>',play:'<path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none"/>',pause:'<path d="M7.5 5h3.2v14H7.5zM13.3 5h3.2v14h-3.2z" fill="currentColor" stroke="none"/>',
  rot:'<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',fit:'<circle cx="12" cy="12" r="6.5"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4"/>',
  fs:'<path d="M14 4h6v6M10 20H4v-6M20 4l-6.5 6.5M4 20l6.5-6.5"/>',fsx:'<path d="M20 10h-6V4M4 14h6v6M14 10l6.5-6.5M10 14l-6.5 6.5"/>'};
const twIco=k=>`<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TWI[k]}</svg>`;
function twBarHTML(){const sp=String(LS.get('tw:spd',1));
  return `<div class="twrp" id="twRp">
    <button class="rpb" type="button" id="twHome" title="${esc(tr('Torna all\'inizio del giro'))}" aria-label="${esc(tr('Torna all\'inizio del giro'))}">${twIco('home')}</button>
    <button class="rpb pl" type="button" id="twPlay" title="${esc(tr('Avvia o ferma il replay (barra spaziatrice)'))}" aria-label="${esc(tr('Avvia il replay'))}">${twIco('play')}</button>
    <span class="rpt" id="twT">0:00.000</span>
    <div class="rps"><span class="rpk" id="twTicks"></span><input type="range" id="twScrub" min="0" max="1" step="1" value="0" aria-label="${esc(tr('Posizione nel giro'))}"></div>
    <select id="twSpd" title="${esc(tr('Velocità del replay'))}" aria-label="${esc(tr('Velocità del replay'))}">${['0.5','1','2','4','8'].map(v=>`<option value="${v}"${v===sp?' selected':''}>${v.replace('.',',')}×</option>`).join('')}</select>
    <span class="rpsep"></span>
    <button class="rpb rpx" type="button" id="twRot" title="${esc(tr('Ruota la mappa'))}" aria-label="${esc(tr('Ruota la mappa'))}">${twIco('rot')}</button>
    <button class="rpb rpx" type="button" id="twFit" title="${esc(tr('Tutta la pista'))}" aria-label="${esc(tr('Tutta la pista'))}">${twIco('fit')}</button>
    <button class="rpb" type="button" id="twFs" title="${esc(tr('Schermo intero'))}" aria-label="${esc(tr('Schermo intero'))}">${twIco('fs')}</button></div>`;}
function twBarBind(D){const sc=$('#twScrub');if(!sc)return;sc.max=D.n-1;
  const L=D.gA.d[D.n-1]||1;$('#twTicks').innerHTML=D.sec.map(i=>`<i style="left:${(D.gA.d[i]/L*100).toFixed(2)}%"></i>`).join('');
  sc.oninput=()=>{twPlay(false);twCursor(+sc.value,'scrub');};
  $('#twPlay').onclick=()=>twPlay();$('#twHome').onclick=()=>{const on=!!TW.play;twPlay(false);twCursor(0,'home');if(on)twPlay(true);};
  $('#twSpd').onchange=e=>LS.set('tw:spd',+e.target.value);$('#twFs').onclick=twFs;twPlayBtn();twFsBtn();}
function twBarSync(D,i){const sc=$('#twScrub');if(!sc)return;if(+sc.value!==i)sc.value=i;sc.style.setProperty('--p',(i/Math.max(1,D.n-1)*100).toFixed(2)+'%');
  const t=$('#twT');if(t)t.innerHTML=`${fmtLap(D.gA.t[i])}<small> / ${fmtLap(D.lA.time)}</small>`;}

// play / pause: real time × speed, stops at the end of the lap (play again starts from the beginning)
function twPlay(force){const D=TW.D;const on=force??!TW.play;if(TW.play){cancelAnimationFrame(TW.play);TW.play=null;}
  if(on&&D){let i0=TW.cur||0;if(i0>=D.n-2)i0=0;let t=D.gA.t[i0],last=performance.now(),i=i0;
    const tick=now=>{if(TW.D!==D||!$('#twScrub')?.isConnected||curView()!=='tele'){TW.play=null;twPlayBtn();return;}
      t+=Math.min(0.1,(now-last)/1000)*(+($('#twSpd')?.value)||1);last=now;while(i<D.n-1&&D.gA.t[i]<t)i++;
      twCursor(i,'play');if(i>=D.n-1){TW.play=null;twPlayBtn();return;}TW.play=requestAnimationFrame(tick);};
    TW.play=requestAnimationFrame(tick);}
  twPlayBtn();}
function twPlayBtn(){const b=$('#twPlay');if(!b)return;const on=!!TW.play;b.innerHTML=twIco(on?'pause':'play');b.setAttribute('aria-label',tr(on?'Ferma il replay':'Avvia il replay'));b.classList.toggle('on',on);}
function twFs(){const m=$('.twmain');if(!m)return;const on=document.fullscreenElement===m||m.classList.contains('twfs');
  if(on){m.classList.remove('twfs');if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});}
  else if(m.requestFullscreen)m.requestFullscreen().catch(()=>m.classList.add('twfs'));else m.classList.add('twfs');
  setTimeout(twFsBtn,60);}
function twFsBtn(){const b=$('#twFs'),m=$('.twmain');if(!b||!m)return;const on=document.fullscreenElement===m||m.classList.contains('twfs');b.innerHTML=twIco(on?'fsx':'fs');
  const l=tr(on?'Esci dallo schermo intero':'Schermo intero');b.title=l;b.setAttribute('aria-label',l);}
document.addEventListener('fullscreenchange',twFsBtn);

// ---------- the cockpit: A and B side by side ----------
const TWG_ARC='M 23.13 76.87 A 38 38 0 1 1 76.87 76.87';   // 270° from bottom left to bottom right, centre 50 50
function twCkSide(D,w){const g=w==='A'?D.gA:D.gB,l=w==='A'?D.lA:D.lB;const st=twSteer(g);
  return `<div class="ck ${w==='A'?'a':'b'}" data-s="${w}">
    <div class="ckn"><b>${w==='A'?'B':'A'}</b><span>${tr('G')}${l?.num??''}</span><em>${fmtLap(l?.time)}</em></div>
    <div class="ckm"><svg class="ckg" viewBox="0 0 100 92" role="img" aria-label="${esc(tr('Velocità, giri motore e marcia'))}"><path class="trk" d="${TWG_ARC}"/><path class="val" d="${TWG_ARC}" pathLength="100" stroke-dasharray="0 100"/>
      <text class="v" x="50" y="50">—</text><text class="u" x="50" y="60">km/h</text><text class="r" x="50" y="71">—</text><text class="g" x="50" y="90">—</text></svg>
      <div class="ckp"><span title="${esc(tr('Gas'))}"><i class="thr"></i></span><span title="${esc(tr('Freno'))}"><i class="brk"></i></span><small>${tr('gas')}</small><small>${tr('freno')}</small></div>
      <div class="ckw"><svg viewBox="0 0 60 40" aria-hidden="true"><g class="rot"><rect class="rim" x="4" y="5" width="52" height="30" rx="12"/><path class="sp" d="M4 21H20M40 21H56M30 27V35"/><rect class="hub" x="20" y="13" width="20" height="14" rx="3"/><path class="mk" d="M30 5V10"/></g></svg><span>${tr('Sterzo')}</span><b class="ang">—</b></div></div>
    <div class="ckt">${TW4.map(x=>`<div data-w="${x}" title="${esc(x+' · '+tr('temperatura centro, pressione, battistrada rimasto'))}"><span>${x}</span><b>—</b><small>—</small><em>—</em></div>`).join('')}<p class="ckcap">${tr('centro °C · pressione kPa · battistrada')}</p></div>
    <div class="ckf"><span>${tr('Carburante')}</span><b class="fu">—</b><i><u class="fub"></u></i>${g.get('Battery Charge Level')?`<span>${tr('Batteria')}</span><b class="ba">—</b><i><u class="bab"></u></i>`:''}</div>
    ${st?'':`<p class="muted small">${tr('Niente sterzo in questa telemetria')}</p>`}</div>`;}
function twCockpitHTML(D){const has=!!D.gB;const st=twSecTimes(D);const n=D.sec.length+1;
  // A = reference (internal B) first, B = your lap (internal A), Δ = B − A
  const row=(k,lab,a,b)=>`<tr data-k="${k}"><td class="l">${lab}</td>${has?`<td class="b">${twSecFmt(b)}</td>`:''}<td class="a">${twSecFmt(a)}</td>${has?`<td class="${twDcls(a-b)}">${twSgn(a-b)}</td>`:''}</tr>`;
  const secs=D.sec.length?Array.from({length:n},(_,k)=>row(k,'S'+(k+1),st.A[k],st.B?.[k])).join(''):'';
  return `<div class="ckh">${has?`<div class="ckd"><span>Δ B − A</span><b id="ckD">—</b><small id="ckDs"></small></div><div class="ckgap"><span>${tr('Distacco in pista')}</span><b id="ckGap">—</b></div>`:
      `<div class="ckd"><span>${tr('Tempo')}</span><b id="ckD">—</b><small id="ckDs"></small></div>`}</div>
    ${has?`<div class="cksync"><span class="seg" id="twSync"><button type="button" data-s="d" aria-pressed="${TW.sync==='d'}" title="${esc(tr('A nello stesso punto della pista di B'))}">${tr('Stesso punto')}</button><button type="button" data-s="t" aria-pressed="${TW.sync==='t'}" title="${esc(tr('A dove si trovava nello stesso istante del giro'))}">${tr('Stesso istante')}</button></span><small id="ckSyncT">${TW.sync==='t'?tr('A dove era nello stesso istante'):tr('A nello stesso punto della pista')}</small></div>`:''}
    <table class="cks"><thead><tr><th class="l">${tr('Settori')}</th>${has?'<th class="b">A</th>':''}<th class="a">${has?'B':tr('Tempo')}</th>${has?'<th>Δ</th>':''}</tr></thead><tbody>${secs}
      ${row(n,tr('Giro'),D.lA.time,D.lB?.time).replace('<tr ','<tr class="tot" ')}</tbody></table>
    <div class="ckcols${has?'':' one'}">${has?twCkSide(D,'B')+twCkSide(D,'A'):twCkSide(D,'A')+`<p class="muted small ckno">${tr('Scegli un riferimento A in alto per vedere i due giri affiancati')}</p>`}</div>`;}
function twCockpitBind(D){const root=$('#twCk');if(!root)return;
  const mx=(g,n)=>{const a=g?.get(n);let m=0;if(a)for(const v of a)if(v>m)m=v;return m;};
  const vmax=Math.max(100,Math.ceil(Math.max(mx(D.gA,'Ground Speed'),mx(D.gB,'Ground Speed'))/20)*20);
  const fmax=(S,l)=>{const c=S?.ch['Fuel Level'];if(!c)return 0;let m=0;for(const v of c.v)if(v>m)m=v;return m;};
  const fuelMax=Math.max(1,fmax(TW.SA),fmax(TW.SB));
  const side=w=>{const el=root.querySelector(`.ck[data-s="${w}"]`);if(!el)return null;const q=s=>el.querySelector(s);
    return {g:w==='A'?D.gA:D.gB,st:twSteer(w==='A'?D.gA:D.gB),arc:q('.val'),v:q('text.v'),r:q('text.r'),ge:q('text.g'),thr:q('.thr'),brk:q('.brk'),rot:q('.rot'),ang:q('.ang'),
      ty:TW4.map(x=>{const c=el.querySelector(`.ckt [data-w="${x}"]`);return {c,b:c.querySelector('b'),s:c.querySelector('small'),e:c.querySelector('em'),w:x};}),fu:q('.fu'),fub:q('.fub'),ba:q('.ba'),bab:q('.bab')};};
  TW.ck={root,D,vmax,fuelMax,A:side('A'),B:side('B'),rows:[...root.querySelectorAll('.cks tbody tr:not(.tot)')],d:$('#ckD'),ds:$('#ckDs'),gap:$('#ckGap')};
  $$('#twSync button').forEach(b=>b.onclick=()=>{TW.sync=b.dataset.s;LS.set('tw:sync',TW.sync);$$('#twSync button').forEach(x=>x.setAttribute('aria-pressed',x===b));
    $('#ckSyncT').textContent=TW.sync==='t'?tr('A dove era nello stesso istante'):tr('A nello stesso punto della pista');twCursor(TW.cur??0,'sync');});}
const twTcol=t=>!Number.isFinite(t)?'#2C2F34':t<70?'#5B8DEF':t<80?'#4FB3C8':t<95?'#4CC38A':t<105?'#F2C230':'#E5484D';
function twCkFill(C,s,k){if(!s)return;const g=s.g;const v=n=>{const a=twArr(g,n);return a?a[k]:NaN;};
  const sp=v('Ground Speed');s.arc.setAttribute('stroke-dasharray',`${Math.max(0,Math.min(100,sp/C.vmax*100)).toFixed(1)} 100`);s.v.textContent=twFmt(sp,0);
  const rpm=v('Engine RPM');s.r.textContent=Number.isFinite(rpm)?Math.round(rpm)+' rpm':'—';const ge=Math.round(v('Gear'));s.ge.textContent=!Number.isFinite(ge)?'—':ge===0?'N':ge<0?'R':ge+'ª';
  s.thr.style.transform=`scaleY(${Math.max(0,Math.min(100,v('Throttle Pos')||0))/100})`;s.brk.style.transform=`scaleY(${Math.max(0,Math.min(100,v('Brake Pos')||0))/100})`;
  if(s.st){const a=s.st.a[k];const deg=Math.max(-540,Math.min(540,a*(s.st.k||1)));s.rot.setAttribute('transform',`rotate(${deg.toFixed(1)} 30 20)`);s.ang.textContent=Number.isFinite(a)?Math.round(a)+(s.st.deg?'°':'%'):'—';}
  for(const t of s.ty){const tc=v(`Tyre Temp ${t.w} Centre`);t.c.style.setProperty('--c',twTcol(tc));t.b.textContent=Number.isFinite(tc)?Math.round(tc)+'°':'—';
    const p=v(`Tyre Pressure ${t.w}`);t.s.textContent=Number.isFinite(p)?p.toFixed(1):'—';const w=v(`Tyre Wear ${t.w}`);t.e.textContent=Number.isFinite(w)?Math.round(w)+'%':'—';}
  const fu=v('Fuel Level');s.fu.textContent=Number.isFinite(fu)?fu.toFixed(1)+' L':'—';s.fub.style.transform=`scaleX(${Math.max(0,Math.min(1,(fu||0)/C.fuelMax))})`;
  if(s.ba){const ba=v('Battery Charge Level');s.ba.textContent=Number.isFinite(ba)?Math.round(ba)+'%':'—';s.bab.style.transform=`scaleX(${Math.max(0,Math.min(1,(ba||0)/100))})`;}}
function twCockpit(D,i,j){const C=TW.ck;if(!C||C.D!==D||!C.root.isConnected)return;
  twCkFill(C,C.A,i);if(C.B&&j!=null)twCkFill(C,C.B,j);
  const k=twSecOf(D,i);C.rows.forEach((r,x)=>r.classList.toggle('on',x===k));
  if(D.gB){const s0=twSecB(D)[k];const d=D.gA.t[i]-D.gB.t[i],ds=(D.gA.t[i]-D.gA.t[s0])-(D.gB.t[i]-D.gB.t[s0]);
    C.d.textContent=twSgn(d)+' s';C.d.className=twDcls(d);C.ds.textContent=D.sec.length?`S${k+1} ${twSgn(ds)}`:'';C.ds.className=twDcls(ds);
    const gm=D.gA.d[twTimeIdx(D,i)]-D.gA.d[i];C.gap.textContent=Math.abs(gm)<1?tr('affiancati'):`A ${Math.round(Math.abs(gm))} m ${gm>0?tr('davanti'):tr('dietro')}`;}
  else{C.d.textContent=fmtLap(D.gA.t[i]);C.ds.textContent=D.sec.length?`S${k+1} ${twSecFmt(D.gA.t[i]-D.gA.t[twSecB(D)[k]])}`:'';}}

(function(){const st=document.createElement('style');st.textContent=`
.twrp{position:absolute;left:50%;bottom:12px;transform:translateX(-50%);width:min(760px,calc(100% - 24px));display:flex;align-items:center;gap:6px;padding:6px 8px;background:rgba(12,13,15,.94);border:1px solid var(--line);border-radius:8px;z-index:2}
.rpb{width:32px;height:32px;flex:none;display:grid;place-items:center;background:transparent;border:0;border-radius:6px;color:var(--muted);cursor:pointer;padding:0}
.rpb:hover{background:rgba(255,255,255,.06);color:var(--ink)}.rpb:focus-visible{outline:2px solid var(--pacc);outline-offset:1px}
.rpb.pl{width:36px;height:36px;border-radius:50%;background:var(--pacc,var(--accent));color:var(--accent-ink,#0C0D0F);transition:transform .16s cubic-bezier(.23,1,.32,1)}.rpb.pl:hover{background:var(--pacc2,var(--accent2));color:var(--accent-ink,#0C0D0F)}
@media (hover:hover) and (pointer:fine){.rpb.pl:active{transform:scale(.94)}}
.rpt{font:500 .95rem var(--f-timing,var(--f-mono));font-variant-numeric:tabular-nums;color:var(--ink);white-space:nowrap;min-width:9.5em}.rpt small{color:var(--faint,var(--muted));font-size:.82em}
.rps{position:relative;flex:1;min-width:60px;display:flex;align-items:center}.rpk{position:absolute;left:6px;right:6px;top:50%;height:12px;margin-top:-6px;pointer-events:none}.rpk i{position:absolute;top:0;width:2px;height:12px;margin-left:-1px;background:rgba(242,242,240,.45)}
#twScrub{-webkit-appearance:none;appearance:none;width:100%;height:24px;margin:0;background:transparent;cursor:pointer;position:relative}
#twScrub::-webkit-slider-runnable-track{height:4px;border-radius:2px;background:linear-gradient(90deg,var(--pacc,var(--accent)) var(--p,0%),rgba(255,255,255,.14) var(--p,0%))}
#twScrub::-moz-range-track{height:4px;border-radius:2px;background:linear-gradient(90deg,var(--pacc,var(--accent)) var(--p,0%),rgba(255,255,255,.14) var(--p,0%))}
#twScrub::-webkit-slider-thumb{-webkit-appearance:none;width:12px;height:12px;margin-top:-4px;border-radius:50%;background:var(--ink,#F2F2F0);border:0}#twScrub::-moz-range-thumb{width:12px;height:12px;border-radius:50%;background:var(--ink,#F2F2F0);border:0}
#twScrub:focus-visible{outline:2px solid var(--pacc);outline-offset:2px}
.twrp select{width:auto;height:30px;padding:0 6px;font:500 .9rem var(--f-timing,var(--f-mono));font-variant-numeric:tabular-nums}
.rpsep{width:1px;height:20px;background:var(--line);flex:none}
.twmain.twfs{position:fixed;inset:0;z-index:80;margin:0;padding:12px;background:var(--bg,#0C0D0F);height:100vh;grid-template-rows:minmax(0,1fr)}
.twmain:fullscreen{padding:12px;background:var(--bg,#0C0D0F);grid-template-rows:minmax(0,1fr)}
.twmain:is(.twfs,:fullscreen) .twmapp{min-height:0}.twmain:is(.twfs,:fullscreen) .twmapw{min-height:0}.twmain:is(.twfs,:fullscreen) .twins{max-height:none;overflow:auto}
@media (max-width:1100px){.twmain:is(.twfs,:fullscreen){overflow:auto;grid-template-rows:72vh auto}}
.twins .panel-h .sp{flex:1}#twWh[hidden]{display:none}
@media (min-width:1101px){.twmain>.twins{contain:size;max-height:none;overflow:auto}}
.ckh{display:flex;align-items:flex-end;gap:16px;margin-bottom:10px}.ckh span{display:block;font:600 .66rem var(--f-body,inherit);letter-spacing:.08em;color:var(--muted);text-transform:uppercase}
.ckd b{display:inline-block;font:500 2.1rem/1 var(--f-timing,var(--f-mono));font-variant-numeric:tabular-nums;color:var(--ink);min-width:4.6ch}.ckd small{margin-left:10px;font:500 1rem var(--f-timing,var(--f-mono));font-variant-numeric:tabular-nums;color:var(--muted)}
.ckh .good{color:var(--good)!important}.ckh .bad{color:var(--bad)!important}.ckgap{margin-left:auto;text-align:right}.ckgap b{font:500 1.15rem var(--f-timing,var(--f-mono));font-variant-numeric:tabular-nums}
.cksync{display:flex;align-items:center;gap:10px;margin-bottom:10px;flex-wrap:wrap}.cksync small{color:var(--muted);font-size:.78rem}
table.cks{width:100%;font:500 .92rem var(--f-timing,var(--f-mono));font-variant-numeric:tabular-nums;margin-bottom:12px;border-collapse:collapse}
table.cks th{font:600 .66rem var(--f-body,inherit);letter-spacing:.08em;text-transform:uppercase;color:var(--muted);text-align:right;padding:4px 8px}table.cks th.a{color:var(--lapA)}table.cks th.b{color:var(--lapB)}
table.cks td{text-align:right;padding:3px 8px;border-top:1px solid var(--line)}table.cks .l{text-align:left}table.cks td.good{color:var(--good)}table.cks td.bad{color:var(--bad)}
table.cks tr.on td{background:var(--panel2)}table.cks tr.on td.l{box-shadow:inset 2px 0 0 var(--pacc,var(--accent));color:var(--ink)}table.cks tr.tot td{font-weight:600}
.ckcols{display:grid;grid-template-columns:1fr 1fr;gap:10px}.ckcols.one{grid-template-columns:1fr}.ckno{align-self:center;text-align:center}
.ck{border:1px solid var(--line);border-radius:6px;padding:8px;background:var(--panel2);min-width:0}.ck.a{border-top:2px solid var(--lapA)}.ck.b{border-top:2px solid var(--lapB)}
.ckn{display:flex;align-items:baseline;gap:8px;margin-bottom:2px}.ckn b{font:700 1rem var(--f-display,inherit)}.ck.a .ckn b{color:var(--lapA)}.ck.b .ckn b{color:var(--lapB)}.ckn span{color:var(--muted);font-size:.8rem}.ckn em{margin-left:auto;font:500 .9rem var(--f-timing,var(--f-mono));font-style:normal;font-variant-numeric:tabular-nums;color:var(--muted)}
.ckm{display:flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:center;margin-bottom:6px}.ckg{flex:1 1 100px;min-width:0;max-width:150px;height:auto;display:block}
.ckg path{fill:none;stroke-width:7;stroke-linecap:round}.ckg .trk{stroke:rgba(255,255,255,.08)}.ck.a .ckg .val{stroke:var(--lapA)}.ck.b .ckg .val{stroke:var(--lapB)}
.ckg text{text-anchor:middle;fill:var(--ink);font-family:var(--f-timing,var(--f-mono));font-variant-numeric:tabular-nums}.ckg .v{font-size:23px;font-weight:500}.ckg .u{font-size:7px;fill:var(--muted)}.ckg .r{font-size:8px;fill:var(--muted)}.ckg .g{font-size:17px;font-weight:600}
.ckp{display:grid;grid-template-columns:12px 12px;gap:2px 6px;justify-items:center;flex:none}.ckp span{width:10px;height:64px;background:rgba(255,255,255,.07);border-radius:2px;overflow:hidden;display:flex;align-items:flex-end}
.ckp i{display:block;width:100%;height:100%;transform-origin:bottom;transform:scaleY(0)}.ckp .thr{background:var(--good)}.ckp .brk{background:var(--bad)}.ckp small{font-size:.6rem;color:var(--muted);writing-mode:vertical-rl;transform:rotate(180deg);height:30px}
.ckw{flex:none;display:flex;flex-direction:column;align-items:center;gap:1px;width:54px}.ckw svg{width:50px;height:34px;overflow:visible;margin-bottom:2px}
.ckw .rim{fill:none;stroke:var(--muted);stroke-width:3.4}.ckw .sp{stroke:var(--muted);stroke-width:2.6;stroke-linecap:round}.ckw .hub{fill:#202226;stroke:var(--edge2,#383B41)}.ckw .mk{stroke:var(--pacc,var(--accent));stroke-width:3.4;stroke-linecap:round}
.ckw span{font-size:.62rem;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}.ckw b{font:500 1rem/1 var(--f-timing,var(--f-mono));font-variant-numeric:tabular-nums}
.ckt{display:grid;grid-template-columns:1fr 1fr;gap:4px;margin-bottom:8px}
.ckt>div{--c:#2C2F34;display:grid;grid-template-columns:1fr auto;align-items:baseline;gap:0 6px;padding:4px 7px;border-radius:4px;background:color-mix(in srgb,var(--c) 16%,transparent);border-left:3px solid var(--c);min-width:0}
.ckt span{font-size:.66rem;color:var(--muted);grid-area:1/1}.ckt b{grid-area:1/2;font:500 1rem/1.15 var(--f-timing,var(--f-mono));font-variant-numeric:tabular-nums}
.ckt small,.ckt em{font:500 .74rem var(--f-timing,var(--f-mono));font-style:normal;font-variant-numeric:tabular-nums;color:var(--muted);white-space:nowrap}.ckt small{grid-area:2/1}.ckt em{grid-area:2/2}.ckcap{grid-column:1/-1;margin:0;font-size:.62rem;color:var(--faint,var(--muted));text-align:right}
.ckf{display:grid;grid-template-columns:auto auto 1fr;align-items:center;gap:4px 8px;font-size:.78rem}.ckf span{color:var(--muted)}.ckf b{font:500 .95rem var(--f-timing,var(--f-mono));font-variant-numeric:tabular-nums;text-align:right}
.ckf i{height:4px;background:rgba(255,255,255,.08);border-radius:2px;overflow:hidden}.ckf u{display:block;height:100%;width:100%;transform-origin:left;transform:scaleX(0);background:var(--muted)}.ckf .bab{background:var(--cyan,#6EC3E6)}
`;document.head.appendChild(st);})();
