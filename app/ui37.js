// ================= MURETTO: team without codes, and what we took from the LMU Drive live timing =================

// ---------- 1. the team: one invite link instead of codes to copy ----------
// The code still exists (it is what links the bridges of the team), but nobody has to see it: the engineer sends a
// link, the teammate opens it on his PC with Data Engineer running, and both the page and his bridge join the team.
// The same app is also a web page (GitHub Pages, from the root of the repository: the published version).
// Whoever follows the race as engineer opens this link in any browser: no program to install. The team code stays
// after the «#», which browsers never send to the server; the data arrive encrypted from the team server.
const WEB_URL='https://kubamovitech.github.io/Race-Engineer/';
function engineerUrl(){const c=LS.get('live:team','');return c?WEB_URL+'Muretto.html#muretto&t='+encodeURIComponent(c):'';}
function teamInviteUrl(){const c=LS.get('live:team','');return c?'http://localhost:8790/#join&t='+encodeURIComponent(c):'';}
function teamInvite(){inviteFriend();}
// opening an invite link
(function(){const m=/^#(join|muretto)&t=(.+)$/.exec(location.hash);if(!m)return;let code='';try{code=decodeURIComponent(m[2]).trim();}catch(e){}if(m[1]==='muretto'&&!window.MURETTO_PAGE&&!isBridgeHost()&&/^https?:$/.test(location.protocol)){location.replace('Muretto.html'+location.hash);return;}
  history.replaceState(null,'',location.pathname);const eng=m[1]==='muretto';
  if(!teamParse(code)){setTimeout(()=>toast(tr('Link della squadra non valido')),900);return;}
  LS.set('live:team',code);LS.set('tab','live');
  // engineer link: only this page joins (a bridge on this PC, if any, is left as it is), engineer profile, Muretto on
  if(eng){LS.set('live:off',false);LS.set('mu:prof','ingegnere');LS.set('live:notif','all');LS.set('live:sub','ops');liveStart();setTimeout(()=>toast(tr('Sei nel Muretto della squadra')),900);return;}
  if(isBridgeHost())bridgeTeam(code).then(()=>{toast(tr('Sei nella squadra: il bridge si riavvia con il nuovo collegamento'));setTimeout(()=>location.reload(),4000);}).catch(()=>{toast(tr('Sei nella squadra'));liveStart();});
  else{liveStart();setTimeout(()=>toast(tr('Sei nella squadra')),900);}})();
// the page knows the team but the bridge of this PC does not (first start, reinstall): give it the same team, once
(function(){if(!isBridgeHost())return;const c=LS.get('live:team','');if(!c||LS.get('team:synced','')===c)return;
  fetch('/team',{cache:'no-store'}).then(r=>r.json()).then(st=>{LS.set('team:synced',c);if(st&&!st.team)bridgeTeam(c).then(()=>toast(tr('Bridge collegato alla squadra'))).catch(()=>{});}).catch(()=>{});})();
// the Squadra menu: shows the team instead of a generic label; simpler words
(function(){const sk=liveSkeleton;window.liveSkeleton=liveSkeleton=function(){const fresh=!$('#v-live')?.dataset.ok;sk();if(!fresh)return;
  const t=teamParse(LS.get('live:team',''));const sum=$('#v-live details.menu>summary');if(sum){sum.innerHTML=t?`<span class="tmdot"></span>${esc(t.n||tr('Squadra'))} ▾`:`${tr('Collega squadra')} ▾`;sum.classList.toggle('on',!!t);}
  const menu=$('#v-live details.menu');if(menu&&!$('#lvInviteLink')){const b=document.createElement('button');b.type='button';b.id='lvInviteLink';b.className='btn primary';b.textContent=tr('Invita con link');b.onclick=inviteFriend;menu.before(b);}
  const j=$('#lvJoin');if(j)j.textContent=tr('Entra in una squadra');
  const c=$('#lvCode');if(c){c.textContent=tr('Invita un compagno');c.onclick=teamInvite;}
  const n=$('#lvNew');if(n&&t)n.textContent=tr('Crea un\'altra squadra');
  // the strip with every car on the lap, visible in every tab of the Muretto
  $('#lvSess')?.insertAdjacentHTML('afterend','<div id="lvStrip" class="lvstrip" aria-label="'+esc(tr('Posizioni sul giro'))+'"></div>');};})();

// ---------- 2. every car on the lap, in one strip ----------
function lvStripHTML(){const sc=LIVE.sc;const I=sc?.i||{};const len=I.lapDist;if(!sc||!(len>0))return '';const rows=liveRows(sc);const riv=typeof liveRivals==='function'?liveRivals():[];
  const me=rows.find(r=>r.veh===LIVE.focus);
  // cars closer than a bubble's width go on the next line down, so their numbers never sit on top of each other
  const R=rows.filter(r=>!r.gar).map(r=>({r,f:Math.max(0,Math.min(1,(r.ld||0)/len))})).sort((a,b)=>a.f-b.f);const lane=[];let nl=1;const th=Math.max(0.03,36/Math.max(200,($('#lvStrip')?.clientWidth||900)-20));
  R.forEach(o=>{let k=0;while(k<3&&lane[k]!=null&&o.f-lane[k]<th)k++;if(k>=3)k=2;lane[k]=o.f;o.k=k;nl=Math.max(nl,k+1);});
  return `<div class="lsbar" style="height:${30+(nl-1)*24}px"><i class="sf" title="${esc(tr('Traguardo'))}"></i>${R.map(({r,f,k})=>{const us=r.veh===LIVE.focus,rv=riv.includes(r.veh);
    return `<span class="lsc${us?' us':''}${rv?' rv':''}${r.inPit?' pit':''}${me&&r.cls===me.cls?' cl':''}" style="left:${(f*100).toFixed(2)}%;--c:${LV_CLS(r.cls)};--k:${k}" title="${esc(`P${r.pos} · ${r.drv} · ${r.label||r.veh}`)}">${r.pos}</span>`;}).join('')}</div>`;}
(function(){const rl=renderLive;window.renderLive=renderLive=function(force){rl(force);const el=$('#lvStrip');if(!el||curView()!=='live')return;try{const h=lvStripHTML();if(el.dataset.h!==h){el.innerHTML=h;el.dataset.h=h;}}catch(e){}};})();

// ---------- 3. the leaderboard: last 3 laps of energy, trend, incidents ----------
// consumption of each of the last 3 laps (virtual energy, or fuel when the car has none), in % of the tank
function last3(veh){const L=fLaps(veh);const pick=L.some(l=>l[9]>0)?9:8;const out=[];
  for(let i=L.length-1;i>0&&out.length<3;i--){const a=L[i-1],b=L[i];if(b[0]!==a[0]+1||b[3]||a[3])continue;const d=a[pick]-b[pick];if(d>0&&d<0.3)out.unshift(d*100);}
  return {v:out,k:pick===9?'VE':'B'};}
function incidents(){const n={};const rows=liveRows(LIVE.sc);const byDrv=d=>rows.find(r=>r.drv===d)?.veh||Object.entries(LIVE.field?.cars||{}).find(([,c])=>c.drivers?.includes(d)||c.name===d)?.[0];
  (LIVE.field?.stream||[]).forEach(e=>{if(e.tag!=='Incident')return;const v=byDrv(e.drv);if(v)n[v]=(n[v]||0)+1;});return n;}
(function(){const lb=lvBoard;window.lvBoard=lvBoard=function(x){lb(x);const t=$('#lvStand table');if(!t||t.querySelector('th.l3'))return;
  const hr=t.querySelector('thead tr');if(!hr)return;
  hr.insertAdjacentHTML('beforeend',`<th class="l3" title="${esc(tr('Consumo di ognuno degli ultimi 3 giri (energia virtuale, o benzina se l\'auto non ne ha), in % del serbatoio'))}">${tr('Ultimi 3')}</th><th title="${esc(tr('Ultimo giro meno la media degli ultimi 5: negativo = sta andando più forte'))}">${tr('Tend.')}</th><th title="${esc(tr('Contatti segnalati dal gioco in questa sessione'))}">Inc</th>`);
  const inc=incidents();const rows=liveRows(LIVE.sc);
  t.querySelectorAll('tbody tr[data-car]').forEach(tr_=>{const veh=tr_.dataset.car;const r=rows.find(z=>z.veh===veh);let l3={v:[]},trd=NaN;try{l3=last3(veh);const s=carStats(veh,r);trd=s.lastT-s.pace5;}catch(e){}
    const c=l3.v.length?`<span class="l3v"><em>${l3.k}</em>${l3.v.map(v=>numIt(v,2)).join(' ')}</span>`:'<span class="muted">—</span>';
    const td=Number.isFinite(trd)&&Math.abs(trd)<20?`<b class="${trd<-0.05?'pos':trd>0.05?'neg':''}">${trd>0?'+':''}${numIt(trd,2)}</b>`:'<span class="muted">—</span>';
    const ni=inc[veh]||0;tr_.insertAdjacentHTML('beforeend',`<td class="l3">${c}</td><td>${td}</td><td>${ni?`<b class="${ni>=3?'neg':''}">${ni}</b>`:'<span class="muted">0</span>'}</td>`);});};})();

(function(){const st=document.createElement('style');st.textContent=`
.lvstrip:empty{display:none}.lvstrip{margin:10px 0 2px;padding:14px 10px 8px}
.lsbar{position:relative;height:30px;border-top:2px solid rgba(255,255,255,.18);margin:0 10px}
.lsbar .sf{position:absolute;left:0;top:-8px;width:3px;height:14px;background:repeating-linear-gradient(0deg,#fff 0 3px,#000 3px 6px)}
.lsc{position:absolute;top:calc(-12px + var(--k,0) * 24px);transform:translateX(-50%);min-width:24px;height:22px;padding:0 4px;border-radius:var(--r3);background:var(--bg);border:2px solid var(--c);color:var(--ink);font:600 var(--t1)/18px var(--f-mono);text-align:center;opacity:.55}
.lsc.cl{opacity:1}.lsc.rv{opacity:1;box-shadow:0 0 0 2px #F2C230}.lsc.pit{top:6px;opacity:.35}
.lsc.us{opacity:1;z-index:2;background:var(--c);color:#0e0c09;transform:translateX(-50%) scale(1.2);box-shadow:0 0 0 2px #0e0c09,0 0 0 3px var(--c)}
td.l3{white-space:nowrap}.l3v{font:var(--t1) var(--f-mono)}.l3v em{font-style:normal;font-size:var(--t1);color:var(--muted);margin-right:5px}
details.menu>summary.on{color:var(--ink)}.tmdot{display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--good);margin-right:7px;box-shadow:0 0 8px var(--good);vertical-align:1px}`;document.head.appendChild(st);})();
