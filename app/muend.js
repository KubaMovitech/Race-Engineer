// ================= 3.4.0: Muretto › Postazione: Arrivo, Durata gomme, Giri e stint =================
// Three panels of the dock (muops.js): where the flag falls and how close it is to one lap more; how far these tyres go
// (one, two, three stints); our laps against the average of their stint. The ideas come from what a race engineer looks
// for (some are also in TinyPedal: ideas only, no code). All the numbers come from strat.js; a missing one stays «—» with its reason.

const opsWearMax=()=>+(LS.get('strategy',{}).wearMax)||35;
const opsC=(v,d=1)=>Number.isFinite(v)?fx(v,d).replace('.',','):'—';
const opsRowMsg=t=>`<div class="muted small">${t}</div>`;
// the flag of a timed race; with the stops still to make when «lost» is given
function opsFlag(x,D,lost={}){const {me,I,kind}=x,ld=D.lead;if(kind!=='race'||!me||!ld)return {ok:false,why:'in gara, con la nostra auto in pista'};if(I.maxLaps>0&&I.maxLaps<99999)return {ok:false,byLaps:true,why:'gara a giri'};
  return stFlag({rem:I.rem,leadPace:D.paceOf(ld),leadTil:ld.til||0,myPace:D.paceOf(me),myTil:me.til||0,leader:me===ld,...lost});}
// how fast the clock of the track runs, from what the game sent (needs a minute of data)
function opsClock(I){if(!Number.isFinite(I.tod)||!Number.isFinite(I.et))return null;const c=OPS.clk;if(!c||I.et<c.et){OPS.clk={tod:I.tod,et:I.et};return {tod:I.tod};}
  const de=I.et-c.et;if(de<60)return {tod:I.tod};const r=(((I.tod-c.tod)%86400)+86400)%86400/de,k=Math.round(r*2)/2;return {tod:I.tod,k:k>=.5?k:NaN};}
function opsLifeOf(x,D){const {c,S2,stt}=x;if(!c?.w)return {ok:false,why:'Temperature e pressioni arrivano dal bridge della nostra auto.'};
  const S=stStints(stt?.laps),cur=S.length&&S[S.length-1].open?S[S.length-1].laps:[];const plan=LS.get(opsPlanKey(),null),nx=plan&&x.me?plan.stops?.find(z=>z.lap>=x.me.laps):null;
  const toStop=nx?Math.max(0,nx.lap-x.me.laps+1-D.lapDone):D.enough?(Number.isFinite(D.need)?Math.min(D.need,S2.left):S2.left):NaN;
  // tyres kept at the last stop: the wear per lap still holds, so the stint before helps when this one is short
  const L=(cur.length>=3||S.length<2?cur:[...S[S.length-2].laps,...cur]).filter(l=>!l.pit);
  return stTyreLife({now:c.w.map(w=>w.wear),laps:L.length>2?L.slice(1):L,limit:opsWearMax(),toStop,toFlag:D.need,stint:S2?.stint});}

// ---------- Arrivo ----------
function opsEnd(x,D){const {c,S2,me,kind,I}=x;if(kind!=='race'||!me){opsSet('opFinN','');opsSet('opFin',opsRowMsg(tr('In gara, con la nostra auto in pista: dove cade la bandiera e quanto manca a un giro in più o in meno.')));return;}
  const F=opsFlag(x,D),fl=D.fl,ck=opsClock(I);const g=n=>`${n} ${tr(n===1?'giro':'giri')}`;
  opsSet('opFinN',F.byLaps?tr('gara a giri'):F.ok?tr('gara a tempo'):'');
  if(!Number.isFinite(fl)){opsSet('opFin',opsRowMsg(tr(F.why||'Giri alla bandiera non ancora noti.')));return;}
  let h='';
  if(F.ok){const ld=D.lead===me;const s=v=>`<b>${opsC(v,0)} s</b>`;const up=F.over<=F.after||ld?`${tr(ld?'guadagni':'il leader guadagna')} ${s(F.over)}`:`${tr('guadagni')} ${s(F.after)} ${tr('sul leader')}`;const dn=!Number.isFinite(F.dn)?'':F.dn===F.spare?`${tr(ld?'perdi':'il leader perde')} ${s(F.spare)}`:`${tr('perdi')} ${s(F.before)} ${tr('sul leader')}`;
    h+=`<div class="opfin${F.near?' near':''}"><div class="opfn"><b>${fl}</b><small>${tr(fl===1?'giro alla bandiera':'giri alla bandiera')}</small></div><ul>
      <li>${tr(ld?'Tagli il traguardo':'Il leader taglia il traguardo')} ${s(F.over)} ${tr('dopo lo zero')}${ld?'':`, ${tr('tu')} ${s(F.after)} ${tr('dopo di lui')}`}</li>
      <li class="${F.near==='up'?'warnc':''}">${tr('Un giro in più se')} ${up}</li>${dn?`<li class="${F.near==='dn'?'warnc':''}">${tr('Un giro in meno se')} ${dn}</li>`:''}</ul></div>`;}
  const N=stFlagNeeds({laps:fl,lapDone:D.lapDone,fuel:c?.fuel,fpl:S2?.fpl,ve:c?.ve,vpl:S2?.vpl});
  const cell=(q,k)=>!q?'<td>—</td><td>—</td>':`<td>${k==='V'?opsC(q.need*100,1)+'%':opsC(q.need,1)+' L'}</td><td class="${q.d<0?'neg':'pos'}">${q.d<0?'−':'+'}${k==='V'?opsC(Math.abs(q.d)*100,1)+'%':opsC(Math.abs(q.d),1)+' L'}</td>`;
  const hasV=N.some(r=>r.V);
  h+=D.enough?`<table class="optab opfint"><thead><tr><th class="l">${tr('Se i giri sono')}</th><th>${tr('Benzina')}</th><th title="${esc(tr('Rispetto a quello che hai a bordo'))}">${tr('Avanza / manca')}</th>${hasV?`<th>${tr('Energia')}</th><th>${tr('Avanza / manca')}</th>`:''}</tr></thead><tbody>
    ${N.map(r=>`<tr class="${r.z===0?'ours':''}"><td class="l">${g(r.laps)}${r.z===0?` <small class="muted">${tr('previsti')}</small>`:''}</td>${cell(r.F,'F')}${hasV?cell(r.V,'V'):''}</tr>`).join('')}</tbody></table>`:opsRowMsg(`${tr('Consumi: servono 3 giri senza soste')} (${S2?.n||0})`);
  // the stops still to come, ours and the leader's, move the flag: a lap less each time they cost about a lap
  if(F.ok&&D.loss>0){const ld=D.lead===me,mine=Number.isFinite(D.stops)?D.stops:0,rs=stRivalStop(fCar(D.lead.veh)?.pits||[],D.lead.laps),ls=ld?mine:stStopsLeft(rs,F.lead);
    const K=[0,1,2,3].map(k=>opsFlag(x,D,{leadLost:k*D.loss,myLost:ld?k*D.loss:mine*D.loss}));const m=Number.isFinite(ls)?Math.min(3,ls):-1;
    h+=`<div class="opstf"><span>${tr(ld?'Soste ancora da fare':'Soste che il leader deve ancora fare')}</span>${K.map((f,k)=>`<span class="${k===m?'on':''}" title="${k===m?esc(tr(ld?'le nostre, dai consumi':'dai suoi stint')+(rs.conf&&!ld?` (${tr('affidabilità')} ${tr(rs.conf)})`:'')):''}"><small>${k}${k===3&&ls>3?'+':''}</small><b>${f.ok?f.laps:'—'}</b></span>`).join('')}</div>`;}
  h+=`<p class="opnote">${F.ok?tr('Il Muretto conta senza le soste ancora da fare: è il caso con più giri, quello prudente per la benzina.')+' ':''}${ck?`${tr('Ora in pista')} ${hhmm(ck.tod/60)}${ck.k>0&&F.ok?` · ${tr('alla bandiera')} ${hhmm((ck.tod+F.tFin*ck.k)/60)}${ck.k!==1?` (${tr('tempo')} ×${String(ck.k).replace('.',',')})`:''}`:''}`:''}</p>`;
  opsSet('opFin',h);}

// ---------- Durata gomme ----------
function opsLife(x,D){const T=opsLifeOf(x,D);const lim=opsWearMax();opsSet('opDurN',T.ok?`${tr('limite')} ${opsC(lim,0)}%`:'');
  if(!T.ok){opsSet('opDur',opsRowMsg(tr(T.why)));return;}
  const p=(v,d=0)=>Number.isFinite(v)?opsC(v,d)+'%':'—',cl=v=>v>lim?'neg':'';const N=['Alla sosta','Con un altro stint','Con altri due stint'];
  const W=T.w[T.worst];
  opsSet('opDur',`<table class="optab"><thead><tr><th class="l">${tr('Gomma')}</th><th>${tr('Consumata')}</th><th>${tr('Per giro')}</th><th>${tr('Alla sosta')}</th><th>${tr('Alla bandiera')}</th><th>${tr('Giri al')} ${opsC(lim,0)}%</th></tr></thead><tbody>
    ${T.w.map((w,i)=>`<tr class="${i===T.worst?'oplim':''}"><td class="l">${tr(WN[i])}${i===T.worst?` <b class="warnc">${tr('limita')}</b>`:''}</td><td>${p(w.used,1)}</td><td>${p(w.per,2)}</td><td class="${cl(w.atStop)}">${p(w.atStop)}</td><td class="${cl(w.atFlag)}">${p(w.atFlag)}</td><td>${Number.isFinite(w.left)?Math.floor(w.left):'—'}</td></tr>`).join('')}</tbody></table>
    ${T.sets.length?`<div class="opdur">${T.sets.map(s=>`<div class="${s.ok?'ok':'no'}"><span>${tr(N[s.k])}</span><b>${p(s.used)}</b><i class="opbar${s.ok?'':' lim'}"><i style="width:${Math.min(100,s.used).toFixed(1)}%"></i><u style="left:${Math.min(100,lim)}%"></u></i><small>${s.ok?tr('ci arrivi'):tr('oltre il limite')} · ${opsC(s.laps,0)} ${tr('giri')}</small></div>`).join('')}</div>`:''}
    <p class="opnote">${tr('Consumo per giro: valore centrale degli ultimi')} ${T.n} ${tr('giri con queste gomme.')} ${tr('Il limite si cambia in Impostazioni.')}</p>`);}

// ---------- Giri e stint ----------
function opsLaps(x,D){const S=stStints(x.stt?.laps);if(!S.length){opsSet('opGirN','');opsSet('opGir',opsRowMsg(tr('Nessun giro della nostra auto ancora.')));return;}
  const last=S[S.length-1];opsSet('opGirN',`${tr('Stint')} ${last.i} · ${last.laps.length} ${tr(last.laps.length===1?'giro':'giri')}`);let left=30;
  const w=l=>Array.isArray(l.wear)&&l.wear.length===4?Math.max(...l.wear):NaN;const best=Math.min(...S.map(s=>s.best).filter(Number.isFinite));
  opsSet('opGir',`<table class="optab opgir"><thead><tr><th class="l">${tr('Giro')}</th><th>${tr('Tempo')}</th><th title="${esc(tr('Rispetto alla media dello stint'))}">${tr('Sulla media')}</th><th>${tr('Benzina')}</th><th>VE</th><th title="${esc(tr('La gomma che si è consumata di più'))}">${tr('Gomma')}</th></tr></thead>
    ${S.slice().reverse().map(s=>{const rows=left>0?s.laps.slice(-left).reverse():[];left-=rows.length;return `<tbody><tr class="opst"><td class="l">${tr('Stint')} ${s.i} <small class="muted">${s.laps.length} ${tr(s.laps.length===1?'giro':'giri')}${s.drv.length?' · '+esc(s.drv.join(', ')):''}</small></td><td>${fmtLap(s.avg)}</td><td>${Number.isFinite(s.sd)?'±'+opsC(s.sd,2):'—'}</td><td>${opsC(s.fuel,1)}</td><td>${Number.isFinite(s.ve)?opsC(s.ve*100,0)+'%':'—'}</td><td>${Number.isFinite(s.wear)?opsC(s.wear,1)+'%':'—'}</td></tr>
      ${rows.map(l=>{const d=l.t-s.avg,ok=!l.pit&&!l.inv&&l!==s.laps[0];return `<tr class="${l.t===best&&ok?'best':''}"><td class="l">${l.n}${l.pit?` <small class="muted">${tr('box')}</small>`:l.inv?` <small class="warnc">${tr('annullato')}</small>`:''}</td><td>${fmtLap(l.t)}</td><td class="${!ok?'muted':d<=-.05?'pos':d>=.05?'neg':''}">${ok&&Number.isFinite(d)?(d<0?'−':'+')+opsC(Math.abs(d),2):'—'}</td><td>${l.fuel>0?opsC(l.fuel,2):'—'}</td><td>${l.ve>0?opsC(l.ve*100,2)+'%':'—'}</td><td>${Number.isFinite(w(l))?opsC(w(l),2)+'%':'—'}</td></tr>`;}).join('')}</tbody>`;}).join('')}</table>
    <p class="opnote">${tr('Riga dello stint: media, costanza e totali. Fuori dalla media: primo giro, giri ai box, annullati e più lenti del 5%.')}</p>`);}

// what the two panels add to the decision band: a possible extra lap that the tank does not cover, tyres over the limit
function opsEndWarn(x,D){const out=[];if(x.kind!=='race'||!x.me||!D.enough)return out;const {S2}=x;const F=opsFlag(x,D);
  if(F.ok&&F.near==='up'&&Number.isFinite(S2.left)&&S2.left>=D.need&&S2.left<D.need+1){const k=S2.lim==='ve',per=k?S2.vpl*100:S2.fpl,m=(D.need+1-S2.left)*per;
    out.push({k:'flag',txt:tr('Può esserci un giro in più'),why:`${tr('basta che')} ${tr(D.lead===x.me?'guadagni':'il leader guadagni')} ${opsC(F.up,0)} s: ${tr('ti mancherebbero')} ${opsC(m,1)}${k?'% '+tr('di energia'):' L'}`,lvl:'warn'});}
  const T=opsLifeOf(x,D);if(T.ok&&T.sets[0]&&!T.sets[0].ok)out.push({k:'tyre',txt:`${tr('Gomme al limite prima della sosta')}`,why:`${tr(WN[T.worst])}: ${opsC(T.limit,0)}% ${tr('tra')} ${Math.floor(T.left)} ${tr('giri')}, ${tr('alla sosta')} ${opsC(T.sets[0].used,0)}%`,lvl:LS.get('strategy',{}).wearMax?'warn':'info'});
  return out;}

(function(){const st=document.createElement('style');st.textContent=`
#opFin,#opDur,#opGir{font-size:var(--t2)}:is(#opFin,#opDur,#opGir)>.muted{padding:8px 12px}
.opfin{display:flex;gap:18px;align-items:center;padding:8px 14px 6px}.opfin .opfn{flex:none;text-align:center;min-width:84px}.opfin .opfn b{display:block;font:700 var(--t6)/1 var(--f-body);color:var(--ink)}.opfin .opfn small{color:var(--muted);font-size:var(--t1)}
.opfin ul{margin:0;padding:0;list-style:none;line-height:1.55;color:var(--muted);min-width:0}.opfin li b{font:600 var(--t2) var(--f-mono);color:var(--ink)}.opfin li.warnc,.opfin li.warnc b{color:var(--warn)}
.opstf{display:flex;align-items:center;flex-wrap:wrap;gap:6px;padding:7px 14px 2px;color:var(--muted)}.opstf>span:first-child{margin-right:4px}.opstf>span:not(:first-child){display:inline-flex;align-items:baseline;gap:7px;padding:2px 9px;border:1px solid var(--line);border-radius:var(--r2);background:var(--panel2)}
.opstf small{font-size:var(--t1)}.opstf b{font:600 var(--t3) var(--f-mono);color:var(--ink)}.opstf .on{border-color:var(--gold)!important}.opstf .on b{color:var(--ink)}
:is(#opFin,#opDur,#opGir) .opnote{padding:4px 14px 8px;margin:4px 0 0;white-space:normal}
.opdur{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:6px 16px;padding:9px 14px 2px}.opdur>div{display:grid;grid-template-columns:1fr auto;align-items:baseline}.opdur span{color:var(--muted)}.opdur b{font:600 var(--t4) var(--f-mono);color:var(--ink)}.opdur .no b,.opdur .no small{color:var(--warn)}.opdur small{grid-column:1/-1;font-size:var(--t1);color:var(--muted)}
.opdur .opbar{position:relative;overflow:visible}.opdur .opbar>u{position:absolute;top:-3px;width:2px;height:10px;background:var(--ink)}
#opDur,#opGir{container-type:inline-size}@container (max-width:470px){.opgir td:nth-child(6),.opgir th:nth-child(6){display:none}#opDur table.optab{font-size:var(--t1)}#opDur table.optab :is(td,th){padding-left:3px;padding-right:3px}}
table.optab.opgir tr.opst td{background:var(--panel2);color:var(--ink);border-top:1px solid var(--line)}table.optab.opgir td small{font-family:var(--f-body)}table.optab tr.best td:nth-child(2){color:#c9a2ff}
`;document.head.append(st);})();
