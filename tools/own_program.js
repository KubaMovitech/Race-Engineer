// For the tests of what the program keeps on the PC: a simulated program of their own, in a folder of their own (-data), so
// they never touch the real data. The folder has a game folder too (UserData, LOG). Everything goes away at the end.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawn}=require('node:child_process');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
module.exports=(exe,port,name)=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'de-'+name+'-')),data=path.join(dir,'dati'),url=`http://localhost:${port}/`,prog=path.join(dir,path.basename(exe)),tele=path.join(dir,'UserData','Telemetry'),log=path.join(dir,'LOG');
  fs.copyFileSync(exe,prog);fs.chmodSync(prog,0o755);fs.mkdirSync(tele,{recursive:true});fs.mkdirSync(path.join(dir,'UserData','player','Settings'),{recursive:true});fs.mkdirSync(log);fs.writeFileSync(path.join(dir,'lmu_userdata.txt'),path.join(dir,'UserData'));
  fs.writeFileSync(path.join(dir,'databridge.json'),JSON.stringify({team:'',id:'0a0a0a0a0a0a',port:+port,hz:4,local:true}));let proc=null;
  return {dir,data,url,tele,log,wait,
    async start(){proc=spawn(prog,['-demo','-nowindow','-data',data],{cwd:dir,stdio:'ignore'});for(let i=0;i<80;i++){try{await fetch(url+'version');return;}catch(e){await wait(100);}}throw new Error('il programma non risponde');},
    stop:()=>new Promise(r=>{const p=proc;proc=null;if(!p)return r();p.once('exit',r);p.kill();}),
    kept:async()=>(await (await fetch(url+'store')).json()).data,
    async until(f,what,ms=8000){const end=Date.now()+ms;for(;;){if(await f())return;if(Date.now()>end)throw new Error('non è successo: '+what);await wait(60);}},
    async clean(){await this.stop();for(let i=0;i<20;i++)try{fs.rmSync(dir,{recursive:true,force:true});break;}catch(e){await wait(200);}}};};
