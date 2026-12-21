# OhOhSpoilerAlert – GTA VI

Estensione per **Microsoft Edge** (Chromium, Manifest V3) che oscura su YouTube i video che potrebbero contenere spoiler su **GTA VI**, nelle zone in cui YouTube te li propone senza che tu li abbia cercati.

- **Home e feed** (home, Iscrizioni, Tendenze/Esplora): card della griglia.
- **Sidebar "Prossimi"** nella pagina di un video: markup classico `ytd-compact-video-renderer` e nuovo `yt-lockup-view-model`.
- **Player**: schermata finale, elementi finali del creator, card "i" e pannello "Prossimo video".
- **Autoplay**: se il prossimo video è sospetto, l'autoplay viene disattivato (e il countdown annullato). Quando il prossimo video torna innocuo, l'autoplay viene riattivato, ma solo se era stata l'estensione a spegnerlo.
- **Shorts** negli scaffali del feed e della sidebar.
- **Ricerca esclusa**: i risultati di ricerca non vengono mai filtrati.

I video sospetti non vengono rimossi: miniatura e titolo vengono sfocati e coperti da un overlay *"Possibile spoiler GTA VI – clicca per mostrare"*. Il **primo click rivela** solo quella card, **il secondo apre** il video: non puoi aprirlo per sbaglio.

Tutto gira in locale: niente librerie esterne, niente chiamate di rete, permessi minimi (`storage` + host `https://www.youtube.com/*`).

---

## Installazione su Edge

1. Scarica o clona questa cartella sul tuo PC.
2. Apri `edge://extensions`.
3. Attiva **Modalità sviluppatore** (interruttore nella colonna a sinistra o in basso).
4. Clicca **Carica estensione decompressa** e seleziona la cartella del progetto (quella che contiene `manifest.json`).
5. (Consigliato) clicca sull'icona del puzzle nella barra e "aggiungi" OhOhSpoilerAlert alla toolbar.
6. **Ricarica le schede di YouTube già aperte**: le estensioni appena installate non vengono iniettate nelle pagine esistenti.

Dopo ogni modifica ai file: in `edge://extensions` premi **Ricarica** sulla card dell'estensione, poi ricarica YouTube.

## Uso

- **Popup** (icona nella toolbar): interruttore on/off globale e contatore dei video oscurati nella pagina corrente (più quanti ne hai rivelati e se l'autoplay è stato disattivato).
- **Impostazioni** (dal popup, oppure tasto destro sull'icona → *Opzioni estensione*):
  - *Parole chiave forti*: bastano da sole (nel titolo o nel nome del canale).
  - *Parole chiave contestuali*: termini generici come `jason`, `lucia`, `leonida` che scattano **solo** se nello stesso titolo c'è anche un *termine di contesto* (`gta`, `rockstar`, …).
  - *Canali bloccati*: nome del canale, `@handle`, ID `UC…` o URL del canale.
  - *Whitelist*: parole/frasi e ID video (o URL) da non oscurare mai.
  - *Prova un titolo*: verifica subito se un titolo verrebbe oscurato con le liste che stai scrivendo.

Le impostazioni sono salvate in `chrome.storage.sync` e si applicano a YouTube **appena salvi**, senza ricaricare la pagina.

## Come funziona il rilevamento

1. Per ogni card vengono estratti titolo, nome del canale, link al canale e ID del video.
2. Il testo viene normalizzato: minuscole, accenti rimossi (anche `Ⅵ` diventa `vi`), e ogni separatore (`-`, `_`, `.`, `#`, emoji, spazi multipli…) diventa un singolo spazio. Quindi `GTA-VI`, `gta.vi` e `#GTA_VI` sono tutti `gta vi`.
3. Il confronto avviene con regex a parola intera: `gta6` non scatta dentro `gta60`, `jason` non scatta dentro `jasonville`.
4. Ordine delle regole: whitelist (vince sempre) → canale bloccato → parola chiave forte → parola contestuale + termine di contesto.

`leonida` è tra le parole contestuali e non tra quelle forti perché in italiano è anche il nome del re spartano. `vice city` invece basta da sola, come richiesto (quindi verranno oscurati anche i video del vecchio *GTA: Vice City*).

## Struttura del progetto

```
manifest.json               Manifest V3
src/shared/defaults.js      impostazioni predefinite + accesso a chrome.storage.sync
src/shared/detector.js      normalizzazione e regole di rilevamento (senza DOM, testabile)
src/content/selectors.js    ★ TUTTI i selettori CSS di YouTube
src/content/dom-utils.js    helper per leggere il DOM
src/content/overlay.js      blur, overlay e logica "primo click rivela"
src/content/autoplay.js     gestione autoplay e countdown "Prossimo video"
src/content/main.js         MutationObserver, scansione, navigazione SPA, messaggi
src/content/content.css     stili di blur, overlay e avvisi
src/popup/                  popup della toolbar
src/options/                pagina impostazioni
icons/                      icone PNG + sorgente SVG
tools/genera-icone.py       rigenera le PNG (Python, nessuna dipendenza)
tests/detector.test.js      test del rilevamento (Node, nessuna dipendenza)
```

### Dettagli tecnici

- YouTube è una SPA: un `MutationObserver` segnala i cambiamenti e le scansioni vengono raggruppate (al massimo una ogni 150 ms); l'evento `yt-navigate-finish` forza una scansione a ogni cambio pagina.
- Ogni card analizzata riceve `data-osa-key` (ID + titolo + canale). Se la chiave non cambia la card non viene rianalizzata; se cambia (YouTube ricicla i nodi durante lo scroll) viene ripulita e rivalutata.
- Le card rivelate restano rivelate per tutta la sessione della scheda, anche se YouTube le ricrea.
- Mentre il puntatore è sopra una card oscurata, l'anteprima video al passaggio del mouse viene nascosta.
- Miniatura e titolo oscurati sono resi `inert`: non si raggiungono neanche con Tab + Invio.

## Aggiornare i selettori quando YouTube cambia layout

Tutti i selettori stanno in **`src/content/selectors.js`**: di norma è l'unico file da toccare.

1. Su YouTube, tasto destro sull'elemento che non viene più oscurato → **Ispeziona**.
2. Risali l'albero fino al contenitore della singola card (di solito un tag `ytd-…-renderer` o `yt-…-view-model`).
3. Nella console di DevTools verifica il selettore, ad esempio:
   ```js
   document.querySelectorAll('yt-lockup-view-model').length
   ```
4. Aggiungi il nuovo selettore **in cima** alla lista giusta della zona (`cards`, `title`, `channel`, `link`, `thumbnail`, `titleBlur`), lasciando i vecchi come ripiego.
5. Ricarica l'estensione in `edge://extensions` e poi la pagina di YouTube.

Suggerimenti:

- Per capire cosa ha analizzato l'estensione, in console:
  ```js
  [...document.querySelectorAll('[data-osa-key]')].map(e => [e.dataset.osaZone, e.dataset.osaState, e.dataset.osaKey])
  ```
  Una card che manca dall'elenco non viene trovata (`cards`); una card con titolo vuoto o sbagliato ha un problema in `title`.
- Se la card viene oscurata ma la miniatura resta visibile, correggi `thumbnail`. Se non trova nessuna miniatura, l'estensione ripiega sul blur di tutta la card.
- I selettori non validi vengono scartati con un avviso `[OhOhSpoilerAlert]` in console, senza bloccare il resto.
- Le pagine in cui ogni zona è attiva sono definite in `pages` (ad esempio, per filtrare anche le pagine dei canali aggiungi un controllo su `path.startsWith('/@')`).
- Per l'autoplay controlla `autoplay.toggle`: l'interruttore deve avere `aria-checked="true"`/`"false"`.

## Test rapido

1. Carica l'estensione e apri `https://www.youtube.com/`.
2. Cerca **"GTA 6"**: i risultati di ricerca devono restare **visibili** (la ricerca non viene filtrata).
3. Apri un video dai risultati e guarda la sidebar **"Prossimi"**: i video correlati su GTA VI devono essere sfocati con l'overlay compatto.
4. Clicca una card oscurata: si rivela ma **non** si apre. Clicca di nuovo: si apre.
5. Torna alla Home: dopo aver guardato un video su GTA VI le card a tema sono probabilmente sfocate; negli scaffali Shorts trovi l'overlay compatto.
6. In un video con il prossimo video in coda a tema GTA VI, deve comparire in basso a sinistra l'avviso *"autoplay disattivato"* e l'interruttore autoplay del player deve risultare spento. Porta il video agli ultimi secondi per controllare la schermata finale.
7. Apri il popup: il contatore riporta i video oscurati nella pagina. Spegni l'interruttore: tutto torna visibile senza ricaricare.
8. Nelle impostazioni aggiungi una parola qualsiasi presente in un titolo che vedi (ad es. `minecraft`), salva e torna sulla scheda di YouTube: la card viene oscurata subito.

Test del rilevamento (richiede Node.js 18 o successivo, nessuna dipendenza):

```bash
node --test
```

## Limitazioni note

- Il titolo serve per decidere: per un istante, prima che YouTube lo renderizzi, una miniatura può apparire non sfocata.
- Le playlist che hai scelto tu (pannello playlist e "prossimo" nelle playlist) non vengono filtrate.
- Le anteprime nel tooltip del pulsante "Avanti" del player non vengono oscurate.
- Il player Shorts a scorrimento (`/shorts/…`) non viene filtrato: solo gli Shorts proposti nel feed e nella sidebar.
- YouTube cambia spesso il DOM: se qualcosa smette di funzionare, vedi la sezione sui selettori.
