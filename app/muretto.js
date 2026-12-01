// ================= MURETTO: the page for whoever runs the pit wall (muretto.html) =================
// build.sh makes muretto.html with only the files the Muretto needs (the MURETTO list) and this file last; the page is
// published as Muretto.html next to the app and the engineer's invite link opens it. The driver keeps the full app,
// Muretto included, on the bridge. Here the page always stays on the Muretto: showView opens it whatever is asked,
// the engineer profile is the default and the app chrome (sessions, files, menu, version) is hidden by the
// «MURETTO PAGE» section of grafite.css, keyed on html[data-app="muretto"].
// Not in tools/overrides.txt: that map covers the full app only; this file wraps showView in this page alone.
document.documentElement.dataset.app='muretto';
(function(){
  if(!LS.get('mu:prof',null))LS.set('mu:prof','ingegnere');
  LS.set('tab','live');LS.set('live:off',false);
  const sv=showView;window.showView=showView=function(){sv('live');};
  document.title=tr('Muretto')+' · Data Engineer';
  // brand: «Data Engineer» + the page name
  const bt=$('.brand .bt');if(bt&&!$('.mubadge'))bt.insertAdjacentHTML('afterend',`<span class="mubadge">${tr('Muretto')}</span>`);
  const brand=$('.brand');if(brand)brand.setAttribute('aria-label','Data Engineer · '+tr('Muretto'));
  // a newer version on the web: this page is the web page, so reloading is enough (no file to download)
  if(!isBridgeHost()&&/^https?:$/.test(location.protocol)&&typeof DEFAULT_UPD==='string'&&DEFAULT_UPD){
    const check=()=>fetch(DEFAULT_UPD+'version.json?t='+Date.now(),{cache:'no-store'}).then(r=>r.json()).then(v=>{
      if(v&&v.version&&typeof newerV==='function'&&newerV(v.version,APP_VERSION)&&!$('#muNew')){const b=document.createElement('button');b.type='button';b.id='muNew';b.className='btn';
        b.textContent=tr('Nuova versione')+' '+v.version+' · '+tr('ricarica');b.onclick=()=>location.reload();$('.hdr-tools')?.prepend(b);}}).catch(()=>{});
    setTimeout(check,4000);setInterval(check,15*60*1000);}
  // files dropped on the page: the Muretto does not open telemetry or setups (that is the app), so they are ignored
  for(const ev of ['dragover','drop'])window.addEventListener(ev,e=>{e.preventDefault();e.stopImmediatePropagation();},true);
  setTimeout(()=>{try{showView('live');}catch(e){console.error(e);}},0);
})();
