// Una parte delle coppie preparate da banco_unione.py (che lo lancia): node tools/banco_unione.js <cartella> <resto> <di quanti>
const fs=require('fs'),vm=require('vm'),path=require('path');const [T,k0,m]=[process.argv[2],+process.argv[3],+process.argv[4]],A=path.join(__dirname,'..','app');
// the app's code as test_analysis.js loads it, plus the names of the tracks
const src=fs.readFileSync(path.join(__dirname,'test_analysis.js'),'utf8').replace(/\r/g,''),pre=src.slice(0,src.indexOf('const C=ctx;')).replace(/^#!.*\n/,'').replace("const A=path.join(__dirname,'..','app');",'').replace("const fs=require('fs'),vm=require('vm'),path=require('path');",'');
const C=new Function('fs','vm','path','A','require',pre+';return ctx;')(fs,vm,path,A,require);
const u=fs.readFileSync(path.join(A,'ui26.js'),'utf8').replace(/\r/g,''),i0=u.indexOf('const LIB_TRACKS='),i1=u.indexOf('\n',u.indexOf('const libTrack='));vm.runInContext(u.slice(i0,i1),C);
const files=JSON.parse(fs.readFileSync(path.join(T,'motec.json'))),N=files.length;
const motec=i=>{const b=fs.readFileSync(files[i]),S=C.buildSession(C.parseLD(b.buffer.slice(b.byteOffset,b.byteOffset+b.length)),'m'+i+'.ld');S.id='P'+i;S.meta.driver='';return S;};
const duck=i=>{const J=JSON.parse(fs.readFileSync(path.join(T,i+'.json'))),B=fs.readFileSync(path.join(T,i+'.bin')),F=new Float64Array(B.buffer.slice(B.byteOffset,B.byteOffset+B.length)),g=([p,n])=>F.subarray(p,p+n),o=c=>Object.fromEntries(Object.entries(c).map(([a,v])=>[a,g(v)]));
  const S=C.buildSession(C.duckBuild({meta:J.meta,chans:J.chans.map(c=>({...c,cols:o(c.cols)})),events:J.events.map(c=>({...c,ts:g(c.ts),cols:o(c.cols)}))}),'d'+i+'.duckdb');S.id='D'+i;return S;};
for(let i=k0;i<N;i+=m){try{const P=motec(i),D=duck(i),head={...P.meta},r=C.srcMatch(P,D),t=P.laps.map(l=>l.time),x={i,k:'vera',st:r.st,ev:r.ev,pairs:r.pairs.length,why:r.why,ms:[]};
    if(r.st==='ok'){C.srcJoin(P,D,r);x.geo=P.src.geo?.rms;x.ms=P.laps.filter(l=>P.src.laps.has(l.i)).map(l=>(l.time-t[l.i])*1e3).filter(Number.isFinite);}console.log(JSON.stringify(x));
    // the same file beside another run made to look the same on paper: only the signals can tell
    for(const j of new Set([(i+1)%N,(i+7)%N])){if(j===i)continue;const Q=motec(j),E=duck(i);Q.meta={...Q.meta,venue:E.meta.venue,course:E.meta.course,date:head.date,time:head.time,car:'',session:''};const z=C.srcMatch(Q,E);console.log(JSON.stringify({i,k:'falsa',st:z.st,ev:z.ev,why:z.why}));}
  }catch(e){console.log(JSON.stringify({i,k:'errore',why:e.message.slice(0,160)}));}}
