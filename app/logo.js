// ================= LOGO (3.3): the official DE monogram and the «Data Engineer» lettering =================
// Traced shapes of the artwork «Classico» (one path per letter, never redrawn here). Everything that shows the logo
// asks deLogo(kind, ink):
//   mono  the DE monogram alone          word  the lettering alone
//   bar   monogram + lettering in a row  full  monogram above the lettering
//   tile  the monogram on the black rounded square: favicon, app icon (same drawing as bridge/app.ico and icon*.png)
// ink: 'oro' (default, the gold gradient) or a plain colour, e.g. '#000' for paper.
const DE_MONO=['M630 63.5 H719 C782 63.5 822.5 99 822.5 155.5 C822.5 213 779 252 718 252 H630 V250.1 C650 249.3 654.2 243.7 654.2 219.5 V96 C654.2 72.5 650 66.3 630 65.5 Z M681.4 68 V220 C681.4 244.7 681.7 248.6 708.9 248.6 C762.4 248.6 792.6 211.8 792.6 155.6 C792.6 100.6 761.3 66.8 710 66.8 C699.3 66.8 688.8 67.2 681.4 68 Z',
  'M713.8 131 H787.7 L788.4 134.8 H763.6 V207.4 H778.65 L776.55 211.1 H763.6 V227.2 C756 233.8 747 238.8 736.5 242.2 V162.7 C736.5 140.4 730.3 134.6 713.8 133 Z',
  'M822.2 131 H888.1 L896.9 171.7 L895 172.1 C883 145.7 867.9 134.8 837.6 134.8 H823 Z',
  'M811.1 207.4 H812.9 C838.1 207.4 850 198.2 854.1 174 H856 V246.7 H854.1 C849.6 221.6 838.8 211.1 812.9 211.1 H808.7 Z',
  'M736.5 253.3 C746.3 251.9 754.8 249.9 763.6 246.4 V299.1 C783 300.1 802 299.8 814 299.8 C861.5 299.8 882.7 285.8 903.6 245.5 L905.6 245.9 L889.6 303.4 H713.8 V301.4 C732.1 300.9 736.5 293.8 736.5 272.6 Z'];
// [x, shape]: D A T A · E N G I N E E R
const DE_E='M0 0 H61.3 L65 18.4 H63.9 C57.7 5.4 51.8 2.3 38.1 2.3 H23 V35.9 H35.9 C45.2 35.9 48.4 33.4 50.1 24.6 H51.1 V51.1 H50.1 C48.5 41.4 45.2 38.4 35.9 38.4 H23 V64.6 C23 74.1 24.3 75.8 33.6 75.8 H40.1 C54.9 75.8 62.3 71.1 70.7 56.3 H71.9 L66 78 H0 V77 C8.6 76.2 10.6 73.8 10.6 64.3 V13.7 C10.6 4.1 8.6 1.7 0 1 Z',DE_A='M0 78 V77 C5.8 76.2 9.1 73.1 12.6 65.2 L44.6 -2.2 H45.7 L76.1 65.5 C79.9 74 82.4 76.2 89.2 77 V78 H55 V77 C63.6 76.5 64.2 73.2 61.6 67 L53 45.7 H25 L17.9 62.6 C13.9 72 16.4 75.7 27.1 77 V78 Z M26 43.1 H52 L39.6 13.1 Z',DE_N='M0 0 H19.6 L67.8 57.7 V16.8 C67.8 5.3 65.8 1.8 56.9 1 V0 H81.1 V1 C72.6 1.9 70.5 5.5 70.5 16.8 V79 H68.9 L14.4 12.8 V61.5 C14.4 73 16.2 76 25.9 77 V78 H0 V77 C9.5 76.1 11.7 72.8 11.7 61.5 V9.7 C7.7 4.4 5.3 2 0 1 Z';
const DE_WORD=[[140,'M0 0 H39 C67 0 84.9 14.7 84.9 38.3 C84.9 62.7 65.5 78 39 78 H0 V77 C9.5 76.4 11.6 74 11.6 64.7 V13.4 C11.6 4.1 9.5 1.7 0 1 Z M24.7 2.8 V64.2 C24.7 74.4 25.7 75.9 37 75.9 C57.1 75.9 69.1 62.2 69.1 38.5 C69.1 15.1 57.1 2.2 35.6 2.2 Q30.5 2.2 24.7 2.8 Z'],
  [248.9,DE_A],
  [354.1,'M3.5 0 H70.9 L74.7 19 H73.5 C67.6 5.3 61.1 2.2 48.8 2.2 H43.8 V64.4 C43.8 73.5 45.8 76.1 54.9 77 V78 H19.6 V77 C28.4 76.1 30.7 73.5 30.7 64.4 V2.2 H25.4 C13.6 2.2 7.2 5.3 1.2 19 H0 Z'],
  [444.9,DE_A],
  [611.6,DE_E],
  [715.3,DE_N],
  [828.8,'M70.7 24.4 H69.6 C64.3 8.5 53.8 0.6 41.4 0.6 C23.1 0.6 15.4 17.8 15.4 39.1 C15.4 61.2 24.1 77.2 41.9 77.2 C50 77.2 56.7 74.3 56.7 69 V52.1 C56.7 45.1 55.4 43.4 47.8 42.7 V41.7 H78.4 V42.7 C71.9 43.4 70.5 45.1 70.5 52.1 V72.1 C63.5 76.3 51.4 79.5 41.1 79.5 C17.4 79.5 0 63.7 0 39.6 C0 15.9 17.6 -1.5 41.4 -1.5 C52 -1.5 61.4 1.5 69.6 5.3 Z'],
  [939.2,'M0 0 H32.7 V1 C24.7 1.9 22.6 4.6 22.6 13.9 V64.1 C22.6 73.4 24.7 76.1 32.7 77 V78 H0 V77 C8.4 76.1 10.1 73.4 10.1 64.1 V13.9 C10.1 4.6 8.4 1.9 0 1 Z'],
  [1004.4,DE_N],
  [1114.6,DE_E],
  [1218.7,DE_E],
  [1321.8,'M0 0 H34.7 C51.5 0 63.1 7.4 63.1 19.5 C63.1 29.5 54.6 36.2 43.8 38.3 L61.9 65.6 C67.9 74.6 71.5 76.3 77.2 77 V78 H58.7 C55.8 78 53.8 76.1 51.5 72.6 L30.9 40.4 H22.7 V64.1 C22.7 73.6 24.2 76.1 32.3 77 V78 H0 V77 C8.4 76.1 10.2 73.6 10.2 64.1 V13.9 C10.2 4.5 8.4 1.9 0 1 Z M22.7 2.8 V38.1 H29 C42.4 38.1 49.2 31.7 49.2 19.8 C49.2 8.7 42.9 2.2 30.3 2.2 Q26.3 2.2 22.7 2.8 Z']];
const DE_ORO='<defs><linearGradient id="oro" x1="0%" y1="0%" x2="95%" y2="100%"><stop stop-color="#D6AC66"/><stop offset=".3" stop-color="#F6D79A"/><stop offset=".66" stop-color="#E9C382"/><stop offset="1" stop-color="#F1CC8D"/></linearGradient></defs>';
function deLogo(kind='mono',ink='oro'){
  const M='<g transform="translate(-630 -63.5)">'+DE_MONO.map(d=>`<path d="${d}"/>`).join('')+'</g>';
  const W='<g transform="translate(-140 -337.4)">'+DE_WORD.map(([x,d])=>`<path transform="translate(${x} 339.6)" d="${d}"/>`).join('')+'</g>';
  const at=(x,y,s,g)=>`<g transform="translate(${x} ${y}) scale(${s})">${g}</g>`;
  const [w,h,pad,body]={mono:[283.6,247.9,4,M],word:[1267,89.7,4,W],
    bar:[1473.733,144.5,4,at(0,0,.569,M)+at(206.733,27.05,1,W)],full:[1267,363.6,4,at(491.7,0,1,M)+at(0,273.9,1,W)],
    tile:[1024,1024,0,at(154.5,200.809,2.59434,M)]}[kind];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">${ink==='oro'?DE_ORO:''}${kind==='tile'?'<rect width="1024" height="1024" rx="211" fill="#080808"/>':''}<g fill-rule="evenodd" fill="${ink==='oro'?'url(#oro)':ink}" transform="translate(${pad} ${pad})">${body}</g></svg>`;}
const deLogoURL=(kind,ink)=>'data:image/svg+xml,'+encodeURIComponent(deLogo(kind,ink));
// .delogo shows --de-mark (monogram), .delogo.bar and .delogo.full the versions with the lettering (workstation.css)
function deMarks(){const r=document.documentElement.style;for(const [k,n] of [['mono','--de-mark'],['bar','--de-bar'],['full','--de-full']])r.setProperty(n,`url("${deLogoURL(k)}")`);}
deMarks();
