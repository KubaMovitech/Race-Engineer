// ================= SAVED DATA: nothing is lost in silence =================
// History, notes, tests, pairings and settings are in the browser's storage, which can be full or be cleared.
//  · a save that fails says so (saveFail, called by LS.set and IDB.put in ui1.js) and stays on screen until closed;
//  · the browser is asked not to clear this data by itself (navigator.storage.persist);
//  · with the bridge, a copy goes to a file on this PC a little after each change (bridge/backup.go) and can be put back
//    from Personalizza; a browser that starts from nothing is offered the last copy.
const BK={id:'',n:-1,at:0,err:'',busy:false};
const bkOn=()=>isBridgeHost()&&!/^#(ov|tv)/.test(location.hash);
function bkData(){const o={};for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k.startsWith('pitwall:')&&k!=='pitwall:bk:id')o[k]=localStorage.getItem(k);}return o;}
// data = {key: text} of a copy; the keys that are not in it stay as they are
function bkPut(j){if(!j||typeof j.data!=='object'||!j.data||Array.isArray(j.data))throw new Error('copia non valida');let n=0;
  for(const [k,v] of Object.entries(j.data)){if(!k.startsWith('pitwall:')||typeof v!=='string')continue;JSON.parse(v);localStorage.setItem(k,v);n++;}
  if(!n)throw new Error('la copia è vuota');return n;}
async function bkSave(force){if(!bkOn()||BK.busy||(!force&&LS.n===BK.n))return false;BK.busy=true;const n=LS.n;
  try{const r=await (await fetch('/backup?id='+BK.id,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({app:'data-engineer',v:1,ver:APP_VERSION,data:bkData()})})).json();
    if(!r.ok)throw new Error(r.error);BK.n=n;BK.at=r.t*1000;BK.err='';}
  catch(e){BK.err=e.message||String(e);}
  BK.busy=false;bkLine();return !BK.err;}
const bkWhen=t=>{const d=new Date(t),p=x=>String(x).padStart(2,'0');return `${p(d.getDate())}/${p(d.getMonth()+1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;};
function bkLine(){const el=$('#bkAuto');if(!el)return;el.hidden=!bkOn();if(!bkOn())return;
  el.querySelector('span').textContent=BK.err?tr('Copia automatica non riuscita')+': '+BK.err:BK.at?tr('Copia automatica su questo PC')+': '+bkWhen(BK.at):tr('Copia automatica su questo PC: parte dopo la prima modifica');}
async function bkRestore(name){const j=await (await fetch('/backup?name='+encodeURIComponent(name),{cache:'no-store'})).json();const n=bkPut(j);toast(`${tr('Copia ripristinata')}: ${n} ${tr('voci')}`);setTimeout(()=>location.reload(),900);}
const bkFiles=async()=>{const r=await (await fetch('/backup',{cache:'no-store'})).json();if(!r.ok)throw new Error(r.error);return r;};
async function bkOpen(){let r;try{r=await bkFiles();}catch(e){return saveFail(tr('Le copie non si leggono')+': '+e.message);}
  let m=$('#mBackup');if(!m){m=document.createElement('div');m.className='modal';m.id='mBackup';m.hidden=true;document.body.appendChild(m);}
  m.innerHTML=`<div class="mbox"><div class="panel-h"><h2>${tr('Ripristina una copia')}</h2><button class="btn" type="button" data-close>${tr('Chiudi')}</button></div>
    <p class="muted small">${tr('Riporta impostazioni, note, prove e storico com\'erano in quel momento. Quello che hai salvato dopo, sulle stesse voci, viene sostituito. Le telemetrie non cambiano.')}</p>
    ${r.files.length?`<div class="bklist">${r.files.map(f=>`<div class="lvrow"><span>${bkWhen(f.t*1000)}${f.n.startsWith(BK.id)?'':` <small class="muted">${tr('altro browser o dati persi')}</small>`}</span><small class="muted">${mb(f.s)}</small><button type="button" class="btn" data-n="${esc(f.n)}">${tr('Ripristina')}</button></div>`).join('')}</div>`:`<p>${tr('Nessuna copia: la prima parte poco dopo una modifica.')}</p>`}
    <p class="muted small">${tr('Cartella')}: <span class="mono">${esc(r.dir)}</span></p></div>`;
  m.querySelectorAll('[data-n]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{await bkSave(true);await bkRestore(b.dataset.n);}catch(e){b.disabled=false;saveFail(tr('Copia non ripristinata')+': '+e.message);}});
  openModal('#mBackup');}
(function(){if(window.MURETTO_PAGE)return;
  try{navigator.storage?.persist?.().catch(()=>{});}catch(e){}
  const row=$('#bkExport')?.closest('.setrow');if(row&&!$('#bkAuto')){row.insertAdjacentHTML('afterend',`<section class="setrow" id="bkAuto" hidden><div><h3>${tr('Copia automatica')}</h3><p><span></span></p></div><div class="setctl"><button class="btn" type="button" id="bkNow">${tr('Copia adesso')}</button><button class="btn" type="button" id="bkList">${tr('Ripristina…')}</button></div></section>`);
    $('#bkNow').onclick=async()=>{if(await bkSave(true))toast(tr('Copia salvata su questo PC'));};$('#bkList').onclick=bkOpen;}
  if(!bkOn())return;
  BK.id=LS.get('bk:id','');const fresh=!/^[0-9a-f]{6}$/.test(BK.id);
  if(fresh){BK.id=[...crypto.getRandomValues(new Uint8Array(3))].map(x=>x.toString(16).padStart(2,'0')).join('');LS.set('bk:id',BK.id);}
  bkLine();
  // a browser without anything of its own, and copies on this PC: probably the data was cleared
  setTimeout(async()=>{let r;try{r=await bkFiles();}catch(e){return;}const mine=r.files.find(f=>f.n.startsWith(BK.id));if(mine){BK.at=mine.t*1000;bkLine();}
    if(fresh&&!LS.get('hist',null)&&r.files.length)stickyToast(tr('In questo browser non c\'è lo storico, ma su questo PC c\'è una copia del')+' '+bkWhen(r.files[0].t*1000),tr('Vedi le copie'),bkOpen);},4000);
  setTimeout(()=>bkSave(),30000);setInterval(()=>{if(LS.n!==BK.n)bkSave();},180000);
  addEventListener('visibilitychange',()=>{if(document.hidden)bkSave();});
})();
