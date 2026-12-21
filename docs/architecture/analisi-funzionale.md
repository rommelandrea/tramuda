# Tramuda: analisi funzionale

Cosa fa la piattaforma dal punto di vista di chi la usa: casi d’uso, schermate, email e regole di dettaglio. Le scelte tecniche stanno nella scheda principale.

## Casi d’uso per ruolo

Ogni caso d’uso diventa una o più storie da sviluppare; i criteri di accettazione sono anche la base dei test end-to-end. Quelli segnati “futuro” sono previsti nel modello dati ma non nella prima versione.

**Mittente (utente registrato)**

| ID  | Caso d’uso                                   | Criteri di accettazione                                                                                                                                                                          | Errori gestiti                                                                                                                                                                                                          |
| --- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M1  | Accettare un invito e creare l’account       | L’email è fissata dall’invito; dopo il codice l’account esiste e l’app propone di creare una passkey, rimandabile                                                                                | Invito scaduto o già usato: messaggio chiaro e indicazione di contattare l’admin                                                                                                                                        |
| M2  | Accedere                                     | Passkey se disponibile sul dispositivo, altrimenti codice via email; sessione di 6 ore                                                                                                           | Codice errato (3 tentativi), email sconosciuta (stessa risposta di una nota), troppe richieste (attesa indicata)                                                                                                        |
| M3  | Creare un trasferimento e caricare           | Scelta della modalità, destinatari, messaggio, scadenza, limite download; avanzamento per file e totale con tempo stimato; annullamento del singolo file; ripresa automatica dopo cadute di rete | Quota insufficiente segnalata prima di iniziare con lo spazio residuo; file oltre il limite rifiutato subito; sessione scaduta durante l’upload: l’app chiede di riaccedere in una finestra senza perdere l’avanzamento |
| M4  | Seguire un trasferimento                     | Stato del trasferimento e di ogni file; per ogni destinatario: email inviata, codice verificato, file scaricati; in modalità standard l’elenco delle email verificate                            | File rifiutato o infetto: motivo visibile e possibilità di ricaricarlo                                                                                                                                                  |
| M5  | Revocare o prorogare                         | Revoca di tutto o di un destinatario con effetto immediato; proroga entro il massimo consentito                                                                                                  | Proroga oltre il massimo: rifiutata con il massimo indicato                                                                                                                                                             |
| M6  | Gestire sessioni e passkey                   | Elenco dispositivi con ultimo accesso; chiusura di una o tutte le sessioni; aggiunta, rinomina e rimozione di passkey                                                                            | Rimozione dell’ultima passkey di un admin: bloccata                                                                                                                                                                     |
| M7  | Esportare i dati o cancellare l’account      | Esportazione JSON scaricabile; cancellazione con conferma tramite codice                                                                                                                         | Cancellazione con trasferimenti attivi: avviso che verranno revocati                                                                                                                                                    |
| M8  | Creare una richiesta di caricamento (futuro) | Messaggio, scadenza, spazio massimo, modalità; notifica a ogni caricamento ricevuto                                                                                                              | Spazio della richiesta esaurito: l’ospite vede un messaggio chiaro                                                                                                                                                      |

**Destinatario (senza account)**

| ID  | Caso d’uso                        | Criteri di accettazione                                                                                                         | Errori gestiti                                                                                                  |
| --- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| D1  | Scaricare in modalità sicura      | Apre il link, preme “Inviami il codice”, lo inserisce, vede i file e scarica singoli file o, se sono più di uno, tutto come ZIP | Codice non arrivato: nuovo invio dopo 60 secondi e suggerimento di controllare lo spam; codice errato o scaduto |
| D2  | Scaricare in modalità standard    | Come D1, ma digita la propria email e supera un CAPTCHA                                                                         | Troppe richieste dalla stessa rete: attesa indicata                                                             |
| D3  | Riprendere un download interrotto | Il download riprende dal punto in cui si era fermato entro le 2 ore del permesso                                                | Permesso scaduto: si richiede un nuovo codice e si riprende                                                     |
| D4  | Segnalare un abuso                | Modulo con motivo e descrizione, senza bisogno di codice                                                                        | Troppe segnalazioni dalla stessa rete: attesa indicata                                                          |
| —   | Link non più valido               | Pagina che spiega se è scaduto, revocato o esaurito, senza mostrare dati del mittente                                           | —                                                                                                               |

**Ospite che carica su richiesta (futuro)**

| ID  | Caso d’uso                                | Criteri di accettazione                                                                                                                           | Errori gestiti                                  |
| --- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| O1  | Caricare file in risposta a una richiesta | Apre il link, verifica l’email con un codice, vede il messaggio del richiedente e lo spazio disponibile, carica con le stesse regole del mittente | Richiesta scaduta o piena; file oltre il limite |

**Admin**

| ID  | Caso d’uso                        | Criteri di accettazione                                                                 | Errori gestiti                                                       |
| --- | --------------------------------- | --------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| A1  | Invitare utenti                   | Invito singolo o da elenco di email; reinvio e annullamento degli inviti in attesa      | Email già registrata o già invitata                                  |
| A2  | Gestire un utente                 | Sospendere, riattivare, cancellare; revocare sessioni e passkey; vedere uso della quota | L’admin non può sospendere o cancellare se stesso se è l’unico admin |
| A3  | Impostare quote ed eccezioni      | Valori di istanza e per utente, sotto i tetti dell’installazione                        | Valore oltre il tetto: rifiutato con il tetto indicato               |
| A4  | Gestire segnalazioni              | Elenco delle segnalazioni; blocco e sblocco del trasferimento; sospensione del mittente | —                                                                    |
| A5  | Decidere sui file non scansionati | Rilasciare o cancellare i file in `scan_failed`                                         | —                                                                    |
| A6  | Consultare l’audit                | Ricerca per utente, tipo di evento e periodo; esportazione CSV                          | —                                                                    |
| A7  | Modificare le impostazioni        | Ogni impostazione di istanza con il suo tetto accanto; modifica registrata nell’audit   | —                                                                    |

## Pannello admin

Il pannello è una sezione dell’app Angular visibile solo al ruolo admin, accessibile solo con passkey. Ogni azione che modifica qualcosa chiede conferma e finisce nell’audit.

| Schermata          | Contenuto                                                                                                                                                   | Azioni                                                                                         |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Panoramica         | Utenti attivi, trasferimenti attivi, spazio usato rispetto al disponibile, segnalazioni aperte, file in `scan_failed`, stato dei servizi e dell’invio email | Link diretti alle schermate con qualcosa da fare                                               |
| Utenti             | Elenco con ricerca, stato, ruolo, quota usata, ultimo accesso                                                                                               | Invitare, sospendere, riattivare, cancellare, revocare sessioni e passkey, impostare eccezioni |
| Inviti             | Inviti in attesa, scaduti, usati                                                                                                                            | Reinviare, annullare                                                                           |
| Trasferimenti      | Ricerca per mittente, stato, data; dettagli senza nomi dei file finché l’admin non li apre esplicitamente (l’apertura va nell’audit)                        | Bloccare, sbloccare, revocare                                                                  |
| Segnalazioni       | Segnalazioni con motivo, trasferimento collegato e mittente                                                                                                 | Bloccare il trasferimento, sospendere il mittente, archiviare                                  |
| File da verificare | File in `scan_failed` e, se ammessi, `unscanned`                                                                                                            | Rilasciare, cancellare                                                                         |
| Impostazioni       | Impostazioni di istanza raggruppate per area, ognuna con il suo tetto dell’installazione                                                                    | Modificare                                                                                     |
| Audit              | Eventi di sicurezza filtrabili per utente, tipo e periodo                                                                                                   | Esportare in CSV                                                                               |
| Email              | Coda e stato degli invii, rimbalzi recenti, test della configurazione SMTP                                                                                  | Inviare un’email di prova, ritentare gli invii falliti                                         |

L’admin non scarica i file degli utenti dal pannello. Se serve per un’indagine, il download passa da un’azione dedicata che chiede un motivo e lo registra nell’audit.

## Catalogo delle email

Senza email non si accede e non si scarica, quindi l’invio è una funzione critica: ogni email ha un evento che la fa partire, una lingua decisa con una regola e uno stato di consegna visibile.

| Email                                               | Destinatario         | Quando parte                                                                              | Lingua                                                   | Disattivabile |
| --------------------------------------------------- | -------------------- | ----------------------------------------------------------------------------------------- | -------------------------------------------------------- | ------------- |
| Invito                                              | Persona invitata     | Invito dell’admin                                                                         | Scelta dall’admin nell’invito                            | no            |
| Codice di accesso                                   | Utente               | Richiesta di accesso                                                                      | Preferenza dell’utente                                   | no            |
| Nuovo accesso                                       | Utente               | Accesso da un dispositivo mai visto                                                       | Preferenza dell’utente                                   | no            |
| Passkey aggiunta o rimossa                          | Utente               | Modifica delle passkey                                                                    | Preferenza dell’utente                                   | no            |
| Trasferimento ricevuto                              | Destinatari indicati | Trasferimento `ready`                                                                     | Scelta dal mittente per il trasferimento, default la sua | no            |
| Codice di download                                  | Chi scarica          | Richiesta del codice                                                                      | Lingua della pagina da cui l’ha chiesto                  | no            |
| Trasferimento pronto                                | Mittente             | Trasferimento `ready`                                                                     | Preferenza del mittente                                  | sì            |
| Primo download                                      | Mittente             | Primo download di ogni destinatario; in modalità standard al massimo un riepilogo all’ora | Preferenza del mittente                                  | sì            |
| Scadenza imminente                                  | Mittente             | 24 ore prima, se qualcuno non ha ancora scaricato                                         | Preferenza del mittente                                  | sì            |
| Upload abbandonato, file infetto o rifiutato        | Mittente             | Evento corrispondente                                                                     | Preferenza del mittente                                  | no            |
| Account sospeso o cancellato                        | Utente               | Azione dell’admin o dell’utente                                                           | Preferenza dell’utente                                   | no            |
| Segnalazione, file da verificare, problemi di invio | Admin                | Evento corrispondente, in riepilogo ogni ora                                              | Preferenza dell’admin                                    | sì            |
| Richiesta di caricamento (futuro)                   | Ospite               | Richiesta creata                                                                          | Scelta dal richiedente                                   | no            |

**Contenuto e sicurezza**

- Mittente sempre l’indirizzo dell’istanza (`From: Tramuda <noreply@dominio>`), mai quello dell’utente, che non sarebbe autorizzato dal suo dominio; l’email del mittente va nel `Reply-To`.
- Il messaggio scritto dal mittente è testo semplice, al massimo 1.000 caratteri, con i link non cliccabili: Tramuda non deve diventare un veicolo di phishing.
- Versione HTML e testo, nessuna immagine esterna, nessun pixel di tracciamento.
- Template in italiano e inglese con l’inglese come ripiego, modificabili dall’admin solo nei testi, non nella struttura.

**Consegna e rimbalzi**

- Coda persistente nel servizio notification; errori temporanei (4xx) ritentati con attesa crescente fino a 24 ore, errori definitivi (5xx) segnati subito.
- Il mittente vede “non consegnata” accanto al destinatario e può correggere l’indirizzo, cosa che genera un nuovo link e revoca il vecchio.
- I rimbalzi che arrivano dopo, come email di ritorno, non si leggono nella prima versione; in seguito si potranno ricevere via webhook dai provider più diffusi.
- Un indirizzo con 3 rimbalzi definitivi in 30 giorni viene sospeso per gli invii non richiesti dall’utente stesso, per proteggere la reputazione dell’istanza.

**Configurazione del dominio** (guida nell’installazione e controllo nel pannello admin): record SPF che autorizza il relay, firma DKIM del relay, record DMARC almeno in `p=none` all’inizio, `PTR` coerente se si invia da un proprio server. Il pannello ha un pulsante per l’email di prova e mostra l’esito dei controlli DNS principali.

## Regole delle quote

Lo spazio si riserva tutto alla creazione del trasferimento, sulla dimensione dichiarata dei file, e si libera appena il trasferimento smette di essere scaricabile. Così la quota non può mai esaurirsi a metà di un upload.

| Regola                                         | Dettaglio                                                                                                                                                                        |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cosa conta                                     | Trasferimenti in `uploading`, `processing`, `ready` e `blocked`                                                                                                                  |
| Quando si riserva                              | Alla creazione, per l’intera dimensione dichiarata, con un controllo e un incremento nella stessa transazione: due creazioni contemporanee non possono superare la quota         |
| Byte oltre il dichiarato                       | Rifiutati: un file non può crescere rispetto a quanto dichiarato                                                                                                                 |
| Quando si libera                               | Al passaggio a `expired`, `exhausted`, `revoked`, `abandoned` o `failed`, subito e non alla cancellazione fisica; un file infetto o rifiutato libera la sua parte appena marcato |
| Trasferimenti attivi                           | Contano quelli in `uploading`, `processing`, `ready`                                                                                                                             |
| Quota abbassata dall’admin sotto l’uso attuale | I trasferimenti esistenti restano; i nuovi sono rifiutati finché l’uso non scende                                                                                                |
| Richieste di caricamento (futuro)              | Ogni file dell’ospite si riserva sulla quota del richiedente e sullo spazio massimo della richiesta, il minore dei due                                                           |
| Spazio dell’istanza                            | Tetto opzionale all’installazione; all’80% alert all’admin, al 95% nuovi trasferimenti rifiutati con un messaggio che non svela i dettagli dell’istanza                          |

L’utente vede sempre tre numeri: spazio usato, spazio riservato da upload in corso, spazio disponibile. L’uso si ricalcola ogni notte dai dati reali e, se diverge dal contatore, si corregge e si segnala nei log.

## ZIP e ripresa del download

Proposta: lo ZIP “scarica tutto” è **deterministico**, cioè a parità di file produce sempre gli stessi byte. Così ha una dimensione nota in anticipo, supporta `Range` e un download interrotto riprende come quello di un file singolo, senza mai creare lo ZIP su disco.

**Solo con più file.** Il pulsante “scarica tutto come ZIP” compare solo se il trasferimento ha almeno due file scaricabili. Con un solo file la pagina offre direttamente quel file: impacchettarlo in uno ZIP non compresso non aggiungerebbe nulla. Se in un trasferimento di due file uno diventa non scaricabile, lo ZIP sparisce e resta il download diretto dell’altro.

**Come si ottiene**

- File salvati senza compressione (metodo `STORE`): la maggior parte dei file condivisi (video, foto, PDF, archivi) è già compressa, e comprimere costerebbe CPU senza guadagno reale.
- CRC32 di ogni file calcolato dall’assembler insieme allo SHA-256 e salvato nel database (nuova colonna `files.crc32`): l’intestazione di ogni voce si può scrivere prima dei dati.
- Ordine delle voci fisso (per percorso relativo), date fisse (quella di caricamento), ZIP64 sempre attivo, nomi in UTF-8 con il flag apposito.
- Con questi elementi il server calcola la dimensione totale, invia `Content-Length` e, per una richiesta `Range`, sa da quale voce e da quale byte ripartire.
- `ETag` legato all’elenco dei file scaricabili: se l’elenco cambia (per esempio un file diventa infetto), una ripresa con `If-Range` riparte da zero invece di unire due ZIP diversi.

**Limiti e compromessi**

- Lo ZIP pesa quanto la somma dei file: nessun risparmio di banda, in cambio di ripresa affidabile e costo di CPU quasi nullo.
- Il conteggio dei download per lo ZIP vale come un download per ogni file contenuto.
- I file `unscanned` sono inclusi con un avviso nella pagina; quelli non scaricabili sono esclusi.

**Alternativa scartata**: ZIP compresso generato al volo. Più piccolo per i file di testo, ma la dimensione non si conosce prima e non si può riprendere: con trasferimenti fino a 5 GiB è il difetto peggiore.

## Modifica di un trasferimento dopo la creazione (deciso)

Dopo che il trasferimento è `ready` il mittente può cambiare chi lo riceve e per quanto tempo, ma non il contenuto, salvo togliere file. Chi ha ricevuto un link deve poter contare sul fatto che i file non cambino sotto i suoi occhi.

| Modifica                           | Permessa                    | Regole                                                                                       |
| ---------------------------------- | --------------------------- | -------------------------------------------------------------------------------------------- |
| Prorogare la scadenza              | sì                          | Al massimo fino a `ready` + scadenza massima (30 giorni)                                     |
| Anticipare la scadenza             | sì                          | Se nel passato, il trasferimento passa subito a `expired`                                    |
| Aggiungere destinatari             | sì                          | Modalità sicura: un nuovo link per ciascuno; modalità standard: ricevono il link esistente   |
| Togliere un destinatario           | sì, solo in modalità sicura | Il suo link viene revocato; in modalità standard il link è condiviso, quindi si revoca tutto |
| Correggere un’email sbagliata      | sì                          | Revoca del vecchio link e nuovo link al nuovo indirizzo                                      |
| Modificare il messaggio            | sì                          | Visibile nella pagina di download; nessuna nuova email                                       |
| Cambiare il limite di download     | sì                          | Se il nuovo limite è già raggiunto, il trasferimento passa a `exhausted`                     |
| Togliere un file                   | sì                          | File cancellato, quota liberata, ZIP ricalcolato (cambia l’`ETag`)                           |
| Aggiungere file                    | solo in `uploading`         | Dopo `ready` si crea un nuovo trasferimento                                                  |
| Cambiare modalità                  | no                          | Deciso: allargherebbe l’accesso a link già inviati                                           |
| Riattivare un trasferimento chiuso | no                          | I file vengono cancellati entro un’ora dalla chiusura                                        |

Ogni modifica pubblica un evento `transfer.updated` con il tipo di modifica e finisce nell’audit. Le modifiche usano il controllo di concorrenza delle macchine a stati: se nel frattempo il trasferimento è scaduto o è stato bloccato, la modifica viene rifiutata con `409`.

## Architettura del frontend Angular (deciso)

Un’unica app Angular (versione corrente, 22) senza rendering lato server, divisa in aree caricate solo quando servono. Il motore di upload gira in un Web Worker, così l’interfaccia resta fluida anche con file da gigabyte; i download li gestisce il browser, mai la memoria della pagina.

**Aree dell’app**

| Area     | Percorso                | Chi la vede | Note                                                               |
| -------- | ----------------------- | ----------- | ------------------------------------------------------------------ |
| Accesso  | `/login`, `/invite/:id` | tutti       | Codice via email e passkey tramite il client di Better Auth        |
| Mittente | `/app/...`              | utenti      | Creazione trasferimenti, elenco, dettagli, profilo                 |
| Download | `/d/:token`             | tutti       | Pacchetto JavaScript più piccolo possibile: è la pagina più aperta |
| Admin    | `/admin/...`            | admin       | Il codice si scarica solo per chi ha il ruolo                      |

**Scelte di base**

- Componenti standalone, signals per lo stato, rilevamento delle modifiche senza Zone.js, nuovo control flow nei template. Niente NgRx: lo stato è semplice e locale alle aree.
- Chiamate HTTP con `HttpClient`, protezione XSRF integrata di Angular, un interceptor che traduce gli errori RFC 9457 in messaggi localizzati tramite il loro codice. Su `401` si apre una finestra per riaccedere senza perdere ciò che si stava facendo.
- Interfaccia con Angular Material e Angular CDK, per accessibilità WCAG 2.2 AA senza costruire componenti da zero.
- Traduzioni con l’i18n integrato di Angular: una build per lingua (`/it/`, `/en/`), scelta automatica dalla lingua del browser e cambio manuale.
- Sicurezza: CSP con nonce supportata da Angular, Trusted Types attivi, mai `innerHTML` con contenuti degli utenti (nomi file e messaggi sono sempre testo).

**Motore di upload (Web Worker)**

1. Riceve i file dalla pagina e li legge a fette di `chunkSize` con `Blob.slice()`, senza caricarli interi.
2. Calcola lo SHA-256 di ogni pezzo con Web Crypto e lo invia con `fetch`, fino a 4 pezzi in parallelo.
3. Riprova con attesa crescente e casuale sugli errori di rete e su `5xx`; rispetta `Retry-After` su `429`; si ferma su `410` (upload chiuso) e `413` (pezzo troppo grande, segnale di configurazione sbagliata).
4. Comunica avanzamento, velocità e tempo stimato alla pagina, che li mostra con una regione `aria-live` per gli screen reader.
5. Salva in IndexedDB lo stato di ogni upload (ID, nome, dimensione, data di modifica, hash del primo pezzo): se la pagina viene ricaricata e l’utente riseleziona lo stesso file, riconosce l’upload e riprende dai pezzi mancanti.
6. Durante un upload la pagina avvisa prima di chiudere la scheda.

**Download.** Il pulsante punta direttamente all’URL del file o dello ZIP: è il browser a scaricare, con la sua gestione di pausa e ripresa via `Range`. Nessun file passa dalla memoria della pagina.

**Drag and drop (futuro).** Le cartelle trascinate si leggono con le API di accesso alle voci del drag and drop del browser, che danno il percorso relativo di ogni file; resta sempre disponibile anche il classico pulsante di scelta, per tastiera e accessibilità.

**Test**: unitari con Vitest, end-to-end con Playwright su Chrome, Firefox e Safari (WebKit), comprese le interruzioni di rete simulate durante l’upload.
