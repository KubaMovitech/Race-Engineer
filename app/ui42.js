// ================= PRO DASHBOARD: track facts beside the map, any lap in the trace, the engineer's top findings =================
// What it adds reads the same telemetry as the rest of the app; nothing here is estimated or made up.

// the engineer's findings for a session, from telemetry only unless the Setup page already read a .svm for it
function proFindings(S){try{let laps=engLaps(S);if(!laps.length)return null;
  let D=typeof DIAG!=='undefined'&&DIAG&&DIAG.S===S?DIAG:null;
  if(!D){const k='pdiag:'+engLapMode();D=S.cache.get(k);if(!D){D=diagnose(S,laps,null);D.S=S;D.su=null;S.cache.set(k,D);}}
  return {D,laps,F:engFindings(D,S,D.su||null,laps)};}catch(e){console.error(e);return null;}}
const PSEV=[['OK','ok'],['Medio','mid'],['Alto','hi']];
function proFindRow(f,i){const s=PSEV[f.s]||PSEV[0];const fx0=f.fx.find(x=>!x.conflict);
  return `<div class="pfr s${f.s}"><span class="pfi">${f.s===2?'!':f.s===1?'⚠':'✓'}</span><div><b>${i+1}. ${esc(f.t)}</b><small>${esc(f.ev.slice(0,2).join(' · ')||f.why||'')}</small>${fx0?`<small class="pfx">→ ${esc(tr(fx0.label))}: ${esc(fx0.dir)}</small>`:''}</div><em class="${s[1]}">${tr(s[0])}</em></div>`;}
function proAIHTML(S){const R=proFindings(S);if(!R)return '';const F=[...R.F].sort((a,b)=>b.s-a.s||ENG_ORDER.indexOf(a.a)-ENG_ORDER.indexOf(b.a));
  const top=F.filter(f=>f.s>0).slice(0,3);const list=top.length?top:F.filter(f=>f.s===0).slice(0,2);
  const n=F.filter(f=>f.s>0).length;
  return `<div class="panel pai"><div class="dt">${tr('Analisi automatica')}<span class="pai-r">${tr('regole e calcoli sulla telemetria')}</span></div>
    <div class="pai-h${n?'':' ok'}">${n?`${n} ${n===1?tr('elemento da guardare'):tr('elementi da guardare')}`:tr('Niente di urgente')}<button type="button" class="btn pai-all">${tr('Vedi tutti')} →</button></div>
    ${list.map(proFindRow).join('')||`<p class="muted small">${tr('Servono giri completi')}</p>`}
    <p class="muted small pai-n">${R.D.su?esc(R.D.su.name):tr('Solo telemetria: per i valori del setup scegli il .svm in Race Engineer.')} · ${esc(engLapsText(R.laps))}</p></div>`;}

// track facts measured on the best lap
function proTrackFacts(S){const d=dashData(S);if(!d)return null;const step=5;let run=0,best=0,full=0;const th=d.thr,br=d.brk;
  for(let i=0;i<th.length;i++){if(th[i]>95&&!(br&&br[i]>5)){run+=step;full+=step;best=Math.max(best,run);}else run=0;}
  return {len:S.trackLen||0,corners:d.cor.length,straight:best,full:full/((th.length||1)*step)*100,brakes:d.cor.filter(c=>c.brake!=null).length};}

// a lap of the session in the speed / throttle / brake strip, with axes, braking zones and corners
function proTelSVG(S,lap,W=900,H=230){const g=lapGrid(S,lap,5);const v=g.get('Ground Speed'),th=g.get('Throttle Pos'),br=g.get('Brake Pos');if(!v)return '';
  const n=v.length,X=i=>(46+i/(n-1)*(W-56)).toFixed(1);let hi=0;for(const x of v)hi=Math.max(hi,x);hi=Math.ceil(hi/10)*10;
  const yv=x=>(10+(1-x/hi)*120).toFixed(1),yp=(x,top)=>(top+30-(x/100)*30).toFixed(1);
  const line=(a,f)=>Array.from(a,(x,i)=>X(i)+','+f(x)).join(' ');
  let z='';let s=-1;for(let i=0;i<=n;i++){const on=i<n&&br&&br[i]>5;if(on&&s<0)s=i;if(!on&&s>=0){z+=`<rect x="${X(s)}" y="8" width="${(X(i-1)-X(s)).toFixed(1)}" height="${H-34}" fill="rgba(229,53,75,.10)"/>`;s=-1;}}
  const len=g.d[n-1]||S.trackLen||0;const tick=len>4000?1000:500;let ax='';for(let m=0;m<=len;m+=tick)ax+=`<text x="${X(Math.round(m/len*(n-1)))}" y="${H-6}" text-anchor="middle">${m.toLocaleString()}</text>`;
  const cor=detectCorners(g);
  return `<g class="pg">${[0,.5,1].map(f=>`<line x1="46" x2="${W-10}" y1="${10+f*120}" y2="${10+f*120}"/><text x="40" y="${14+f*120}" text-anchor="end">${Math.round(hi*(1-f))}</text>`).join('')}
    <line x1="46" x2="${W-10}" y1="${yp(0,140)}" y2="${yp(0,140)}"/><line x1="46" x2="${W-10}" y1="${yp(0,176)}" y2="${yp(0,176)}"/><text x="40" y="${+yp(50,140)+4}" text-anchor="end">${tr('Gas')}</text><text x="40" y="${+yp(50,176)+4}" text-anchor="end">${tr('Freno')}</text></g>
    ${z}${cor.map(c=>`<text x="${X(c.apex)}" y="8" text-anchor="middle" class="pc">T${c.k}</text>`).join('')}
    <polyline points="${line(v,yv)}" fill="none" stroke="#fff" stroke-width="1.7"/>
    ${th?`<polyline points="${line(th,x=>yp(x,140))}" fill="none" stroke="#4CC38A" stroke-width="1.3"/>`:''}
    ${br?`<polyline points="${line(br,x=>yp(x,176))}" fill="none" stroke="#E5484D" stroke-width="1.3"/>`:''}
    <g class="pg pax">${ax}</g>`;}

function proTelDraw(S){const t=$('#stBody .dtel.ptel');if(!t)return;const L=S.laps.filter(l=>l.complete);const lap=L.find(l=>l.i===LS.get('pdl:'+S.id,S.best?.i))||S.best||L[0];if(!lap)return;
  // drawn at the real width of the box, so the numbers keep their shape on every screen
  const sv=t.querySelector('svg');const W=Math.max(320,Math.round(sv.getBoundingClientRect().width)||900);sv.setAttribute('viewBox',`0 0 ${W} 230`);sv.innerHTML=proTelSVG(S,lap,W);}
(function(){const dd=dashDraw;window.dashDraw=dashDraw=function(S){dd(S);try{proTelDraw(S);}catch(e){console.error(e);}};})();
(function(){const rs=RENDER.stint;RENDER.stint=()=>{rs();const S=active()?.S;const dash=$('#stBody .dash');if(!S||!dash||!proLook())return;
  try{
    // track facts beside the map
    const m=dash.querySelector('.dmap'),f=proTrackFacts(S);if(m&&f&&!m.querySelector('.pinfo')){m.classList.add('pmapx');m.insertAdjacentHTML('beforeend',`<div class="pinfo">
      <div><span>${tr('Lunghezza')}</span><b>${fx(f.len/1000,3)} km</b></div><div><span>${tr('Curve')}</span><b>${f.corners}</b><small>${f.brakes} ${tr('con frenata')}</small></div>
      <div><span>${tr('Tratto in pieno più lungo')}</span><b>${Math.round(f.straight)} m</b></div><div><span>${tr('Gas pieno')}</span><b>${fx(f.full,0)}%</b><small>${tr('del giro')}</small></div></div>`);dashDraw(S);}
    // the trace: any complete lap, with arrows
    const L=S.laps.filter(l=>l.complete);const t=dash.querySelector('.dtel');
    if(t&&L.length){let k=Math.max(0,L.indexOf(L.find(l=>l.i===LS.get('pdl:'+S.id,S.best?.i))));if(k<0)k=0;
      const draw=()=>{const lap=L[k];LS.set('pdl:'+S.id,lap.i);t.querySelector('.dt').innerHTML=`${tr('Telemetria')}`;
        t.querySelector('.plap b').textContent=`${tr('Giro')} ${lap.num} · ${fmtLap(lap.time)}${lap===S.best?' ★':''}`;
        proTelDraw(S);};
      t.classList.add('ptel');t.insertAdjacentHTML('beforeend',`<div class="plap"><button type="button" class="btn icon" data-k="-1" aria-label="${tr('Giro precedente')}">‹</button><b></b><button type="button" class="btn icon" data-k="1" aria-label="${tr('Giro successivo')}">›</button><button type="button" class="btn pcmp">${tr('Confronta')}</button></div>
        <div class="plg"><span><i style="background:#fff"></i>${tr('Velocità')} (km/h)</span><span><i style="background:#4CC38A"></i>${tr('Gas')} (%)</span><span><i style="background:#E5484D"></i>${tr('Freno')} (%)</span><span><i style="background:rgba(229,53,75,.35)"></i>${tr('frenate')}</span></div>`);
      t.querySelectorAll('.plap [data-k]').forEach(b=>b.onclick=()=>{k=(k+ +b.dataset.k+L.length)%L.length;draw();});
      t.querySelector('.pcmp').onclick=()=>{TW.SA=S;TW.a=L[k].i;TW.auto=false;showView('tele');};
      draw();}
    // the engineer's top findings instead of the lap list and energy (both are further down the page)
    const ai=proAIHTML(S);if(ai){dash.insertAdjacentHTML('beforeend',ai);dash.classList.add('pdash');
      dash.querySelector('.pai-all').onclick=()=>$('#proNav .pn[data-n="eng"]')?.click();}
    // the top speed tile joins the key numbers below
    const st=dashData(S)?.st;const kp=$('#stBody .kpis');if(kp&&st&&Number.isFinite(st.vmax)&&!kp.querySelector('.pvmax'))kp.insertAdjacentHTML('beforeend',`<div class="kpi pvmax"><div class="l">${tr('Velocità max')}</div><div class="v">${fx(st.vmax,0)} <small>km/h</small></div><div class="s">${tr('Giro')} ${S.best.num}</div></div>`);
  }catch(e){console.error(e);}};})();
