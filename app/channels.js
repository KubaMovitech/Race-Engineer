// ================= CATALOGUE OF THE SIGNALS =================
// Every channel LMU writes, in plain words and in groups: gomme, freni, sospensioni, aerodinamica, energia…
// One line = name in the file | label | unit | decimals | names of the same signal in the other format (# = the wheel).
// Used by Telemetria (all the data, by group) and by Fonti (who gives what). A channel not listed keeps its own name
// under «Altro»: nothing the file holds is hidden.
const CH_GROUPS=[['pil','Pilota'],['gom','Gomme'],['fre','Freni'],['sos','Sospensioni'],['aer','Aerodinamica'],['ene','Motore ed energia'],['ele','Elettronica'],['din','Movimento'],['pis','Pista e meteo'],['gar','Giro e gara'],['alt','Altro']];
const CH_TABLE={
pil:`Throttle Pos|Gas|%|0
Throttle Pos Game|Gas applicato dal gioco|%|0
Throttle Pos Filtered|Gas filtrato|%|0
Brake Pos|Freno|%|0
Brake Pos Filtered|Freno applicato dal gioco|%|0|Brake Pos Game
Clutch Pos|Frizione|%|0
Clutch Pos Unfiltered|Frizione, pedale|%|0
Clutch Pos Filtered|Frizione applicata dal gioco|%|0
Steering Wheel Position|Angolo del volante|°|0
Steering|Sterzo|%|0
Steering Pos Unfiltered|Sterzo non filtrato|%|0
Steering Filtered|Sterzo applicato dal gioco|%|0|Steering Pos Filtered
Gear|Marcia||0
Steering Shaft Torque|Coppia piantone|Nm|0
Steering Shaft Torque Unfiltered|Coppia piantone non filtrata|Nm|0
FFB Output|Force feedback|%|0`,
gom:`Tyre Temp # Inner|Superficie interno|°C|0
Tyre Temp # Centre|Superficie centro|°C|0
Tyre Temp # Outer|Superficie esterno|°C|0
Tyre Carcass Temp #|Carcassa|°C|1
Tyre Rubber Temp #|Strato di gomma, media|°C|1
Tyre Rubber Temp # I|Strato di gomma interno|°C|1
Tyre Rubber Temp # C|Strato di gomma centro|°C|1
Tyre Rubber Temp # O|Strato di gomma esterno|°C|1
Tyre Rim Temp #|Cerchio|°C|1
Tyre Pressure #|Pressione|kPa|1
Tyre Wear #|Usura|%|2
Tyre Life #|Vita residua|%|2
Tyre Load #|Carico|kN|2
Grip Fract #|Aderenza rimasta|%|0
Lat Force #|Forza lat.|kN|2
Long Force #|Forza long.|kN|2
Lat Patch Vel #|Scivolamento lat.|m/s|2
Long Patch Vel #|Scivolamento long.|m/s|2
Lat Ground Vel #|Velocità laterale a terra|m/s|2
Long Ground Vel #|Velocità longitudinale a terra|m/s|2
Wheel Rot Speed #|Giri ruota|rad/s|0
Wheel Ground Speed #|Velocità del suolo alla ruota|m/s|1
Vertical Tyre Deflection #|Schiacciamento|mm|1
Tyre Flat #|Foratura||0
Front Tyre Compound|Mescola anteriore||0
Rear Tyre Compound|Mescola posteriore||0
Tyre Compound #|Mescola||0`,
fre:`Brake Temp #|Freno|°C|0
Brakes Core Temp #|Disco, all'interno|°C|0
Brake Air Temp #|Aria del freno|°C|0
Brake Pressure #|Pressione freno|%|1
Brake Force #|Forza frenante|%|1
Brake Thickness #|Spessore del disco|mm|2
Brake Bias Rear|Ripartizione post.|%|1
Brake Migration|Migrazione della frenata|%|1`,
sos:`Susp Pos #|Sospensione|mm|1
Susp Force #|Forza sosp.|kN|2
Damper Vel #|Velocità ammortizzatore|mm/s|0
Front 3rd Pos|3° elemento ant.|mm|1
Rear 3rd Pos|3° elemento post.|mm|1
Camber #|Camber|°|2
Toe #|Convergenza|°|2
Wheel Y Location #|Altezza del mozzo|mm|1
Body Pitch|Beccheggio|°|2
Body Roll|Rollio|°|2`,
aer:`Front Ride Height|Altezza anteriore|mm|1
Rear Ride Height|Altezza posteriore|mm|1
Ride Height #|Altezza|mm|1
Front Downforce|Carico aerodinamico ant.|N|0
Rear Downforce|Carico aerodinamico post.|N|0
Drag|Resistenza|N|0
Front Wing Height|Altezza ala anteriore|mm|1
Front Flap Activated|Flap anteriore||0|FrontFlapActivated
Rear Flap Activated|Flap posteriore||0|RearFlapActivated
Rear Flap Legal Status|Flap posteriore permesso||0|RearFlapLegalStatus`,
ene:`Engine RPM|Giri motore|rpm|0
Engine Torque|Coppia motore|Nm|0
Turbo Boost Pressure|Turbo|kPa|0
Clutch RPM|Giri frizione|rpm|0
Engine Max RPM|Giri massimi|rpm|0
Engine RPM Ceiling|Regime massimo teorico|rpm|0
Fuel Level|Carburante|L|2
FuelMixtureMap|Mappa motore||0
Virtual Energy|Energia virtuale|%|1
Battery Charge Level|Batteria|%|1
Regen Rate|Recupero|kW|0
Motor Torque|Coppia elettrico|Nm|0
Motor RPM|Giri elettrico|rpm|0
Motor State|Stato elettrico||0
Motor Temp|Temperatura elettrico|°C|1
Motor Water Temp|Acqua elettrico|°C|1
Eng Water Temp|Acqua|°C|1
Eng Oil Temp|Olio|°C|1
Overheating State|Surriscaldamento||0
Ignition State|Accensione||0`,
ele:`TC Active|TC in funzione||0
TC Level|Livello TC||0
TC Cut|Taglio TC||0
TC Slip|Slittamento TC||0
ABS Active|ABS in funzione||0
ABS Level|Livello ABS||0
Speed Limiter On|Limitatore box||0|Speed Limiter
Anti Stall Activated|Antistallo||0|AntiStall Activated
LaunchControlActive|Partenza assistita||0
Headlights State|Fari||0`,
din:`Ground Speed|Velocità|km/h|0
G Force Lat|G laterale|g|2
G Force Long|G longitudinale|g|2
G Force Vert|G verticale|g|2
Local Rotation Y|Imbardata|°/s|1
Local Rotation X|Velocità di beccheggio|°/s|1
Local Rotation Z|Velocità di rollio|°/s|1
Local Rot Accel X|Accelerazione di beccheggio|rad/s²|2
Local Rot Accel Y|Accelerazione di imbardata|rad/s²|2
Local Rot Accel Z|Accelerazione di rollio|rad/s²|2
GPS Speed|Velocità GPS|m/s|1`,
pis:`Path Lateral|Posizione dal centro|m|2
Track Edge|Bordo pista|m|1
Surface Type #|Fondo sotto la ruota||0
Terrain Idx #|Tipo di terreno||0
Track Temperature|Temperatura pista|°C|1
Ambient Temperature|Temperatura aria|°C|1
Raining|Pioggia|%|0
Min Path Wetness|Acqua in traiettoria|%|0
Off Path Wetness|Acqua fuori traiettoria|%|0
Cloud Darkness|Nuvole|%|0
Wind Speed|Vento|m/s|1
Wind Heading|Direzione del vento|°|0
GPS Latitude|Latitudine|°|5
GPS Longitude|Longitudine|°|5`,
gar:`Lap Distance|Distanza giro|m|0
Total Dist|Distanza totale|m|0
Lap Number|Numero del giro||0
Current LapTime|Tempo del giro in corso|s|3
Last Laptime|Ultimo giro|s|3
Best Laptime|Miglior giro|s|3|Best LapTime
Delta Best|Delta best (gioco)|s|3
Current Sector|Settore in corso||0
Cur Sector 1|Settore 1 del giro in corso|s|3|Current Sector1
Cur Sector 2|Settore 2 del giro in corso|s|3|Current Sector2
Last Sector 1|Settore 1 dell'ultimo giro|s|3|Last Sector1
Last Sector 2|Settore 2 dell'ultimo giro|s|3|Last Sector2
Best Sector 1|Miglior settore 1|s|3|Best Sector1
Best Sector 2|Miglior settore 2|s|3|Best Sector2
Session Elapsed Time|Tempo di sessione|s|1
Lap Start Elapsed Time|Inizio del giro|s|1
Place|Posizione||0
Time Behind Next|Distacco da chi precede|s|2
Laps Behind Next|Giri da chi precede||0
Time Behind Leader|Distacco dal primo|s|2
Laps Behind Leader|Giri dal primo||0
In Pits|In corsia box||0
PitStatus|Stato della sosta||0
Num Pitstops|Soste fatte||0
Num Penalties|Penalità||0
Flag|Bandiera||0
Yellow Flag State|Bandiera gialla||0
Sector Flag 1|Bandiera settore 1||0|Sector1 Flag
Sector Flag 2|Bandiera settore 2||0|Sector2 Flag
Sector Flag 3|Bandiera settore 3||0|Sector3 Flag
Game Phase|Fase della sessione||0
Finish Status|Arrivo||0
Start Light|Semaforo||0
Num Red Lights|Luci rosse||0
Max Straight Speed|Massima in rettilineo|km/h|0
Min Corner Speed|Minima in curva|km/h|0
Realtime Loss|Tempo perso in diretta|s|2`,
alt:`Last Impact Magnitude|Forza dell'ultimo urto||0|LastImpactMagnitude
Last Impact Elapsed Time|Ora dell'ultimo urto|s|1
Wheel Detached #|Ruota staccata||0|WheelsDetached #`};
const CH_KEY=new Map(),CH_ROW=new Map();   // name in a file → its row and wheel · row name → row
for(const g in CH_TABLE)CH_TABLE[g].split('\n').forEach((line,at)=>{const [id,label,unit,dec,alt]=line.split('|');const R={id,g,at,label,unit,dec:+dec,names:[id,...(alt?alt.split(','):[])]};CH_ROW.set(id,R);
  for(const n of R.names)for(const w of id.includes('#')?TW4:[''])CH_KEY.set(n.replace('#',w),{R,w});
  if(/#/.test(id))TWW[id]??=[label,unit,R.dec];else TWC[id]??=[label,unit,R.dec];
  R.names.slice(1).forEach(n=>{if(!/#/.test(n))TWC[n]??=[label,unit,R.dec];else TWW[n]??=[label,unit,R.dec];});});
['Local Rotation X','Local Rotation Z','Wind Heading'].forEach(n=>{TWC[n]=[...TWC[n].slice(0,3),R2D];});   // radians in the file
function chRow(name){const k=CH_KEY.get(name);if(k)return k;
  const m=name.match(/^(.*) (FL|FR|RL|RR)( .*)?$/),id=m?m[1]+' #'+(m[3]||''):name;let R=CH_ROW.get(id);if(!R){R={id,g:'alt',at:999,label:id.replace(' #',''),unit:'',dec:2,names:[id]};CH_ROW.set(id,R);}
  const o={R,w:m?m[2]:''};CH_KEY.set(name,o);return o;}
// the signals a recording holds by itself (with `twin` also the ones taken from the other file of the same run), by row: Map id → {R, ch:{wheel: name}, f}
function chOwn(S,twin){const out=new Map();if(!S)return out;
  for(const n of Object.getOwnPropertyNames(S.ch)){let d=Object.getOwnPropertyDescriptor(S.ch,n);if(!twin&&d.value?.from)d=S.src?.own?.[n];if(!d?.enumerable||S.deadCh?.[n]||S.src?.dead?.[n])continue;const c=d.get?d.get.call(S.ch):d.value;if(!c)continue;
    const {R,w}=chRow(n);let e=out.get(R.id);if(!e)out.set(R.id,e={R,ch:{},f:c.f,calc:c.src==='derivato'});if(!(w in e.ch)||n===R.names[0].replace('#',w))e.ch[w]=n;}
  out.forEach(e=>{e.ch=Object.fromEntries(['',...TW4].filter(w=>w in e.ch).map(w=>[w,e.ch[w]]));});   // always FL FR RL RR
  return out;}
// rows of one group, in the order of the table; q = words to look for in the label or in the name of the file
function chRows(maps,g,q){const ids=new Set();maps.forEach(M=>M.forEach((e,id)=>ids.add(id)));const w=String(q||'').toLowerCase().split(/\s+/).filter(Boolean);const G=Object.fromEntries(CH_GROUPS);
  return [...ids].map(id=>CH_ROW.get(id)).filter(R=>(!g||R.g===g)&&w.every(x=>`${R.label} ${R.names.join(' ')} ${G[R.g]}`.toLowerCase().includes(x)))
    .sort((a,b)=>CH_GROUPS.findIndex(x=>x[0]===a.g)-CH_GROUPS.findIndex(x=>x[0]===b.g)||a.at-b.at||a.id.localeCompare(b.id));}
// mean of a signal over a lap (settings, states and timing: the value at the end), in the units of the app
function chLapMean(S,l,name,c=S?.ch[name]){if(!c?.v||!l)return NaN;const a=Math.max(0,Math.ceil(l.t0*c.f)),b=Math.min(c.v.length,Math.floor((l.t0+l.time)*c.f));if(b<=a)return NaN;const k=twK(S,name);
  if(STEP_CH.test(name)||chRow(name).R.unit===''||chRow(name).R.g==='gar')return c.v[b-1]*k;let s=0,n=0;const st=Math.max(1,Math.floor((b-a)/4000));for(let i=a;i<b;i+=st)if(Number.isFinite(c.v[i])){s+=c.v[i];n++;}return n?s/n*k:NaN;}
