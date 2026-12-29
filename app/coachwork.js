// Original parametric display models. All lengths are illustrative and isolated
// from analytics. Coordinates follow pose3d (front = +Z, height = +Y, left side = +X).
// cwBuild is the fallback of the Blender models drawn by car3d.js: it is used when an asset is missing or unreadable.
const CW_SPEC={
  proto:{title:'Prototipo generico',wb:3.15,track:1.70,r:.36},
  f499:{title:'Ferrari 499P',wb:3.15,track:1.655,r:.35},
  p992:{title:'Porsche 911 GT3 R (992)',wb:2.507,track:1.70,r:.345}
};
function cwDetect(S){
  const m=S?.meta||{},name=String(S?.merged?.d?.car||m.car||m.carTwin||'').toLowerCase().replace(/[_-]+/g,' ');
  if(/\b499[\s_-]*p\b/.test(name)&&!name.includes('modificata'))return 'f499';
  if(!/cup|gt3\s*rs\b|rsr|\b991\b|\b963\b/.test(name)&&/\b992\b/.test(name)&&/gt3[\s_-]*r\b|lmgt3/.test(name))return 'p992';
  return 'proto';
}
// the shape to draw: an LMGT3 without a model of its own looks like a GT3, not like a prototype
function cwShape(S){const m=cwDetect(S);return m==='proto'&&carTopOf(S)==='p992'?'p992':m;}
function cwWheel(model,k){
  if(model==='proto')return P3_WH[k];
  const a=CW_SPEC[model],front=k[0]==='F';
  return {x:(k[1]==='L'?1:-1)*a.track/2,z:(front?1:-1)*a.wb/2,w:front?.30:.33};
}
function cwBuild(model){
  const spec=CW_SPEC[model],gt=model==='p992',ax=spec.wb/2;
  const M={P:[],N:[],C:[],S:[],K:[]};
  const paint=p3Hex(gt?'#bdc1c6':'#b91623'),ink=p3Hex('#11151d'),graph=p3Hex('#242934'),black=p3Hex('#06080b'),
    glass=p3Hex('#101d2c'),metal=p3Hex('#949aa0'),gold=p3Hex('#e9bb6a'),red=p3Hex('#ff2932'),white=p3Hex('#e0f6ff');
  const pi=Math.PI,sin=Math.sin,cos=Math.cos,abs=Math.abs,exp=Math.exp,pow=Math.pow;
  const lerp=(a,b,t)=>a+(b-a)*t,gauss=(x,w)=>exp(-(x*x)/(w*w));
  const face=(p,c,k=.28,s=1)=>p3Face(M,p,c,s,k);
  const box=(x,y,z,w,h,d,c,k=.3,s=1)=>p3Box(x,y,z,w,h,d,c,s,k).forEach(q=>face(q.p,c,k,s));
  const tube=(p,q,r,c,k=.3,s=1,n=9)=>{
    const A=p3Nrm(p3Sub(q,p)),B=p3Nrm(p3Crs(A,abs(A[1])<.9?[0,1,0]:[1,0,0])),C=p3Crs(A,B);
    const at=(a,t)=>a.map((v,i)=>v+r*(B[i]*cos(t)+C[i]*sin(t)));
    for(let i=0;i<n;i++){const a=i*2*pi/n,b=(i+1)*2*pi/n;face([at(p,a),at(p,b),at(q,b),at(q,a)],c,k,s);}
  };
  const path=(p,r,c,k,s)=>{for(let i=1;i<p.length;i++)tube(p[i-1],p[i],r,c,k,s,6);};
  // Derivatives on both axes avoid the visible seam of flat shaded quads.
  function grid(n,m,fn,mat,shine=.36,s=1){
    const pts=[],nor=[];
    for(let j=0;j<=m;j++)for(let i=0;i<=n;i++)pts.push(fn(i/n,j/m));
    const at=(i,j)=>j*(n+1)+i;
    for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
      const a=p3Sub(pts[at(Math.min(n,i+1),j)],pts[at(Math.max(i-1,0),j)]),
        b=p3Sub(pts[at(i,Math.min(m,j+1))],pts[at(i,Math.max(j-1,0))]);
      nor.push(p3Nrm(p3Crs(a,b)));
    }
    for(let j=0;j<m;j++)for(let i=0;i<n;i++){
      const a=at(i,j),b=a+1,d=a+n+1,e=d+1,u=(i+.5)/n,v=(j+.5)/m;
      const col=typeof mat==='function'?mat(u,v):mat;
      if(!col)continue;
      const k=typeof shine==='function'?shine(u,v):shine;
      for(const h of [a,b,e,a,e,d]){M.P.push(...pts[h]);M.N.push(...nor[h]);M.C.push(...col);M.S.push(s);M.K.push(k);}
    }
  }
  const ell=(x,y,z,rx,ry,rz,c,k=.36,tilt=0)=>{
    grid(24,12,(u,v)=>{const a=u*2*pi,b=(v-.5)*pi,h=ry*sin(b),d=rz*cos(a)*cos(b);
      return [x+rx*sin(a)*cos(b),y+h*cos(tilt)-d*sin(tilt),z+h*sin(tilt)+d*cos(tilt)];},c,k);
  };
  // Smooth sections, interpolated from the tail to the nose.
  function profile(rows){
    return z=>{
      let j=0;while(j<rows.length-2&&rows[j+1][0]<z)j++;
      const a=rows[j],b=rows[j+1],p=rows[Math.max(0,j-1)],q=rows[Math.min(j+2,rows.length-1)];
      const h=b[0]-a[0],t=Math.min(1,Math.max(0,(z-a[0])/h)),r=1-t;
      return a.slice(1).map((_,i)=>{i++;
        const v=(b[i]-p[i])/(b[0]-p[0]),w=(q[i]-a[i])/(q[0]-a[0]);
        return a[i]*r*r*(1+2*t)+b[i]*t*t*(1+2*r)+h*t*r*(r*v-t*w);});
    };
  }
  // Body half-width, bonnet, shoulder and sill. The 499P has a narrow raised
  // centre section, tunnels beside the nose and separate front wheel fairings.
  const stations=gt?[
    [-2.26,.72,.56,.52,.16],[-2.15,.88,.67,.64,.12],[-1.95,.965,.72,.735,.1],
    [-1.57,1.016,.75,.81,.07],[-1.25,1.025,.76,.83,.065],[-.89,1.00,.75,.773,.07],
    [-.59,.938,.72,.707,.07],[.15,.917,.71,.695,.067],[.7,.96,.674,.714,.063],
    [1.01,1.003,.634,.795,.05],[1.27,1.01,.60,.82,.055],[1.63,.994,.545,.755,.05],
    [1.91,.956,.491,.61,.045],[2.12,.86,.427,.437,.045],[2.26,.61,.368,.356,.05]
  ]:[
    [-2.36,.91,.40,.48,.13],[-2.17,.975,.54,.60,.08],[-1.94,1.001,.62,.741,.06],
    [-1.57,1.012,.695,.81,.055],[-1.22,.993,.725,.75,.065],[-.94,.981,.722,.599,.075],
    [-.57,.988,.68,.513,.083],[-.13,.934,.65,.41,.091],[.27,.854,.609,.315,.094],
    [.56,.915,.57,.27,.078],[.85,.94,.523,.532,.064],[1.16,.986,.46,.74,.05],
    [1.53,1.01,.395,.811,.045],[1.84,1.005,.34,.769,.049],[2.16,.978,.29,.573,.052],
    [2.33,.939,.268,.466,.054],[2.43,.843,.238,.417,.05]
  ];
  const back=stations[0][0],nose=stations[stations.length-1][0],shape=profile(stations);
  const arch=z=>{const d=abs(abs(z)-ax);return d>=.407?0:.32+Math.sqrt(.407*.407-d*d);};
  function shell(z,u,s){
    const [w,c,f,b]=shape(z),q=arch(z),t=u;
    const h=gt?lerp(c,f,Math.pow(t,3.8))+.035*gauss(t-.83,.135):
      lerp(c,f,Math.pow(t,2.1))-(.258*gauss(z-1.6,.99)+.12*gauss(z+.43,.69))*gauss(t-.49,.168)
      +.032*gauss(t-.84,.19);
    const drop=.067*pow(t,19),a=Math.min(1,Math.max(0,(t-.566)/.123));
    return [s*w*t,h-drop+a*Math.max(0,q+.025-h+drop),z];
  }
  function wall(z,v,s){
    const [w,c,f,b]=shape(z),q=arch(z),top=shell(z,1,s);
    const y=lerp(top[1],Math.max(q||b,b),v);
    const pinch=gt?.068*gauss(z,.8):.19*gauss(z-.19,.76);
    return [s*(w-.027*v*v-(q?0:pinch*sin(pi*v))),y,z];
  }
  const line=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n));
  const onTop=(z,u,s,dy=.004)=>{const p=shell(z,u,s);p[1]+=dy;return p;};
  for(const s of [-1,1]){
    const Z=t=>lerp(back,nose,t);
    grid(40,128,(u,t)=>shell(Z(t),u,s),(u,t)=>{
      const z=Z(t);
      if(gt)return u<.1?graph:u<.125?gold:paint;
      if(u<.045||u>.725&&u<.767&&z>.94)return gold;
      if(u>.39&&u<.57&&z>.82||u>.56&&z>-.6&&z<.82)return ink;
      return paint;
    },.46);
    const seg=[back,-ax-.407,-ax+.407,ax-.407,ax+.407,nose];
    for(let i=0;i<5;i++){
      const segZ=t=>i%2?(i===1?-ax:ax)-.4069999*cos(t*pi):lerp(seg[i],seg[i+1],t);
      grid(40,10,(t,v)=>wall(segZ(t),v,s),(t,v)=>{
        const z=segZ(t);
        if(i%2)return paint;
        if(!gt&&i===2&&z>-.88&&z<.8)return v<.16?paint:v<.24?gold:ink;
        return v>.79?ink:v>.69?gold:paint;
      });
      if(i%2){
        grid(44,2,(t,v)=>{const p=wall(segZ(t),1,s);p[0]-=s*v*.29;return p;},black,.07);
        path(line(42,t=>wall(segZ(t),1,s)),.014,ink);
      }
    }
    // Screened wheel wells. Side skirts are fixed to the sprung body.
    box(s*.745,.033,0,.49,.038,2*(ax-.425),ink);
    box(s*.989,.054,0,.024,.017,2*(ax-.425),gold);

    for(const z of [back,nose])grid(36,8,(u,v)=>{
      const p=shell(z,u,s);p[1]=lerp(p[1],shape(z)[3],v);return p;
    },(u,v)=>v>.28?ink:paint,.33);
    // Gold pinstriping down the side channels.
    if(!gt)path(line(42,t=>onTop(.92+1.50*t,.615,s)),.009,gold);
  }
  box(0,.01,0,1.35,.04,4.40,black);
  const blade=(end,width,len,thick,c)=>{
    grid(40,4,(t,v)=>{const x=(2*t-1)*width;
      return [x,.024+thick*v,end-Math.sign(end)*.153*pow(abs(x)/width,4)];},c,.28);
    grid(40,4,(t,v)=>{const x=(2*t-1)*width;
      return [x,.024+thick,end-Math.sign(end)*(.153*pow(abs(x)/width,4)+len*v)];},ink,.3);
  };
  blade(nose+.13,1.022,.51,.025,graph);blade(back-.05,1,.41,.032,graph);
  // Separate greenhouse, with a curved roof and distinct front and rear glazing.
  const canopy=gt?[
    [-1.98,.49,.66,.72],[-1.7,.60,.70,.85],[-1.31,.665,.728,1.03],[-.90,.707,.737,1.167],
    [-.52,.733,.73,1.224],[-.15,.746,.72,1.238],[.154,.756,.71,1.202],[.32,.764,.698,1.133],
    [.58,.775,.666,.975],[.86,.774,.644,.788],[1.02,.669,.60,.63]
  ]:[
    [-1.41,.379,.595,.69],[-1.01,.446,.575,.818],[-.67,.497,.58,.969],[-.4,.513,.583,1.018],
    [-.12,.524,.574,1.051],[.15,.523,.567,1.047],[.39,.517,.540,.996],[.66,.47,.509,.847],
    [.936,.428,.451,.66],[1.19,.287,.382,.439]
  ];
  const cab=profile(canopy),zMin=canopy[0][0],zMax=canopy[canopy.length-1][0];
  const screen=(z,t,s)=>{const [w,b,h]=cab(z),q=t*pi*.5;
    return [s*w*sin(q)*(.93+.07*t),b+(h-b)*pow(Math.max(0,cos(q)),gt?.59:.84),z];};
  const post=t=>gt?.205+.58*pow(t,3):.145+.285*pow(t,4);
  for(const s of [-1,1]){
    const lower=gt?-.50:-.29;
    const roofZ=(u,t)=>{const a=post(u);
      return t<.625?lerp(zMin,a,t/.625):lerp(a,zMax,(t-.625)/.375);};
    const material=(u,t)=>{
      const z=roofZ(u,t);
      if(u>.94||z>zMax-.066)return ink;
      if(u>.59&&z>(gt?-1.31:-.645)&&z<post(u))return z>lower-.062&&z<lower?ink:glass;
      if(z>post(u)&&u<.59)return glass;
      if(u>.59&&z>post(u)&&z<zMax-.10)return ink;
      if(gt&&z<-.91&&z>-1.74&&u<.526)return glass;
      if(u<.073)return graph;
      if(u<.101)return gold;
      return paint;
    };
    grid(42,96,(u,t)=>screen(roofZ(u,t),u,s),material,(u,t)=>material(u,t)===glass?.73:.45);
    path(line(34,u=>screen(post(u*.59),u*.59,s)),.015,ink);
    path(line(28,t=>screen(post(.59)+t*(zMax-post(.59)),.59,s)),.018,paint);
    path(line(30,t=>screen(lerp(lower,post(.59),t),.59,s)),.012,ink);
    path(line(28,t=>screen(lerp(zMin+.15,zMax-.11,t),.95,s)),.013,black);
    path(line(20,t=>screen(post(.59+.36*t),.59+.36*t,s)),gt?.027:.018,paint);
    path(line(16,t=>screen(lower,.59+t*.36,s)),.019,ink);
    const my=gt?.825:.726,mz=gt?.571:.857,mx=gt?1.018:.83;
    tube([s*(gt?.742:.576),my-.144,mz+.03],[s*mx,my,mz],.018,graph);
    ell(s*mx,my,mz,.109,.052,.086,ink);ell(s*mx,my+.019,mz+.008,.107,.041,.08,gold);
    ell(s*mx,my-.004,mz-.065,.082,.035,.01,metal);
  }
  path(line(20,t=>screen(lerp(zMax-.085,gt?.545:.382,t),.25*t,1).map((a,i)=>i===1?a+.014:a)),.009,black);
  tube([0,gt?1.227:1.009,-.285],[0,gt?1.377:1.198,-.329],.006,ink);

  // Front fascia, headlamps, fender vents and side intakes.
  const led=(x,y,z,rx,ry,c,angle=0,k=1.6)=>{
    const at=(t,v)=>[x+rx*v*cos(t),y+ry*v*sin(t)*cos(angle),z-ry*v*sin(t)*sin(angle)];
    for(let i=0;i<32;i++)face([[x,y,z],at(i*pi/16,1),at((i+1)*pi/16,1)],c,k);
  };
  if(gt){
    box(0,.1,2.267,.994,.211,.024,black);
    for(let i=-16;i<=16;i++)box(.029*i,.11,2.284,.005,.184,.01,graph);
    for(let i=0;i<4;i++)box(0,.129+.042*i,2.291,.936,.006,.008,graph);
    box(0,.344,2.258,1.12,.025,.02,paint);
    for(const s of [-1,1]){
      // Tilted lenses with recessed four-point lights and a shoulder
      // interpolated into the body. Projecting the lens on the hood distorts it.
      const head=(t,m)=>{const a=t*2*pi,h=m*sin(a);
        return [s*(.736+.147*m*cos(a)),.613+.129*h+.012*(1-m*m),1.955-.142*h+.022*(1-m*m)];};
      grid(48,9,(t,v)=>{
        const inner=head(t,1),x=.736+.188*cos(t*2*pi),z=1.938-.197*sin(t*2*pi),
          outer=onTop(z,Math.min(.989,x/shape(z)[0]),s,-.003);
        return inner.map((r,j)=>lerp(r,outer[j],v)+(j===1?.011*sin(pi*v):0));
      },paint,.42);
      grid(48,20,head,(t,m)=>m>.945?ink:m>.872?white:m>.787?graph:glass,(t,m)=>m>.872&&m<=.945?1.9:.32);
      for(const i of [-1,1])for(const j of [-1,1]){
        const p=head(Math.atan2(j,i)/(2*pi),.515);
        led(p[0],p[1]+.007,p[2]+.01,.023,.024,metal,.842,.24);
        led(p[0],p[1]+.010,p[2]+.015,.017,.017,white,.842);
      }
      // Air channels in the bumper wrap around the outer corners.
      const port=(t,v)=>[s*(.542+.4*t-.037*v),.089+.24*v+.058*t,2.293-.208*t*t-.01*v];
      grid(16,6,port,black,.13);
      for(const a of [0,1])path(line(14,t=>port(t,a)),.024,paint);
      for(const v of [.26,.54,.8])path(line(14,t=>port(t,v)),.008,graph);
      for(const a of [0,1])tube(port(a,0),port(a,1),.027,paint);
      for(let j=0;j<2;j++)path(line(12,t=>[s*(.83+.197*t),.088+.087*j+.084*t,2.256-.48*t]),.018,ink);
      grid(14,14,(u,t)=>onTop(1.02+.55*t,.10+.29*u-.047*t,s,.012),ink,.1);
      for(let j=0;j<6;j++)path(line(8,u=>onTop(1.032+j*.078,.10+.26*u,s,.018)),.009,graph);
      const side=(z,v,d)=>{const p=wall(z,v,s);p[0]+=s*d;return p;};
      grid(9,12,(u,v)=>side(-.77+.30*u+.105*v,.125+v*.54,.008),ink,.2);
      path(line(20,t=>side(.712-.111*t,.07+.80*t,.006)),.006,black);
      path(line(20,t=>side(-.523+.097*t,.01+.82*t,.006)),.006,black);
      path(line(30,t=>side(-.515+t*1.202,.078,.008)),.005,graph);
      box(s*.911,.547,-.24,.023,.024,.134,ink);
      // Narrow longitudinal colour graphic and rocker vents.
      for(let j=0;j<3;j++)grid(3,10,(u,t)=>side(-.405+j*.094+.20*t+u*.049,.665-t*.45,.011),j===2?gold:graph,.35);
    }
    ell(0,1.221,-.445,.171,.089,.286,ink);ell(0,1.242,-.247,.132,.049,.107,black);
    for(let j=0;j<7;j++)box(0,.759-.012*j,-1.873-.034*j,1.018,.021,.014,ink);
  }else{
    // Raised central nose, twin radiator mouths and the dorsal air intake.
    box(0,.198,2.432,.61,.038,.028,paint);
    box(0,.141,2.434,.67,.023,.04,ink);
    box(0,.08,2.441,.381,.021,.028,red);
    ell(0,1.038,-.18,.142,.094,.409,paint);
    ell(0,1.064,.108,.122,.055,.072,black);
    ell(0,1.078,.124,.104,.032,.048,ink);
    for(const s of [-1,1]){
      const lip=(u,t)=>[s*(.307+.669*u),.068+.295*t+.021*u,2.482-.103*u*u-.015*t];
      grid(26,3,lip,black,.11);
      path(line(32,t=>lip(t,0)),.017,graph);path(line(32,t=>lip(t,1)),.029,paint);
      for(let j=0;j<8;j++)tube(lip(.06+j*.116,.05),lip(.06+j*.116,.89),.006,graph);
      tube(lip(.75,0),lip(.87,.97),.019,paint);
      tube(lip(.16,0),lip(.06,.98),.016,graph);
      // Two swept LED strips under each dark lens and an outer vertical light.
      const lamp=(u,v)=>[s*(.549+u*.42),.368+.093*v+.025*u+.016*u*u,2.484-.103*u*u-.021*v];
      grid(32,8,lamp,glass,.29);
      grid(32,5,(u,v)=>{
        const p=lamp(u,1),z=p[2]-.137;
        const q=onTop(z,Math.min(.991,abs(p[0])/shape(z)[0]),s,-.007);
        return p.map((a,i)=>lerp(a,q[i],v));},paint,.39);
      grid(6,5,(u,v)=>{const p=lip(1,v);return [p[0]+s*(.019*u),p[1],p[2]-.225*u];},paint,.36);
      path(line(32,u=>lamp(u,.998)),.009,ink);
      for(const t of [.20,.80])path(line(22,u=>lamp(.05+.87*u,t)),.008,white,1.9);
      tube(lamp(.919,.1),lamp(.919,.82),.012,white,1.9);
      for(let j=0;j<3;j++)tube(lamp(.648+j*.078,.29),lamp(.648+j*.078,.66),.012,white,1.9);
      for(let j=0;j<2;j++)face([[s*.902,.127+j*.091,2.416],[s*1.023,.139+j*.091,2.29],[s*1.016,.26+j*.06,1.98],[s*.916,.16+j*.07,2.14]],graph,.35);
      // Broad side tunnels, angular intake lips and rear buttresses.
      const side=(t,v)=>[s*(.994-.132*t),.102+.429*v-.24*t*v,-.937+t*1.492+.25*v];
      grid(20,8,side,black,.14);
      path(line(18,t=>side(t,1)),.027,paint);
      path(line(18,t=>side(t,.89)),.011,gold);
      path(line(8,t=>side(0,t)),.022,paint);
      for(let j=0;j<4;j++)tube(side(.14+j*.13,.09),side(.117+j*.13,.85),.009,graph);
      path(line(32,t=>onTop(-1.986+1.451*t,.598-.11*t,s,.018)),.029,paint);
      for(let i=0;i<7;i++)path(line(8,t=>onTop(-1.92+.135*i+.064*t,.17+.30*t,s,.018)),.013,ink);
      for(const d of [1.01,1.084,1.155])path(line(8,t=>onTop(d,.69+.244*t,s,.01)),.016,black);
    }
    for(const s of [-1,1]){
      const fin=[[s*.014,.615,-.39],[s*.014,1.103,-.376],[s*.014,1.024,-2.179],[s*.014,.43,-2.32]];
      face(fin,paint,.4);tube(fin[1],fin[2],.013,gold);
      face([[s*.015,.945,-1.41],[s*.015,1.027,-2.167],[s*.015,.646,-2.156]],ink,.33);
    }
  }
  for(const s of [-1,1]){
    for(let j=0;j<5;j++){
      const z=gt?1.211+j*.068:1.524+j*.062;
      grid(12,2,(u,v)=>onTop(z+.027*v+.019*u,.761+.155*u,s,.015),black,.15);
    }
  }
  // Diffuser, rear LED strip and two element, suspended wing.
  const wh=gt?1.282:1.067,wz=gt?-2.173:-2.303;
  const aero=(a,b,c,t,ang,col)=>p3Plate(0,a,b,c,.023,t,ang,col).forEach(q=>face(q.p,col,.422));
  aero(wh,wz,1.951,.316,-.119,graph);aero(wh+.049,wz-.192,1.95,.108,-.368,ink);
  aero(wh+.077,wz-.238,1.951,.018,-.36,gold);
  for(const s of [-1,1]){
    const x=s*(gt?.406:.558);
    const blade=[[x,.522,wz+.352],[x,wh+.044,wz+.23],[x,wh+.047,wz-.08],[x,wh-.027,wz-.05],[x,wh-.019,wz+.134],[x,.53,wz+.218]];
    face(blade,graph,.42);path(blade.slice(0,4),.012,ink);
    const fin=(z,y)=>[s*.975,wh+y,wz+z];
    face([fin(.199,.083),fin(-.253,.124),fin(-.281,gt?-.103:-.543),fin(.098,gt?-.159:-.451)],graph,.4);
    path([fin(.199,.086),fin(-.251,.125)],.009,gold);
    const rz=back-.043;
    if(!gt)box(s*.869,.278,rz+.075,.143,.124,.081,ink);
    if(!gt)tube([s*.72,.419,rz+.105],fin(.17,-.41),.029,ink);
    const h=gt?.537:.429;
    path(line(18,t=>[s*.949*t,h+.04*t*t,rz+.182*pow(t,5)]),.051,ink);
    path(line(18,t=>[s*.933*t,h+.041*t*t,rz-.054+.182*pow(t,5)]),.016,red,1.9);
    path(line(14,t=>[s*(.66+.26*t),h-.042+.051*t,rz-.047+.121*t]),.012,red,1.9);
    for(let i=0;i<4;i++)face([[s*(.134+.201*i),.02,back+.502],[s*(.134+.201*i),.048,back-.168],[s*(.134+.201*i),.218,back-.168]],ink);
    const ex=s*(gt?.168:.382);
    tube([ex,.25,back+.145],[ex,.25,back-.064],.079,metal,.57,1,24);
    led(ex,.25,back-.067,.062,.062,black,0,.1);
  }
  box(0,.17,back-.025,.972,.064,.043,black);
  box(0,.179,back-.051,.075,.037,.008,red,1.8);
  // Detailed wheels are static geometry. Heat bands in the original wheel
  // mesh remain visible at the tread. All spokes, rotors and bolts are unsprung.
  for(const key of VD_W){
    const w=cwWheel(model,key),s=Math.sign(w.x),X=w.x+s*w.w*.50,R=spec.r;
    const radial=(r,t,d)=>[X+s*d,R+r*sin(t),w.z+r*cos(t)];
    const ring=(r1,r2,d,c,k=.46)=>{
      for(let j=0;j<52;j++){const a=j*pi/26,b=(j+1)*pi/26;face([radial(r1,a,d),radial(r2,a,d),radial(r2,b,d),radial(r1,b,d)],c,k,0);}
    };
    ring(.23,.303,.001,ink,.12);ring(.239,.246,.002,graph);ring(.226,.234,.006,metal);
    ring(.036,.202,-.022,metal,.18);ring(.044,.109,-.020,graph);
    ring(.18,.196,-.019,graph);ring(.147,.149,-.021,graph);
    for(let j=0;j<20;j++){
      const a=j*pi/10;
      face([radial(.152,a,-.018),radial(.172,a+.032,-.018),radial(.172,a+.093,-.018),radial(.152,a+.061,-.018)],ink,.2,0);
    }
    box(X-.023*s-.011,.27,w.z-.151,.022,.149,.079,gt?red:gold,.39,0);
    for(let j=0;j<10;j++){
      const a=j*pi/5;
      for(const side of [-1,1]){
        const b=a+side*.109;
        face([radial(.046,a-.111,.009),radial(.219,b-.025,.0),radial(.231,b+.039,.006),radial(.046,a+.109,.009)],graph,.61,0);
        tube(radial(.112,a+side*.045,.005),radial(.224,b,.007),.004,metal,.4,0,5);
      }
    }
    ring(.039,.069,.013,ink);ring(.023,.042,.016,gold);ring(.0,.023,.017,graph);
    ring(.284,.288,.003,gold,.17);
  }
  return M;
}
