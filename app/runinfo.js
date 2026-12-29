// ================= RUN INFO (3.2): what a run was, before opening any file =================
// The Libreria lists the files the bridge finds. These functions put together the files of the same run and read from the
// lists alone (never from the files) what it was: track, session, car, laps, best lap, tyre, result, setup.
//   · MoTeC (.ld): track, date, driver; laps and best lap from the small .ldx beside it. The car is always empty.
//   · DuckDB: track and time from the file name.
//   · results (.xml): the player's laps, car, tyre and position. One file can hold several runs of the same session.
//   · setup diary of the bridge (/setuplog): the setup the game had loaded while driving.
const RUN_TOL=5;           // s between the start of the two recordings (on 357 real files: 0 or 1 s)
const RUN_GENERIC=new Set(['circuit','international','autodromo','nazionale','internazionale','speedway','raceway','motor','park','road','course','grand','prix','track','layout','national','racing','autodrome','circuito','elms','imsa']);
const runKind=p=>{const n=String(p||'').split('/').pop();const m=/_([PQRW])\d*_\d{4}-\d\d-\d\dT/i.exec(n)||/ - ([PQRW])\d*\.ld(?:\.gz)?$/i.exec(n);return m?m[1].toUpperCase():'';};
const RUN_KIND={P:'Prove',Q:'Qualifica',W:'Warm-up',R:'Gara'};
// the two names of a track («Indianapolis Motor Speedway» in the DuckDB, «Indianapolis Road Course» in the MoTeC)
function runSameTrack(a,b){
  const x=libNorm(a),y=libNorm(b);if(!x||!y)return false;if(x===y)return true;
  const ta=libTrack(a),tb=libTrack(b);if(ta&&tb)return ta[0]===tb[0];
  const words=s=>s.split(' ').filter(w=>w.length>=4&&!RUN_GENERIC.has(w)),B=new Set(words(y));
  return words(x).some(w=>B.has(w));
}
// start of a recording as a real instant: the lists give the local date and time of this PC
function runUnix(f){
  const m=/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/.exec(String(f?.date||'').trim()),h=/^(\d{1,2}):(\d\d)(?::(\d\d))?/.exec(String(f?.time||''));
  return m&&h?new Date(+m[3],m[2]-1,+m[1],+h[1],+h[2],+(h[3]||0)).getTime()/1000:NaN;
}
// The results of a run: the player's session that was on when the recording started. Sure when the best lap of the MoTeC is
// one of its laps; otherwise by time only (the game writes no time for a lap that went off track). The clock of an online
// session starts before the player joins, so the laps of the run are found by number: the fastest one is lap `bestLap` of
// the recording (on 394 real files: always inside the session, 3 overlaps in 178 consecutive runs).
function runResult(f,results){
  const t=runUnix(f),best=f?.best;if(!Number.isFinite(t))return null;let out=null;
  for(const r of results||[]){
    if(t>r.t+60)continue;
    for(const me of r.me||[]){
      if(t<me.t0-120||!(runSameTrack(f.venue,r.course||r.venue)||runSameTrack(f.venue,r.venue)))continue;
      const ib=best>0?(me.laps||[]).findIndex(l=>l[0]!=null&&Math.abs(l[0]-best)<.0015):-1,sure=ib>=0;
      if(out&&(Number(sure)<Number(out.sure)||(sure===out.sure&&t-me.t0>=out.gap)))continue;
      const from=sure&&f.bestLap?Math.max(0,ib-f.bestLap+1):-1;
      out={r,me,sure,gap:t-me.t0,laps:from<0?[]:me.laps.slice(from,from+Math.max(f.laps||0,f.bestLap)).map(([time,et,tyre],i)=>({num:from+i,time,et,tyre}))};
    }
  }
  return out;
}
// The setup the game had loaded during the run: the entry of the diary that covers most of it.
function runSetup(f,runs){
  const t=runUnix(f),end=Number.isFinite(f?.t)?f.t:t;if(!Number.isFinite(t))return null;let best=null,len=0;
  for(const r of runs||[]){const o=Math.min(end+20,r.t1)-Math.max(t-20,r.t0);if(o>=0&&o>=len&&(!r.track||runSameTrack(r.track,f.venue))){best=r;len=o;}}
  return best;
}
// one line of the list → what is known. `s` is the session when it is already open: its values win over the lists.
function runInfo(group,s,results,diary){
  const ld=group.find(f=>archiveFmt(f)==='MoTeC'),db=group.find(f=>archiveFmt(f)==='DuckDB'),f=ld||db;if(!f)return null;
  const x=runResult(ld?.best?ld:{...f,best:s?.best?.time},results),me=x?.me,su=runSetup(f,diary);
  const laps=x?.laps||[],timed=laps.filter(l=>l.time!=null),kind=me?.s||'';
  // without the laps of the run, the tyre is said only when the whole session used one
  const all=[...new Set((laps.length?laps:(me?.laps||[]).map(l=>({tyre:l[2]}))).map(l=>l.tyre).filter(Boolean))];
  return {ld,db,res:x,setup:su,
    // the layout is in the MoTeC name; the DuckDB alone has only the name of the circuit
    track:ld?.venue||x?.r.course||f.venue||'',
    kind:kind?resSessName(kind):RUN_KIND[runKind(f.p)]||'',
    // «Genesis GMR-001» of the results rather than the team name of the DuckDB
    car:me?.car||s?.meta?.carTwin||s?.meta?.car||f.car||'',cls:me?.cls||'',
    laps:Number.isFinite(ld?.laps)?ld.laps:null,
    best:s?.best?.time||ld?.best||null,
    tyres:laps.length||all.length===1?all:[],
    pos:me?.cpos||me?.pos||null,n:me?.n||null,times:timed.length?laps:[],
    // out of the garage and back: at most one lap and no time
    short:Number.isFinite(ld?.laps)&&ld.laps<=1&&!(ld.best>0)&&!s?.best};
}
