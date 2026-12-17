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
const OPS_PLAN_S={min:'Standard',save:'Risparmio',plus:'Sosta in più',dbl:'Doppio stint',one:'Gomme nuove',tri:'Triplo stint',man:'Manuale'};
// default columns by the width of the Postazione (the side menu of the app takes its part of the window)
// default columns: the richest set that fits the standings block; columns go in this order as it narrows
// (minimum table widths measured with the bundled fonts: all columns, then without each one in turn)
const OPS_COLS_DROP=['p5','sec','pen','dint','pits','best','int','box'],OPS_COLS_MINW=[940,865,681,626,582,542,467,415,385];
const opsCols=()=>{const c=LS.get('ops:cols',null);if(Array.isArray(c)&&c.length)return c.filter(k=>OPS_COLS.some(x=>x[0]===k));
  const w=$('#lvOps')?.clientWidth||innerWidth,lb=$('#lvOps .op-lb')?.clientWidth||w*(w>=1600?.29:.38);
  let k=OPS_COLS_MINW.findIndex(x=>x<=lb-8);if(k<0)k=OPS_COLS_DROP.length;return OPS_COLS_DEF.filter(x=>!OPS_COLS_DROP.slice(0,k).includes(x));};
const opsNum=v=>{const m=/#\s*\d+/.exec(v||'');return m?m[0].replace(/\s/g,''):v;};
const opsCfg=()=>Object.assign({},ST_DEF,LS.get('st:cfg',{}));
const opsDrvCfg=()=>Object.assign({min:0,max:0,stint:0},LS.get('st:drv',{}));
const opsPlanKey=()=>'st:plan:'+(LIVE.sc?.i?.trk||'');
const opsSet=(id,h)=>{const e=$('#'+id);if(!e)return null;if(OPS.h[id]!==h){e.innerHTML=h;OPS.h[id]=h;}return e;};
const opsSg=(v,d=1)=>Number.isFinite(v)?(v>0?'+':v<0?'−':'')+Math.abs(v).toFixed(d):'—';
// pace on the last n laps run (out: lap 1, laps in or out of the box, laps 10% slower than the median: a spin, an off)
function opsPace(veh,n){const L=fLaps(veh).filter(l=>l[0]>1&&!l[3]&&l[1]>0).slice(-n).map(l=>l[1]);if(L.length<Math.min(n,3))return NaN;const m=med_(L);return avg_(L.filter(x=>x<=m*1.1));}

function lvOps(x){const host=$('#lvOps');if(!host)return;
  if(!host.dataset.ok){host.dataset.ok=1;OPS.h={};
    // Classifica, Rivali, Eventi and Piloti share the first column on narrow screens (tabs in their headers); a fourth column holds them from 1600 px
    const tabs=k=>`<span class="optabs" role="tablist">${[['lb','Classifica'],['riv','Rivali'],['ev','Eventi'],['drv','Piloti']].map(([t,l])=>`<button type="button" role="tab" data-otab="${t}" aria-selected="${t===k}">${tr(l)}</button>`).join('')}</span>`;
    host.innerHTML=`<div class="op-dec" id="opDec"></div>
    <section class="opb op-lb" data-ot="lb"><header>${tabs('lb')}<h3 class="opt1">${tr('Classifica')}</h3><span class="muted small" id="opLbC"></span><span class="sp"></span><button type="button" class="btn sm opscope" id="opScope" title="${esc(tr('Classifica della nostra classe o assoluta'))}"></button>
      <details class="menu opcols"><summary class="btn sm opicon" title="${esc(tr('Colonne'))}" aria-label="${esc(tr('Colonne'))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v14H4zM9.3 5v14M14.7 5v14"/></svg></summary><div class="menu-list" id="opColsL"></div></details></header><div class="opsc" id="opLb"></div><footer class="opme" id="opMe"></footer></section>
    <section class="opb op-riv" data-ot="riv"><header>${tabs('riv')}<h3 class="opt1">${tr('Traffico e rivali')}</h3><span class="muted small">${tr('☆ in classifica per scegliere i rivali')}</span></header><div class="opsc" id="opRiv"></div></section>
    <section class="opb op-ev" data-ot="ev"><header>${tabs('ev')}<h3 class="opt1">${tr('Eventi')}</h3></header><div class="opsc" id="opEv"></div></section>
    <section class="opb op-drv" data-ot="drv"><header>${tabs('drv')}<h3 class="opt1">${tr('Piloti')}</h3></header><div class="opsc" id="opDrv"></div></section>
    <section class="opb op-map"><header><h3>${tr('Posizioni in pista')}</h3><span id="opTrf" class="optrf"></span><span id="opMapF" class="opchips"></span></header><canvas id="opMap"></canvas><div class="opgap" id="opGap"></div><div id="opWx"></div><h3 id="opWxT" hidden></h3></section>
    <section class="opb op-aut"><header><h3 id="opCarT">${tr('Autonomia')}</h3><span class="sp"></span><span id="opBox"></span></header><div id="opCar"></div><header class="opsub"><h3>${tr('Gomme')}</h3><span class="sp"></span><span class="muted small" id="opTyT"></span></header><div id="opTy" class="opty"></div></section>
    <section class="opb op-str"><header><h3>${tr('Piani di sosta')}</h3><span class="sp"></span><span class="muted small" id="opLoss"></span><button type="button" class="btn sm" id="opSetB">${tr('Impostazioni')}</button></header><div class="opsc" id="opStr"></div></section>`;
    $('#opScope').onclick=()=>{LS.set('ops:scope',LS.get('ops:scope','cls')==='cls'?'all':'cls');OPS.h={};renderLive(true);};
    $('#opSetB').onclick=opsSettings;
    host.addEventListener('click',e=>{const k=e.target.closest('[data-lock]');if(k){opsLock(k.dataset.lock);return;}if(e.target.closest('#opUnlock')){LS.set(opsPlanKey(),null);OPS.h={};renderLive(true);return;}
      const t=e.target.closest('[data-otab]');if(t){LS.set('ops:tab',t.dataset.otab);opsTab();return;}
      const f=e.target.closest('[data-mcls]');if(f){const c=f.dataset.mcls;let L=LS.get('ops:mapcls',[]);L=L.includes(c)?L.filter(z=>z!==c):[...L,c];LS.set('ops:mapcls',L);OPS.h.opMapF='';renderLive(true);}});
    window.addEventListener('resize',()=>{if(curView()==='live'&&LS.get('live:sub','ops')==='ops'){opsFit();OPS.h={};renderLive(true);}});}
  opsFit();opsTab();
  const scope=LS.get('ops:scope','cls');const sb=$('#opScope');if(sb)sb.innerHTML=`${scope==='cls'?tr('Classe'):tr('Assoluta')} <span aria-hidden="true">⇄</span>`;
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
// the tab of the first column (narrow screens only: from 1600 px every block has its place)
function opsTab(){const host=$('#lvOps');if(!host)return;const t=LS.get('ops:tab','lb');host.dataset.otab=t;host.querySelectorAll('[data-otab]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.otab===t)));}
// the grid fills the window below the Muretto header (and above the race-control ticker): the page does not scroll
function opsFit(){const host=$('#lvOps');if(!host)return;const top=host.getBoundingClientRect().top+scrollY;const rc=$('#rcBar');const rb=rc&&getComputedStyle(rc).display!=='none'?rc.getBoundingClientRect().height:0;
  host.style.height=Math.max(460,innerHeight-top-rb-8)+'px';host.dataset.w=host.clientWidth>=1600?'w':'n';}

// ---------- the numbers every block shares ----------
function opsData(x){const {sc,I,kind,stt,c,S2,rows,me,now,rec}=x;const lead=rows.find(r=>r.pos===1);const lt=lead?(carStats(lead.veh,lead).pace5||lead.estL):NaN;
  const G=r=>r.gapL+r.lapsL*(lt>0?lt:100);const cars=rows.filter(r=>!r.gar&&r.fin===0).map(r=>Object.assign(Object.create(r),{g:G(r),out:false,veh:r.veh,cls:r.cls,drv:r.drv}));
  const meC=me?cars.find(z=>z.veh===me.veh):null;const cs=me?carStats(me.veh,me):null;const fl=me&&kind==='race'?finishLaps(rows,me,sc):NaN;
  const loss=kind==='race'?liveLoss(stt):NaN;const paceOf=r=>{const s=carStats(r.veh,r);return s.pace5||r.estL;};
  const enough=!!(S2&&S2.n>=3&&S2.fpl>0);const L=sc?.i?.lapDist;
  // the part of the lap in progress already run: from the distance along the lap, else from the time into it
  const lapDone=me&&L>0&&Number.isFinite(me.ld)?Math.max(0,Math.min(0.99,me.ld/L)):c&&S2?.lt>0&&c.til>0?Math.min(0.99,c.til/S2.lt):0;
  const need=Number.isFinite(fl)?Math.max(0,fl-lapDone):NaN;
  const stops=enough&&Number.isFinite(need)&&Number.isFinite(S2.left)?(S2.left>=need?0:Math.ceil((need-S2.left)/(S2.stint>0?S2.stint:Infinity))):NaN;
  const conn=rec?'on':(LIVE.status?.local==='on'||LIVE.status?.team==='on')?'on':'off';const age=rec||!sc?0:(now-(LIVE.scAt||now))/1000;
  return {lead,lt,G,cars,meC,cs,fl,loss,paceOf,enough,conn,age,L,lapDone,need,stops};}

// ---------- 1. the next decision ----------
function opsDecision(x,D){const {c,S2,me,kind,stt,I}=x;const out={conn:D.conn,age:D.age,extra:[]};const cfg=opsCfg();
  if(kind==='race'&&me&&D.enough){out.left=S2.left;out.lim=S2.lim;out.need=D.need;out.margin=cfg.marginLaps;
    const alt=OPS.alt;const sv=alt?.alts?.find(a=>a.id==='save'&&a.ok);if(sv&&sv.s>0&&sv.risk!=='alto'){const lpl=(S2.lim==='ve'?`${(sv.s*S2.vpl*100).toFixed(2)}% VE/GIRO`:`${(sv.s*S2.fpl).toFixed(2)} L/GIRO`).replace('.',',');
      out.save={v:sv.s,txt:lpl,why:`${tr('una sosta in meno')}: ${sv.n} ${tr('invece di')} ${sv.n+1}, ${tr('rischio')} ${tr(sv.risk)}`};}
    const rj=D.meC&&D.loss>0?stRejoin(D.cars,D.meC,D.loss,2):null;if(rj&&Number.isFinite(S2.left)&&S2.left<=4)out.rejoin=rj;
    // undercut: the class car right behind, within 3 s, whose own stint pattern says it stops before us
    const cl=D.cars.filter(z=>z.cls===me.cls).sort((a,b)=>a.g-b.g);const i=cl.findIndex(z=>z.veh===me.veh);const bh=cl[i+1];
    if(bh&&bh.g-D.meC.g<3){const rs=stRivalStop(fCar(bh.veh)?.pits||[],bh.laps);const ourIn=Number.isFinite(S2.left)?Math.floor(S2.left):NaN;
      if(rs.ok&&rs.conf!=='bassa'&&Number.isFinite(ourIn)&&rs.in>=0&&rs.in<ourIn)out.undercut=`${bh.drv} ${tr('dietro di')} ${(bh.g-D.meC.g).toFixed(1)} s, ${tr('sosta prevista tra')} ${rs.in} ${tr('giri')} (${tr('affidabilità')} ${tr(rs.conf)})`;}
    const ap=D.meC?stApproach(D.cars,D.meC,D.paceOf,3,D.L)[0]:null;if(ap)out.approach={txt:tr('AUTO PIÙ VELOCE IN ARRIVO'),why:`${ap.r.cls} · ${ap.r.drv} ${tr('ti raggiunge tra')} ${tr(stLapsTxt(ap.laps))} (${fx(ap.gap,1)} s ${tr('dietro in pista')})`};
    // SC/FCY: box now only if a stop is needed anyway and stopping now does not add one (the lane costs less under neutralisation)
    const scb=opsScBox(x,D);if(scb)out.extra.push(scb);}
  const dIn=opsDriverIn(x);if(Number.isFinite(dIn.min)){out.driverIn=dIn.min;out.driverWhy=dIn.why;}
  if(c){(c.w||[]).forEach((w,i)=>{if(w.flat)out.extra.push({k:'dmg',txt:tr('FORATURA')+' '+tr(WN[i]).toUpperCase(),why:tr('rientra ai box'),lvl:'bad'});});
    if(c.pen>0)out.extra.push({k:'pen',txt:tr('PENALITÀ DA SCONTARE'),why:`${c.pen} ${tr('in sospeso')}`,lvl:'warn'});
    if(c.tl>0&&c.tlPen>0&&c.tl>=c.tlPen-1)out.extra.push({k:'pen',txt:tr('LIMITI DI PISTA AL LIMITE'),why:`${c.tl}/${c.tlPen}: ${tr('il prossimo è penalità')}`,lvl:'warn'});}
  // nothing urgent: the next strategic step is the title of the band
  const plan=LS.get(opsPlanKey(),null);const nx=kind==='race'&&me&&D.enough&&Number.isFinite(S2.lastLap)?S2.lastLap:NaN;
  const pc=plan&&kind==='race'&&me&&D.enough?stPlanCheck(plan,{lap:me.laps,nextPit:nx,left:S2.left,need:D.need}):null;const lim=S2?.lim==='ve'?tr('limite: energia'):tr('limite: carburante');
  // a locked plan that the range no longer reaches is the decision, not a note under it
  if(pc?.late)out.extra.push({k:'box',txt:`${tr('BOX ENTRO IL GIRO')} ${nx}`,why:`${tr('il piano')} ${tr(plan.label)} ${tr('diceva giro')} ${pc.next.lap}: ${tr(pc.txt)}`,lvl:nx-me.laps<=1?'bad':'warn'});
  const L=stDecide(out);
  const reach=kind==='race'&&me&&D.enough&&Number.isFinite(D.need)&&Number.isFinite(S2.left)&&S2.left>=D.need;
  const top=L[0];const rest=L.slice(1,4);const H={kpi:opsKpi(x,D,pc)};
  if(top){H.lvl=top.lvl;H.eb=`${tr(top.lvl==='bad'?'Decisione urgente':top.lvl==='warn'?'Attenzione':'Da valutare')}${rest.length?` · +${rest.length} ${tr(rest.length===1?'avviso':'avvisi')}`:''}`;
    H.t=esc(top.txt);H.sub=esc(top.why||'')+(rest.length?`<br>${rest.map(o=>`<b class="${o.lvl}">${esc(o.txt)}</b>`).join(' · ')}`:'');}
  else if(reach){H.lvl='ok';H.eb=`${tr('Nessuna sosta necessaria')}${pc?.notNeeded?` · ${tr('piano')} ${esc(tr(plan.label))}`:''}`;H.t=tr('ARRIVI ALLA BANDIERA');
    H.sub=`${tr('margine')} ${fx(S2.left-D.need,1).replace('.',',')} ${tr('giri')} · ${lim}${pc?.notNeeded?` · ${tr('la sosta del giro')} ${pc.next.lap} ${tr('non serve più')}`:''}`;}
  else if(pc?.next){H.lvl='ok';H.eb=`${tr('Piano')} ${esc(tr(plan.label))} · ${tr('tra')} ${pc.next.lap-me.laps} ${tr('giri')}`;H.t=`${tr('BOX AL GIRO')} ${pc.next.lap}`;H.sub=esc(tr(pc.txt||''));}
  else if(Number.isFinite(nx)){H.lvl='ok';H.eb=`${tr('Nessuna decisione urgente')} · ${tr('tra')} ${Math.max(0,nx-me.laps)} ${tr('giri')}`;H.t=`${tr('BOX ENTRO IL GIRO')} ${nx}`;H.sub=lim;}
  else{H.lvl='ok';H.eb=kind==='race'?tr('Nessuna decisione urgente'):`${tr('Muretto')} · ${esc(tr(SESN(x.I?.ses)))}`;H.t=kind==='race'&&me?tr('IN ATTESA DEI CONSUMI'):tr('NESSUNA DECISIONE URGENTE');
    H.sub=kind==='race'&&me?`${tr('servono 3 giri senza soste per le previsioni')} (${tr('ora')} ${S2?.n||0})`:me?'':tr('in attesa dei dati della gara');}
  opsSet('opDec',deHero(H));}
// the key numbers beside the decision: position, fuel or energy margin, where we rejoin after a stop, laps to the flag
function opsKpi(x,D,pc){const {kind,me,S2,rows,I}=x;const fxc=(v,d)=>fx(v,d).replace('.',',');if(!me)return [{l:tr('Posizione'),v:'—'}];
  const ncl=rows.filter(r=>r.cls===me.cls).length;const K=[{l:tr('Posizione'),v:`P${me.pic}`,u:`/ ${ncl}`,s:`P${me.pos} ${tr('assoluta')} · ${esc(me.cls)}`}];
  if(kind!=='race'){K.push({l:tr('Miglior giro'),v:fmtLap(me.best)},{l:tr('Ultimo'),v:fmtLap(me.last)},{l:tr('Tempo rimasto'),v:hms(I.rem)});return K;}
  const left=D.enough&&Number.isFinite(S2.left)?S2.left:NaN;const lim=S2?.lim==='ve'?tr('limite: energia'):tr('limite: carburante');
  if(pc?.next&&!pc.notNeeded&&Number.isFinite(left)){const m=left-(pc.next.lap-me.laps);K.push({l:tr('Margine al box'),v:fxc(m,2),u:tr('giri'),s:`${tr('sosta al giro')} ${pc.next.lap} · ${lim}`,cls:m<0?'bad':m<0.5?'warn':''});}
  else{const reach=Number.isFinite(left)&&Number.isFinite(D.need)&&left>=D.need;
    K.push({l:tr('Autonomia'),v:Number.isFinite(left)?fxc(left,1):'—',u:Number.isFinite(left)?tr('giri'):'',s:Number.isFinite(left)?(reach?`${tr('ne servono')} ${fxc(D.need,1)} · ${lim}`:lim):tr('consumo non ancora misurato'),cls:reach?(left-D.need<0.3?'warn':''):left<2.2?'bad':''});}
  const rj=D.meC&&D.loss>0?stRejoin(D.cars,D.meC,D.loss,2):null;
  K.push({l:tr('Rientro stimato'),v:rj?`P${rj.pic}`:'—',u:rj?tr('di classe'):'',s:rj?(rj.ahead?`${tr('dietro a')} ${esc(rj.ahead.r.drv)} (${Math.abs(rj.ahead.dg).toFixed(1)} s)`:tr('in testa alla classe')):tr('sosta non ancora misurata'),title:tr('Posizione di classe se ti fermi ora, con la perdita ai box misurata')});
  K.push({l:tr('Alla bandiera'),v:Number.isFinite(D.fl)?'≈ '+D.fl:'—',u:Number.isFinite(D.fl)?tr('giri'):'',s:Number.isFinite(D.stops)?(D.stops?`${D.stops} ${D.stops===1?tr('sosta'):tr('soste')} ${tr('ancora')}`:tr('nessuna sosta')):''});
  return K;}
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
  opsSet('opLbC',scope==='cls'&&me?esc(me.cls):tr('tutte le classi'));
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
    const cell={pos:`<td class="opp">${kind==='race'?r.pos:i+1}</td>`,pic:`<td class="opp">${r.pic}</td>`,
      drv:`<td class="l"><button type="button" class="rvst" data-rv="${esc(r.veh)}" title="${esc(tr('Rivale'))}" aria-pressed="${riv.includes(r.veh)}">${riv.includes(r.veh)?'★':'☆'}</button><span class="opn" style="--cc:${LV_CLS(r.cls)}" title="${esc(r.veh)}">${esc(opsNum(r.veh).replace('#',''))}</span>${esc(r.drv)}</td>`,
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
  liveMapPaint($('#opMap'),sc,names,{cls:sel.length?sel:null,riv:liveRivals()});
  opsTraffic(x);opsGaps(x,D);}
// on-track traffic: cars of any class within one second of ours, from the distance along the lap and our speed
function opsTraffic(x){const {sc,rows,me}=x;const L=sc?.i?.lapDist;
  if(!me||!(L>0)||me.inPit||me.gar){opsSet('opTrf','');return;}const v=Math.max(15,me.spd||0);
  const near=rows.filter(r=>r!==me&&!r.inPit&&!r.gar&&r.fin===0).map(r=>{let d=(r.ld-me.ld)%L;if(d>L/2)d-=L;if(d<-L/2)d+=L;return {r,t:d/v};}).filter(o=>Math.abs(o.t)<=1);
  opsSet('opTrf',near.length?`<span class="warnc" title="${esc(near.map(o=>`${o.r.drv} ${o.r.cls} ${o.t>0?tr('davanti'):tr('dietro')} ${Math.abs(o.t).toFixed(1)} s`).join(' · '))}">● ${near.length} ${near.length===1?tr('auto entro 1 s'):tr('auto entro 1 s')}</span>`
    :`<span class="goodc">● ${tr('Pista libera')}</span>`);}
// the class car ahead and behind: gap now and its trend lap by lap (green when it goes our way)
function opsGaps(x,D){const {me,rows,kind}=x;if(!me||kind!=='race'){opsSet('opGap','');return;}
  const cl=rows.filter(r=>r.cls===me.cls).sort((a,b)=>a.pos-b.pos);const i=cl.indexOf(me);const ah=cl[i-1],bh=cl[i+1];
  const one=(o,ahead)=>{if(!o)return `<div class="opgx"><span>${tr(ahead?'Davanti':'Dietro')}</span><b>—</b><em class="muted small">${tr(ahead?'in testa alla classe':'ultimo della classe')}</em></div>`;
    const g=ahead?D.G(me)-D.G(o):D.G(o)-D.G(me);const k='gap|'+(ahead?'a':'b');let H=OPS.gh.get(k);if(!H||H.veh!==o.veh){H={veh:o.veh,m:new Map()};OPS.gh.set(k,H);}
    if(Number.isFinite(g)&&!H.m.has(me.laps))H.m.set(me.laps,g);const P=[...H.m.entries()].sort((a,b)=>a[0]-b[0]).slice(-12).map(e=>e[1]);if(H.m.size>12)H.m.delete(Math.min(...H.m.keys()));
    // ahead: a smaller gap is good; behind: a larger gap is good
    const tr_=P.length>1?P[P.length-1]-P[0]:0;const good=ahead?tr_<-0.05:tr_>0.05,bad=ahead?tr_>0.05:tr_<-0.05;
    const sp=P.length>1?(()=>{const lo=Math.min(...P),hi=Math.max(...P),r=hi-lo||1;return `<svg class="opspk ${good?'good':bad?'bad':''}" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true"><polyline points="${P.map((v,j)=>`${(j/(P.length-1)*100).toFixed(1)},${(27-(v-lo)/r*24).toFixed(1)}`).join(' ')}"/></svg>`;})():`<small class="muted">${tr('andamento dal prossimo giro')}</small>`;
    return `<div class="opgx" title="${esc(o.drv+' · '+o.veh)}"><span>${tr(ahead?'Davanti':'Dietro')} · ${esc(opsNum(o.veh))}</span><b>${Number.isFinite(g)?fx(g,3):'—'}<small>s</small></b>${sp}</div>`;};
  opsSet('opGap',one(ah,true)+one(bh,false));}

// ---------- 4. our car: the line under the standings, Autonomia (fuel, energy) and Gomme (four corners) ----------
const OPS_FUEL='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 21V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v16M3 21h13M15 9h2a2 2 0 0 1 2 2v6a1.5 1.5 0 0 0 3 0V8l-3-3M7 8h5"/></svg>';
const OPS_BOLT='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>';
function opsCar(x,D){const {c,S2,me,kind,stt,rows,I}=x;const fxc=(v,d)=>fx(v,d).replace('.',',');
  if(!me&&!c){opsSet('opCar',`<div class="muted small">${tr('Scegli la nostra auto in alto, o aspetta che un pilota scenda in pista.')}</div>`);opsSet('opBox','');opsSet('opMe','');opsSet('opTy','');opsSet('opTyT','');return;}
  const cs=D.cs;
  const pen=[me?.pen>0?`${me.pen} ${tr('penalità')}`:'',me?.tl>0?`${tr('limiti')} ${me.tl}${c?.tlPen>0?'/'+c.tlPen:''}`:'',me?.flag===6?tr('bandiera blu'):'',I.yel>0?`FCY: ${FCY[I.yel]||''}`:''].filter(Boolean).join(' · ');
  opsSet('opBox',`<span class="muted small">${tr('Stint')} ${(me?.pits||0)+1}</span>`);
  // the line under the standings: our car, its state and its times
  const car=deCar(me?.veh||c?.veh||'');
  opsSet('opMe',`<div class="opme1"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.5"/><path d="M12 1v4M12 19v4M1 12h4M19 12h4"/></svg><b>${esc(car.num)}</b> · ${esc(me?.drv||c?.drv||'')}
      ${bigStatus(stt,c,me)}${pen?`<b class="oppen">${esc(pen)}</b>`:''}<span class="sp"></span><span class="muted">${tr('La tua auto')}</span></div>
    <div class="opme2"><span>${tr('Ultimo')} <b class="${cs?.lastInv?'neg':''}">${fmtLap(c?.last??me?.last)}</b></span><span>${tr('Migliore')} <b>${fmtLap(me?.best)}</b></span>
      <span>${tr('Passo 5')} <b>${fmtLap(cs?.pace5)}</b>${cs&&Number.isFinite(cs.sd)?` <small>±${fx(cs.sd,2)}</small>`:''}</span>${me?`<span class="opsec">${secMini(me,rows)}</span>`:''}</div>`);
  // Autonomia: fuel and energy left, laps each allows (the limiting one in amber), laps to the flag
  const fuelPct=c&&c.fuelCap>0?c.fuel/c.fuelCap:me&&me.fuel>=0?me.fuel:NaN;const vePct=c&&c.ve>0?c.ve:me&&me.ve>=0?me.ve:NaN;
  const fuelV=c?fxc(c.fuel,1)+' L':Number.isFinite(fuelPct)?Math.round(fuelPct*100)+'%':'—';const veV=Number.isFinite(vePct)?fxc(vePct*100,1)+'%':'—';
  const bar=(v,k)=>`<i class="opbar ${k}"><i style="width:${Number.isFinite(v)?Math.max(0,Math.min(100,v*100)).toFixed(1):0}%"></i></i>`;
  const lf=S2&&S2.fpl>0?S2.lf:NaN,lv=S2&&S2.vpl>0?S2.lv:NaN;const limV=S2?.lim==='ve';
  const row=(ic,l,v,laps,pct,lim,per)=>`<div class="opaut${lim?' lim':''}"><span class="opal">${ic}${tr(l)}</span><b>${v}</b><b class="opag">${Number.isFinite(laps)?fxc(laps,1)+' '+tr('giri'):'—'}</b>${bar(pct,lim?'lim':'')}</div>`;
  opsSet('opCar',row(OPS_FUEL,'Carburante',fuelV,lf,fuelPct,!limV&&Number.isFinite(lf),S2&&S2.fpl>0?`${fxc(S2.fpl,2)} L/${tr('giro')}`:tr('consumo non ancora misurato'))
    +row(OPS_BOLT,'Energia',veV,lv,vePct,limV&&Number.isFinite(lv),S2&&S2.vpl>0?`${fxc(S2.vpl*100,2)}%/${tr('giro')}`:'')
    +`<div class="opflag"><span title="${esc(tr('Consumo per giro misurato'))}">${S2&&S2.fpl>0?`${fxc(S2.fpl,2)} L/${tr('g')}${S2.vpl>0?` · ${fxc(S2.vpl*100,2)}%/${tr('g')}`:''}`:tr('consumo non ancora misurato')}</span> · ${kind==='race'?`${tr('Alla bandiera')} <b>${Number.isFinite(D.fl)?'≈ '+D.fl+' '+tr('giri'):'—'}</b>${Number.isFinite(D.stops)?` · ${D.stops?`${D.stops} ${D.stops===1?tr('sosta'):tr('soste')} ${tr('ancora')}`:tr('nessuna sosta')}`:''}`:`${tr('Tempo rimasto')} <b>${hms(I.rem)}</b>`}</div>`);
  // Gomme: the car seen from above with temperature (centre of the tread) and pressure at each corner
  opsSet('opTyT',`${esc([...new Set([me?.cf,me?.cr].filter(Boolean))].map(k=>tr(COMP_N[k]||k)).join(' / ')||'')}${cs?` · ${cs.stintLaps} ${tr('giri')}`:''}`);
  const W=c&&c.w&&c.w.length===4?c.w:null;
  const corner=i=>{const w=W[i];const t=Array.isArray(w.i)&&w.i.length?w.i[1]:w.c;return `<div class="optc t${i}${w.flat?' bad':''}" title="${esc(tr(WN[i]))}"><b style="color:${tHeat(t)}">${fx(t,0)}°</b><small>${w.flat?`<span class="neg">${tr('FORATA')}</span>`:fx(w.p,0)+' kPa'}</small></div>`;};
  opsSet('opTy',W?`${[0,1].map(corner).join('')}${carTopSVG({cls:'opcarv',wheelFill:k=>{const w=W[['FL','FR','RL','RR'].indexOf(k)];return w?tHeat(Array.isArray(w.i)&&w.i.length?w.i[1]:w.c):'#0A0A0C';}})}${[2,3].map(corner).join('')}`
    :`<div class="muted small">${compHTML(me?.comp,me?.cf,me?.cr)} ${tr('Temperature e pressioni arrivano dal bridge della nostra auto.')}</div>`);}

// ---------- 5. strategy ----------
function opsStInput(x,D){const {c,S2,me}=x;if(!c||!me||!D.enough||!Number.isFinite(D.fl))return null;const useV=S2.vpl>0&&c.ve>=0;
  const dr=stDrivers((x.stt.laps||[]).map(l=>({drv:l.drv,t:l.t,clean:!l.pit&&!l.inv,fuel:l.fuel,ve:l.ve})));
  return {laps:D.fl,lapDone:D.lapDone,fuel:c.fuel,ve:useV?c.ve:-1,fpl:S2.fpl,vpl:useV?S2.vpl:0,pace:S2.lt>0?S2.lt:D.cs?.pace5,tank:c.fuelCap>0?c.fuelCap:NaN,tyreAge:D.cs?.stintLaps||0,
    drivers:dr.map(d=>({name:d.name,pace:d.pace,fpl:d.fpl,vpl:d.vpl})),order:LS.get('st:order',[]),cur:c.drv};}
// the settings the plan uses now: a neutralisation or rain seen live counts even when the engineer has not set it
function opsCfgLive(x){const c=opsCfg(),I=x.I||{};const o={...c},auto=[];
  if(I.yel>0&&!(c.scLaps>0)){o.scLaps=c.scAuto>0?c.scAuto:2;auto.push(`${tr('neutralizzazione in corso')}: ${o.scLaps} ${tr('giri a consumo ridotto')}`);}
  if((I.rain||0)>0.1&&!(c.wetFrom>=0)){o.wetFrom=1;auto.push(tr('pioggia in pista: giri da qui considerati bagnati'));}
  return {cfg:o,auto};}
// SC/FCY in progress: box now when a stop is needed anyway and stopping now keeps the same number of stops; the lane
// costs about pitLane·(1 − 1/scPace) less than under green because the others are slow too
function opsScBox(x,D){const I=x.I||{};if(!(I.yel>0)||!x.me||x.me.inPit)return null;const st=opsStInput(x,D);if(!st)return null;const {cfg}=opsCfgLive(x);
  const b=stScBox(cfg,st);return b?{k:'box',txt:tr('BOX ORA: SOSTA SOTTO NEUTRALIZZAZIONE'),why:`${tr('le soste restano')} ${b.n0}; ${tr('corsia box più corta di circa')} ${b.gain.toFixed(0)} s ${tr('rispetto al verde')}`,lvl:'warn'}:null;}
function opsStrategy(x,D){const {kind,me,S2,I}=x;
  if(kind!=='race'){opsSet('opStr',`<div class="muted small">${tr('La strategia si calcola in gara.')}</div>`);opsSet('opLoss','');return;}
  const {cfg,auto}=opsCfgLive(x);const st=opsStInput(x,D);
  if(!st){opsSet('opStr',`<div class="muted small">${!me?tr('Nessuna auto seguita.'):!D.enough?`${tr('Servono almeno 3 giri senza soste per misurare i consumi')} (${tr('ora')} ${S2?.n||0}).`:tr('Giri alla bandiera non ancora noti.')}</div>`);return;}
  const A=opsAlts(cfg,st);const plan=LS.get(opsPlanKey(),null);
  if(!A.ok){opsSet('opStr',`<div class="muted small">${esc((A.why||[]).map(w=>tr(w)).join(' · '))}</div>`);return;}
  const notes=[...auto];if(!(cfg.deg>0))notes.push(tr('degrado gomme non impostato: i doppi stint non costano tempo'));
  const unit=st.vpl>0&&S2.lim==='ve'?'ve':'fuel';const fxc=(v,d)=>fx(v,d).replace('.',',');
  // one card per plan: letter, name, first stop lap; stops and tyre sets, saving, risk; time against the fastest plan
  const card=(a,n)=>{const L=String.fromCharCode(65+n);const lk=plan&&plan.id===a.id;const st0=a.ok&&a.stops?.length?me.laps+a.stops[0].lap:NaN;
    const save=a.s>0?`${tr('risparmia')} ${Math.round(a.s*100)}% ${unit==='ve'?'VE':tr('carburante')}`:tr('passo gara');
    return a.ok?`<button type="button" class="opcard${a.best?' best':''}${lk?' locked':''}" data-lock="${a.id}" aria-pressed="${lk}" title="${esc(tr(a.label)+' · '+a.n+' '+(a.n===1?tr('sosta'):tr('soste'))+' · '+a.tyres+' '+tr('treni di gomme')+' · '+save+' ('+(unit==='ve'?fx(st.vpl*(1-a.s)*100,2)+'% VE/'+tr('giro'):fx(st.fpl*(1-a.s),2)+' L/'+tr('giro'))+') · '+(lk?tr('Piano bloccato: clic per sbloccare'):tr('Clic per bloccare questo piano')))}">
        <span class="opcl">${L}</span><b class="opcn">${esc(tr(OPS_PLAN_S[a.id]||a.label))}</b><i class="oprk r-${a.risk}" title="${esc(tr('rischio')+' '+tr(a.risk))}"></i>
        <span class="opc2"><small><b>${Number.isFinite(st0)?'G'+st0:tr('nessuna sosta')}</b> · ${a.n} ${a.n===1?tr('sosta'):tr('soste')}</small><b class="opct${a.best?' good':''}">${a.best?tr('Più veloce'):'+'+fxc(a.dt,1)+' s'}</b></span></button>`
      :`<div class="opcard off" title="${esc(tr(a.label))}"><span class="opcl">${L}</span><b class="opcn">${esc(tr(OPS_PLAN_S[a.id]||a.label))}</b><small>${esc((a.why||[]).map(w=>tr(w)).join(' · '))}</small></div>`;};
  const pc=plan?stPlanCheck(plan,{lap:me.laps,nextPit:S2.lastLap,left:S2.left,need:D.need}):null;
  const note=`${tr('Bandiera')}: ${st.laps} ${tr('giri')} ${tr('(dal passo del leader)')} · ${tr('corsia box')} ${cfg.pitLane} s + ${tr('servizi')} · ${cfg.simult?tr('servizi in contemporanea'):tr('servizi in sequenza')}${notes.length?' · '+notes.join(' · '):''}`;
  opsSet('opLoss',`<span title="${esc(note)}">`+(Number.isFinite(D.loss)?`${tr('Perdita ai box stimata')} <b>${fxc(D.loss,1)} s</b>`:`${tr('Corsia box')} <b>${cfg.pitLane} s</b> + ${tr('servizi')}`)+(notes.length?' <b class="warnc">⚠</b>':'')+'</span>');
  opsSet('opStr',`<div class="opcards">${A.alts.map(card).join('')}</div>
    ${plan?(()=>{const up=plan.stops.filter(s=>s.lap>=me.laps);const all=plan.stops.map(s=>`${tr('giro')} ${s.lap}${s.tyres?' '+tr('gomme'):''}${s.addF>0?' +'+Math.round(s.addF)+' L':''}`).join(' · ');
      return `<div class="opplan" title="${esc(tr('Piano bloccato')+': '+tr(plan.label)+' · '+(all||tr('nessuna sosta')))}"><b>${tr('Piano')}: ${esc(tr(OPS_PLAN_S[plan.id]||plan.label))}</b><span class="oppl">${up.length?up.slice(0,3).map(s=>`G${s.lap}${s.tyres?' ●':''}`).join(' · ')+(up.length>3?` · +${up.length-3}`:''):tr('nessuna sosta da fare')}</span>
      ${pc?`<small class="${pc.late?'neg':''}">${esc(tr(pc.txt||''))}</small>`:''}<button type="button" class="btn sm" id="opUnlock">${tr('Sblocca')}</button></div>`;})()
    :`<p class="opnote" title="${esc(tr('Clic su un piano per bloccarlo: il Muretto lo segue e avvisa se l\'autonomia non basta'))}">${tr('Bandiera')}: ${st.laps} ${tr('giri')} ${tr('(dal passo del leader)')} · ${tr('corsia box')} ${cfg.pitLane} s + ${tr('servizi')}${Number.isFinite(D.loss)?` (${tr('sosta misurata')} ≈ ${D.loss.toFixed(0)} s)`:''} · ${cfg.simult?tr('servizi in contemporanea'):tr('servizi in sequenza')}${notes.length?' · '+esc(notes.join(' · ')):''}</p>`}`);}
// the alternatives, recalculated when the inputs move (rounded), at most every 4 s; Postazione and Strategia share them
function opsAlts(cfg,st){const k=JSON.stringify([st.laps,Math.round(st.lapDone*10),Math.round(st.fuel),Math.round(st.ve*200),Math.round(st.fpl*100),Math.round(st.vpl*1e4),Math.round(st.pace*10),cfg]);
  if(k!==OPS.altK||Date.now()-OPS.altAt>4000){OPS.alt=stAlternatives(cfg,st);OPS.altK=k;OPS.altAt=Date.now();}return OPS.alt;}
// our clean laps (within 105% of the best, no pit, not invalid) with the fuel on board at the start of the lap and the
// laps on the tyres (since the last stop: a stop without new tyres is not seen) → pace corrected for fuel and tyres
function opsCorr(stt){const L=stt?.laps||[];const fk=opsCfg().fuelK;const key=L.length+'|'+fk;if(OPS.corrK===key)return OPS.corr;
  const ok=L.filter(l=>!l.pit&&!l.inv&&l.t>0);const best=ok.length?Math.min(...ok.map(l=>l.t)):NaN;let st=0,age=0;const out=[];
  L.forEach(l=>{age++;if(!l.pit&&!l.inv&&l.n>1&&l.t>0&&l.t<=best*1.05&&Number.isFinite(l.fuelEnd)&&l.fuel>=0)out.push({t:l.t,fuel:l.fuelEnd+l.fuel,age,st,drv:l.drv});if(l.pit){st++;age=0;}});
  OPS.corrK=key;OPS.corr=stCorrPace(out,{fk});return OPS.corr;}
const opsMM=s=>Number.isFinite(s)?`${s<0?'−':''}${Math.floor(Math.abs(s)/3600)?Math.floor(Math.abs(s)/3600)+':':''}${String(Math.floor(Math.abs(s)%3600/60)).padStart(Math.abs(s)>=3600?2:1,'0')}:${String(Math.round(Math.abs(s)%60)).padStart(2,'0')}`:'—';

// ---------- Strategia: the plan stop by stop, the class position after each stop, manual stops, driving limits ----------
function lvPlanPanel(x){const el=$('#lvPlan');if(!el)return;const {kind,me,c}=x;
  if(kind!=='race'||!me){el.innerHTML=`<div class="muted small">${tr('In gara, con la nostra auto in pista: il piano sosta per sosta, la posizione prevista dopo ogni sosta e le soste scelte a mano.')}</div>`;return;}
  if(!el.querySelector('#lvPlanT')){el.innerHTML=`<div id="lvPlanT"></div><div class="lvman"><label class="f">${tr('Soste scelte a mano: giri della gara, separati da virgola')}<input type="text" id="lvManIn" placeholder="${tr('es.')} 38, 75, 113" value="${esc(String(LS.get('st:man','')||''))}"></label><button type="button" class="btn" id="lvManGo">${tr('Calcola')}</button></div><div id="lvManR"></div>`;
    OPS.h.lvPlanT=OPS.h.lvManR='';$('#lvManGo').onclick=()=>{LS.set('st:man',$('#lvManIn').value.trim());OPS.h.lvManR='';renderLive(true);};$('#lvManIn').onkeydown=e=>{if(e.key==='Enter')$('#lvManGo').click();};}
  const D=opsData(x);const {cfg}=opsCfgLive(x);const st=opsStInput(x,D);
  if(!st){opsSet('lvPlanT',`<div class="muted small">${!D.enough?tr('Servono almeno 3 giri senza soste per misurare i consumi.'):tr('Giri alla bandiera non ancora noti.')}</div>`);opsSet('lvManR','');return;}
  const A=opsAlts(cfg,st);const lock=LS.get(opsPlanKey(),null);const best=A.ok?A.alts.filter(a=>a.ok).sort((a,b)=>a.time-b.time)[0]:null;
  const P=lock?{name:tr(OPS_PLAN_S[lock.id]||lock.label),locked:true,stops:lock.stops.filter(s=>s.lap>=me.laps).map(s=>({...s,rel:s.lap-me.laps}))}
    :best?{name:tr(OPS_PLAN_S[best.id]||best.label),locked:false,stops:best.stops.map(s=>({...s,rel:s.lap,lap:me.laps+s.lap}))}:null;
  const tot=s=>Number.isFinite(s.total)?s.total:stStopTime(cfg,{fuel:s.addF||0,ve:s.addV||0,tyres:!!s.tyres,driver:!!s.driver}).total;
  let h='';
  if(!P)h=`<div class="muted small">${esc((A.why||[]).map(w=>tr(w)).join(' · ')||tr('Nessun piano possibile con questi dati.'))}</div>`;
  else{const meG=D.meC?.g;const defLoss=Number.isFinite(D.loss)?D.loss:cfg.pitLane+20;
    const cars=D.cars.filter(r=>r.cls===me.cls&&r.veh!==me.veh&&Number.isFinite(r.g)).map(r=>{const rs=stRivalStop(fCar(r.veh)?.pits||[],r.laps);
      return {id:r.veh,name:r.drv||r.veh,rel:r.g-meG,pace:D.paceOf(r),nextIn:rs.ok?rs.in:NaN,len:rs.ok?rs.len:NaN,loss:carLoss(r.veh,defLoss)};});
    const R=P.stops.length&&Number.isFinite(meG)?stPosAfter(P.stops.map(s=>({lap:s.rel,total:tot(s)})),{pace:st.pace},cars,{len:st.laps/(P.stops.length+1),loss:defLoss}):[];
    const srv=s=>[s.addF>0?`+${Math.round(s.addF)} L`:'',s.addV>0?`+${Math.round(s.addV*100)}% VE`:'',s.tyres?tr('gomme'):'',s.driver?`${tr('pilota')} ${esc(s.driver)}`:''].filter(Boolean).join(' · ')||tr('solo carburante');
    h=`<p class="lvpn">${tr('Piano')}: <b>${esc(P.name)}</b> ${P.locked?tr('(bloccato)'):tr('(il più veloce, non bloccato)')} · ${tr('posizione di classe al rientro con il passo attuale di ogni auto e le sue soste viste')}${R.some(r=>r.est)?' · '+tr('* soste del rivale stimate: mai viste in questa gara'):''}</p>`
      +(P.stops.length?`<table class="optab"><thead><tr><th class="l">${tr('Sosta')}</th><th>${tr('Giro')}</th><th class="l">${tr('Servizi')}</th><th>${tr('Ferma')}</th><th>${tr('Rientro')}</th><th class="l">${tr('Davanti')}</th><th class="l">${tr('Dietro')}</th></tr></thead><tbody>
        ${P.stops.slice(0,5).map((s,i)=>{const r=R[i];return `<tr><td class="l">${i+1}</td><td>G${s.lap}</td><td class="l">${srv(s)}</td><td>${fx(tot(s),0)} s</td><td><b>${r?'P'+r.pos+(r.est?'*':''):'—'}</b></td>
          <td class="l">${r?.front?`${esc(r.front.name)} <small>${fx(-r.front.rel,1)} s</small>`:'—'}</td><td class="l">${r?.back?`${esc(r.back.name)} <small>${fx(r.back.rel,1)} s</small>`:'—'}</td></tr>`;}).join('')}</tbody></table>${P.stops.length>5?`<p class="muted small">+${P.stops.length-5} ${tr('soste dopo il giro')} ${P.stops[4].lap}</p>`:''}`
        :`<p class="muted small">${tr('Nessuna sosta nel piano: arrivi alla bandiera.')}</p>`);
    // driving time with this plan: the driver in the car to the first stop, then who takes over at each stop
    const dc=opsDrvCfg();if(dc.min>0||dc.max>0){const Dr=stDrivers((x.stt?.laps||[]).map(l=>({drv:l.drv,t:l.t,clean:!l.pit&&!l.inv,fuel:l.fuel,ve:l.ve})));
      let cur=c?.drv||'';const b=[0,...P.stops.map(s=>s.rel),st.laps];const stints=[];for(let i=0;i<b.length-1;i++){if(i>0&&P.stops[i-1].driver)cur=P.stops[i-1].driver;stints.push({driver:cur,laps:Math.max(0,b[i+1]-b[i])});}
      const pace={_:st.pace};Dr.forEach(d=>{if(d.pace>0)pace[d.name]=d.pace;});const chk=stDriveCheck({stints},Object.fromEntries(Dr.map(d=>[d.name,d.time])),{min:dc.min*60,max:dc.max*60},pace);
      h+=`<p class="lvpn">${tr('Tempi di guida a fine gara con questo piano')}: ${chk.map(d=>`<span class="${d.over?'neg':d.short?'warnc':''}">${esc(d.name)} ${opsMM(d.t)}${d.over?` (${tr('oltre il massimo di')} ${opsMM(-d.maxLeft)})`:d.short?` (${tr('sotto il minimo di')} ${opsMM(d.minLeft)})`:''}</span>`).join(' · ')}${chk.some(d=>d.over||d.short)?' — '+tr('cambia l\'ordine dei piloti nelle impostazioni della strategia o le soste a mano'):''}</p>`;}}
  opsSet('lvPlanT',h);
  // manual stops: race laps as typed; the laps already run are ignored and said so
  const raw=String(LS.get('st:man','')||'');const nums=raw.split(/[,;\s]+/).map(Number).filter(v=>v>0);let m='';OPS.man=null;
  if(raw){const past=nums.filter(v=>v<=me.laps);const M=stPlan(cfg,st,{fixed:nums.filter(v=>v>me.laps).map(v=>v-me.laps),k:cfg.tyreStints||1});
    m=past.length?`<p class="warnc small">${tr('Giri già passati, ignorati')}: ${past.join(', ')}</p>`:'';
    if(!M.ok)m+=`<p class="neg small">${tr('Piano a mano non possibile')}: ${esc(tr(M.why?.[0]||''))}</p>`;
    else{OPS.man={M,laps:me.laps};const dt=best?M.time-best.time:NaN;
      m+=`<div class="lvmanr"><span><b>${tr('Piano a mano')}</b> · ${M.n} ${M.n===1?tr('sosta'):tr('soste')}${M.stops.length?': '+M.stops.map(s=>`G${me.laps+s.lap}${s.tyres?' ●':''}`).join(' · '):''} · ${Number.isFinite(dt)?(dt<=0.05?tr('il più veloce'):'+'+fx(dt,1)+' s '+tr('sul piano più veloce')):''} · ${tr('rischio')} ${tr(M.risk)}</span>
        <button type="button" class="btn sm primary" id="lvManLock">${tr('Blocca questo piano')}</button></div>`;}}
  opsSet('lvManR',m);const lb=$('#lvManLock');if(lb)lb.onclick=()=>{const o=OPS.man;if(!o)return;
    LS.set(opsPlanKey(),{id:'man',label:'Manuale',n:o.M.n,s:0,k:o.M.k,at:Date.now(),stops:o.M.stops.map(s=>({lap:o.laps+s.lap,addF:s.addF,addV:s.addV,tyres:s.tyres,driver:s.driver}))});
    OPS.h={};renderLive(true);toast(tr('Piano bloccato'));};}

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
  const mm=s=>Number.isFinite(s)?`${Math.floor(s/60)}:${String(Math.round(s%60)).padStart(2,'0')}`:'—';const CP=opsCorr(stt);
  const cpT=CP.ok?`${tr('Passo corretto: a serbatoio vuoto e gomme nuove')} · ${tr('benzina')} ${CP.fk} s/L · ${CP.degOk?`${tr('degrado misurato')} ${fx(CP.deg,3)} s/${tr('giro')}`:tr(CP.why)} · ${CP.n} ${tr('giri puliti')}`:tr(CP.why||'');
  opsSet('opDrv',`<table class="optab"><thead><tr><th class="l">${tr('Pilota')}</th><th>${tr('Giri')}</th><th>${tr('Guidato')}</th><th>${tr('Passo')}</th><th title="${esc(cpT)}">${tr('Corretto')}</th><th>${tr('Costanza')}</th><th>L/${tr('g')}</th><th>VE/${tr('g')}</th><th>${tr('Residuo')}</th></tr></thead><tbody>
    ${Dr.map(d=>`<tr class="${d.name===cur?'ours':''}"><td class="l">${esc(d.name)}${d.name===cur?` <small class="muted">${tr('in auto')}</small>`:''}</td><td>${d.laps}</td><td>${mm(d.time)}</td><td>${fmtLap(d.pace)}</td><td title="${esc(cpT)}">${CP.ok&&CP.drivers[d.name]?fmtLap(CP.drivers[d.name].pace):'—'}</td><td>${Number.isFinite(d.sd)?'±'+d.sd.toFixed(2):'—'}</td>
      <td>${Number.isFinite(d.fpl)?d.fpl.toFixed(2):'—'}</td><td>${Number.isFinite(d.vpl)?(d.vpl*100).toFixed(2)+'%':'—'}</td>
      <td class="${d.over?'neg':''}">${cfg.max>0?mm(Math.max(0,d.maxLeft)):'—'}${cfg.min>0&&d.minLeft>0?`<small class="warnc"> ${tr('min')} ${mm(d.minLeft)}</small>`:''}</td></tr>`).join('')}</tbody></table>`);}

// ---------- 7. traffic and rivals ----------
function opsRivals(x,D){const {me,kind,rows}=x;if(!me||kind!=='race'){opsSet('opRiv',`<div class="muted small">${tr('Traffico e rivali in gara, con la nostra auto in pista.')}</div>`);return;}
  const out=[];const rj=D.meC&&D.loss>0?stRejoin(D.cars,D.meC,D.loss,2):null;
  if(rj)out.push(`<div class="oprow"><span>${tr('Se ti fermi ora')}</span><b>P${rj.pic} ${tr('di classe')}${rj.ahead?` · ${tr('dietro a')} ${esc(rj.ahead.r.drv)} (${Math.abs(rj.ahead.dg).toFixed(1)} s)`:''}</b>
    <small>${rj.traffic.length?`${tr('traffico al rientro')}: ${rj.traffic.slice(0,3).map(o=>`${esc(o.r.drv)} ${o.r.cls} ${opsSg(o.dg,1)} s`).join(' · ')}`:tr('nessuna auto entro 2 s al rientro')}</small></div>`);
  const ap=D.meC?stApproach(D.cars,D.meC,D.paceOf,5,D.L):[];
  if(ap.length)out.push(`<div class="oprow"><span>${tr('Classi più veloci in arrivo')}</span><b>${ap.slice(0,3).map(a=>`${esc(a.r.drv)} ${a.r.cls} ${tr('tra')} ${tr(stLapsTxt(a.laps))}`).join(' · ')}</b></div>`);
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
.opcols{margin-left:auto}.opcols .menu-list{right:0;left:auto;max-height:320px;overflow:auto}
table.optab{width:100%;border-collapse:collapse;font-size:.78rem}
table.optab th{position:sticky;top:0;background:var(--panel);font:600 .68rem var(--f-body);color:var(--muted);padding:4px 5px;text-align:right;white-space:nowrap;z-index:1}
table.optab td{padding:3px 5px;text-align:right;white-space:nowrap;border-bottom:1px solid var(--grid);font-family:var(--f-mono)}
table.optab .l{text-align:left;font-family:var(--f-body)}table.optab td.sxc{padding:2px 1px}
:is(#opRiv,#opDrv) table.optab td small{display:block;font-size:.66rem;line-height:1.2}.optc small{white-space:nowrap}
table.optab tr[data-car]{cursor:pointer}table.optab tr:hover td{background:rgba(244,245,247,.03)}
table.optab tr.ours td{background:rgba(140,25,52,.28)}table.optab tr.ours td:first-child{box-shadow:inset 3px 0 0 var(--ruby,#BD3957)}
table.optab tr.team td{background:rgba(190,195,203,.07)}table.optab tr.team td:first-child{box-shadow:inset 3px 0 0 var(--silver,#BEC3CB)}
table.optab tr.riv td:first-child{box-shadow:inset 3px 0 0 var(--warn)}
table.optab .dn{color:var(--good)}table.optab .up{color:var(--bad)}.warnc{color:var(--warn)}
table.optab tr.best td{color:var(--ink)}table.optab tr.best td:first-child b{color:var(--good)}table.optab tr.locked td{background:rgba(140,25,52,.2)}
.r-basso{color:var(--good)}.r-medio{color:var(--warn)}.r-alto,.r-impossibile{color:var(--bad)}
.rvst{border:0;background:none;color:var(--faint);cursor:pointer;padding:0 4px 0 0;font-size:.9rem}.rvst[aria-pressed="true"]{color:var(--warn)}
.clsdot{display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:5px;vertical-align:middle}
.opchips{display:flex;gap:4px;flex-wrap:nowrap;margin-left:auto;overflow:hidden;min-width:0}.opchip{flex:none}
.opchip{display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 7px;border:1px solid var(--line);border-radius:3px;background:none;color:var(--muted);font-size:.72rem;cursor:pointer}
.lvpn{margin:0 0 8px;font-size:.78rem;color:var(--muted)}.lvpn b{color:var(--ink)}
.lvman{display:flex;align-items:flex-end;gap:8px;margin-top:10px}.lvman .f{flex:1}.lvmanr{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:8px;font-size:.82rem}
.opchip i{width:7px;height:7px;border-radius:50%}.opchip[aria-pressed="true"]{color:var(--ink);border-color:var(--edge2)}
.optab .sx{min-width:40px;font-size:11px;padding:2px 3px}
.oppen{font-size:.74rem;color:var(--bad);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
table.optab.ops td.l{white-space:normal;line-height:1.2}
.oprow{display:grid;grid-template-columns:auto 1fr;gap:2px 10px;padding:5px 10px;border-bottom:1px solid var(--grid);font-size:.8rem}.oprow span{color:var(--muted)}.oprow small{grid-column:1/-1;color:var(--muted)}

.opwx{display:flex;flex-wrap:wrap;gap:2px 12px;padding:5px 10px;border-top:1px solid var(--line);font-size:.72rem;color:var(--muted)}.opwx b{font:600 .78rem var(--f-mono);color:var(--ink)}
#opEv .lvevi,#opEv>div{font-size:.76rem}
.opset{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 14px;margin:10px 0 14px}

/* ---------- the Postazione (2.29): hero band, Classifica, Posizioni in pista, Autonomia and Gomme, Piani di sosta ---------- */
.lvops{display:grid;gap:10px;min-height:0;grid-template-columns:minmax(0,1.3fr) minmax(0,1.12fr) minmax(0,1fr);grid-template-rows:auto minmax(0,1fr) auto;
  grid-template-areas:"hero hero hero" "lb map aut" "lb str str"}
.lvops[data-w="w"]{grid-template-columns:minmax(0,1.22fr) minmax(0,1.1fr) minmax(0,.92fr) minmax(0,1fr);grid-template-rows:auto minmax(0,1fr) minmax(0,.8fr) auto;
  grid-template-areas:"hero hero hero hero" "lb map aut riv" "lb map aut ev" "lb str str drv"}
.op-dec{grid-area:hero;min-width:0}.op-lb{grid-area:lb}.op-map{grid-area:map}.op-aut{grid-area:aut}.op-str{grid-area:str}.op-riv{grid-area:riv}.op-ev{grid-area:ev}.op-drv{grid-area:drv}
.lvops[data-w="n"] :is(.op-riv,.op-ev,.op-drv){grid-area:lb}
.lvops[data-w="n"]:not([data-otab="lb"]) .op-lb,.lvops[data-w="n"]:not([data-otab="riv"]) .op-riv,.lvops[data-w="n"]:not([data-otab="ev"]) .op-ev,.lvops[data-w="n"]:not([data-otab="drv"]) .op-drv{display:none}
.lvops[data-w="n"] :is(.opt1,#opLbC),.lvops[data-w="w"] .optabs{display:none}
.lvops[data-w="n"]:not([data-otab="lb"]) :is(#opScope,.opcols){display:none}
.op-dec .dhero{height:100%;min-height:88px}.op-dec .dht{font-size:2.35rem}
.dhs b.bad{color:#FFC2BE}.dhs b.warn{color:#F7D774}.dhs b.info{color:var(--ice)}
.opb{display:flex;flex-direction:column;min-height:0;min-width:0;background:var(--panel);border:1px solid var(--line);border-radius:10px;overflow:hidden}
.opb>header{display:flex;align-items:center;gap:10px;padding:8px 14px;border-bottom:1px solid var(--line);min-height:42px;background:none}
.opb>header .muted{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.opb>header h3{margin:0;font:700 1.02rem var(--f-body);color:var(--ice);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}.opb .sp{flex:1}
.opb>header .seg button{padding:2px 8px;font-size:.76rem}.opb .btn.sm{height:26px;padding:0 9px;font-size:.78rem}
.opsc{overflow:auto;min-height:0;flex:1}
.optabs{display:flex;gap:0;min-width:0}.optabs button{border:0;border-bottom:2px solid transparent;background:none;color:var(--muted);font:600 .9rem var(--f-body);padding:4px 6px 3px;cursor:pointer;white-space:nowrap}
.opscope span{color:var(--muted)}.opicon{width:28px;padding:0!important;display:inline-grid;place-items:center}.opicon svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.7}.opcols summary::-webkit-details-marker{display:none}
.optabs button:hover{color:var(--ice)}.optabs button[aria-selected="true"]{color:var(--ice);border-bottom-color:var(--ruby)}
.opsc>.muted,#opCar>.muted,#opTy>.muted{display:block;padding:8px 12px}
/* standings: italic positions, car-number badges, our car in bordeaux */
table.optab td.opp{font:italic 700 1.02rem var(--f-display,'Barlow Condensed');color:var(--ice);text-align:center;width:28px}
.opn{display:inline-block;min-width:24px;margin-right:8px;padding:1px 4px;border-radius:4px;background:#24262B;border-left:2px solid var(--cc,#5B6573);font:600 .72rem/1.35 var(--f-mono);color:var(--psil2);text-align:center;vertical-align:1px}
table.optab tr.ours .opn{background:var(--ruby);border-left-color:var(--ruby);color:#fff}
.op-lb table.optab td{padding:5px 6px}.op-lb table.optab{font-size:.82rem}
.opme{flex:none;border-top:1px solid var(--line);padding:6px 14px 7px;font-size:.82rem}
.opme1{display:flex;align-items:center;gap:8px;min-width:0;white-space:nowrap}.opme1 svg{width:16px;height:16px;fill:none;stroke:var(--ruby);stroke-width:1.8;flex:none}
.opme1 .bigst{transform:none;font-size:.72rem;padding:1px 7px;min-height:0;height:auto}.opme1>.muted{font-size:.8rem}
.opme2{display:flex;align-items:center;gap:4px 14px;flex-wrap:wrap;margin-top:3px;color:var(--muted);font-size:.76rem}.opme2 b{font:600 .82rem var(--f-mono);color:var(--ice)}.opme2 b.neg{color:var(--bad)}
.opme2 .sxmini{display:flex;gap:2px}.opme2 .sx{font-size:.66rem;padding:0 3px}
/* Posizioni in pista */
.op-map canvas{flex:1;width:100%;min-height:70px}
.op-map .opwx{flex-wrap:nowrap;overflow:hidden;white-space:nowrap;padding:4px 14px}.op-map .opwx span{flex:none}
.optrf{font-size:.8rem;white-space:nowrap}.goodc{color:var(--good)}
.opgap{flex:none;display:grid;grid-template-columns:1fr 1fr;border-top:1px solid var(--line)}
.opgx{display:grid;grid-template-columns:auto minmax(40px,1fr);grid-template-rows:auto auto;align-items:end;column-gap:12px;padding:7px 14px;min-width:0}
.opgx+.opgx{border-left:1px solid var(--line)}
.opgx>span{grid-column:1/-1;font:600 .72rem var(--f-body);letter-spacing:.16em;text-transform:uppercase;color:var(--psil3,#A9AEB6);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.opgx>b{font:700 1.6rem/1.05 var(--f-display,'Barlow Condensed');color:var(--ice);white-space:nowrap}.opgx>b small{margin-left:3px;font:400 .82rem var(--f-body);color:var(--muted)}
.opspk{width:100%;height:26px;align-self:center}.opspk polyline{fill:none;stroke:var(--psil3,#A9AEB6);stroke-width:2;vector-effect:non-scaling-stroke;stroke-linejoin:round}
.opspk.good polyline{stroke:var(--good)}.opspk.bad polyline{stroke:var(--bad)}.opgx>small,.opgx>em{align-self:center;font-size:.7rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
/* Autonomia and Gomme */
#opCar{flex:none;padding:4px 14px 6px}
.opaut{display:grid;grid-template-columns:minmax(0,1fr) auto auto;grid-template-rows:auto auto;column-gap:16px;align-items:center;padding:5px 0 3px}
.opaut+.opaut{border-top:1px solid var(--grid)}
.opal{display:flex;align-items:center;gap:8px;font:600 .92rem var(--f-body);color:var(--ice);min-width:0;white-space:nowrap}.opal svg{width:17px;height:17px;fill:none;stroke:var(--psil3,#A9AEB6);stroke-width:1.7;stroke-linejoin:round;flex:none}
.opaut>b{font:600 .95rem var(--f-mono);color:var(--ice);white-space:nowrap;text-align:right}.opaut.lim .opag{color:var(--warn)}.opaut.lim .opal svg{stroke:var(--warn)}
.opbar{grid-column:1/-1;display:block;height:4px;margin:5px 0 2px;border-radius:2px;background:#2A2C31;overflow:hidden}.opbar>i{display:block;height:100%;background:var(--psil);border-radius:2px}.opbar.lim>i{background:var(--warn)}
.opaut>small{grid-column:1/-1;font-size:.7rem;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.opflag{padding:4px 0 0;border-top:1px solid var(--grid);font-size:.8rem;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.opflag b{font:600 .86rem var(--f-mono);color:var(--ice)}
.opb>header.opsub{border-top:1px solid var(--line);min-height:32px;padding:4px 14px}
.opty{flex:1;min-height:96px;display:grid;grid-template-columns:1fr auto 1fr;grid-template-rows:1fr 1fr;align-items:center;justify-items:center;padding:6px 10px}
.opty>.muted{grid-column:1/-1;grid-row:1/-1}
.opcarv{grid-column:2;grid-row:1/3;height:100%;max-height:340px;min-height:80px;width:auto}
.optc.t0,.optc.t2{justify-self:end}.optc.t1,.optc.t3{justify-self:start}.opty{column-gap:clamp(14px,3vw,56px)}.lvops[data-w="w"] .optc b{font-size:1.85rem}
.optc{display:flex;flex-direction:column;align-items:center}.optc.t0{grid-column:1;grid-row:1}.optc.t1{grid-column:3;grid-row:1}.optc.t2{grid-column:1;grid-row:2}.optc.t3{grid-column:3;grid-row:2}
.optc b{font:700 1.5rem/1 var(--f-display,'Barlow Condensed')}.optc small{font:500 .74rem var(--f-mono);color:var(--muted);margin-top:2px}.optc.bad b{color:var(--bad)!important}
/* Piani di sosta: one card per plan */
.op-str .opsc{padding:10px 12px 8px;display:flex;flex-direction:column;gap:6px}
.opcards{display:flex;gap:8px;overflow-x:auto;scrollbar-width:thin}.opcard{flex:1 1 0}.opcard.off{flex:.75 1 0}
.opcard{display:grid;grid-template-columns:auto minmax(0,1fr) auto;grid-template-rows:auto auto;align-items:center;column-gap:8px;row-gap:3px;padding:7px 10px;border:1px solid var(--line);border-radius:8px;background:#1A1C20;color:var(--ink);text-align:left;font:inherit;cursor:pointer;min-width:138px}
.opcard:hover{border-color:var(--edge2)}.opcard.best{border-color:#3A3D44}
.opcard.locked{background:linear-gradient(100deg,rgba(140,25,52,.55),rgba(89,13,34,.35));border-color:var(--ruby)}
.opcard.off{cursor:default;opacity:.65}
.opcl{display:inline-grid;place-items:center;width:24px;height:24px;border-radius:5px;background:#2A2C31;font:italic 700 .95rem var(--f-display,'Barlow Condensed');color:var(--ice)}.opcard.locked .opcl{background:var(--ruby)}
.opcn{font:600 .95rem var(--f-body);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.opcg{font:700 1.15rem var(--f-display,'Barlow Condensed');color:var(--ice);white-space:nowrap}
.oprk{width:8px;height:8px;border-radius:50%;background:currentColor}.opc2{grid-column:1/-1;display:flex;align-items:baseline;gap:8px;min-width:0}.opc2 small{flex:1;min-width:0}.opcard small{font-size:.74rem;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.opcard small b{font:700 .86rem var(--f-display,'Barlow Condensed');color:var(--ice)}.opct{font:600 .86rem var(--f-mono);white-space:nowrap;text-align:right}.opct.good{color:var(--good);font-family:var(--f-body)}
.opcard.off small{grid-column:1/-1;white-space:normal;line-height:1.2}
.opnote{margin:0;font-size:.72rem;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
/* the locked plan: one line (next 3 stops), the whole plan in the tooltip; it never pushes the blocks above */
.opplan{display:flex;align-items:center;gap:8px;min-width:0;flex:none;white-space:nowrap;overflow:hidden;padding:2px 0 0;font-size:.8rem}.opplan b,.opplan .btn{flex:none}.opplan .oppl{font-family:var(--f-mono);min-width:0;overflow:hidden;text-overflow:ellipsis}.opplan small{color:var(--muted);min-width:0;overflow:hidden;text-overflow:ellipsis}.opplan .btn{margin-left:auto}
#opBox>*{font-size:.8rem}
@media (max-height:820px){.op-dec .dhero{min-height:78px}.op-dec .dht{font-size:2rem}.op-dec .dhk>b{font-size:1.75rem}.op-dec .dhl{padding-top:8px;padding-bottom:8px}.opgx>b{font-size:1.35rem}.optc b{font-size:1.25rem}
  .opb>header{min-height:38px;padding-top:5px;padding-bottom:5px}.opcard{padding:6px 10px}.opaut{padding:3px 0}.opnote{display:none}.opty{min-height:56px;padding:2px 8px}.optc{flex-direction:row;align-items:baseline;gap:6px}.optc b{font-size:1.15rem}.optc small{font-size:.68rem}.opcarv{max-height:100%;min-height:0}.opty{grid-template-rows:minmax(0,1fr) minmax(0,1fr)}}
/* the Muretto header in two rows: title, state and actions; the views and the two choices (source, our car) */
.lvtop.lvok{display:flex;flex-wrap:wrap;align-items:center;column-gap:10px;row-gap:0;padding:8px 14px 0!important}
.lvtop.lvok>.lvhdr{display:contents}
.lvtop.lvok>.lvhdr>h2{order:1;margin:0}.lvtop.lvok #lvBadge{order:2}.lvtop.lvok #lvStat{order:3}.lvtop.lvok>.lvhdr>.sp{order:4;flex:1}.lvtop.lvok .lvbtns{order:5}
.lvtop.lvok::after{content:"";order:6;flex-basis:100%;height:6px}
.lvtop.lvok>.lvtabs{order:7;flex:1 1 0;min-width:0;border:0;overflow-x:auto;scrollbar-width:none}
#v-live .lvtop.lvok .lvsel{order:8;flex:0 1 230px!important;min-width:0!important;gap:0;font-size:0!important;margin:0}#v-live .lvtop.lvok .lvsel select{font-size:.88rem!important;height:34px}
.lvtop.lvok>:is(#lvHelp,#lvSess,#lvStrip){order:9;flex:1 0 100%}
.lvtop.lvok .lvbtns .btn,.lvtop.lvok .lvbtns summary.btn{height:32px;padding:0 12px;font-size:.88rem}
@media (max-width:1500px){#v-live .lvtop.lvok .lvsel{flex-basis:180px!important}#v-live .lvtop.lvok .lvtabs button{padding-left:10px!important;padding-right:10px!important}}
`;document.head.append(st);})();
