// ================= TELEMETRIA: every recorded signal (3.2) =================
// The top of the page keeps the essentials; here is the rest: all the signals of the two laps, in the groups of the catalogue
// (channels.js), with a search, the value at the cursor or over the lap, and one click to draw any of them in the charts.
const twSignals=D=>D.sig||=[chOwn(D.gA.S,true),D.gB?chOwn(D.gB.S,true):new Map()];
// the name a row has in the charts: «4:…» for the four wheels
function twSigId(e){const n=Object.values(e.ch)[0];return '' in e.ch?n:'4:'+n.replace(/ (FL|FR|RL|RR)\b/,' #');}
const twListNow=()=>LS.get('tw:list',null)||TW_PRE[LS.get('tw:pre','pil')]||TW_PRE.pil;
function twListSet(D,id,on){const L=[...twListNow()],k=L.indexOf(id);if(on&&k<0)L.push(id);if(!on&&k>=0)L.splice(k,1);LS.set('tw:list',L);
  $$('#twPre button').forEach(x=>x.setAttribute('aria-pressed','false'));TW.tr.set(D,twPanels(D,L),true);twListMarks();}
// the same signal can be ticked in the menu and in the table: both follow the list
function twListMarks(){const L=twListNow();$$('#twBody [data-sig]').forEach(b=>{const on=L.includes(b.dataset.sig);if(b.type==='checkbox')b.checked=on;else{b.setAttribute('aria-pressed',on);b.textContent=on?'nel grafico':'disegna';}});}

const TW_CALC=['@delta','@power','@gsum','@speedD'];
function twPicker(D){const box=$('#twChList'),q=$('#twQ');if(!box)return;const [A]=twSignals(D),G=Object.fromEntries(CH_GROUPS);
  const line=(id,l,u)=>`<label class="chk"><input type="checkbox" data-sig="${esc(id)}"> ${esc(l)}${u?` <span class="muted">${esc(u)}</span>`:''}${id.startsWith('4:')?' <span class="muted">· 4 ruote</span>':''}</label>`;
  const draw=()=>{const s=q.value.trim(),w=s.toLowerCase(),calc=TW_CALC.filter(n=>(D.gB||!/@delta|@speedD/.test(n))&&(!w||twMeta(n)[0].toLowerCase().includes(w)));let g='';
    const h=chRows([A],null,s).map(R=>{const e=A.get(R.id),t=R.g!==g?`<h4>${esc(G[g=R.g])}</h4>`:'';return t+line(twSigId(e),R.label,R.unit);}).join('');
    box.innerHTML=(calc.length?`<h4>Calcolati</h4>${calc.map(n=>line(n,...twMeta(n))).join('')}`:'')+h||'<p class="muted">Nessun dato con questo nome</p>';twListMarks();};
  draw();q.oninput=draw;box.onchange=e=>{const c=e.target.closest('[data-sig]');if(c)twListSet(D,c.dataset.sig,c.checked);};}

const TWX={g:LS.get('tw:grp','gom'),q:'',lap:false,rows:[],vis:false};
function twAllData(D){const el=$('#twAll');if(!el)return;const M=twSignals(D),has=!!D.gB;if(!M[0].size){el.hidden=true;return;}
  const n=g=>chRows(M,g,'').length,groups=CH_GROUPS.filter(g=>n(g[0]));if(!groups.some(g=>g[0]===TWX.g))TWX.g=groups[0][0];el.hidden=false;
  el.innerHTML=`<div class="panel-h"><h3>Tutti i dati</h3><span class="muted small" id="twAllAt"></span><span class="sp"></span>
      <span class="seg" id="twAllM"><button type="button" data-v="0">Al cursore</button><button type="button" data-v="1">Media del giro</button></span>
      <input type="search" id="twAllQ" placeholder="Cerca un dato" aria-label="Cerca tra tutti i dati" value="${esc(TWX.q)}"></div>
    <div class="seg twgrp" id="twAllG">${groups.map(([k,l])=>`<button type="button" data-g="${k}">${esc(l)} <small>${n(k)}</small></button>`).join('')}</div><div id="twAllT"></div>`;
  const press=()=>{$$('#twAllG button').forEach(b=>b.setAttribute('aria-pressed',!TWX.q.trim()&&b.dataset.g===TWX.g));$$('#twAllM button').forEach(b=>b.setAttribute('aria-pressed',(b.dataset.v==='1')===TWX.lap));};
  const table=()=>{press();const q=TWX.q.trim(),L=chRows(M,q?null:TWX.g,q),one=L.filter(R=>!/#/.test(R.id)),four=L.filter(R=>/#/.test(R.id));TWX.rows=[];
    // each number keeps its element: moving the cursor changes only the words
    const cell=(R,w,B)=>{const e=M[B?1:0].get(R.id),name=e?.ch[w];if(!name)return '';TWX.rows.push({R,name,B,k:TWX.rows.length});return `<span data-k="${TWX.rows.length-1}"></span>`;};
    const add=R=>{const e=M[0].get(R.id);return e?`<button type="button" class="btn" data-sig="${esc(twSigId(e))}"></button>`:'';};
    const nm=R=>`<td title="${esc(R.names[0])}">${esc(R.label)}${R.unit?` <small>${esc(R.unit)}</small>`:''}</td>`;
    $('#twAllT').innerHTML=(four.length?`<table class="twall w"><thead><tr><th>Ruote${has?' <small><i class="b">B</i> tu · <i class="a">A</i> riferimento</small>':''}</th><th>Ant. sx</th><th>Ant. dx</th><th>Post. sx</th><th>Post. dx</th><th></th></tr></thead><tbody>${four.map(R=>`<tr>${nm(R)}${TW4.map(w=>`<td><b class="b">${cell(R,w,0)}</b>${has?`<b class="a">${cell(R,w,1)}</b>`:''}</td>`).join('')}<td>${add(R)}</td></tr>`).join('')}</tbody></table>`:'')
      +(one.length?`<table class="twall"><thead><tr><th>Auto</th><th>${has?'B · tu':'Valore'}</th>${has?'<th>A · riferimento</th><th>Δ</th>':''}<th>Minimo</th><th>Massimo</th><th></th></tr></thead><tbody>${one.map(R=>{const b=cell(R,'',0),kb=TWX.rows.length-1,a=has?cell(R,'',1):'',ka=TWX.rows.length-1;
        return `<tr>${nm(R)}<td><b class="b">${b}</b></td>${has?`<td><b class="a">${a}</b></td><td>${a&&b?`<span data-d="${kb},${ka}"></span>`:''}</td>`:''}${twRange(D,M[0].get(R.id)?.ch[''],R)}<td>${add(R)}</td></tr>`;}).join('')}</tbody></table>`:'')
      ||'<p class="muted">Nessun dato con questo nome</p>';
    twListMarks();twAllCursor(D,TW.cur??0,twBIdx(D,TW.cur??0),true);};
  $('#twAllG').onclick=e=>{const b=e.target.closest('button');if(!b)return;TWX.g=b.dataset.g;TWX.q='';$('#twAllQ').value='';LS.set('tw:grp',TWX.g);table();};
  $('#twAllM').onclick=e=>{const b=e.target.closest('button');if(b){TWX.lap=b.dataset.v==='1';press();twAllCursor(D,TW.cur??0,twBIdx(D,TW.cur??0),true);}};
  $('#twAllQ').oninput=e=>{TWX.q=e.target.value;table();};
  $('#twAllT').onclick=e=>{const b=e.target.closest('[data-sig]');if(b)twListSet(D,b.dataset.sig,b.getAttribute('aria-pressed')!=='true');};
  TWX.ob?.disconnect();TWX.ob=new IntersectionObserver(E=>{TWX.vis=E[E.length-1].isIntersecting;if(TWX.vis)twAllCursor(D,TW.cur??0,twBIdx(D,TW.cur??0),true);});TWX.ob.observe(el);table();}
// lowest and highest value of your lap, in the units of the page
function twRange(D,name,R){const a=name&&twArr(D.gA,name);if(!a)return '<td></td><td></td>';let lo=Infinity,hi=-Infinity;for(let i=0;i<D.n;i++){const v=a[i];if(v<lo)lo=v;if(v>hi)hi=v;}return hi>=lo?`<td>${twFmt(lo,R.dec)}</td><td>${twFmt(hi,R.dec)}</td>`:'<td></td><td></td>';}
function twAllCursor(D,i,j,now){const T=$('#twAllT');if(!T||!now&&(!TWX.vis||TWX.lap))return;if(!now){TWX.at=[D,i,j];if(TWX.raf)return;TWX.raf=requestAnimationFrame(()=>{TWX.raf=0;if(TW.D===TWX.at[0])twAllCursor(...TWX.at,true);});return;}
  const V=TWX.rows.map(r=>{if(TWX.lap){const S=r.B?TW.SB:TW.SA;return chLapMean(S,S?.laps.find(l=>l.i===(r.B?TW.b:TW.a)),r.name);}const a=twArr(r.B?D.gB:D.gA,r.name);return a?a[r.B?j??i:i]:NaN;});
  T.querySelectorAll('[data-k]').forEach(e=>{const r=TWX.rows[e.dataset.k],t=twFmt(V[e.dataset.k],r.R.dec);if(e.textContent!==t)e.textContent=t;});
  T.querySelectorAll('[data-d]').forEach(e=>{const [b,a]=e.dataset.d.split(','),d=V[b]-V[a],R=TWX.rows[b].R,t=Number.isFinite(d)&&Math.abs(d)>=Math.pow(10,-R.dec)/2?twSg(d,R.dec):'';if(e.textContent!==t)e.textContent=t;});
  const h=$('#twAllAt');if(h)h.textContent=TWX.lap?'giro intero':`a ${Math.round(D.gA.d[i])} m`;}
