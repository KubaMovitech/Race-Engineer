// ================= LIVE GAP: the lap in progress against a lap of ours, metre by metre =================
// The bridge sends distance and time into the lap several times a second. Kept as [metres, seconds] for the lap in progress, then turned into
// a table every 10 m when the lap is complete and the game counts it. The gap at a point is the difference of the two times at that distance.
// References: best lap of this session, own record on the track with the same car (also from the telemetry opened in the app), last lap.
const DL_STEP=10,DL_KEEP=5;
const DLV={cars:{},_r:null,get ref(){return this._r||(this._r=LS.get('dl:ref','ses'));},set ref(v){this._r=v;}};
const dlKey=(car,trk)=>calKey(car)+'|'+calKey(trk);
// time at distance d (m) of a table, whatever the length its lap was measured with
const dlAt=(R,d,L)=>{const x=Math.max(0,Math.min(1,d/L))*(R.t.length-1),i=Math.min(R.t.length-2,Math.floor(x));return R.t[i]+(R.t[i+1]-R.t[i])*(x-i);};
const dlPt=(P,d)=>{let a=0,b=P.length-1;if(b<0||d<P[0][0]||d>P[b][0])return NaN;while(b-a>1){const m=(a+b)>>1;P[m][0]<=d?a=m:b=m;}if(a===b)return P[a][1];const [x0,y0]=P[a],[x1,y1]=P[b];return x1>x0?y0+(y1-y0)*(d-x0)/(x1-x0):y0;};
// a complete lap → {L, time, t: seconds every L/n metres, cs: corners}
function dlTable(P,L,time){const n=Math.round(L/DL_STEP),Q=[[0,0],...P.filter(p=>p[0]>1&&p[0]<L-1),[L,time]],t=[];for(let i=0;i<=n;i++)t.push(dlPt(Q,i*L/n));const R={L,time,t};R.cs=dlCorners(R);return R;}
// corners from the speed of the table, with the same finder of the telemetry pages: [name, start, end] tile the lap; a stretch is the corner with
// the straight that leads to it
function dlCorners(R){const n=R.t.length,h=R.L/(n-1),v=new Float32Array(n),d=new Float32Array(n);for(let i=0;i<n;i++){const a=Math.max(0,i-1),b=Math.min(n-1,i+1);v[i]=(b-a)*h/Math.max(.02,R.t[b]-R.t[a])*3.6;d[i]=i*h;}
  let C=[];try{C=detectCorners({d,t:R.t,n,get:k=>k==='Ground Speed'?v:null},true);}catch(e){}return dlSpans(C.map(c=>[c.dApex,c.k]),R.L);}
function dlSpans(A,L){if(!A.length)return [];const o=[];let s=0;A.forEach(([d,k],i)=>{const e=i<A.length-1?(d+(A[i+1][0]-d)*.35):L;o.push(['T'+k,Math.round(s),Math.round(e)]);s=e;});return o;}
// one message of a car: k = car, d = live state, I = session (track, length, number)
function dlAdd(k,d,I){const L=I?.lapDist;if(!(L>500)||!(d.til>=0)||!(d.ld>=0))return;const ses=(I.trk||'')+'|'+I.ses;let D=DLV.cars[k];
  if(!D||D.ses!==ses||d.et<D.et-5)D=DLV.cars[k]={ses,trk:I.trk||'',car:d.car||k,L,cur:null,wait:null,best:null,last:null,hist:[],et:d.et};
  D.et=d.et;D.L=L;const c=D.cur;
  if(!c||d.til<c.til-2||d.ld<c.ld-L/2){   // over the line
    if(c&&c.ok&&!c.pit&&!c.inv&&c.ld>L-200)D.wait={P:c.P,til:c.til,ld:c.ld,v:c.v,at:d.et};else D.wait=null;
    D.cur={P:[],til:d.til,ld:d.ld,v:0,ok:d.ld<250&&d.til<8,pit:false,inv:false};}
  const q=D.cur;if(d.pit)q.pit=true;if(d.inv)q.inv=true;if(d.ld>q.ld){if(d.til>q.til)q.v=(d.ld-q.ld)/(d.til-q.til);if(q.P.length&&d.ld-q.ld>500)q.ok=false;}
  if(!q.P.length||d.ld>q.ld+.5&&d.til>q.til)q.P.push([d.ld,d.til]);if(d.ld>q.ld)q.ld=d.ld;if(d.til>q.til)q.til=d.til;
  // the game gives the time of the lap a moment after the line: it must be the lap just seen (none = the lap does not count)
  const w=D.wait;if(w){const est=w.til+(L-w.ld)/Math.max(20,w.v||50);if(d.last>0&&Math.abs(d.last-est)<.6){D.wait=null;dlDone(D,dlTable(w.P,L,d.last));}else if(d.et-w.at>4)D.wait=null;}}
function dlDone(D,R){const ref=dlRef(D);if(ref)D.hist=[...D.hist,dlSplit(D,ref,R)].slice(-DL_KEEP);D.last=R;if(!D.best||R.time<D.best.time)D.best=R;dlRecord(D.car,D.trk,R,'live');}
// own record on a track with a car, kept between sessions (30 of them)
function dlRecord(car,trk,R,src,when){const k=dlKey(car,trk);if(k[0]==='|'||k.endsWith('|'))return false;const A=LS.get('dl:pb',{})||{},o=A[k];if(o&&o.time<=R.time)return false;
  delete A[k];A[k]={time:R.time,L:Math.round(R.L*10)/10,t:R.t.map(x=>Math.round(x*1000)/1000),cs:R.cs,src,at:when||Date.now()};const ks=Object.keys(A);ks.slice(0,Math.max(0,ks.length-30)).forEach(x=>delete A[x]);LS.set('dl:pb',A);return true;}
// the best valid lap of a telemetry opened in the app becomes the record when it is faster; the laps of somebody else do not count
function dlFromSession(S){if(typeof isRef==='function'&&isRef(S))return false;const b=S.laps.filter(l=>l.complete&&l.type==='lanciato'&&!l.invalid&&l.time>0).sort((x,y)=>x.time-y.time)[0];if(!b)return false;const g=lapGrid(S,b,2),t=[],n=Math.round(g.len/DL_STEP);
  for(let i=0;i<=n;i++)t.push(g.t[Math.min(g.n-1,Math.round(i*(g.n-1)/n))]*b.time/Math.max(1,g.t[g.n-1]));
  return dlRecord(calCarOf(S),S.meta.venue,{time:b.time,L:g.len,t,cs:dlSpans(detectCorners(g).map(c=>[c.dApex,c.k]),g.len)},'file',srcAbsOf(S));}
const srcAbsOf=S=>{const m=/(\d+)\/(\d+)\/(\d{4})/.exec(S.meta?.date||'');return m?+new Date(+m[3],m[2]-1,+m[1]):Date.now();};
function dlRef(D,kind){const k=kind||DLV.ref,pb=()=>LS.get('dl:pb',{})?.[dlKey(D.car,D.trk)]||null;return k==='pb'?pb():k==='last'?D.last:D.best;}
// gap of a lap in each stretch of the reference: [name, seconds lost (+) or gained (−)]
function dlSplit(D,ref,R){const L=D.L;return ref.cs.map(([k,a,b])=>{const f=x=>x/ref.L*L;return [k,(dlAt(R,f(b),L)-dlAt(ref,b,ref.L))-(dlAt(R,f(a),L)-dlAt(ref,a,ref.L))];});}
// what the page shows: gap now, lap time it leads to, the line of the gap, each stretch of this lap, where time goes in the last laps
function dlView(D,kind){if(!D?.cur)return null;const ref=dlRef(D,kind),q=D.cur,L=D.L;if(!ref)return {ref:null,cur:q,L};
  const line=q.P.map(([d,t])=>[d,t-dlAt(ref,d,L)]),now=line.length?line[line.length-1][1]:NaN;const f=x=>x/ref.L*L;
  const seg=ref.cs.map(([k,a,b])=>{const A=a<=0?0:dlPt(q.P,f(a)),B=dlPt(q.P,f(b));return {k,a:f(a),b:f(b),d:Number.isFinite(A)&&Number.isFinite(B)?(B-dlAt(ref,b,ref.L))-(A-dlAt(ref,a,ref.L)):NaN};});
  const avg=ref.cs.map(([k],i)=>{const v=D.hist.map(h=>h[i]?.[0]===k?h[i][1]:NaN).filter(Number.isFinite);return {k,n:v.length,d:v.length?v.reduce((x,y)=>x+y,0)/v.length:NaN};});
  return {ref,cur:q,L,line,now,pred:ref.time+now,seg,avg,bad:q.pit?'box':q.inv?'inv':!q.ok?'part':''};}

// ---------- the panel in Muretto › Auto ----------
const DL_REF=[['ses','Miglior giro della sessione','Sessione'],['pb','Record su questa pista','Record'],['last','Ultimo giro','Ultimo']];
const dlSg=(v,d=2)=>Number.isFinite(v)?(v>=5*10**-(d+1)?'+':v<=-5*10**-(d+1)?'−':'±')+numIt(Math.abs(v),d):'—';
const dlCol=v=>!Number.isFinite(v)||Math.abs(v)<.005?'':v>0?'neg':'pos';
function lvDelta(x){const el=$('#lvDl');if(!el)return;const D=LIVE.rec?null:DLV.cars[x.c?.car];
  const seg=$('#lvDlR');if(seg&&!seg.children.length){seg.innerHTML=DL_REF.map(([k,l,s])=>`<button type="button" data-r="${k}" title="${esc(tr(l))}">${tr(s)}</button>`).join('');
    seg.querySelectorAll('button').forEach(b=>b.onclick=()=>{DLV.ref=b.dataset.r;LS.set('dl:ref',DLV.ref);if(D)D.hist=[];renderLive(true);});}
  seg?.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.r===DLV.ref));
  const say=t=>{el.innerHTML=`<div class="muted small">${t}</div>`;};
  if(LIVE.rec)return say(tr('Solo in diretta: nelle sessioni registrate la posizione metro per metro non c\'è.'));const V=dlView(D);
  if(!V)return say(tr('Appare quando il pilota è in pista con il bridge acceso.'));
  if(!V.ref)return say(DLV.ref==='pb'?tr('Nessun giro salvato con questa auto su questa pista: si salva da solo al primo giro valido, o quando apri una telemetria.'):tr('Serve un giro completo e valido di questa sessione. Nel frattempo prova «Record».'));
  if(!el.querySelector('canvas'))el.innerHTML='<div class="dlg"><div class="dln"><b></b><span></span><small></small></div><canvas role="img"></canvas></div><div class="dls"></div><p class="muted small dlt"></p>';
  const src=DLV.ref==='pb'?`${tr('record')}${V.ref.at?' '+tr('del')+' '+new Date(V.ref.at).toLocaleDateString('it-IT',{day:'2-digit',month:'2-digit'}):''}`:tr(DL_REF.find(r=>r[0]===DLV.ref)[1]).toLowerCase();
  const b=el.querySelector('.dln b');b.textContent=`${dlSg(V.now)} s`;b.className=V.bad?'':dlCol(V.now);
  el.querySelector('.dln span').textContent=V.bad?tr({box:'giro dai box: non fa testo',inv:'giro annullato: non conta',part:'giro preso a metà: il prossimo è completo'}[V.bad]):`${tr('giro previsto')} ${fmtLap(V.pred)}`;
  el.querySelector('.dln small').textContent=`${tr('contro')} ${fmtLap(V.ref.time)} · ${src}`;
  el.querySelector('.dls').innerHTML=V.seg.map(s=>`<span class="${dlCol(s.d)}"><small>${esc(s.k)}</small><b>${Number.isFinite(s.d)?dlSg(s.d):'·'}</b></span>`).join('');
  const w=V.avg.filter(a=>a.n>1&&a.d>.03).sort((p,q)=>q.d-p.d).slice(0,3),n=Math.max(0,...V.avg.map(a=>a.n));
  el.querySelector('.dlt').textContent=n<2?tr('Da due giri validi in poi qui leggi dove perdi di solito.'):w.length?`${tr('Negli ultimi')} ${n} ${tr('giri validi perdi soprattutto in')} ${w.map(a=>`${a.k} (${dlSg(a.d)} s)`).join(', ')}.`:`${tr('Negli ultimi')} ${n} ${tr('giri validi non perdi tempo in un punto preciso.')}`;
  dlDraw(el.querySelector('canvas'),V);}
function dlDraw(cv,V){const r=cv.getBoundingClientRect(),dpr=devicePixelRatio||1;if(!r.width)return;cv.width=r.width*dpr;cv.height=r.height*dpr;const g=cv.getContext('2d');g.scale(dpr,dpr);const cs=getComputedStyle(document.documentElement),C=k=>cs.getPropertyValue(k).trim();
  const W0=r.width,H=r.height,l=44,b=20,t=8,X=d=>l+(W0-l-8)*d/V.L,m=Math.max(.2,...V.line.map(p=>Math.abs(p[1])))*1.15,Y=v=>t+(H-t-b)*(1-(v+m)/(2*m));
  cv.setAttribute('aria-label',`${tr('Distacco lungo il giro')}: ${dlSg(V.now)} s`);g.font=`12px ${C('--f-mono')}`;g.fillStyle=C('--muted');g.strokeStyle=C('--grid');g.lineWidth=1;
  g.textAlign='right';g.textBaseline='middle';[m/1.15,0,-m/1.15].forEach(v=>g.fillText(dlSg(v,1),l-6,Y(v)));
  g.textAlign='center';g.textBaseline='alphabetic';let last=-99;V.seg.forEach(s=>{g.beginPath();g.moveTo(X(s.b)+.5,t);g.lineTo(X(s.b)+.5,H-b);g.stroke();const x=X((s.a+s.b)/2);if(x-last>26){g.fillText(s.k,x,H-5);last=x;}});
  g.strokeStyle=C('--line2');g.beginPath();g.moveTo(l,Y(0));g.lineTo(W0-8,Y(0));g.stroke();
  g.lineWidth=2;g.lineJoin='round';for(const up of [true,false]){g.save();g.beginPath();g.rect(l,up?0:Y(0),W0,up?Y(0):H);g.clip();g.strokeStyle=V.bad?C('--faint'):C(up?'--bad':'--good');g.beginPath();V.line.forEach(([d,v],i)=>i?g.lineTo(X(d),Y(v)):g.moveTo(X(d),Y(v)));g.stroke();g.restore();}
  if(V.line.length){const [d,v]=V.line[V.line.length-1];g.fillStyle=C('--ink');g.beginPath();g.arc(X(d),Y(v),4,0,7);g.fill();}}
