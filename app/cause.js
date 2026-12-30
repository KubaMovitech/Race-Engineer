// ================= 3.4: why the car understeers or oversteers =================
// Three things, kept apart on the page:
//  · HD_WHY   the possible causes of a symptom, by phase and corner speed, as the setup experts describe them (general);
//  · hdAttach what these laps really show in that corner: lock-ups, wheelspin of one or both rear wheels, time without
//             pedals, TC, full battery, the driver's input that follows the symptom, fast corners only or slow only (measured);
//  · evDiff   the one rule for the power side of the differential, used by every page: only the inside wheel spins → more
//             lock (the outside wheel pushes too); both spin → less lock (they do not let go together); no wheelspin
//             measured → no advice, because there the experts do not agree.
// Sources of the directions: the pages of Ultimate Setup Hub for LMU and the setup guide of Coach Dave (HD_SRC).
const HD_SRC=[['Ultimate Setup Hub · Race Engineer','https://ultimatesetuphub.com/race-engineer'],['Coach Dave Academy · guida ai setup di LMU','https://coachdaveacademy.com/tutorials/the-ultimate-le-mans-ultimate-setup-guide/']];
// [text, 'guida'|'setup', speeds]: l slow · m medium · v fast; no speeds = always
const HD_WHY={
  'us:ing':[['Entri troppo forte, o freni ancora tanto mentre sterzi: le gomme davanti devono fare due cose insieme.','guida'],['Lasci il freno di colpo: il peso torna dietro prima che l’auto abbia girato.','guida'],
    ['Ripartizione troppo avanti: le ruote davanti sono già al limite in frenata.','setup','lm'],['Differenziale in rilascio o precarico troppo chiuso: il posteriore tira dritto.','setup','lm'],['Barra o molle davanti troppo rigide: il peso non arriva sulle ruote davanti.','setup'],['Aerodinamica troppo indietro: molta ala dietro o poca differenza di altezza tra dietro e davanti (rake).','setup','mv']],
  'us:cen':[['Troppa velocità a centro curva per il grip che c’è.','guida'],['Troppo tempo senza pedali: il muso si rialza e le ruote davanti perdono peso.','guida','lm'],['Davanti più rigido del dietro: barra e molle.','setup'],['Precarico alto: le ruote dietro girano insieme e spingono dritto.','setup','lm'],['Poco carico aerodinamico davanti: rake basso o molta ala dietro.','setup','mv']],
  'us:usc':[['Gas troppo presto o troppo deciso con il volante ancora girato: il peso va dietro e le ruote davanti si scaricano.','guida'],['Posteriore troppo morbido: si siede e alza il muso.','setup'],['Pattina la ruota interna: l’esterna non spinge e non aiuta a chiudere la curva.','setup','lm'],['Il TC taglia mentre l’auto dovrebbe ancora ruotare con il gas.','setup','mv'],['Poco carico aerodinamico davanti.','setup','v']],
  'os:ing':[['Freno lasciato di colpo o scalate troppo ravvicinate: il posteriore si alleggerisce.','guida'],['Ripartizione troppo indietro, o molto recupero ibrido dietro: le ruote dietro arrivano al bloccaggio.','setup','lm'],['Differenziale in rilascio o precarico troppo aperto.','setup','lm'],['Poco carico dietro: poca ala o troppo rake.','setup','mv'],['Poca convergenza dietro.','setup','v']],
  'os:cen':[['Lasci il gas a metà curva: il peso va avanti e il posteriore si scarica.','guida'],['Barra o molle dietro troppo rigide.','setup','lm'],['Aerodinamica troppo avanti: poca ala dietro o troppo rake.','setup','mv']],
  'os:usc':[['Apri il gas più in fretta di quanto le gomme tengano.','guida'],['TC troppo basso per questa curva.','setup'],['Differenziale in trazione: conta quale ruota pattina, se solo l’interna o tutte e due.','setup','lm'],['Barra o molle dietro troppo rigide: poca trazione.','setup','lm'],['Poco carico dietro.','setup','mv']]};
const hdWhy=(kind,grp,cls)=>(HD_WHY[kind+':'+grp]||[]).filter(x=>!x[2]||!cls||x[2].includes(cls[0]));
// one rule for the power side of the differential. x: {spin: seconds a lap, inner, both: shares 0–1 of the wheelspin}
function evDiff(x){if(!x||!(x.spin>0.2))return null;const p=v=>Math.round(v*100);
  if(x.inner>=0.6)return {k:'inner',dir:'differenziale in trazione più chiuso',why:`pattina quasi solo la ruota interna (${p(x.inner)}% del pattinamento): così spinge anche l’esterna`};
  if(x.both>=0.6)return {k:'both',dir:'differenziale in trazione più aperto',why:`pattinano insieme le due ruote dietro (${p(x.both)}% del pattinamento): così non partono tutte e due di colpo`};return null;}
// adds to every symptom of enHandling: causes [{t, ev, who}], spin 'inner'|'both'|null, tcOn (TC works a lot there)
function hdAttach(S,laps,ref,H){let R=null;try{R=evCorners(S,laps,ref);}catch(e){console.error(e);}
  const s2=labS2,tot={},hit={};(H.classes||[]).forEach(c=>tot[c]=(tot[c]||0)+1);H.items.forEach(i=>{if(i.freq>=0.6){const k=i.kind+i.grp+i.cls;hit[k]=(hit[k]||0)+1;}});
  H.items.forEach(it=>{const A=it.causes=[];it.spin=null;it.tcOn=false;const add=(t,ev,who)=>A.push({t,ev,who});
    const c=R&&R.corners.reduce((b,x)=>!b||Math.abs(x.dApex-it.dApex)<Math.abs(b.dApex-it.dApex)?x:b,null);const k=it.kind+':'+it.grp;
    if(c&&Math.abs(c.dApex-it.dApex)<60&&c.n){const n=c.n,often=h=>h>=2&&h/n>=0.25,lap=h=>`${h} giri su ${n}`,full=c.med('soc')>=97;
      if(it.grp==='ing'){const h=c.hit(it.kind==='us'?'lockF':'lockR');
        if(often(h))add(it.kind==='us'?'Bloccano le ruote davanti: una ruota bloccata non sterza.':'Bloccano le ruote dietro: il posteriore perde appoggio e scappa.',lap(h),'setup');
        if(often(h)&&full)add('Arrivi in staccata con la batteria piena: il motore elettrico non frena più e la ripartizione vera cambia.',`batteria ${Math.round(c.med('soc'))}%`,'guida');}
      if(it.grp==='cen'&&c.med('coast')>=0.35)add(it.kind==='us'?'Resti senza pedali: il muso si rialza e le ruote davanti perdono peso.':'Lasci tutto il gas in curva: il peso va avanti e il posteriore si scarica.',`${s2(c.med('coast'))} s per giro`,'guida');
      if(it.grp==='usc'){const hs=c.hit('spin',0.08),sp=c.rows.flatMap(r=>r.sp);
        if(often(hs)&&sp.length){const d=evDiff({spin:1,inner:sp.filter(x=>x.inner).length/sp.length,both:sp.filter(x=>x.both>0.5).length/sp.length});it.spin=d?d.k:null;const q=`${lap(hs)} · ${s2(evMed(c.rows.filter(r=>r.spin>0.08).map(r=>r.spin)))} s per volta`;
          if(it.spin==='inner')add(it.kind==='us'?'Pattina solo la ruota interna: l’esterna non spinge e non aiuta a chiudere la curva.':'Pattina solo la ruota interna: la spinta si perde e arriva a strappi.',q,'setup');
          else if(it.kind==='os')add(it.spin==='both'?'Pattinano tutte e due le ruote dietro: il posteriore perde grip tutto insieme.':'Le ruote dietro pattinano.',q,'guida');
          if(it.kind==='os'&&R.has.tc==='mis'&&!(c.med('tc')>0))add('Il TC non entra mentre le ruote pattinano.',lap(hs),'setup');}
        if(R.has.tc==='mis'&&c.med('tc')>=0.35){it.tcOn=true;if(it.kind==='us')add('Il TC taglia a lungo in uscita: la spinta che fa ruotare l’auto non arriva.',`${s2(c.med('tc'))} s per giro`,'setup');}}
      if(it.kind==='os'){const h=c.hit('slide');if(often(h))add('Il posteriore scivola davvero oltre il suo limite in questa curva.',lap(h),'');}}
    // the driver's own input, when the symptom follows it lap by lap
    if(Number.isFinite(it.corr)&&Math.abs(it.corr)>=0.6)add(it.grp==='usc'?(it.corr<0?'Più apri il gas in fretta, più il sintomo cresce.':'Cresce nei giri in cui apri il gas più piano: guarda la linea, non il piede.'):(it.corr>0?'Più arrivi forte alla staccata, più il sintomo cresce.':'Cresce nei giri in cui arrivi più piano: guarda la linea e il rilascio del freno.'),`legame ${it.corr.toFixed(2).replace('.',',')} su ${it.n} giri`,'guida');
    if(it.kerb)add('In buona parte sei sul cordolo: può essere lui, non il bilanciamento.','','tracciato');
    // the same symptom only where the wing works, or only where it does not
    const q=cl=>hit[it.kind+it.grp+cl]||0,f=q('veloce'),l=q('lenta');
    if(it.cls==='veloce'&&f&&!l&&tot.lenta>=2)add('Succede nelle curve veloci e mai nelle lente: di solito è l’aerodinamica (ala, altezze).',`${f} veloci su ${tot.veloce}, 0 lente su ${tot.lenta}`,'setup');
    if(it.cls==='lenta'&&l&&!f&&tot.veloce>=2)add('Succede nelle curve lente e mai nelle veloci: di solito è la parte meccanica (barre, molle, differenziale), non l’ala.',`${l} lente su ${tot.lenta}, 0 veloci su ${tot.veloce}`,'setup');});
  return H;}
