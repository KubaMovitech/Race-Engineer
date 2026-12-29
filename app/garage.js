// Synchronized 3D view in the corner comparison. Reuse the WebGL renderer
// with its own camera and buffers, separate from the phase medians in Analisi tecnica.
const GAR={gl:null,ph:'cursor',E:1,view:'tq',who:'B',yaw:2.32,el:.257,select:'auto',zoom:1,redraw:()=>labDraw()};
function garageDispose(){
  GAR.ro?.disconnect();GAR.ro=null;
  if(!GAR.gl)return;
  try{GAR.gl.gl.getExtension('WEBGL_lose_context')?.loseContext();}catch(e){}
  GAR.gl=null;GAR.cur=GAR.ref=null;
}
function garageSelect(){
  const list=[['auto','Automatico'],['f499',CW_SPEC.f499.title],['p992',CW_SPEC.p992.title],['proto',CW_SPEC.proto.title]];
  return `<label class="garSel"><span>Modello 3D</span><select id="garSpec" aria-label="Modello 3D">${list.map(([k,n])=>`<option value="${k}" ${k===GAR.select?'selected':''}>${n}</option>`).join('')}</select></label>`;
}
function garageHTML(){
  return `<div class="garage"><canvas id="garModel" tabindex="0" role="img" aria-label="Vettura 3D. Trascina per ruotarla, con la tastiera usa le frecce; più e meno cambiano lo zoom." aria-describedby="garCaption"></canvas><canvas id="garLabels" aria-hidden="true"></canvas>
    <div class="garCam garGrp" role="group" aria-label="Vista della vettura">${Object.entries(P3_VIEWS).map(([v,d])=>`<button type="button" aria-pressed="${v===GAR.view}" data-cam="${v}">${d[2]}</button>`).join('')}</div>
    <div class="garSource garGrp"><button type="button" id="garScale" aria-pressed="${GAR.E===5}" title="Amplifica cinque volte il movimento verticale del disegno. Le misure restano quelle registrate.">Altezze ×${GAR.E}</button></div>
    <div id="garCaption"><strong id="garType"></strong><span id="garFile"></span></div>
    <div class="garZoom garGrp" role="group" aria-label="Zoom della vettura"><button type="button" id="garOut" aria-label="Riduci vettura">−</button><button type="button" id="garOne" title="Ripristina zoom">100%</button><button type="button" id="garIn" aria-label="Ingrandisci vettura">+</button></div>
    <p id="garEmpty" role="status" hidden></p></div>`;
}
function garageSide(D,z){
  return `<div class="labin garInfo"><div class="labline"><h1>Assetto al cursore</h1><span id="garDist"></span></div>
    <div class="garChoose" role="group" aria-label="Giro da mostrare in 3D">${['A','B'].map(k=>`<button type="button" data-car="${k}" aria-pressed="${GAR.who===k}">${k} · Giro ${D[k].l.num}</button>`).join('')}</div>
    <div class="garTable"><div class="garRow"><span>Altezze in mm</span><b>A</b><b>B</b><b>B − A</b></div>
      ${[...LAB_WN,'Ant. medio','Post. medio','Rake'].map((n,i)=>`<div class="garRow${i>3?' garMean':''}"><span>${n}</span><b id="garA${i}"></b><b id="garB${i}"></b><b id="garD${i}"></b></div>`).join('')}</div>
    <div><h3 id="garHeat"></h3><div class="garTyres">${['',''].map(()=>'<div class="garTh"><b></b><small>int.</small><small>centro</small><small>est.</small></div>').join('')}${LAB_W.map(w=>`<div><b>${w}</b>${[0,1,2].map(j=>`<span id="gar${w}${j}"></span>`).join('')}</div>`).join('')}</div></div>
    <p class="garNote"><b>Misurati</b> altezze e temperature del giro scelto, al cursore. <b>Indicativi</b> forma, passo e carreggiata del modello: non entrano nei calcoli.</p></div>`;
}
function garageSample(g,d){
  const read=n=>g.S.deadCh?.[n]||!g.S.ch[n]?NaN:labAt(g,n,d);
  const rh={},t={};
  for(const w of LAB_W){rh[w]=read('Ride Height '+w);t[w]=['Inner','Centre','Outer'].map(k=>read('Tyre Temp '+w+' '+k));}
  const rhF=(rh.FL+rh.FR)/2,rhR=(rh.RL+rh.RR)/2;
  return {rh,t,rhF,rhR,vals:[...LAB_W.map(w=>rh[w]),rhF,rhR,rhR-rhF]};
}
// what the caption says about the model: recognised from the session, generic, chosen by hand, or drawn by the simple generator
function garageNote(auto,any){
  const lib=CW_LIB[GAR.model];
  if(lib?.wait)return 'Carico il modello…';
  return (GAR.model!==auto?'Anteprima':any?'Sagoma di una LMGT3':auto==='proto'?'Sagoma generica':'Modello riconosciuto')+(lib?.fail?', disegno semplificato':'');
}
function garageData(D){
  const cv=$('#garModel');if(!cv)return;
  const A=garageSample(D.gA,LAB.d),B=garageSample(D.gB,LAB.d),p=GAR.who==='B'?B:A,o=GAR.who==='B'?A:B;
  const four=s=>s.vals.slice(0,4).every(Number.isFinite),valid=four(p);
  const status=$('#garEmpty');status.hidden=valid&&!!GAR.gl;
  if(!status.hidden)status.textContent=!valid?'Mancano altezze valide per le quattro ruote del giro '+GAR.who+'. Scegli l’altro giro o leggi le misure nella tabella.':'WebGL non disponibile. Puoi confrontare le misure nella tabella.';
  cv.style.visibility=$('#garLabels').style.visibility=status.hidden?'visible':'hidden';
  const S=D[GAR.who].S,auto=cwShape(S),any=cwDetect(S)!==auto;   // any = the shape of the class, not of this very car
  GAR.model=GAR.select==='auto'?auto:GAR.select;
  if(status.hidden){
    // legacy names: --lapA is the analysed lap B (gold), --lapB the reference A (silver)
    Object.assign(GAR,{cur:p,data:{ph:{cursor:p}},ink:GAR.who==='B'?'--lapA':'--lapB',refInk:GAR.who==='B'?'--lapB':'--lapA',ref:D.A.l!==D.B.l&&four(o)?o:null});
    GAR.cap=$('#garCaption');p3Render(GAR,cv,$('#garLabels'));
  }
  const title=any&&GAR.model===auto?'LMGT3':CW_SPEC[GAR.model].title,car=archiveCar(proCarOf(S))||'Auto non indicata';
  const file=[garageNote(auto,any),'Dati '+GAR.who,car===title?'':car,srcOf(S)?'MoTeC + DuckDB':srcFmt(S)].filter(Boolean).join(' · ');
  if($('#garType').textContent!==title)$('#garType').textContent=title;
  if($('#garFile').textContent!==file)$('#garFile').textContent=file;
  if(!$('#garDist'))return;
  $('#garDist').textContent=Math.round(LAB.d)+' m';
  for(let i=0;i<A.vals.length;i++){
    $('#garA'+i).textContent=labF(A.vals[i]);$('#garB'+i).textContent=labF(B.vals[i]);$('#garD'+i).textContent=labSg(B.vals[i]-A.vals[i],1);
  }
  $('#garHeat').textContent='Gomme in °C · Giro '+D[GAR.who].l.num;
  for(const w of LAB_W)p.t[w].forEach((v,j)=>{const el=$('#gar'+w+j);el.textContent=labF(v,0);el.style.background=Number.isFinite(v)?p3Css(v):'#373e49';el.style.color=Number.isFinite(v)?'#080b10':'#ebedf2';});
}
function garageBind(){
  const cv=$('#garModel');
  const open=()=>{try{GAR.gl=p3GL(cv);}catch(e){GAR.gl=null;}};open();
  if(window.ResizeObserver){GAR.ro?.disconnect();GAR.ro=new ResizeObserver(()=>{if(cv.isConnected&&LAB.garage)labDraw();});GAR.ro.observe(cv);}
  $('#garSpec').onchange=e=>{GAR.select=e.target.value;labDraw();};
  const zoom=k=>{GAR.zoom=labCap(k,.75,1.8);$('#garOne').textContent=Math.round(100*GAR.zoom)+'%';labDraw();};
  $('#garOne').textContent=Math.round(100*GAR.zoom)+'%';
  $('#garOne').onclick=()=>zoom(1);$('#garIn').onclick=()=>zoom(GAR.zoom+.12);$('#garOut').onclick=()=>zoom(GAR.zoom-.12);
  cv.addEventListener('wheel',e=>{e.preventDefault();zoom(GAR.zoom-.08*Math.sign(e.deltaY));},{passive:false});
  $('#labSide').onclick=e=>{
    const b=e.target.closest('[data-car]');if(!b)return;
    GAR.who=b.dataset.car;$$('.garChoose button').forEach(x=>x.setAttribute('aria-pressed',x===b));labDraw();
  };
  $('#garScale').onclick=e=>{GAR.E=GAR.E===5?1:5;e.target.setAttribute('aria-pressed',GAR.E===5);e.target.textContent='Altezze ×'+GAR.E;labDraw();};
  const angle=v=>{GAR.view=v;$$('.garCam button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.cam===v));labDraw();};
  const turn=(yaw,el)=>{GAR.yaw=yaw;GAR.el=labCap(el,.02,1.52);angle('');};
  $$('.garCam button').forEach(b=>b.onclick=()=>{[GAR.yaw,GAR.el]=P3_VIEWS[b.dataset.cam];angle(b.dataset.cam);});
  let drag=null;
  // a click does not take the focus: the arrows keep moving the cursor of the graphs, and turn the car only when it is reached with Tab
  cv.onmousedown=e=>e.preventDefault();
  cv.onpointerdown=e=>{cv.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,GAR.yaw,GAR.el];};
  cv.onpointermove=e=>{if(drag)turn(drag[2]-(e.clientX-drag[0])*.009,drag[3]+(e.clientY-drag[1])*.009);};
  cv.onpointercancel=cv.onlostpointercapture=cv.onpointerup=()=>drag=null;
  cv.onkeydown=e=>{
    const d={ArrowLeft:[.12,0],ArrowRight:[-.12,0],ArrowUp:[0,.08],ArrowDown:[0,-.08]}[e.key],k={'+':.12,'=':.12,'-':-.12}[e.key];
    if(!d&&!k)return;
    e.preventDefault();e.stopPropagation();
    if(d)turn(GAR.yaw+d[0],GAR.el+d[1]);else zoom(GAR.zoom+k);
  };
  cv.addEventListener('webglcontextlost',e=>{if(!cv.isConnected)return;e.preventDefault();GAR.gl=null;labDraw();});
  cv.addEventListener('webglcontextrestored',()=>{if(cv.isConnected){open();labDraw();}});
}
