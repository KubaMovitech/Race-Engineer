// ================= the car seen from above (2.17, redrawn in 3.2) =================
// A real Hypercar or a real LMGT3 seen from above, in a 200 × 400 box, nose up: two images rendered from the 3D models of
// the app (cartop.js, made by tools/render_alto.js). The tyres are drawn here, over the body, because they carry data.
// Which of the two: by the class, or by the name of the car. Unknown cars are shown as a Hypercar.
function carTopModel(car,cls){const c=/hyper|lmh|lmdh|lmp|gt[3e]/i.test(cls||'')?cls:(typeof bopCar==='function'&&bopCar(car)?.cls)||car||'';return /gt[3e]|gt am/i.test(c)?'p992':'f499';}
const carTopOf=S=>carTopModel(S?.merged?.d?.car||S?.meta?.car||S?.meta?.carTwin,S?.merged?.d?.cls);
// each image is in the page once and the drawings point at it: a panel redrawn every second costs nothing
function carTopUse(model){const id='carTop-'+model;if(!document.getElementById(id)){const d=document.createElement('div');d.style.cssText='position:absolute;width:0;height:0;overflow:hidden';d.setAttribute('aria-hidden','true');
    d.innerHTML=`<svg width="0" height="0"><symbol id="${id}" viewBox="0 0 200 400"><image href="${CAR_ALTO[model].img}" width="200" height="400"/></symbol>
      <linearGradient id="${id}-t" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".62"/><stop offset=".22" stop-color="#000" stop-opacity=".12"/><stop offset=".45" stop-color="#fff" stop-opacity=".22"/><stop offset=".78" stop-color="#000" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity=".62"/></linearGradient></svg>`;document.body.append(d);}
  return `<use href="#${id}" width="200" height="400"/>`;}
// wheelFill(k) = one colour, or three from the left to the right edge of the tread as seen from above; null = no data
function carTopG({model='f499',wheels=true,wheelFill=null}={}){
  const wh=wheels?Object.entries(CAR_ALTO[model].w).map(([k,[x,y,w,h]])=>{const f=wheelFill?.(k),c=Array.isArray(f)?f:[f||'#2b2f36'],n=c.length,l=x-w/2,t=y-h/2,b=n>1?.7:0,q=(w-b*(n-1))/n;
    return `<rect x="${(l-2).toFixed(1)}" y="${(t-2).toFixed(1)}" width="${(w+4).toFixed(1)}" height="${h+4}" rx="6.5" fill="#07080a"/><g clip-path="inset(0 round 5px)">${c.map((v,i)=>`<rect x="${(l+i*(q+b)).toFixed(1)}" y="${t.toFixed(1)}" width="${q.toFixed(1)}" height="${h}" fill="${v||'#2b2f36'}"/>`).join('')}</g><rect x="${l.toFixed(1)}" y="${t.toFixed(1)}" width="${w}" height="${h}" rx="5" fill="url(#carTop-${model}-t)"/>`;}).join(''):'';
  return carTopUse(model)+wh;}
// the box is cut around the car
function carTopSVG(o={}){return `<svg viewBox="22 5 156 386" class="${o.cls||'pcarv'}" role="img" aria-label="Auto vista dall'alto">${carTopG(o)}${o.over||''}</svg>`;}
// temperatures of a tread (inner, centre, outer) in the order seen from above
const carTopBands=(k,I,C,O,heat)=>[I,C,O].some(Number.isFinite)?(k[1]==='L'?[O,C,I]:[I,C,O]).map(heat):null;
