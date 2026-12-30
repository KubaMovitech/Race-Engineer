# Server della squadra (Cloudflare, piano gratuito)

È il ripetitore del Muretto: passa i dati tra i PC della squadra. I dati sono cifrati con la chiave del codice squadra, quindi il server non li può leggere.

- **Scadenza**: l'ultima copia di ogni dato resta 48 ore, poi si cancella da sola. Una stanza vuota non lascia niente.
- **Limiti**: 60 collegamenti per squadra, 60 nuovi collegamenti al minuto dallo stesso indirizzo, 40 messaggi e 256 kB al secondo per ogni collegamento.
  Un bridge ne manda circa 5 al secondo. Chi insiste oltre il limite viene scollegato.

## Pubblicarlo (una volta sola, circa 10 minuti)

1. Crea un account gratuito su https://dash.cloudflare.com/sign-up
2. Nel pannello apri **Compute (Workers) › Workers & Pages › Create**, poi **Import a repository**.
3. Collega GitHub e scegli **Race-Engineer**.
4. In **Root directory** scrivi `server`. Lascia il resto com'è e premi **Deploy**.
5. Alla fine Cloudflare mostra l'indirizzo, tipo `https://data-engineer-relay.TUONOME.workers.dev`.
   Aprilo nel browser: deve comparire `Data Engineer relay: ok`.
6. In Data Engineer apri **Muretto › Squadra › Crea squadra**, poi le impostazioni avanzate. Scegli **Server mio su Cloudflare** e incolla l'indirizzo.
7. Manda il nuovo codice ai compagni: l'indirizzo è già dentro. Finché non cambi codice, la squadra resta sul server di prima.

Non serve metterlo in `version.json`: lo userebbero tutti quelli che hanno l'app, e consumerebbero il tuo piano.

## Quanto regge il piano gratuito

Una squadra in gara per 24 ore di fila ci sta: circa 22.000 richieste a bridge su 100.000 al giorno, e circa 10.800 GB-s di lavoro su 13.000.
Due squadre diverse accese tutte e due per 24 ore no. Se il piano finisce, il Muretto si scollega fino a mezzanotte (ora di Londra).

## Provarlo senza account

- `node tools/test_server.mjs` controlla messaggi, scadenza e limiti (anche nei controlli online).
- Dentro `server`, `npx wrangler dev` lo accende sul PC: nella finestra della squadra scrivi `http://127.0.0.1:8787`.
