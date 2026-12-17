// ================= 2.28: Muretto › Postazione =================
// One operating screen for the race engineer, without scrolling from 1366×768 up:
//  · the next decision, always on top (stDecide in strat.js: short, motivated, deduplicated; nothing precise without data);
//  · the standings, class or overall, with the columns you choose; our car and the team's cars marked, rivals starred;
//  · the map with a class filter; our car: gaps, laps, live sectors, pace on 3/5/10 laps, fuel and virtual energy,
//    consumption and range, tyres, stint, stops, box, penalties, track limits, flags;
//  · strategy: at least three alternatives (strat.js) compared on final time, stops, tyres, consumption and risk,
//    recalculated as the race goes; one can be locked as the plan and checked against the race; settings editable;
//  · drivers (time driven and left, pace, consistency, consumption), traffic at the rejoin, faster classes arriving,
//    rivals (pace, degradation, predicted stop with its reliability), weather and track, events.
// The renderer is called by renderLive (ui14.js) for the sub-tab «ops». Each block is rewritten only when it changes,
// so scroll positions and open menus stay put. Nothing here wraps other functions.

const OPS={gh:new Map(),h:{},alt:null,altK:'',altAt:0};
const OPS_COLS=[['pos','Pos.'],['pic','Cl.'],['drv','Pilota'],['gap','Distacco'],['int','Intervallo'],['dint','Δ int./giro'],['last','Ultimo'],['best','Migliore'],
  ['sec','Settori'],['p3','Passo 3'],['p5','Passo 5'],['p10','Passo 10'],['tyre','Gomme'],['stint','Stint'],['pits','Soste'],['box','Box'],['pen','Pen. / limiti']];
const OPS_COLS_DEF=['pic','drv','gap','int','dint','last','best','sec','p5','tyre','pits','box','pen'];
const OPS_PIT=['','sosta chiesta','entra ai box','ferma ai box','esce dai box'];
const OPS_COLS_NARROW=['pic','drv','gap','int','dint','last','tyre','pits','box'];
const opsCols=()=>{const c=LS.get('ops:cols',null);return Array.isArray(c)&&c.length?c.filter(k=>OPS_COLS.some(x=>x[0]===k)):innerWidth<1700?OPS_COLS_NARROW:innerWidth<2300?OPS_COLS_DEF.filter(k=>k!=='p5'):OPS_COLS_DEF;};
const opsNum=v=>{const m=/#\s*\d+/.exec(v||'');return m?m[0].replace(/\s/g,''):v;};
const opsCfg=()=>Object.assign({},ST_DEF,LS.get('st:cfg',{}));
const opsDrvCfg=()=>Object.assign({min:0,max:0,stint:0},LS.get('st:drv',{}));
const opsPlanKey=()=>'st:plan:'+(LIVE.sc?.i?.trk||'');
const opsSet=(id,h)=>{const e=$('#'+id);if(!e)return null;if(OPS.h[id]!==h){e.innerHTML=h;OPS.h[id]=h;}return e;};
const opsSg=(v,d=1)=>Number.isFinite(v)?(v>0?'+':v<0?'−':'')+Math.abs(v).toFixed(d):'—';
// pace on the last n laps run (out: lap 1, laps in or out of the box, laps 10% slower than the median: a spin, an off)
function opsPace(veh,n){const L=fLaps(veh).filter(l=>l[0]>1&&!l[3]&&l[1]>0).slice(-n).map(l=>l[1]);if(L.length<Math.min(n,3))return NaN;const m=med_(L);return avg_(L.filter(x=>x<=m*1.1));}

function lvOps(x){const host=$('#lvOps');if(!host)return;
  if(!host.dataset.ok){host.dataset.ok=1;OPS.h={};host.innerHTML=`<div class="op-dec" id="opDec"></div>
    <section class="op-lb opb"><header><h3>${tr('Classifica')}</h3><span class="seg" id="opScope"><button type="button" data-s="cls">${tr('Classe')}</button><button type="button" data-s="all">${tr('Assoluta')}</button></span>
      <details class="menu opcols"><summary class="btn">${tr('Colonne')}</summary><div class="menu-list" id="opColsL"></div></details></header><div class="opsc" id="opLb"></div></section>
    <div class="op-mid"><section class="opb op-map"><header><h3 id="opWxT">${tr('Pista')}</h3><span id="opMapF" class="opchips"></span></header><canvas id="opMap"></canvas><div id="opWx"></div></section>
      <section class="opb"><header><h3>${tr('Traffico e rivali')}</h3><span class="muted small">${tr('☆ in classifica per scegliere i rivali')}</span></header><div class="opsc" id="opRiv"></div></section>
      <section class="opb op-ev"><header><h3>${tr('Eventi')}</h3></header><div class="opsc" id="opEv"></div></section></div>
    <div class="op-right"><section class="opb"><header><h3 id="opCarT" class="opct">${tr('Nostra auto')}</h3><span id="opBox"></span></header><div id="opCar"></div></section>
      <section class="opb op-str"><header><h3>${tr('Strategia')}</h3><span class="sp"></span><button type="button" class="btn sm" id="opSetB">${tr('Impostazioni')}</button></header><div class="opsc" id="opStr"></div></section>
      <section class="opb"><header><h3>${tr('Piloti')}</h3></header><div class="opsc" id="opDrv"></div></section></div>`;
    host.querySelectorAll('#opScope button').forEach(b=>b.onclick=()=>{LS.set('ops:scope',b.dataset.s);OPS.h={};renderLive(true);});
    $('#opSetB').onclick=opsSettings;
    host.addEventListener('click',e=>{const k=e.target.closest('[data-lock]');if(k){opsLock(k.dataset.lock);return;}if(e.target.closest('#opUnlock')){LS.set(opsPlanKey(),null);OPS.h={};renderLive(true);return;}
      const f=e.target.closest('[data-mcls]');if(f){const c=f.dataset.mcls;let L=LS.get('ops:mapcls',[]);L=L.includes(c)?L.filter(z=>z!==c):[...L,c];LS.set('ops:mapcls',L);OPS.h.opMapF='';renderLive(true);}});
    window.addEventListener('resize',()=>{if(curView()==='live'&&LS.get('live:sub','ops')==='ops'){opsFit();OPS.h={};renderLive(true);}});}
  opsFit();
  const scope=LS.get('ops:scope','cls');host.querySelectorAll('#opScope button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.s===scope));
  const D=opsData(x);
  try{opsDecision(x,D);}catch(e){console.error(e);}
  try{opsBoard(x,D,scope);}catch(e){console.error(e);}
  try{opsMap(x,D);}catch(e){console.error(e);}
  try{opsCar(x,D);}catch(e){console.error(e);}
  try{opsStrategy(x,D);}catch(e){console.error(e);}
  try{opsDrivers(x,D);}catch(e){console.error(e);}
  try{opsRivals(x,D);}catch(e){console.error(e);}
  try{opsWeather(x);}catch(e){console.error(e);}
  try{opsSet('opEv',lvEventList(x,'cls').slice(0,8).join('')||`<div class="muted small">${tr('Nessun evento per ora')}</div>`);}catch(e){console.error(e);}}
// the grid fills the window below the Muretto header (and above the race-control ticker): the page does not scroll
function opsFit(){const host=$('#lvOps');if(!host)return;const top=host.getBoundingClientRect().top+scrollY;const rc=$('#rcBar');const rb=rc&&getComputedStyle(rc).display!=='none'?rc.getBoundingClientRect().height:0;
  host.style.height=Math.max(460,innerHeight-top-rb-8)+'px';}

// ---------- the numbers every block shares ----------
function opsData(x){const {sc,I,kind,stt,c,S2,rows,me,now,rec}=x;const lead=rows.find(r=>r.pos===1);const lt=lead?(carStats(lead.veh,lead).pace5||lead.estL):NaN;
  const G=r=>r.gapL+r.lapsL*(lt>0?lt:100);const cars=rows.filter(r=>!r.gar&&r.fin===0).map(r=>Object.assign(Object.create(r),{g:G(r),out:false,veh:r.veh,cls:r.cls,drv:r.drv}));
  const meC=me?cars.find(z=>z.veh===me.veh):null;const cs=me?carStats(me.veh,me):null;const fl=me&&kind==='race'?finishLaps(rows,me,sc):NaN;
  const loss=kind==='race'?liveLoss(stt):NaN;const paceOf=r=>{const s=carStats(r.veh,r);return s.pace5||r.estL;};
  const enough=!!(S2&&S2.n>=3&&S2.fpl>0);
  const conn=rec?'on':(LIVE.status?.local==='on'||LIVE.status?.team==='on')?'on':'off';const age=rec||!sc?0:(now-(LIVE.scAt||now))/1000;
  return {lead,lt,G,cars,meC,cs,fl,loss,paceOf,enough,conn,age};}

// ---------- 1. the next decision ----------
function opsDecision(x,D){const {c,S2,me,kind,stt}=x;const out={conn:D.conn,age:D.age,extra:[]};
  if(kind==='race'&&me&&D.enough){out.left=S2.left;out.lim=S2.lim;
    const alt=OPS.alt;const sv=alt?.alts?.find(a=>a.id==='save'&&a.ok);if(sv&&sv.s>0&&sv.risk!=='alto'){const lpl=(S2.lim==='ve'?`${(sv.s*S2.vpl*100).toFixed(2)}% VE/GIRO`:`${(sv.s*S2.fpl).toFixed(2)} L/GIRO`).replace('.',',');
      out.save={v:sv.s,txt:lpl,why:`${tr('una sosta in meno')}: ${sv.n} ${tr('invece di')} ${sv.n+1}, ${tr('rischio')} ${tr(sv.risk)}`};}
    const rj=D.meC&&D.loss>0?stRejoin(D.cars,D.meC,D.loss,2):null;if(rj&&Number.isFinite(S2.left)&&S2.left<=4)out.rejoin=rj;
    // undercut: the class car right behind, within 3 s, whose own stint pattern says it stops before us
    const cl=D.cars.filter(z=>z.cls===me.cls).sort((a,b)=>a.g-b.g);const i=cl.findIndex(z=>z.veh===me.veh);const bh=cl[i+1];
    if(bh&&bh.g-D.meC.g<3){const rs=stRivalStop(fCar(bh.veh)?.pits||[],bh.laps);const ourIn=Number.isFinite(S2.left)?Math.floor(S2.left):NaN;
      if(rs.ok&&rs.conf!=='bassa'&&Number.isFinite(ourIn)&&rs.in>=0&&rs.in<ourIn)out.undercut=`${bh.drv} ${tr('dietro di')} ${(bh.g-D.meC.g).toFixed(1)} s, ${tr('sosta prevista tra')} ${rs.in} ${tr('giri')} (${tr('affidabilità')} ${tr(rs.conf)})`;}
    const ap=D.meC?stApproach(D.cars,D.meC,D.paceOf,3)[0]:null;if(ap)out.approach={txt:tr('AUTO PIÙ VELOCE IN ARRIVO'),why:`${ap.r.cls} · ${ap.r.drv} ${tr('ti raggiunge tra')} ${Math.max(1,Math.round(ap.laps))} ${tr('giri')}`};}
  const dIn=opsDriverIn(x);if(Number.isFinite(dIn.min)){out.driverIn=dIn.min;out.driverWhy=dIn.why;}
  if(c){(c.w||[]).forEach((w,i)=>{if(w.flat)out.extra.push({k:'dmg',txt:tr('FORATURA')+' '+tr(WN[i]).toUpperCase(),why:tr('rientra ai box'),lvl:'bad'});});
    if(c.pen>0)out.extra.push({k:'pen',txt:tr('PENALITÀ DA SCONTARE'),why:`${c.pen} ${tr('in sospeso')}`,lvl:'warn'});
    if(c.tl>0&&c.tlPen>0&&c.tl>=c.tlPen-1)out.extra.push({k:'pen',txt:tr('LIMITI DI PISTA AL LIMITE'),why:`${c.tl}/${c.tlPen}: ${tr('il prossimo è penalità')}`,lvl:'warn'});}
  const L=stDecide(out);
  // nothing urgent: the next strategic step stays in sight
  let next='';const plan=LS.get(opsPlanKey(),null);
  if(kind==='race'&&me&&D.enough){const nx=Number.isFinite(S2.lastLap)?S2.lastLap:NaN;const pc=plan?stPlanCheck(plan,{lap:me.laps,nextPit:nx}):null;
    next=pc?.next?`${tr('Piano')}: ${tr('sosta al giro')} ${pc.next.lap} (${tr('tra')} ${pc.next.lap-me.laps}) · ${tr(pc.txt)}`:Number.isFinite(nx)?`${tr('Prossima sosta entro il giro')} ${nx} (${tr('tra')} ${Math.max(0,nx-me.laps)}) · ${S2.lim==='ve'?tr('limite: energia'):tr('limite: carburante')}`:'';}
  else if(kind==='race'&&me)next=`${tr('Consumi: servono 3 giri senza soste per le previsioni')} (${tr('ora')} ${S2?.n||0})`;
  const top=L[0];const rest=L.slice(1,4);
  opsSet('opDec',top?`<div class="opd ${top.lvl}"><b>${esc(top.txt)}</b><span>${esc(top.why||'')}</span></div>${rest.map(o=>`<div class="opd2 ${o.lvl}" title="${esc(o.why||'')}"><b>${esc(o.txt)}</b><small>${esc(o.why||'')}</small></div>`).join('')}${next?`<div class="opnext">${esc(next)}</div>`:''}`
    :`<div class="opd ok"><b>${tr('NESSUNA DECISIONE URGENTE')}</b><span>${esc(next||tr('in attesa dei dati della gara'))}</span></div>`);}
// minutes to the next driver change: the driving limits set in Impostazioni (per driver and per stint)
function opsDriverIn(x){const cfg=opsDrvCfg();const st=x.stt;const c=x.c;if(!c||!st?.laps?.length||!(cfg.max>0||cfg.stint>0))return {min:NaN};
  const drv=c.drv||st.laps[st.laps.length-1].drv;const D=stDrivers(st.laps.map(l=>({drv:l.drv,t:l.t,clean:!l.pit&&!l.inv,fuel:l.fuel,ve:l.ve})),{max:cfg.max*60});
  const me=D.find(d=>d.name===drv);let m=Infinity,why='';if(me&&cfg.max>0){const v=me.maxLeft/60;if(v<m){m=v;why=`${drv}: ${tr('tempo massimo di guida')}`;}}
  if(cfg.stint>0){let t=0;for(let i=st.laps.length-1;i>=0;i--){const l=st.laps[i];if(l.drv!==drv)break;t+=l.t||0;if(l.pit&&i<st.laps.length-1)break;}const v=cfg.stint-t/60;if(v<m){m=v;why=`${drv}: ${tr('durata massima dello stint')}`;}}
  return {min:Number.isFinite(m)?m:NaN,why};}

// ---------- 2. standings ----------
function opsBoard(x,D,scope){const {rows,me,names,kind}=x;const riv=liveRivals();const cols0=opsCols();const cols=scope==='all'&&!cols0.includes('pos')?['pos',...cols0]:cols0;
  opsSet('opColsL',OPS_COLS.map(([k,l])=>`<label class="chk"><input type="checkbox" data-col="${k}"${cols0.includes(k)?' checked':''}> ${tr(l)}</label>`).join(''));
  $$('#opColsL [data-col]').forEach(i=>i.onchange=()=>{const C=OPS_COLS.map(z=>z[0]).filter(k=>k===i.dataset.col?i.checked:opsCols().includes(k));LS.set('ops:cols',C.length?C:OPS_COLS_DEF);OPS.h.opLb='';renderLive(true);});
  if(!rows.length){opsSet('opLb',`<div class="muted small">${tr('In attesa dei dati…')}</div>`);return;}
  const L=(scope==='cls'&&me?rows.filter(r=>r.cls===me.cls):rows.slice()).sort((a,b)=>kind==='race'?a.pos-b.pos:((a.best>0?a.best:1e9)-(b.best>0?b.best:1e9)));
  const cb=secClassBest(rows);const g0=L[0]?D.G(L[0]):0;
  const lapsBehind=(r,o)=>o?r.lapsL-o.lapsL:0;
  const H={pos:'Pos.',pic:'Cl.',drv:'Pilota',gap:'Dist.',int:'Int.',dint:'Δ int.',last:'Ultimo',best:'Migliore',sec:'S1 · S2 · S3',p3:'Passo 3',p5:'Passo 5',p10:'Passo 10',tyre:'Gomme',stint:'Stint',pits:'Soste',box:'Box',pen:'Pen.'};
  const body=L.map((r,i)=>{const cs=carStats(r.veh,r);const prev=L[i-1];const g=D.G(r);let int=NaN;if(prev)int=g-D.G(prev);
    // interval history: the value seen when the car starts each lap; Δ = this lap against the lap before
    const hk=scope+'|'+r.veh;let H_=OPS.gh.get(hk);if(!H_){H_=new Map();OPS.gh.set(hk,H_);}if(Number.isFinite(int)&&!H_.has(r.laps))H_.set(r.laps,int);
    const dint=H_.has(r.laps)&&H_.has(r.laps-1)?H_.get(r.laps)-H_.get(r.laps-1):NaN;
    const lb=kind==='race'?lapsBehind(r,L[0]):0,li=kind==='race'&&prev?lapsBehind(r,prev):0;
    const cell={pos:`<td>${kind==='race'?r.pos:i+1}</td>`,pic:`<td>${r.pic}</td>`,
      drv:`<td class="l"><button type="button" class="rvst" data-rv="${esc(r.veh)}" title="${esc(tr('Rivale'))}" aria-pressed="${riv.includes(r.veh)}">${riv.includes(r.veh)?'★':'☆'}</button><i class="clsdot" style="background:${LV_CLS(r.cls)}"></i>${esc(r.drv)}<small class="muted" title="${esc(r.veh)}"> ${esc(opsNum(r.veh))}</small></td>`,
      gap:`<td>${i===0?'—':kind!=='race'?(r.best>0&&L[0].best>0?'+'+(r.best-L[0].best).toFixed(3):'—'):lb>0?`+${lb} ${tr('g')}`:'+'+(g-g0).toFixed(1)}</td>`,
      int:`<td>${i===0||kind!=='race'?'—':li>0?`+${li} ${tr('g')}`:'+'+int.toFixed(1)}</td>`,
      dint:`<td class="${dint<-0.05?'dn':dint>0.05?'up':''}">${kind==='race'&&Number.isFinite(dint)?opsSg(dint,1):'—'}</td>`,
      last:`<td class="${cs.lastInv?'neg':''}">${fmtLap(cs.lastT>0?cs.lastT:r.last)}</td>`,best:`<td>${fmtLap(r.best)}</td>`,sec:secCells(r,cb,'td'),
      p3:`<td>${fmtLap(opsPace(r.veh,3))}</td>`,p5:`<td>${fmtLap(cs.pace5)}</td>`,p10:`<td>${fmtLap(cs.pace10)}</td>`,tyre:`<td>${compHTML(r.comp,r.cf,r.cr)}</td>`,
      stint:`<td>${cs.stintLaps}</td>`,pits:`<td>${r.pits}</td>`,box:`<td>${r.inPit?`<b class="warnc">${tr('BOX')}</b>`:r.pitSt>0?`<small>${tr(OPS_PIT[r.pitSt]||'')}</small>`:''}</td>`,
      pen:`<td>${r.pen>0?`<b class="neg">${r.pen}</b>`:''}${r.tl>0?`<small class="muted"> ${tr('lim.')} ${r.tl}</small>`:''}</td>`};
    const cl=[r===me?'ours':'',names.includes(r.veh)&&r!==me?'team':'',riv.includes(r.veh)?'riv':''].filter(Boolean).join(' ');
    return `<tr class="${cl}" data-car="${esc(r.veh)}">${cols.map(k=>k==='sec'?cell.sec:cell[k]).join('')}</tr>`;}).join('');
  opsSet('opLb',`<table class="optab"><thead><tr>${cols.map(k=>k==='sec'?`<th colspan="3">${tr(H.sec)}</th>`:`<th class="${k==='drv'?'l':''}" title="${esc(tr((OPS_COLS.find(z=>z[0]===k)||[])[1]||''))}">${tr(H[k])}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table>`);
  // our car stays in sight in a long list
  const ours=$('#opLb tr.ours');const box=$('#opLb');if(ours&&box&&!box.dataset.u){box.dataset.u=1;box.scrollTop=Math.max(0,ours.offsetTop-box.clientHeight/2);}}

// ---------- 3. map with class filter ----------
function opsMap(x,D){const {sc,rows,names}=x;const cls=[...new Set(rows.map(r=>r.cls))].sort();const sel=LS.get('ops:mapcls',[]).filter(c=>cls.includes(c));
  opsSet('opMapF',cls.map(c=>`<button type="button" class="opchip" data-mcls="${esc(c)}" aria-pressed="${!sel.length||sel.includes(c)}"><i style="background:${LV_CLS(c)}"></i>${esc(c)}</button>`).join(''));
  liveMapPaint($('#opMap'),sc,names,{cls:sel.length?sel:null,riv:liveRivals()});}

// ---------- 4. our car ----------
function opsCar(x,D){const {c,S2,me,kind,stt,rows,I}=x;
  if(!me&&!c){opsSet('opCar',`<div class="muted small">${tr('Scegli la nostra auto in alto, o aspetta che un pilota scenda in pista.')}</div>`);opsSet('opBox','');return;}
  const cs=D.cs;const cl=me?rows.filter(r=>r.cls===me.cls).sort((a,b)=>a.pos-b.pos):[];const i=me?cl.indexOf(me):-1;const ah=cl[i-1],bh=cl[i+1];
  const gp=o=>o&&me?Math.abs(D.G(me)-D.G(o)):NaN;
  const pen=[me?.pen>0?`${me.pen} ${tr('penalità')}`:'',me?.tl>0?`${tr('limiti')} ${me.tl}${c?.tlPen>0?'/'+c.tlPen:''}`:'',me?.flag===6?tr('bandiera blu'):'',I.yel>0?`FCY: ${FCY[I.yel]||''}`:''].filter(Boolean).join(' · ');
  opsSet('opBox',bigStatus(stt,c,me)+(pen?`<b class="oppen">${esc(pen)}</b>`:''));
  opsSet('opCarT',`${kind==='race'&&me?`<b class="oppos">P${me.pic}</b><small class="muted">P${me.pos} ${tr('ass.')}</small> `:''}${esc(me?me.cls+' · ':'')}${esc(me?.drv||c?.drv||'')}`);
  const T=(l,v,s='',k='')=>`<div class="opk ${k}"><span>${tr(l)}</span><b>${v}</b>${s?`<small>${s}</small>`:''}</div>`;
  const fuelS=c&&c.fuelCap>0?`${fx(c.fuel,1)}<small>/${fx(c.fuelCap,0)} L</small>`:c?fx(c.fuel,1)+' L':me&&me.fuel>=0?Math.round(me.fuel*100)+'%':'—';
  const veS=c&&c.ve>0?fx(c.ve*100,1)+'%':me&&me.ve>=0?Math.round(me.ve*100)+'%':'—';
  opsSet('opCar',`<div class="opks">
    ${kind!=='race'?T('Miglior giro',fmtLap(me?.best)):''}
    ${kind==='race'?T('Davanti · dietro',`${ah?'+'+fx(gp(ah),1):'—'} <i class="muted">/</i> ${bh?'−'+fx(gp(bh),1):'—'}`,[ah?esc(ah.drv):tr('in testa'),bh?esc(bh.drv):''].filter(Boolean).join(' · ')):''}
    ${T('Ultimo',fmtLap(c?.last??me?.last),cs?.lastInv?`<span class="neg">${tr('invalidato')}</span>`:`${tr('migliore')} ${fmtLap(me?.best)}`,cs?.lastInv?'inv':'')}
    ${T('Settori',me?secMini(me,rows):'—','','sec')}
    ${T('Passo 3 · 5 · 10',`${fmtLap(me?opsPace(me.veh,3):NaN)}`,`${fmtLap(cs?.pace5)} · ${fmtLap(cs?.pace10)}${cs&&Number.isFinite(cs.sd)?' · ±'+fx(cs.sd,2):''}`)}
    ${T('Carburante',fuelS,S2&&S2.fpl>0?`${fx(S2.fpl,2)} L/${tr('giro')} · ${fx(S2.lf,1)} ${tr('giri')}`:tr('consumo non ancora misurato'))}
    ${T('Energia virtuale',veS,S2&&S2.vpl>0?`${fx(S2.vpl*100,2)}%/${tr('giro')} · ${fx(S2.lv,1)} ${tr('giri')}`:'')}
    ${T('Autonomia',S2&&Number.isFinite(S2.left)?fx(S2.left,1)+' '+tr('giri'):'—',S2&&Number.isFinite(S2.left)?(S2.lim==='ve'?tr('limite: energia'):tr('limite: carburante')):'',S2&&S2.left<2.2?'bad':'')}
    ${T('Gomme · stint',`${compHTML(me?.comp,me?.cf,me?.cr)}`,`${cs?cs.stintLaps:0} ${tr('giri')} · ${me?me.pits:0} ${tr('soste')}`)}
    ${kind==='race'?T('Alla bandiera',Number.isFinite(D.fl)?'≈ '+D.fl+' '+tr('giri'):'—',S2&&Number.isFinite(S2.stops)?`${S2.stops} ${S2.stops===1?tr('sosta'):tr('soste')} ${tr('ancora')}`:''):T('Tempo rimasto',hms(I.rem))}
</div>`);}

// ---------- 5. strategy ----------
function opsStInput(x,D){const {c,S2,me}=x;if(!c||!me||!D.enough||!Number.isFinite(D.fl))return null;
  const dr=stDrivers((x.stt.laps||[]).map(l=>({drv:l.drv,t:l.t,clean:!l.pit&&!l.inv,fuel:l.fuel,ve:l.ve})));
  return {laps:D.fl,fuel:c.fuel,ve:c.ve>0?c.ve:-1,fpl:S2.fpl,vpl:S2.vpl>0?S2.vpl:0,pace:S2.lt>0?S2.lt:D.cs?.pace5,tank:c.fuelCap>0?c.fuelCap:NaN,tyreAge:D.cs?.stintLaps||0,
    drivers:dr.map(d=>({name:d.name,pace:d.pace,fpl:d.fpl,vpl:d.vpl})),order:LS.get('st:order',[]),cur:c.drv};}
function opsStrategy(x,D){const {kind,me,S2,I}=x;
  if(kind!=='race'){opsSet('opStr',`<div class="muted small">${tr('La strategia si calcola in gara.')}</div>`);return;}
  const cfg=opsCfg();const st=opsStInput(x,D);
  if(!st){opsSet('opStr',`<div class="muted small">${!me?tr('Nessuna auto seguita.'):!D.enough?`${tr('Servono almeno 3 giri senza soste per misurare i consumi')} (${tr('ora')} ${S2?.n||0}).`:tr('Giri alla bandiera non ancora noti.')}</div>`);return;}
  // recalculated when the inputs move (rounded), at most every 4 s
  const k=JSON.stringify([st.laps,Math.round(st.fuel),Math.round(st.ve*200),Math.round(st.fpl*100),Math.round(st.vpl*1e4),Math.round(st.pace*10),cfg]);
  if(k!==OPS.altK||Date.now()-OPS.altAt>4000){OPS.alt=stAlternatives(cfg,st);OPS.altK=k;OPS.altAt=Date.now();}
  const A=OPS.alt;const plan=LS.get(opsPlanKey(),null);
  if(!A.ok){opsSet('opStr',`<div class="muted small">${esc((A.why||[]).map(w=>tr(w)).join(' · '))}</div>`);return;}
  const notes=[];if(I.yel>0)notes.push(tr('FCY/SC in corso: inserisci i giri previsti in Impostazioni'));if((I.rain||0)>0.1)notes.push(tr('pioggia in pista: imposta il giro da cui è bagnato'));if(!(cfg.deg>0))notes.push(tr('degrado gomme non impostato: i doppi stint non costano tempo'));
  const unit=st.vpl>0&&S2.lim==='ve'?'ve':'fuel';
  const row=a=>`<tr class="${a.best?'best':''}${plan&&plan.id===a.id?' locked':''}"><td class="l"><b>${tr(a.label)}</b></td>
    ${a.ok?`<td>${a.n}<small class="muted" title="${esc(tr('treni di gomme'))}"> · ${a.tyres}🛞</small></td><td>${a.best?hms(a.time):'+'+a.dt.toFixed(1)+' s'}</td>
      <td title="${esc(unit==='ve'?fx(st.vpl*(1-a.s)*100,2)+'% VE/'+tr('giro'):fx(st.fpl*(1-a.s),2)+' L/'+tr('giro'))}">${a.s>0?`−${Math.round(a.s*100)}%`:tr('normale')}</td>
      <td class="r-${a.risk}">${tr(a.risk)}</td><td><button type="button" class="btn sm" data-lock="${a.id}">${plan&&plan.id===a.id?tr('Bloccata'):tr('Blocca')}</button></td>`
      :`<td colspan="5" class="muted small">${esc((a.why||[]).map(w=>tr(w)).join(' · '))}</td>`}</tr>`;
  const pc=plan?stPlanCheck(plan,{lap:me.laps,nextPit:S2.lastLap}):null;
  opsSet('opStr',`<table class="optab ops"><thead><tr><th class="l">${tr('Strategia')}</th><th>${tr('Soste')}</th><th>${tr('Tempo')}</th><th>${tr('Risparmio')}</th><th>${tr('Rischio')}</th><th></th></tr></thead><tbody>${A.alts.map(row).join('')}</tbody></table>
    ${plan?`<div class="opplan"><b>${tr('Piano bloccato')}: ${esc(tr(plan.label))}</b> · ${plan.stops.map(s=>`${tr('giro')} ${s.lap}${s.tyres?' 🛞':''}${s.addF>0?' +'+Math.round(s.addF)+' L':''}`).join(' · ')||tr('nessuna sosta')}
      ${pc?`<small class="${pc.late?'neg':''}">${esc(tr(pc.txt||''))}</small>`:''}<button type="button" class="btn sm" id="opUnlock">${tr('Sblocca')}</button></div>`:''}
    <p class="muted small">${tr('Bandiera')}: ${st.laps} ${tr('giri')} ${tr('(dal passo del leader)')} · ${tr('corsia box')} ${cfg.pitLane} s + ${tr('servizi')}${Number.isFinite(D.loss)?` (${tr('sosta misurata')} ≈ ${D.loss.toFixed(0)} s)`:''} · ${cfg.simult?tr('servizi in contemporanea'):tr('servizi in sequenza')}${notes.length?' · '+esc(notes.join(' · ')):''}</p>`);}
function opsLock(id){const a=OPS.alt?.alts?.find(z=>z.id===id&&z.ok);const me=liveRows(LIVE.sc).find(r=>r.veh===LIVE.focus);if(!a||!me)return;const k=opsPlanKey();
  if(LS.get(k,null)?.id===id){LS.set(k,null);}else LS.set(k,{id,label:a.label,n:a.n,s:a.s,k:a.k,at:Date.now(),stops:a.stops.map(s=>({lap:me.laps+s.lap,addF:s.addF,addV:s.addV,tyres:s.tyres,driver:s.driver}))});
  OPS.h.opStr='';renderLive(true);toast(tr(LS.get(k,null)?'Piano bloccato':'Piano sbloccato'));}
function opsSettings(){let m=$('#mOpsSet');if(!m){m=document.createElement('div');m.className='modal';m.id='mOpsSet';m.hidden=true;document.body.append(m);}
  const c=opsCfg(),d=opsDrvCfg();const num=(k,v,step)=>`<label class="f">${tr(ST_SET_L[k][0])}<input type="number" data-k="${k}" step="${step}" value="${k==='saveMax'?Math.round(v*100):v}"></label>`;
  m.innerHTML=`<div class="mbox"><div class="panel-h"><h2>${tr('Impostazioni della strategia')}</h2><button class="btn" type="button" data-close>${tr('Chiudi')}</button></div>
    <div class="opset">${Object.keys(ST_SET_L).map(k=>num(k,c[k],k==='deg'?0.01:k==='saveCost'||k==='marginLaps'?0.05:1)).join('')}
      <label class="chk"><input type="checkbox" data-k="simult"${c.simult?' checked':''}> ${tr('Rifornimento e gomme in contemporanea')}</label>
      <label class="f">${tr('Guida massima per pilota (min, 0 = nessuna)')}<input type="number" data-d="max" value="${d.max}"></label>
      <label class="f">${tr('Guida minima per pilota (min)')}<input type="number" data-d="min" value="${d.min}"></label>
      <label class="f">${tr('Stint massimo (min, 0 = nessuno)')}<input type="number" data-d="stint" value="${d.stint}"></label>
      <label class="f">${tr('Ordine dei piloti (nomi separati da virgola)')}<input type="text" data-o="1" value="${esc(LS.get('st:order',[]).join(', '))}"></label></div>
    <div class="row"><button class="btn primary" type="button" id="opSetOk">${tr('Salva')}</button><button class="btn" type="button" id="opSetRe">${tr('Valori predefiniti')}</button></div></div>`;
  openModal('#mOpsSet');
  m.querySelector('#opSetOk').onclick=()=>{const o={};m.querySelectorAll('[data-k]').forEach(i=>{const k=i.dataset.k;if(i.type==='checkbox')o[k]=i.checked;else{const v=parseFloat(i.value);if(Number.isFinite(v))o[k]=k==='saveMax'?v/100:v;}});
    const dd={};m.querySelectorAll('[data-d]').forEach(i=>{const v=parseFloat(i.value);dd[i.dataset.d]=Number.isFinite(v)&&v>0?v:0;});
    LS.set('st:cfg',o);LS.set('st:drv',dd);LS.set('st:order',m.querySelector('[data-o]').value.split(',').map(s=>s.trim()).filter(Boolean));OPS.altK='';OPS.h={};m.hidden=true;renderLive(true);toast(tr('Impostazioni salvate'));};
  m.querySelector('#opSetRe').onclick=()=>{LS.set('st:cfg',{});LS.set('st:drv',{});OPS.altK='';m.hidden=true;opsSettings();};}

// ---------- 6. drivers ----------
function opsDrivers(x,D){const {stt,c}=x;const L=(stt?.laps||[]);if(!L.length){opsSet('opDrv',`<div class="muted small">${tr('Nessun giro della nostra auto ancora.')}</div>`);return;}
  const cfg=opsDrvCfg();const Dr=stDrivers(L.map(l=>({drv:l.drv,t:l.t,clean:!l.pit&&!l.inv,fuel:l.fuel,ve:l.ve})),{min:cfg.min*60,max:cfg.max*60});const cur=c?.drv;
  const mm=s=>Number.isFinite(s)?`${Math.floor(s/60)}:${String(Math.round(s%60)).padStart(2,'0')}`:'—';
  opsSet('opDrv',`<table class="optab"><thead><tr><th class="l">${tr('Pilota')}</th><th>${tr('Giri')}</th><th>${tr('Guidato')}</th><th>${tr('Passo')}</th><th>${tr('Costanza')}</th><th>L/${tr('g')}</th><th>VE/${tr('g')}</th><th>${tr('Residuo')}</th></tr></thead><tbody>
    ${Dr.map(d=>`<tr class="${d.name===cur?'ours':''}"><td class="l">${esc(d.name)}${d.name===cur?` <small class="muted">${tr('in auto')}</small>`:''}</td><td>${d.laps}</td><td>${mm(d.time)}</td><td>${fmtLap(d.pace)}</td><td>${Number.isFinite(d.sd)?'±'+d.sd.toFixed(2):'—'}</td>
      <td>${Number.isFinite(d.fpl)?d.fpl.toFixed(2):'—'}</td><td>${Number.isFinite(d.vpl)?(d.vpl*100).toFixed(2)+'%':'—'}</td>
      <td class="${d.over?'neg':''}">${cfg.max>0?mm(Math.max(0,d.maxLeft)):'—'}${cfg.min>0&&d.minLeft>0?`<small class="warnc"> ${tr('min')} ${mm(d.minLeft)}</small>`:''}</td></tr>`).join('')}</tbody></table>`);}

// ---------- 7. traffic and rivals ----------
function opsRivals(x,D){const {me,kind,rows}=x;if(!me||kind!=='race'){opsSet('opRiv',`<div class="muted small">${tr('Traffico e rivali in gara, con la nostra auto in pista.')}</div>`);return;}
  const out=[];const rj=D.meC&&D.loss>0?stRejoin(D.cars,D.meC,D.loss,2):null;
  if(rj)out.push(`<div class="oprow"><span>${tr('Se ti fermi ora')}</span><b>P${rj.pic} ${tr('di classe')}${rj.ahead?` · ${tr('dietro a')} ${esc(rj.ahead.r.drv)} (${Math.abs(rj.ahead.dg).toFixed(1)} s)`:''}</b>
    <small>${rj.traffic.length?`${tr('traffico al rientro')}: ${rj.traffic.slice(0,3).map(o=>`${esc(o.r.drv)} ${o.r.cls} ${opsSg(o.dg,1)} s`).join(' · ')}`:tr('nessuna auto entro 2 s al rientro')}</small></div>`);
  const ap=D.meC?stApproach(D.cars,D.meC,D.paceOf,5):[];
  if(ap.length)out.push(`<div class="oprow"><span>${tr('Classi più veloci in arrivo')}</span><b>${ap.slice(0,3).map(a=>`${esc(a.r.drv)} ${a.r.cls} ${tr('tra')} ${Math.max(1,Math.round(a.laps))} ${tr('g')}`).join(' · ')}</b></div>`);
  let R=liveRivals().filter(v=>v!==me.veh&&rows.some(r=>r.veh===v));
  if(!R.length){const cl=rows.filter(r=>r.cls===me.cls).sort((a,b)=>a.pos-b.pos);const i=cl.indexOf(me);R=[cl[i-1],cl[i+1]].filter(Boolean).map(r=>r.veh);}
  const mp=D.cs?.pace5;
  const body=R.slice(0,6).map(v=>{const r=rows.find(z=>z.veh===v);const cs=carStats(r.veh,r);const gap=D.G(r)-D.G(me);const dp=cs.pace5-mp;
    const st=fLaps(r.veh).filter(l=>l[0]>cs.lastPit?.lap+1&&!l[3]&&l[1]>0).map(l=>l[1]);const dg=stDeg(st);const rs=stRivalStop(fCar(r.veh)?.pits||[],r.laps);
    const meet=gap>0?stCatch(gap,mp,cs.pace5):gap<0?stCatch(-gap,cs.pace5,mp):NaN;
    return `<tr data-car="${esc(r.veh)}"><td class="l">${esc(r.drv)} <small class="muted">P${r.pic}</small></td><td>${opsSg(gap,1)}${Number.isFinite(meet)&&meet<30?`<small class="muted"> ${gap>0?tr('lo prendi'):tr('ti prende')} ${tr('in')} ${Math.round(meet)} ${tr('g')}</small>`:''}</td><td class="${dp<0?'neg':dp>0?'pos':''}">${opsSg(dp,2)}</td>
      <td>${dg.ok?opsSg(dg.slope,2)+' s/g':`<small class="muted" title="${esc(tr(dg.why||''))}">${tr('non chiaro')}</small>`}</td>
      <td>${rs.ok?`${tr('giro')} ${rs.lap} <small class="muted">${tr(rs.conf)}</small>`:`<small class="muted" title="${esc(tr(rs.why||''))}">—</small>`}</td></tr>`;}).join('');
  out.push(`<table class="optab"><thead><tr><th class="l">${tr('Rivale')}</th><th>${tr('Distacco')}</th><th>${tr('Δ passo 5')}</th><th>${tr('Degrado')}</th><th>${tr('Sosta prev.')}</th></tr></thead><tbody>${body}</tbody></table>`);
  opsSet('opRiv',out.join(''));}

// ---------- 8. weather and track ----------
function opsWeather(x){const {I}=x;const t=$('#opWxT');if(t)t.textContent=[I.trk||tr('Pista'),SESN(I.ses)].filter(Boolean).join(' · ');const n=LIVE.wx?.nodes||[];const nx=n.find((z,i)=>i>0&&(z.rain>1?z.rain:z.rain*100)>=40);
  const C=[['Aria',fx(I.air,1)+' °C'],['Asfalto',fx(I.tt,1)+' °C'],['Pioggia',Math.round((I.rain||0)*100)+'%'],['Bagnato',Math.round((I.wavg||0)*100)+'%'],['Grip',['verde','basso','medio','alto','gommata'][I.grip]||'—'],
    ['Previsione',n.length?(nx?`${tr('pioggia')} ${fx(nx.rain>1?nx.rain:nx.rain*100,0)}%`:tr('asciutto')):'—'],['Tempo',hms(I.rem)],...(I.yel>0?[['Bandiera',`<span class="neg">FCY ${FCY[I.yel]||''}</span>`]]:[])];
  opsSet('opWx',`<div class="opwx">${C.map(([l,v])=>`<span>${tr(l)} <b>${v}</b></span>`).join('')}</div>`);}

(function(){const st=document.createElement('style');st.textContent=`
html[data-lvsub="ops"] #lvRace,html[data-lvsub="ops"] #lvAlerts{display:none}
.lvtop.lvok #lvHelp{display:none}
html[data-lvsub="ops"] .lvtop.lvok #lvSess,html[data-lvsub="ops"] .lvtop.lvok #lvStrip{display:none!important}
html[data-lvsub="ops"] .lvtop.lvok{padding-top:6px;padding-bottom:0;margin-bottom:8px}
html[data-lvsub="ops"] body,html[data-lvsub="ops"] main{padding-bottom:0!important}
html[data-lvsub="ops"] .lvtabs button{padding-top:8px;padding-bottom:8px}
html[data-lvsub="ops"] .lvtop.lvok .lvhdr{min-height:0;padding-bottom:4px;row-gap:6px}
.lvops{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr) minmax(0,1.15fr);grid-template-rows:auto minmax(0,1fr);gap:8px;min-height:0}
.op-dec{grid-column:1/-1;display:flex;align-items:stretch;gap:8px;min-height:46px}
.opd{display:flex;align-items:center;gap:14px;padding:6px 14px;border-radius:3px;border:1px solid var(--line);background:var(--panel);flex:1 1 auto;min-width:0}
.opd b{font:700 1.15rem var(--f-display,inherit);letter-spacing:.04em;white-space:nowrap}.opd span{color:var(--muted);font-size:.86rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.opd.bad{border-color:var(--alarm,#FF3B30);background:rgba(255,59,48,.12)}.opd.bad b{color:#FF7A72}
.opd.warn{border-color:var(--warn);background:rgba(242,194,48,.08)}.opd.warn b{color:var(--warn)}
.opd.info{border-color:var(--edge2)}.opd.ok b{color:var(--good)}
.opd2{display:flex;flex-direction:column;justify-content:center;padding:4px 10px;border:1px solid var(--line);border-radius:3px;max-width:240px;min-width:0}
.opd2 b{font-size:.8rem;white-space:nowrap}.opd2 small{color:var(--muted);font-size:.72rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.opd2.bad b{color:#FF7A72}.opd2.warn b{color:var(--warn)}
.opnext{display:flex;align-items:center;padding:4px 10px;border-left:2px solid var(--ruby,#BD3957);color:var(--ink);font-size:.82rem;max-width:420px}
.op-lb,.op-mid,.op-right{min-height:0}
.op-mid,.op-right{display:flex;flex-direction:column;gap:8px;overflow:hidden}
.opsc>.muted,#opCar>.muted{display:block;padding:8px 10px}
.optab .tyc svg,.opk .tyc svg{height:17px;width:auto}.optab .tyc small{font-size:.66rem}
#opBox .bigst,#opBox>*{transform:none;font-size:.78rem;padding:2px 8px;min-height:0;height:auto}
.opb{display:flex;flex-direction:column;min-height:0;background:var(--panel);border:1px solid var(--line);border-radius:3px;overflow:hidden}
.opb>header{display:flex;align-items:center;gap:8px;padding:5px 10px;border-bottom:1px solid var(--line);min-height:32px;background:var(--panel2)}
.opb>header .muted{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.opb>header h3{margin:0;font:600 .86rem var(--f-body);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.opb>header .sp{flex:1}
.opb>header .seg button{padding:2px 8px;font-size:.76rem}.opb .btn.sm{height:24px;padding:0 8px;font-size:.76rem}
.opsc{overflow:auto;min-height:0;flex:1}
.op-lb{grid-row:2}.op-map{flex:1.15}.op-map canvas{flex:1;width:100%;min-height:120px}
.op-mid>.opb:nth-child(2){flex:1}.op-ev{flex:.7}.op-right>.opb:first-child{flex:none}.op-str{flex:1.7;min-height:120px}.op-right>.opb:nth-child(3){flex:.8;min-height:80px}
.opcols{margin-left:auto}.opcols .menu-list{right:0;left:auto;max-height:320px;overflow:auto}
table.optab{width:100%;border-collapse:collapse;font-size:.78rem}
table.optab th{position:sticky;top:0;background:var(--panel);font:600 .68rem var(--f-body);color:var(--muted);padding:4px 5px;text-align:right;white-space:nowrap;z-index:1}
table.optab td{padding:3px 5px;text-align:right;white-space:nowrap;border-bottom:1px solid var(--grid);font-family:var(--f-mono)}
table.optab .l{text-align:left;font-family:var(--f-body)}table.optab td.sxc{padding:2px 1px}
table.optab tr[data-car]{cursor:pointer}table.optab tr:hover td{background:rgba(244,245,247,.03)}
table.optab tr.ours td{background:rgba(140,25,52,.28)}table.optab tr.ours td:first-child{box-shadow:inset 3px 0 0 var(--ruby,#BD3957)}
table.optab tr.team td{background:rgba(190,195,203,.07)}table.optab tr.team td:first-child{box-shadow:inset 3px 0 0 var(--silver,#BEC3CB)}
table.optab tr.riv td:first-child{box-shadow:inset 3px 0 0 var(--warn)}
table.optab .dn{color:var(--good)}table.optab .up{color:var(--bad)}.warnc{color:var(--warn)}
table.optab tr.best td{color:var(--ink)}table.optab tr.best td:first-child b{color:var(--good)}table.optab tr.locked td{background:rgba(140,25,52,.2)}
.r-basso{color:var(--good)}.r-medio{color:var(--warn)}.r-alto,.r-impossibile{color:var(--bad)}
.rvst{border:0;background:none;color:var(--faint);cursor:pointer;padding:0 4px 0 0;font-size:.9rem}.rvst[aria-pressed="true"]{color:var(--warn)}
.clsdot{display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:5px;vertical-align:middle}
.opchips{display:flex;gap:4px;flex-wrap:wrap;margin-left:auto}
.opchip{display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 7px;border:1px solid var(--line);border-radius:3px;background:none;color:var(--muted);font-size:.72rem;cursor:pointer}
.opchip i{width:7px;height:7px;border-radius:50%}.opchip[aria-pressed="true"]{color:var(--ink);border-color:var(--edge2)}
.opks{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:1px;background:var(--line)}.opk.sec{grid-column:span 2}.opk b i{font-style:normal}
.opct{display:flex;align-items:baseline;gap:6px;min-width:0}.oppos{font:700 1.2rem var(--f-mono);color:var(--ink)}.opct small{font-size:.7rem}
.optab .sx{min-width:40px;font-size:11px;padding:2px 3px}
.oppen{font-size:.74rem;color:var(--bad);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
table.optab.ops td.l{white-space:normal;line-height:1.2}
.opk{background:var(--panel);padding:4px 7px;min-width:0}.opk .tyq i{width:13px;height:13px;font-size:.55rem;line-height:13px}.opk span{display:block;font-size:.66rem;color:var(--muted);white-space:nowrap}
.opk b{display:block;font:600 1rem var(--f-mono);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.opk b small{font-size:.7rem;color:var(--muted)}
.opk small{display:block;font-size:.68rem;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.opk.bad b{color:var(--bad)}.opk.inv b{color:var(--bad)}
.opk .sxmini{display:flex;gap:2px}.opk .sxmini .sx{font-size:.66rem;padding:0 2px}
.oprow{display:grid;grid-template-columns:auto 1fr;gap:2px 10px;padding:5px 10px;border-bottom:1px solid var(--grid);font-size:.8rem}.oprow span{color:var(--muted)}.oprow small{grid-column:1/-1;color:var(--muted)}
.opplan{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:6px 10px;border-top:1px solid var(--line);font-size:.8rem}.opplan small{color:var(--muted)}.opplan .btn{margin-left:auto}
.op-str p{margin:4px 10px}
.opwx{display:flex;flex-wrap:wrap;gap:2px 12px;padding:5px 10px;border-top:1px solid var(--line);font-size:.72rem;color:var(--muted)}.opwx b{font:600 .78rem var(--f-mono);color:var(--ink)}
#opEv .lvevi,#opEv>div{font-size:.76rem}
.opset{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 14px;margin:10px 0 14px}
@media (max-width:1500px){.lvops{grid-template-columns:minmax(0,1.15fr) minmax(0,.85fr) minmax(0,1.3fr)}.opk b{font-size:.88rem}}
@media (max-height:820px){.opk small{font-size:.64rem}.opk span{font-size:.62rem}.op-dec{min-height:40px}.opd b{font-size:1rem}}
`;document.head.append(st);})();
