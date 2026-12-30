// ================= 3.4: «Tratti, accelerazioni e valori» in Telemetria =================
// What the acceleration report, the section times and the channel report of a professional tool give, on the two laps already
// chosen (B = your lap, A = reference): the numbers come from sections.js. Also here: the turn/straight bar and the
// minimum/maximum/mean marks of the charts (TWTraces.draw, ui35.js).
const SX_TAB={sez:'Tempi per tratto',acc:'Accelerazioni e frenate',val:'Minimo, massimo e media'};
const sxF=(v,d=3)=>Number.isFinite(v)?v.toFixed(d).replace('.',','):'—';
const sxD=(v,d=3)=>!Number.isFinite(v)?'':`<b class="${+v.toFixed(d)>0?'up':+v.toFixed(d)<0?'dn':'muted'}">${twSg(v,d)}</b>`;
const SXV={run:-1,kind:'acc'};   // −1 = the longest one
function sxPanel(D){const el=$('#twSx');if(!el||!D)return;const tab=SX_TAB[LS.get('sx:tab','sez')]?LS.get('sx:tab','sez'):'sez';
  el.innerHTML=`<div class="panel-h"><h3>${tr('Tratti, accelerazioni e valori')}</h3><span class="seg" role="group">${Object.entries(SX_TAB).map(([k,l])=>`<button type="button" data-sx="${k}" aria-pressed="${k===tab}">${tr(l)}</button>`).join('')}</span></div><div class="sxb"></div>`;
  const box=el.querySelector('.sxb');el.querySelectorAll('[data-sx]').forEach(b=>b.onclick=()=>{LS.set('sx:tab',b.dataset.sx);sxPanel(D);$(`#twSx [data-sx="${b.dataset.sx}"]`)?.focus();});
  try{(tab==='sez'?sxTimesHTML:tab==='acc'?sxAccHTML:sxValHTML)(box,D);}catch(e){console.error(e);box.innerHTML=`<p class="muted">${tr('Calcolo non riuscito su questi giri')}</p>`;}}
const sxZoom=(D,i0,i1)=>{const d=D.gA.d;TW.tr.setRange(Math.max(0,d[Math.max(0,i0)]-20),d[Math.min(D.n-1,i1)]+20,true);$('.twtr')?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});};

// ---------- 1. every lap × every section ----------
function sxTimesHTML(box,D){const S=TW.SA;let laps=enLaps(S);if(!laps.includes(D.lA))laps=[...laps,D.lA];const ref=laps.filter(l=>!l.invalid).reduce((b,l)=>!b||l.time<b.time?l:b,null)||D.lA;const T=sxTimes(S,laps,ref);
  if(!T||T.rows.length<1){box.innerHTML=`<p class="muted">${tr('Nessun giro completo in questa sessione')}</p>`;return;}
  // the laps that fit the page: the fastest ones and the one you are studying; the rest with the button
  const room=Math.max(4,Math.floor((box.clientWidth-430)/62)),all=LS.get('sx:all',false)===true;let show=T.rows;
  if(!all&&show.length>room){const keep=new Set([...T.rows].sort((a,b)=>a.l.time-b.l.time).slice(0,room-1).map(r=>r.l.i).concat(D.lA.i));show=T.rows.filter(r=>keep.has(r.l.i));}
  const gl=T.med.map((m,k)=>m-T.best[k].t),gm=Math.max(...gl,1e-3),many=T.rows.length>1;
  const cell=(r,k)=>{const t=r.t[k],b=T.best[k];const c=!many?'':r.l===b.l?'b':t<=b.t*1.004?'g':'';return `<td class="${c}">${sxF(t,2)}</td>`;};
  const lab=l=>`${tr('G')}${l.num}`;
  box.innerHTML=`<div class="sxk"><div><small>${tr('Giro più veloce')}</small><b>${twTm(T.fast.time)}</b><span>${lab(T.fast)}</span></div>
      <div title="${esc(tr('somma del tratto migliore di ogni giro: pezzi di giri diversi, non sempre ripetibili insieme'))}"><small>${tr('Somma dei tratti migliori')}</small><b>${twTm(T.eclectic)}</b><span>${sxD(T.eclectic-T.fast.time)} ${tr('sul giro più veloce')}</span></div>
      <div title="${esc(tr('il giro intero più veloce partendo da un punto qualsiasi: la fine di un giro e l’inizio del successivo, guidati davvero uno dopo l’altro'))}"><small>${tr('Giro mobile più veloce')}</small><b>${twTm(T.rolling.t)}</b><span>${T.rolling.k?`${tr('da')} ${esc(tr(T.sec[T.rolling.k].name))}, ${lab(T.rolling.l)} → ${lab(T.rolling.next)}`:`${tr('è il')} ${lab(T.rolling.l)}`}</span></div>
      ${T.rows.length>room?`<button type="button" class="btn sm sxall">${all?tr('Solo i giri migliori'):`${tr('Tutti i')} ${T.rows.length} ${tr('giri')}`}</button>`:''}</div>
    <div class="tw"><table class="lbt sxt"><thead><tr><th class="l">${tr('Tratto')}</th>${show.map(r=>`<th class="${r.l===D.lA?'me':''}">${lab(r.l)}</th>`).join('')}<th>${tr('Migliore')}</th><th class="l">${tr('Di solito perdi')}</th></tr></thead><tbody>
      ${T.sec.map((s,k)=>`<tr data-k="${k}" tabindex="0" title="${esc(tr('Apri il tratto sui grafici'))}"><td class="l"><i class="${s.type}"></i>${esc(tr(s.name))}</td>${show.map(r=>cell(r,k)).join('')}<td class="bst">${sxF(T.best[k].t,3)} <small>${lab(T.best[k].l)}</small></td><td class="l">${many?`<span class="sxl"><i style="width:${Math.round(gl[k]/gm*100)}%"></i></span>${sxF(gl[k],2)} s`:'—'}</td></tr>`).join('')}
      <tr class="ptot"><td class="l">${tr('Giro')}</td>${show.map(r=>`<td>${twTm(r.l.time).replace(/(,\d\d)\d$/,'$1')}</td>`).join('')}<td class="bst">${twTm(T.eclectic)}</td><td class="l">${many?`${sxF(gl.reduce((a,b)=>a+b,0),2)} s`:'—'}</td></tr></tbody></table></div>
    <p class="muted small">${tr('Curva = dalla frenata fino al gas pieno in uscita. Viola: il migliore di quel tratto. Verde: entro lo 0,4%. «Di solito perdi» è la distanza tra il tuo tempo mediano e il migliore.')}</p>`;
  box.querySelector('.sxall')?.addEventListener('click',()=>{LS.set('sx:all',!all);sxPanel(D);});
  const f=T.rows[0]&&lapGrid(S,ref,1,undefined).n?(D.n-1)/(lapGrid(S,ref,1).n-1):1;
  box.querySelectorAll('tr[data-k]').forEach(r=>{const go=()=>{const s=T.sec[+r.dataset.k];sxZoom(D,Math.round(s.i0*f),Math.round(s.i1*f));};r.onclick=go;r.onkeydown=e=>{if(e.key==='Enter')go();};});}

// ---------- 2. accelerations and brakings ----------
function sxAccHTML(box,D){const g=D.gA,R=sxRuns(g);if(!R.length){box.innerHTML=`<p class="muted">${tr('Nessuna accelerazione o frenata riconosciuta')}</p>`;return;}
  const kind=SXV.kind,L=R.filter(r=>r.k===kind);const r=L[SXV.run]||L.reduce((b,x)=>!b||Math.abs(x.v1-x.v0)>Math.abs(b.v1-b.v0)?x:b,null);if(!r){SXV.kind=R[0].k;return sxAccHTML(box,D);}const V=new Map(L.map(x=>[x,sxVs(g,x,D.gB)]));
  const st=sxSteps(g),ST=kind==='acc'?st:[...st].reverse(),X=sxExt(g,kind,ST);const m=V.get(r),steps=ST.filter((x,i)=>ST.some((y,j)=>i!==j&&X.min[i<j?x+'|'+y:y+'|'+x]));
  const own={},oth={};steps.forEach(a=>steps.forEach(b=>{const t=sxPair(g,r,a,b);if(Number.isFinite(t)&&t>0)own[a+'|'+b]=t;if(m){const q=sxPair(D.gB,m.r,a,b);if(Number.isFinite(q)&&q>0)oth[a+'|'+b]=q;}}));
  const mat=(t,sub,val,note)=>`<div class="sxm"><h4>${t}<small>${sub}</small></h4><table class="lbt"><thead><tr><th class="l">${tr('da')} ＼ ${tr('a')}</th>${steps.slice(1).map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${steps.slice(0,-1).map((a,i)=>`<tr><th class="l">${a}</th>${steps.slice(1).map((b,j)=>j<i?'<td></td>':`<td>${val(a+'|'+b)}</td>`).join('')}</tr>`).join('')}</tbody></table><p class="muted small">${note}</p></div>`;
  const W=1000,H=96,v=smooth_(g),mx=Math.max(...v)*1.04,x=i=>i/(g.n-1)*W,y=s=>H-s/mx*(H-6);const pts=[];for(let i=0;i<g.n;i+=Math.max(1,Math.round(g.n/900)))pts.push(x(i).toFixed(1)+','+y(v[i]).toFixed(1));
  box.innerHTML=`<svg class="sxs" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(tr('Velocità del giro con accelerazioni e frenate'))}">${R.map((q,i)=>`<rect data-r="${i}" class="${q.k}${q===r?' on':''}" x="${x(q.i0).toFixed(1)}" y="0" width="${Math.max(1,x(q.i1)-x(q.i0)).toFixed(1)}" height="${H}"><title>${esc(tr(q.name))} · ${Math.round(q.v0)} → ${Math.round(q.v1)} km/h · ${sxF(q.dt,2)} s</title></rect>`).join('')}<polyline points="${pts.join(' ')}"/></svg>
    <div class="sxa"><div class="sxlist"><span class="seg" role="group">${[['acc','Accelerazioni'],['dec','Frenate']].map(([k,l])=>`<button type="button" data-kd="${k}" aria-pressed="${k===kind}">${tr(l)}</button>`).join('')}</span>
      <div class="sxrs">${L.map((q,i)=>{const z=V.get(q);return `<button type="button" data-i="${i}" aria-pressed="${q===r}"><b>${esc(tr(q.name))}</b><span>${Math.round(q.v0)} → ${Math.round(q.v1)} km/h</span><span>${sxF(q.dt,2)} s · ${Math.round(q.m)} m</span><em>${z&&Number.isFinite(z.dt)?sxD(z.dt,2):''}</em></button>`;}).join('')}</div></div>
    <div class="sxr"><div class="sxh"><b>${esc(tr(r.name))}</b><span>${tr('media')} ${sxF(Math.abs(r.g),2)} g${Number.isFinite(r.pk)?` · ${tr('picco')} ${sxF(r.pk,2)} g`:''} · ${Math.round(r.m)} m</span>${m&&Number.isFinite(m.dt)?`<span>${tr('contro A, tra')} ${Math.round(m.a)} ${tr('e')} ${Math.round(m.b)} km/h: ${sxD(m.dt,2)} s</span>`:D.gB?`<span class="muted">${tr('nel giro A non c’è un tratto confrontabile')}</span>`:''}<button type="button" class="btn sm sxgo">${tr('Vedi sui grafici')}</button></div>
      <div class="sxms">${mat(tr('Tratto scelto'),tr('secondi, giro B'),k=>own[k]?`${sxF(own[k],2)}${oth[k]?`<small>${sxD(own[k]-oth[k],2)}</small>`:''}`:'',D.gB?tr('Sotto: differenza con lo stesso tratto di A'):tr('Scegli un riferimento A per la differenza'))}
      ${mat(tr('Il più rapido del giro'),tr('tra tutti i tratti'),k=>X.min[k]?`${sxF(X.min[k].t,2)}<small>${X.min[k].r.c?'T'+X.min[k].r.c:''}</small>`:'',kind==='acc'?tr('Dove l’auto spinge meglio'):tr('Dove freni più forte'))}
      ${mat(tr('Il più lento del giro'),tr('tra tutti i tratti'),k=>X.max[k]?`${sxF(X.max[k].t,2)}<small>${X.max[k].r.c?'T'+X.max[k].r.c:''}</small>`:'',tr('Salite, marce, scia e pattinamento cambiano questi tempi: confronta la stessa curva'))}</div></div></div>`;
  box.querySelectorAll('[data-kd]').forEach(b=>b.onclick=()=>{SXV.kind=b.dataset.kd;SXV.run=-1;sxPanel(D);$(`#twSx [data-kd="${b.dataset.kd}"]`)?.focus();});
  box.querySelectorAll('.sxrs button').forEach(b=>b.onclick=()=>{SXV.run=+b.dataset.i;const top=box.querySelector('.sxrs').scrollTop;sxPanel(D);const q=$('#twSx .sxrs');if(q)q.scrollTop=top;$(`#twSx .sxrs [data-i="${b.dataset.i}"]`)?.focus({preventScroll:true});});
  box.querySelectorAll('rect[data-r]').forEach(e=>e.onclick=()=>{const q=R[+e.dataset.r];SXV.kind=q.k;SXV.run=R.filter(z=>z.k===q.k).indexOf(q);sxPanel(D);});
  box.querySelector('.sxgo').onclick=()=>sxZoom(D,r.i0,r.i1);}

// ---------- 3. minimum, maximum and mean of a channel in every section ----------
function sxChannels(D){const S=TW.SA;const known=[...Object.keys(TWC).filter(k=>k!=='@delta'&&k!=='@speedD'&&k!=='Lap Distance'),...Object.keys(TWW).flatMap(k=>TW4.map(w=>k.replace('#',w)))];const L=known.filter(n=>n[0]==='@'?twArr(D.gA,n):S.ch[n]);const rest=Object.keys(S.ch).filter(n=>!L.includes(n)&&!/^GPS|Session|^Lap |Beacon|Current Sector/i.test(n)).sort();return {L,rest};}
function sxValHTML(box,D){const {L,rest}=sxChannels(D);let ch=LS.get('sx:ch','Ground Speed');if(!L.includes(ch)&&!rest.includes(ch))ch=L[0]||rest[0];if(!ch){box.innerHTML=`<p class="muted">${tr('Nessun canale leggibile')}</p>`;return;}
  const g=D.gA,a=twArr(g,ch),b=D.gB?twArr(D.gB,ch):null,m=twMeta(ch),dec=m[2],step=STEP_CH.test(ch),u=m[1]||TW.SA.ch[ch]?.u||'';const sec=sxSecs(g);
  const row=(n,i0,i1,k)=>{const x=sxStats(g,a,i0,i1),z=b?sxStats(D.gB,b,i0,Math.min(i1,D.gB.n-1)):null;return `<tr${k==null?' class="ptot"':` data-k="${k}" tabindex="0"`}><td class="l">${k==null?'':`<i class="${sec[k].type}"></i>`}${esc(tr(n))}</td><td>${twFmt(x.min,dec)}</td><td>${twFmt(x.avg,step?1:dec)}</td><td>${twFmt(x.max,dec)}</td>${b?`<td class="ra">${twFmt(z.min,dec)}</td><td class="ra">${twFmt(z.avg,step?1:dec)}</td><td class="ra">${twFmt(z.max,dec)}</td><td>${twSg(x.avg-z.avg,step?1:dec)}</td>`:''}</tr>`;};
  const opt=n=>`<option value="${esc(n)}"${n===ch?' selected':''}>${esc(tr(twMeta(n)[0]))}</option>`;
  box.innerHTML=`<div class="sxk"><label class="sxc">${tr('Canale')} <select id="sxCh"><optgroup label="${esc(tr('Principali'))}">${L.map(opt).join('')}</optgroup>${rest.length?`<optgroup label="${esc(tr('Altri canali'))}">${rest.map(opt).join('')}</optgroup>`:''}</select></label><span class="muted small">${u?tr('in')+' '+esc(u)+' · ':''}${tr('media pesata sul tempo')}</span></div>
    <div class="tw"><table class="lbt sxt val"><thead><tr><th class="l" rowspan="2">${tr('Tratto')}</th><th colspan="3">B · ${tr('il tuo giro')}</th>${b?`<th colspan="3" class="ra">A · ${tr('riferimento')}</th><th>B − A</th>`:''}</tr><tr><th>${tr('Minimo')}</th><th>${tr('Media')}</th><th>${tr('Massimo')}</th>${b?`<th class="ra">${tr('Minimo')}</th><th class="ra">${tr('Media')}</th><th class="ra">${tr('Massimo')}</th><th>${tr('Media')}</th>`:''}</tr></thead><tbody>${sec.map((s,k)=>row(s.name,s.i0,s.i1,k)).join('')}${row('Giro',0,g.n-1,null)}</tbody></table></div>
    ${D.gB&&!b?`<p class="muted small">${tr('Il giro A non contiene questo canale')}</p>`:''}`;
  box.querySelector('#sxCh').onchange=e=>{LS.set('sx:ch',e.target.value);sxPanel(D);$('#sxCh')?.focus();};
  box.querySelectorAll('tr[data-k]').forEach(r=>{const go=()=>{const s=sec[+r.dataset.k];sxZoom(D,s.i0,s.i1);};r.onclick=go;r.onkeydown=e=>{if(e.key==='Enter')go();};});}

// ---------- on the charts ----------
// turns (gold) and straights (grey) on one line under the corner numbers
function sxBar(T,c,y){const D=T.D,d=D.gA.d,[lo,hi]=T.lohi();for(const s of sxSecs(D.gA)){const a=Math.max(lo,d[s.i0]),b=Math.min(hi,d[s.i1]);if(b<=a)continue;const p=T.xPx(a),q=T.xPx(b);c.fillStyle=s.type==='turn'?'#a8864f':'#3d3831';c.fillRect(p+.5,y,Math.max(1,q-p-1),4);}}
const sxMarksOn=()=>LS.get('tw:mma',false)===true;
// ▲ highest and ▼ lowest point of your lap in what you see, and a line for the mean
function sxMarks(T,c,p,Y,i0,i1,top,h){if(!sxMarksOn()||p.id==='Gear'||p.id==='@delta')return;const many=p.series.length>2,s=many?null:p.series[p.series.length-1];const R=T.cv.clientWidth-T.padR,f='600 11px "JetBrains Mono",monospace';c.font=f;
  if(many){const t=p.series.map(q=>`${q.tag} ${twFmt(sxStats(T.D.gA,q.a,i0,i1).avg,p.dec)}`).join('  '),w=c.measureText('◆ '+t).width+12;c.fillStyle='rgba(8,8,10,.86)';c.fillRect(R-w,top+5,w,19);c.fillStyle='#d2ccc4';c.fillText('◆ '+t,R-w+6,top+18);return;}
  const x=sxStats(T.D.gA,s.a,i0,i1);if(!Number.isFinite(x.avg))return;const t=`▼ ${twFmt(x.min,p.dec)}  ◆ ${twFmt(x.avg,p.dec)}  ▲ ${twFmt(x.max,p.dec)}`,w=c.measureText(t).width+12;
  c.save();c.setLineDash([2,4]);c.strokeStyle='rgba(237,195,124,.7)';c.lineWidth=1;c.beginPath();c.moveTo(T.padL,Y(x.avg));c.lineTo(R,Y(x.avg));c.stroke();c.setLineDash([]);
  const d=T.D.gA.d,tri=(i,v,up)=>{const px=T.xPx(d[i]),py=Y(v);c.fillStyle='#fff';c.strokeStyle='#14110d';c.lineWidth=1;c.beginPath();if(up){c.moveTo(px,py-1);c.lineTo(px-5,py-9);c.lineTo(px+5,py-9);}else{c.moveTo(px,py+1);c.lineTo(px-5,py+9);c.lineTo(px+5,py+9);}c.closePath();c.fill();c.stroke();};
  tri(x.imin,x.min,false);tri(x.imax,x.max,true);c.restore();c.fillStyle='rgba(8,8,10,.86)';c.fillRect(R-w,top+5,w,19);c.font=f;c.fillStyle='#d2ccc4';c.fillText(t,R-w+6,top+18);}

(function(){const st=document.createElement('style');st.textContent=`
#twSx{margin:16px 0}#twSx .panel-h{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.sxb{padding:12px 14px}
.sxk{display:flex;flex-wrap:wrap;align-items:stretch;gap:10px;margin-bottom:12px}.sxk>div{display:grid;gap:1px;padding:8px 14px;border:1px solid var(--line);border-radius:8px;background:var(--panel2)}.sxk small{color:var(--muted);font-size:.76rem}.sxk b{font:600 1.08rem "JetBrains Mono",monospace}.sxk span{font-size:.76rem;color:var(--muted)}.sxk span b{font-size:.76rem}.sxk .sxall{margin-left:auto;align-self:center}
#twSx b.up{color:#EE6B6F}#twSx b.dn{color:#4CC38A}
.sxt td,.sxt th{text-align:right;padding:4px 7px;white-space:nowrap;font-size:.8rem}.sxt .l{text-align:left}.sxt td:not(.l){font-family:"JetBrains Mono",monospace;font-size:.76rem}.sxt tbody tr[data-k]{cursor:pointer}.sxt tbody tr[data-k]:hover td{background:rgba(237,195,124,.07)}.sxt tr[data-k]:focus-visible{outline:2px solid #edc37c;outline-offset:-2px}
.sxt td.b{color:var(--best,#b98cff);font-weight:700}.sxt td.g{color:#4CC38A}.sxt th.me{color:#edc37c}.sxt .bst small{color:var(--muted)}.sxt td i.turn,.sxt td i.str{display:inline-block;width:14px;height:4px;border-radius:2px;margin-right:8px;vertical-align:middle;background:#a8864f}.sxt td i.str{background:#5a5349}
.sxl{display:inline-block;width:74px;height:6px;border-radius:3px;background:rgba(255,255,255,.06);margin-right:8px;vertical-align:middle;overflow:hidden}.sxl i{display:block;height:100%;background:#edc37c}.sxt .ptot td{border-top:1px solid var(--line);font-weight:600}.sxt .ra{color:var(--silver,#d8e2ee)}
.sxt.val{max-width:900px}.sxt.val thead tr:first-child th[colspan]{text-align:center}
.sxs{display:block;width:100%;height:96px;border:1px solid var(--line);border-radius:8px;background:rgba(0,0,0,.25)}.sxs rect{cursor:pointer;opacity:.5}.sxs rect.acc{fill:rgba(237,195,124,.22)}.sxs rect.dec{fill:rgba(216,226,238,.14)}.sxs rect:hover{opacity:.85}.sxs rect.on{opacity:1;stroke:#edc37c;stroke-width:1;vector-effect:non-scaling-stroke}.sxs rect.acc.on{fill:rgba(237,195,124,.42)}.sxs rect.dec.on{fill:rgba(216,226,238,.34);stroke:#d8e2ee}.sxs polyline{fill:none;stroke:#f4efe8;stroke-width:1.5;vector-effect:non-scaling-stroke;pointer-events:none}
.sxa{display:grid;grid-template-columns:minmax(300px,340px) minmax(0,1fr);gap:16px;margin-top:12px}.sxrs{display:grid;gap:3px;margin-top:8px;max-height:420px;overflow-y:auto;align-content:start}
.sxrs button{display:grid;grid-template-columns:minmax(84px,1fr) auto auto 46px;gap:2px 10px;align-items:baseline;text-align:left;font:inherit;font-size:.8rem;color:inherit;background:none;border:1px solid transparent;border-radius:6px;padding:6px 8px;cursor:pointer}.sxrs button:hover{background:rgba(255,255,255,.04)}.sxrs button[aria-pressed="true"]{border-color:rgba(237,195,124,.5);background:rgba(237,195,124,.09)}.sxrs span{color:var(--muted);font-size:.74rem;white-space:nowrap}.sxrs em{font:600 .74rem "JetBrains Mono",monospace;text-align:right}
.sxh{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;font-size:.84rem}.sxh>b{font-size:1.02rem}.sxh .btn{margin-left:auto}.sxh>span{color:var(--muted)}
.sxms{display:grid;grid-template-columns:repeat(auto-fit,minmax(330px,1fr));gap:14px;margin-top:10px}.sxm h4{margin:0 0 4px;font-size:.86rem;font-weight:600}.sxm h4 small{margin-left:8px;color:var(--muted);font-weight:400}.sxm table{width:100%}.sxm td,.sxm th{padding:4px 5px;text-align:right;font:500 .74rem "JetBrains Mono",monospace;height:34px}.sxm th.l{text-align:left;white-space:nowrap}.sxm td small{display:block;font-size:.66rem;color:var(--muted)}.sxm td small b{font-size:.66rem}
.sxc select{width:auto;min-width:220px;margin-left:6px}
@media (max-width:1100px){.sxa{grid-template-columns:1fr}}
`;document.head.appendChild(st);})();
