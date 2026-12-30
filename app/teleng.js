// ================= 2.28: Telemetria › «Dove nasce il distacco» (the shared engine, engine.js, on the two laps on screen) =================
// A = reference (internal TW.SB / D.gB), B = your lap (internal TW.SA / D.gA). Every number is B − A: + = you lose, − = you gain.
// Two tables, both clickable (map and charts zoom on the piece):
//  · the corners of the reference split in nine phases: a heat map of where the time goes;
//  · the straights: how much of the gap you carry from the corner exit, and how much is born in shifts, acceleration
//    and top speed (the zones add up to the straight's delta), with the cause only when the channels show it.
// Called by RENDER.tele (ui35.js) after the page is drawn; nothing here wraps other functions.

const TE_PH=EN_PH.map(p=>p[0]);
function teCell(v,max){if(!Number.isFinite(v))return `<td class="na" title="${esc(tr('fase assente in questa curva (per esempio senza frenata)'))}">—</td>`;const a=Math.min(1,Math.abs(v)/Math.max(0.02,max));
  const col=v>0?`rgba(255,90,95,${(0.10+0.42*a).toFixed(2)})`:`rgba(61,214,140,${(0.10+0.42*a).toFixed(2)})`;
  return `<td style="background:${Math.abs(v)<0.005?'transparent':col}" title="${fsign(v,3)} s">${Math.abs(v)<0.005?'<span class="muted">0</span>':fsign(v,2)}</td>`;}
function teZoom(D,i0,i1){if(!TW.tr||!TW.map)return;const a=Math.max(0,D.gA.d[Math.max(0,i0)]-40),b=D.gA.d[Math.min(D.n-1,i1)]+40;TW.tr.setRange(a,b,true);
  TW.map.fitRange(Math.round(a/D.step),Math.round(b/D.step));twCursor(Math.round((i0+i1)/2),'corner');}
function teCornersHTML(D){const R=D.gB,M=D.gA;const C=enSegs(R).corners;if(!C.length)return `<p class="muted small">${tr('Nessuna curva riconosciuta sul riferimento')}</p>`;
  const rows=C.map(c=>{const ph=TE_PH.map(p=>{const r=c.ph[p];return r&&r[1]>r[0]?enSegDelta(R,M,r[0],Math.min(r[1],M.n-1)):NaN;});const tot=enSegDelta(R,M,c.B[0],Math.min(c.B[8],M.n-1));return {c,ph,tot};});
  const max=Math.max(0.05,...rows.flatMap(r=>r.ph.filter(Number.isFinite).map(Math.abs)));
  return `<table class="tet"><thead><tr><th class="l">${tr('Curva')}</th>${EN_PH.map(([,n])=>`<th title="${esc(tr(n))}">${esc(tr(n)).replace(' ','<br>')}</th>`).join('')}<th>${tr('Totale')}</th></tr></thead><tbody>
    ${rows.map(({c,ph,tot})=>`<tr data-i0="${c.B[0]}" data-i1="${c.ph.str?c.ph.str[1]:c.B[8]}"><td class="l"><b>T${c.k}</b><small class="muted"> ${Math.round(c.dApex)} m · ${esc(tr(c.cls))}</small></td>${ph.map(v=>teCell(v,max)).join('')}<td class="tot ${tot>0.005?'up':tot<-0.005?'dn':''}">${Number.isFinite(tot)?fsign(tot,3):'—'}</td></tr>`).join('')}</tbody></table>`;}
function teStraightsHTML(D){const R=D.gB,M=D.gA;const S=enSegs(R).straights;const L=S.map(st=>({st,r:enStraight(R,M,st)})).filter(x=>x.r&&x.r.B);
  if(!L.length)return `<p class="muted small">${tr('Nessun rettilineo di almeno 150 m sul riferimento')}</p>`;
  const z=(v)=>Number.isFinite(v)?`<td class="${v>0.005?'up':v<-0.005?'dn':''}">${Math.abs(v)<0.0005?'0.000':fsign(v,3)}</td>`:'<td class="na">—</td>';
  return `<table class="tet tes"><thead><tr><th class="l">${tr('Rettilineo')}</th><th>${tr('Lungo')}</th><th title="${esc(tr('distacco che arriva dalla velocità di uscita della curva prima'))}">${tr('Uscita')}</th><th>${tr('Cambiate')}</th><th>${tr('Accelerazione')}</th><th>${tr('Velocità max')}</th><th>${tr('Totale')}</th><th>${tr('V. max A / B')}</th><th class="l">${tr('Causa dai dati')}</th></tr></thead><tbody>
    ${L.map(({st,r})=>`<tr data-i0="${r.i0}" data-i1="${r.i1}"><td class="l"><b>${esc(tr(st.name))}</b></td><td>${Math.round(r.len)} m</td>${z(r.dz.exit)}${z(r.dz.shift)}${z(r.dz.acc)}${z(r.dz.top)}<td class="tot ${r.dt>0.005?'up':r.dt<-0.005?'dn':''}"><b>${fsign(r.dt,3)}</b></td>
      <td class="mono">${Math.round(r.A.vmax)} / ${Math.round(r.B.vmax)}</td><td class="l small">${esc(tr(r.cause?.txt||''))}</td></tr>`).join('')}</tbody></table>`;}
function twEngine(D){const host=$('#twBody .twtr');if(!host)return;$('#twEng')?.remove();
  const box=document.createElement('div');box.id='twEng';box.className='panel teng';
  if(!D.gB){box.innerHTML=`<div class="panel-h"><h3>${tr('Dove nasce il distacco')}</h3></div><p class="muted small">${tr('Scegli un riferimento A in alto: le tabelle dicono in quale fase di curva e in quale zona di rettilineo B perde o guadagna.')}</p>`;host.after(box);return;}
  let C='',S='';try{C=teCornersHTML(D);}catch(e){console.error(e);C=`<p class="muted small">${tr('Analisi delle curve non disponibile per questi giri')}</p>`;}
  try{S=teStraightsHTML(D);}catch(e){console.error(e);S=`<p class="muted small">${tr('Analisi dei rettilinei non disponibile per questi giri')}</p>`;}
  const tab=LS.get('tw:eng','cur');
  box.innerHTML=`<div class="panel-h"><h3>${tr('Dove nasce il distacco')}</h3><span class="seg" id="teTab"><button type="button" data-t="cur" aria-pressed="${tab==='cur'}">${tr('Curve in 9 fasi')}</button><button type="button" data-t="str" aria-pressed="${tab==='str'}">${tr('Rettilinei')}</button></span>
    <span class="muted small">${tr('Δ = B − A in secondi · + perdi · − guadagni · tempi misurati sulla stessa griglia di distanza · clic per zoomare')}</span></div>
    <div class="tew" data-t="cur"${tab==='cur'?'':' hidden'}>${C}</div><div class="tew" data-t="str"${tab==='str'?'':' hidden'}>${S}<p class="muted small">${tr('Le zone sommano il totale del rettilineo. «Uscita» è il distacco ereditato dalla velocità di uscita (stimato riportando la curva di A alla velocità di ingresso di B). La causa è indicata solo se i canali la mostrano: mai aerodinamica, scia o setup senza prove.')}</p></div>`;
  host.after(box);
  box.querySelectorAll('#teTab button').forEach(b=>b.onclick=()=>{LS.set('tw:eng',b.dataset.t);box.querySelectorAll('#teTab button').forEach(x=>x.setAttribute('aria-pressed',x===b));box.querySelectorAll('.tew').forEach(w=>w.hidden=w.dataset.t!==b.dataset.t);});
  box.querySelectorAll('tr[data-i0]').forEach(r=>r.onclick=()=>teZoom(D,+r.dataset.i0,+r.dataset.i1));}

// ---------- 2.29: the hero band of the A/B header and «Dove perdi tempo» ----------
// the lap delta B − A in big, the two laps under it (A = reference, B = your lap)
function twHeroHTML(){const lB=TW.SA?.laps.find(l=>l.i===TW.a),lA=TW.SB?.laps.find(l=>l.i===TW.b);if(!lB)return '';const d=lA?lB.time-lA.time:NaN;
  return `<div class="dhl"><span class="dhe">${lA?tr('Delta giro · B − A'):tr('Il tuo giro · B')}</span><b class="dht${Number.isFinite(d)&&Math.abs(d)>=.0005?d>0?' bad':' good':''}">${Number.isFinite(d)?twSg(d,3)+' s':twTm(lB.time)}</b>
    <small class="dhs">${lA?`<span><i class="lgB"></i> A ${tr('G')}${lA.num} ${twTm(lA.time)}</span>`:''}<span><i class="lgA"></i> B ${tr('G')}${lB.num} ${twTm(lB.time)}</span></small></div><i class="dhx" aria-hidden="true"></i>`;}
// where the time goes: the corners where B loses most, the phase the channels point to and the measured difference
// (braking point, minimum speed, full throttle point, exit speed). The cause (driving or setup) is for the Race Engineer.
function twLossPick(c){const r=c.B;if(!r)return null;const n=v=>Number.isFinite(v)?v:null;const S=[];
  if(n(c.brake)!=null&&n(r.brake)!=null&&r.brake-c.brake>=4)S.push({ph:'Frenata',s:(r.brake-c.brake)/4,t:`${tr('Frena')} ${Math.round(r.brake-c.brake)} m ${tr('prima')}`,
    w:`${tr('Il riferimento frena a')} ${Math.round(r.brake)} m, ${tr('tu a')} ${Math.round(c.brake)} m.${n(c.vMin)!=null&&n(r.vMin)!=null?` ${tr('Velocità minima')}: ${Math.round(r.vMin)} ${tr('contro')} ${Math.round(c.vMin)} km/h.`:''}`});
  if(n(c.vMin)!=null&&n(r.vMin)!=null&&r.vMin-c.vMin>=2)S.push({ph:'Centro curva',s:(r.vMin-c.vMin)/2,t:`${Math.round(r.vMin-c.vMin)} km/h ${tr('in meno in centro curva')}`,
    w:`${tr('Velocità minima: riferimento')} ${Math.round(r.vMin)} km/h, ${tr('tu')} ${Math.round(c.vMin)} km/h.`});
  if(n(c.fullThr)!=null&&n(r.fullThr)!=null&&c.fullThr-r.fullThr>=5)S.push({ph:'Uscita',s:(c.fullThr-r.fullThr)/5,t:`${tr('Gas pieno')} ${Math.round(c.fullThr-r.fullThr)} m ${tr('più tardi')}`,
    w:`${tr('Il giro di riferimento arriva al 100% a')} ${Math.round(r.fullThr)} m. ${tr('Tu lo raggiungi a')} ${Math.round(c.fullThr)} m.${n(c.vExit)!=null&&n(r.vExit)!=null&&r.vExit-c.vExit>=1?` ${tr('In uscita hai')} ${Math.round(r.vExit-c.vExit)} km/h ${tr('in meno')}.`:''}`});
  if(n(c.vExit)!=null&&n(r.vExit)!=null&&r.vExit-c.vExit>=2)S.push({ph:'Uscita',s:(r.vExit-c.vExit)/2,t:`${Math.round(r.vExit-c.vExit)} km/h ${tr('in meno in uscita')}`,
    w:`${tr('Velocità in uscita: riferimento')} ${Math.round(r.vExit)} km/h, ${tr('tu')} ${Math.round(c.vExit)} km/h.`});
  S.sort((a,b)=>b.s-a.s);return S[0]&&S[0].s>=1?S[0]:{ph:'Tratto',t:tr('Nessuna differenza netta'),w:tr('Punti di frenata, velocità minima e gas pieno sono simili: il tempo si perde lungo tutta la curva, poco per volta.')};}
function twLoss(D){const el=$('#twLoss');if(!el)return;
  if(!D.gB){el.innerHTML=`<p class="muted small twlp">${tr('Scegli un riferimento A in alto: qui compaiono le curve dove B perde più tempo e il perché misurato.')}</p>`;return;}
  const L=D.corners.filter(c=>c.B&&Number.isFinite(c.dt)).sort((a,b)=>b.dt-a.dt);const top=L.filter(c=>c.dt>0.005).slice(0,3);
  const lB=TW.SA.laps.find(l=>l.i===TW.a),lA=TW.SB.laps.find(l=>l.i===TW.b);const tot=lB&&lA?lB.time-lA.time:NaN;const rest=tot-top.reduce((s,c)=>s+c.dt,0);
  if(!top.length){el.innerHTML=`<p class="muted small twlp">${tr('B non perde tempo in nessuna curva rispetto ad A.')}</p>`;return;}
  const sel=Math.min(TW.lossSel||0,top.length-1);const P=top.map(twLossPick);const p=P[sel];
  const zones=lA&&typeof labZones==='function'?labZones(TW.SB,lA):[];
  // the name of the corner when it has one (known tracks, or written by you); «Curva 4» next to «T7» would be another count
  const label=c=>{const n=zones.find(z=>c.dApex>=z.s&&c.dApex<=z.h)?.n;return n&&!/^Curva \d+$/.test(n)?n:'';};
  el.innerHTML=`<div class="twlx">${top.map((c,i)=>`<button type="button" class="twli${i===sel?' on':''}" data-k="${c.k}" data-i="${i}"><span><b>T${c.k}${label(c)?' · '+esc(label(c)):''}</b><small>${tr(P[i].ph)} · ${Math.round(D.gA.d[c.s])}–${Math.round(D.gA.d[c.e])} m</small></span><em>+${labF(c.dt,3)} s</em></button>`).join('')}
    ${Number.isFinite(rest)?`<div class="twlr"><span>${tr('Resto del giro')}</span><em>${labSg(rest,3)} s</em></div>`:''}</div>
    <div class="twlc"><span class="deeb">${tr(p.ph)} · ${tr('giro')} ${lB?.num??''}</span><b>${esc(p.t)}</b><p>${esc(p.w)}</p>
      <button type="button" class="btn primary twlgo">${tr('Apri diagnosi')}</button></div>`;
  el.querySelectorAll('.twli').forEach(b=>b.onclick=()=>{TW.lossSel=+b.dataset.i;const c=D.corners.find(z=>z.k===+b.dataset.k);twLoss(D);twZoomCorner(c);});
  // the Race Engineer opens on this corner (matched by distance), or says why it has no diagnosis for it
  el.querySelector('.twlgo').onclick=()=>{const c=top[sel];LS.set('eng:focus',{d:Math.round(c.dApex),k:c.k,ph:p.ph,at:Date.now()});$('#proNav .pn[data-n="eng"]')?.click();};}

(function(){const st=document.createElement('style');st.textContent=`
.teng .panel-h{flex-wrap:wrap;gap:8px 14px}
.tew{overflow-x:auto}
table.tet{width:100%;border-collapse:collapse;font:500 .8rem var(--f-mono)}
table.tet th{font:600 .68rem var(--f-body);color:var(--muted);text-align:center;padding:4px 6px;border-bottom:1px solid var(--line);line-height:1.15}
table.tet th.l,table.tet td.l{text-align:left}
table.tet td{text-align:center;padding:5px 6px;border-bottom:1px solid var(--grid);white-space:nowrap}
table.tet td.na{color:var(--faint)}
table.tet td.tot{font-weight:700}
table.tet td.up{color:var(--bad)}table.tet td.dn{color:var(--good)}
table.tet tr[data-i0]{cursor:pointer}table.tet tr[data-i0]:hover td{outline:1px solid var(--edge2);outline-offset:-1px}
table.tes td.small{white-space:normal;min-width:220px;font-family:var(--f-body)}
`;document.head.append(st);})();
