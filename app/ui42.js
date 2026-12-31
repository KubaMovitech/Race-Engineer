// ================= the findings of the Race Engineer for a session, in one row each =================

// the engineer's findings for a session, from telemetry only unless the Setup page already read a .svm for it
function proFindings(S){try{let laps=engLaps(S);if(!laps.length)return null;
  let D=typeof DIAG!=='undefined'&&DIAG&&DIAG.S===S?DIAG:null;
  if(!D){const k='pdiag:'+engLapMode();D=S.cache.get(k);if(!D){D=diagnose(S,laps,null);D.S=S;D.su=null;S.cache.set(k,D);}}
  return {D,laps,F:engFindings(D,S,D.su||null,laps)};}catch(e){console.error(e);return null;}}
const PSEV=[['OK','ok'],['Medio','mid'],['Alto','hi']];
function proFindRow(f,i){const s=PSEV[f.s]||PSEV[0];const fx0=f.fx.find(x=>!x.conflict);
  return `<div class="pfr s${f.s}"><span class="pfi">${f.s===2?'!':f.s===1?'⚠':'✓'}</span><div><b>${i+1}. ${esc(f.t)}</b><small>${esc(f.ev.slice(0,2).join(' · ')||f.why||'')}</small>${fx0?`<small class="pfx">→ ${esc(tr(fx0.label))}: ${esc(fx0.dir)}</small>`:''}</div><em class="${s[1]}">${tr(s[0])}</em></div>`;}
