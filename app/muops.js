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
// fuel effect and tyre degradation come from the archive (calib.js) until the engineer writes their own
const OPS_AUTO=['fuelK','deg'],OPS_CAL={k:'',v:null};
const opsOwn=(u,k)=>Number.isFinite(u[k])&&(u.own?u.own.includes(k):u[k]!==ST_DEF[k]);
function opsAuto(){const v=LIVE.focus,k=[v,LIVE.sc?.i?.trk,LIVE.scAt&&Math.floor(LIVE.scAt/3e4),CAL.at,!!CAL.runs].join('|');if(OPS_CAL.k===k)return OPS_CAL.v;
  const r=LIVE.sc?liveRows(LIVE.sc).find(z=>z.veh===v):null,c=calOf(v,LIVE.sc?.i?.trk,r?.best>20?r.best:NaN);OPS_CAL.k=k;return OPS_CAL.v={fuelK:c.fuel.v,deg:c.deg.ok?+c.deg.v.toFixed(3):0,c};}
const opsCfg=()=>{const u=LS.get('st:cfg',{})||{},o=Object.assign({},ST_DEF,u),a=opsAuto();OPS_AUTO.forEach(k=>{if(!opsOwn(u,k))o[k]=a[k];});o.degSrc=opsOwn(u,'deg')?'s':a.c.deg.ok?'a':'';delete o.own;return o;};
const opsDrvCfg=()=>Object.assign({min:0,max:0,stint:0},LS.get('st:drv',{}));
const opsPlanKey=()=>'st:plan:'+(LIVE.sc?.i?.trk||'');
const opsSet=(id,h)=>{const e=$('#'+id);if(!e)return null;if(OPS.h[id]!==h){e.innerHTML=h;OPS.h[id]=h;}return e;};
const opsSg=(v,d=1)=>Number.isFinite(v)?(v>0?'+':v<0?'−':'')+numIt(Math.abs(v),d):'—';
// pace on the last n laps run (out: lap 1, laps in or out of the box, laps 10% slower than the median: a spin, an off)
function opsPace(veh,n){const L=fLaps(veh).filter(l=>l[0]>1&&!l[3]&&l[1]>0).slice(-n).map(l=>l[1]);if(L.length<Math.min(n,3))return NaN;const m=med_(L);return avg_(L.filter(x=>x<=m*1.1));}

function lvOps(x){const host=$('#lvOps');if(!host)return;
  if(!host.dataset.ok){host.dataset.ok=1;OPS.h={};
    // Classifica, Rivali, Eventi and Piloti share the first column on narrow screens (tabs in their headers); a fourth column holds them from 1600 px
    const ctl=`<details class="menu opctl"><summary class="opcb" title="${esc(tr('Pannello: espandi, stacca, nascondi'))}" aria-label="${esc(tr('Azioni del pannello'))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01"/></svg></summary><div class="menu-list">${[['max','Espandi (Esc per tornare)'],['undock','Stacca dal gruppo'],['hide','Nascondi il pannello']].map(([k,t])=>`<button type="button" class="btn sm" data-pact="${k}">${tr(t)}</button>`).join('')}</div></details>`;
    const hd=(id,title,mid='')=>`<header><span class="optabs" role="tablist"></span><h3 class="opt1">${tr(title)}</h3>${mid}${ctl}</header>`;const grip='<i class="opgrip" title="'+esc(tr('Trascina per ridimensionare'))+'"></i>';
    host.innerHTML=`<div class="op-dec" id="opDec"></div>
    <section class="opb op-lb" data-pid="lb">${hd('lb','Classifica',`<span class="muted small" id="opLbC"></span><span class="sp"></span><button type="button" class="btn sm opscope" id="opScope" title="${esc(tr('Classifica della nostra classe o assoluta'))}"></button>
      <details class="menu opcols"><summary class="btn sm opicon" title="${esc(tr('Colonne'))}" aria-label="${esc(tr('Colonne'))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v14H4zM9.3 5v14M14.7 5v14"/></svg></summary><div class="menu-list" id="opColsL"></div></details>`)}<div class="opsc" id="opLb"></div><footer class="opme" id="opMe"></footer>${grip}</section>
    <section class="opb op-trf" data-pid="trf">${hd('trf','Traffico',`<span class="muted small" id="opTrfN"></span><span class="sp"></span><span class="seg ophz" id="opTrfH">${[30,60,90].map(h=>`<button type="button" data-hz="${h}">${h} s</button>`).join('')}</span>`)}<div class="opsc" id="opTrfL"></div>${grip}</section>
    <section class="opb op-riv" data-pid="riv">${hd('riv','Rivali',`<span class="muted small">${tr('☆ in classifica per scegliere i rivali')}</span><span class="sp"></span>`)}<div class="opsc" id="opRiv"></div>${grip}</section>
    <section class="opb op-ev" data-pid="ev">${hd('ev','Eventi','<span class="sp"></span>')}<div class="opsc" id="opEv"></div>${grip}</section>
    <section class="opb op-drv" data-pid="drv">${hd('drv','Piloti','<span class="sp"></span>')}<div class="opsc" id="opDrv"></div>${grip}</section>
    <section class="opb op-map" data-pid="map">${hd('map','Posizioni in pista','<span id="opTrf" class="optrf"></span><span id="opMapF" class="opchips"></span>')}<canvas id="opMap"></canvas><div class="opgap" id="opGap"></div><div id="opWx"></div><h3 id="opWxT" hidden></h3>${grip}</section>
    <section class="opb op-aut" data-pid="aut">${hd('aut','Autonomia','<span class="sp"></span><span id="opBox"></span>')}<div id="opCar"></div><header class="opsub"><h3>${tr('Gomme')}</h3><span class="sp"></span><span class="muted small" id="opTyT"></span></header><div id="opTy" class="opty"></div>${grip}</section>
    <section class="opb op-str" data-pid="str">${hd('str','Piani di sosta','<span class="sp"></span><span class="muted small" id="opLoss"></span><button type="button" class="btn sm" id="opSetB">'+tr('Impostazioni')+'</button>')}<div class="opsc" id="opStr"></div>${grip}</section>
    <section class="opb op-stp" data-pid="stp">${hd('stp','Confronto soste','<span class="muted small" id="opStpN"></span><span class="sp"></span>')}<div class="opsc" id="opStp"></div>${grip}</section>
    <section class="opb op-res" data-pid="res">${hd('res','Risorse','<span class="muted small" id="opResN"></span><span class="sp"></span>')}<div class="opsc" id="opRes"></div>${grip}</section>
    <section class="opb op-fin" data-pid="fin">${hd('fin','Arrivo','<span class="muted small" id="opFinN"></span><span class="sp"></span>')}<div class="opsc" id="opFin"></div>${grip}</section>
    <section class="opb op-dur" data-pid="dur">${hd('dur','Durata gomme','<span class="muted small" id="opDurN"></span><span class="sp"></span>')}<div class="opsc" id="opDur"></div>${grip}</section>
    <section class="opb op-gir" data-pid="gir">${hd('gir','Giri e stint','<span class="muted small" id="opGirN"></span><span class="sp"></span>')}<div class="opsc" id="opGir"></div>${grip}</section>`;
    opsToolbar();
    $('#opScope').onclick=()=>{LS.set('ops:scope',LS.get('ops:scope','cls')==='cls'?'all':'cls');OPS.h={};renderLive(true);};
    $('#opSetB').onclick=opsSettings;
    host.addEventListener('click',e=>{const k=e.target.closest('[data-lock]');if(k){opsLock(k.dataset.lock);return;}if(e.target.closest('#opUnlock')){LS.set(opsPlanKey(),null);OPS.h={};renderLive(true);return;}
      const t=e.target.closest('[data-ptab]');if(t){const [i,j]=t.dataset.ptab.split(':').map(Number);if(OPS.lay[i]){OPS.lay[i].a=j;opsSaveLay(OPS.lay);}return;}
      const pa=e.target.closest('[data-pact]');if(pa){pa.closest('details')?.removeAttribute('open');opsPanelAct(pa.closest('section.opb')?.dataset.pid,pa.dataset.pact);return;}
      const hz=e.target.closest('[data-hz]');if(hz){LS.set('ops:trfh',+hz.dataset.hz);OPS.h.opTrfL='';renderLive(true);return;}
      const ss=e.target.closest('[data-stsel]');if(ss){LS.set('ops:stsel',ss.dataset.stsel);OPS.h.opStp='';renderLive(true);return;}
      const f=e.target.closest('[data-mcls]');if(f){const c=f.dataset.mcls;let L=LS.get('ops:mapcls',[]);L=L.includes(c)?L.filter(z=>z!==c):[...L,c];LS.set('ops:mapcls',L);OPS.h.opMapF='';renderLive(true);}});
    host.addEventListener('pointerdown',opsPtrDown);
    addEventListener('keydown',e=>{if(e.key==='Escape'&&OPS.max&&curView()==='live'){OPS.max='';opsApply();OPS.h={};renderLive(true);}});
    window.addEventListener('resize',()=>{if(curView()==='live'&&LS.get('live:sub','ops')==='ops'){opsFit();OPS.h={};renderLive(true);}});}
  opsFit();if(OPS.layW!==host.dataset.w||!OPS.lay)opsApply();
  const scope=LS.get('ops:scope','cls');const sb=$('#opScope');if(sb)sb.innerHTML=`${scope==='cls'?tr('Classe'):tr('Assoluta')} <span aria-hidden="true">⇄</span>`;
  const D=opsData(x);
  try{opsDecision(x,D);}catch(e){console.error(e);}
  try{opsBoard(x,D,scope);}catch(e){console.error(e);}
  try{opsMap(x,D);}catch(e){console.error(e);}
  try{opsCar(x,D);}catch(e){console.error(e);}
  try{opsStrategy(x,D);}catch(e){console.error(e);}
  try{opsDrivers(x,D);}catch(e){console.error(e);}
  try{opsRivals(x,D);}catch(e){console.error(e);}
  try{opsTrafficList(x,D);}catch(e){console.error(e);}
  try{opsStops(x,D);}catch(e){console.error(e);}
  try{opsRes(x,D);}catch(e){console.error(e);}
  for(const f of [opsEnd,opsLife,opsLaps])try{f(x,D);}catch(e){console.error(e);}
  try{opsWeather(x);}catch(e){console.error(e);}
  try{opsSet('opEv',lvEventList(x,'cls').slice(0,8).join('')||`<div class="muted small">${tr('Nessun evento per ora')}</div>`);}catch(e){console.error(e);}}
// race mode: the numbers of the desk, very big, read from what the desk has already drawn (null: the desk has no data)
function opsRace(){const H=id=>$('#'+id)?.innerHTML||'';if(!LIVE.sc||!H('opDec'))return null;const w=$('#wsCtx');
  const box=(k,t,h,s='')=>h?`<section class="rmb ${k}"><header><h3>${tr(t)}</h3><span class="muted">${s}</span></header>${h}</section>`:'';const gap=H('opGap');
  return {head:`<span class="delogo"></span>${['.w0','.wcar','.wlap'].map(q=>w?.querySelector(q)?.outerHTML||'').join('')}`,clock:w?.querySelector('.wtime b')?.textContent||'',
    body:`<div class="op-dec">${H('opDec')}</div><div class="rmrow">${gap?box('gap','Distacchi',`<div class="opgap">${gap}</div>`):''}${box('aut','Autonomia',H('opCar'),H('opBox'))}${box('ty','Gomme',`<div class="opty">${H('opTy')}</div>`,H('opTyT'))}</div>
      ${box('ev','Eventi',[...$$('#opEv>*')].slice(0,3).map(e=>e.outerHTML).join(''))}`};}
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
    const alt=OPS.alt;const sv=alt?.alts?.find(a=>a.id==='save'&&a.ok);if(sv&&sv.s>0&&sv.risk!=='alto'){const lpl=(S2.lim==='ve'?`${numIt(sv.s*S2.vpl*100,2)}% VE a giro`:`${numIt(sv.s*S2.fpl,2)} L a giro`).replace('.',',');
      out.save={v:sv.s,txt:lpl,why:`${tr('una sosta in meno')}: ${sv.n} ${tr('invece di')} ${sv.n+1}, ${tr('rischio')} ${tr(sv.risk)}`};}
    const rj=D.meC&&D.loss>0?stRejoin(D.cars,D.meC,D.loss,2):null;if(rj&&Number.isFinite(S2.left)&&S2.left<=4)out.rejoin=rj;
    // undercut: the class car right behind, within 3 s, whose own stint pattern says it stops before us
    const cl=D.cars.filter(z=>z.cls===me.cls).sort((a,b)=>a.g-b.g);const i=cl.findIndex(z=>z.veh===me.veh);const bh=cl[i+1];
    if(bh&&bh.g-D.meC.g<3){const rs=stRivalStop(fCar(bh.veh)?.pits||[],bh.laps);const ourIn=Number.isFinite(S2.left)?Math.floor(S2.left):NaN;
      if(rs.ok&&rs.conf!=='bassa'&&Number.isFinite(ourIn)&&rs.in>=0&&rs.in<ourIn)out.undercut=`${bh.drv} ${tr('dietro di')} ${numIt(bh.g-D.meC.g,1)} s, ${tr('sosta prevista tra')} ${rs.in} ${tr('giri')} (${tr('affidabilità')} ${tr(rs.conf)})`;}
    const ap=D.meC?stApproach(D.cars,D.meC,D.paceOf,3,D.L)[0]:null;if(ap)out.approach={txt:tr('Auto più veloce in arrivo'),why:`${ap.r.cls} · ${ap.r.drv} ${tr('ti raggiunge tra')} ${tr(stLapsTxt(ap.laps))} (${fx(ap.gap,1)} s ${tr('dietro in pista')})`};
    // SC/FCY: box now only if a stop is needed anyway and stopping now does not add one (the lane costs less under neutralisation)
    const scb=opsScBox(x,D);if(scb)out.extra.push(scb);out.extra.push(...opsEndWarn(x,D));}
  const dIn=opsDriverIn(x);if(Number.isFinite(dIn.min)){out.driverIn=dIn.min;out.driverWhy=dIn.why;}
  if(c){(c.w||[]).forEach((w,i)=>{if(w.flat)out.extra.push({k:'dmg',txt:tr('Foratura')+' '+tr(WN[i]).toLowerCase(),why:tr('rientra ai box'),lvl:'bad'});});
    if(c.pen>0)out.extra.push({k:'pen',txt:tr('Penalità da scontare'),why:`${c.pen} ${tr('in sospeso')}`,lvl:'warn'});
    if(c.tl>0&&c.tlPen>0&&c.tl>=c.tlPen-1)out.extra.push({k:'pen',txt:tr('Limiti di pista: sei al limite'),why:`${c.tl}/${c.tlPen}: ${tr('il prossimo è penalità')}`,lvl:'warn'});}
  // nothing urgent: the next strategic step is the title of the band
  const plan=LS.get(opsPlanKey(),null);const nx=kind==='race'&&me&&D.enough&&Number.isFinite(S2.lastLap)?S2.lastLap:NaN;
  const pc=plan&&kind==='race'&&me&&D.enough?stPlanCheck(plan,{lap:me.laps,nextPit:nx,left:S2.left,need:D.need}):null;const lim=S2?.lim==='ve'?tr('limite: energia'):tr('limite: carburante');
  // a locked plan that the range no longer reaches is the decision, not a note under it
  if(pc?.late)out.extra.push({k:'box',txt:`${tr('Box entro il giro')} ${nx}`,why:`${tr('il piano')} ${tr(plan.label)} ${tr('diceva giro')} ${pc.next.lap}: ${tr(pc.txt)}`,lvl:nx-me.laps<=1?'bad':'warn'});
  const L=stDecide(out);
  const reach=kind==='race'&&me&&D.enough&&Number.isFinite(D.need)&&Number.isFinite(S2.left)&&S2.left>=D.need;
  const top=L[0];const rest=L.slice(1);const H={kpi:opsKpi(x,D,pc)};
  // the other alarms by urgency (urgent, attention, to evaluate), two names each; and the alternative to the decision
  const grp=[['bad','Urgenti'],['warn','Attenzione'],['info','Da valutare']].map(([l,n])=>{const g=rest.filter(o=>(o.lvl==='ok'?'info':o.lvl)===l);return g.length?`<span class="dhg ${l}"><em>${tr(n)} ${g.length}</em> ${g.slice(0,2).map(o=>esc(o.txt)).join(' · ')}${g.length>2?' …':''}</span>`:'';}).filter(Boolean).join(' ');
  const alt=opsAltTxt(x,D,top);
  if(top){H.lvl=top.lvl;H.eb=`${tr(top.lvl==='bad'?'Decisione urgente':top.lvl==='warn'?'Attenzione':'Da valutare')}${rest.length?` · +${rest.length} ${tr(rest.length===1?'avviso':'avvisi')}`:''}`;
    H.t=esc(top.txt);H.sub=esc(top.why||'')+(alt?` · <span class="dhalt">${alt}</span>`:'')+(grp?`<br>${grp}`:'');}
  else if(reach){H.lvl='ok';H.eb=`${tr('Nessuna sosta necessaria')}${pc?.notNeeded?` · ${tr('piano')} ${esc(tr(plan.label))}`:''}`;H.t=tr('Arrivi alla bandiera');
    H.sub=`${tr('margine')} ${fx(S2.left-D.need,1).replace('.',',')} ${tr('giri')} · ${lim}${pc?.notNeeded?` · ${tr('la sosta del giro')} ${pc.next.lap} ${tr('non serve più')}`:''}`;}
  else if(pc?.next){H.lvl='ok';H.eb=`${tr('Piano')} ${esc(tr(plan.label))} · ${tr('tra')} ${pc.next.lap-me.laps} ${tr('giri')}`;H.t=`${tr('Box al giro')} ${pc.next.lap}`;H.sub=esc(tr(pc.txt||''));}
  else if(Number.isFinite(nx)){H.lvl='ok';H.eb=`${tr('Nessuna decisione urgente')} · ${tr('tra')} ${Math.max(0,nx-me.laps)} ${tr('giri')}`;H.t=`${tr('Box entro il giro')} ${nx}`;H.sub=lim;}
  else{H.lvl='ok';H.eb=kind==='race'&&me?tr('Nessuna decisione urgente'):`${tr('Muretto')} · ${esc(tr(SESN(x.I?.ses)))}`;H.t=kind==='race'&&me?tr('In attesa dei consumi'):tr('Nessuna decisione urgente');
    H.sub=kind==='race'&&me?`${tr('servono 3 giri senza soste per le previsioni')} (${tr('ora')} ${S2?.n||0})`:me?'':tr('in attesa dei dati della gara');}
  if(!top&&alt)H.sub=(H.sub?H.sub+' · ':'')+`<span class="dhalt">${alt}</span>`;
  opsSet('opDec',deHero(H));}
// the alternative: the best stop option other than the one the decision implies, or the second plan by time
function opsAltTxt(x,D,top){if(x.kind!=='race'||!x.me)return '';const O=(opsStopOpts(x,D)||[]).filter(o=>o.ok);const fs=v=>fx(v,1).replace('.',',');
  if(O.length>1&&top&&(top.k==='box'||top.k==='fuel')){const b=O.find(o=>o.best)||O[0];const o2=O.filter(o=>o!==b&&o.k!==b.k).sort((a,c)=>a.pic-c.pic||a.total-c.total)[0];
    if(o2)return `${tr('Alternativa')}: ${esc(opsStopTxt(o2))}, P${o2.pic}, ${fs(o2.total)} s`;}
  const A=(OPS.alt?.alts||[]).filter(a=>a.ok).sort((a,c)=>(a.dt||0)-(c.dt||0));if(A.length>1)return `${tr('Alternativa')}: ${tr('piano')} ${esc(tr(OPS_PLAN_S[A[1].id]||A[1].label))} +${fs(A[1].dt)} s`;return '';}
// the key numbers beside the decision: position, fuel or energy margin, where we rejoin after a stop, laps to the flag
function opsKpi(x,D,pc){const {kind,me,S2,rows,I}=x;const fxc=(v,d)=>fx(v,d).replace('.',',');if(!me)return [{l:tr('Posizione'),v:'—'}];
  const ncl=rows.filter(r=>r.cls===me.cls).length;const K=[{l:tr('Posizione'),v:`P${me.pic}`,u:`/ ${ncl}`,s:`P${me.pos} ${tr('assoluta')} · ${esc(me.cls)}`}];
  if(kind!=='race'){K.push({l:tr('Miglior giro'),v:fmtLap(me.best)},{l:tr('Ultimo'),v:fmtLap(me.last)},{l:tr('Tempo rimasto'),v:hms(I.rem)});return K;}
  const left=D.enough&&Number.isFinite(S2.left)?S2.left:NaN;const lim=S2?.lim==='ve'?tr('limite: energia'):tr('limite: carburante');
  if(pc?.next&&!pc.notNeeded&&Number.isFinite(left)){const m=left-(pc.next.lap-me.laps);K.push({l:tr('Margine al box'),v:fxc(m,2),u:tr('giri'),s:`${tr('sosta al giro')} ${pc.next.lap} · ${lim}`,cls:m<0?'bad':m<0.5?'warn':''});}
  else{const reach=Number.isFinite(left)&&Number.isFinite(D.need)&&left>=D.need;
    K.push({l:tr('Autonomia'),v:Number.isFinite(left)?fxc(left,1):'—',u:Number.isFinite(left)?tr('giri'):'',s:Number.isFinite(left)?(reach?`${tr('ne servono')} ${fxc(D.need,1)} · ${lim}`:lim):tr('consumo non ancora misurato'),cls:reach?(left-D.need<0.3?'warn':''):left<2.2?'bad':''});}
  const rj=D.meC&&D.loss>0?stRejoin(D.cars,D.meC,D.loss,2):null;
  K.push({l:tr('Rientro stimato'),v:rj?`P${rj.pic}`:'—',u:rj?tr('di classe'):'',s:rj?(rj.ahead?`${tr('dietro a')} ${esc(rj.ahead.r.drv)} (${numIt(Math.abs(rj.ahead.dg),1)} s)`:tr('in testa alla classe')):tr('sosta non ancora misurata'),title:tr('Posizione di classe se ti fermi ora, con la perdita ai box misurata')});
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
      gap:`<td>${i===0?'—':kind!=='race'?(r.best>0&&L[0].best>0?'+'+numIt(r.best-L[0].best,3):'—'):lb>0?`+${lb} ${tr('g')}`:'+'+numIt(g-g0,1)}</td>`,
      int:`<td>${i===0||kind!=='race'?'—':li>0?`+${li} ${tr('g')}`:'+'+numIt(int,1)}</td>`,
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
  liveMapPaint($('#opMap'),sc,names,{cls:sel.length?sel:null,riv:liveRivals(),over:opsMapOver(x,D)});
  opsTraffic(x);opsGaps(x,D);}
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
const OPS_BAT='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8h16v9H3zM19 11h2v3h-2M7 12.5h4M9 10.5v4"/></svg>';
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
    +`<div class="opflag"><span title="${esc(tr('Consumo per giro misurato'))}">${S2&&S2.fpl>0?`${fxc(S2.fpl,2)} L/${tr('g')}${S2.vpl>0?` · ${fxc(S2.vpl*100,2)}%/${tr('g')}`:''}`:tr('consumo non ancora misurato')}</span>${c&&c.bat>0?` · <span title="${esc(tr('Batteria ibrida: dettagli in Risorse'))}">${OPS_BAT}${fxc(c.bat*100,0)}%</span>`:''} · ${kind==='race'?`${tr('Alla bandiera')} <b>${Number.isFinite(D.fl)?'≈ '+D.fl+' '+tr('giri'):'—'}</b>${Number.isFinite(D.stops)?` · ${D.stops?`${D.stops} ${D.stops===1?tr('sosta'):tr('soste')} ${tr('ancora')}`:tr('nessuna sosta')}`:''}`:`${tr('Tempo rimasto')} <b>${hms(I.rem)}</b>`}</div>`);
  // Gomme: the car seen from above with temperature (centre of the tread) and pressure at each corner
  opsSet('opTyT',`${esc([...new Set([me?.cf,me?.cr].filter(Boolean))].map(k=>tr(COMP_N[k]||k)).join(' / ')||'')}${cs?` · ${cs.stintLaps} ${tr('giri')}`:''}`);
  const W=c&&c.w&&c.w.length===4?c.w:null;
  const corner=i=>{const w=W[i];const t=Array.isArray(w.i)&&w.i.length?w.i[1]:w.c;return `<div class="optc t${i}${w.flat?' bad':''}" title="${esc(tr(WN[i]))}"><b style="color:${tHeat(t)}">${fx(t,0)}°</b><small>${w.flat?`<span class="neg">${tr('forata')}</span>`:fx(w.p,0)+' kPa'}</small></div>`;};
  opsSet('opTy',W?`${[0,1].map(corner).join('')}${carTopSVG({cls:'opcarv',model:carTopModel(c?.car||me?.veh,me?.cls),wheelFill:k=>{const w=W[['FL','FR','RL','RR'].indexOf(k)];return w?Array.isArray(w.i)&&w.i.length===3?w.i.map(tHeat):tHeat(w.c):null;}})}${[2,3].map(corner).join('')}`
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
  const b=stScBox(cfg,st);return b?{k:'box',txt:tr('BOX ORA: SOSTA SOTTO NEUTRALIZZAZIONE'),why:`${tr('le soste restano')} ${b.n0}; ${tr('corsia box più corta di circa')} ${numIt(b.gain)} s ${tr('rispetto al verde')}`,lvl:'warn'}:null;}
function opsStrategy(x,D){const {kind,me,S2,I}=x;
  if(kind!=='race'){opsSet('opStr',`<div class="muted small">${tr('La strategia si calcola in gara.')}</div>`);opsSet('opLoss','');return;}
  const {cfg,auto}=opsCfgLive(x);const st=opsStInput(x,D);
  if(!st){opsSet('opStr',`<div class="muted small">${!me?tr('Nessuna auto seguita.'):!D.enough?`${tr('Servono almeno 3 giri senza soste per misurare i consumi')} (${tr('ora')} ${S2?.n||0}).`:tr('Giri alla bandiera non ancora noti.')}</div>`);return;}
  const A=opsAlts(cfg,st);const plan=LS.get(opsPlanKey(),null);
  if(!A.ok){opsSet('opStr',`<div class="muted small">${esc((A.why||[]).map(w=>tr(w)).join(' · '))}</div>`);return;}
  const notes=[...auto];if(!(cfg.deg>0))notes.push(tr('degrado gomme non impostato: i doppi stint non costano tempo'));
  const degT=cfg.degSrc==='a'?` · ${tr('gomme')} ${fxc(cfg.deg,3)} s/${tr('giro')} (${tr('dal tuo archivio')}, ${opsAuto().c.deg.n} ${tr('giri')})`:'';
  const unit=st.vpl>0&&S2.lim==='ve'?'ve':'fuel';const fxc=(v,d)=>fx(v,d).replace('.',',');
  // one card per plan: letter, name, first stop lap; stops and tyre sets, saving, risk; time against the fastest plan
  const card=(a,n)=>{const L=String.fromCharCode(65+n);const lk=plan&&plan.id===a.id;const st0=a.ok&&a.stops?.length?me.laps+a.stops[0].lap:NaN;
    const save=a.s>0?`${tr('risparmia')} ${Math.round(a.s*100)}% ${unit==='ve'?'VE':tr('carburante')}`:tr('passo gara');
    return a.ok?`<button type="button" class="opcard${a.best?' best':''}${lk?' locked':''}" data-lock="${a.id}" aria-pressed="${lk}" title="${esc(tr(a.label)+' · '+a.n+' '+(a.n===1?tr('sosta'):tr('soste'))+' · '+a.tyres+' '+tr('treni di gomme')+' · '+save+' ('+(unit==='ve'?fx(st.vpl*(1-a.s)*100,2)+'% VE/'+tr('giro'):fx(st.fpl*(1-a.s),2)+' L/'+tr('giro'))+') · '+(lk?tr('Piano bloccato: clic per sbloccare'):tr('Clic per bloccare questo piano')))}">
        <span class="opcl">${L}</span><b class="opcn">${esc(tr(OPS_PLAN_S[a.id]||a.label))}</b><i class="oprk r-${a.risk}" title="${esc(tr('rischio')+' '+tr(a.risk))}"></i>
        <span class="opc2"><small><b>${Number.isFinite(st0)?'G'+st0:tr('nessuna sosta')}</b> · ${a.n} ${a.n===1?tr('sosta'):tr('soste')}</small><b class="opct${a.best?' good':''}">${a.best?tr('Più veloce'):'+'+fxc(a.dt,1)+' s'}</b></span></button>`
      :`<div class="opcard off" title="${esc(tr(a.label))}"><span class="opcl">${L}</span><b class="opcn">${esc(tr(OPS_PLAN_S[a.id]||a.label))}</b><small>${esc((a.why||[]).map(w=>tr(w)).join(' · '))}</small></div>`;};
  const pc=plan?stPlanCheck(plan,{lap:me.laps,nextPit:S2.lastLap,left:S2.left,need:D.need}):null;
  const note=`${tr('Bandiera')}: ${st.laps} ${tr('giri')} ${tr('(dal passo del leader)')} · ${tr('corsia box')} ${cfg.pitLane} s + ${tr('servizi')} · ${cfg.simult?tr('servizi in contemporanea'):tr('servizi in sequenza')}${degT}${notes.length?' · '+notes.join(' · '):''}`;
  opsSet('opLoss',`<span title="${esc(note)}">`+(Number.isFinite(D.loss)?`${tr('Perdita ai box stimata')} <b>${fxc(D.loss,1)} s</b>`:`${tr('Corsia box')} <b>${cfg.pitLane} s</b> + ${tr('servizi')}`)+(notes.length?' <b class="warnc">⚠</b>':'')+'</span>');
  opsSet('opStr',`<div class="opcards">${A.alts.map(card).join('')}</div>
    ${plan?(()=>{const up=plan.stops.filter(s=>s.lap>=me.laps);const all=plan.stops.map(s=>`${tr('giro')} ${s.lap}${s.tyres?' '+tr('gomme'):''}${s.addF>0?' +'+Math.round(s.addF)+' L':''}`).join(' · ');
      return `<div class="opplan" title="${esc(tr('Piano bloccato')+': '+tr(plan.label)+' · '+(all||tr('nessuna sosta')))}"><b>${tr('Piano')}: ${esc(tr(OPS_PLAN_S[plan.id]||plan.label))}</b><span class="oppl">${up.length?up.slice(0,3).map(s=>`G${s.lap}${s.tyres?' ●':''}`).join(' · ')+(up.length>3?` · +${up.length-3}`:''):tr('nessuna sosta da fare')}</span>
      ${pc?`<small class="${pc.late?'neg':''}">${esc(tr(pc.txt||''))}</small>`:''}<button type="button" class="btn sm" id="opUnlock">${tr('Sblocca')}</button></div>`;})()
    :`<p class="opnote" title="${esc(tr('Clic su un piano per bloccarlo: il Muretto lo segue e avvisa se l\'autonomia non basta'))}">${tr('Bandiera')}: ${st.laps} ${tr('giri')} ${tr('(dal passo del leader)')} · ${tr('corsia box')} ${cfg.pitLane} s + ${tr('servizi')}${Number.isFinite(D.loss)?` (${tr('sosta misurata')} ≈ ${numIt(D.loss)} s)`:''} · ${cfg.simult?tr('servizi in contemporanea'):tr('servizi in sequenza')}${notes.length?' · '+esc(notes.join(' · ')):''}</p>`}`);}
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
  const c=opsCfg(),d=opsDrvCfg(),A=opsAuto();const autoT=k=>k==='fuelK'?`${tr('automatico')} ${numIt(A.fuelK,3)}: ${calFuelTxt(A.c)}`:A.c.deg.ok?`${tr('automatico')} ${numIt(A.deg,3)}: ${tr('misurato su')} ${A.c.deg.n} ${tr('giri del tuo archivio')}`:tr('0 = non impostato: nel tuo archivio non è misurabile per questa auto e pista');const num=(k,v,step)=>`<label class="f">${tr(ST_SET_L[k][0])}<input type="number" data-k="${k}" step="${step}" value="${k==='saveMax'?Math.round(v*100):v}"${OPS_AUTO.includes(k)?` data-auto="${A[k]}"`:''}>${OPS_AUTO.includes(k)?`<small class="muted">${autoT(k)}</small>`:''}</label>`;
  m.innerHTML=`<div class="mbox"><div class="panel-h"><h2>${tr('Impostazioni della strategia')}</h2><button class="btn" type="button" data-close>${tr('Chiudi')}</button></div>
    <div class="opset">${Object.keys(ST_SET_L).map(k=>num(k,c[k],k==='deg'||k==='fuelK'?0.001:k==='saveCost'||k==='marginLaps'?0.05:1)).join('')}
      <label class="chk"><input type="checkbox" data-k="simult"${c.simult?' checked':''}> ${tr('Rifornimento e gomme in contemporanea')}</label>
      <label class="f">${tr('Usura massima delle gomme (%)')}<input type="number" data-w="1" min="5" max="95" step="1" value="${opsWearMax()}"></label>
      <label class="f">${tr('Guida massima per pilota (min, 0 = nessuna)')}<input type="number" data-d="max" value="${d.max}"></label>
      <label class="f">${tr('Guida minima per pilota (min)')}<input type="number" data-d="min" value="${d.min}"></label>
      <label class="f">${tr('Stint massimo (min, 0 = nessuno)')}<input type="number" data-d="stint" value="${d.stint}"></label>
      <label class="f">${tr('Ordine dei piloti (nomi separati da virgola)')}<input type="text" data-o="1" value="${esc(LS.get('st:order',[]).join(', '))}"></label></div>
    <div class="row"><button class="btn primary" type="button" id="opSetOk">${tr('Salva')}</button><button class="btn" type="button" id="opSetRe">${tr('Valori predefiniti')}</button></div></div>`;
  openModal('#mOpsSet');
  m.querySelector('#opSetOk').onclick=()=>{const o={};m.querySelectorAll('[data-k]').forEach(i=>{const k=i.dataset.k;if(i.type==='checkbox')o[k]=i.checked;else{const v=parseFloat(i.value);if(Number.isFinite(v))o[k]=k==='saveMax'?v/100:v;}});
    o.own=OPS_AUTO.filter(k=>{const i=m.querySelector(`[data-k="${k}"]`),v=parseFloat(i?.value);return Number.isFinite(v)&&v!==+i.dataset.auto;});
    const dd={};m.querySelectorAll('[data-d]').forEach(i=>{const v=parseFloat(i.value);dd[i.dataset.d]=Number.isFinite(v)&&v>0?v:0;});
    const wm=parseFloat(m.querySelector('[data-w]').value);if(wm>=5&&wm<=95)LS.set('strategy',{...LS.get('strategy',{}),wearMax:wm});
    LS.set('st:cfg',o);LS.set('st:drv',dd);LS.set('st:order',m.querySelector('[data-o]').value.split(',').map(s=>s.trim()).filter(Boolean));OPS.altK='';OPS.h={};m.hidden=true;renderLive(true);toast(tr('Impostazioni salvate'));};
  m.querySelector('#opSetRe').onclick=()=>{LS.set('st:cfg',{});LS.set('st:drv',{});OPS.altK='';m.hidden=true;opsSettings();};}

// ---------- 6. drivers ----------
function opsDrivers(x,D){const {stt,c}=x;const L=(stt?.laps||[]);if(!L.length){opsSet('opDrv',`<div class="muted small">${tr('Nessun giro della nostra auto ancora.')}</div>`);return;}
  const cfg=opsDrvCfg();const Dr=stDrivers(L.map(l=>({drv:l.drv,t:l.t,clean:!l.pit&&!l.inv,fuel:l.fuel,ve:l.ve})),{min:cfg.min*60,max:cfg.max*60});const cur=c?.drv;
  const mm=s=>Number.isFinite(s)?`${Math.floor(s/60)}:${String(Math.round(s%60)).padStart(2,'0')}`:'—';const CP=opsCorr(stt);
  const cpT=CP.ok?`${tr('Passo corretto: a serbatoio vuoto e gomme nuove')} · ${tr('benzina')} ${numIt(CP.fk,3)} s/L · ${CP.degOk?`${tr('degrado misurato')} ${fx(CP.deg,3)} s/${tr('giro')}`:tr(CP.why)} · ${CP.n} ${tr('giri puliti')}`:tr(CP.why||'');
  opsSet('opDrv',`<table class="optab"><thead><tr><th class="l">${tr('Pilota')}</th><th>${tr('Giri')}</th><th>${tr('Guidato')}</th><th>${tr('Passo')}</th><th title="${esc(cpT)}">${tr('Corretto')}</th><th>${tr('Costanza')}</th><th>L/${tr('g')}</th><th>VE/${tr('g')}</th><th>${tr('Residuo')}</th></tr></thead><tbody>
    ${Dr.map(d=>`<tr class="${d.name===cur?'ours':''}"><td class="l">${esc(d.name)}${d.name===cur?` <small class="muted">${tr('in auto')}</small>`:''}</td><td>${d.laps}</td><td>${mm(d.time)}</td><td>${fmtLap(d.pace)}</td><td title="${esc(cpT)}">${CP.ok&&CP.drivers[d.name]?fmtLap(CP.drivers[d.name].pace):'—'}</td><td>${Number.isFinite(d.sd)?'±'+numIt(d.sd,2):'—'}</td>
      <td>${Number.isFinite(d.fpl)?numIt(d.fpl,2):'—'}</td><td>${Number.isFinite(d.vpl)?numIt(d.vpl*100,2)+'%':'—'}</td>
      <td class="${d.over?'neg':''}">${cfg.max>0?mm(Math.max(0,d.maxLeft)):'—'}${cfg.min>0&&d.minLeft>0?`<small class="warnc"> ${tr('min')} ${mm(d.minLeft)}</small>`:''}</td></tr>`).join('')}</tbody></table>`);}

// ---------- 7. traffic and rivals ----------
function opsRivals(x,D){const {me,kind,rows}=x;if(!me||kind!=='race'){opsSet('opRiv',`<div class="muted small">${tr('Rivali in gara, con la nostra auto in pista.')}</div>`);return;}
  let R=liveRivals().filter(v=>v!==me.veh&&rows.some(r=>r.veh===v));
  if(!R.length){const cl=rows.filter(r=>r.cls===me.cls).sort((a,b)=>a.pos-b.pos);const i=cl.indexOf(me);R=[cl[i-1],cl[i+1]].filter(Boolean).map(r=>r.veh);}
  const mp=D.cs?.pace5;const fs=(v,d)=>fx(v,d).replace('.',',');
  // clean pace: the last 5 laps without pits or off laps (carStats); the stop window from the rival's own stints;
  // data are old when the lap list stops two or more laps behind the car's lap count (team server or bridge late)
  const body=R.slice(0,6).map(v=>{const r=rows.find(z=>z.veh===v);const cs=carStats(r.veh,r);const gap=D.G(r)-D.G(me);const dp=cs.pace5-mp;
    const lastRec=cs.L.length?cs.L[cs.L.length-1][0]:0,old=r.laps-lastRec;const stale=old>=2||cs.L.length<3;
    const st=fLaps(r.veh).filter(l=>l[0]>(cs.lastPit?.lap||0)+1&&!l[3]&&l[1]>0).map(l=>l[1]);const dg=stDeg(st);const rs=stRivalStop(fCar(r.veh)?.pits||[],r.laps);
    const win=rs.ok?(rs.conf==='alta'?1:rs.conf==='media'?2:3):0;
    const meet=gap>0?stCatch(gap,mp,cs.pace5):gap<0?stCatch(-gap,cs.pace5,mp):NaN;
    return `<tr data-car="${esc(r.veh)}" class="${stale?'opold':''}"><td class="l">${esc(r.drv)} <small class="muted">P${r.pic}</small>${stale?`<small class="warnc" title="${esc(cs.L.length<3?tr('meno di 3 giri ricevuti'):`${tr('ultimo giro ricevuto')} ${old} ${tr('giri fa')}`)}">${tr('dati vecchi')}</small>`:''}</td>
      <td>${opsSg(gap,1)}${Number.isFinite(meet)&&meet<30?`<small class="muted"> ${gap>0?tr('lo prendi'):tr('ti prende')} ${tr('in')} ${Math.round(meet)} ${tr('g')}</small>`:''}</td>
      <td title="${esc(tr('Passo pulito: ultimi 5 giri senza soste né uscite'))}">${fmtLap(cs.pace5)}<small class="${dp<0?'neg':dp>0?'pos':'muted'}">${opsSg(dp,2)}</small></td>
      <td>${dg.ok?opsSg(dg.slope,2)+' s/g':`<small class="muted" title="${esc(tr(dg.why||''))}">${tr('non chiaro')}</small>`}</td>
      <td>${rs.ok?`${tr('giri')} ${Math.max(r.laps,rs.lap-win)}–${rs.lap+win} <small class="muted">${tr(rs.conf)}</small>`:`<small class="muted" title="${esc(tr(rs.why||''))}">—</small>`}</td></tr>`;}).join('');
  opsSet('opRiv',`<table class="optab"><thead><tr><th class="l">${tr('Rivale')}</th><th>${tr('Distacco')}</th><th>${tr('Passo pulito')}</th><th>${tr('Degrado')}</th><th title="${esc(tr('Giri in cui si fermerà, dai suoi stint'))}">${tr('Finestra sosta')}</th></tr></thead><tbody>${body}</tbody></table>`);}

// ---------- 8. weather and track ----------
function opsWeather(x){const {I}=x;const t=$('#opWxT');if(t)t.textContent=[I.trk||tr('Pista'),SESN(I.ses)].filter(Boolean).join(' · ');const n=LIVE.wx?.nodes||[];const nx=n.find((z,i)=>i>0&&(z.rain>1?z.rain:z.rain*100)>=40);
  const C=[['Aria',fx(I.air,1)+' °C','d2'],['Asfalto',fx(I.tt,1)+' °C','d2'],['Pioggia',Math.round((I.rain||0)*100)+'%'],['Bagnato',Math.round((I.wavg||0)*100)+'%'],['Grip',['verde','basso','medio','alto','gommata'][I.grip]||'—'],
    ['Previsione',n.length?(nx?`${tr('pioggia')} ${fx(nx.rain>1?nx.rain:nx.rain*100,0)}%`:tr('asciutto')):'—'],['Tempo',hms(I.rem),'d1'],...(I.yel>0?[['Bandiera',`<span class="neg">FCY ${FCY[I.yel]||''}</span>`]]:[])];
  opsSet('opWx',`<div class="opwx">${C.map(([l,v,d])=>`<span class="${d||''}">${tr(l)} <b>${v}</b></span>`).join('')}</div>`);}

// ---------- 9. the dock (2.33): profiles, cells with tabs, move, resize, expand, hide, lock, restore ----------
const OPS_PANELS={lb:'Classifica',trf:'Traffico',riv:'Rivali',ev:'Eventi',drv:'Piloti',map:'Posizioni in pista',aut:'Autonomia',str:'Piani di sosta',stp:'Confronto soste',res:'Risorse',fin:'Arrivo',dur:'Durata gomme',gir:'Giri e stint'};
const OPS_PROFS=[['re','Race Engineer'],['pe','Performance Engineer'],['dc','Driver Coach'],['se','Setup Engineer']];
// each profile tiles 12 columns × 6 rows exactly (n = up to 1600 px, w = wider); cell = {p: panels (tabs), a: open tab, w, h}
const OPS_DEF={re:{n:[{p:['lb','trf','riv'],w:4,h:6},{p:['map'],w:4,h:4},{p:['aut'],w:4,h:4},{p:['str','stp','res','fin','dur','gir','drv','ev'],w:8,h:2}],
    w:[{p:['lb'],w:3,h:6},{p:['map'],w:3,h:4},{p:['aut'],w:3,h:4},{p:['trf','riv'],w:3,h:2},{p:['ev'],w:3,h:2},{p:['str','stp','res','fin','dur','gir'],w:6,h:2},{p:['drv'],w:3,h:2}]},
  pe:{n:[{p:['res','aut'],w:4,h:6},{p:['gir','drv','dur'],w:4,h:3},{p:['riv'],w:4,h:3},{p:['map','trf'],w:4,h:3},{p:['lb','ev'],w:4,h:3}],
    w:[{p:['res'],w:3,h:6},{p:['aut'],w:3,h:6},{p:['gir','drv'],w:3,h:3},{p:['dur','riv'],w:3,h:3},{p:['map','trf'],w:3,h:3},{p:['lb','ev'],w:3,h:3}]},
  dc:{n:[{p:['trf'],w:4,h:6},{p:['map'],w:5,h:4},{p:['gir','drv','riv'],w:3,h:6},{p:['ev','lb'],w:5,h:2}]},
  se:{n:[{p:['aut'],w:5,h:6},{p:['dur','gir','drv'],w:7,h:3},{p:['riv','res'],w:4,h:3},{p:['ev','map'],w:3,h:3}]}};
const opsProf=()=>{const p=LS.get('ops:prof','re');return OPS_DEF[p]?p:'re';};
function opsLay(){const pr=opsProf(),own=LS.get('ops:lay:'+pr,null),w=$('#lvOps')?.dataset.w||'n',d=OPS_DEF[pr];
  const C=JSON.parse(JSON.stringify(Array.isArray(own)&&own.length?own:(d[w]||d.n)));
  // the open tab of the first column before 2.33 (LS 'ops:tab') still opens first in the Race Engineer default
  if(!own&&pr==='re'){const t=LS.get('ops:tab','');C.forEach(c=>{const j=c.p.indexOf(t);if(j>=0)c.a=j;});}return C;}
function opsApply(){const host=$('#lvOps');if(!host)return;const seen=new Set();
  OPS.lay=opsLay().map(c=>({...c,p:c.p.filter(id=>OPS_PANELS[id]&&!seen.has(id)&&seen.add(id)),w:Math.max(2,Math.min(12,c.w|0)),h:Math.max(1,Math.min(6,c.h|0))})).filter(c=>c.p.length);
  OPS.layW=host.dataset.w;const lock=!!LS.get('ops:lock',false);host.dataset.dlock=lock?'1':'';
  host.querySelectorAll('section.opb[data-pid]').forEach(el=>{el.hidden=true;el.classList.remove('opx','optab1');});
  OPS.lay.forEach((c,i)=>{c.a=Math.max(0,Math.min(c.a|0,c.p.length-1));const el=host.querySelector(`section[data-pid="${c.p[c.a]}"]`);if(!el)return;
    el.hidden=false;el.style.gridColumn=`span ${c.w}`;el.style.gridRow=`span ${c.h}`;el.style.order=i+1;el.classList.toggle('optab1',c.p.length>1);
    el.querySelector('.optabs').innerHTML=c.p.map((q,j)=>`<button type="button" role="tab" data-ptab="${i}:${j}" aria-selected="${j===c.a}">${tr(OPS_PANELS[q])}</button>`).join('');});
  if(OPS.max){const el=host.querySelector(`section[data-pid="${OPS.max}"]`);if(el&&!el.hidden)el.classList.add('opx');else OPS.max='';}
  opsToolbar();}
function opsSaveLay(C){LS.set('ops:lay:'+opsProf(),C.filter(c=>c.p.length));opsApply();OPS.h={};renderLive(true);}
function opsPanelAct(id,act){if(!id)return;const C=OPS.lay;const i=C.findIndex(c=>c.p.includes(id));if(i<0)return;const c=C[i];
  if(act==='max'){OPS.max=OPS.max===id?'':id;opsApply();OPS.h={};renderLive(true);return;}
  if(LS.get('ops:lock',false))return;
  if(act==='hide'){c.p=c.p.filter(q=>q!==id);c.a=0;if(OPS.max===id)OPS.max='';}
  // out of the group: the cell splits in height, the panel takes the lower part
  if(act==='undock'&&c.p.length>1){c.p=c.p.filter(q=>q!==id);c.a=0;const h2=Math.max(1,Math.floor(c.h/2));c.h=Math.max(1,c.h-h2);C.splice(i+1,0,{p:[id],a:0,w:c.w,h:h2});}
  opsSaveLay(C);}
// a hidden panel comes back as a tab of the first cell, so the tiling stays whole
function opsShow(id){const C=OPS.lay;if(C.some(c=>c.p.includes(id)))return;if(C.length){C[0].p.push(id);C[0].a=C[0].p.length-1;}else C.push({p:[id],a:0,w:12,h:6});opsSaveLay(C);}
// drag a header onto another panel: on its header = join its tabs; on its body = the two cells swap contents (sizes stay,
// the tiling stays whole). The grip at the bottom right resizes the cell in grid units.
function opsPtrDown(e){const host=$('#lvOps');if(!host||LS.get('ops:lock',false)||e.button!==0)return;const grip=e.target.closest('.opgrip');const hd=e.target.closest('section.opb>header');
  const ptab=e.target.closest('[data-ptab]');if(!grip&&!ptab&&(!hd||e.target.closest('button,select,input,summary,details,a,.opchip')))return;const el=e.target.closest('section.opb');if(!el||el.classList.contains('opx'))return;
  const pt=ptab?ptab.dataset.ptab.split(':').map(Number):null;const id=pt&&OPS.lay[pt[0]]?OPS.lay[pt[0]].p[pt[1]]:el.dataset.pid,ci=OPS.lay.findIndex(c=>c.p.includes(id));if(ci<0)return;const c=OPS.lay[ci],x0=e.clientX,y0=e.clientY;let on=false,tg=null,head=false;
  const cs=getComputedStyle(host),gap=parseFloat(cs.columnGap)||10,cw=(host.clientWidth-11*gap)/12,dec=$('#opDec'),rh=(host.clientHeight-(dec?dec.offsetHeight:0)-6*gap)/6;
  const clear=()=>host.querySelectorAll('.opdrop,.opdrop-h').forEach(z=>z.classList.remove('opdrop','opdrop-h'));
  const mv=ev=>{const dx=ev.clientX-x0,dy=ev.clientY-y0;if(!on&&Math.hypot(dx,dy)<6)return;if(!on){on=true;host.classList.add('opdrag');el.classList.add('opmov');}
    if(grip){el.style.gridColumn=`span ${Math.max(2,Math.min(12,Math.round(c.w+dx/(cw+gap))))}`;el.style.gridRow=`span ${Math.max(1,Math.min(6,Math.round(c.h+dy/(rh+gap))))}`;return;}
    clear();const o=document.elementFromPoint(ev.clientX,ev.clientY)?.closest('section.opb[data-pid]');tg=o&&o!==el&&!o.hidden?o:null;head=!!(tg&&ev.target&&document.elementFromPoint(ev.clientX,ev.clientY)?.closest('section.opb>header'));
    if(tg)tg.classList.add('opdrop',head?'opdrop-h':'x');};
  const up=ev=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);host.classList.remove('opdrag');el.classList.remove('opmov');clear();if(!on)return;
    const C=OPS.lay;if(grip){c.w=Math.max(2,Math.min(12,Math.round(c.w+(ev.clientX-x0)/(cw+gap))));c.h=Math.max(1,Math.min(6,Math.round(c.h+(ev.clientY-y0)/(rh+gap))));opsSaveLay(C);return;}
    if(!tg)return;const ti=C.findIndex(z=>z.p.includes(tg.dataset.pid));if(ti<0||ti===ci)return;
    if(head){c.p=c.p.filter(q=>q!==id);c.a=0;C[ti].p.push(id);C[ti].a=C[ti].p.length-1;}
    else{const A=C[ci],B=C[ti];[A.p,B.p]=[B.p,A.p];[A.a,B.a]=[B.a,A.a];}
    opsSaveLay(C);};
  addEventListener('pointermove',mv);addEventListener('pointerup',up);if(!ptab)e.preventDefault();}
// the bar in the Muretto header: profile, hidden panels, lock, restore
function opsToolbar(){let t=$('#opTool');const top=$('#v-live .lvtop');if(!top)return;if(!t){t=document.createElement('div');t.id='opTool';const sel=top.querySelector('.lvsel');sel?sel.before(t):top.append(t);
    t.addEventListener('change',e=>{if(e.target.id==='opProf'){LS.set('ops:prof',e.target.value);OPS.max='';opsApply();OPS.h={};renderLive(true);}});
    t.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
      if(b.id==='opLockB'){LS.set('ops:lock',!LS.get('ops:lock',false));opsApply();}
      else if(b.id==='opReset'){if(confirm(tr('Ripristinare la disposizione predefinita di questo profilo?'))){LS.set('ops:lay:'+opsProf(),null);OPS.max='';opsApply();OPS.h={};renderLive(true);}}
      else if(b.dataset.show){b.closest('details')?.removeAttribute('open');opsShow(b.dataset.show);}});}
  const lock=!!LS.get('ops:lock',false),pr=opsProf(),hid=Object.keys(OPS_PANELS).filter(id=>!(OPS.lay||[]).some(c=>c.p.includes(id)));
  const h=`<select id="opProf" aria-label="${esc(tr('Profilo'))}" title="${esc(tr('Profilo: ogni profilo ricorda la sua disposizione'))}">${OPS_PROFS.map(([k,l])=>`<option value="${k}"${k===pr?' selected':''}>${l}</option>`).join('')}</select>
    <details class="menu"><summary class="btn sm opicon" title="${esc(tr('Pannelli nascosti'))}" aria-label="${esc(tr('Pannelli nascosti'))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM16.5 13v7M13 16.5h7"/></svg>${hid.length?`<b class="opbadge">${hid.length}</b>`:''}</summary><div class="menu-list">${hid.length?hid.map(id=>`<button type="button" class="btn sm" data-show="${id}">${tr('Mostra')} ${tr(OPS_PANELS[id])}</button>`).join(''):`<span class="muted small">${tr('Tutti i pannelli sono visibili')}</span>`}</div></details>
    <button type="button" class="btn sm opicon" id="opLockB" aria-pressed="${lock}" title="${esc(tr(lock?'Disposizione bloccata: clic per sbloccare':'Blocca la disposizione'))}" aria-label="${esc(tr(lock?'Sblocca la disposizione':'Blocca la disposizione'))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0${lock?'v3':''}"/></svg></button>
    <button type="button" class="btn sm opicon" id="opReset" title="${esc(tr('Ripristina la disposizione predefinita del profilo'))}" aria-label="${esc(tr('Ripristina la disposizione'))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4"/></svg></button>`;
  if(OPS.toolH!==h){t.innerHTML=h;OPS.toolH=h;}}

// ---------- 10. traffic in time (30/60/90 s), both ways, with the corner where we meet ----------
const opsTrkKey=()=>{const t=LIVE.sc?.i?.trk||'';return (typeof srcTrack==='function'?srcTrack(t):'')||norm(t||'pista');};
// sector ends learned on track: where cars pass from sector 1 to 2 and from 2 to 3 (rF2 mSector 1, 2, 0); LS 'ops:cut:<track>'
function opsCut(rows,L){const k=opsTrkKey();if(OPS.cutK!==k){OPS.cutK=k;OPS.cut=LS.get('ops:cut:'+k,null)||{b1:[],b2:[]};OPS.secP=new Map();}
  if(!(L>0))return null;let ch=false;rows.forEach(r=>{const p=OPS.secP.get(r.veh);OPS.secP.set(r.veh,r.sec);if(r.inPit||!Number.isFinite(r.ld)||p===undefined||p===r.sec)return;
    if(p===1&&r.sec===2){OPS.cut.b1.push(r.ld);ch=true;}else if(p===2&&r.sec===0){OPS.cut.b2.push(r.ld);ch=true;}});
  if(ch){OPS.cut.b1=OPS.cut.b1.slice(-25);OPS.cut.b2=OPS.cut.b2.slice(-25);if(!(Date.now()-(OPS.cutT||0)<20000)){OPS.cutT=Date.now();LS.set('ops:cut:'+k,OPS.cut);}}
  if(OPS.cut.b1.length<3||OPS.cut.b2.length<3)return null;const a=med_(OPS.cut.b1)/L,b=med_(OPS.cut.b2)/L;return a>0&&b>a&&b<1?[a,b]:null;}
// the name of a point of the lap: the corners of Analisi curva for this track (renamed ones too), else the sector, else %
function opsCorner(f){const k=opsTrkKey();let Z=LS.get('lab:cp:'+k,null);if(!Z&&typeof LAB_NAMES!=='undefined'&&LAB_NAMES[k])Z=LAB_NAMES[k].map(([a,n])=>({n,fs:a-0.025,fh:a}));
  if(Array.isArray(Z)&&Z.length){const ins=Z.find(z=>f>=z.fs-0.01&&f<=(z.fh??z.fs)+0.025);if(ins)return ins.n;
    const nx=[...Z].sort((a,b)=>((a.fs-f+1)%1)-((b.fs-f+1)%1))[0];const d=((nx.fs-f)+1)%1;if(d<0.08)return `${tr('prima di')} ${nx.n}`;
    const pv=[...Z].sort((a,b)=>((f-(a.fh??a.fs)+1)%1)-((f-(b.fh??b.fs)+1)%1))[0];return `${tr('dopo')} ${pv.n}`;}
  const c=OPS.cutV;if(c)return f<c[0]?tr('settore 1'):f<c[1]?tr('settore 2'):tr('settore 3');return `${Math.round(f*100)}% ${tr('del giro')}`;}
function opsTrf(x,D){const {sc,rows}=x;const k=(LIVE.scAt||0)+'|'+(D.meC?.veh||'')+'|'+(D.meC?.ld|0);if(OPS.trfK===k)return OPS.trf;OPS.trfK=k;
  const L=D.L;OPS.cutV=opsCut(rows,L);const cut=OPS.cutV;
  const prof=r=>{const s=carStats(r.veh,r),p=s.pace5||r.estL;if(!(p>0))return null;return {p,sd:s.sd,cut,sec:r.bs1>0&&r.bs2>r.bs1&&r.best>r.bs2?[r.bs1,r.bs2-r.bs1,r.best-r.bs2]:null};};
  OPS.trf=D.meC&&L>0&&!D.meC.inPit?stTraffic(D.cars,D.meC,prof,L):null;return OPS.trf;}
// on-track traffic now: cars of any class within one second of ours (map header)
function opsTraffic(x){const {sc,rows,me}=x;const L=sc?.i?.lapDist;
  if(!me||!(L>0)||me.inPit||me.gar){opsSet('opTrf','');return;}const v=Math.max(15,me.spd||0);
  const near=rows.filter(r=>r!==me&&!r.inPit&&!r.gar&&r.fin===0).map(r=>{let d=(r.ld-me.ld)%L;if(d>L/2)d-=L;if(d<-L/2)d+=L;return {r,t:d/v};}).filter(o=>Math.abs(o.t)<=1);
  opsSet('opTrf',near.length?`<span class="warnc" title="${esc(near.map(o=>`${o.r.drv} ${o.r.cls} ${o.t>0?tr('davanti'):tr('dietro')} ${numIt(Math.abs(o.t),1)} s`).join(' · '))}">● ${near.length} ${tr('auto entro 1 s')}</span>`
    :`<span class="goodc">● ${tr('Pista libera')}</span>`);}
function opsTrafficList(x,D){const T=opsTrf(x,D);const hz=[30,60,90].includes(LS.get('ops:trfh',90))?LS.get('ops:trfh',90):90;
  $$('#opTrfH [data-hz]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.hz===hz)));
  if(!T){opsSet('opTrfN','');opsSet('opTrfL',`<div class="muted small">${!x.me?tr('Nessuna auto seguita.'):!(D.L>0)?tr('Lunghezza della pista non ancora nota.'):x.me.inPit?tr('La nostra auto è ai box.'):tr('Passo non ancora misurato.')}</div>`);return;}
  opsSet('opTrfN',`30 s <b>${T.n[30]}</b> · 60 s <b>${T.n[60]}</b> · 90 s <b>${T.n[90]}</b>`);
  const E=T.list.filter(e=>e.t<=hz),fs=n=>fx(n,1).replace('.',',');const anySec=T.list.some(e=>e.sec);
  opsSet('opTrfL',(E.length?`<table class="optab"><thead><tr><th>${tr('Tra')}</th><th class="l">${tr('Incontro')}</th><th class="l">${tr('Auto')}</th><th class="l">${tr('Dove')}</th><th title="${esc(tr('Differenza di passo sul giro'))}">${tr('Δ passo')}</th></tr></thead><tbody>
    ${E.map(e=>`<tr data-car="${esc(e.r.veh)}"><td>${fs(e.t)} s <small class="muted">±${fs(e.sd)}${e.est?' '+tr('stima'):''}</small></td><td class="l">${e.dir==='ahead'?`<span class="opup">▲</span> ${tr('la raggiungi')}`:`<span class="opdn">▼</span> ${tr('ti raggiunge')}`}</td>
      <td class="l"><i class="clsdot" style="background:${LV_CLS(e.r.cls)}"></i>${esc(opsNum(e.r.veh))} ${esc(e.r.drv)} <small class="muted">${esc(e.r.cls)}</small></td><td class="l">${esc(opsCorner(e.at))}</td><td>${opsSg(e.rate,2)} s/${tr('g')}</td></tr>`).join('')}</tbody></table>`
    :`<div class="muted small">${tr('Nessun incontro nei prossimi')} ${hz} s.</div>`)
    +`<p class="opnote">${T.flat?`${T.flat} ${tr(T.flat===1?'auto con passo simile esclusa: non si avvicina':'auto con passo simile escluse: non si avvicinano')} · `:''}${anySec?tr('passo per settore'):tr('passo uniforme sul giro (settori non ancora appresi)')} · ${tr('incertezza dalla costanza dei giri')}</p>`);}

// ---------- 11. stop now / +1 / +2 × fuel only / 2 / 4 tyres ----------
function opsStopOpts(x,D){const {me,I,kind}=x;if(kind!=='race'||!me||!D.meC)return null;const st=opsStInput(x,D);if(!st)return null;
  const k=[LIVE.scAt,me.veh,me.laps,Math.round(D.lapDone*20),LS.get(opsPlanKey(),null)?.id||''].join('|');if(OPS.soK===k)return OPS.so;OPS.soK=k;
  const {cfg}=opsCfgLive(x);const di=opsDriverIn(x),pace=st.pace>0?st.pace:D.paceOf(D.meC);const plan=LS.get(opsPlanKey(),null);
  OPS.so=stStopOptions(cfg,{fuel:st.fuel,fpl:st.fpl,ve:st.ve,vpl:st.vpl,tank:st.tank,lapDone:D.lapDone,need:D.need,lap:me.laps},D.cars,D.meC,D.paceOf,
    {sc:(I?.yel||0)>0,drvLeft:Number.isFinite(di.min)&&pace>0?di.min*60/pace:NaN,plan,wet:(I?.rain||0)>0.1&&!/wet|rain|inter/i.test((me.cf||'')+(me.cr||''))});return OPS.so;}
const opsStSel=O=>{const v=LS.get('ops:stsel','');return O.find(o=>`${o.sv}|${o.k}`===v)||O.find(o=>o.best)||O.find(o=>o.ok)||O[0];};
function opsStopTxt(o){return `${tr('box')} ${o.k?`${tr('tra')} ${o.k} ${tr(o.k===1?'giro':'giri')}`:tr('a fine giro')} · ${tr(o.label).toLowerCase()}`;}
function opsStops(x,D){const O=opsStopOpts(x,D);
  if(!O||!O.length){opsSet('opStpN','');opsSet('opStp',`<div class="muted small">${x.kind!=='race'?tr('Il confronto delle soste si calcola in gara.'):!x.me?tr('Nessuna auto seguita.'):tr('Servono 3 giri senza soste e i giri alla bandiera.')}</div>`);return;}
  const sel=opsStSel(O),fs=(v,d=1)=>fx(v,d).replace('.',',');opsSet('opStpN',esc(tr('perdita, posizione di classe e traffico al rientro')));
  const cell=o=>`<button type="button" class="opso${o===sel?' sel':''}${o.best?' best':''}${o.ok?'':' off'}${o.plan?' plan':''}" data-stsel="${o.sv}|${o.k}" aria-pressed="${o===sel}" title="${esc(o.ok?opsStopTxt(o):o.why.map(tr).join(' · '))}">
      ${o.ok?`<b>${fs(o.total)} s</b><small>P${o.pic} · ${o.traffic.length?`${o.traffic.length} ${tr('vicine')}`:tr('libero')}${o.plan?' · '+tr('piano'):''}</small>`:`<b>—</b><small>${esc(tr(o.why[0]||''))}</small>`}</button>`;
  const rows=[['fuel','Solo benzina'],['t2','2 gomme'],['t4','4 gomme']].map(([sv,l])=>`<tr><th class="l">${tr(l)}</th>${[0,1,2].map(k=>{const o=O.find(z=>z.sv===sv&&z.k===k);return `<td>${o?cell(o):''}</td>`;}).join('')}</tr>`).join('');
  const gp=z=>z?`${esc(opsNum(z.r.veh))} ${esc(z.r.drv)} ${fs(Math.abs(z.dg))} s`:'—';
  const det=sel?(sel.ok?`<div class="opsod"><b>${esc(opsStopTxt(sel))}</b>: ${tr('perdi')} ${fs(sel.total)} s (${tr('corsia')} ${fs(sel.lane)} + ${tr('servizi')} ${fs(sel.svc)})${sel.addF>0?` · ${tr('benzina')} +${fs(sel.addF)} L`:''}${sel.addV>0?` · ${tr('energia')} +${fs(sel.addV*100)}%`:''}
      <br>${tr('Rientri')} P${sel.pic} ${tr('di classe')} · ${tr('davanti')} ${gp(sel.ahead)} · ${tr('dietro')} ${gp(sel.behind)}${sel.traffic.length?` · ${tr('vicine al rientro')}: ${sel.traffic.slice(0,3).map(z=>`${esc(z.r.drv)} ${esc(z.r.cls)} ${opsSg(z.dg,1)} s`).join(', ')}`:''}
      ${sel.note.length?`<br><span class="muted">${esc(sel.note.map(tr).join(' · '))}</span>`:''}</div>`:`<div class="opsod neg">${esc(sel.why.map(tr).join(' · '))}</div>`):'';
  opsSet('opStp',`<table class="optab opsot"><thead><tr><th></th><th>${tr('A fine giro')}</th><th>+1 ${tr('giro')}</th><th>+2 ${tr('giri')}</th></tr></thead><tbody>${rows}</tbody></table>${det}
    <p class="opnote">${tr('Le soste degli altri nel frattempo non sono note: posizioni con il loro passo attuale')} · ${tr('il punto di rientro è sulla mappa')}</p>`);}

// ---------- 12. fuel, virtual energy and battery apart; lift-and-coast ----------
function opsRes(x,D){const {c,S2,me,kind,stt}=x;if(!c){opsSet('opResN','');opsSet('opRes',`<div class="muted small">${tr('Dati della nostra auto dal bridge.')}</div>`);return;}
  const L=(stt?.laps||[]).filter(l=>!l.pit&&l.n>1&&l.t>0).slice(-5);const bp=L.map(l=>l.bat).filter(Number.isFinite);const bpl=bp.length>=2?med_(bp):NaN;
  const plan=LS.get(opsPlanKey(),null),nx=plan&&me?plan.stops?.find(z=>z.lap>=me.laps):null;const toStop=nx?Math.max(0,nx.lap-me.laps+1-D.lapDone):NaN;
  const need=kind==='race'?(Number.isFinite(toStop)?toStop:D.need):NaN,cfg=opsCfg();
  const R=stResources({fuel:c.fuel,fpl:S2?.fpl,ve:c.ve,vpl:S2?.vpl,bat:c.bat,bpl,need,margin:cfg.marginLaps,saveMax:cfg.saveMax,saveCost:cfg.saveCost});
  opsSet('opResN',kind!=='race'?'':Number.isFinite(toStop)?`${tr('fino alla sosta del giro')} ${nx.lap}`:Number.isFinite(need)?tr('fino alla bandiera'):'');
  const fs=(v,d)=>Number.isFinite(v)?fx(v,d).replace('.',','):'—';const U={fuel:['Carburante',v=>fs(v,1)+' L',v=>fs(v,2)+' L'],ve:['Energia virtuale',v=>fs(v*100,1)+'%',v=>fs(v*100,2)+'%'],bat:['Batteria',v=>fs(v*100,0)+'%',v=>fs(v*100,2)+'%']};
  // out of reach anyway (a stop is needed): the useful target is one lap more on this stint (stSaveTargets)
  [R.F,R.V,R.B].forEach(Q=>{if(Q.ok&&!Q.can){const t=stSaveTargets({amount:Q.amt,cur:Q.per,maxK:1,saveMax:cfg.saveMax})?.rows[0];if(t){Q.plus={target:t.need,save:t.save,can:t.ok,cost:t.save*10*cfg.saveCost};}}});
  const row=Q=>{const [n,a,p]=U[Q.k];if(!Q.ok)return `<tr><td class="l">${tr(n)}</td><td>${Number.isFinite(Q.amt)?a(Q.amt):'—'}</td><td colspan="5" class="l muted">${esc(tr(Q.why||''))}${Q.rech&&Number.isFinite(Q.per)?` (${Q.per>=0?'+':'−'}${p(Math.abs(Q.per))}/${tr('giro')})`:''}</td></tr>`;
    const lim=R.lim===Q.k;return `<tr class="${lim?'oplim':''}"><td class="l">${tr(n)}${lim?` <b class="warnc">${tr('limita')}</b>`:''}</td><td>${a(Q.amt)}</td><td>${p(Q.per)}</td><td>${fs(Q.laps,1)}</td>
      <td class="${Q.margin<0&&!Q.plus?'neg':''}">${Q.plus?`<small class="muted" title="${esc(tr('mancano')+' '+fs(-Q.margin,1)+' '+tr('giri'))}">${tr('serve una sosta')}</small>`:Number.isFinite(Q.margin)?(Q.margin>=0?'+':'−')+fs(Math.abs(Q.margin),1):'—'}</td>${Q.plus?`<td title="${esc(tr('serve comunque una sosta: obiettivo per un giro in più in questo stint'))}">${p(Q.plus.target)} <small class="muted">+1 ${tr('giro')}</small></td>
      <td class="${Q.plus.can?'':'neg'}">${Q.plus.can?`−${fs(Q.plus.save*100,1)}% · ${fs(Q.plus.cost,2)} s`:tr('oltre il massimo')}</td></tr>`
      :`<td>${Number.isFinite(Q.target)?p(Q.target):'—'}</td>
      <td title="${esc(Q.save>0?`${tr('costo stimato')} ${fs(Q.cost,2)} s/${tr('giro')} (${tr('impostazioni')}: ${cfg.saveCost} s ${tr('ogni 10%')})`:'')}">${Q.save>0?`−${fs(Q.save*100,1)}% · ${fs(Q.cost,2)} s`:tr('nessuno')}</td></tr>`}`;};
  // lift-and-coast on the limiting resource: the braking zones of Analisi curva for this track (approach speed), when known
  const Q=R.lim?R[{fuel:'F',ve:'V',bat:'B'}[R.lim]]:null;const LC=LS.get('lc:'+opsTrkKey(),null);let lc='';
  const sv=Q&&Q.ok?(Q.plus?(Q.plus.can?Q.plus.save:0):Q.save):0;
  if(sv>0){const r=stLiftCoast(LC?.z,sv,Q.per,Q.k==='fuel'&&LC?.u&&!/%/.test(LC.u)?LC.q:NaN,{saveCost:cfg.saveCost});
    lc=r?`<div class="oplc"><b>${tr('Lift-and-coast')}</b>${Q.plus?` (${tr('per un giro in più')})`:''} · ${tr('risparmio')} ${U[Q.k][2](r.amt)}/${tr('giro')} · ${tr('costo')} ≈ ${fs(r.cost,2)} s/${tr('giro')}${Number.isFinite(r.tl)?` · ${tr('rilascio totale')} ≈ ${fs(r.tl,1)} s`:''}
      <ol>${r.pts.map(z=>`<li>${esc(z.n)} <small class="muted">${Math.round(z.v)} km/h</small> · ${Number.isFinite(z.lift)?`${tr('rilascia')} ≈ ${fs(z.lift,1)} s ${tr('prima della frenata')}`:tr('rilascia prima della frenata')} · ≈ ${fs(z.cost,2)} s</li>`).join('')}</ol>
      ${Number.isFinite(r.tl)?'':`<small class="muted">${tr('Durata del rilascio non stimabile: il file non ha il consumo a gas pieno')}</small>`}</div>`
      :`<div class="oplc muted small">${typeof labLcSave==='function'?tr('Punti di lift-and-coast: apri questa pista in Analisi curva per ricavare le frenate.'):tr('Punti di lift-and-coast: disponibili nell\'app desktop dopo aver aperto la pista in Analisi curva.')}</div>`;}
  opsSet('opRes',`<table class="optab"><thead><tr><th class="l">${tr('Risorsa')}</th><th>${tr('A bordo')}</th><th>${tr('Per giro')}</th><th>${tr('Giri')}</th><th>${tr('Margine')}</th><th>${tr('Obiettivo')}</th><th>${tr('Risparmio')}</th></tr></thead>
    <tbody>${[R.F,R.V,R.B].map(row).join('')}</tbody></table>${lc}`);}
// map overlays: the rejoin of the chosen stop (as a gap behind our car now) and where the traffic meets us
function opsPt(f){const Ln=LIVE.line;if(!Ln||!Ln.length)return null;const n=Ln.length,b=Math.floor((((f%1)+1)%1)*n);for(let j=0;j<30;j++)for(const s of [1,-1]){const p=Ln[(b+s*j+n*2)%n];if(p)return p;}return null;}
function opsMapOver(x,D){const me=D.meC,L=D.L;if(!me||!(L>0)||!Number.isFinite(me.ld))return null;const mp=D.paceOf(me);const O=opsStopOpts(x,D),sel=O&&O.length?opsStSel(O):null,T=opsTrf(x,D);
  return (c,P)=>{const dot=(f,col,r,lab,fill)=>{const p=opsPt(f);if(!p)return;const [a,b]=P(p[0],p[1]);c.beginPath();c.arc(a,b,r,0,7);if(fill){c.fillStyle=col;c.fill();}c.lineWidth=2;c.strokeStyle=col;c.stroke();
      if(lab){c.font='600 10px "Titillium Web",sans-serif';c.fillStyle=col;c.fillText(lab,a+r+3,b-r);}};
    (T?.list||[]).filter(e=>e.t<=60).forEach(e=>dot(e.at,LV_CLS(e.r.cls),3.5,Math.round(e.t)+' s',true));
    if(sel&&sel.ok&&mp>0)dot(me.ld/L-sel.total/mp,tok('gold')||'#bb9450',8,tr('rientro'),false);};}

(function(){const st=document.createElement('style');st.textContent=`
html[data-lvsub="ops"] #lvRace,html[data-lvsub="ops"] #lvAlerts{display:none}
.lvtop.lvok #lvHelp{display:none}
html[data-lvsub="ops"] .lvtop.lvok #lvSess,html[data-lvsub="ops"] .lvtop.lvok #lvStrip{display:none!important}
html[data-lvsub="ops"] .lvtop.lvok{padding-top:6px;padding-bottom:0;margin-bottom:8px}
html[data-lvsub="ops"] body,html[data-lvsub="ops"] main{padding-bottom:0!important}
html[data-lvsub="ops"] .lvtabs button{padding-top:8px;padding-bottom:8px}
html[data-lvsub="ops"] .lvtop.lvok .lvhdr{min-height:0;padding-bottom:4px;row-gap:6px}
.opcols{margin-left:auto}.opcols .menu-list{right:0;left:auto;max-height:320px;overflow:auto}
table.optab{width:100%;border-collapse:collapse;font-size:var(--t2)}
table.optab th{position:sticky;top:0;background:var(--panel);font:600 var(--t1) var(--f-body);color:var(--muted);padding:4px 5px;text-align:right;white-space:nowrap;z-index:1}
table.optab td{padding:3px 5px;text-align:right;white-space:nowrap;border-bottom:1px solid var(--grid);font-family:var(--f-mono)}
table.optab .l{text-align:left;font-family:var(--f-body)}table.optab td.sxc{padding:2px 1px}
:is(#opRiv,#opDrv) table.optab td small{display:block;font-size:var(--t1);line-height:1.2}.optc small{white-space:nowrap}
table.optab tr[data-car]{cursor:pointer}table.optab tr:hover td{background:rgba(249,244,239,.03)}
table.optab tr.ours td{background:rgba(99,72,18,.28)}table.optab tr.ours td:first-child{box-shadow:inset 3px 0 0 var(--gold)}
table.optab tr.team td{background:rgba(200,194,186,.07)}table.optab tr.team td:first-child{box-shadow:inset 3px 0 0 var(--lapB)}
table.optab tr.riv td:first-child{box-shadow:inset 3px 0 0 var(--warn)}
table.optab .dn{color:var(--good)}table.optab .up{color:var(--bad)}.warnc{color:var(--warn)}
table.optab tr.best td{color:var(--ink)}table.optab tr.best td:first-child b{color:var(--good)}table.optab tr.locked td{background:rgba(99,72,18,.2)}
.r-basso{color:var(--good)}.r-medio{color:var(--warn)}.r-alto,.r-impossibile{color:var(--bad)}
.rvst{border:0;background:none;color:var(--faint);cursor:pointer;padding:0 4px 0 0;font-size:var(--t3)}.rvst[aria-pressed="true"]{color:var(--warn)}
.clsdot{display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:5px;vertical-align:middle}
.opchips{display:flex;gap:4px;flex-wrap:nowrap;margin-left:auto;overflow:hidden;min-width:0}.opchip{flex:none}
.opchip{display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 7px;border:1px solid var(--line);border-radius:var(--r1);background:none;color:var(--muted);font-size:var(--t1);cursor:pointer}
.lvpn{margin:0 0 8px;font-size:var(--t2);color:var(--muted)}.lvpn b{color:var(--ink)}
.lvman{display:flex;align-items:flex-end;gap:8px;margin-top:10px}.lvman .f{flex:1}.lvmanr{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:8px;font-size:var(--t2)}
.opchip i{width:7px;height:7px;border-radius:50%}.opchip[aria-pressed="true"]{color:var(--ink);border-color:var(--line2)}
.optab .sx{min-width:40px;font-size:var(--t1);padding:2px 3px}
.oppen{font-size:var(--t1);color:var(--bad);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
table.optab.ops td.l{white-space:normal;line-height:1.2}
.oprow{display:grid;grid-template-columns:auto 1fr;gap:2px 10px;padding:5px 10px;border-bottom:1px solid var(--grid);font-size:var(--t2)}.oprow span{color:var(--muted)}.oprow small{grid-column:1/-1;color:var(--muted)}

.opwx{display:flex;flex-wrap:wrap;gap:2px 12px;padding:5px 10px;border-top:1px solid var(--line);font-size:var(--t1);color:var(--muted)}.opwx b{font:600 var(--t2) var(--f-mono);color:var(--ink)}
#opEv .lvevi,#opEv>div{font-size:var(--t1)}
/* 2.33: Traffico, Confronto soste, Risorse, decision groups */
.ophz button{padding:2px 8px;font-size:var(--t1)}.ophz button[aria-pressed="true"]{color:var(--ink);border-color:var(--gold)}
.opup{color:var(--muted)}.opdn{color:var(--warn)}#opTrfN b{font:600 var(--t2) var(--f-mono);color:var(--ink)}
table.optab.opsot{table-layout:fixed}table.optab.opsot th{text-align:center}table.optab.opsot th.l{text-align:left;width:22%}table.optab.opsot td{padding:1px 3px;text-align:center;border-bottom:0}table.optab.opsot thead th{padding:2px 4px}
table.optab.opsot tbody th{position:static;background:none;font:600 var(--t2) var(--f-body);color:var(--ink)}
.opso{width:100%;display:flex;align-items:baseline;justify-content:center;gap:6px;padding:2px 6px;min-height:22px;border:1px solid var(--line);border-radius:var(--r2);background:var(--panel2);color:var(--ink);font:inherit;cursor:pointer}
.opso b{font:600 var(--t2) var(--f-mono)}.opso small{font-size:var(--t1);color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.opso:hover{border-color:var(--line2)}.opso.sel{border-color:var(--gold);background:rgba(99,72,18,.32)}.opso.best b{color:var(--good)}.opso.off{opacity:.8}.opso.plan{box-shadow:inset 0 -2px 0 var(--lapB)}
.opsod{padding:6px 4px 2px;font-size:var(--t1);line-height:1.45;color:var(--ink)}.opsod b{font-weight:600}
table.optab tr.oplim td{background:rgba(247,215,116,.06)}table.optab td small.pos,table.optab td small.neg,table.optab td small.muted{display:inline;margin-left:4px}
.oplc{padding:6px 10px;font-size:var(--t1);border-top:1px solid var(--grid)}.oplc ol{margin:4px 0 0;padding-left:18px}.oplc li{margin:1px 0}
tr.opold td{color:var(--muted)}tr.opold td small.warnc{display:inline;margin-left:6px}
.dhg{display:inline-block;margin-right:10px;white-space:nowrap}.dhg em{font-style:normal;font-weight:700;margin-right:4px}.dhg.bad em{color:#FFC2BE}.dhg.warn em{color:#F7D774}.dhg.info em{color:var(--ink)}
.dhalt{color:var(--ink)}
#opTrfL,#opStp,#opRes{font-size:var(--t2)}#opTrfL .opnote,#opStp .opnote{padding:4px 10px;white-space:normal}
.opset{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 14px;margin:10px 0 14px}

/* ---------- the Postazione (2.29): hero band, Classifica, Posizioni in pista, Autonomia and Gomme, Piani di sosta ---------- */
/* the Postazione as a dock (2.33): 12 columns × 6 rows under the decision band; each cell holds one or more panels
   (tabs), sized in grid units; the profile's default tiles the area exactly */
.lvops{position:relative;display:grid;gap:10px;min-height:0;grid-template-columns:repeat(12,minmax(0,1fr));grid-template-rows:auto repeat(6,minmax(0,1fr));grid-auto-rows:minmax(0,1fr);grid-auto-flow:row dense}
.op-dec{grid-column:1/-1;grid-row:1;order:0;min-width:0}
.opb[hidden]{display:none!important}
.opb:not(.optab1) .optabs,.opb.optab1 .opt1,.opb.optab1 #opLbC{display:none}
.opctl{flex:none;margin-left:2px}.opctl>summary{list-style:none;opacity:.85}.opctl>summary::-webkit-details-marker{display:none}.opb>header:hover .opctl>summary,.opctl[open]>summary{opacity:1}.opctl .menu-list{right:0;left:auto;min-width:190px;z-index:40}.opctl .menu-list .btn{display:block;width:100%;text-align:left}
.opcb{width:24px;height:24px;display:inline-grid;place-items:center;border:1px solid transparent;border-radius:var(--r1);background:none;color:var(--muted);cursor:pointer;padding:0}.opcb:hover{color:var(--ink);border-color:var(--line)}
.opcb svg{width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.opb:not(.optab1) [data-pact="undock"],.lvops[data-dlock="1"] :is([data-pact="undock"],[data-pact="hide"]){display:none!important}
.opb>header .optabs{flex:0 1 auto;overflow-x:auto;scrollbar-width:none}.opb>header .optabs::-webkit-scrollbar{display:none}.optab1>header .optabs button{padding:4px 5px 3px;font-size:var(--t3)}
.opb{position:relative}.opgrip{position:absolute;right:2px;bottom:2px;width:12px;height:12px;cursor:nwse-resize;z-index:3;opacity:.45;background:linear-gradient(135deg,transparent 50%,var(--line2) 50%,var(--line2) 60%,transparent 60%,transparent 72%,var(--line2) 72%,var(--line2) 82%,transparent 82%)}
.opgrip:hover{opacity:1}.lvops[data-dlock="1"] .opgrip,.opb.opx .opgrip{display:none}
.lvops:not([data-dlock="1"]) .opb>header{cursor:grab}.lvops.opdrag{cursor:grabbing;user-select:none}.lvops.opdrag .opb.opmov{opacity:.55}
.opb.opdrop{outline:2px dashed var(--gold);outline-offset:-2px}.opb.opdrop-h>header{background:rgba(99,72,18,.35)}
.opb.opx{position:absolute;inset:0;z-index:30;box-shadow:0 0 0 1px var(--line2),0 18px 40px rgba(0,0,0,.6)}
#opTool{display:flex;align-items:center;gap:4px;order:8;flex:none;margin:0 6px}html:not([data-lvsub="ops"]) #opTool{display:none}
#opTool select{height:30px;font-size:var(--t2);width:178px}#opTool .btn{height:30px;font-size:var(--t2)}#opTool .opicon{width:30px;position:relative}.opbadge{position:absolute;top:-5px;right:-5px;min-width:15px;height:15px;border-radius:var(--r2);background:var(--gold);color:#17140f;font:700 var(--t1)/15px var(--f-body);text-align:center}#opTool .btn[aria-pressed="true"]{border-color:var(--gold);color:var(--ink)}
#opTool .menu-list{right:0;left:auto;min-width:200px}#opTool .menu-list button{display:block;width:100%;text-align:left}
.op-dec .dhero{height:100%;min-height:88px}.op-dec .dht{font-size:var(--t7)}
.dhs b.bad{color:#FFC2BE}.dhs b.warn{color:#F7D774}.dhs b.info{color:var(--ink)}
.opb{display:flex;flex-direction:column;min-height:0;min-width:0;background:var(--panel);border:1px solid var(--line);border-radius:var(--r3);overflow:hidden}
.opb>header{display:flex;align-items:center;gap:10px;padding:8px 14px;border-bottom:1px solid var(--line);min-height:42px;background:none}
.opb>header .muted{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.opb>header h3{margin:0;font:700 var(--t4) var(--f-body);color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}.opb .sp{flex:1}
.opb>header .seg button{padding:2px 8px;font-size:var(--t1)}.opb .btn.sm{height:26px;padding:0 9px;font-size:var(--t2)}
.opsc{overflow:auto;min-height:0;flex:1}
.optabs{display:flex;gap:0;min-width:0}.optabs button{border:0;border-bottom:2px solid transparent;background:none;color:var(--muted);font:600 var(--t3) var(--f-body);padding:4px 6px 3px;cursor:pointer;white-space:nowrap}
.opscope span{color:var(--muted)}.opicon{width:28px;padding:0!important;display:inline-grid;place-items:center}.opicon svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.7}.opcols summary::-webkit-details-marker{display:none}
.optabs button:hover{color:var(--ink)}.optabs button[aria-selected="true"]{color:var(--ink);border-bottom-color:var(--gold)}
.opsc>.muted,#opCar>.muted,#opTy>.muted{display:block;padding:8px 12px}
/* standings: italic positions, car-number badges, our car in gold */
table.optab td.opp{font:italic 700 var(--t4) var(--f-body);color:var(--ink);text-align:center;width:28px}
.opn{display:inline-block;min-width:24px;margin-right:8px;padding:1px 4px;border-radius:var(--r1);background:var(--panel2);border-left:2px solid var(--cc);font:600 var(--t1)/1.35 var(--f-mono);color:var(--ink);text-align:center;vertical-align:1px}
table.optab tr.ours .opn{background:var(--gold);border-left-color:var(--gold);color:#17140f}
.op-lb table.optab td{padding:5px 6px}.op-lb table.optab{font-size:var(--t2)}
.opme{flex:none;border-top:1px solid var(--line);padding:6px 14px 7px;font-size:var(--t2)}
.opme1{display:flex;align-items:center;gap:8px;min-width:0;white-space:nowrap}.opme1 svg{width:16px;height:16px;fill:none;stroke:var(--gold);stroke-width:1.8;flex:none}
.opme1 .bigst{transform:none;font-size:var(--t1);padding:1px 7px;min-height:0;height:auto}.opme1>.muted{font-size:var(--t2)}
.opme2{display:flex;align-items:center;gap:4px 14px;flex-wrap:wrap;margin-top:3px;color:var(--muted);font-size:var(--t1)}.opme2 b{font:600 var(--t2) var(--f-mono);color:var(--ink)}.opme2 b.neg{color:var(--bad)}
.opme2 .sxmini{display:flex;gap:2px}.opme2 .sx{font-size:var(--t1);padding:0 3px}
/* Posizioni in pista */
.op-map canvas{flex:1;width:100%;min-height:70px}
.op-map .opwx{flex-wrap:nowrap;overflow:hidden;white-space:nowrap;padding:4px 14px}.op-map .opwx span{flex:none}
.optrf{font-size:var(--t2);white-space:nowrap}.goodc{color:var(--good)}
.opgap{flex:none;display:grid;grid-template-columns:1fr 1fr;border-top:1px solid var(--line)}
.opgx{display:grid;grid-template-columns:auto minmax(40px,1fr);grid-template-rows:auto auto;align-items:end;column-gap:12px;padding:7px 14px;min-width:0}
.opgx+.opgx{border-left:1px solid var(--line)}
.opgx>span{grid-column:1/-1;font:600 var(--t1) var(--f-body);letter-spacing:.16em;text-transform:uppercase;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.opgx>b{font:700 var(--t6)/1.05 var(--f-body);color:var(--ink);white-space:nowrap}.opgx>b small{margin-left:3px;font:400 var(--t2) var(--f-body);color:var(--muted)}
.opspk{width:100%;height:26px;align-self:center}.opspk polyline{fill:none;stroke:var(--muted);stroke-width:2;vector-effect:non-scaling-stroke;stroke-linejoin:round}
.opspk.good polyline{stroke:var(--good)}.opspk.bad polyline{stroke:var(--bad)}.opgx>small,.opgx>em{align-self:center;font-size:var(--t1);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
/* Autonomia and Gomme */
#opCar{flex:none;padding:4px 14px 6px}
.opaut{display:grid;grid-template-columns:minmax(0,1fr) auto auto;grid-template-rows:auto auto;column-gap:16px;align-items:center;padding:5px 0 3px}
.opaut+.opaut{border-top:1px solid var(--grid)}
.opal{display:flex;align-items:center;gap:8px;font:600 var(--t3) var(--f-body);color:var(--ink);min-width:0;white-space:nowrap}.opal svg{width:17px;height:17px;fill:none;stroke:var(--muted);stroke-width:1.7;stroke-linejoin:round;flex:none}
.opaut>b{font:600 var(--t4) var(--f-mono);color:var(--ink);white-space:nowrap;text-align:right}.opaut.lim .opag{color:var(--warn)}.opaut.lim .opal svg{stroke:var(--warn)}
.opbar{grid-column:1/-1;display:block;height:4px;margin:5px 0 2px;border-radius:var(--r1);background:var(--line);overflow:hidden}.opbar>i{display:block;height:100%;background:var(--ink2);border-radius:var(--r1)}.opbar.lim>i{background:var(--warn)}
.opaut>small{grid-column:1/-1;font-size:var(--t1);color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.opflag svg{width:13px;height:13px;fill:none;stroke:currentColor;stroke-width:1.7;vertical-align:-2px;margin-right:2px}.opflag{padding:4px 0 0;border-top:1px solid var(--grid);font-size:var(--t2);color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.opflag b{font:600 var(--t3) var(--f-mono);color:var(--ink)}
.opb>header.opsub{border-top:1px solid var(--line);min-height:32px;padding:4px 14px}
.opty{flex:1;min-height:96px;display:grid;grid-template-columns:1fr auto 1fr;grid-template-rows:1fr 1fr;align-items:center;justify-items:center;padding:6px 10px}
.opty>.muted{grid-column:1/-1;grid-row:1/-1}
.opcarv{grid-column:2;grid-row:1/3;height:100%;max-height:340px;min-height:80px;width:auto}
.optc.t0,.optc.t2{justify-self:end}.optc.t1,.optc.t3{justify-self:start}.opty{column-gap:clamp(14px,3vw,56px)}.lvops[data-w="w"] .optc b{font-size:var(--t6)}
.optc{display:flex;flex-direction:column;align-items:center}.optc.t0{grid-column:1;grid-row:1}.optc.t1{grid-column:3;grid-row:1}.optc.t2{grid-column:1;grid-row:2}.optc.t3{grid-column:3;grid-row:2}
.optc b{font:700 var(--t6)/1 var(--f-body)}.optc small{font:500 var(--t1) var(--f-mono);color:var(--muted);margin-top:2px}.optc.bad b{color:var(--bad)!important}
/* Piani di sosta: one card per plan */
.op-str .opsc{padding:10px 12px 8px;display:flex;flex-direction:column;gap:6px}
.opcards{display:flex;gap:8px;overflow-x:auto;scrollbar-width:thin}.opcard{flex:1 1 0}.opcard.off{flex:.75 1 0}
.opcard{display:grid;grid-template-columns:auto minmax(0,1fr) auto;grid-template-rows:auto auto;align-items:center;column-gap:8px;row-gap:3px;padding:7px 10px;border:1px solid var(--line);border-radius:var(--r2);background:var(--panel2);color:var(--ink);text-align:left;font:inherit;cursor:pointer;min-width:138px}
.opcard:hover{border-color:var(--line2)}.opcard.best{border-color:#403c37}
.opcard.locked{background:linear-gradient(100deg,rgba(99,72,18,.55),rgba(62,44,9,.35));border-color:var(--gold)}
.opcard.off{cursor:default;opacity:.82}
.opcl{display:inline-grid;place-items:center;width:24px;height:24px;border-radius:var(--r1);background:var(--line);font:italic 700 var(--t4) var(--f-body);color:var(--ink)}.opcard.locked .opcl{background:var(--gold)}
.opcn{font:600 var(--t4) var(--f-body);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.opcg{font:700 var(--t5) var(--f-body);color:var(--ink);white-space:nowrap}
.oprk{width:8px;height:8px;border-radius:50%;background:currentColor}.opc2{grid-column:1/-1;display:flex;align-items:baseline;gap:8px;min-width:0}.opc2 small{flex:1;min-width:0}.opcard small{font-size:var(--t1);color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.opcard small b{font:700 var(--t3) var(--f-body);color:var(--ink)}.opct{font:600 var(--t3) var(--f-mono);white-space:nowrap;text-align:right}.opct.good{color:var(--good);font-family:var(--f-body)}
.opcard.off small{grid-column:1/-1;white-space:normal;line-height:1.2}
.opnote{margin:0;font-size:var(--t1);color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
/* the locked plan: one line (next 3 stops), the whole plan in the tooltip; it never pushes the blocks above */
.opplan{display:flex;align-items:center;gap:8px;min-width:0;flex:none;white-space:nowrap;overflow:hidden;padding:2px 0 0;font-size:var(--t2)}.opplan b,.opplan .btn{flex:none}.opplan .oppl{font-family:var(--f-mono);min-width:0;overflow:hidden;text-overflow:ellipsis}.opplan small{color:var(--muted);min-width:0;overflow:hidden;text-overflow:ellipsis}.opplan .btn{margin-left:auto}
#opBox>*{font-size:var(--t2)}
@media (max-height:820px){.op-dec .dhero{min-height:78px}.op-dec .dht{font-size:var(--t6)}.op-dec .dhk>b{font-size:var(--t6)}.op-dec .dhl{padding-top:8px;padding-bottom:8px}.opgx>b{font-size:var(--t5)}.optc b{font-size:var(--t5)}
  .opb>header{min-height:38px;padding-top:5px;padding-bottom:5px}.opcard{padding:6px 10px}.opaut{padding:3px 0}.opnote{display:none}.opty{min-height:56px;padding:2px 8px}.optc{flex-direction:row;align-items:baseline;gap:6px}.optc b{font-size:var(--t5)}.optc small{font-size:var(--t1)}.opcarv{max-height:100%;min-height:0}.opty{grid-template-rows:minmax(0,1fr) minmax(0,1fr)}}
/* the Muretto header in two rows: title, state and actions; the views and the two choices (source, our car) */
.lvtop.lvok{display:flex;flex-wrap:wrap;align-items:center;column-gap:10px;row-gap:0;padding:8px 14px 0!important}
.lvtop.lvok>.lvhdr{display:contents}
.lvtop.lvok>.lvhdr>h2{order:1;margin:0}.lvtop.lvok #lvBadge{order:2}.lvtop.lvok #lvStat{order:3}.lvtop.lvok>.lvhdr>.sp{order:4;flex:1}.lvtop.lvok .lvbtns{order:5}
.lvtop.lvok::after{content:"";order:6;flex-basis:100%;height:6px}
.lvtop.lvok>.lvtabs{order:7;flex:1 1 0;min-width:0;border:0;overflow-x:auto;scrollbar-width:none}
#v-live .lvtop.lvok .lvsel{order:8;flex:0 1 230px!important;min-width:0!important;gap:0;font-size:0!important;margin:0}#v-live .lvtop.lvok .lvsel select{font-size:var(--t3)!important;height:34px}
.lvtop.lvok>:is(#lvHelp,#lvSess,#lvStrip){order:9;flex:1 0 100%}
.lvtop.lvok .lvbtns .btn,.lvtop.lvok .lvbtns summary.btn{height:32px;padding:0 12px;font-size:var(--t3)}
@media (max-width:1500px){#v-live .lvtop.lvok .lvsel{flex-basis:180px!important}#v-live .lvtop.lvok .lvtabs button{padding-left:10px!important;padding-right:10px!important}}
`;document.head.append(st);})();
