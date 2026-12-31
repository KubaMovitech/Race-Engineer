# Data Engineer – codice sorgente

- `app/`  interfaccia (HTML/JS/CSS). `sh app/build.sh` crea `app/pitwall.html` e `app/test.html` (concatenando i file nell'ordine scritto in build.sh).
- `bridge/` programma Windows in Go (legge LMU, serve l'app su http://localhost:8790, si collega alla squadra, si aggiorna da solo).
  Contiene l'app incorporata: `bridge/app.html` (copia di Data_Engineer.html).
- `server/` server della squadra per Cloudflare (Worker + Durable Object); `server/LEGGIMI.md` dice come pubblicarlo, `node tools/test_server.mjs` lo prova.
- `sh release.sh <versione> "nota" …` → `release/<versione>/` con Data_Engineer.html, DataEngineerBridge.exe e version.json (con gli SHA-256),
  e copia gli stessi 3 file nella radice del repository (il canale degli aggiornamenti letto da app e bridge).
  Servono Go 1.24+ e Python 3; icona e versione le scrive `tools/winres.py` (app.rc + app.ico → rsrc_windows_amd64.syso), senza llvm-windres.
  Il bridge viene compilato come app Windows senza console: `-ldflags "-s -w -H=windowsgui"`.
  `app/pitwall.html`, `app/test.html`, `bridge/app.html` e `release/` sono generati e non vanno nel repository.

Prima di pubblicare una versione: stesso numero in `app/ui17.js` (APP_VERSION + CHANGELOG), `bridge/main.go` (VERSION) e `bridge/app.rc`.
I file da mettere nel canale aggiornamenti sono i 3 di `release/<versione>/`: version.json deve corrispondere esattamente (SHA-256) agli altri due.

Ogni versione pubblicata deve avere app e bridge nuovi, creati insieme da `release.sh` (che si ferma se i 3 numeri non coincidono).
Mai cambiare a mano solo `version.json` o solo `Data_Engineer.html`: un bridge che vede una versione più nuova della sua si sostituisce e si riavvia.
Dalla 2.0.2 il bridge non si sostituisce se l'exe pubblicato è identico al suo, ma i bridge 2.0.1 e precedenti si riavvierebbero all'infinito.

### Firma degli aggiornamenti (dalla 3.4.1)
- `release.sh` firma `version.json` (Ed25519, campo `sig`) con la chiave privata in `~/.data-engineer/update-main.key`
  (`DE_SIGN_DIR` cambia la cartella, `DE_SIGN_KEY=spare` usa quella di riserva). Le chiavi pubbliche accettate sono in `bridge/upd/upd.go`.
- Le chiavi private non vanno mai nel repository. Se si perdono entrambe, chi ha una versione dalla 3.4.1 in poi non può più
  aggiornarsi da solo: va scaricato a mano il programma nuovo.
- Controllo a mano: `cd bridge && go run ./upd/sign -check ../version.json`.
- Il canale è fisso: non si cambia più da `databridge.json` né dall'app. Per le prove c'è solo l'opzione `-updates <indirizzo>`.

## Ordine dei file e funzioni avvolte
I file di `app/` non sono moduli: build.sh li unisce in un solo script e molti file successivi prendono una funzione
di un file precedente e la avvolgono (`window.renderHero=renderHero=function(){rh(); …}`, `RENDER.stint=()=>{rs(); …}`).
L'ordine di caricamento fa quindi parte del funzionamento.

`tools/overrides.txt` è la mappa: per ogni funzione, quali file la avvolgono (wrap), la sostituiscono (replace) o la
definiscono, nell'ordine di caricamento; "later" vuol dire dentro `setTimeout`, cioè dopo che tutti i file sono caricati.
`python3 tools/check_overrides.py` (anche nel controllo automatico su GitHub) si ferma se:
- una funzione è dichiarata due volte;
- un file avvolge una funzione che viene dichiarata dopo di lui (senza `setTimeout`);
- una vista `RENDER.x` ha più di una definizione o viene avvolta prima di essere definita;
- la mappa è cambiata: se il cambio è voluto, `python3 tools/check_overrides.py --update` e committa `tools/overrides.txt`.

Per le funzioni nuove meglio aggiungere al file dell'area giusta che avvolgere: ogni voce in più nella mappa è un
pezzo di comportamento che dipende dall'ordine.

**Il Muretto non avvolge più niente** (3.8.1). In `ui14.js`: `LV_DRAW` dice cosa disegna ogni scheda e in che ordine, `lvBuild` quali parti si aggiungono
alla pagina appena costruita. Un riquadro nuovo è una funzione nel suo file più una voce in questi due elenchi; se si rompe, gli altri si vedono lo stesso.
Le altre aree si uniscono allo stesso modo quando si toccano. Per controllare che non cambi niente: la stessa gara registrata, aperta con la pagina vecchia e
con la nuova, deve dare lo stesso HTML in ogni scheda.

## Analisi della telemetria (chq.js, vdyn.js) e test
- `app/chq.js` e `app/vdyn.js` vengono subito dopo `core.js` e contengono solo calcoli (niente pagina): unità e conversioni
  dei canali decise dai metadati del file, canali piatti trattati come mancanti, qualità e affidabilità per analisi,
  sospensioni, eventi, assi, packer, piattaforma. Le pagine sono in `ui51.js` (Analisi tecnica) e `ui52.js` (Muretto).
- `node tools/test_analysis.js` prova questi calcoli su segnali sintetici con risultato noto (anche nel controllo su GitHub).
  Non sostituisce la taratura su telemetrie reali: vedi `STATO_LAVORI.md`.
- `python3 tools/check_release.py --allow-unreleased` (controllo automatico) segnala come avviso, non come errore, i sorgenti
  cambiati dopo l'ultima versione pubblicata; senza l'opzione (prima di pubblicare) resta un errore.

- `node tools/smoke_telemetria.js <url-bridge> <fixture.ld> [cartella-schermate]` (dalla 3.4) prova a quattro larghezze eventi, tratti,
  minimo/massimo/media, linea ideale con le viste 3D, pedali nel Driver Coach e cause nel Race Engineer.

### Verifica desktop e setup storico
- `node tools/smoke_desktop.js <url-bridge> <fixture.ld> [cartella-schermate]` verifica a
  1366×768 e 1920×1080: copia confermata del setup, esplorazione esplicita di un altro setup, aggiornamento
  dell'originale, schede tecniche, posizione dei grafici e invito via link (anche con appunti negati).
  Usa il Chromium installato da Playwright come gli altri smoke test. Non crea squadre reali né invia inviti.
- Il setup confermato è la base dei calcoli. «Prova il setup selezionato» permette di esplorare un altro
  `.svm` senza modificare la copia storica; «Torna al setup confermato» ripristina la base della sessione.
- Le analisi ammortizzatori richiedono una frequenza effettiva di almeno 50 Hz. La velocità misurata mantiene
  la propria frequenza; se manca una sorgente utilizzabile non si deriva la velocità e non si propongono
  modifiche fondate su quella metrica. La corsa sospensioni resta consultabile quando disponibile.

## Pagina web (Muretto per l'ingegnere)
- GitHub Pages pubblica la radice del repository: `index.html` apre `Data_Engineer.html`, cioè la versione pubblicata
  (si aggiorna da sola a ogni release). Indirizzo: https://kubamovitech.github.io/Race-Engineer/
- `#muretto&t=<codice>` (link «Per chi fa l'ingegnere» in Invita un compagno) entra nella squadra solo con la pagina,
  profilo Ingegnere, senza programma. Il codice resta dopo «#» e non arriva al server. `#join&t=` resta il link per chi
  guida (il bridge del suo PC entra nella squadra).
- Chi guida ha sempre bisogno del bridge: il browser non può leggere la memoria condivisa del gioco.

## Solo italiano (dalla 2.21)
- L'inglese è stato tolto: niente dizionario (`i18n_dict.js`) né pulsante IT/EN. `tr()` resta e restituisce il testo
  com'è, così il codice esistente non cambia; i testi nuovi si scrivono direttamente in italiano.

## Menu a 4 sezioni (dalla 2.22)
- Sessione (Dashboard, Telemetria, Coach, Sessioni, Progressi), Setup (Race Engineer, Analisi tecnica, Setup Builder, BOP),
  Muretto, Libreria (`PRO_SEC` in `app/ui41.js`). Ogni pagina ha ancora il suo pulsante `#proNav .pn[data-n=…]`:
  per aprirla dal codice usare `proGo(id)`. Le pagine della sezione aperta stanno sotto la sua voce; con il menu
  stretto (≤ 1100 px) diventano schede in cima alla pagina (`#proSecTabs`).

## Grafite: l'unica grafica (dalla 2.23)
- Una sola grafica: `html[data-look="pro"][data-pal="grafite"]` (messi subito da `app/ui33.js`, confermati da `proApply`).
  Colori e materiali stanno tutti in `app/grafite.css` (ultimo CSS in build.sh); `pro.css` tiene solo la disposizione.
  Tolti: Carbon, nero/oro, blu notte, e in Personalizza «Colore principale» e «Sfondo» (restano colori dei giri A/B,
  densità, backup, logo). `proLook()` resta e vale sempre vero, per il codice vecchio che la chiama.
- Regola dei colori: blu = riferimento (giro A, `--lapA`), arancione = quello che analizzi / la tua auto / la scelta attiva
  (`--pacc`, `--lapB`), giallo e rosso solo per gli avvisi, viola e verde solo per tempi e settori.
  Un solo pulsante pieno arancione (Carica dati); gli altri `.btn.primary` sono bordati.
  Scelta attiva in `.seg` / `.tog`: fondo grigio e riga arancione sotto, mai azzurro.
- Menu: le 4 sezioni e le pagine della sezione aperta in una riga sotto la barra in alto
  (`#proNav` orizzontale, `#proSecTabs` spostato dentro `#proNav` da `proApply`). Niente menu laterale.
- Niente aloni sul testo, niente angoli tagliati, angoli 3 px: la sezione «leftovers» in fondo a grafite.css
  elenca le classi vecchie riportate allo stile. Le linee dei grafici non hanno alone (`GL()` in charts.js).
- Regole CSS del menu (`.pmain`, `.psec`) sempre sotto `#proNav`: gli stessi nomi esistono nella striscia della
  sessione (`.pstrip .pmain`, `.pstrip .psec`).

## Fiamma: tavolozza della 2.24 (sostituita: i colori di oggi sono nella sezione «Nero e oro»)
- Stessa grafica unica (`data-pal="grafite"`, gli attributi non cambiano): cambiano colori, carbonio e testi.
  I valori sono nella prima regola di `app/grafite.css`; le regole nuove nella sezione «FIAMMA» in fondo.
- Colori: neri carbonio neutri (fondo #0C0D0F, pannelli #141518, rialzato #1C1E22), un solo accento arancione fiamma
  #FF5A1F, giro A blu ghiaccio #8DB6FF. Restano riservati viola e verde a tempi e settori, giallo e rosso agli avvisi.
  Sul pulsante arancione il testo è scuro (`--accent-ink`): il bianco su #FF5A1F non arriva a 4,5:1.
- Carbonio (twill 2×2 in SVG dentro `--carbon`) solo sulla barra in alto, sulla riga delle sezioni e sulla striscia della
  sessione. Pannelli, grafici e tabelle restano su fondo pieno.
- Firma: riga arancione di 2 px su ciò che è attivo (sezione, pagina, scheda, la nostra riga in classifica).
- Testi: niente maiuscolo né spaziatura larga (una regola in fondo a grafite.css lo toglie ovunque, svg esclusi); i testi nuovi
  si scrivono già in maiuscolo/minuscolo normale. Etichette e messaggi brevi di una frase senza punto finale.
  Icone del meteo a linea (`SKYI` in `ui13.js`), non emoji. I verdi e rossi accesi scritti nel JS sono stati portati ai toni
  della tavolozza (#4CC38A, #E5484D).
- Numeri da cronometraggio: tempi, distacchi, settori e KPI grandi in Barlow Condensed con cifre tabellari
  (`--f-timing`, sezione «TIMING» in fondo a grafite.css); JetBrains Mono resta per tabelle e numeri piccoli.
  Sui PC la striscia della sessione è una barra di timing: prima la riga del contesto, poi i tre valori in fila.
  In Telemetria e Analisi tecnica i valori grandi restano nascosti (`data-pnav="tel"`/`"tech"`).

## Movimento (2.24, regole di Emil Kowalski)
- Il cambio pagina è istantaneo (tolta la dissolvenza `pv-enter`): si fa centinaia di volte al giorno.
- Niente animazioni infinite su elementi che restano a schermo: il puntino live, «In pista», il settore in corso nella
  classifica e la barra «Direzione gara» (ora ferma, il messaggio più recente per primo). Restano gli allarmi veri
  (BOX, avviso rosso del Muretto), spinner e skeleton di caricamento.
- Restano: finestre e menu del telefono (200 ms), toast (entrano di 12 px), il lampo leggero quando un valore live cambia,
  il disegno del giro nella pagina iniziale. Gli scroll «smooth» rispettano `MOTION_OK()` (riduci movimento).

## Assetto in 3D (Analisi tecnica › Piattaforma e aero)
- `vdPose(S,laps)` in `app/vdyn.js`: per fase (rettilineo, frenata, inserimento, appoggio, uscita) mediane di altezza delle
  4 ruote, sospensione di ogni ruota rispetto alla sua mediana sui giri (+ = più compressa, solo con segno verificato o
  probabile da `vdSign`), rollio (`Body Roll`, se c'è) e temperature interno/centro/esterno. Controllata in `tools/test_analysis.js`.
- `app/pose3d.js` (dopo ui51.js in build.sh): contesto WebGL, camera, piano delle quattro altezze, etichette e linee di rake su un
  canvas 2D sopra. Nessuna libreria. Movimenti ×5 disattivabili; i numeri a lato sono sempre quelli misurati. Senza WebGL restano solo i valori.
- Le carrozzerie e il loro disegno sono descritti in «Vetture 3D (dalla 3.0)».
- Un solo contesto WebGL alla volta: `p3Mount` libera il precedente (`WEBGL_lose_context`) a ogni ridisegno della pagina.

## Sorpassi nel Muretto (dopo la 2.25)
- `lvFlip(host,key)` in `app/ui14.js`, chiamata dopo il ridisegno della Classifica (`#lvStand`) e di «Intorno a noi»
  (`#lvNear`). Confronta le righe con il disegno precedente per `data-car`: chi cambia posto scorre dalla riga vecchia
  alla nuova (FLIP, solo `transform`, 260 ms, `cubic-bezier(0.77,0,0.175,1)`) e ha «▲n» / «▼n» accanto al nome per 6 s;
  i cambi nella stessa direzione si sommano finché il segno è visibile. Niente animazione al primo disegno, dopo un cambio
  di filtro (`key`) o se si riordina più di metà tabella; con «riduci movimento» resta solo il segno.
- Classi `.lvmv.gain` / `.lvmv.lose`: non `.up` / `.dn`, che in pro.css vogliono dire tempo peggiore / migliore.

## Pagina Muretto per chi fa l'ingegnere (dalla 2.26)
- `Muretto.html` (nella radice, quindi anche sulla pagina web accanto a `Data_Engineer.html`) contiene **solo il Muretto**.
  La costruisce `app/build.sh` (`app/muretto.html` e `app/muretto-test.html`) dall'elenco `MURETTO`: un sottoinsieme dei
  file dell'app **nello stesso ordine** (i file successivi avvolgono funzioni dei precedenti) più `app/muretto.js` per
  ultimo. `tools/check_overrides.py` controlla ordine e appartenenza. Font senza Chakra Petch e senza peso 700.
- `muretto.js`: `html[data-app="muretto"]`, profilo Ingegnere se non scelto, `showView` resta sempre sul Muretto,
  scritta «Muretto» accanto al nome; una versione nuova si carica ricaricando la pagina (niente file da scaricare).
  La sezione «MURETTO PAGE» in fondo a `grafite.css` nasconde sessioni, file, menu, stato del bridge e versione.
  `muretto.js` avvolge `showView` solo in questa pagina: non è nella mappa `tools/overrides.txt` (che riguarda l'app).
- Link: «Per chi fa l'ingegnere» apre `Muretto.html#muretto&t=<codice>`. I link vecchi `#muretto&t=` vengono portati lì
  da `index.html` e dall'app aperta sul web (`ui37.js`); con il bridge (localhost) l'app resta quella completa.
- Chi guida usa sempre l'app completa dal bridge, Muretto compreso (anche su un secondo schermo).
- Pubblicazione: `release.sh` mette `Muretto.html` in `release/<versione>/` e nella radice; non è in `version.json`
  (il bridge non la usa). `tools/check_release.py` controlla che sia della stessa versione e costruita dagli stessi sorgenti.
- Prova: `node tools/smoke_muretto.js <url-bridge> app/muretto-test.html` (anche nel controllo automatico): la pagina è
  servita dal test all'indirizzo del bridge in modalità demo, così legge gli stessi dati live; 1600 e 390 px.
- Per togliere o aggiungere file a `MURETTO`: dopo la modifica servono `smoke_muretto.js` senza errori e la pagina che
  mostra tutte le schede. Un file che un altro usa già al caricamento (es. `charts.js` per la mappa live) va tenuto.

## Animazione di apertura (dopo la 2.26)
- `app/intro.js` (dopo ui47.js nell'app, dopo ui41.js nel Muretto): la prima apertura del giorno il tracciato dell'ultima
  sessione si disegna in arancione sul carbonio, sotto compaiono logo e nome («Muretto» sulla pagina Muretto), poi
  l'intro sfuma con una leggera sfocatura e si vede l'app, già pronta sotto. Circa 1,2 s; clic, tasto o rotella la saltano.
- Non compare con «riduci movimento», nelle pagine overlay (#ov, #tv), in una scheda aperta in secondo piano, o una
  seconda volta nello stesso giorno (`intro:day`). Il tracciato è salvato in `intro:trk` quando ui47 ne disegna uno di
  una sessione vera; altrimenti un circuito di esempio (sempre sulla pagina Muretto, che ha un altro indirizzo).
- Movimento: tratto della linea 900 ms `cubic-bezier(0.77,0,0.175,1)`, nome e uscita con `cubic-bezier(0.23,1,0.32,1)`.

## Replay in Telemetria (dopo la 2.26.1)
- `app/replay.js` (subito dopo ui35.js): barra del replay sopra la mappa, pannello «Replay» con A e B affiancati, settori.
  ui35.js costruisce la pagina e chiama `twBarHTML`, `twBarBind`, `twCockpitHTML`, `twCockpitBind`; `twCursor` aggiorna
  mappa, grafici, barra e pannello. Il pannello è costruito una volta e poi aggiornato (testi, `scaleY`, `rotate`), così
  regge i 60 fotogrammi al secondo del replay.
- Barra: inizio giro, play/pausa (anche la barra spaziatrice, pure con il focus su un comando del replay), tempo di A,
  cursore con i segni dei settori, velocità 0,5–8× (`tw:spd`), ruota, tutta la pista, schermo intero (su `.twmain`,
  mappa e pannello; dove il browser non lo permette usa la classe `.twfs`, Esc per uscire). A fine giro si ferma.
  La mappa lascia libera in basso l'altezza della barra (`TW_BARH`); la scala è in alto a sinistra.
- Pannello di destra: schede «Replay» e «Dettagli al cursore» (`tw:side`; i dettagli sono le gomme e la tabella di prima).
  Replay: Δ A − B al cursore e nel settore, distacco in pista in metri (dove era B nello stesso istante), settori S1–S3 e
  giro (tempi del gioco quando ci sono, come sui pulsanti dei giri, altrimenti dalla griglia di 1 m), il settore corrente
  evidenziato. Per A e B: velocità, giri, marcia, gas e freno, volante, gomme (centro °C, pressione kPa, battistrada %),
  carburante e batteria.
- «Stesso punto / Stesso istante» (`tw:sync`): B letto nello stesso punto della pista o dove era nello stesso istante del
  giro; vale per il pannello e per il segno di B sulla mappa (con l'anello). La tabella dei dettagli resta allo stesso punto.
- Volante: `Steering Wheel Position` in gradi se c'è, altrimenti `Steering` (% della sterzata, disegnato su 540°).
- Prova: la parte «replay» di `tools/smoke_desktop.js` (play, pausa, fine giro, sincronia, settore corrente, spazio,
  schede) a 1366 e 1920 px; `smoke.js` controlla il telefono senza scorrimento orizzontale.

## Attese e caricamento (dopo la 2.27.0)
- Regola: feedback solo per le attese vere e solo se durano (niente sotto 100 ms), sul comando che le ha avviate; mai una
  rotellina a tutta pagina sopra i contenuti. Leggere un .ld blocca la pagina: quello che si muove è solo `transform` o
  `opacity` (il browser lo anima da solo anche con la pagina occupata) e il feedback va a schermo prima del lavoro pesante.
- `app/early.html` (prima dello stile grande con i font): pagina scura dal primo fotogramma, niente lampo bianco; le
  pagine overlay di OBS (#ov, #tv) prendono subito la classe `ovmode`, quindi sono trasparenti dal primo fotogramma.
- Schermata di avvio `#boot` (in cima a body.html, stili in `app/wait.css`): copre la pagina mentre lo script costruisce
  l'interfaccia e `boot()` (ui2.js) riapre le sessioni salvate, così non si vedono più la vecchia interfaccia a metà né
  la pagina iniziale con «File 0». Stessa pista e stessa posizione dell'apertura del giorno (`intro:trk`). Il testo
  «Apro le sessioni salvate · 2 di 4» compare solo dopo 400 ms; la linea arancione avanza di una sessione alla volta
  (`bootStep`, senza transizione: si fermerebbe a metà durante la lettura). Sparisce con `bootEnd` anche se l'avvio
  fallisce; se lo script non parte va via 3 s dopo il caricamento, se un passo non arriva dopo 15 s. Mai sugli overlay.
  Tra un file e l'altro la pagina si ridisegna (`nextPaint`, solo dopo un file lungo; in una scheda nascosta mai).
  `--carbon` ora è su `:root` (grafite.css) perché la schermata lo usa prima che la palette sia impostata.
- L'apertura del giorno va prima: la lettura delle sessioni aspetta `INTRO_GONE` (intro.js, al massimo ~1,3 s una volta
  al giorno, si salta con clic o tasto). In parallelo il disegno della linea si fermava a metà finché non finiva la lettura.
- `app/wait.js` (subito dopo core.js, in entrambe le pagine): `spinHTML()` (la rotellina, con la fase presa dall'orologio:
  ridisegnata ogni secondo continua a girare), `busyOn` / `withBusy` (dopo 100 ms la rotellina prende il posto
  dell'etichetta, il pulsante tiene la stessa larghezza, un secondo clic non fa niente), `waitLine` (testo d'attesa
  accanto al comando), `nextPaint`. `.spin` è uno solo, in wait.css; con «riduci movimento» pulsa invece di girare.
- Dove: «Apri» in Telemetrie nel PC; «Apri analisi» e «Apri l'ultima» in Libreria; riferimento dal PC come giro B in
  Telemetria («Apro il riferimento…» al posto dei giri B); pill e «Stato del Muretto» mentre si collega (tipo `wait`,
  «Collego…» invece di «il bridge non risponde» in rosso); etichetta del bridge in alto (collegato / collego / non
  risponde, controllata ogni secondo, ridisegnata solo quando cambia); aggiornamento («Riapro l'app con la nuova
  versione…» mentre il bridge si riavvia, prima diceva già «Aggiornato»).
- G-G in Telemetria: se la tela non ha misura (overlay OBS aperto con l'ultima scheda su Telemetria) non disegna più
  (prima un errore per raggio negativo).
- Prova: `tools/smoke_desktop.js` (schermata sparita, pulsante occupato con stessa larghezza, stato «collego»,
  overlay #ov senza schermata e con `ovmode` dal primo istante).

## Postazione di lavoro (dalla 2.28)
- Grafica (dalla 3.3 nero e oro, vedi in fondo): token in `app/grafite.css`, impaginazione in `app/workstation.css`
  (menu laterale fisso e riducibile, barra in alto sottile con auto · pista · sessione, schermo intero, larghezza minima 1024 px).
  Le interfacce per telefono sono state tolte; il Muretto web resta per gli ingegneri su PC.
- Menu in 8 sezioni (`PRO_SEC` in `app/ui41.js`): Dashboard, Telemetria, Driver Coach, Race Engineer, Setup Builder, Muretto,
  Sessioni e progressi, Libreria e BOP.
- **Delta unico in tutta l'app**: A = riferimento (argento tratteggiato), B = giro personale (oro), Delta = B − A,
  positivo = B perde. Internamente in Telemetria `TW.SA`/`gA` è ancora il giro personale (B) e `TW.SB`/`gB` il riferimento (A).
- Calcoli centralizzati: `app/engine.js` (curve in 9 fasi, rettilinei, passo/ideale/potenziale, sotto e sovrasterzo per fase,
  modifiche e profilo pilota), `app/strat.js` (strategia endurance, rivali, traffico, piloti, decisioni). Affidabilità solo da
  `chqReliability` (`app/chq.js`).
- Moduli nuovi senza funzioni avvolte: `app/teleng.js` (Telemetria › «Dove nasce il distacco»), `app/engdiag.js`
  (Race Engineer › «Bilanciamento per fase», chiamato da `ui44.js`), `app/muops.js` (Muretto › «Postazione», chiamato da `renderLive`).
- Test: `node tools/test_analysis.js` (115 controlli), `tools/smoke.js` (1366×768, 1920×1080, 2560×1440, 3440×1440, nessuno
  scorrimento orizzontale), `tools/smoke_desktop.js`, `tools/smoke_muretto.js` (la Postazione sta nella finestra senza scorrere).

## Nuova veste grafica e logo ufficiale (dalla 2.29)
- **Logo** (quello di oggi è nella sezione «Nero e oro»): classe `.delogo` (`app/workstation.css`), usata
  nella barra in alto, nella schermata di avvio (`body.html`) e nell'apertura (`intro.js`); icona della scheda in `LOGO_SVG`
  (`ui15.js`); icone del programma `bridge/app.ico`, `bridge/icon192.png`, `bridge/icon512.png` rigenerate dall'immagine ufficiale.
- **Barra in alto** (`wsCtx` in `ui41.js`): in diretta mostra pista · sessione, auto, aria/asfalto, giro e tempo rimasto; con un
  file mostra auto · pista · sessione. «Dati simulati» compare solo quando il bridge gira con `-demo` (`/status` → `demo`).
- **Intestazione a fascia** (`deHero` in `ui41.js`, classi `.dhero` in `workstation.css`): blocco oro scuro,
  titolo grande in corsivo e colonne di valori. Usata da Muretto › Postazione (decisione), Telemetria (delta B − A) e
  Race Engineer (analisi stint). Pannelli con angoli 10 px e titoli in grassetto (`grafite.css`).
- **Muretto › Postazione** (`muops.js`): classifica, mappa con davanti/dietro e andamento, Autonomia + Gomme (auto vista
  dall'alto, `carTopSVG` di `ui50.js`, ora incluso anche nella pagina Muretto), piani di sosta a schede. Sotto i 1600 px
  di larghezza Rivali, Eventi e Piloti stanno in schede accanto alla Classifica; sopra stanno tutti a vista. Le colonne
  predefinite della classifica sono le più numerose che entrano nel blocco (`OPS_COLS_DROP`, `OPS_COLS_MINW`).
- **Telemetria**: pannello laterale «Dove perdi tempo» (`twLoss` in `teleng.js`, preferenza `tw:side`), con le 3 curve che
  costano di più, la fase misurata e il collegamento alla diagnosi del Race Engineer.
- **Race Engineer**: lista delle priorità a sinistra e scheda di dettaglio a destra (`engdiag.js`, scelta salvata in `eng:sel`),
  con «Vedi tracce» (apre la curva in Telemetria) e «Pianifica prova» (prepara una copia del setup, solo se il verdetto non è guida).
- Test aggiornato: `tools/smoke_muretto.js` controlla Rivali/Eventi/Piloti anche quando sono in schede.

## Intelligenza dell'app (dalla 2.30)
- **Strategia** (`strat.js`, test sezioni 25–27 di `tools/test_analysis.js`):
  - `stPlan(c,st,{n,s,k,at,fixed})`: consumo per giro `cfl(j)` (SC/FCY, bagnato, parte del giro in corso già fatta),
    fattibilità sul consumo cumulato, stint distribuiti con controllo di copertura; `at` (sosta forzata) non si sposta mai;
    `fixed` = soste scelte a mano (giri da adesso), con il messaggio di dove l'autonomia non basta.
  - `stRange` (VE allo 0% = 0 giri), `stScBox` (box sotto SC solo se utile), `stPlanCheck` (piano che non serve più / in
    ritardo), `stApproach` + `stLapsTxt` (auto in arrivo dalla distanza in pista), `stDecide` (bandiera raggiungibile).
  - `stCorrPace(laps,{fk})`: passo corretto per benzina (impostazione `fuelK`) e degrado (pendenza dentro gli stint, valida
    solo se ≥ 2 errori standard). Benzina e gomme si muovono insieme in uno stint: l'effetto benzina non è misurabile.
  - `stUndercut`, `stPosAfter`, `stDriveCheck`. Nuove impostazioni `fuelK`, `warm`, `scAuto` in `ST_DEF`/`ST_SET_L`.
- **Muretto** (`muops.js`): `opsAlts` (alternative condivise da Postazione e Strategia), `opsCorr` (giri puliti con benzina a
  inizio giro e giri sulle gomme), `opsCfgLive` (SC/FCY e pioggia viste in diretta), `lvPlanPanel` (pannello «Piano sosta per
  sosta» in Strategia, soste a mano in `st:man`, piano manuale con id `man`). `lvUndercut` (`ui18.js`) usa `stUndercut`.
- **Mappa della Postazione** (`ui12.js`): `LIVE.line` a passi di 10 m di distanza sul giro (`live:line:<pista>`), punti
  interpolati solo dove non c'è un punto misurato; `liveLine` disegna i soli punti misurati con mediana e media a 5.
- **Race Engineer** (`engine.js`, `engdiag.js`): `enPickLaps` (solo giri validi), `enVerdict` (regola del verdetto «setup»,
  `EN_SETUP_N`=5), `enTestNew/enTestFor/enTestCheck` (Programma prove in `eng:tests`), riquadro `eng:focus` da Telemetria.
  `enHandLap` restituisce anche `tr.os`/`tr.us` campione per campione; la mappa della Telemetria (`ui35.js`, modalità `bal`)
  colora ogni fase di curva con la mediana della fase.
- **Debrief** (`ui23.js`): setup dai verdetti di `enHandling`, le voci del medico solo con ≥ 5 giri; `setupWeak` = da confermare.
- Test: `test_analysis.js` 153 controlli; `smoke_desktop.js` controlla «Apri diagnosi» sulla seconda curva e la modalità
  Bilanciamento; `smoke_muretto.js` il piano sosta per sosta e le soste a mano.

## Telemetria LMU .duckdb (dalla 2.31)
- `app/duck.js` viene subito dopo `chq.js`, solo nella build principale: il Muretto non apre telemetrie.
- `parseDuck(buf)` è asincrona:
  - carica duckdb-wasm (`duckDb()`, una volta sola) dal programma (`/duckdb/1.32.0/…`, `bridge/duckdb.go`: scaricato una volta, impronta SHA-256
    controllata, poi sul PC), o dal CDN jsDelivr sulla pagina web; `tools/duckdb-lib.sh` rifà il modulo quando si cambia versione;
  - `window.DUCK_CDN` sostituisce l'indirizzo: i test servono gli stessi file in locale;
  - legge `channelsList`, `eventsList`, `metadata` e tutte le tabelle;
  - poi chiama `duckBuild()`.
- `duckBuild({meta, chans, events})` è puro calcolo e restituisce `{meta, ch}` come `parseLD`, quindi `buildSession()` non
  cambia. Usa `chqPrepare` per unità e conversioni, così «Qualità telemetria» mostra il nome originale come alias.
- `addFile` (`ui1.js`) riconosce `.duckdb` e `.duckdb.gz`.
- Bridge: `isLd()` comprende `.duckdb`; `duckMeta()` legge pista e ora dal nome del file.

## Cartelle del gioco nella Libreria (dalla 2.32)
- `/ldlib` elenca due cartelle: `UserData\Telemetry` (percorsi così come sono) e `<gioco>\LOG` (percorsi che iniziano con
  `LOG:/`; i due punti non possono stare in un nome di Windows, quindi non si confondono). `/ldlib/file` serve i file di entrambe.
- `/reslib` e `/reslib/file` (`bridge/reslib.go`): risultati di `UserData\Log\Results`, con pista, ora e sessioni letti dai primi 64 KB.
- App: `resList`, `resAttach` e la regola delle 12 ore in `ldSync` sono in `ui40.js`; l'elenco «3. Risultati» e `libOpenRes` in `ui48.js`.
- BOP: `python3 tools/bop_pdf.py <PDF di LMU>` rigenera `app/bop_data.js` (versione nuova + precedente). Una pista nuova va aggiunta
  anche a `BOP_TRK` (`ui34.js`) e `LIB_TRACKS` (`ui26.js`); la 1.5.0.2 ha aggiunto Indianapolis e Watkins Glen.

## Analisi curva, fonti unite e Muretto a dock (dalla 2.33)
- File nuovi:
  - `app/srcmatch.js` (dopo `duck.js`): `srcOf`, `srcSet`, `srcCands`, `geoAlign`, `lapsOnce`;
  - `app/lab.js` (prima di `ui2.js`, **solo** nella build principale, non nel Muretto web):
    `RENDER.lab`, `labData`, `labTestCheck`, `labSvmPlan`, `labLcSave`.
- Chiavi locali:
  - Analisi curva: `lab:focus`, `lab:cp:<pista>` (curve e note), `lab:lbl:<pista>`, `lab:cus`;
  - frenate e consumo a gas pieno per il Muretto: `lc:<pista>`;
  - Muretto: `ops:prof`, `ops:lay:<profilo>` (celle `{p:[pannelli],a,w,h}` su 12×6), `ops:lock`, `ops:trfh`,
    `ops:stsel`, `ops:cut:<pista>` (confini dei settori appresi);
  - `ops:tab` (prima della 2.33) resta e apre la stessa scheda nel profilo Race Engineer.
- Funzioni di strategia pure in `strat.js`, provate nella sezione 32 dei test:
  - `stProf`/`stPos` (passo per settore), `stTraffic`, `stStopOptions`, `stResources`, `stLiftCoast`;
  - nuova impostazione `tyre2Time`.
- `liveMapPaint(cv,sc,ours,{over})`: `over(ctx,T,LN)` disegna sopra la mappa con la stessa proiezione
  (rientro, incontri del traffico).
- Muretto (`muops.js`):
  - i pannelli hanno `data-pid`; `opsApply` li dispone in celle da `OPS_DEF` o dal profilo salvato;
  - `#opTool` (profilo, pannelli, blocca, ripristina) sta nella seconda riga dell'intestazione;
  - l'attributo di blocco è `data-dlock`, perché `data-lock` è dei piani di sosta.

## Vetture 3D (dalla 3.0)
- Due viste usano lo stesso disegno (`p3Render`): Confronto curve › Vettura 3D (`app/garage.js`) e Analisi tecnica › Piattaforma e aero.
- `app/cars/{f499,p992,proto}.b64` sono gli asset pronti, creati da `modelli/build.py` (vedi `modelli/README.md`). `build.sh` li mette
  nella pagina come testo inerte `<script type="text/plain" id="car-…">`, solo nella build principale: il Muretto non li contiene.
- `app/car3d.js`: `cwAsset` legge **solo** l'auto richiesta, la prima volta che la vista si apre (`DecompressionStream`); `cwDraw` la disegna
  in 11 chiamate più il pavimento. I buffer si caricano una volta per contesto (`stage.cars`); assetto e temperature sono uniform.
- Colori: fino a `CW_MATS` (24) per vettura, uno per triangolo, senza immagini. Il numero di gara della 499P è geometria (`modelli/livrea.py`).
- Asset assente, rovinato o browser senza `DecompressionStream`: si usa il generatore di `app/coachwork.js` e la didascalia dice «disegno
  semplificato». Senza WebGL o senza le quattro altezze restano la tabella e il motivo.
- `cwDetect` sceglie il modello dai metadati della sessione. Nome ambiguo o altra auto: prototipo generico, con scelta a mano.
- **+X è la sinistra della vettura** (`FL` ha x > 0). Fino alla 2.33 il disegno era specchiato: i dati della ruota sinistra stavano a destra.
- Nelle viste piccole il canvas è disegnato fino a 2× e ridotto, entro `P3_PX` pixel; con WebGL software (`o.soft`) no.
- Prove: `node tools/test_coachwork.js` (asset, perni, lati, ingombri) e
  `node tools/smoke_vettura.js <url-bridge> <fixture.ld> [cartella-schermate]`, che stampa anche tempi, memoria e traffico verso la GPU.
  La fixture va creata con `python3 tools/make_fixture_ld.py f.ld --car "Ferrari 499P" --vary`.
- Segni e unità: `twFmt`, `twSg` (con segno) e `twTm` (tempi) in `app/ui35.js`. Corallo e verde solo per il segno di Δ B−A.

## Libreria, fonti e setup usato in pista (dalla 3.2)
- **Niente si apre da solo**: `ldSync` (`ui40.js`) aggiorna solo l'elenco. L'anteprima viene dalle liste del bridge, senza aprire i file:
  `/ldlib` aggiunge giri e miglior tempo dal `.ldx` accanto al `.ld` (`bridge/ldx.go`), `/reslib` i giri del pilota dai risultati XML, e
  `app/runinfo.js` li mette insieme per uscita. I file si aprono solo con `archiveLoad` (`app/archive.js`).
- **Valori di setup nei file del gioco: non usarli.** I valori scritti nel `.ldx` e il `.svm` che LMU mette accanto a ogni `.ld` sono sempre gli
  stessi, qualunque auto e assetto. Il setup di un'uscita viene solo dal diario o dalla scelta del pilota.
- **Diario dei setup** (`bridge/setuplog.go`, `GET /setuplog`, file `lmu_setups.json` accanto al bridge): mentre il gioco è aperto legge in sola
  lettura `localhost:6397/rest/garage/…` e annota nome e valori. Benzina, energia, mescola e usura non contano come modifica.
- `app/suused.js`: `SU_GAME` lega le chiavi del `.svm` ai nomi del gioco; `suUsedDiff` confronta file e valori usati, `suTrack` riassume cosa
  ha fatto ogni ruota nel giro migliore, `suSheetDraw` disegna tutti i valori con la ricerca.
- `app/channels.js` è l'elenco unico dei segnali (nome italiano, unità, gruppo, file di provenienza) per MoTeC e DuckDB; `app/teledata.js` lo usa in
  Telemetria («+ Canali» e «Tutti i dati»). Un segnale nuovo si aggiunge lì.
- `TyresTemp*` dei DuckDB è lo **strato di gomma**, non la superficie: nella stessa uscita la superficie del MoTeC è 6–8 °C più fredda.
- Riferimenti: `shopOfFile` riconosce i negozi dal nome; `archiveRefFor` sceglie il riferimento A della stessa pista e
  auto. MoTeC e DuckDB dello stesso giro si uniscono anche se il MoTeC è tagliato (`cut` in `srcmatch.js`: un solo giro in comune, l'orologio non conta).
- **Auto dall'alto**: `app/cartop.js` è generato da `node tools/render_alto.js http://localhost:8790/` (vedi `modelli/README.md`) ed è l'unico
  disegno di un'auto anche nel Muretto web: deve restare sotto i 130 KB (`test_coachwork.js`). In `ui50.js`: `carTopModel`, `carTopG`, `carTopSVG`.
- `cwShape` (`coachwork.js`): una LMGT3 senza modello proprio usa la sagoma GT3, non il prototipo.
- Prove: `node tools/test_channels.js`. I test nel browser vanno fatti con un bridge che **non** vede la cartella vera del gioco
  (`lmu_userdata.txt` accanto all'exe con una cartella UserData vuota), altrimenti in Libreria compaiono le sessioni del PC.

## Nero e oro: grafica unica, logo, menu e finestre (dalla 3.3)
- **Una sola tavolozza**: i valori stanno nella prima regola di `app/grafite.css`; il disegno di oggi (cornice, menu, finestre, fasce, apertura,
  Modalità gara) in `app/oro.css`, caricato per ultimo. Il suo selettore `:root[data-look="pro"][data-pal="grafite"][data-skin]` vince su tutte
  le regole più vecchie: una modifica dell'aspetto va fatta lì. `data-colour` e la scelta delle tinte non esistono più.
- **Significato dei colori**: oro = giro analizzato (B), la nostra auto, ciò che è scelto; argento tratteggiato = riferimento (A); viola e verde solo
  tempi e settori; giallo e rosso solo avvisi e valori peggiori. Grigi caldi, mai bluastri. Su fondo oro il testo è scuro (`#17140f`).
- **Testi**: niente frasi tutte in maiuscolo, nemmeno nelle decisioni del Muretto.
- **Logo** (`app/logo.js`, caricato prima di `body.html`): `deLogo(tipo, colore)` con `mono`, `word`, `bar`, `full` e `tile`; `deMarks()` lo mette nelle
  variabili `--de-mark`, `--de-bar`, `--de-full` usate da `.delogo`, `.delogo.bar` e `.delogo.full`. I tracciati sono quelli dei file originali.
- **Icona di Windows**: `bridge/app.ico` + `bridge/app.rc` → `tools/winres.py`. Riscrive byte per byte lo stesso file di llvm-windres
  (`python3 tools/winres.py --check bridge/app.rc bridge/rsrc_windows_amd64.syso`).
- **Menu** (`ui41.js`): `PRO_ICONS` (la parte piena ha classe `f`), `nvInk()` il segno che scorre, `nvCard()` la scheda della sessione aperta
  (pista, auto, miglior giro). La scheda sparisce sotto 800 px di altezza, il menu si riduce sotto 1180 px di larghezza.
- **Finestre** (`ui10.js`): `openModal(id)` e `closeModal(m)` danno a tutte testata, ✕, Esc, clic fuori e ritorno del fuoco.
- **Modalità gara**: `opsRace()` (`muops.js`) ricopia in grande quello che la Postazione ha già disegnato; `raceMode` passa da sola alla Postazione.
- **Canali sempre a zero** (`CHQ_ZERO` in `chq.js`): nelle LMGT3 il gioco scrive zero per tutta la sessione in carico, grip e forze delle gomme, coppia
  motore, batteria e motore elettrico. Diventano mancanti. Carburante fermo e usura a zero restano veri (consumi disattivati).
- **Usura gomme nel MoTeC**: è già in percentuale (0 → 8,8) e può essere consumo o vita residua: decide il verso nei giri, non il valore.
- **Cartella del gioco**: si legge solo con `udDir()` (`bridge/svmsave.go`). Il gioco la scrive con la barra finale, e senza `filepath.Clean` la LOG
  dei MoTeC veniva cercata in `UserData\LOG` (`userdata_test.go`). Dopo una pubblicazione guardare anche il bridge vero, non solo quello di prova.

## Eventi, cause, tratti, linea ideale, Muretto (dalla 3.4)
- **Eventi** (`app/events.js`, solo calcoli; disegno in `app/evview.js`): bloccaggi, pattinamenti, sbandate, TC, ABS, senza pedali, lift-and-coast.
  È l'unica definizione di tutta l'app: Coach, Race Engineer e grafici leggono da lì. Il segnale del gioco vince; senza, si usa lo slittamento della ruota.
- **Numeri di curva**: `trackApexes` (`core.js`) trova i punti lenti presenti in almeno metà dei giri buoni. `detectCorners(g)` usa sempre quelli;
  `detectCorners(g,true)` guarda solo il giro dato.
- **Cause** (`app/cause.js`, `app/engdiag.js`): problema per fase (ingresso, centro, uscita) e velocità della curva, cause ordinate con il dato che le conferma
  o le esclude. La regola del differenziale sta solo qui.
- **Tratti** (`app/sections.js`, `app/secview.js`): curva = dalla frenata al gas pieno. La somma dei tratti è il tempo sul giro.
- **Posizione** (`geoFuse` in `srcmatch.js`): la longitudine del `.ld` va a scatti di circa 1,3 m. Il GPS si unisce alla curvatura presa da G laterale e velocità;
  se le due non vanno d'accordo (scarto oltre 1,6 m) resta il solo GPS.
- **Linea ideale** (`app/line.js`, disegno in `app/lineview.js`): pista dai canali `Path Lateral` e `Track Edge`, nodi ogni 4 m, limiti = bordi oppure il punto più
  largo mai usato (con sei giri il più largo non conta). Il grip, il motore e i freni si misurano dai giri della sessione (`lnGrip`), poi `lnTune` sposta la
  linea finché il tempo scende. Il confronto è sempre modello contro modello; l'errore contro il giro vero è scritto sul riquadro e sopra il 3% l'app avvisa.
  Il file non ha la quota: la pista è piana.
- **Muretto** (`app/muend.js`, conti in `strat.js`): `stFlag` (margine in secondi verso un giro in più o in meno), `stFlagNeeds`, `stStopsLeft`, `stTyreLife`, `stStints`.
  I pannelli sono `fin`, `dur` e `gir`. Chi ha una disposizione propria li trova tra i pannelli nascosti.
- **Freni**: nei DuckDB veri il disco perde circa 0,002 mm a giro, quindi nessuna previsione di durata. Il valore che il gioco dà per la sosta ha un'unità
  non verificata.

## Accesso al bridge, copie di sicurezza, giri A e B, numeri (dalla 3.4.1)
- **`bridge/guard.go`** avvolge tutti gli indirizzi: accetta solo l'Host locale e la propria origine; ogni richiesta che non è GET deve essere
  `application/json`. Un indirizzo nuovo va registrato in `routes()`, così passa di lì.
- **`bridge/backup.go`** + `app/backup.js`: l'app manda una copia dei dati salvati (`pitwall:*`, senza telemetrie) in `%LOCALAPPDATA%\DataEngineer\backup`,
  poco dopo ogni modifica. Per ogni browser restano le ultime 5 e l'ultima di ognuno degli ultimi 14 giorni. Con `-demo` non si salva niente.
- `LS.set` e `IDB.put` (`ui1.js`) avvisano con `saveFail` quando il salvataggio non riesce; `LS.n` conta le modifiche.
- **`lapPair(S, giro?)`** (`core.js`) è l'unica regola per i due giri: A = riferimento, il migliore; B = giro da analizzare. In Telemetria i nomi
  interni restano invertiti (`TW.a` = giro da analizzare, mostrato come B; `TW.b` = riferimento, mostrato come A): si passa da `twPair`.
- **`numIt(v, decimali)`** (`core.js`) scrive i numeri a schermo: virgola e segno meno vero. `fx`, `fsign`, `fmtLap` la usano. Per SVG, stili e
  campi numerici resta `toFixed`.
- **DuckDB**: `DUCK_FIX` (`duck.js`) porta `G Force Long` alla convenzione del MoTeC (+ in frenata).


## 3.5.0: unione delle fonti e avvio

- **Abbinamento** (`srcMatch` in `srcmatch.js`): gli orologi e i giri con lo stesso tempo dicono dove cercare; decide lo scarto medio di velocità su tutta
  l'uscita (sotto 0,3 km/h; stessa uscita ≤ 0,055, uscite diverse ≥ 0,67 su file veri), poi freno, sterzo e deriva. I giri completi non servono.
  `r.fit` = i segnali sono stati confrontati (abilita «Abbina a mano»), `r.tm` = istante a cui vale `r.off`.
- **Fonte migliore** (`SRC_BEST`, `srcJoin`): questi canali vengono dal DuckDB anche se il MoTeC li ha; `P.src.own` tiene gli originali, `P.src.dead` quelli
  fermi nel MoTeC, `P.src.laps` i tempi propri: `srcUnjoin` rimette tutto com'era. Per leggere il canale di un file solo: `srcOwn(S,nome)`.
- **Longitudine** (`srcGeo`): il DuckDB la scrive al millimetre con un'altra origine; una retta la porta sulla scala del MoTeC. Oltre 4 m di residuo non si unisce.
- **Posizione del MoTeC** (`srcUnhold` in `core.js`): 5 valori al secondo ripetuti; si uniscono con una retta, senza ritardo.
- **Giri non validi** (`l.noGame`): dopo il traguardo il gioco scrive −1 (MoTeC) o 0 (DuckDB) se il giro non conta. 158 uscite con XML: 253 giri, nessuna eccezione.
- **Avvio** (`savedPlan` in `ui1.js`, `boot`/`bootRest` in `ui2.js`): prima la sessione in uso, poi le altre una alla volta; oltre `SAVED_OPEN` telemetrie restano
  chiuse, con i dati per la Libreria in `files:meta`. `chqMoves` evita di leggere per intero i canali vivi.
- **Banco di prova** sui file veri, solo in locale: `python3 tools/banco_unione.py` (una decina di secondi, stampa solo numeri).

## 3.6.0: grafica

- **Una base sola** (`app/base.css`, primo foglio): misure `--t1`…`--t7`, angoli `--r1/2/3`, caratteri `--f-body/--f-mono`, colori. Negli altri file si usano
  solo questi nomi: niente misure, colori o caratteri scritti a mano (eccezioni: `#raceMode` e la regia, che si leggono da lontano).
- **Testata** (`app/head.js`, `app/head.css`): ogni pagina ha `#pgHead` con titolo, contesto e una risposta. La risposta di una pagina è in `PG_ANS[id](S)` e torna
  `{k:'ok|warn|bad|info', t, s, b:[testo, azione]}`; quella senza sessione è in `PG_NONE[id]`. Una pagina nuova del menu vuole tutte e due.
- **Un pulsante oro per pagina**: quello della risposta. Gli altri `.btn.primary` della pagina diventano contornati da soli (`head.css`).
- **Schede della Telemetria** (`app/teledeck.js`): `TW_DECK` elenca i pannelli sotto i grafici, la scheda aperta è in `tw:deck`. Un pannello nuovo si aggiunge lì.
- **Attributi su `<html>`**: `data-open` (c'è una sessione), `data-none` (pagina senza sessione: si vede solo la testata), `data-nosu` (nessun setup).
- **Muretto**: quello che è già nella barra in alto porta la classe `d1` (sempre) o `d2` (solo schermi larghi) e non si ripete sotto.
- **Prova**: `node tools/smoke_grafica.js <url-bridge> <fixture.ld> app/muretto-test.html` (una ventina di secondi) su 58 schermate a 1920×1080 e 1366×768:
  misure e caratteri della scala, testi tagliati, contrasto ≥ 4,5, un solo pulsante oro. `--misura` stampa i numeri, `--pagina=coach` i dettagli di una pagina.
## 3.7.0: taratura sui file veri

- **Sotto e sovrasterzo** (`app/engine.js`): `enAxle(g)` dà l'angolo di deriva davanti meno dietro metro per metro, dai canali `Lat/Long Ground Vel <ruota>`.
  Ogni fase di curva si confronta con il suo normale: `EN_BAL` (valori tipici per classe, fase e velocità, mediane di 365 uscite vere) oppure, da 8 uscite in su,
  le altre uscite della stessa auto (`cal:bal`, scritto da `enRecord` dopo l'apertura, letto da `enBase`). Soglia: due volte la dispersione, mai meno di 0,5°.
  Senza quei canali restano gli indici di prima (`unit:'pct'`), con lo sterzo corretto per la velocità (`enSteerFit`).
- **Non usare lo sterzo per confrontare curve lente e veloci**: la quantità di sterzo che serve cresce con la velocità su ogni auto. Su 148 uscite vere l'indice
  vecchio diceva «sottosterzo nelle veloci» 123 volte, gli angoli 3. `balSpeed` usa `B.speedDev`, e senza angoli non risponde.
- **`Grip Fract` è l'aderenza che resta**, non quella usata: circa 97% in rettilineo, 5% oltre 5° di deriva. In `balance()` `front/rear` sono 100 − il canale.
- **Auto e classe del MoTeC**: LMU le scrive nel blocco del veicolo (evento → pista → veicolo), non nel campo «auto» dell'intestazione. `parseLD` e il bridge
  (`ldVehicle`) le leggono in `meta.cls`, `meta.veh` e `meta.carTwin`; `meta.car` resta com'è nel file perché fa parte della chiave della sessione.
- **Benzina e gomme** (`app/calib.js`, nelle due pagine): `/ldlaps` del bridge (`bridge/ldlaps.go`) legge da ogni `.ld` solo giro, tempo, benzina e usura (774 file
  in un secondo). `calFit` misura con minimi quadrati, un livello per uscita, e accetta un valore solo se resta quello ripescando le uscite a caso (`calBoot`).
  Togliere un'uscita alla volta non bastava: dava per misurato un valore che metà dei dati smentiva. Nell'archivio usato per la prova la benzina non si separa
  mai dalle gomme, quindi vale il tipico `CAL_FUEL` × tempo sul giro; il degrado si misura su 4 coppie auto e pista.
- **Muretto**: `opsCfg()` prende `fuelK` e `deg` dall'archivio finché non li scrive l'ingegnere (`own` in `st:cfg`). `degSrc` dice da dove arriva: `s` o `a`.

## 3.8.0: distacco dal vivo, ingegnere IA, tempi veri

- **Distacco dal vivo** (`app/dlive.js`, nelle due pagine): `dlAdd` riceve ogni messaggio dell'auto (da `ui12.js`) e tiene il tempo ogni 10 metri. Il riferimento
  (`DLV.ref`: `ses`, `pb`, `last`) è sempre un giro intero e valido, con il tempo dato dal gioco. I record stanno in `dl:pb` (30, uno per auto e pista) e si
  aggiornano anche aprendo una telemetria. Un buco nei messaggi si interpola solo se è corto; un giro con un buco lungo non diventa riferimento.
- **Ingegnere IA**: la pagina (`app/ai.js`) prepara il testo, il bridge (`bridge/ai.go`) tiene la chiave e fa la domanda con l'SDK ufficiale. La pagina non può
  rileggere la chiave. `GET /ai` dice se è pronta, `POST /ai/key` la prova e la salva cifrata (`ai_windows.go`), `POST /ai/ask` risponde a righe JSON.
  Le regole del modello stanno in `aiRules`, nel bridge. Una domanda alla volta, 40 all'ora. Con `-demo` risponde un testo fisso: niente rete e niente spesa.
  - Ogni testo passa da `aiAnon`, che toglie i nomi dei piloti. Un riquadro nuovo usa `runAI` e si aggiunge alla lista in `aiPanels`.
  - Modello `claude-opus-5-6`: vuole la conservazione dei dati a 30 giorni sull'account. `fallbacks` è acceso: una domanda rifiutata passa a un altro modello.
  - SDK alla versione 1: la 2 chiede Go 1.25, e qui si compila con Go 1.24.
- **Tempi veri** (`app/realt.js`): legge la tabella «Analysis» dei siti dei tempi ufficiali. Giri puliti: niente gialle, safety car, soste, uscite dai box e primo
  giro; poi via i valori isolati (1,5 volte la distanza tra i quartili, da 8 giri). Il passo è la mediana. In `real` restano 12 gare con una riga per macchina,
  mai i nomi dei piloti. I settori si confrontano solo se prendono la stessa quota di giro, entro un punto percentuale.
- **Prova**: `node tools/smoke_vivo.js <url-bridge> <fixture.ld> app/muretto-test.html`; con `ONLY=gap`, `ai` o `real` una parte sola.

## 3.8.1: server della squadra, Muretto unito

- **Server** (`server/src/index.js`): copie tenute 48 ore (`KEEP`), poi una sveglia pulisce; stanza vuota = niente sul disco. Limiti per stanza, per collegamento
  (`RATE`) e per indirizzo (`JOIN` in `wrangler.toml`). Un bridge con 12 auto in pista manda circa 5 messaggi e 3,5 kB al secondo.
- **Nell'app**: «Server mio su Cloudflare» in Crea squadra. `relayAddr` accetta solo https (http solo su questo PC), `relayUp` legge `/health`. L'indirizzo sta nel
  codice squadra (`r`), quindi pagina e bridge dei compagni lo usano da soli. Non metterlo in `version.json`: varrebbe per tutti.
- **Prova grafica**: online misura a gara molto avanzata. Non giudica più il contrasto di un avviso mentre appare o svanisce, e scrive il motivo di un errore nelle note
  del controllo, leggibili senza accesso a GitHub.
- **Skill di Claude Code**: fuori dal repository (`.claude/` è ignorata).

## 3.9.0: l'archivio nel programma

- **Dove**: `%LOCALAPPDATA%\DataEngineer\archivio`, un file per voce col nome ricavato dalla chiave (Windows non distingue maiuscole e minuscole) e dentro `{"k","t","v"}`. Si
  scrive su un file a parte, `Sync`, poi si rinomina. Un file rovinato si mette da parte (`.bad`) e la voce torna dall'ultima copia.
- **Come arriva all'app**: il programma scrive tutto nella pagina al posto di `<!--DE_STORE-->` (`body.html`), quindi `LS.get` risponde subito come prima. Ogni modifica parte
  con `POST /store`, una richiesta alla volta. Usare sempre `LS` o `rawGet`/`rawSet`: mai `localStorage` diretto per le voci `pitwall:`.
- **Restano nel browser** (`DEPOT_HERE`): `files:meta`, `lib:auto`, `bk:id`. Descrivono i file tenuti in quel browser.
- **Altre finestre**: messaggio `store` su `/live` (solo pagine di questo PC, mai la squadra) con le voci cambiate, o solo `rev` se sono grandi: la pagina chiede `GET /store?rev=n`.
- **Due finestre insieme** (dalla 3.10.0): per le raccolte (`DEPOT_JOIN`) la pagina manda anche `base`, l'ultima modifica che conosceva. Se nel frattempo la voce è cambiata il
  programma non la salva e la rimanda (`late`): l'app unisce le due e riprova. Per le altre voci vale l'ultima scritta.
- **Programma chiuso**: le modifiche aspettano in `depot:wait:<pagina>` nel browser. Alla riapertura valgono solo se più nuove di quelle dell'archivio.
- **Senza archivio** (file aperto a mano, `Muretto.html`, `-demo` senza `-data`) tutto resta nel browser come prima.
- **Copie**: le fa il programma ogni 3 minuti se qualcosa è cambiato e quando si chiude, con le regole di `backup.go` e il nome `000000-…`.
- **`-data <cartella>`**: un'altra cartella per tutti i dati del programma. Va usata per ogni prova: senza, un programma di prova non demo scrive nei dati veri.

## 3.10.0: le telemetrie si leggono dal loro posto

- **Elenco**: voce `files:ref` dell'archivio, `{nome:{src,p,s,t,added}}`. `src:'ld'` = file nelle cartelle del gioco (`/ldlib/file`), `src:'files'` = tenuto dal programma in
  `%LOCALAPPDATA%\DataEngineer\file\` (`/files`, `bridge/files.go`). Tutte le finestre e tutti i browser vedono le stesse telemetrie.
- **`IDB`** (`ui1.js`) resta la porta unica: `put`, `get`, `names`, `del` passano dal programma per i `.ld` e `.duckdb`; `copies`, `copy`, `drop` guardano solo le copie nel
  browser. Setup e risultati restano nel browser come prima. Senza archivio non cambia niente.
- **`PUT /files`**: il programma confronta il contenuto (nome, peso, SHA-256) con le cartelle del gioco. Uguale: non tiene niente e risponde col percorso. Diverso, o
  `keep=1` (riferimenti ★): lo tiene. È l'unico indirizzo che accetta byte (`guard.go`).
- **Pulizia** (`teleTidy`): 20 secondi dopo l'avvio, una telemetria alla volta, mai durante una sessione dal vivo, in una sola finestra (`navigator.locks`). La copia nel browser
  si toglie solo dopo averla riletta dal PC e confrontata byte per byte.
- **Prove**: `tools/own_program.js` avvia un programma con cartelle sue; lo usano `smoke_archivio.js` e `smoke_file.js`.

## 4.0.0: grafica nuova e stili in quattro fogli

Questa sezione vale più delle precedenti: dove sopra si parla di `grafite.css`, `oro.css`, `pro.css`, `workstation.css`, `head.css`, `wait.css`, `data-look`,
`data-pal` o `data-skin`, quei file e quei nomi non esistono più.

- **Quattro fogli**, in quest'ordine in `build.sh`: `caratteri.css` (i font), `base.css` (la tavolozza e gli elementi senza classe), `componenti.css` (pannelli,
  tabelle, pulsanti, menu e barra), `pagine.css` (Telemetria, Panoramica, Muretto, Race Engineer).
- **Forza dei selettori**: in `base.css` e in quasi tutto `componenti.css` i selettori stanno in `:where(...)`, che vale zero: conta solo l'ordine nel file.
  Una regola normale (in fondo a `componenti.css` e in `pagine.css`) vince sempre: per cambiare qualcosa non serve mai `!important`.
- **Colori**: solo nomi della tavolozza. Le trasparenze si scrivono `color-mix(in srgb,var(--gold) 20%,transparent)`. La grafica TV ha i suoi nomi `--tv-…`.
- `node tools/test_stili.js` si ferma oltre 40 colori o 20 forzature, con un colore scritto a mano in `pagine.css` o con un nome mai definito.
- **Significato dell'oro**: la tua auto, il tuo giro e il pulsante principale della pagina. Una scelta attiva è bianca; pista e auto si scrivono una volta sola, in alto.
- **Pagina aperta**: `html[data-pnav]` (`live` nel Muretto). Per aprire i grafici da un'altra pagina si usa `teleGo()` in `ui41.js`: `proGo('tel')` riapre l'ultima scheda usata.
- **Controlli a posto**: `engOk(ok)` in `ui38.js` li mette in un riquadro chiuso; in vista restano solo i problemi.
- **Misure controllate da** `tools/smoke_grafica.js` a 1366, 1600 e 1920: grafici di Telemetria alti almeno 300 px nella prima schermata, al massimo 35 comandi in
  Telemetria e 45 nel Muretto (menu di lato escluso), curva peggiore uguale in Panoramica e Telemetria.
