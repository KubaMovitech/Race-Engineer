// ================= 3.4: «Linea ideale» in Telemetria =================
// Your line (gold) against the ideal one worked out by line.js (white): table by corner, plan of the corner, and the same
// corner in 3D with your car and the ghost of the ideal one. The work is done a few milliseconds at a time, the first time the
// panel comes into view, and kept with the session. Measured: positions, speeds and times of your lap. Estimated: the ideal
// line, its speeds and the seconds it is worth.
const LNV={job:null,D:null,R:null,X:null,XA:null,P:null,k:null,view:'pianta',tau:0,play:null,gl:null,rate:1};
const LN_VIEWS=[['pianta','Pianta'],['dietro','3D da dietro'],['abit','3D dal volante'],['alto','3D dall’alto']];
const LN_NEW=1;   // metres past what you ever used: a line you have not tried yet

// ---------- the work, a piece at a time ----------
function lnLaps(S,l){const L=enLaps(S);const ref=L.filter(x=>!x.invalid).reduce((b,x)=>!b||x.time<b.time?x:b,null)||L[0]||l;return {laps:L.length?L:[l],ref};}
function lnStart(D){if(LNV.D===D&&(LNV.R||LNV.job))return;Object.assign(LNV,{D,R:null,X:null,XA:null,P:null});const S=D.gA.S,{laps,ref}=lnLaps(S,D.lA),key=lnKey(laps,ref);
  const job=LNV.job={};lnShow();
  const gen=(function*(){const R=yield* lnWork(S,laps,ref);if(!R.ok)return R;for(const l of laps.slice(0,24)){lnPos(R.T,lapGrid(S,l,1,R.T.len));yield 1;}return R;})();
  const step=()=>{if(LNV.job!==job)return;const t0=performance.now();let r;try{do r=gen.next();while(!r.done&&performance.now()-t0<22);}catch(e){console.error(e);LNV.job=null;LNV.R={ok:false,why:'calcolo non riuscito su questo giro'};lnShow();return;}
    if(!r.done){setTimeout(step,4);return;}
    LNV.job=null;LNV.R=r.value;if(LNV.R.ok)try{const R=LNV.R;LNV.X=lnCompare(R,lapGrid(S,D.lA,1,R.T.len));LNV.P=S.cache.get('lnp:'+key)||lnPasses(S,laps.slice(0,24),R);S.cache.set('lnp:'+key,LNV.P);
      // the reference lap, when it is the same track seen by the same game
      if(D.gB){const X=lnCompare(R,lapGrid(D.gB.S,D.lB,1,R.T.len));if(X&&Math.max(...X.p.map(Math.abs))<40)LNV.XA=X;}}catch(e){console.error(e);LNV.X=null;}
    if(!LNV.X&&LNV.R.ok)LNV.R={ok:false,why:'nel giro scelto manca la posizione'};lnShow();};
  setTimeout(step,30);}

// ---------- panel ----------
function lnPanel(D){const el=$('#twLn');if(!el)return;lnStop();lnDispose();el.innerHTML=`<div class="panel-h"><h3>${tr('Linea ideale')}</h3><span class="muted small">${tr('stessa auto, stesso grip e stesse frenate del tuo giro: cambia solo dove passi')}</span></div><div class="lnb"></div>`;
  if(LNV.D===D){lnShow();return;}LNV.job=null;LNV.R=null;LNV.D=null;el.querySelector('.lnb').innerHTML=lnWait();
  if(!window.IntersectionObserver||LS.get('tw:mode','line')==='ln'){lnStart(D);return;}
  const io=new IntersectionObserver(e=>{if(e.some(x=>x.isIntersecting)){io.disconnect();if(TW.D===D)lnStart(D);}},{rootMargin:'300px'});io.observe(el);}
const lnWait=()=>`<p class="muted lnw" role="status">${tr('Calcolo la linea più veloce per la tua auto: qualche secondo, solo la prima volta')}</p>`;
const lnM=v=>sxF(Math.abs(v),1)+' m';
// what to change in a corner, the most important thing first
function lnTips(c){const L=[];if(c.cost<0.03)return [tr('La tua linea qui va già bene')];
  if(c.apex>0.35)L.push([c.apex,`${tr('Passa più vicino alla corda di')} ${lnM(c.apex)}`]);else if(c.apex<-0.5)L.push([-c.apex*.6,`${tr('Non serve stringere così: alla corda puoi stare più largo di')} ${lnM(c.apex)}`]);
  if(c.entry<-0.5)L.push([-c.entry*.8,`${tr('Entra più largo di')} ${lnM(c.entry)}`]);else if(c.entry>0.8)L.push([c.entry*.5,`${tr('In ingresso puoi stare più dentro di')} ${lnM(c.entry)}`]);
  if(c.exit<-0.5)L.push([-c.exit*.8,`${tr('Lascia correre l’auto verso l’esterno in uscita, di')} ${lnM(c.exit)}`]);else if(c.exit>0.8)L.push([c.exit*.5,`${tr('In uscita resti più largo del necessario, di')} ${lnM(c.exit)}`]);
  if(Math.abs(c.shift)>=8&&Math.abs(c.shift)<=48)L.push([.7,c.shift>0?`${tr('La tua corda arriva')} ${Math.round(c.shift)} m ${tr('dopo: anticipala')}`:`${tr('Tocchi la corda')} ${Math.round(-c.shift)} m ${tr('prima: ritardala')}`]);
  return L.length?L.sort((a,b)=>b[0]-a[0]).slice(0,3).map(x=>x[1]):[tr('Differenze piccole lungo tutta la curva: guarda la pianta')];}
// what your own fastest passes did differently: measured
function lnProof(k){const r=LNV.P?.rows.find(x=>x&&x.k===k);if(!r||r.dt<0.05)return '';const w=[];const say=(v,a,b)=>{if(Math.abs(v)>=0.3)w.push(`${lnM(v)} ${tr(v>0?a:b)}`);};
  say(r.entry,'più larghi in ingresso','più stretti in ingresso');say(r.apex,'più lontani dalla corda','più vicini alla corda');say(r.exit,'più larghi in uscita','più stretti in uscita');
  return `${tr('I tuoi')} ${r.m} ${tr('passaggi più veloci qui')} (${sxF(r.dt,2)} s ${tr('meno dei')} ${r.m} ${tr('più lenti')}) ${w.length?tr('sono')+' '+w.join(', '):tr('fanno la stessa linea: la differenza viene da freno e gas')}.`;}
// above this error (per cent of the lap) the seconds of the model are not to be trusted; on the real files it stays within 1
const LN_ERR=3;
const lnTrust=P=>!P||!Number.isFinite(P.r)?['—','servono almeno 6 giri']:P.r>=.6?['Alta','']:P.r>=.35?['Media','']:['Bassa',''];
function lnShow(){const el=$('#twLn'),box=el?.querySelector('.lnb');if(!box)return;const R=LNV.R,D=LNV.D;if(TW.map?.mode==='ln'){TW.map.draw();const g=$('#twLeg');if(g)g.innerHTML=lnLegend();}
  if(!R){box.innerHTML=lnWait();return;}if(!R.ok){box.innerHTML=`<p class="muted">${tr('Linea ideale non disponibile')}: ${esc(tr(R.why))}</p>`;return;}
  const X=LNV.X,cs=X.cs,P=LNV.P,big=cs.filter(c=>c.cost>0),nw=big.filter(c=>c.fresh>=LN_NEW).reduce((s,c)=>s+c.cost,0),err=(R.own.time-R.real)/R.real*100,tw=lnTrust(P),mx=Math.max(.05,...cs.map(c=>c.cost));
  if(!cs.some(c=>c.k===LNV.k))LNV.k=cs.reduce((b,c)=>c.cost>b.cost?c:b).k;
  const side=(v,out,inn)=>Math.abs(v)<0.3?`<span class="muted">${tr('giusto')}</span>`:`${lnM(v)} <small>${tr(v>0?out:inn)}</small>`;
  box.innerHTML=`<div class="sxk">
      <div title="${esc(tr('differenza tra il tuo giro e la linea ideale, tutte e due calcolate con lo stesso modello'))}"><small>${tr('La linea vale fino a')}</small><b>${sxF(Math.max(0,X.cost),2)} s</b><span>${nw>0.02?`${tr('di cui')} ${sxF(nw,2)} s ${tr('dove non sei mai passato')}`:tr('al giro, tutto in punti già usati')}</span></div>
      <div title="${esc(tr('il tuo giro migliore rifatto dal modello sulla tua linea, contro il tempo vero'))}"><small>${tr('Errore del modello')}</small><b${Math.abs(err)>LN_ERR?' class="warnc"':''}>${sxF(Math.abs(err),1)}%</b><span>${twTm(R.own.time)} ${tr('contro')} ${twTm(R.real)} ${tr('veri')}</span></div>
      <div title="${esc(tr('nei passaggi in cui la linea calcolata era peggiore, il tempo vero in quella curva era più alto? Alta: quasi sempre. Bassa: qui contano di più freno, gas o traffico'))}"><small>${tr('Conferma dai tuoi giri')}</small><b>${tr(tw[0])}</b><span>${P&&Number.isFinite(P.r)?`${P.n} ${tr('passaggi in')} ${P.laps} ${tr('giri')}${P.r<.35?' · '+tr('qui contano di più freno e gas'):''}`:tr(tw[1])}</span></div>
      ${LNV.XA?`<div title="${esc(tr('la linea del riferimento A, con la tua auto e il tuo grip'))}"><small>${tr('La tua linea contro quella di A')}</small><b class="${X.cost<LNV.XA.cost?'dn':'up'}">${twSg(X.cost-LNV.XA.cost,2)} s</b><span>${tr(X.cost<LNV.XA.cost?'tu passi meglio':'A passa meglio')}</span></div>`:''}</div>
    ${Math.abs(err)>LN_ERR?`<p class="lnwarn">${tr('Su questo file il modello non rifà bene il tuo giro: guarda dove passa la linea, ma non fidarti dei secondi.')}</p>`:''}
    <div class="lna"><div class="tw"><table class="lbt sxt lnt"><thead><tr><th class="l">${tr('Curva')}</th><th class="l">${tr('Vale fino a')}</th><th>${tr('Ingresso')}</th><th>${tr('Corda')}</th><th>${tr('Uscita')}</th><th>${tr('Minima')}</th></tr></thead><tbody>
      ${cs.map(c=>`<tr data-k="${c.k}" tabindex="0" aria-selected="${c.k===LNV.k}"><td class="l"><b>T${c.k}</b></td><td class="l"><span class="sxl"><i style="width:${Math.round(Math.max(0,c.cost)/mx*100)}%"></i></span>${c.cost>=.005?sxF(c.cost,2)+' s':c.cost<-.02?`<span class="muted" title="${esc(tr('qui la linea ideale rinuncia a qualcosa per guadagnare nella curva dopo'))}">${twSg(-c.cost,2)} s</span>`:'<span class="muted">0</span>'}${c.fresh>=LN_NEW?` <small class="lnn" title="${esc(tr('nessuno dei tuoi giri è passato da lì: può esserci un cordolo alto'))}">${tr('da provare')}</small>`:''}</td><td>${side(c.entry,'largo','stretto')}</td><td>${side(c.apex,'lontano','troppo dentro')}</td><td>${side(c.exit,'largo','stretto')}</td><td>${Math.round(c.vMin)} → ${Math.round(c.vMin+c.vI-c.vD)} <small>km/h</small></td></tr>`).join('')}</tbody></table><div class="lntx" id="lnTx" aria-live="polite"></div></div>
    <div class="lnv"><div class="lnbar"><span class="seg" role="group">${LN_VIEWS.map(([k,l])=>`<button type="button" data-v="${k}" aria-pressed="${k===LNV.view}">${tr(l)}</button>`).join('')}</span><button type="button" class="btn sm" id="lnGo">${tr('Vedi sui grafici')}</button></div>
      <div class="lnst"><canvas id="lnCv" role="img"></canvas><canvas id="lnGl" aria-hidden="true"></canvas><div class="lnhud" id="lnHud"></div></div>
      <div class="lnpl"><button type="button" class="btn icon" id="lnPlay" aria-label="${esc(tr('Avvia'))}">▶</button><input type="range" id="lnT" min="0" max="1000" value="0" aria-label="${esc(tr('Momento nella curva'))}"><button type="button" class="btn sm" id="lnRate" title="${esc(tr('Velocità di riproduzione'))}"></button></div></div></div>
    <p class="muted small">${tr('Misurati: posizione, bordi della pista, velocità e tempi. Stimati: linea ideale, velocità minima possibile e secondi. La pista è disegnata piana: nel file la quota non c’è.')}</p>`;
  box.querySelectorAll('tr[data-k]').forEach(r=>{const go=()=>{LNV.k=+r.dataset.k;box.querySelectorAll('tr[data-k]').forEach(x=>x.setAttribute('aria-selected',x===r));lnStop();LNV.tau=0;lnCorner();};r.onclick=go;r.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();go();}};});
  box.querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>{LNV.view=b.dataset.v;box.querySelectorAll('[data-v]').forEach(x=>x.setAttribute('aria-pressed',x===b));lnDraw();});
  $('#lnGo').onclick=()=>{const c=D.corners.find(c=>c.k===LNV.k);const b=$('#twMode [data-m="ln"]');b?.click();twZoomCorner(c);$('.twmapp')?.scrollIntoView({behavior:lnRM()?'auto':'smooth',block:'start'});};
  $('#lnT').oninput=e=>{lnStop();LNV.tau=e.target.value/1000*LNV.W.len;lnDraw();};$('#lnPlay').onclick=()=>LNV.play?lnStop():lnPlay();
  const rate=()=>{$('#lnRate').textContent=LNV.rate===1?'1×':'½×';};rate();$('#lnRate').onclick=()=>{LNV.rate=LNV.rate===1?.5:1;rate();};
  if(window.ResizeObserver){LNV.ro?.disconnect();LNV.ro=new ResizeObserver(()=>lnDraw());LNV.ro.observe($('#lnCv'));}
  lnCorner();}
const lnRM=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- one corner: times and positions of the two cars ----------
function lnCorner(){const {R,X}=LNV,T=R.T,n=T.n,c=X.cs.find(c=>c.k===LNV.k),rc=R.C.find(q=>q.k===c.k),a=Math.max(rc.w0,c.a-15),b=Math.min(rc.w1,c.b+15),W=i=>((i%n)+n)%n,lap=LNV.D.lA.time;
  // your car: the time measured at each point; the ideal one: the same time less what the model says it gains up to there
  const m=b-a+1,tB=new Float64Array(m),tI=new Float64Array(m),at=(V,i)=>V.t[W(i)]+Math.floor(i/n)*V.time;
  for(let j=0;j<m;j++){const i=a+j;tB[j]=X.o.t[W(i)]+Math.floor(i/n)*lap;tI[j]=tB[j]-((at(X.V,i)-at(X.V,a))-(at(R.V,i)-at(R.V,a)));if(j){tB[j]=Math.max(tB[j],tB[j-1]+1e-3);tI[j]=Math.max(tI[j],tI[j-1]+1e-3);}}
  const t0=tB[0];for(let j=0;j<m;j++){tB[j]-=t0;tI[j]-=t0;}
  LNV.W={c,a,b,m,tB,tI,W,len:Math.max(tB[m-1],tI[m-1])};
  const tips=lnTips(c),pr=lnProof(c.k);$('#lnTx').innerHTML=`<b>T${c.k}</b><ul>${tips.map(t=>`<li>${esc(t)}</li>`).join('')}</ul>${c.fresh>=LN_NEW&&c.cost>.03?`<p class="lnwarn">${tr('Nessuno dei tuoi giri è mai passato dove va la linea ideale')} (${lnM(c.fresh)} ${tr('oltre')}). ${tr('Provaci per gradi: nel file non si vede se il cordolo è alto')}.</p>`:''}${pr?`<p>${esc(pr)}</p>`:''}<p class="muted small">${tr('Raggio più stretto')}: ${Math.round(c.rad)} → ${Math.round(c.radI)} m</p>`;
  lnDraw();}
const lnInv=(t,x)=>{let lo=0,hi=t.length-1;if(x<=t[0])return 0;if(x>=t[hi])return hi;while(hi-lo>1){const q=(lo+hi)>>1;if(t[q]<=x)lo=q;else hi=q;}return lo+(x-t[lo])/(t[hi]-t[lo]);};
// position and heading of a path at the (fractional) node u of the window
function lnAt(p,u){const {T}=LNV.R,{a,W,m}=LNV.W,pt=j=>{const i=W(a+j);return [T.x[i]-p[i]*T.nx[i],T.y[i]-p[i]*T.ny[i]];};const k=Math.max(0,Math.min(m-2,Math.floor(u))),f=u-k,q=pt(k),r=pt(k+1),s=pt(Math.max(0,k-1)),z=pt(Math.min(m-1,k+2));
  const d0=[r[0]-s[0],r[1]-s[1]],d1=[z[0]-q[0],z[1]-q[1]];return {x:q[0]+(r[0]-q[0])*f,y:q[1]+(r[1]-q[1])*f,h:Math.atan2(d0[1]*(1-f)+d1[1]*f,d0[0]*(1-f)+d1[0]*f)};}
function lnState(){const {R,X}=LNV,w=LNV.W,uB=lnInv(w.tB,LNV.tau),uI=lnInv(w.tI,LNV.tau),n=R.T.n;const v=(V,u)=>{const k=Math.min(w.m-2,Math.floor(u)),f=u-k,g=i=>V[w.W(w.a+i)];return g(k)+(g(k+1)-g(k))*f;};const kb=Math.min(w.m-1,Math.round(uB));
  const vb=v(X.o.v,uB),vi=v(X.o.v,uI)+(v(R.V.v,uI)-v(X.V.v,uI))*3.6;return {uB,uI,B:lnAt(X.p,uB),I:lnAt(R.p,uI),vb,vi:Math.max(20,vi),gap:w.tB[kb]-w.tI[kb],n};}
function lnPlay(){if(!LNV.W)return;if(LNV.tau>=LNV.W.len-.05)LNV.tau=0;let last=performance.now();const tick=now=>{if(!$('#lnCv')){lnStop();return;}LNV.tau+=Math.min(.1,(now-last)/1000)*LNV.rate;last=now;if(LNV.tau>=LNV.W.len){LNV.tau=LNV.W.len;lnDraw();lnStop();return;}lnDraw();LNV.play=requestAnimationFrame(tick);};
  LNV.play=requestAnimationFrame(tick);const b=$('#lnPlay');b.textContent='❚❚';b.setAttribute('aria-label',tr('Ferma'));}
function lnStop(){if(LNV.play)cancelAnimationFrame(LNV.play);LNV.play=null;const b=$('#lnPlay');if(b){b.textContent='▶';b.setAttribute('aria-label',tr('Avvia'));}}
function lnDispose(){LNV.ro?.disconnect();if(LNV.gl)try{LNV.gl.gl.getExtension('WEBGL_lose_context')?.loseContext();}catch(e){}LNV.gl=null;}
function lnDraw(){const cv=$('#lnCv');if(!cv||!LNV.W||!LNV.X)return;const w=cv.clientWidth,h=cv.clientHeight;if(w<40||h<40)return;const d=Math.min(2,window.devicePixelRatio||1);if(cv.width!==Math.round(w*d)||cv.height!==Math.round(h*d)){cv.width=Math.round(w*d);cv.height=Math.round(h*d);}
  const c=cv.getContext('2d');c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,w,h);const st=lnState();$('#lnGl').style.display=LNV.view==='dietro'||LNV.view==='alto'?'':'none';
  LNV.view==='pianta'?lnPlan(c,w,h,st):ln3D(c,w,h,st);
  const wn=LNV.W.c,sg=st.gap;$('#lnHud').innerHTML=`<span><i class="b"></i>${tr('tu')} <b>${Math.round(st.vb)}</b> km/h</span><span><i class="i"></i>${tr('ideale')} <b>${Math.round(st.vi)}</b> km/h</span><span>${tr('distacco')} <b>${twSg(sg,2)}</b> s</span>`;
  cv.setAttribute('aria-label',`T${wn.k}: ${tr('la tua linea in oro, quella ideale in bianco')}`);const s=$('#lnT');if(s&&document.activeElement!==s||LNV.play)s.value=Math.round(LNV.tau/LNV.W.len*1000);}

// ---------- plan ----------
function lnPlan(c,w,h,st){const {R,X}=LNV,T=R.T,{a,m,W}=LNV.W,rel=(p,i)=>[T.x[i]-p*T.nx[i],T.y[i]-p*T.ny[i]];const E=[];for(let j=0;j<m;j++){const i=W(a+j);E.push(rel(T.wr[i],i),rel(-T.wl[i],i));}
  // the rotation that fills the canvas best, with the corner entered from the left or from below
  let best=null;for(let k=0;k<24;k++){const an=k*Math.PI/12,co=Math.cos(an),si=Math.sin(an);let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;for(const [x,y] of E){const u=x*co-y*si,v=x*si+y*co;if(u<x0)x0=u;if(u>x1)x1=u;if(v<y0)y0=v;if(v>y1)y1=v;}
    const s=Math.min((w-60)/(x1-x0),(h-60)/(y1-y0)),p=E[0],q=E[8],dx=(q[0]-p[0])*co-(q[1]-p[1])*si;const z=s*(dx>=0?1:.93);if(!best||z>best.z+1e-6)best={z,s,co,si,cx:(x0+x1)/2,cy:(y0+y1)/2};}
  const P=(x,y)=>[w/2+(x*best.co-y*best.si-best.cx)*best.s,h/2-(x*best.si+y*best.co-best.cy)*best.s];
  const path=f=>{c.beginPath();for(let j=0;j<m;j++){const q=P(...f(W(a+j)));j?c.lineTo(...q):c.moveTo(...q);}};const stroke=(f,col,lw,dash)=>{path(f);c.strokeStyle=col;c.lineWidth=lw;c.setLineDash(dash||[]);c.stroke();c.setLineDash([]);};
  c.lineJoin='round';c.beginPath();for(let j=0;j<m;j++){const q=P(...rel(T.wr[W(a+j)],W(a+j)));j?c.lineTo(...q):c.moveTo(...q);}for(let j=m-1;j>=0;j--)c.lineTo(...P(...rel(-T.wl[W(a+j)],W(a+j))));c.closePath();c.fillStyle='#26221d';c.fill();
  stroke(i=>rel(T.wr[i],i),'rgba(214,208,201,.55)',1.4);stroke(i=>rel(-T.wl[i],i),'rgba(214,208,201,.55)',1.4);
  // all your passes, faint: what you already use of the track
  const S=LNV.D.gA.S;for(const l of lnLaps(S,LNV.D.lA).laps.slice(0,24)){if(l===LNV.D.lA)continue;const o=lnPos(T,lapGrid(S,l,1,T.len));if(o)stroke(i=>rel(o.p[i],i),'rgba(237,195,124,.16)',1);}
  if(LNV.XA)stroke(i=>rel(LNV.XA.p[i],i),tok('lapB'),1.6,[6,4]);stroke(i=>rel(X.p[i],i),tok('lapA'),2.6);stroke(i=>rel(R.p[i],i),'#ffffff',2.2);
  // the three points, each with the distance between the two lines
  const q=LNV.W.c;const put=[];c.font='600 12px "Titillium Web",sans-serif';for(const [nm,j,jd,v] of [['ingresso',q.a,q.a,q.entry],['corda',q.ia,q.da,q.apex],['uscita',q.b,q.b,q.exit]]){if(j<a||j>a+m-1)continue;const i=W(j),[x,y]=P(...rel(R.p[i],i)),[u,z]=P(...rel(X.p[W(jd)],W(jd)));c.fillStyle='#fff';c.beginPath();c.arc(x,y,4,0,7);c.fill();c.fillStyle=tok('lapA');c.beginPath();c.arc(u,z,4,0,7);c.fill();
    const t=tr(nm)+(Math.abs(v)>=.3?' '+lnM(v):''),out=q.sg>0?1:-1,o=P(...rel((out>0?T.wr[i]:-T.wl[i])+out*(8/best.s+1),i)),tw=c.measureText(t).width;let lx=o[0]>=x?o[0]:o[0]-tw,ly=o[1]>=y?o[1]+12:o[1];lx=Math.max(6,Math.min(w-tw-6,lx));ly=Math.max(44,Math.min(h-8,ly));for(let z=0;z<4&&put.some(r=>Math.abs(r[1]-ly)<18&&lx<r[0]+r[2]+8&&r[0]<lx+tw+8);z++)ly+=ly>h/2?-19:19;put.push([lx,ly,tw]);c.fillStyle='rgba(20,17,13,.82)';c.fillRect(lx-4,ly-12,tw+8,17);c.fillStyle='#e9e2d8';c.fillText(t,lx,ly);}
  const car=(s,col,fill)=>{const [x,y]=P(s.x,s.y);c.beginPath();c.arc(x,y,6.5,0,7);if(fill){c.fillStyle=col;c.fill();}c.strokeStyle=fill?'#14110d':col;c.lineWidth=2;c.stroke();};car(st.I,'#fff',false);car(st.B,tok('lapA'),true);
  let bar=10;while(bar*best.s<50)bar*=bar===20?2.5:2;c.strokeStyle='rgba(255,255,255,.6)';c.lineWidth=2;c.beginPath();c.moveTo(14,h-14);c.lineTo(14+bar*best.s,h-14);c.stroke();c.fillStyle='rgba(255,255,255,.7)';c.font='11px "JetBrains Mono",monospace';c.fillText(bar+' m',14,h-20);}

// ---------- 3D ----------
// world: x east, y up, z = −north (right-handed). The road is drawn on the canvas, your car over it with the renderer of car3d.js
function lnCam(st,w,h){const B=st.B,f=[Math.cos(B.h),0,-Math.sin(B.h)],pos=[B.x,0,-B.y],cam={dietro:[-9.5,3.1,9,.6,50],abit:[.15,1.12,26,.55,62],alto:[-17,17,10,0,46]}[LNV.view];
  const e=[pos[0]+f[0]*cam[0],cam[1],pos[2]+f[2]*cam[0]],to=[pos[0]+f[0]*cam[2],cam[3],pos[2]+f[2]*cam[2]];const zf=p3Nrm(p3Sub(e,to)),xr=p3Nrm(p3Crs([0,1,0],zf)),yu=p3Crs(zf,xr);
  const V=[xr[0],yu[0],zf[0],0,xr[1],yu[1],zf[1],0,xr[2],yu[2],zf[2],0,-p3Dot(xr,e),-p3Dot(yu,e),-p3Dot(zf,e),1];const k=1/Math.tan(cam[4]*Math.PI/360),n=.4,fa=900,P=[k*h/w,0,0,0,0,k,0,0,0,0,(fa+n)/(n-fa),-1,0,0,2*fa*n/(n-fa),0];
  return {e,f,pos,V,P,M:lnMul(P,V)};}
const lnMul=(P,V)=>{const M=new Array(16).fill(0);for(let i=0;i<4;i++)for(let j=0;j<4;j++)for(let q=0;q<4;q++)M[j*4+i]+=P[q*4+i]*V[j*4+q];return M;};
function ln3D(c,w,h,st){const {R,X}=LNV,T=R.T,{a,m,W}=LNV.W,n=T.n,cam=lnCam(st,w,h),M=cam.M;
  // points in clip space, polygons cut at the near plane
  const clip=(x,y,z)=>[M[0]*x+M[4]*y+M[8]*z+M[12],M[1]*x+M[5]*y+M[9]*z+M[13],M[3]*x+M[7]*y+M[11]*z+M[15]],near=.6,scr=q=>[(q[0]/q[2]*.5+.5)*w,(1-(q[1]/q[2]*.5+.5))*h];
  const poly=(pts,fill)=>{const o=[];for(let i=0;i<pts.length;i++){const A=pts[i],B=pts[(i+1)%pts.length],ia=A[2]>near,ib=B[2]>near;if(ia)o.push(A);if(ia!==ib){const f=(near-A[2])/(B[2]-A[2]);o.push([A[0]+(B[0]-A[0])*f,A[1]+(B[1]-A[1])*f,near]);}}if(o.length<3)return;c.beginPath();o.forEach((q,i)=>{const s=scr(q);i?c.lineTo(...s):c.moveTo(...s);});c.closePath();c.fillStyle=fill;c.fill();};
  const g=c.createLinearGradient(0,0,0,h);const hz=scr(clip(cam.e[0]+cam.f[0]*2000,0,cam.e[2]+cam.f[2]*2000))[1],hy=Math.max(0,Math.min(.95,hz/h));g.addColorStop(0,'#1c1916');g.addColorStop(Math.max(.01,hy),'#2b2620');g.addColorStop(Math.min(1,hy+.01),'#191d17');g.addColorStop(1,'#10130f');c.fillStyle=g;c.fillRect(0,0,w,h);
  const far=d=>Math.max(0,Math.min(1,1-(Math.abs(d-st.uB)*T.h-40)/260)),mix=(A,B,f)=>`rgb(${A.map((v,i)=>Math.round(B[i]+(v-B[i])*f)).join(',')})`,fog=[34,32,27];
  // from the far end towards the camera, so what is near covers what is far. A curve through the nodes: one piece a metre close by
  const j0=Math.max(-40,Math.floor(st.uB)-14),j1=Math.min(m+60,Math.floor(st.uB)+100);const crv=f=>{const o=[],g=j=>{const i=W(a+j),p=f(i);return [T.x[i]-p*T.nx[i],T.y[i]-p*T.ny[i]];};let A=g(j0-1),B=g(j0),C=g(j0+1);for(let j=j0;j<j1;j++){const D=g(j+2),k=Math.abs(j-st.uB)<28?4:1;for(let q=0;q<k;q++){const t=q/k,h=e=>.5*(2*B[e]+(C[e]-A[e])*t+(2*A[e]-5*B[e]+4*C[e]-D[e])*t*t+(3*B[e]-A[e]-3*C[e]+D[e])*t*t*t);o.push([h(0),h(1),j+t]);}A=B;B=C;C=D;}return o;};
  const up=(p,y=0)=>clip(p[0],y,-p[1]),Lf=crv(i=>-T.wl[i]),Rt=crv(i=>T.wr[i]);const band=(q,wd,col,y)=>{const N=q.map((p,i)=>{const u=q[Math.max(0,i-1)],v=q[Math.min(q.length-1,i+1)],dx=v[0]-u[0],dy=v[1]-u[1],d=Math.hypot(dx,dy)||1;return [-dy/d*wd,dx/d*wd];});for(let i=q.length-2;i>=0;i--){const p=q[i],r=q[i+1],n0=N[i],n1=N[i+1],f=far(p[2]);poly([up([p[0]+n0[0],p[1]+n0[1]],y),up([p[0]-n0[0],p[1]-n0[1]],y),up([r[0]-n1[0],r[1]-n1[1]],y),up([r[0]+n1[0],r[1]+n1[1]],y)],mix(col,fog,f));}};
  for(let i=Lf.length-2;i>=0;i--)poly([up(Rt[i]),up(Lf[i]),up(Lf[i+1]),up(Rt[i+1])],mix(Math.floor((a+Lf[i][2])/4)%2?[58,54,49]:[54,50,46],fog,far(Lf[i][2])));
  band(Rt,.12,[214,208,201],.01);band(Lf,.12,[214,208,201],.01);band(crv(i=>X.p[i]),.2,[237,195,124],.02);band(crv(i=>R.p[i]),.2,[255,255,255],.03);
  // where you started braking and the ideal apex, across the track
  const q=LNV.W.c,cross=(jn,col,lab)=>{const j=jn-a;if(j<j0||j>j1-1)return;const i=W(jn),k=W(jn+1);const u=(v,z)=>clip(T.x[z]-v*T.nx[z],.02,-(T.y[z]-v*T.ny[z]));const mid=(A,B,f)=>A.map((v,e)=>v+(B[e]-v)*f);const L=-T.wl[i],Rr=T.wr[i];poly([u(L,i),u(Rr,i),mid(u(Rr,i),u(Rr,k),.12),mid(u(L,i),u(L,k),.12)],col);
    const t=clip(T.x[i]-Rr*T.nx[i],1.1,-(T.y[i]-Rr*T.ny[i]));if(t[2]>4&&t[2]<150){const s=scr(t);c.font='600 12px "Titillium Web",sans-serif';const tw=c.measureText(lab).width;if(s[0]>-10&&s[0]<w+10){const x=Math.max(6,Math.min(w-tw-6,s[0]));c.fillStyle='rgba(20,17,13,.8)';c.fillRect(x-4,s[1]-13,tw+8,18);c.fillStyle=col;c.fillText(lab,x,s[1]);}}};
  const bc=LNV.D.corners.find(z=>z.k===q.k);if(bc?.brake!=null)cross(Math.round(bc.brake*(T.len/LNV.D.gA.len)/T.h),'#edc37c',tr('la tua frenata'));cross(q.ia,'#ffffff',tr('corda ideale'));
  // the ideal car: a wire box, the size of yours
  const box=(s,col)=>{const co=Math.cos(s.h),si=Math.sin(s.h),K=[];for(const y of [.05,1.05])for(const [u,v] of [[2.4,1],[2.4,-1],[-2.4,-1],[-2.4,1]])K.push(clip(s.x+u*co-v*si,y,-(s.y+u*si+v*co)));if(K.some(z=>z[2]<near))return;const Z=K.map(scr);c.strokeStyle=col;c.lineWidth=1.8;c.beginPath();for(let e=0;e<4;e++){const n1=(e+1)%4;c.moveTo(...Z[e]);c.lineTo(...Z[n1]);c.moveTo(...Z[4+e]);c.lineTo(...Z[4+n1]);c.moveTo(...Z[e]);c.lineTo(...Z[4+e]);}c.stroke();};
  box(st.I,'rgba(255,255,255,.92)');if(LNV.view==='abit')return;if(!lnCar(cam,st,w,h))box(st.B,tok('lapA'));}
// your car with the model of the garage; false when it cannot be drawn (no WebGL, model not there): then a gold box
function lnCar(cam,st,w,h){const cv=$('#lnGl');if(!cv||typeof cwDraw!=='function')return false;if(!LNV.gl){try{LNV.gl=p3GL(cv);}catch(e){}if(!LNV.gl){LNV.gl=null;return false;}cv.addEventListener('webglcontextlost',e=>{e.preventDefault();LNV.gl=null;},{once:true});}
  const o=LNV.gl,gl=o.gl,S=LNV.D.gA.S,model=cwShape(S),A=cwAsset(model,()=>{if(cv.isConnected)lnDraw();});if(A.wait||!A.parts)return false;const d=p3Scale(o,w,h),x=Math.round(w*d),y=Math.round(h*d);if(cv.width!==x||cv.height!==y){cv.width=x;cv.height=y;}
  gl.viewport(0,0,x,y);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  // the car's own axes: x left, y up, z forward
  const f=cam.f,l=p3Crs([0,1,0],f),p=cam.pos,G=[l[0],l[1],l[2],0,0,1,0,0,f[0],f[1],f[2],0,p[0],0,p[2],1],M=lnMul(cam.M,G),r=p3Sub(cam.e,p),eye=[p3Dot(r,l),r[1],p3Dot(r,f)];
  const g=LNV.D.gA,j=Math.min(g.n-1,Math.max(0,Math.round(LNV.X.o.i[LNV.W.W(LNV.W.a+Math.round(st.uB))]))),rd=(k,z)=>{const c=g.get(k);const v=c?c[j]:NaN;return Number.isFinite(v)?v:z;};
  const scene={E:1,road:true,cur:{rh:Object.fromEntries(VD_W.map(k=>[k,rd('Ride Height '+k,55)])),t:Object.fromEntries(VD_W.map(k=>[k,['Inner','Centre','Outer'].map(z=>rd('Tyre Temp '+k+' '+z,NaN))]))}};
  try{cwDraw(o,scene,model,A,M,eye);return true;}catch(e){console.warn('3D',e);return false;}}

// ---------- on the big map ----------
function lnLegend(){const s=LNV.R;if(!s)return `<span class="muted">${tr('Calcolo la linea ideale…')}</span>`;if(!s.ok)return `<span class="muted">${tr('Linea ideale non disponibile')}: ${esc(tr(s.why))}</span>`;
  return `<span><i style="background:#fff"></i>${tr('Linea ideale')} · ${tr('stimata')}</span><span><i style="background:var(--lapA)"></i>B · ${tr('il tuo giro')}</span><span><i style="background:rgba(238,107,111,.6)"></i>${tr('dove la tua linea costa tempo')}</span>`;}
function lnDrawMap(M,c,lw){const D=M.D;if(LNV.D!==D||!LNV.R?.ok||!LNV.X||!D.A?.o)return;const {R,X}=LNV,T=R.T,n=T.n,W=i=>((i%n)+n)%n,k=Math.cos(T.o.lat*Math.PI/180)*111320,dx=(T.o.lon-D.A.o.lon)*k,dy=(T.o.lat-D.A.o.lat)*110574;
  const seg=(p,a,b,col,wd)=>{c.beginPath();for(let j=a;j<=b;j++){const i=W(j),q=M.P(T.x[i]-p[i]*T.nx[i]+dx,T.y[i]-p[i]*T.ny[i]+dy);j===a?c.moveTo(...q):c.lineTo(...q);}c.strokeStyle=col;c.lineWidth=wd;c.lineJoin='round';c.stroke();};
  for(const q of X.cs)if(q.cost>=.05)seg(X.p,q.a-4,q.b+4,`rgba(238,107,111,${Math.min(.6,.22+q.cost).toFixed(2)})`,lw*3.2);seg(X.p,0,n-1,tok('lapA'),lw*.9);seg(R.p,0,n,'#fff',Math.max(1.6,lw*.6));}

(function(){const st=document.createElement('style');st.textContent=`
#twLn{margin:16px 0;container-type:inline-size}#twLn .warnc{color:var(--warn)}.lnwarn{margin:10px 0 0;color:var(--warn);font-size:var(--t3)}#twLn .panel-h{display:flex;align-items:baseline;gap:12px;flex-wrap:wrap}.lnb{padding:12px 14px}.lnw{min-height:60px}
#twLn b.up{color:#EE6B6F}#twLn b.dn{color:#4CC38A}
.lna{display:grid;grid-template-columns:minmax(0,1.12fr) minmax(0,1fr);gap:16px;align-items:start}.lna>*{min-width:0}
.lnt td,.lnt th{padding:7px 8px;font-size:var(--t2)}.lnt td:not(.l){font-size:var(--t2)}.lnt td small{color:var(--muted);font-family:var(--f-body)}.lnt tbody tr[aria-selected=true] td{background:rgba(237,195,124,.1)}.lnt tbody tr[aria-selected=true] td:first-child{box-shadow:inset 3px 0 #edc37c}
.lnt .lnn{margin-left:6px;padding:1px 7px;border:1px solid rgba(232,193,90,.5);border-radius:var(--r2);color:#e8c15a}
.lnbar{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin-bottom:8px}
.lnst{position:relative;height:clamp(300px,42vh,520px);border:1px solid var(--line);border-radius:var(--r3);overflow:hidden;background:var(--band)}.lnst canvas{position:absolute;inset:0;width:100%;height:100%;display:block}#lnGl{pointer-events:none}
.lnhud{position:absolute;left:10px;top:10px;display:flex;gap:14px;flex-wrap:wrap;padding:5px 10px;border-radius:var(--r2);background:rgba(14,12,9,.82);font-size:var(--t2)}.lnhud b{font-family:var(--f-mono)}.lnhud i{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:6px;background:var(--lapA)}.lnhud i.i{background:#fff}
.lnpl{display:flex;align-items:center;gap:10px;margin-top:8px}.lnpl input{flex:1;min-width:0;accent-color:#edc37c;min-height:32px}.lnpl .btn{min-width:44px}
.lntx{margin-top:10px;font-size:var(--t3);line-height:1.45}.lntx ul{margin:4px 0 8px;padding-left:20px}.lntx li:first-child{font-weight:600}.lntx p{margin:6px 0}.lnwarn{color:#e8c15a}
@container (max-width:1250px){.lnt .sxl{display:none}.lnt td,.lnt th{padding:7px 5px;font-size:var(--t2)}.lnt td:not(.l){font-size:var(--t1)}}
@container (max-width:1040px){.lna{grid-template-columns:1fr}}
`;document.head.appendChild(st);})();
