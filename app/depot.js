// ================= THE ARCHIVE =================
// With the program, what the app remembers lives in a folder of this PC (bridge/store.go) and not in the browser. The page
// arrives with everything written inside (window.DE_STORE, body.html), so LS.get and LS.set answer at once as they always
// did; a change is sent as it is made, one request at a time. Without the program — the file opened by hand, the
// engineer's page, a simulation — nothing changes: the browser keeps the data.
//  · other windows: told by /live (depotLive); a window that gets the focus asks if something changed (depotPull);
//  · the program is closed: the changes wait in this browser ('depot:wait:<page>') and leave when it answers again;
//  · the pages for OBS read and never write;
//  · the first time, what is in this browser is added (depotMove), read again and compared. It is not deleted.
const DEPOT={on:false,ro:false,id:'',rev:0,page:Math.random().toString(36).slice(2,8),m:new Map(),q:new Map(),out:new Map(),own:new Map(),busy:false,fail:0,kept:[],moved:null};
// what describes the files kept in this very browser stays with them
const DEPOT_HERE=new Set(['pitwall:files:meta','pitwall:lib:auto','pitwall:bk:id']);
// when both have the entry the archive wins; these are collections, and are joined one by one
const DEPOT_JOIN=new Set(['hist','suhist','sesSetup','src:pairs','ld:seen','eng:tests','real'].map(k=>'pitwall:'+k));
const depotHas=k=>DEPOT.on&&!DEPOT_HERE.has(k);
function rawGet(k){return depotHas(k)?DEPOT.m.get(k)??null:localStorage.getItem(k);}
function rawSet(k,v){if(!depotHas(k))return localStorage.setItem(k,v);DEPOT.m.set(k,v);if(DEPOT.ro)return;DEPOT.q.set(k,{v,at:Date.now()});depotSend();}
function rawKeys(){const o=[];for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k.startsWith('pitwall:')&&!depotHas(k))o.push(k);}return DEPOT.on?[...DEPOT.m.keys(),...o]:o;}

const DEPOT_SHUT='Data Engineer è chiuso: le ultime modifiche aspettano in questa finestra e si salvano appena lo riapri.';
// what has not arrived yet, written down in the browser: it survives the page. kept = the entries to remove when it has arrived
function depotKeep(){const set={};for(const [k,x] of [...DEPOT.out,...DEPOT.q])set[k]=[x.at,x.v];if(!Object.keys(set).length)return;const w='depot:wait:'+DEPOT.page;try{localStorage.setItem(w,JSON.stringify({id:DEPOT.id,set}));if(!DEPOT.kept.includes(w))DEPOT.kept.push(w);}catch(e){}}
const depotUnkeep=()=>{for(const w of DEPOT.kept.splice(0))localStorage.removeItem(w);};
async function depotSend(){if(DEPOT.busy||!DEPOT.on||!DEPOT.q.size)return;DEPOT.busy=true;DEPOT.out=DEPOT.q;DEPOT.q=new Map();let again=0;
  try{const body=JSON.stringify({set:Object.fromEntries([...DEPOT.out].map(([k,x])=>[k,x.v]))});
    const a=await fetch('/store?page='+DEPOT.page,{method:'POST',headers:{'Content-Type':'application/json'},body,keepalive:body.length<20000}),r=await a.json();if(!a.ok||r.error)throw new Error(r.error||a.status);
    const bad=r.bad||{},sent=DEPOT.out;DEPOT.out=new Map();for(const k of sent.keys())if(!bad[k])DEPOT.own.set(k,r.rev);
    for(const k in bad){if(bad[k]!=='voce non valida'){if(!DEPOT.q.has(k)&&sent.has(k))DEPOT.q.set(k,sent.get(k));again=15000;}saveFail(tr('Una modifica non è salvata')+': '+bad[k]);}
    if(DEPOT.fail>1)depotSaid();DEPOT.fail=0;if(again)depotKeep();
    else if(!DEPOT.q.size)depotUnkeep();
    if(r.rev===DEPOT.rev+1)DEPOT.rev=r.rev;else if(r.rev!==DEPOT.rev)depotPull();}
  catch(e){for(const [k,x] of DEPOT.out)if(!DEPOT.q.has(k))DEPOT.q.set(k,x);DEPOT.out=new Map();DEPOT.fail++;depotKeep();if(DEPOT.fail===2)stickyToast(tr(DEPOT_SHUT));again=DEPOT.fail<4?1000:4000;}
  DEPOT.busy=false;if(DEPOT.q.size)again?setTimeout(depotSend,again):depotSend();}
function depotSaid(){document.querySelectorAll('#toastStack .sticky').forEach(t=>{if(t.dataset.sticky===tr(DEPOT_SHUT))t.remove();});toast(tr('Modifiche salvate'));}
// everything sent, or false after ms
async function depotFlush(ms=8000){const end=Date.now()+ms;while(DEPOT.on&&(DEPOT.q.size||DEPOT.busy)){if(Date.now()>end)return false;depotSend();await new Promise(r=>setTimeout(r,25));}return true;}

// what another window wrote, as it was at rev; a change of this page is newer if it is still leaving or was saved after that
const depotTake=(k,v,rev)=>{if(!DEPOT.q.has(k)&&!DEPOT.out.has(k)&&!(DEPOT.own.get(k)>rev))DEPOT.m.set(k,v);};
async function depotPull(){if(!DEPOT.on)return;try{const r=await fetch('/store?rev='+DEPOT.rev,{cache:'no-store'});if(r.status!==200)return;const j=await r.json();if(!j.data)return;for(const k in j.data)depotTake(k,j.data[k],j.rev);if(j.rev>DEPOT.rev)DEPOT.rev=j.rev;}catch(e){}}
function depotLive(d){if(!DEPOT.on||!d||!(d.rev>DEPOT.rev))return;if(d.rev!==DEPOT.rev+1||(!d.set&&d.page!==DEPOT.page))return void depotPull();if(d.page!==DEPOT.page)for(const k in d.set)depotTake(k,d.set[k],d.rev);DEPOT.rev=d.rev;}

// two values of a collection: what only the browser has is added to the archive's
function depotJoin(a,b){try{const A=JSON.parse(a),B=JSON.parse(b);if(Array.isArray(A)&&Array.isArray(B)){const has=new Set(A.map(x=>x?.id??JSON.stringify(x))),add=B.filter(x=>!has.has(x?.id??JSON.stringify(x)));return add.length?JSON.stringify([...add,...A]):a;}
    if(A&&B&&typeof A==='object'&&typeof B==='object'&&!Array.isArray(A)&&!Array.isArray(B)&&Object.keys(B).some(k=>!(k in A)))return JSON.stringify({...B,...A});}catch(e){}return a;}
function depotMove(){const moved=[];for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(!k.startsWith('pitwall:')||DEPOT_HERE.has(k))continue;const v=localStorage.getItem(k),cur=DEPOT.m.get(k);
    try{JSON.parse(v);}catch(e){continue;}   // it could not be read before either
    const n=cur==null?v:DEPOT_JOIN.has(k)?depotJoin(cur,v):cur;if(n!==cur){moved.push(k);DEPOT.m.set(k,n);DEPOT.q.set(k,{v:n,at:Date.now()});}}
  DEPOT.moved=moved;return moved.length;}
// the archive is read again from the disk of the PC and compared; only then this browser is no longer the one that counts
async function depotCheck(){if(DEPOT.moved){depotSend();if(!await depotFlush(60000))return;
    try{const j=await (await fetch('/store',{cache:'no-store'})).json(),miss=DEPOT.moved.filter(k=>j.data[k]!==DEPOT.m.get(k)&&!DEPOT.q.has(k)&&!DEPOT.out.has(k));if(j.id!==DEPOT.id||miss.length)throw new Error(miss.length+' '+tr('voci diverse'));
      localStorage.setItem('depot:done',DEPOT.id);if(DEPOT.moved.length>20)toast(tr('Storico, note e impostazioni ora stanno in una cartella di questo PC'));DEPOT.moved=null;}
    catch(e){depotOff(e.message);}}}
// back to the browser, with what changed in the meantime
function depotOff(why){const M=new Map(DEPOT.m);DEPOT.on=false;for(const [k,v] of M)try{localStorage.setItem(k,v);}catch(e){}console.warn('archivio',why);saveFail(tr('I dati restano nel browser: lo spostamento sul PC non è riuscito')+' ('+why+')');}

(function(){const D=window.DE_STORE;if(!D||!D.data||!D.id||window.MURETTO_PAGE)return;
  DEPOT.on=true;DEPOT.id=D.id;DEPOT.rev=D.rev;DEPOT.ro=/^#(ov|tv)/.test(location.hash);for(const k in D.data)DEPOT.m.set(k,D.data[k]);window.DE_STORE=null;
  addEventListener('focus',depotPull);if(DEPOT.ro)return;
  // changes that were waiting for the program: newer than what it has
  for(let i=0;i<localStorage.length;i++){const w=localStorage.key(i);if(!w.startsWith('depot:wait:'))continue;
    try{const x=JSON.parse(localStorage.getItem(w));if(x.id!==D.id)continue;DEPOT.kept.push(w);for(const k in x.set){const [at,v]=x.set[k];if(!(D.t?.[k]>at)&&!(DEPOT.q.get(k)?.at>at)){DEPOT.m.set(k,v);DEPOT.q.set(k,{v,at});}}}catch(e){}}
  if(!DEPOT.q.size)depotUnkeep();
  if(localStorage.getItem('depot:done')!==D.id)depotMove();
  addEventListener('pagehide',depotKeep);addEventListener('load',()=>{DEPOT.moved?depotCheck():depotSend();});})();
