// ================= DRIVER COACH: brakes, TC and pedals corner by corner =================
// The numbers and the advice are in events.js (evCorners, evAdvice, evSummary): every good lap of the session, corner by
// corner. Here: what to do first, then the table with the medians. A row opens that corner in Telemetria.

function coPedals(S,R){const el=$('#coPed');if(!el)return;const n0=t=>el.innerHTML=`<div class="note">${t}</div>`;if(!S)return el.innerHTML='';
  const laps=enLaps(S);if(laps.length<3)return n0(`${tr('Servono almeno 3 giri confrontabili')} (${tr('qui')} ${laps.length}).`);
  const base=laps.reduce((a,b)=>b.time<a.time?b:a);let X;try{X=evCorners(S,laps,base);}catch(e){console.error(e);return n0(tr('Dati non sufficienti in questo file.'));}
  // a reference of another session is read the same way, one lap
  let RR=null;if(R&&R.S!==S)try{RR=evCorners(R.S,[R.lap],R.lap);}catch(e){}
  const f=(v,d=2)=>Number.isFinite(v)?v.toFixed(d).replace('.',','):'—';const A=X.corners.map(c=>({c,L:evAdvice(c,{has:X.has,ref:evRefRow(RR,c)})}));
  const lead=a=>Number.isFinite(a.cost)?a.cost:0;
  const cards=A.map(({c,L})=>({c,L:L.filter(a=>a.lv>=1)})).filter(x=>x.L.length).sort((a,b)=>Math.max(...b.L.map(z=>z.lv))-Math.max(...a.L.map(z=>z.lv))||b.L.reduce((s,z)=>s+lead(z),0)-a.L.reduce((s,z)=>s+lead(z),0));
  const why={giri:tr('letto dalla differenza tra i tuoi giri'),sti:tr('stima dalla frenata'),mis:''};
  const adv=a=>`<li class="lv${a.lv}"><div class="cpa"><span class="cpt">${tr(EV_AR[a.ar])}</span><b>${esc(a.t)}</b>${a.cost>=0.005?`<em title="${esc(why[a.src])}">${tr('circa')} ${f(a.cost)} s</em>`:''}</div><small>${esc(a.ev)}</small></li>`;
  const N=6;const card=({c,L})=>`<article class="cpc" data-d="${c.dApex}"><header><b>T${c.k}</b><span>${esc(tr(c.cls))} · ${Math.round(c.vMin)} km/h</span><button type="button" class="btn sm" data-go="${c.dApex}">${tr('Vedi in Telemetria')}</button></header><ul>${L.map(adv).join('')}</ul></article>`;
  const sum=evSummary(X);const H=X.has,noDuck=!H.tc;
  // the table: only the columns the file can fill
  const lk=c=>{const a=c.hit('lockF'),b=c.hit('lockR');return !H.lock?'—':a||b?[a?`${tr('ant.')} ${a}`:'',b?`${tr('post.')} ${b}`:''].filter(Boolean).join(' · ')+`<small>/${c.n}</small>`:'0';};
  const cols=[[tr('Curva'),c=>`<b>T${c.k}</b><small>${Math.round(c.vMin)} km/h</small>`,'l'],[tr('Giri con bloccaggi'),lk],
    [tr('Picco del freno')+' s',c=>{const r=c.med('rise');return c.noBrake?'—':`<span class="${r>0.5?'w2':r>0.35?'w1':''}">${f(r)}</span>`;},'',tr('dal primo tocco al 90% del picco, mediana; una frenata iniziata a ruote già girate non si conta')],
    [tr('Decelerazione')+' g',c=>c.noBrake||!Number.isFinite(c.decBest)?'—':`${f(c.med('dec')/9.81)}<small>/ ${f(c.decBest/9.81)}</small>`,'',tr('media della frenata: di solito / nei giri migliori')],
    ...(X.corners.some(c=>Number.isFinite(c.med('bias')))?[[tr('Freno davanti')+' %',c=>f(c.med('bias'),1),'',tr('quota della pressione davanti nel punto di freno massimo: contiene ripartizione e migrazione; quando dietro frena anche il recupero ibrido sale, soprattutto nelle frenate leggere')]]:[]),
    ...(H.abs==='mis'?[['ABS s',c=>f(c.med('abs'))]]:[]),
    ...(H.tc==='mis'?[['TC s',c=>{const u=c.med('cut');return `${f(c.med('tc'))}${Number.isFinite(u)&&c.med('tc')>0?`<small>−${Math.round(u)}% ${tr('gas')}</small>`:''}`;},'',tr('secondi in cui il TC è acceso e quanto gas toglie in media')]]:[]),
    [tr('Giri con pattinamento'),c=>H.spin?(c.hit('spin',0.08)?`${c.hit('spin',0.08)}<small>/${c.n}</small>`:'0'):'—'],
    [tr('Senza pedali')+' s',c=>{const v=c.med('coast');return `<span class="${v>=0.6&&c.fitCoast.ok?'w2':''}">${f(v)}</span>`;}],
    [tr('Giri con LICO'),c=>c.hit('lico')?`${c.hit('lico')}<small>/${c.n}</small>`:'0']];
  el.innerHTML=`<div class="cps">${sum.map(s=>`<span>${esc(s.t)}</span>`).join('')}${noDuck?`<span class="muted">${tr('TC e ABS')}: ${esc(tr(EV_NODUCK))}</span>`:''}</div>
    ${cards.length?`<div class="cpg">${cards.slice(0,N).map(card).join('')}</div>${cards.length>N?`<details class="cpm"><summary>${tr('Altre curve')} (${cards.length-N})</summary><div class="cpg">${cards.slice(N).map(card).join('')}</div></details>`:''}`:`<div class="note">${tr('Freni, TC e pedali in ordine in tutte le curve: nessun consiglio che si ripeta nei tuoi giri.')}</div>`}
    <div class="tw"><table class="cptb"><thead><tr>${cols.map(([h,,l,t])=>`<th class="${l||''}"${t?` title="${esc(t)}"`:''}>${h}</th>`).join('')}</tr></thead><tbody>${X.corners.map(c=>`<tr data-go="${c.dApex}" tabindex="0">${cols.map(([,q,l])=>`<td class="${l||''}">${q(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <p class="muted small">${laps.length} ${tr('giri confrontabili, valori mediani. Il costo compare solo quando si vede: dalla differenza tra i tuoi giri (almeno 6, legame chiaro) o dalla fisica della frenata.')}</p>`;
  const go=d=>{TW.SA=S;TW.a=base.i;TW.auto=true;TW.SB=null;proGo('tel');const D=TW.D,c=D&&D.corners.reduce((b,x)=>!b||Math.abs(x.dApex-d)<Math.abs(b.dApex-d)?x:b,null);if(c){twZoomCorner(c);$('#twEvs')?.scrollIntoView({block:'start'});}};
  el.querySelectorAll('[data-go]').forEach(b=>{b.onclick=()=>go(+b.dataset.go);if(b.tagName==='TR')b.onkeydown=e=>{if(e.key==='Enter')b.click();};});}

(function(){const st=document.createElement('style');st.textContent=`
.cps{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}.cps span{padding:6px 12px;border:1px solid var(--line);border-radius:var(--r2);font-size:var(--t3);background:rgba(255,255,255,.02)}
.cpg{display:grid;grid-template-columns:repeat(auto-fill,minmax(420px,1fr));gap:12px;margin-bottom:14px}.cpc{border:1px solid var(--line);border-radius:var(--r3);padding:12px 14px;background:rgba(255,255,255,.02)}
.cpc header{display:flex;align-items:center;gap:10px;margin-bottom:8px}.cpc header>b{font-size:var(--t4);color:var(--gold)}.cpc header>span{color:var(--muted);font-size:var(--t3)}.cpc header .btn{margin-left:auto}
.cpc ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:10px}.cpa{display:flex;align-items:flex-start;gap:8px;line-height:1.35}.cpa b{font-weight:600;font-size:var(--t3);flex:1}.cpa em{font:600 var(--t2) var(--f-mono);font-style:normal;color:var(--bad);white-space:nowrap}
.cpt{flex:none;font-size:var(--t1);padding:1px 8px;border-radius:var(--r2);border:1px solid var(--line);color:var(--muted);margin-top:1px}.lv2 .cpt{border-color:var(--warn);color:var(--warn)}.cpc small{display:block;color:var(--muted);font-size:var(--t2);line-height:1.4;margin-top:3px}
.cpm{margin-bottom:14px}.cpm summary{cursor:pointer;margin-bottom:10px}
.cptb td,.cptb th{text-align:right;white-space:nowrap}.cptb th{white-space:normal;vertical-align:bottom}.cptb .l{text-align:left}.cptb td small{color:var(--muted);margin-left:6px}.cptb tr[data-go]{cursor:pointer}.cptb tr[data-go]:is(:hover,:focus-visible) td{background:rgba(237,195,124,.07)}
.cptb .w1{color:var(--warn)}.cptb .w2{color:var(--bad)}
`;document.head.appendChild(st);})();
