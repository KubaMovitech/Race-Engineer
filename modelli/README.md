# Vetture 3D

Sorgenti delle tre carrozzerie della vista **Confronto curve → Vettura 3D**. Le forme sono scritte in Python e passano da
Blender per la decimazione, il file `.blend` e i GLB. Geometria originale: nessuna scansione, nessun CAD, nessun modello scaricato.
Non sono file ufficiali e non hanno loghi: la 499P porta i colori della 51, il numero di gara e le sigle di categoria, nessun marchio.

| File | Cosa contiene |
|---|---|
| `f499.py` | Ferrari 499P da gara (Hypercar, non Modificata), forme e livrea misurate su foto della 51 |
| `livrea.py` | numeri e scritte come geometria: lettere disegnate qui, ritagliate e calate sulla carrozzeria |
| `p992.py` | Porsche 911 GT3 R generazione 992 (non Cup, RS, RSR o 991) |
| `proto.py` | sagoma neutra per le auto non riconosciute |
| `carlib.py`, `common.py` | superfici, tagli dei pannelli, ruote, freni, occlusione, asset compatto |
| `export.py`, `preview.py` | GLB, scena Blender e anteprime |

## Rifare i modelli

Python 3.13. `bpy` è Blender come modulo, non serve installare il programma.

```bash
python -m venv venv && venv/bin/pip install -r modelli/requirements.txt
```

```bash
venv/bin/python modelli/build.py f499 --final --out modelli-pronti
```

Vale anche per `p992` e `proto`. Il comando scrive `app/cars/<auto>.b64` (l'asset dell'app) e, nella cartella indicata, il GLB e il
`.blend`. GLB e `.blend` non stanno nel repository. Per provare una forma: `--fast --shots tq,side` crea solo anteprime.
Poi `sh app/build.sh` e `node tools/test_coachwork.js`. La 499P richiede circa due minuti e mezzo.

Le modifiche fatte a mano nel `.blend` non arrivano nell'app da sole: la fonte è il codice Python.

## Nodi e assi

`Body`, `Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR` con il perno al centro del mozzo. Le pinze sono nodi a parte (`Brake_*`) e non
girano con la ruota. +Y in alto, +Z verso il muso, **+X a sinistra della vettura**. La posizione è quella reale, senza il rialzo di 45 mm
dei GLB dell'edizione Oro.

## Quote

| | 499P | 911 GT3 R (992) | Fonte |
|---|---|---|---|
| Lunghezza | 5100 mm | 4619 mm, senza appendici | LMU, dg-edge, stuttcars |
| Larghezza | 2000 mm | 2050 mm | LMU, dg-edge |
| Altezza | 1055 mm | stimata | dg-edge |
| Passo | 3150 mm | 2507 mm | fastestlaps / stuttcars |
| Pneumatici ant. | 29/71-18 | 30/68-18 | automotivemasterpieces / ultimatecarpage |
| Pneumatici post. | 34/71-18 | 31/71-18 | automotivemasterpieces / ultimatecarpage |

**499P**: contorni di parafanghi, abitacolo, presa sul tetto, pinna, ala, fari e banda gialla sono misurati per triangolazione su due fotografie;
coda, fondo e interno delle bocche sono a occhio.

**Stimate dalle immagini**: carreggiate (499P 1680/1630 mm, 911 1696/1704 mm), quote di cofano, tetto, parafanghi, cabina, luci, ala,
diffusore, specchi, cerchi e freni, posizione dei pannelli. Le immagini servono solo da riferimento e non sono nel repository.

**Misure del modello finito**: 499P 5087 × 2046 mm con gli specchi, 1,20 m alla pinna e 1,28 m alle luci sul tetto. 911 2048 mm di larghezza, 4637 mm la
carrozzeria e 4774 mm con l'ala. Le differenze vengono da antenne, ala e profili sporgenti.

Fonti: <https://lemansultimate.com/cars/ferrari-499p/>, <https://www.dg-edge.com/database/cars/499p-23/710>,
<https://fastestlaps.com/models/ferrari-499p>, <https://automotivemasterpieces.com/cars/AU-34685/technical-specifications>,
<https://lemansultimate.com/cars/porsche-911-gt3-r/>,
<https://www.stuttcars.com/porsche-911-gt3-r-992-1-2023-2025-specifications-performance/>,
<https://www.ultimatecarpage.com/spec/8340/Porsche-911-GT3-R.html>.

Nessuna di queste quote entra in tempi, delta o consigli di assetto. Passo e carreggiata servono a posare la scocca sulle quattro altezze.

## Asset dell'app

`base64(deflate-raw(lunghezza intestazione, JSON, flussi))`. Per ogni parte: posizione 3 × int16, normale ottaedrica 2 × int16, materiale e
occlusione 2 × uint8, indici con differenza dal massimo. Si salva metà carrozzeria (lato sinistro), il pezzo centrale, una ruota e un freno per asse: il
disegno specchia il resto. Lettore: `cwParse` in `app/car3d.js`.

- Fino a 24 materiali per vettura (`MAX_MATS` in `common.py` = `CW_MATS` in `app/car3d.js`) e 65.535 vertici per parte: `pack` si ferma se si superano.
- Niente immagini: numeri e scritte sono triangoli colorati. Non sono speculari, quindi stanno nel pezzo centrale.
- I vetri sono opachi: abitacolo e pilota non servono.
- Peso: `Skin.bordi` toglie i punti inutili dai confini fra colori, `slim` riduce, `affina` rimette triangoli solo dove la normale o la quota
  sbagliano. Senza `affina` i riflessi della vernice si spezzano.

## Auto vista dall'alto

`app/cartop.js` contiene le immagini dall'alto della 499P (Hypercar) e della 911 GT3 R (LMGT3), usate da Telemetria, Setup Builder, Panoramica e
Muretto. Si rigenera dopo ogni modifica ai modelli, con l'app aperta nel bridge:

    node tools/render_alto.js http://localhost:8790/

Serve Playwright. Il colore è una grafite neutra senza numeri né marchi; le gomme non sono nell'immagine, le disegna `ui50.js` con i colori dei dati.
