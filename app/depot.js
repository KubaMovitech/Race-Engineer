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
// what describes the setups kept in this very browser stays with them
const DEPOT_HERE=new Set(['pitwall:lib:auto','pitwall:bk:id']);
// when both have the entry the archive wins; these are collections, and are joined one by one
const DEPOT_JOIN=new Set(['hist','suhist','files:meta','files:ref','sesSetup','src:pairs','ld:seen','eng:tests','real'].map(k=>'pitwall:'+k));
const depotHas=k=>DEPOT.on&&!DEPOT_HERE.has(k);
function rawGet(k){return depotHas(k)?DEPOT.m.get(k)??null:localStorage.getItem(k);}
function rawSet(k,v){if(!depotHas(k))return localStorage.setItem(k,v);DEPOT.m.set(k,v);if(DEPOT.ro)return;DEPOT.q.set(k,{v,at:Date.now(),rev:depotKnew(k)});depotSend();}
// what this page knew of the entry when it changed it; a change still leaving was made on the same ground
const depotKnew=k=>(DEPOT.q.get(k)||DEPOT.out.get(k))?.rev??Math.max(DEPOT.rev,DEPOT.own.get(k)||0);
function rawKeys(){const o=[];for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k.startsWith('pitwall:')&&!depotHas(k))o.push(k);}return DEPOT.on?[...DEPOT.m.keys(),...o]:o;}

const DEPOT_SHUT='Data Engineer è chiuso: le ultime modifiche aspettano in questa finestra e si salvano appena lo riapri.';
// what has not arrived yet, written down in the browser: it survives the page. kept = the entries to remove when it has arrived
function depotKeep(){const set={};for(const [k,x] of [...DEPOT.out,...DEPOT.q])set[k]=[x.at,x.v,x.rev];if(!Object.keys(set).length)return;const w='depot:wait:'+DEPOT.page;try{localStorage.setItem(w,JSON.stringify({id:DEPOT.id,set}));if(!DEPOT.kept.includes(w))DEPOT.kept.push(w);}catch(e){}}
const depotUnkeep=()=>{for(const w of DEPOT.kept.splice(0))localStorage.removeItem(w);};
async function depotSend(){if(DEPOT.busy||!DEPOT.on||!DEPOT.q.size)return;DEPOT.busy=true;DEPOT.out=DEPOT.q;DEPOT.q=new Map();let again=0;
  try{const L=[...DEPOT.out],body=JSON.stringify({set:Object.fromEntries(L.map(([k,x])=>[k,x.v])),base:Object.fromEntries(L.filter(([k,x])=>DEPOT_JOIN.has(k)&&x.rev!=null).map(([k,x])=>[k,x.rev]))});
    const a=await fetch('/store?page='+DEPOT.page,{method:'POST',headers:{'Content-Type':'application/json'},body,keepalive:body.length<20000}),r=await a.json();if(!a.ok||r.error)throw new Error(r.error||a.status);
    const bad=r.bad||{},sent=DEPOT.out;DEPOT.out=new Map();for(const k of sent.keys())if(!bad[k]&&!r.late?.[k]){DEPOT.own.set(k,r.rev);const w=DEPOT.q.get(k);if(w)w.rev=r.rev;}   // a further change waiting here was made on top of this one
    // another window changed the same collection in the meantime: the two are joined, and sent again
    for(const k in r.late||{}){const v=depotJoin(DEPOT.m.get(k),r.late[k]);DEPOT.m.set(k,v);DEPOT.q.set(k,{v,at:Date.now(),rev:r.rev});}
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
    try{const x=JSON.parse(localStorage.getItem(w));if(x.id!==D.id)continue;DEPOT.kept.push(w);for(const k in x.set){const [at,v]=x.set[k],old=D.t?.[k]>at||DEPOT.q.get(k)?.at>at,now=DEPOT.m.get(k),n=now!=null&&DEPOT_JOIN.has(k)?(old?depotJoin(now,v):depotJoin(v,now)):old?now:v;if(n!==now){DEPOT.m.set(k,n);DEPOT.q.set(k,{v:n,at,rev:D.rev});}}}catch(e){}}
  if(!DEPOT.q.size)depotUnkeep();
  if(localStorage.getItem('depot:done')!==D.id)depotMove();
  else if(!DEPOT.m.has('pitwall:files:meta')&&localStorage.getItem('pitwall:files:meta'))rawSet('pitwall:files:meta',localStorage.getItem('pitwall:files:meta'));   // in 3.9.0 it was still here
  addEventListener('pagehide',depotKeep);addEventListener('load',()=>{DEPOT.moved?depotCheck():depotSend();});})();

// ---------- the telemetries: read from where they are ----------
// 'files:ref' = {name:{src,p,s,t,added}}: src 'ld' is a file in the folders of the game (/ldlib), 'files' one kept by the program
// (/files, bridge/files.go): dragged in from somewhere else, or a reference lap, which must stay when LMU is cleaned.
// The browser keeps no copy of them. Without the program it does, as before (IDB, ui1.js).
const teleRefs=()=>DEPOT.on?LS.get('files:ref',{}):{};
const teleHere=n=>DEPOT.on&&!DEPOT.ro&&isTele(n);   // this file goes to the program and not in the browser
function teleSet(n,r){const R=teleRefs();if(r)R[n]=r;else delete R[n];LS.set('files:ref',R);}
async function teleSend(name,buf,keep){const a=await fetch('/files?name='+encodeURIComponent(name)+(keep?'&keep=1':''),{method:'PUT',headers:{'Content-Type':'application/octet-stream'},body:buf}),j=await a.json();if(!j.ok)throw new Error(j.error||a.status);return {src:j.src,p:j.p,s:j.s,t:j.t};}
// from = {p,s,t} when it has just been read from the folders of the game
async function teleKeep({name,buf,added,from}){const star=LS.get('ref:ld:'+name,false)||(from&&ldIsRef(from.p));
  teleSet(name,{...(from&&!star?{src:'ld',...from}:await teleSend(name,buf,star)),added});}
const teleUrl=r=>r.src==='ld'?'/ldlib/file?p='+encodeURIComponent(r.p):'/files?name='+encodeURIComponent(r.p);
// moved to another folder of the game: found again by name and size
const teleMoved=r=>typeof LDSYNC==='undefined'||r.src!=='ld'?null:LDSYNC.files.find(f=>f.s===r.s&&ldName(f.p)===ldName(r.p));
async function teleRead(n){let r=teleRefs()[n],a=await fetch(teleUrl(r),{cache:'no-store'});
  if(a.status===404&&teleMoved(r)){r={...r,p:teleMoved(r).p};a=await fetch(teleUrl(r),{cache:'no-store'});if(a.ok)teleSet(n,r);}
  if(a.status===404)throw new Error(tr('non è più sul PC'));if(!a.ok)throw new Error(await a.text());return a.arrayBuffer();}
// the list of the game's folders says that it is not there any more
const teleGone=r=>!!r&&r.src==='ld'&&typeof LDSYNC!=='undefined'&&LDSYNC.last>0&&!LDSYNC.err&&!LDSYNC.files.some(f=>f.p===r.p)&&!teleMoved(r);
function teleDrop(n){const r=teleRefs()[n];if(!r)return;teleSet(n,null);if(r.src==='files')fetch('/files',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({del:r.p})}).catch(e=>console.warn(n,e));}
// ★ on a file of the game: from now on the program keeps it
async function teleStar(n){const r=teleRefs()[n];if(r?.src!=='ld')return;try{teleSet(n,{...await teleSend(n,await teleRead(n),true),added:r.added});}catch(e){saveFail(tr('Il riferimento non è al sicuro')+': '+n+' · '+e.message);}}

const sameBytes=(a,b)=>{if(a.byteLength!==b.byteLength)return false;const n=a.byteLength>>2,x=new Uint32Array(a,0,n),y=new Uint32Array(b,0,n);for(let i=0;i<n;i++)if(x[i]!==y[i])return false;
  const p=new Uint8Array(a,n*4),q=new Uint8Array(b,n*4);return p.every((v,i)=>v===q[i]);};
// The copies left in this browser by the versions before 3.10.0, one at a time and never during a session: each one goes to the
// program, is read again from the disk and compared byte by byte; only then it leaves the browser. One that is not equal stays.
const TIDY={n:0,size:0,left:0,busy:false};
async function teleTidy(rest=300){if(!DEPOT.on||DEPOT.ro||TIDY.busy||!IDB.db||!navigator.locks)return;TIDY.busy=true;
  try{await navigator.locks.request('de-tidy',{ifAvailable:true},async l=>{if(!l)return;const wait=ms=>new Promise(r=>setTimeout(r,ms));TIDY.n=TIDY.size=TIDY.left=0;
    for(const name of (await IDB.copies()).filter(isTele)){while(typeof LIVE!=='undefined'&&LIVE.sc&&Date.now()-LIVE.scAt<15000&&rest)await wait(60000);
      await savedIdle();await wait(rest);if(!DEPOT.on||DEPOT.fail)return;
      try{const f=await IDB.copy(name);if(!f?.buf)continue;if(!teleRefs()[name])await teleKeep(f);
        if(!sameBytes(await teleRead(name),f.buf))throw new Error('diversa da quella sul PC');
        if(!await depotFlush())return;await IDB.drop(name);TIDY.n++;TIDY.size+=f.buf.byteLength;}
      catch(e){TIDY.left++;console.warn('doppione',name,e);}}
    if(TIDY.n)toast(`${TIDY.n} ${tr('telemetrie ora si leggono dal PC: liberati')} ${mb(TIDY.size)} ${tr('nel browser')}`);});}
  finally{TIDY.busy=false;}}
