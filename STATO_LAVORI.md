# Stato dei lavori: analisi MoTeC, setup, Libreria e Muretto (solo PC)

Pubblicato nelle versioni **2.18.0** (fasi 1–5 e 7) e **2.19.0** (fasi 6 e 8), 01/11/2026.

## Dove sta il codice nuovo

| File | Cosa fa |
|---|---|
| `app/chq.js` | Canali: unità e conversioni dai metadati del file, nomi alternativi, canali piatti, frequenza reale, qualità per canale e per analisi, affidabilità |
| `app/vdyn.js` | Calcoli: velocità ammortizzatore, istogrammi, fasi del giro, eventi, assi, 3° elemento, packer, piattaforma, confronti prima/dopo |
| `app/ui51.js` | Pagina «Analisi tecnica» (menu Prepara), schede di diagnosi, setup associato alla sessione |
| `app/ui52.js` | Muretto: stato guidato, profili, prova del server |
| `bridge/libdir.go` | `GET /libstatus`, `POST /libdir` (cartella scelta a mano) |
| `tools/test_analysis.js` | 60 controlli su segnali sintetici (anche nel controllo automatico su GitHub) |

## Fase 1 — Lettura e qualità dei dati MoTeC · fatto

- `parseLD` conserva per ogni canale nome, unità e frequenza originali (`c.raw`) e le conversioni applicate (`c.conv`) con la
  loro certezza: *certa* (unità nel file), *convenzione* (LMU scrive gli angoli in radianti senza unità; −273 °C = valore assente),
  *incerta* (unità mancante, dedotta dal nome). Non si converte più guardando solo l'ampiezza dei valori
  (tolto da Telemetria, Race Engineer e analisi sospensioni).
- Nomi alternativi dei canali (es. `Damper Pos FL` → `Susp Pos FL`).
- Canali piatti (costanti con l'auto in movimento, es. `Front Downforce` = 0, `Steering Wheel Position` = 0 nei file LMU attuali)
  trattati come **mancanti**, non come zero.
- Per ogni canale: valori non numerici, fuori scala, durata e allineamento, frequenza reale di aggiornamento, valori fermi,
  interruzioni (la saturazione, es. gas al 100%, non conta come blocco).
- Velocità ammortizzatore ricavata **giro per giro** sui campioni originali, con 1 s di margine, filtro Savitzky–Golay (7 campioni
  a 100 Hz): niente picchi finti tra giri messi in fila. Con posizione aggiornata sotto 50 Hz non viene calcolata.
- Pannello **Qualità telemetria**: analisi utilizzabili / limitate / non utilizzabili, canali mancanti, cosa è misurato,
  derivato, stimato o non disponibile.
- Affidabilità **per analisi** (canali, giri confrontabili, dati utili, condizioni, ripetibilità): «alta» solo con almeno
  5 giri confrontabili **e** risultato ripetibile; 3 giri non bastano.

## Fase 2 — Sospensioni e ammortizzatori · fatto

- Posizione e velocità per ruota; velocità *misurata* se esiste il canale, altrimenti *derivata* (e lo dice).
- Segno compressione/estensione **verificato** con altezza da terra, carico gomma e forza sospensione (sui file LMU: verificato
  su tutte e 4 le ruote); se non determinabile, l'istogramma dice «verso − / verso +».
- Istogrammi con unità, soglia lento/veloce, scala e classi regolabili, campioni fuori scala contati a parte.
  **Tolta** la diagnosi automatica dalla simmetria («rebound lento duro» ecc.).
- Analisi per fase: frenata, inserimento, appoggio, uscita, rettilineo, cordolo (`Surface Type` = cordolo, misurato).
- Selezione di giro, curva o intervallo in metri, fase; confronto A/B con le condizioni visibili.
- Eventi localizzati e ripetibili (stesso punto ± 40 m nel 60% dei giri): ruota scarica e recupero del carico, oscillazioni
  ripetute, recupero lento (solo con pedali e g laterale stabili), compressione che si accumula, vicinanza alla corsa massima
  *osservata* (mai chiamata fine corsa). Ogni evento si apre su mappa + segnali sincronizzati e in Telemetria.

## Fase 3 — Molle, barre e terzo elemento · fatto

- Movimento comune, differenziale sx−dx, indice di beccheggio (dichiarati come indicatori dalle ruote), beccheggio e rollio misurati.
- Mediane per fase, andamento con la velocità e con (velocità)² sui rettilinei, frenata, rollio per g con le cautele.
- Nei file LMU il canale `3rd Pos` coincide con la media delle due ruote (r = 1,00): l'app lo dice.
- **Corretto** il packer: niente più «vicino al 99,5° percentile = sul packer». Il contatto è *misurato* (solo con canale
  dedicato), *stimato* (rigidezza forza/posizione che sale di colpo; 3° elemento che smette di comprimersi mentre il carico
  sale) o *non determinabile*. Margine solo rispetto al contatto stimato.

## Fase 4 — Piattaforma e aerodinamica · fatto

- Altezze ant./post. e rake (in mm, dichiarato «non è un angolo») contro la velocità, per fase, oscillazioni in rettilineo,
  altezze sotto soglia con indizi (cordolo, g verticale), carico aerodinamico solo se il gioco lo esporta davvero.
- Tolta la regola «più rake = più carico anteriore» e il «bilanciamento meccanico neutro» dal rapporto dei rollii; i
  consigli sull'ala da indice di sterzo sono presentati come prova, non come fatto.

## Fase 5 — Diagnosi collegata al setup · fatto (da tarare su dati reali)

- Schede in 10 punti (fenomeno → esito prima/dopo); lo stesso fenomeno in più punti è una scheda sola. Le stesse schede
  entrano in Race Engineer e nel debrief al posto dei vecchi consigli su sospensioni e piattaforma.
- «Prova questa modifica» usa la prova setup già esistente (`ptests`, ui45.js) con una metrica misurata **nel punto** della
  scheda, giro per giro; esito migliorato / peggiorato / inconcludente rispetto alla dispersione tra i giri; il tempo sul giro
  è giudicato a parte.
- Setup della sessione: *confermato*, *abbinamento suggerito* (es. aperto dalla Libreria) o *mancante*, con **copia del
  contenuto** salvata; se il file cambia resta la copia storica (apribile); avviso se l'auto non corrisponde.

## Fase 6 — Grafica PC · fatto

- Pagina tecnica a tutta larghezza, selettori in una riga, B affiancato, pannello ingrandibile (⤢), informazioni
  secondarie richiudibili, mappa + segnali + evento coordinati.
- Riepilogo in alto compatto sulla pagina tecnica (resta la riga della sessione, spariscono i numeri grandi e gli obiettivi).
- Setup Builder: valori attuali, **differenze rispetto a un setup di riferimento** scelto («Confronta con», evidenziate in
  giallo con il valore di riferimento), **problemi collegati** (numero accanto al parametro = schede di Analisi tecnica che
  propongono di cambiarlo; clic → la scheda).
- Clic su una ruota (Setup Builder) → Analisi tecnica sugli ammortizzatori di quella ruota; clic su un problema
  (Setup Builder o Race Engineer, pulsante «Analisi →») → la sua scheda in Analisi tecnica.
- Verificata a 1366×768 e 1920×1080 senza sbordi.

## Fase 7 — Libreria · fatto

- «Apri ultima sessione», raggruppamento per pista, ricerca per pista, auto, pilota, data; setup compatibili (pista e auto)
  in alto; anteprima della coppia con il controllo di compatibilità; un solo comando «Apri analisi».
- Stato della cartella del gioco (come è stata trovata, setup e telemetrie presenti, ultima lettura), errori comprensibili,
  scelta della cartella a mano (il bridge accetta solo una cartella UserData di LMU, solo da questo PC, e la ricorda).
- Lista aggiornata da sola ogni 15 s; file ancora in scrittura riconosciuti e non apribili; etichette nuovo, già importato,
  riferimento, setup associato/suggerito. Con il bridge «Aggiorna da LMU» è nascosto (la Libreria lo sostituisce).

## Fase 8 — Muretto · fatto (collegamento tra due PC non provato)

- «Stato del Muretto» con i passi programma → gioco → squadra → compagni → freschezza dei dati e l'azione da fare; si apre
  da solo solo quando qualcosa blocca.
- Spiegazione del link localhost; profili Pilota/Ingegnere (solo schermate e avvisi, non controllo accessi); server nelle
  impostazioni avanzate e provato da questo PC prima di creare la squadra.
- **Vista gara** in una riga sopra tutte le schede: auto seguita, posizione, distacchi davanti/dietro, autonomia (limite
  carburante o energia), prossima sosta (giro attuale + giri di autonomia), numero di avvisi e il più importante; avvisi
  ordinati per priorità; dati più vecchi di 8 s segnalati e attenuati.
- **Non verificato**: il collegamento tra due PC diversi non è stato provato in questo ambiente (serve una prova vera con
  due PC e una squadra).

## Cosa resta da validare con dati reali

I test sintetici verificano gli algoritmi, non la correttezza delle diagnosi su un'auto vera. Per tarare servono:
1. **Due uscite con una sola modifica nota**, stessa pista, auto, carburante e gomme, almeno 6–8 giri puliti ciascuna:
   i due `.ld` e i due `.svm` (es. estensione veloce posteriore −1 click). Serve per verificare che la metrica della scheda
   si muova come atteso e per tarare le soglie degli eventi (`VD_EV` in `app/vdyn.js`).
2. Un'uscita con **molti passaggi sui cordoli** e una pulita, per tarare scarichi e recupero.
3. Un'uscita in cui l'auto **tocca il fondo** (altezze basse), per verificare l'indizio di contatto dal g verticale.
4. Telemetrie di **altre auto** (LMP2, GT3) per controllare nomi dei canali, unità e canali piatti.
5. Valori da chiarire nei file LMU: alcune temperature gomme arrivano a ~1037 °C (segnalate come fuori scala, non corrette).

## Prossimi passi consigliati

1. Validazione con i file del punto 1 e taratura delle soglie.
2. Prova reale del Muretto tra due PC.
3. Release (versione nuova con `release.sh`) solo su richiesta.

## Interventi successivi alla 2.19.0 (sorgenti, non pubblicati)

- Frequenza nativa della velocità ammortizzatore preservata; ruote a frequenze diverse allineate nel tempo.
- Velocità non derivata da posizioni sotto 50 Hz effettivi o con unità non convertibili; niente consigli da
  metriche non analizzabili. La frequenza effettiva usa l'intervallo tipico di aggiornamento, distinguendo
  il sample-and-hold da un tratto realmente quieto. Eventi riutilizzati dalla cache nei cambi di filtro.
- La diagnosi usa la copia confermata del setup; l'esplorazione di un altro file è esplicita. Rilevamento
  dell'originale modificato corretto. Le prove mantengono anche la ruota/sezione del parametro, e il giudizio
  della scheda considera condizioni diverse e dati insufficienti.
- Frontend desktop: selezione A/B affiancata, contesto tecnico compatto, percorso dati/macchina/prova,
  schede di diagnosi sintetiche con evidenze espandibili e tabelle che non allargano la pagina.
- Invito unificato nel Muretto e nel menu: link squadra, messaggio completo con download/avvio, stato
  senza squadra e copia manuale quando gli appunti non sono disponibili. Nessun invito viene inviato dall'app.
- Restano necessari la taratura con coppie `.ld`/`.svm` reali e il collaudo del Muretto fra due PC.

## Postazione professionale · pubblicata nella 2.28.0 (17/12/2026)

Fatto:
- Grafica Carbonio/Bordeaux/Argento, menu laterale riducibile in 8 sezioni, barra in alto sottile, filtri a comparsa,
  schermo intero; niente changelog all'avvio (solo un punto sulla versione). Interfacce per telefono tolte.
- Delta B − A unificato (Telemetria, replay, Confronto, Coach, G-G, mappe); affidabilità unica (`chqReliability`).
- Telemetria: intestazione compatta A/B, mappa più bassa (a 1366×768 delta e velocità visibili subito), passo medio /
  mediano / ideale per settori / potenziale per tratti distinti, «Dove nasce il distacco» (curve in 9 fasi, rettilinei:
  uscita, cambiate, accelerazione, velocità massima).
- Muretto › Postazione: una schermata senza scorrere (1366→3440 px) con decisione sempre visibile, classifica di classe o
  assoluta a colonne scelte, Δ intervallo per giro, mappa con filtro classi, nostra auto (settori, passo 3/5/10, carburante,
  energia, autonomia, gomme, bandiera, penalità), strategia (≥3 alternative, blocco del piano e confronto con la gara,
  impostazioni di corsia box, servizi, gomme, margini, risparmio, SC/FCY e pioggia, piloti), piloti, traffico al rientro,
  classi più veloci in arrivo, rivali (passo, degrado, sosta prevista con attendibilità), meteo, eventi.
- Race Engineer › Bilanciamento per fase: sotto/sovrasterzo per fase e velocità di curva, classificazione
  guida/setup/misto/esterno/dati insufficienti, schede in 10 punti con valore attuale dal .svm, profilo pilota salvato.

Non fatto in questa versione:
- pannelli ridimensionabili con disposizione salvata; colonne configurabili fuori dalla classifica del Muretto;
- mappa colorata per bilanciamento e problemi; degrado e passo corretto per il carburante nell'analisi della sessione;
  debrief automatico 3+3 priorità; rapporto esportabile e dashboard modulare nuovi;
- analisi dei giri non validi in una vista a parte (oggi sono esclusi da passo, ideale e potenziale, non analizzati separatamente);
- modifica delle singole soste di un piano bloccato (si cambiano le impostazioni e si ricalcola);
- SC/FCY e pioggia entrano nella strategia solo dalle impostazioni (la diretta mostra una nota, non li stima da sola).

Da validare con dati reali: soglie di sotto/sovrasterzo (`EN_OS`, `EN_US`) e verdetti su più auto; previsioni di sosta dei
rivali e consumi in una gara vera multiclasse; Postazione con la squadra collegata fra due PC.

## Nuova veste grafica e logo ufficiale · pubblicata nella 2.29.0 (17/12/2026)

Fatto:
- Logo ufficiale ovunque: barra in alto, schermata di avvio, apertura, icona della scheda, icone del programma.
- Barra in alto con pista, sessione, auto, meteo, giro e tempo rimasto in diretta; «Dati simulati» con il bridge in demo.
- Intestazioni a fascia bordeaux (Postazione, Telemetria, Race Engineer); pannelli arrotondati con titoli in grassetto.
- Muretto › Postazione rifatta come le immagini: classifica con posizione in corsivo e numero di gara, mappa con davanti/dietro,
  Autonomia e Gomme con l'auto vista dall'alto, piani di sosta a schede; senza scorrere da 1366×768 a 3440×1440.
- Telemetria: «Dove perdi tempo» con le curve più costose e la fase misurata.
- Race Engineer: priorità a sinistra, scheda di dettaglio a destra con «Vedi tracce» e «Pianifica prova».

Non fatto:
- la mappa della Postazione disegna la pista dai passaggi delle auto (come prima): finché non ha un giro completo è a puntini;
- in Telemetria a 1366 px le schede dei giri A/B scorrono in orizzontale (come prima);
- «Pianifica prova» prepara la copia del setup come prima: non c'è ancora un piano di prove salvato.

## Intelligenza dell'app · pubblicata nella 2.30.0 (17/12/2026)

Grafica congelata: questa tornata tocca solo calcoli, diagnosi e strategia.

Errori di calcolo segnalati sulla 2.29.0 (riprodotti nei test, sezione 25 di `tools/test_analysis.js`):
- **Fine gara**: i giri da fare contano la parte del giro in corso già percorsa; con l'autonomia sufficiente niente più «box»
  (al massimo «arrivi alla bandiera al limite»). Anche l'avviso «Rientra ai box» del Muretto tace.
- **Energia virtuale allo 0%**: è un'autonomia di 0 giri, non un valore mancante.
- **Multiclasse**: l'auto in arrivo si misura dalla distanza in pista dietro di te (0,4 giri, non 19,6); le auto ai box non contano.
- **Safety Car / FCY**: in neutralizzazione il consumo ridotto entra nel conto delle soste; «box sotto SC» solo se la sosta
  serve davvero e non ne aggiunge un'altra. Durante una SC/FCY la strategia mette da sola 2 giri a consumo ridotto
  (impostabile), con la pioggia considera bagnati i giri da adesso.
- **Diagnosi setup**: «setup» solo con almeno 5 giri confrontabili, sintomo nell'80% dei giri, comandi del pilota stabili o
  slegati dal sintomo, sintomo forte o ripetuto in una curva gemella. Altrimenti «da confermare» con il motivo scritto.
- **Giri invalidati**: mai tra i giri confrontati (niente più «3 giri su 2»).
- **Piano bloccato**: se l'autonomia finisce prima della sosta del piano, il Muretto dice «box entro il giro N» come decisione.

Problemi dell'interfaccia:
- «Apri diagnosi» apre la curva scelta: il Race Engineer mostra un riquadro «Da Telemetria · curva N» con la diagnosi di quella
  curva, oppure perché non c'è (da confermare, o nessun sotto/sovrasterzo: la perdita viene dalla guida).
- «Pianifica prova» salva una prova vera nel **Programma prove** (stessa auto e pista): alla sessione dopo, con almeno 3 giri,
  il sintomo si rimisura da solo e la prova diventa migliorata / peggiorata / inconcludente, con l'avviso se la modifica non
  risulta applicata nel setup caricato.
- 1366×768 con un piano lungo bloccato: riga del piano su una sola riga, gomme compatte, tutte e quattro visibili.
- Mappa della Postazione: la pista si impara dalla distanza sul giro di tutte le auto (linea continua dal primo giro, salvata
  per pista), disegnata dai soli punti misurati con mediana e media mobile: niente punte; «pista appresa al N%» finché manca.

Nuove funzioni:
- **Undercut e overcut** (Muretto › Strategia): simulazione giro per giro con degrado gomme e giro di uscita a gomme fredde;
  per l'auto davanti quanti giri deve restare fuori perché l'undercut riesca, o se conviene l'overcut; per l'auto dietro se
  rischi l'undercut. Il degrado viene dai tuoi stint (corretto per la benzina), o dalle impostazioni, o dalle soste della classe.
- **Piano sosta per sosta** (Muretto › Strategia): per il piano bloccato o il più veloce, ogni sosta con servizi, durata e
  **posizione di classe al rientro** con chi hai davanti e dietro (le soste dei rivali mai viste sono stimate e segnate con *).
- **Soste scelte a mano**: si scrivono i giri, il piano viene controllato (dice dove l'autonomia non basta) e si può bloccare.
- **Tempi di guida**: con un minimo o massimo impostato, quanto guida ogni pilota a fine gara con il piano, e chi lo supera.
- **Passo corretto** (Muretto › Piloti, colonna «Corretto»): a serbatoio vuoto e gomme nuove; benzina 0,03 s/L (impostabile),
  degrado misurato sugli stint.
- **Debrief**: le modifiche di setup seguono gli stessi verdetti del Race Engineer; con meno di 5 giri nessuna modifica, i sintomi
  sono «da confermare». Il calo a giro dello stint è dato anche al netto della benzina.
- **Mappa per bilanciamento** (Telemetria, modalità «Bilanciamento»): ogni fase di curva colorata per sottosterzo/sovrasterzo
  con le soglie del Race Engineer. La mappa per tempo perso c'era già (modalità «Delta»).

Non fatto (richiesto):
- pannelli ridimensionabili con disposizioni salvate (grafica congelata);
- analisi nuove di cordoli, fondo, terzo elemento e ammortizzatori: restano quelle già presenti in Analisi tecnica;
- generazione `.svm` con modifiche motivate: resta «Prepara il setup» com'era (una modifica alla volta, verificata sul file);
- confronto A/B del setup: c'è il Programma prove sul sintomo, non un confronto completo di tutte le misure tra due setup;
- strategia automatica con SC/FCY/pioggia: entra nei calcoli del piano, ma il Muretto non sceglie da solo un piano nuovo.

Da validare con dati reali: effetto benzina (0,03 s/L è un valore tipico, non misurato), degrado dagli stint quando le gomme
non si cambiano a ogni sosta (il conto riparte a ogni sosta), stima delle soste dei rivali mai visti, colori del bilanciamento
su piste vere (la pista di prova ha fasi di curva di pochi metri).

## Telemetria LMU in formato .duckdb e risparmio dello stint · pubblicata nella 2.31.0 (17/12/2026)

**Fatto e provato**
- L'app apre i file `.duckdb` che Le Mans Ultimate salva in `UserData\Telemetry`: Carica dati, trascinamento,
  sincronizzazione della cartella dal browser e cartella Telemetry letta dal bridge (`/ldlib`).
  Diventano sessioni come i `.ld`: Telemetria, Coach, Race Engineer, Confronto, Progressi.
- `app/duck.js`:
  - legge il database con duckdb-wasm 1.32.0, scaricato dal CDN jsDelivr solo al primo file e poi tenuto dal browser;
  - `duckBuild()` porta tabelle ed eventi sui nomi dei canali del `.ld` (es. Steering Pos → Steering, Lap Dist → Lap Distance,
    value1..4 = FL FR RL RR, TyresTempLeft/Right = esterno/interno secondo il lato);
  - gli eventi diventano canali a gradino;
  - il tempo di sessione viene dal primo GPS Time.
- Provato con due file reali di Monza (prove libere, Hypercar):
  - 157 canali, 6 giri lanciati per file con il tempo ufficiale dell'evento «Lap Time»;
  - tutte le 11 schermate si aprono senza errori;
  - i file restano dopo la riapertura della pagina;
  - senza internet compare un messaggio chiaro.
- Bridge: `/ldlib` elenca anche i `.duckdb`, con pista e ora presi dal nome del file. Un file con il `.wal` accanto
  è ancora aperto nel gioco e non viene caricato.
- Muretto, Risparmio carburante ed energia (idea presa da TinyPedal, nessun codice copiato):
  - obiettivo per giro per fare +1 e +2 giri, oltre a quello per una sosta in meno;
  - confronto dell'ultimo giro pulito con l'obiettivo per un giro in più;
  - `stSaveTargets()` in `strat.js`.
- Test: `test_analysis.js` sezioni 28 (duckdb, 10 controlli) e 29 (risparmio, 5 controlli); `go test` con `TestDuckMeta`.

**Limiti**
- Il file `.duckdb` non ha l'imbardata («Local Rotation Y»): il sottosterzo si misura (sterzo e G laterale),
  il sovrasterzo no.
- La rotazione delle ruote non c'è: `Wheel Speed` del file è la velocità del terreno sotto la ruota (fattore 1,000 su
  file veri), quindi bloccaggi e pattinamento dal solo `.duckdb` sono «non misurabili» (dalla 3.4.1; prima risultavano
  quasi sempre zero). Serve il MoTeC della stessa uscita.
- Il setup dentro il file (`CarSetup`, formato REST del garage) è letto e conservato nella sessione (`meta.setup`),
  ma l'analisi del setup usa ancora solo i `.svm`.
- La prova nel browser usa una copia locale del lettore DuckDB (questo ambiente non raggiunge jsDelivr). Il
  caricamento da jsDelivr sul PC dell'utente non è ancora stato provato.
- Il controllo automatico su GitHub prova `duckBuild()` su dati sintetici, non i file reali (che contengono nome
  e SteamID del pilota e non vanno nel repository).

## Libreria: tutte le cartelle del gioco in automatico · pubblicata nella 2.32.0 (17/12/2026)

**Fatto e provato**
- Il bridge legge da solo le quattro cartelle di Le Mans Ultimate:
  - `<gioco>\LOG`: MoTeC `.ld` (nuova);
  - `UserData\Telemetry`: `.duckdb`;
  - `UserData\player\Settings\<pista>`: setup `.svm`;
  - `UserData\Log\Results`: risultati `.xml` (nuova).
- Nella Libreria si sceglie cosa aprire: telemetria, setup e (nuovo) l'elenco «3. Risultati», con pista, sessione
  e ora letti dal file. Lo stato delle cartelle mostra anche «MoTeC (LOG)» e «risultati».
- Aprendo una telemetria, i risultati della stessa sessione si uniscono da soli:
  - si provano i file della stessa pista scritti da mezz'ora prima a 12 ore dopo la telemetria;
  - `mergeResults` tiene solo quello con gli stessi giri, gli altri non restano nell'app;
  - se il gioco scrive i risultati dopo, la sincronizzazione riprova da sola sulle sessioni delle ultime 12 ore.
- Correzione della 2.31.0: la sincronizzazione apre da sola solo i file delle ultime 12 ore. Prima, alla prima lettura dopo
  l'aggiornamento, tutti i `.duckdb` già presenti (e i `.ld` di LOG) sarebbero stati aperti uno per uno. Quelli
  più vecchi restano nella Libreria.
- Prove: `go test` con `TestLogAndResults` (elenchi, file, percorsi rifiutati, solo questo PC). Nel browser, con una cartella di
  gioco finta:
  - Libreria con 2 telemetrie, 1 setup e 2 risultati;
  - nessun file vecchio aperto da solo;
  - una sessione recente aperta da sola, con i risultati uniti (7 giri);
  - risultati di un'altra pista aperti da soli;
  - MoTeC aperto da LOG.
- BOP 1.5.0.2 ufficiale del 15/12/2026, letto dal PDF di LMU:
  - 23 piste; nuove Indianapolis e Watkins Glen (anche Watkins Glen Short), riconosciute nei nomi di telemetrie e setup;
  - 199 righe su 714 cambiate rispetto alla 1.4.3, che resta per il confronto (frecce ▲▼ e «Controllo cambi nascosti»);
  - il lettore del PDF toglie la scritta «NEW TRACK» dal nome del tracciato.
  Provato nella pagina BOP: versione, data, nuove piste e tabella Hypercar di Watkins Glen.

**Limiti**
- Il formato dei nomi dei file in `LOG` e `Log\Results` non è stato visto su un PC reale: elenco e abbinamento non
  dipendono dal nome ma da contenuto e data dei file.
- I risultati si uniscono quando pista, pilota e tempi di sessione coincidono, come per i file caricati a mano.

## Analisi curva, fonti unite e Muretto endurance · pubblicata nella 2.33.0 (20/12/2026)

Nuova pagina **Analisi curva** (menu Telemetria, prima voce) nella grafica approvata (Monza): schede **Confronto**,
**Assetto** e **Fonti**, disposizione 72/28, A argento tratteggiato, B rubino pieno, Δ B−A positivo = B perde.

**Dati**
- Una sessione logica: MoTeC + DuckDB (+ risultati .xml e setup) della stessa uscita si uniscono da soli
  (`app/srcmatch.js`): ora e pista normalizzate, abbinamento su più giri, scarto e deriva dell'orologio stimati.
  - Casi dubbi: motivi scritti, «Abbina» e «Separa» a mano. Ogni giro conta una volta (Libreria: «stessa sessione di …»).
- Scheda Fonti: tempi dei giri delle due registrazioni, verifica in 3 punti, frequenza effettiva di ogni canale,
  significato dei segnali. Un valore assente resta assente, mai zero.
- Corretti: totale del giro esatto (ultimo campione), confronto tra due auto (stessa auto anche con nomi diversi),
  tracciati sovrapposti solo dopo il controllo della geometria (rotazione e scala), risultati uniti solo con ≥ 2 giri in comune.

**Mappa, microsettori, grafici**
- Una sola mappa con stato condiviso tra le pagine: trascinamento 1:1 a ogni rotazione, rotella, +/−, Centra,
  Ripristina, doppio clic, schermo intero.
  - Clic fissa il cursore, frecce lo spostano (Maiusc 20 m), Esc lo rilascia. «Segui» nei due sensi, lente indipendente.
- Curve con nome (Monza: Prima variante … Parabolica), rinominabili e spostabili con note; etichette trascinabili;
  delta per fase (ingresso, centro, uscita).
- Passaggio migliore → «Usa come A». Picchi sui campioni originali, decimazione min/max.

**Ingegnere e setup**
- Le 3 perdite più grandi, il percorso del pilota con nota libera («sottosterzo ad Ascari a centro curva…»).
- Schede del problema: cosa, dove, giri, valori, ipotesi, affidabilità, prima prova, compromesso, metrica.
  Causa «non determinata» quando i dati non bastano.
- «Genera copia setup»: un solo intervento, solo se la direzione del passo è nota dalla Libreria (nessun click inventato).
- «Salva prova» e «Verifica run»: storico per pilota, auto, pista, fisica e configurazione.

**Muretto endurance** (Postazione, in tutte le versioni: app e pagina web)
- Pannelli a dock: ogni cella tiene uno o più pannelli a schede.
  - Trascina un'intestazione su un'altra: scambio di posto o, sull'intestazione, unione come scheda.
  - Maniglia per ridimensionare, ⋯ per espandere (Esc torna), staccare dal gruppo o nascondere.
  - Blocca, Ripristina, pannelli nascosti da rimostrare.
- 4 profili con disposizione propria salvata da sola: Race Engineer (predefinito, come prima),
  Performance Engineer, Driver Coach, Setup Engineer.
- **Traffico** a 30/60/90 s nei due sensi:
  - per ogni incontro: classe, curva dell'incontro (nomi di Analisi curva, altrimenti settore) e incertezza ±;
  - le auto con passo simile, che non si avvicinano, sono escluse e contate;
  - passo per settore quando i confini dei settori sono appresi in pista.
- **Confronto soste**: a fine giro, +1 e +2 giri, per solo benzina, 2 gomme e 4 gomme.
  - Per ogni opzione: tempo perso, posizione di classe, distacchi, auto vicine al rientro.
    Il punto di rientro si vede sulla mappa.
  - Vincoli rispettati: servizi in contemporanea o in sequenza, limiti di guida, pioggia, SC/FCY, piano bloccato.
- **Risorse**: carburante, energia virtuale e batteria separati.
  - Per ognuna: chi limita, obiettivo per giro, margine e costo del risparmio.
  - Se serve comunque una sosta, l'obiettivo diventa un giro in più nello stint.
  - Punti di lift-and-coast dalle frenate di Analisi curva, con durata del rilascio e costo stimato.
- Rivali: passo pulito, degrado, finestra di sosta, «dati vecchi» quando i giri arrivano in ritardo.
- Banda della decisione: motivo e alternativa (altra sosta o secondo piano); gli altri avvisi sono raggruppati
  per urgenza (Urgenti, Attenzione, Da valutare).

**Verifiche fatte**
- Controlli e test:
  - `tools/test_analysis.js` **209/209**: sezioni 30–32 nuove;
  - traffico confrontato con il calcolo esatto;
  - soste, risorse e lift-and-coast;
  - `check_overrides` OK;
  - `check_release --allow-unreleased` OK;
  - `go test` OK.
- Smoke in browser:
  - app: tutte le schermate a 4 dimensioni;
  - desktop: 89 controlli;
  - Muretto: 128 controlli.
- Playwright sull'Analisi curva:
  - dimensioni: 1366×768, 1920×1080, 125% e 3440×1440;
  - trascinamento 55/25 px alle 4 rotazioni: errore 0,0000 m;
  - scambio A/B: il delta si inverte (+0,044 / −0,044 s);
  - totale del giro entro 1 ms;
  - Fonti: errore 0,000 km/h allineato contro 3,358 km/h col solo orologio.
- Playwright sul Muretto (bridge demo):
  - dimensioni: 1366×768, 1920×1080, 125% e 3440×1440, senza scorrimento;
  - azioni del dock: scambio, unione a schede, ridimensiona, espandi/Esc, nascondi/mostra, blocca, 4 profili, ripristina.

**Limiti**
- Dati reali e simulati:
  - i file reali del 13/12 e 12/12 di Monza non erano disponibili;
  - le prove dell'Analisi curva usano `monza1.duckdb`, `monza2.duckdb` e una copia MoTeC sintetica
    (100 ms di scarto, +1 h, senza canali del gioco);
  - il Muretto è provato con il bridge in modalità demo (dati simulati), non in una gara vera.
- Il DuckDB di LMU non ha imbardata né carico gomme: le analisi che li usano lo dicono e non stimano.
- Le soste degli altri tra ora e la nostra sosta non sono note: le posizioni dopo la sosta usano il loro passo attuale.
- Il cambio di 2 gomme vale metà di 4 finché non si imposta il tempo vero (Impostazioni).
- Lift-and-coast:
  - la durata del rilascio serve il consumo a gas pieno del file;
  - il costo in tempo usa «Costo del risparmio» delle Impostazioni.

## Data Engineer 3.0: vetture nuove ed edizione Oro rifinita · pubblicata nella 3.0.0 (23/12/2026)

Parte dalla patch `Race-Engineer-Oro.patch` (Libreria, Fonti, Vettura 3D) applicata sulla 2.33.0.

**Vetture 3D**
- Ferrari 499P da gara e Porsche 911 GT3 R (992) rifatte da zero: superfici, prese d'aria, fari, ali, cerchi, dischi e pinze.
  Nuovo prototipo generico per le altre auto. Sorgenti e quote in `modelli/`.
- Materiali fisici con riflessi da studio, occlusione calcolata, carbonio e vernice con strato lucido.
- **Corretto**: il disegno era specchiato, i dati di sinistra stavano sulla destra dell'auto.
- **Corretto**: niente più rialzo di 45 mm. La scocca sta sul piano delle quattro altezze.
- Sotto l'auto la linea del giro scelto e, tratteggiata, quella dell'altro giro.
- Si legge solo il modello che serve, quando si apre la vista. Muretto invariato.
- Senza asset, senza WebGL o con altezze mancanti la vista dice il motivo e la tabella resta.

**Interfaccia Oro**
- Delta sempre con segno e unità, virgola decimale ovunque lungo il percorso Libreria → Confronto → Telemetria.
- Corallo e verde solo per Δ B−A. Giro migliore in viola, stato «Disponibile» neutro.
- Nome del modello, riconoscimento e fonte sempre visibili. Vista 3D usabile da tastiera. Disposizione per 3440×1440.

**Misure** (WebGL software di un server senza scheda video, 1920×1080, fixture; sulla scheda video di un PC cambiano)

| | Oro di partenza | 3.0 |
|---|---|---|
| Dati caricati sulla GPU a ogni fotogramma | 409 kB | 0 |
| CPU per fotogramma | 3,5–4,1 ms | 0,8–1,1 ms |
| Fotogramma completo, vista 890×327 | 46–58 ms | 54–82 ms |
| Prima visualizzazione | 278–321 ms | 338–401 ms |
| Pagina desktop | 2,33 MB | 4,2 MB |

20 cambi di vettura: nessun buffer in più, memoria JS da 7,1 a 7,2 MB, tre vetture 3,1 MB sulla GPU. A schermo intero 186 ms per fotogramma con
WebGL software. Una versione ridotta delle vetture per le viste piccole non serve: il costo dipende dai pixel, non dai triangoli.

**Verifiche**: `tools/test_coachwork.js` (asset, perni, lati, ingombri) e `tools/smoke_vettura.js` (56 controlli nel browser), entrambi nel
controllo automatico.

**Da verificare**
- Registrazioni reali di 499P e 911 GT3 R: il riconoscimento è provato con file finti che ne portano il nome.
- Demo reale di Monza (Genesis #397, giri 24 e 25): il file non era nel pacchetto, i valori attesi non sono stati ricontrollati.
- Coppia MoTeC + DuckDB reale nei due ordini di apertura.
- Bridge e aggiornamento su Windows, Muretto in una gara vera, fluidità con una scheda video.

## Ferrari 499P con i colori della 51 · pubblicata nella 3.1.0 (25/12/2026)

- Carrozzeria rifatta su due foto della vettura vera: parafanghi, abitacolo, presa sul tetto, pinna, ala, fari, prese laterali e cerchi.
- Livrea della 51: banda gialla, tondo sul muso, numero e sigle di categoria. Nessun marchio di sponsor. Vale per ogni 499P riconosciuta,
  anche se il numero di gara è un altro.
- `app/car3d.js`: da 18 a 24 colori per vettura. Porsche e prototipo invariati.
- Peso: asset 737 kB (prima 715), 137.953 triangoli (prima 144.752), tre vetture 3,0 MB sulla GPU.
- A occhio, non misurati: coda, fondo, interno delle bocche. Semplificati: cerchi e griglie.

**Verifiche** su Windows: `test_coachwork.js`, `test_analysis.js` (209), `test_archive.js`, `check_overrides.py`; `smoke_vettura.js` 56 controlli con
RTX 3060 (2,8 ms per fotogramma nella pagina, 5 ms a schermo intero) e con WebGL software (105 e 362 ms). Qui il test usa Chrome tramite
puppeteer e una pagina locale al posto del bridge: `smoke.js`, `smoke_desktop.js`, `smoke_muretto.js` e i test Go restano al controllo automatico.

## Libreria con anteprima, tre fonti, Telemetria e Setup · pubblicata nella 3.2.0 (29/12/2026)

- Libreria: nessuna apertura automatica a fine sessione, anteprima dell'uscita, scelta dei file da aprire, uscite senza giri dietro un filtro.
- Fonti: MoTeC, DuckDB e XML affiancati giro per giro; ogni dato dice da dove arriva.
- Telemetrie dei negozi (GO, HYMO, BeAlien e altri): sempre riferimenti, fuori da storico e progressi.
- Telemetria: gruppi pronti, «+ Canali», «Tutti i dati» con ricerca.
- Setup Builder: valori usati in pista accanto al `.svm`, cosa ha fatto ogni ruota, scheda completa con ricerca.
- Auto dall'alto dai modelli 3D (Hypercar = 499P, LMGT3 = 911 GT3 R), in grafite neutra: i colori restano ai dati.
- Corretti: carico gomme al cursore (sempre 0,0 kN), unità di sterzo e pressione freni.

**Verifiche** su Windows con le registrazioni vere del PC (non nel repository): nell'uscita del 29/12 delle 19:40 i tempi dei tre file
coincidono entro 1,3 ms su 8 giri. Test: `test_analysis.js` (209), `test_archive.js`, `test_channels.js`, `test_coachwork.js`, `check_overrides.py`,
`go test`, `smoke.js`, `smoke_desktop.js` (89), `smoke_muretto.js` (128), `smoke_vettura.js` (56).

**Da verificare**
- Diario dei setup in una guida vera: provato solo con i valori letti dal garage del gioco e un'uscita simulata. Vale dalle uscite nuove.
- Nomi dei file di negozi mai visti sul PC.

## 3.3.0 — Nero e oro (30/12/2026)

- Solo grafica oro, logo DE in ogni punto e nell'icona di Windows, menu e finestre rifatti, Modalità gara rifatta (dalla Postazione si apriva vuota).
- Controllo dei file MoTeC veri: 796 file, 133 ore, tutti leggibili. Prima 100 non si aprivano (uscite brevi e LMGT3).
- In 134 file di LMGT3 il gioco lascia a zero carico, grip e forze delle gomme, coppia motore e batteria: ora risultano mancanti.
- Solo nei DuckDB, mai nel MoTeC: TC e ABS (intervento e livello), brake migration, recupero, energia virtuale.

**Parti concordate dopo la 3.3**: fatte nella 3.4.0, vedi sotto.

**Verifiche** (Windows, 30/12/2026): `test_analysis.js` (215), `test_archive.js`, `test_channels.js`, `test_coachwork.js`, `check_overrides.py`, `go vet` e `go test`,
`smoke.js` a 1366, 1920, 2560 e 3440 px, `smoke_desktop.js` (89), `smoke_muretto.js` (132), `smoke_vettura.js` (57), più tutti i 796 file MoTeC del PC aperti con il codice dell'app.

**3.3.1** (30/12/2026): la Libreria non vedeva nessun MoTeC quando il percorso arrivava dal gioco con la barra finale. Trovato guardando l'app sul PC
dopo la 3.3.0; prova nuova `bridge/userdata_test.go`. Inoltre i tagli pista del giro lasciato a metà annullavano l'ultimo giro buono (`lapOfEvent` in
`app/core.js`): il gioco scrive i giri annullati senza tempo, quindi un giro con tempo ufficiale è valido.

## 3.4.0 — Guida, cause, traiettoria, Muretto (30/12/2026)

- Eventi sui grafici e sulla mappa, picco di frenata, tratti senza pedali, consigli per curva su ripartizione, TC e ABS.
- Cause di sotto e sovrasterzo per fase e velocità della curva; una sola regola per il differenziale.
- Da MoTeC i2 (solo le funzioni): tempi per tratto, giro composto dai tratti migliori, accelerazioni e frenate, minimo/massimo/media, barra curve e rettilinei.
- Linea ideale contro quella del pilota: tabella per curva, pianta, mappa e tre viste 3D.
- Muretto: Arrivo, Durata gomme, Giri e stint. Idee viste anche in TinyPedal (GPL v3): nessun codice copiato.

**Provata sui file veri del PC**: il modello rifà il giro vero con questo errore: Indianapolis 0,4%, Imola 1,0%, Silverstone 0,0%, Monza 0,1%. Sui passaggi veri, a linea
migliore corrisponde un tempo migliore a Silverstone (correlazione 0,74 su 99 passaggi) e a Indianapolis (0,47 su 70); a Imola poco (0,23 su 142).

**Da verificare**
- ABS: in tutti i circa 35 DuckDB del PC non interviene mai (livello 0). Il consiglio è provato solo su dati simulati.
- Linea ideale dove nessun giro è mai passato («da provare»): il file non dice se il cordolo è alto.
- Diario dei setup in una guida vera (dalla 3.2.0).
- Durata gomme e Arrivo in una gara vera: provati con il bridge in demo.

## 3.5.0 · unione MoTeC + DuckDB e avvio veloce (30/12/2026)

- Fatto: abbinamento per velocità, canale migliore da ogni file, tempi e giri non validi del gioco, posizione senza ritardo, colonna «In uso» in Fonti,
  una riga sola in Libreria, lettore DuckDB sul PC, avvio con la sola sessione in uso.
- Provato sui file veri: 72–77 coppie (Hypercar, GTE e un'auto «Innovative», 6 piste), tutte unite; 144–154 coppie sbagliate, nessuna unita.
- Non provato sui file veri: LMP2 e LMGT3 nei due formati (nell'archivio c'è un solo DuckDB LMGT3 e nessun LMP2). Il metodo non dipende dalla classe.

## 3.6.0 · grafica (30/12/2026)

- Fatto: base unica di misure e colori, testata con una risposta su ogni pagina, un solo pulsante oro, Telemetria a schede (da circa 4.200 a 1.700 pixel),
  Panoramica con tre numeri, pagine vuote che portano alla Libreria, Muretto senza doppioni. Tolte circa 1.000 regole di stile morte.
- Controllo nuovo: `tools/smoke_grafica.js`, anche nei controlli online.

## 3.7.0 · taratura sui file veri (30/12/2026)

- Fatto: sotto e sovrasterzo dagli angoli di deriva contro il normale dell'auto, lente contro veloci senza il difetto dell'indice di sterzo, aderenza rimasta
  (il canale era letto al contrario), auto e classe dal MoTeC, benzina proporzionata al giro, degrado gomme misurato sull'archivio.
- Non misurabile con i file di oggi: l'effetto della benzina, in nessuna coppia auto e pista. Servono soste con sola benzina, senza cambiare gomme.
- Pochi file di GTE e LMP2 (6 uscite): per loro i valori tipici sono incerti finché non ci sono 8 uscite della stessa auto.

## 3.8.0 · distacco dal vivo, ingegnere IA, tempi veri (30/12/2026)

- Fatto: distacco metro per metro nel Muretto, ingegnere IA in tre pagine con la chiave nel bridge, confronto con le gare WEC ed ELMS nella pagina Progressi.
- Escluso per scelta: ingegnere vocale e finestra sopra il gioco.
- Non provato: una risposta vera dell'IA (serve una chiave; provato con un servizio finto), il distacco dal vivo con il gioco acceso (provato con i dati simulati),
  un CSV scaricato dal sito dei tempi (provato con un file inventato nello stesso formato; dal 30/12 anche con uno vero, vedi 3.8.2).

## 3.8.1 · server della squadra, pulizia (30/12/2026)

- Fatto: scadenza a 48 ore e limiti del server, scelta del server nell'app, Muretto senza funzioni avvolte (da 53 a 40 nella mappa), skill fuori dal repository.
- Corretto: consiglio sulla pressione a gomme fredde (andava al contrario), titoli lunghi tagliati nella Postazione.
- La 3.8.0 non è mai stata distribuita: il controllo grafico online si era fermato. Il motivo lì non si leggeva; ripetendo la misura per 7 minuti di gara
  sono usciti due casi, corretti qui: il titolo tagliato (dell'app) e gli avvisi misurati mentre svaniscono (della prova).
- Non provato: il server pubblicato davvero su Cloudflare (serve un account); provato in locale con wrangler, bridge simulato e pagina dell'ingegnere.
- Restano 40 funzioni avvolte, soprattutto Setup, Telemetria e Race Engineer: si uniscono un'area alla volta, quando si toccano.

## 3.8.2 · tempi veri provati su una gara (30/12/2026)

- Provato un file ufficiale del WEC (35 macchine, 5.660 giri): numero di giri, passo e giro migliore uguali a un calcolo separato per tutte le macchine.
- Corretto: il file non contiene la pista e il menu proponeva la prima in ordine alfabetico. Ora parte vuoto e senza scelta non si salva.

## 3.8.3 · barra del Muretto e mappe (31/12/2026)

- Nel Muretto dell'app la barra in alto non ha più scelta della sessione, filtro, File e Importa: pista, auto, giro e tempo si leggono per intero a 1366, 1600 e 1920 px, anche con i nomi più lunghi.
- L'orientamento delle mappe era salvato fuori dalle voci dell'app e non entrava nelle copie: ora passa da `LS`; la voce vecchia si legge ancora.

## 3.9.0 · archivio nel programma (31/12/2026)

- Storico, note, prove, accoppiamenti e impostazioni passano dalla memoria del browser alla cartella `%LOCALAPPDATA%\DataEngineer\archivio` (`bridge/store.go`), un file per voce. L'app li legge come prima (`app/depot.js`).
- Primo avvio: le voci del browser si aggiungono all'archivio, si rileggono e si confrontano. Se qualcosa non torna l'app resta sul browser e lo dice. Dal browser non si cancella niente.
- Provato con la copia vera di chi sviluppa, solo sul suo PC: 230 voci su 230 identiche, e la 3.8.3 riaperta ritrova ancora i suoi dati.
- Prova nuova `tools/smoke_archivio.js` (34 controlli); con tre guasti messi apposta fallisce.

## 3.10.0 · telemetrie lette dal loro posto (31/12/2026)

- Le telemetrie si leggono dalle cartelle di LMU: nel browser non resta una seconda copia. Quelle importate da altrove e i riferimenti ★ li tiene il programma in `%LOCALAPPDATA%\DataEngineer\file\`.
- Le copie vecchie si tolgono da sole, una alla volta, dopo il confronto byte per byte. Provato su una copia del profilo vero di chi sviluppa: 168 su 168 passate, 152 lette dal gioco e 16 tenute dal programma, spazio nel browser da 1.201 a 26 MB.
- Una telemetria cancellata dalle cartelle di LMU non si riapre più: la Libreria scrive «non è più sul PC». Storico, tempi e giri migliori restano.
- Archivio: due finestre che aggiungono allo storico nello stesso momento non si cancellano più l'aggiunta. Il programma se ne accorge e l'app unisce le due (nella 3.9.0 vinceva l'ultima).
- Un file aperto mentre l'app si avvia non resta più a metà.
- Prova nuova `tools/smoke_file.js` (26 controlli); con tre guasti messi apposta fallisce.

## 4.0.0 · grafica nuova (31/12/2026)

- Telemetria: grafici nella prima schermata, un solo posto per i due giri, curva peggiore già scelta. Panoramica: una mappa sola con la stessa curva peggiore.
- Muretto: una fascia con la decisione e quattro numeri; stime sulla prima sosta già dopo un giro, scritte come stime.
- Race Engineer: in vista solo i problemi, i controlli a posto sono in un riquadro chiuso.
- Stili: da 13 file a 4, da oltre 300 colori scritti a mano a 40, 16 forzature. Confrontate 354 schermate prima e dopo la pulizia.
- Corretto: «Apri in Telemetria» apriva l'ultima scheda usata invece dei grafici. Corretto: nell'overlay le intestazioni avevano testo grigio su oro.
- La prova grafica ripetuta per 7 minuti di gara ha trovato quello che una passata sola non vede: 47 comandi nel Muretto a 1920 px, titoli dei riquadri coperti e testi dell'overlay
  poco leggibili. Corretti; ora la prova guarda anche questi.
- Le prove `smoke_dati`, `smoke_fonti`, `smoke_vivo` e `smoke_desktop` sono scritte per il programma senza archivio (`-demo` senza `-data`), com'è online.
- Non provato: Muretto e Modalità gara durante una gara vera; la prova usa il programma con i dati simulati.
