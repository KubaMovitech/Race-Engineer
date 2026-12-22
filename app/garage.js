// Synchronized 3D view in the corner comparison. Reuse the WebGL renderer
// with its own camera and buffers, separate from the phase medians in Analisi tecnica.
const GAR={gl:null,ph:'cursor',E:1,view:'tq',who:'B',yaw:2.32,el:.257,select:'auto',zoom:1};
function garageDispose(){
  GAR.ro?.disconnect();GAR.ro=null;
  if(!GAR.gl)return;
  try{GAR.gl.gl.getExtension('WEBGL_lose_context')?.loseContext();}catch(e){}
  GAR.gl=null;GAR.cur=null;
}
function garageSelect(){
  const list=[['auto','Automatico'],['f499',CW_SPEC.f499.title],['p992',CW_SPEC.p992.title],['proto',CW_SPEC.proto.title]];
  return `<label class="garSel"><span>Modello 3D</span><select id="garSpec" aria-label="Modello 3D">${list.map(([k,n])=>`<option value="${k}" ${k===GAR.select?'selected':''}>${n}</option>`).join('')}</select></label>`;
}
function garageHTML(){
  return `<div class="garage"><canvas id="garModel" tabindex="0" aria-label="Ruota la vettura trascinando. Usa le viste per cambiare angolo."></canvas><canvas id="garLabels" aria-hidden="true"></canvas>
    <div class="garCam">${Object.entries(P3_VIEWS).map(([v,d])=>`<button type="button" aria-pressed="${v===GAR.view}" data-cam="${v}">${d[2]}</button>`).join('')}</div>
    <div class="garSource"><button type="button" id="garScale" aria-pressed="${GAR.E===5}" title="Amplifica solo il movimento verticale">Altezze ×${GAR.E}</button></div>
    <div id="garCaption"><strong id="garType"></strong><span id="garFile"></span></div>
    <div class="garZoom"><button type="button" id="garOut" aria-label="Riduci vettura">−</button><button type="button" id="garOne" title="Ripristina zoom">100%</button><button type="button" id="garIn" aria-label="Ingrandisci vettura">+</button></div>
    <p id="garEmpty" hidden></p></div>`;
}
function garageSide(D,z){
  return `<div class="labin garInfo"><div class="labline"><h1>Assetto al cursore</h1><span id="garDist"></span></div>
    <div class="garChoose" role="group" aria-label="Giro da mostrare in 3D">${['A','B'].map(k=>`<button type="button" data-car="${k}" aria-pressed="${GAR.who===k}">${k} · Giro ${D[k].l.num}</button>`).join('')}</div>
    <div class="garTable"><div class="garRow"><span>Altezze in mm</span><b>A</b><b>B</b><b>B − A</b></div>
      ${[...LAB_WN,'Ant. medio','Post. medio','Rake'].map((n,i)=>`<div class="garRow"><span>${n}</span><b id="garA${i}"></b><b id="garB${i}"></b><b id="garD${i}"></b></div>`).join('')}</div>
    <div><h3 id="garHeat"></h3><div class="garTyres">${LAB_W.map(w=>`<div><b>${w}</b>${[0,1,2].map(j=>`<span id="gar${w}${j}"></span>`).join('')}</div>`).join('')}</div></div>
    <small>Temperatura interna, centrale ed esterna in °C. Il grigio indica dati assenti.</small>
    <p>Modelli 3D indicativi. La telemetria segue il giro selezionato. Cambiare carrozzeria o amplificare le altezze modifica solo il disegno.</p></div>`;
}
function garageSample(g,d){
  const read=n=>g.S.deadCh?.[n]||!g.S.ch[n]?NaN:labAt(g,n,d);
  const rh={},t={};
  for(const w of LAB_W){rh[w]=read('Ride Height '+w);t[w]=['Inner','Centre','Outer'].map(k=>read('Tyre Temp '+w+' '+k));}
  const rhF=(rh.FL+rh.FR)/2,rhR=(rh.RL+rh.RR)/2;
  return {rh,t,rhF,rhR,vals:[...LAB_W.map(w=>rh[w]),rhF,rhR,rhR-rhF]};
}
function garageData(D){
  const cv=$('#garModel');if(!cv)return;
  const A=garageSample(D.gA,LAB.d),B=garageSample(D.gB,LAB.d),p=GAR.who==='B'?B:A;
  const valid=p.vals.slice(0,4).every(Number.isFinite);
  const status=$('#garEmpty');status.hidden=valid&&!!GAR.gl;
  if(!status.hidden)status.textContent=!valid?'Mancano altezze valide per le quattro ruote del giro '+GAR.who+'.':'WebGL non disponibile. Puoi confrontare le misure nella tabella.';
  cv.style.visibility=$('#garLabels').style.visibility=status.hidden?'visible':'hidden';
  const S=D[GAR.who].S,auto=cwDetect(S);
  GAR.model=GAR.select==='auto'?auto:GAR.select;
  const note=GAR.model!==auto?'Anteprima':'Modello';
  const car=archiveCar(proCarOf(S));
  const title=CW_SPEC[GAR.model].title;
  const file=note+' · Dati '+GAR.who+' · '+car;
  if($('#garType').textContent!==title)$('#garType').textContent=title;
  if($('#garFile').textContent!==file)$('#garFile').textContent=file;
  if(status.hidden){GAR.cur=p;GAR.data={ph:{cursor:p}};p3Render(GAR,cv,$('#garLabels'));}
  if(!$('#garDist'))return;
  $('#garDist').textContent=Math.round(LAB.d)+' m';
  for(let i=0;i<A.vals.length;i++){
    $('#garA'+i).textContent=labF(A.vals[i]);$('#garB'+i).textContent=labF(B.vals[i]);$('#garD'+i).textContent=labSg(B.vals[i]-A.vals[i],1);
  }
  $('#garHeat').textContent='Gomme · giro '+D[GAR.who].l.num;
  for(const w of LAB_W)p.t[w].forEach((v,j)=>{const el=$('#gar'+w+j);el.textContent=labF(v,0);el.style.background=Number.isFinite(v)?p3Css(v):'#373e49';el.style.color=Number.isFinite(v)?'#080b10':'#ebedf2';});
}
function garageBind(){
  const cv=$('#garModel');
  try{GAR.gl=p3GL(cv);}catch(e){GAR.gl=null;}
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
  $$('.garCam button').forEach(b=>b.onclick=()=>{[GAR.yaw,GAR.el]=P3_VIEWS[b.dataset.cam];angle(b.dataset.cam);});
  let drag=null;
  cv.onpointerdown=e=>{cv.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,GAR.yaw,GAR.el];};
  cv.onpointermove=e=>{if(!drag)return;GAR.yaw=drag[2]-(e.clientX-drag[0])*.009;GAR.el=labCap(drag[3]+(e.clientY-drag[1])*.009,.02,1.52);angle('');};
  cv.onpointercancel=cv.onlostpointercapture=cv.onpointerup=()=>drag=null;
  cv.addEventListener('webglcontextlost',()=>{if(cv.isConnected){GAR.gl=null;labDraw();}});
}
