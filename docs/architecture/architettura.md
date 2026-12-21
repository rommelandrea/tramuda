# Tramuda: architettura della piattaforma di condivisione file

> Exported from the design document (Italian). Source of truth for the architecture; update it together with an ADR when a decision changes.

## Obiettivi, ambito e non-obiettivi

Tramuda (dal piemontese tramudé, trasferire) permette a utenti registrati di caricare uno o più file e condividerli tramite link con scadenza; chi riceve il link scarica senza account. È open source, installabile da chiunque con immagini pubblicate (Docker Compose o Kubernetes) e progettata per andare in produzione, non come demo.

Casi d’uso, schermate ed email sono nella scheda Analisi funzionale.

**Obiettivi**

- Trasferimenti di file grandi (gigabyte) anche dietro proxy aziendali restrittivi, grazie a richieste HTTP di al massimo 2 MiB.
- Sicurezza verificabile: requisiti mappati su OWASP ASVS, Top 10 e API Security Top 10, con test automatici in CI.
- Architettura a microservizi piccoli e con una sola responsabilità, dietro un BFF che compone le API.
- Self-hosting semplice: un comando per Compose, un chart Helm per Kubernetes, configurazione solo da variabili d’ambiente.

**Non-obiettivi della prima versione**

- Anteprima o modifica dei file, sincronizzazione stile Dropbox, app mobile native.
- SaaS multi-tenant con fatturazione: ogni installazione serve una sola organizzazione o persona.
- Crittografia end-to-end lato client (vedi le decisioni aperte: è incompatibile con la scansione antivirus).

## Requisiti

La prima versione copre il ciclo completo: un utente registrato carica, condivide, monitora e revoca; un destinatario anonimo scarica. I valori numerici sono i default proposti, tutti configurabili.

**Funzionali**

| ID  | Requisito                                                                                                                                                               | Attore        |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| F1  | Registrazione su invito, accesso senza password con codice via email, logout, elenco e revoca delle sessioni                                                            | Utente        |
| F2  | Passkey configurabile al primo accesso, in alternativa al codice; obbligatoria per gli admin                                                                            | Utente, admin |
| F3  | Creazione di un trasferimento con uno o più file, messaggio, scadenza, limite di download facoltativo                                                                   | Utente        |
| F4  | Upload a pezzi con avanzamento, upload paralleli e ripresa dopo un’interruzione                                                                                         | Utente        |
| F5  | Scelta della modalità per ogni trasferimento: sicura (link per destinatario, codice solo alle email inserite) o standard (link condivisibile, codice a qualunque email) | Utente        |
| F6  | Accesso con codice OTP ricevuto via email, poi pagina di download con elenco dei file, download del singolo file o di tutto come ZIP, ripresa con HTTP Range            | Destinatario  |
| F7  | Elenco dei propri trasferimenti con stato, download effettuati, revoca e proroga entro il massimo consentito                                                            | Utente        |
| F8  | Notifica email al mittente al primo download e prima della scadenza                                                                                                     | Utente        |
| F9  | Segnalazione di abuso dalla pagina di download                                                                                                                          | Destinatario  |
| F10 | Pannello admin: utenti, inviti, quote, blocco di trasferimenti, log di audit, impostazioni                                                                              | Admin         |
| F11 | Esportazione e cancellazione dei propri dati (GDPR)                                                                                                                     | Utente        |

**Non funzionali**

| ID  | Requisito                                                                                                   | Valore proposto                                    |
| --- | ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| N1  | Dimensione massima del corpo di ogni richiesta HTTP, imposta su reverse proxy, BFF e servizi                | 2 MiB                                              |
| N2  | Dimensione di un pezzo di upload                                                                            | 1 MiB                                              |
| N3  | Corpo massimo delle richieste JSON                                                                          | 64 KiB                                             |
| N4  | Dimensione massima di un trasferimento                                                                      | 5 GiB                                              |
| N5  | Servizi stateless e scalabili in orizzontale; lo stato vive solo in Postgres, Valkey, NATS e object storage | sempre                                             |
| N6  | Download in streaming senza caricare il file in memoria, né nel browser né nei servizi                      | sempre                                             |
| N7  | Disponibilità senza interruzioni durante gli aggiornamenti (rolling update) su Kubernetes                   | sempre                                             |
| N8  | Backup: perdita massima di dati (RPO) e tempo di ripristino (RTO)                                           | 24 h e 4 h                                         |
| N9  | Accessibilità del frontend                                                                                  | WCAG 2.2 AA                                        |
| N10 | Lingue dell’interfaccia e delle email                                                                       | italiano, inglese                                  |
| N11 | Browser supportati                                                                                          | ultime 2 versioni di Chrome, Firefox, Safari, Edge |
| N12 | Livello di verifica di sicurezza                                                                            | OWASP ASVS 5.0 livello 2                           |

## Architettura generale

Il browser parla solo con il BFF; il BFF parla con i microservizi; ogni microservizio possiede i propri dati. Nessun microservizio è esposto su Internet.

_Diagram: Il BFF è l'unico ingresso alle API; i servizi parlano via NATS (architettura · BFF, 9 microservizi, 4 componenti di infrastruttura)_

**Due canali tra BFF e servizi.** I messaggi di controllo (crea trasferimento, verifica link, stato dell’upload) viaggiano su NATS in request/reply; gli eventi di dominio (upload completato, file scaricato, trasferimento scaduto) su JetStream, con consegna almeno una volta e consumer idempotenti. I byte dei file non passano mai da NATS: il limite predefinito di un messaggio NATS è 1 MB e i flussi lunghi non sono il suo mestiere. Il BFF li inoltra in streaming via HTTP interno ai servizi upload e download.

**Storage dei file con adapter (deciso).** I file non vanno mai in Postgres. Tutti i servizi li leggono e scrivono attraverso un’interfaccia `BlobStorage` nel pacchetto `storage`, e ogni backend è un adapter scelto con `STORAGE_DRIVER` all’installazione. Nella prima versione: **Azure Blob Storage** (principale, consigliato in produzione) e **disco locale**. S3 compatibile, Google Cloud Storage e altri arriveranno come nuovi adapter senza toccare i servizi.

| Operazione dell’interfaccia                 | Uso                                                                 |
| ------------------------------------------- | ------------------------------------------------------------------- |
| `stageChunk(uploadId, index, stream, size)` | Salvare un pezzo appena ricevuto                                    |
| `commitChunks(uploadId, key, count)`        | Ricomporre il file finale, che diventa visibile solo a questo punto |
| `abortChunks(uploadId)`                     | Annullare un upload e liberare lo spazio                            |
| `get(key, range?)` → stream                 | Download, ZIP, antivirus, calcolo dello SHA-256                     |
| `stat(key)`                                 | Dimensione e controllo di esistenza                                 |
| `delete(key)`, `deletePrefix(prefix)`       | Pulizia di file scaduti e account cancellati                        |
| `health()`                                  | Controllo di prontezza                                              |

| Adapter              | Quando                                                     | Come funziona                                                                                                                                                                                                                                                                                                                  |
| -------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Azure Blob Storage   | Prima versione, principale                                 | Ogni pezzo diventa un blocco del blob finale ([Put Block](https://learn.microsoft.com/en-us/rest/api/storageservices/put-block)), con ID del blocco ricavato dall’indice. La ricomposizione è un solo [Put Block List](https://learn.microsoft.com/en-us/rest/api/storageservices/put-block-list): nessun byte viene riscritto |
| Disco locale         | Prima versione; default del chart all-in-one e del Compose | Pezzi come file in `staging/`, concatenati in un file temporaneo con `fsync` e rinominati in modo atomico al commit. Un volume persistente; con più repliche dei servizi serve un volume `ReadWriteMany`                                                                                                                       |
| S3 compatibile       | Successiva                                                 | Pezzi in staging e riscrittura in parti da 8 MiB, perché il multipart S3 vuole parti di almeno 5 MiB                                                                                                                                                                                                                           |
| Google Cloud Storage | Successiva                                                 | Composizione di oggetti                                                                                                                                                                                                                                                                                                        |

**Azure in dettaglio**

- Un block blob accetta fino a 50.000 blocchi: con pezzi da 1 MiB il file massimo è circa 48 GiB, ben oltre i limiti decisi.
- I pezzi possono arrivare in parallelo e fuori ordine: l’ordine lo fissa la lista dei blocchi al commit.
- I blocchi mai confermati vengono scartati da Azure dopo 7 giorni: una rete di sicurezza in più oltre alla pulizia degli upload incompleti dopo 24 ore.
- Container privato, nessun accesso pubblico e nessun link SAS dato al browser: i byte passano sempre dal BFF, che applica i controlli.
- Autenticazione con Workload Identity su AKS; altrove connection string o SAS da un Secret. Cifratura a riposo di Azure sempre attiva.
- Per sviluppo e CI si usa Azurite, l’emulatore ufficiale: non è adatto alla produzione e non va incluso nel chart.

Ogni adapter deve passare la stessa suite di test di contratto (pezzi fuori ordine, letture con Range, `abort` senza residui, cancellazione per prefisso), eseguita in CI contro il backend vero o il suo emulatore. Le chiavi sono generate dal sistema (`files/<uuid>`), mai dai nomi dati dagli utenti, così nessun adapter può essere usato per uscire dalla propria cartella.

**Regole di base dei servizi**

- Stateless: nessun dato in memoria tra una richiesta e l’altra, quindi ogni servizio scala con più repliche.
- Uno schema Postgres e un utente Postgres per servizio; nessuna query su schemi altrui. Chi ha bisogno di un dato lo chiede via NATS.
- Contratti condivisi in un pacchetto `contracts`: schemi JSON (TypeBox) di ogni richiesta HTTP, soggetto NATS ed evento, validati in ingresso e in uscita.
- Un kit comune (`service-kit`) per avvio, configurazione, log, health check, metriche, tracing e chiusura ordinata, così ogni servizio resta piccolo.
- Ogni servizio ha credenziali NATS proprie con permessi solo sui soggetti che gli servono.

## Catalogo dei microservizi

Sono undici componenti applicativi, ognuno con una responsabilità e un proprio schema dati. Il BFF non ha un database: tiene solo le sessioni in Valkey.

| Servizio     | Responsabilità                                                                                                                  | Dati propri                                           | Pubblica eventi                                                              | Ascolta eventi                                                              |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| web          | Serve l’app Angular compilata con nginx non privilegiato                                                                        | nessuno                                               | nessuno                                                                      | nessuno                                                                     |
| bff          | Unico ingresso alle API: sessioni, CSRF, rate limit, autorizzazione, composizione delle risposte, inoltro in streaming dei byte | sessioni in Valkey                                    | nessuno                                                                      | nessuno                                                                     |
| identity     | Inviti, registrazione, accesso con codice email o passkey, sessioni e revoca, ruoli                                             | schema `identity`                                     | `user.registered`, `user.deleted`                                            | nessuno                                                                     |
| transfer     | Trasferimenti, file previsti, link e destinatari, policy (modalità sicura o standard, scadenza, limite download), quote, revoca | schema `transfer`                                     | `transfer.created`, `transfer.ready`, `transfer.revoked`, `transfer.expired` | `file.assembled`, `file.scanned`, `file.downloaded`, `user.deleted`         |
| upload       | Sessioni di upload, ricezione e verifica dei pezzi, stato per la ripresa                                                        | schema `upload`, staging tramite l'adapter di storage | `upload.completed`                                                           | `transfer.revoked`                                                          |
| assembler    | Conferma la ricomposizione tramite l’adapter, calcola lo SHA-256 del file, pulisce lo staging                                   | nessuno (usa lo storage)                              | `file.assembled`, `file.assembly_failed`                                     | `upload.completed`                                                          |
| scanner      | Scansione antivirus con ClamAV, facoltativa                                                                                     | nessuno                                               | `file.scanned`                                                               | `file.assembled`                                                            |
| download     | Verifica dei permessi di download, streaming con Range, ZIP al volo, conteggio                                                  | schema `download`                                     | `file.downloaded`                                                            | `transfer.revoked`, `transfer.expired`                                      |
| notification | Email transazionali via SMTP con template in italiano e inglese                                                                 | schema `notification` (coda e stato invii)            | nessuno                                                                      | `user.registered`, `transfer.ready`, `file.downloaded`, `transfer.expiring` |
| retention    | Job periodici: scadenza dei trasferimenti, pulizia degli upload incompleti, cancellazione dei file                              | nessuno                                               | `transfer.expiring`                                                          | nessuno                                                                     |
| audit        | Registro append-only degli eventi di sicurezza, consultabile dall’admin                                                         | schema `audit`                                        | nessuno                                                                      | tutti gli eventi `security.*` e di dominio                                  |

Se un servizio nuovo non trova posto in questa tabella con una riga breve, è il segnale che la responsabilità va divisa o accorpata.

## Upload a pezzi con limite di 2 MiB

Il browser divide ogni file in pezzi da 1 MiB e li invia uno per richiesta; nessuna richiesta supera 2 MiB, quindi nessun proxy restrittivo la blocca. Il server verifica ogni pezzo e, alla fine, lo ricompone in un unico file.

**Il flusso**

1. Il mittente crea il trasferimento: elenco dei file con nome, dimensione e tipo, più modalità (sicura o standard), scadenza e destinatari. Il servizio transfer controlla le policy e **riserva la quota** per l’intera dimensione dichiarata.
2. La risposta contiene, per ogni file, un `uploadId`, la dimensione del pezzo (`chunkSize`) e il numero di pezzi. Il server decide la dimensione, non il client.
3. Il browser legge il file a fette con `Blob.slice()`, senza caricarlo tutto in memoria, calcola lo SHA-256 di ogni pezzo e lo invia. Fino a 4 pezzi in parallelo, con nuovi tentativi e attesa crescente in caso di errore.
4. Il BFF controlla sessione, proprietà dell’upload e dimensione, poi inoltra il pezzo in streaming al servizio upload, che verifica l’hash e lo salva tramite l’adapter di storage (blocco non confermato su Azure, file di staging su disco).
5. Dopo un’interruzione, il browser chiede quali pezzi il server ha già e invia solo i mancanti. Dopo un ricaricamento della pagina l’utente deve riselezionare il file: il browser non permette di conservarne l’accesso.
6. Quando tutti i pezzi sono arrivati, il browser chiede il completamento. Il servizio upload pubblica `upload.completed` e l’assembler ricompone i pezzi nel file finale e ne verifica dimensione totale e SHA-256.
7. Se la scansione antivirus è attiva, il file resta non scaricabile finché non risulta pulito. Quando tutti i file sono pronti, il trasferimento passa a `ready` e partono le email.

**Il contratto HTTP**

| Metodo e percorso                               | Corpo                                                                  | Risposta                                                                      | Note                                                                                                                       |
| ----------------------------------------------- | ---------------------------------------------------------------------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/v1/transfers`                        | JSON fino a 64 KiB                                                     | `201` con `transferId` e per ogni file `uploadId`, `chunkSize`, `totalChunks` | `422` se viola policy o quota                                                                                              |
| `PUT /api/v1/uploads/{uploadId}/chunks/{index}` | binario, `Content-Type: application/octet-stream`, massimo `chunkSize` | `204`                                                                         | Header `Content-Digest: sha-256=:…:` (RFC 9530). Idempotente: stesso pezzo con stesso hash dà `204`, hash diverso dà `409` |
| `GET /api/v1/uploads/{uploadId}`                | nessuno                                                                | `200` con stato e pezzi ricevuti                                              | Serve per riprendere                                                                                                       |
| `POST /api/v1/uploads/{uploadId}/complete`      | nessuno                                                                | `202`                                                                         | La ricomposizione è asincrona                                                                                              |
| `GET /api/v1/transfers/{transferId}`            | nessuno                                                                | `200` con stato di ogni file                                                  | Il frontend lo interroga ogni pochi secondi finché è `ready`                                                               |
| `DELETE /api/v1/transfers/{transferId}`         | nessuno                                                                | `204`                                                                         | Annulla o revoca; cancella anche lo staging                                                                                |

**Come diventano un file unico.** Dipende dall’adapter di storage (sezione Architettura). Su Azure ogni pezzo è già un blocco del file finale e la ricomposizione è solo la conferma della lista dei blocchi, istantanea. Su disco locale i pezzi vengono concatenati in un file nuovo. In entrambi i casi l’assembler poi rilegge il file per calcolarne lo SHA-256 e confrontare la dimensione: il risultato è un oggetto unico, scansionabile e servibile con Range.

**Regole di robustezza**

- Gli upload incompleti scadono dopo 24 ore: retention cancella lo staging e libera la quota.
- Un pezzo fuori intervallo, troppo grande o oltre la dimensione dichiarata viene rifiutato prima di essere letto tutto.
- Timeout per richiesta di 60 secondi lato server, così le connessioni lente non occupano risorse all’infinito.
- Il limite di 2 MiB è una sola variabile (`MAX_REQUEST_BODY_BYTES`) applicata a reverse proxy, BFF e servizi; all’avvio il sistema rifiuta una `chunkSize` che non ci sta con margine.

**Scansione antivirus (quando attiva)**

La scansione lavora sul file già ricomposto: per questo si è scelto un oggetto unico. Il servizio scanner legge il file dallo storage in streaming e lo passa a ClamAV (`clamd`) con il comando `INSTREAM`, senza copie su disco; fino all’esito il file non è scaricabile.

**Attivazione all’installazione.** L’antivirus si accende o si spegne quando si installa: nel Docker Compose con il profilo `antivirus` (`docker compose --profile antivirus up -d`) e la variabile `ANTIVIRUS_ENABLED=true`, nel chart Helm con `antivirus.enabled`. Spento, i container ClamAV e scanner non partono e non occupano memoria; i file passano a `ready` subito dopo la ricomposizione. Si può cambiare in seguito con un nuovo deploy: i file caricati mentre era spento restano “non scansionati”.

| Cosa serve a ClamAV  | Dettaglio                                                                                                                                           |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Memoria              | 1,5-2 GB di RAM per le firme caricate; il doppio per pochi secondi durante il ricaricamento, a meno di disattivare il ricaricamento concorrente     |
| Aggiornamento firme  | `freshclam` scarica le firme più volte al giorno; serve accesso a Internet o un mirror interno per le installazioni isolate                         |
| Limite di dimensione | `StreamMaxLength`, `MaxFileSize` e `MaxScanSize` non vanno oltre i 4 GB, e il default di `StreamMaxLength` è 100 MB: vanno alzati in modo esplicito |
| Archivi              | ClamAV apre ZIP e simili entro limiti di profondità e numero di file; gli archivi cifrati non si possono ispezionare                                |
| Tempo                | Proporzionale alla dimensione; un file di qualche GB richiede minuti, quindi la scansione è asincrona                                               |

**Come si gestiscono i casi limite**

- **File oltre il limite di scansione**: con l’antivirus attivo, il limite per singolo file è di 2 GiB (sotto i 4 GB di ClamAV, con margine). Un trasferimento può comunque arrivare a 5 GiB con più file. L’admin può scegliere invece di accettare file più grandi marcandoli “non scansionato”, con un avviso visibile a chi scarica.
- **Archivi cifrati o non ispezionabili**: stessa scelta dell’admin, con default “accetta con avviso”.
- **File infetto**: cancellato subito, il trasferimento resta valido per gli altri file, il mittente riceve una notifica con il nome della minaccia e l’evento va nell’audit.
- **ClamAV non raggiungibile**: nuovi tentativi con attesa crescente; dopo 1 ora il file passa a “scansione fallita”, l’admin riceve un alert e decide se rilasciarlo o cancellarlo. Mai rilasciato in automatico.
- **Firme vecchie**: se `freshclam` non aggiorna da più di 24 ore, lo stato di salute dello scanner diventa degradato e parte un alert.

## Gestione dei link di download

Chi carica sceglie, per ogni trasferimento, tra due modalità. In entrambe nessuno scarica senza un codice OTP numerico ricevuto via email; cambia **chi** può riceverlo. L’admin decide quali modalità sono permesse sull’istanza e quale è proposta di default.

**Le due modalità**

|                       | Sicura                                                               | Standard                                                                                                             |
| --------------------- | -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Link                  | Uno per destinatario, legato alla sua email, non condivisibile       | Uno per il trasferimento, da copiare e condividere dove si vuole; i destinatari indicati lo ricevono anche via email |
| Chi riceve il codice  | Solo l’indirizzo legato al link, che non si può digitare né cambiare | Qualunque email digitata da chi apre il link                                                                         |
| Chi può scaricare     | Solo i destinatari inseriti dal mittente                             | Chiunque abbia il link e una casella email funzionante                                                               |
| Un link inoltrato     | Non serve: il codice arriva al destinatario originale                | Funziona: è lo scopo della modalità                                                                                  |
| Cosa vede il mittente | Per ogni destinatario: invio, verifica, file scaricati               | Elenco delle email verificate e dei loro download                                                                    |
| Revoca                | Del singolo destinatario o del trasferimento                         | Del link (tutti perdono l’accesso)                                                                                   |
| Default proposto      | Sì, è la modalità preselezionata                                     | Attivabile dall’admin e scelta dal mittente                                                                          |

In modalità standard il codice non autorizza: identifica. Serve a sapere chi ha scaricato con un’email verificata e a rendere costoso lo scaricamento automatico di massa.

**Forma e conservazione dei link**

- URL: `https://<host>/d/<token>`, con un token casuale di 128 bit (22 caratteri base64url) generato da `crypto.randomBytes(16)`.
- Nel database si salva solo `SHA-256(token)`: chi ruba il database non ottiene link validi.
- In modalità standard il mittente vede il link una volta, alla creazione, per copiarlo; poi può solo revocarlo e generarne uno nuovo.
- La modalità si sceglie alla creazione e non si cambia dopo: passare da sicura a standard allargherebbe l’accesso a link già inviati.
- Gli ID interni (UUIDv7) non sono mai un segreto e non bastano mai per scaricare.

**Il flusso di chi scarica**

1. Apre il link. La pagina mostra solo il nome del mittente, il numero di file e la dimensione totale; nessun nome di file prima della verifica. In modalità sicura mostra anche l’email del destinatario mascherata (`m***@dominio.it`).
2. Aprire il link **non invia nulla**. I filtri antiphishing delle email e le anteprime di Slack e Teams aprono i link da soli: un invio automatico manderebbe codici non richiesti.
3. Chiede il codice: in modalità sicura preme “Inviami il codice”; in modalità standard digita la propria email e supera un CAPTCHA. Il servizio genera un codice di 6 cifre con un generatore crittografico, lo salva come HMAC-SHA-256 e lo invia.
4. Inserisce il codice: valido 10 minuti, monouso, confrontato a tempo costante. Dopo 5 errori il codice viene annullato e ne serve uno nuovo.
5. Con il codice giusto, il BFF crea un **permesso di download** in un cookie `HttpOnly`, legato a quell’email, a quel trasferimento e a quel browser, valido 2 ore per completare e riprendere download grandi. Ora la pagina mostra l’elenco dei file.
6. Download del singolo file o di tutto come ZIP, in streaming e con `Range` per riprendere. Il contatore aumenta una sola volta per permesso e per file, alla prima richiesta che parte dal byte 0.

**Limiti contro gli abusi**

| Cosa                                                   | Limite                               | Modalità |
| ------------------------------------------------------ | ------------------------------------ | -------- |
| Invii del codice per link                              | 1 al minuto, 5 all’ora, 10 al giorno | sicura   |
| Invii del codice per link                              | 30 all’ora, 200 al giorno            | standard |
| Invii del codice alla stessa email, da tutta l’istanza | 5 all’ora                            | entrambe |
| Richieste di codice per IP                             | 10 all’ora, sempre con CAPTCHA       | standard |
| Tentativi per codice                                   | 5                                    | entrambe |
| Validità del codice                                    | 10 minuti                            | entrambe |
| Validità del permesso di download                      | 2 ore                                | entrambe |
| Verifiche fallite per IP                               | 30 all’ora, poi CAPTCHA              | entrambe |

In modalità sicura chi ha rubato un link può provare al massimo 50 codici al giorno su un milione di combinazioni, e ogni invio avvisa il vero destinatario. In modalità standard il rischio nuovo è un altro: usare la pagina per mandare email di codice a indirizzi altrui. Il limite per email di destinazione e il CAPTCHA lo contengono, e l’email non contiene testo scelto da chi la richiede.

**Stati del link**

| Stato       | Quando                                      | Cosa vede chi apre il link                         |
| ----------- | ------------------------------------------- | -------------------------------------------------- |
| `pending`   | File ancora in caricamento o in scansione   | Pagina “in preparazione”                           |
| `ready`     | Tutti i file pronti                         | Richiesta del codice, poi download                 |
| `exhausted` | Raggiunto il limite di download             | `410 Gone` con messaggio chiaro                    |
| `expired`   | Superata la scadenza                        | `410 Gone`; i file vengono cancellati entro un’ora |
| `revoked`   | Revocato dal mittente o bloccato dall’admin | `410 Gone`                                         |
| inesistente | Token sconosciuto                           | `404`                                              |

In modalità standard il limite di download conta il totale del trasferimento, non il singolo scaricatore.

**Cosa protegge e cosa no.** In modalità sicura link e codice viaggiano sulla stessa casella email: il codice dimostra il possesso della casella, non è un secondo fattore indipendente. Protegge da link inoltrati o trapelati, non da una casella compromessa. In modalità standard chiunque abbia il link può scaricare: va scelta solo per contenuti che si accetta di vedere circolare.

**Protezioni sulla pagina di download**

- `Referrer-Policy: no-referrer`, così il token non finisce nei log di siti terzi.
- `X-Robots-Tag: noindex, nofollow` e nessun elenco pubblico dei trasferimenti.
- Token, codici ed email non compaiono mai nei log in chiaro: il logger li maschera.
- L’email con il codice contiene solo il codice, senza link, per non abituare a cliccare link nelle email di verifica.
- I file sono serviti sempre come allegato, mai visualizzati nel browser (dettagli nella sezione sicurezza).

**Il mittente** scarica i propri file dall’area personale, già autenticato, senza codice.

**Default proposti**: modalità sicura preselezionata; modalità standard permessa dall’admin; scadenza 7 giorni, massimo 30; limite di download assente se non impostato; nessuna password sul trasferimento, perché il codice OTP la rende superflua.

**Dipendenza dall’email.** In entrambe le modalità, senza un SMTP funzionante nessuno scarica. Lo stato degli invii è visibile al mittente e all’admin, e l’avvio dell’istanza verifica la configurazione SMTP.

## Utenti: registrazione, accesso, sessioni e ruoli

Gli utenti accedono **senza password**: a ogni accesso ricevono un codice via email, oppure usano una passkey configurata al primo accesso. Le sessioni durano 6 ore e si possono revocare lato server in qualsiasi momento. Solo gli utenti registrati caricano file; i destinatari non hanno mai bisogno di un account.

**Implementazione (decisa).** L’autenticazione usa [Better Auth](https://www.better-auth.com/docs/integrations/fastify) dentro il servizio identity, con i dati nel nostro Postgres. Il plugin [Email OTP](https://better-auth.com/docs/plugins/email-otp) gestisce l’accesso con codice (lunghezza, scadenza, tentativi, codici salvati come hash, registrazione automatica disattivabile); il plugin [Passkey](https://better-auth.com/docs/plugins/passkey) gestisce le passkey. L’autorizzazione (proprietario e admin) la scriviamo noi in ogni servizio. La libreria resta isolata nel solo servizio identity.

**Modalità di registrazione** (impostazione dell’admin)

| Modalità                         | Chi può registrarsi                                                                    | Quando usarla                      |
| -------------------------------- | -------------------------------------------------------------------------------------- | ---------------------------------- |
| Solo su invito (default, deciso) | Chi riceve un invito email dall’admin, valido 7 giorni e monouso                       | Uso personale o aziendale          |
| Dominio consentito               | Chi ha un’email di uno dei domini indicati                                             | Aziende con dominio proprio        |
| Aperta                           | Chiunque, con CAPTCHA                                                                  | Istanze pubbliche, con quote basse |
| Solo OIDC                        | Chi accede con il provider di identità configurato (Keycloak, Google, Microsoft Entra) | Aziende con SSO                    |

In ogni modalità la registrazione automatica dal login è spenta: un’email sconosciuta non crea un account.

**Primo avvio.** Il primo admin si crea con un comando una tantum (`identity create-admin --email ...`) o con una variabile d’ambiente letta solo se non esiste ancora nessun admin. Nessuna password esiste, quindi nessuna password predefinita da cambiare.

**Il flusso di accesso**

1. L’utente invitato apre l’invito: l’email è già fissata dall’invito. Riceve un codice, lo inserisce e l’account è creato.
2. Subito dopo, l’app propone di **creare una passkey** (impronta, volto, PIN del dispositivo o chiave di sicurezza). Può rimandare.
3. Agli accessi successivi l’utente usa la passkey, se ne ha una su quel dispositivo; altrimenti inserisce l’email e riceve un nuovo codice.
4. Alla scadenza delle 6 ore, o dopo una revoca, si ripete il passo 3.

**Regole del codice di accesso**

| Regola                         | Valore                                                                        |
| ------------------------------ | ----------------------------------------------------------------------------- |
| Lunghezza                      | 6 cifre, da generatore crittografico                                          |
| Validità                       | 5 minuti, monouso                                                             |
| Tentativi                      | 3, poi il codice è annullato                                                  |
| Conservazione                  | solo come hash                                                                |
| Invii per email                | 1 al minuto, 5 all’ora                                                        |
| Richieste per IP               | 20 all’ora, poi CAPTCHA                                                       |
| Risposta per email sconosciute | identica a quella per email esistenti, anche nei tempi; nessuna email inviata |

L’email del codice contiene solo il codice, l’ora e il dispositivo che l’ha chiesto, senza link.

**Passkey**

- Configurabili al primo accesso e in seguito dal profilo; più passkey per utente (telefono, computer, chiave fisica), ognuna con un nome e revocabile.
- Resistenti al phishing: sono legate al dominio dell’istanza e non si possono inserire su un sito falso.
- **Obbligatorie per gli admin**: un account admin protetto solo dall’email sarebbe preso da chiunque violi quella casella.
- Se un utente perde tutte le passkey, torna al codice via email; l’admin può revocarle dal pannello.

**Sessioni (pattern BFF)**

- Nessun token nel browser: la sessione vive in Valkey (e in Postgres come registro) e il browser ha solo un cookie `__Host-sid` con `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`.
- Durata fissa di **6 ore** dall’accesso, configurabile; nessun rinnovo silenzioso oltre quel limite.
- Revoca lato server immediata: logout, chiusura di una sessione dall’elenco “dispositivi attivi”, revoca di tutte le sessioni, blocco dell’utente da parte dell’admin. La sessione revocata smette di funzionare alla richiesta successiva.
- ID di sessione rigenerato a ogni accesso; cambio dell’email dell’account e aggiunta o rimozione di passkey richiedono un accesso recente (meno di 10 minuti) e chiudono le altre sessioni.

**Identità verso i microservizi.** Il BFF, dopo aver verificato la sessione, allega a ogni messaggio NATS un token interno firmato (EdDSA, validità 60 secondi) con ID utente e ruolo. Ogni servizio verifica la firma e applica da sé i controlli di proprietà: un servizio non si fida mai di un ID utente scritto nel corpo della richiesta.

**Ruoli**

| Ruolo                  | Può                                                                                                                                                                                   |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Destinatario (anonimo) | Aprire un link, confermare il codice OTP e scaricare (in modalità sicura solo dal proprio link)                                                                                       |
| Utente                 | Gestire solo i propri trasferimenti, entro la propria quota                                                                                                                           |
| Admin                  | Gestire utenti, inviti, quote e impostazioni; bloccare trasferimenti; revocare sessioni e passkey; leggere l’audit. Non può scaricare i file altrui senza lasciare traccia nell’audit |

**Cosa accettiamo con l’accesso senza password.** Senza passkey, la sicurezza dell’account coincide con quella della sua casella email. È un compromesso consapevole: niente password da rubare, riutilizzare o indovinare, al prezzo di dipendere dall’email. Per questo le passkey sono proposte a tutti e obbligatorie per gli admin.

**Cancellazione dell’account.** Revoca subito tutti i link e le sessioni, cancella i file entro un’ora e anonimizza i dati entro 30 giorni; resta solo l’audit minimo previsto dalla policy.

## Policy: limiti, conservazione, contenuti e privacy

Ogni limite è una variabile d’ambiente con un default prudente; l’admin può alzarlo per utente. I file non restano mai oltre la scadenza, e i dati personali vengono conservati il meno possibile.

**Limiti e quote**

| Policy                                            | Default       | Configurabile da                         |
| ------------------------------------------------- | ------------- | ---------------------------------------- |
| Dimensione massima di un trasferimento            | 5 GiB         | admin, per istanza e per utente          |
| File per trasferimento                            | 100           | admin                                    |
| Spazio occupato per utente (trasferimenti attivi) | 20 GiB        | admin, per utente                        |
| Trasferimenti attivi per utente                   | 50            | admin                                    |
| Scadenza predefinita e massima                    | 7 e 30 giorni | admin; l’utente sceglie entro il massimo |
| Destinatari email per trasferimento               | 20            | admin                                    |
| Email inviate per utente al giorno                | 100           | admin                                    |
| Upload incompleto                                 | 24 ore        | admin                                    |

**Conservazione dei dati**

| Dato                                                  | Quanto resta                     | Poi                      |
| ----------------------------------------------------- | -------------------------------- | ------------------------ |
| File di un trasferimento scaduto, revocato o esaurito | massimo 1 ora                    | cancellato dallo storage |
| Pezzi di upload incompleti                            | 24 ore                           | cancellati               |
| Metadati di un trasferimento (nomi file, destinatari) | 30 giorni dopo la fine           | cancellati               |
| Indirizzi IP nei log applicativi                      | 14 giorni                        | cancellati               |
| Log di audit di sicurezza                             | 180 giorni                       | cancellati               |
| Account inattivo                                      | segnalato all’admin dopo 12 mesi | decide l’admin           |
| Backup del database                                   | 30 giorni                        | ruotati                  |

**Contenuti e abusi**

- Termini d’uso e politica d’uso accettabile come template modificabili dall’admin, accettati alla registrazione.
- Pulsante “Segnala abuso” su ogni pagina di download; la segnalazione arriva all’admin, che può bloccare il trasferimento e sospendere l’utente.
- Scansione antivirus facoltativa; se attiva, un file infetto non è mai scaricabile e il mittente viene avvisato.
- Nessun blocco per estensione del file (facile da aggirare); la difesa è servire tutto come allegato e mai eseguirlo o visualizzarlo.
- Per chi ospita un’istanza pubblica nell’UE, il Digital Services Act chiede un canale di segnalazione e una risposta tempestiva: il pulsante e il pannello admin coprono questo flusso.

**Privacy (GDPR)**

- Solo cookie tecnici (sessione, CSRF, permesso di download): non serve banner dei cookie.
- Nessun tracciamento di terze parti, nessun font o script da CDN esterne.
- Esportazione dei propri dati in JSON e cancellazione dell’account dalla pagina del profilo.
- Template di informativa privacy per l’admin, che resta il titolare del trattamento della propria istanza.
- Le email dei destinatari sono dati personali: usate solo per l’invio e cancellate con i metadati del trasferimento.

**Testi legali** (deciso): template inclusi nella prima versione, in italiano e inglese. Sono modelli da completare, non consulenza legale, e lo dicono in chiaro.

| Testo                      | Contenuto                                                                                                                                                | Note                                                             |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Termini d’uso              | Regole del servizio, responsabilità, sospensione degli account                                                                                           | Accettati alla registrazione                                     |
| Politica d’uso accettabile | Contenuti vietati (malware, materiale illegale, violazioni di copyright)                                                                                 | Richiamata nella pagina di segnalazione                          |
| Informativa privacy        | Titolare (l’admin dell’istanza), dati trattati, basi giuridiche, tempi di conservazione presi dalle tabelle di questa sezione, diritti degli interessati | Una versione anche per i destinatari, che non hanno account      |
| Nota sui cookie            | Solo cookie tecnici, elencati per nome e durata                                                                                                          | Nessun banner di consenso                                        |
| Procedura di segnalazione  | Come segnalare, tempi di risposta, cosa succede al contenuto                                                                                             | Copre la procedura di notifica e azione del Digital Services Act |
| Contatti                   | Chi gestisce l’istanza e come raggiungerlo                                                                                                               | Segnaposti obbligatori                                           |

- Finché l’admin non ha compilato i segnaposti (nome del titolare, indirizzo, contatto), il pannello mostra un avviso fisso.
- I testi sono versionati: per ogni utente si salvano versione accettata e data, e un cambio dei termini chiede una nuova accettazione al primo accesso.
- Per il progetto open source: `SECURITY.md` con il canale per segnalare vulnerabilità, `CODE_OF_CONDUCT.md` e `CONTRIBUTING.md`.

## Sicurezza e requisiti OWASP

Il riferimento è [OWASP ASVS 5.0](https://github.com/OWASP/ASVS) al livello 2, il livello indicato per applicazioni che trattano dati personali. Ogni requisito ASVS applicabile diventa una voce di una checklist nel repository, collegata al test o al controllo che lo verifica; una pull request che tocca un’area sensibile la aggiorna.

**Cosa proteggiamo e da chi**

| Bene                    | Minaccia principale                                                 | Difesa principale                                                                                                                            |
| ----------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| File caricati           | Accesso da chi non ha il link; link indovinati                      | Link salvato come hash, codice OTP via email in entrambe le modalità, link per destinatario in modalità sicura, permesso di download a tempo |
| Account utente          | Violazione della casella email, phishing                            | Nessuna password; codici brevi, monouso e hashati; passkey (obbligatorie per admin); sessioni di 6 ore revocabili                            |
| Istanza                 | Uso come hosting di malware o phishing                              | Registrazione su invito, quote, antivirus, segnalazione abusi                                                                                |
| Browser dei destinatari | File HTML o SVG malevoli eseguiti sul nostro dominio                | File sempre in allegato, `nosniff`, CSP `sandbox` sulle risposte di download                                                                 |
| Disponibilità           | Riempimento dello storage, connessioni lente, raffiche di richieste | Quote riservate in anticipo, limite 2 MiB, timeout, rate limit in Valkey                                                                     |
| Dati interni            | Un servizio compromesso legge tutto                                 | Schema e utente Postgres per servizio, permessi NATS per soggetto, NetworkPolicy                                                             |

**Mappa sulla [OWASP Top 10:2025](https://top10.owasp.org/2025/0x00_2025-Introduction/)**

| Rischio                                    | Controlli previsti                                                                                                                                                             |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A01 Broken Access Control                  | Ogni query filtra per proprietario nel servizio che possiede il dato; test automatici per ogni endpoint con utente sbagliato (BOLA, IDOR); deny by default sulle rotte del BFF |
| A02 Security Misconfiguration              | Header di sicurezza fissi nel BFF e in nginx; nessuna pagina di errore con stack trace; configurazione validata all’avvio, il servizio non parte se manca un segreto           |
| A03 Software Supply Chain Failures         | Lockfile pnpm, Renovate, `pnpm audit` e scansione Trivy in CI; SBOM per ogni immagine; immagini firmate con cosign; GitHub Actions bloccate per hash                           |
| A04 Cryptographic Failures                 | TLS ovunque verso l’esterno; NATS e Postgres con TLS in Kubernetes; segreti solo da variabili o Secret; cifratura dello storage lato server                                    |
| A05 Injection                              | Query parametrizzate, nessuna concatenazione SQL; validazione TypeBox con `additionalProperties: false`; nomi file normalizzati; nessun comando di shell costruito da input    |
| A06 Insecure Design                        | Questo documento, threat model per ogni nuova funzione, limiti e quote decisi a progetto e non dopo                                                                            |
| A07 Authentication Failures                | Sezione utenti: accesso senza password con codice email o passkey, sessioni server-side revocabili, risposte identiche per email esistenti e inesistenti                       |
| A08 Software or Data Integrity Failures    | Hash SHA-256 per pezzo e per file; eventi JetStream con schema versionato; immagini firmate e verificabili                                                                     |
| A09 Security Logging and Alerting Failures | Servizio audit append-only per accessi, codici richiesti, passkey aggiunte o rimosse, sessioni, revoche, azioni admin; alert su picchi di login falliti e di 404 sui link      |
| A10 Mishandling of Exceptional Conditions  | Errori sempre gestiti e tradotti in risposte RFC 9457 senza dettagli interni; nessuna eccezione lascia un upload a metà senza pulizia; chiusura ordinata dei servizi           |

Per le API vale in parallelo la OWASP API Security Top 10 2023: i punti chiave (autorizzazione per oggetto e per proprietà, consumo di risorse, inventario delle API) sono già coperti dalle righe A01, dai limiti di dimensione e da un’unica specifica OpenAPI generata dal BFF.

**Regole specifiche per i file**

- Nome file: normalizzazione Unicode NFC, rimozione di percorsi, caratteri di controllo e override bidirezionali (che camuffano `exe` come `pdf`), massimo 255 byte. Nello storage il file si chiama con il suo UUID, mai con il nome dato dall’utente.
- Risposte di download: `Content-Type: application/octet-stream`, `Content-Disposition: attachment; filename*=UTF-8''...` (RFC 6266), `X-Content-Type-Options: nosniff`, `Content-Security-Policy: sandbox`.
- Opzione per servire i download da un dominio separato, così un file malevolo non potrebbe mai leggere i cookie dell’app.
- Lo ZIP si genera in streaming con ZIP64, senza file temporanei; il server non decomprime mai nulla, quindi le zip bomb non sono un rischio.

**Header del frontend e del BFF**

- `Content-Security-Policy` stretta: `default-src 'self'`, script solo con nonce (supportato da Angular), `frame-ancestors 'none'`, `object-src 'none'`.
- `Strict-Transport-Security` di un anno, `Referrer-Policy: no-referrer`, `Permissions-Policy` restrittiva, `Cross-Origin-Opener-Policy: same-origin`.
- CSRF: cookie `SameSite=Lax` più token XSRF (supporto nativo di Angular) e controllo dell’header `Origin` su ogni richiesta che modifica dati.
- CORS disattivato: app e API sono sullo stesso dominio.

**Rate limit** (in Valkey, condivisi tra repliche)

| Azione                       | Limite           | Chiave       |
| ---------------------------- | ---------------- | ------------ |
| Login                        | 10 al minuto     | IP e account |
| Richiesta codice di accesso  | 5 all’ora        | IP           |
| Verifica del codice OTP      | 5 ogni 15 minuti | IP e link    |
| Apertura di link inesistenti | 30 al minuto     | IP           |
| Pezzi di upload              | 600 al minuto    | utente       |
| Altre API                    | 300 al minuto    | sessione     |

**Sicurezza tra i servizi**

- Nessun servizio è esposto: solo web e BFF passano dall’Ingress. In Kubernetes una NetworkPolicy permette solo le connessioni previste.
- NATS con un account per servizio e permessi publish e subscribe limitati ai soggetti necessari.
- Container non root, filesystem in sola lettura, nessuna capability Linux, immagini minime (distroless per Node).
- Segreti mai nelle immagini né nel repository; rotazione documentata delle chiavi di firma interne.

**Verifica continua**

- Analisi statica con CodeQL e Semgrep su ogni pull request.
- Scansione dipendenze e immagini (Trivy) che blocca la release con vulnerabilità alte o critiche risolvibili.
- DAST con OWASP ZAP sull’ambiente Compose avviato in CI.
- Test di autorizzazione automatici: per ogni endpoint, chiamate da anonimo, da altro utente e da admin.
- Fuzzing dell’API dei pezzi (indici, dimensioni, hash, ordine) prima della prima release.
- File `SECURITY.md` con canale privato per le segnalazioni e advisory di GitHub.

## Dati e persistenza

Postgres contiene i metadati, l’adapter di storage i file, Valkey solo dati che si possono perdere senza danni gravi, NATS gli eventi in transito. Ogni servizio migra il proprio schema con un job dedicato prima del rilascio, mai all’avvio di ogni replica.

**Entità principali**

| Schema         | Tabelle                                                                            | Note                                                                                                                       |
| -------------- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `identity`     | `users`, `sessions`, `passkeys`, `verifications`, `invites`                        | Tabelle gestite dalla libreria di autenticazione scelta, più inviti e impostazioni                                         |
| `transfer`     | `transfers`, `files`, `links`, `recipients`, `quota_reservations`, `abuse_reports` | `links.token_hash` univoco; stato come enum con transizioni controllate                                                    |
| `upload`       | `upload_sessions`, `chunks`                                                        | Un record per pezzo con indice, dimensione e SHA-256                                                                       |
| `download`     | `otp_challenges`, `download_grants`, `download_events`                             | Eventi senza IP dopo 14 giorni                                                                                             |
| `notification` | `outbox`, `deliveries`                                                             | Coda persistente delle email con tentativi                                                                                 |
| `audit`        | `security_events`                                                                  | Solo inserimenti: l’utente Postgres del servizio non ha UPDATE né DELETE, la pulizia la fa retention con un ruolo dedicato |

**Scelte trasversali**

- ID: UUIDv7, ordinabili nel tempo e non sequenziali.
- Date sempre in UTC (`timestamptz`); il fuso orario si applica solo nel frontend e nelle email.
- Eventi affidabili con il pattern **outbox**: il servizio scrive dato ed evento nella stessa transazione, poi un processo pubblica su JetStream. Così un evento non va perso se NATS è giù per un momento.
- Consumer idempotenti: ogni evento ha un ID e chi lo riceve ignora quelli già elaborati.
- Migrazioni in SQL puro versionato, eseguite da un job (`migrate`) con un utente Postgres che ha i permessi DDL; il servizio a regime usa un utente senza DDL.
- Valkey: sessioni, permessi di download, contatori di rate limit, cache di letture frequenti (stato del link). Persistenza AOF attiva così un riavvio non disconnette tutti.
- JetStream: uno stream per dominio (`TRANSFER`, `UPLOAD`, `FILE`, `SECURITY`), conservazione di 7 giorni, consumer durevoli.
- Storage dei file: un container Azure o una cartella su disco, con prefissi `staging/` e `files/`; retention pulisce gli upload incompleti dopo 24 ore e su Azure i blocchi non confermati spariscono comunque dopo 7 giorni.

**Backup e ripristino**

- Postgres: dump giornaliero più archiviazione WAL per il ripristino puntuale; procedura documentata e provata.
- File: soft delete di Azure o snapshot del volume, facoltativi; i file sono temporanei, quindi il backup dei file è una scelta dell’admin.
- Valkey e NATS non richiedono backup: si ricostruiscono.

**Predisposizioni per le funzioni future (decise).** Tre funzioni arriveranno dopo la prima versione, ma il modello dati le prevede già, così non serviranno migrazioni invasive.

| Funzione                           | Cosa fa                                                                                                                                                   | Cosa entra già nel modello dati della v1                                                                                                                                                                                        |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cartelle                           | Un trasferimento contiene cartelle e sottocartelle; il destinatario le vede come albero e lo ZIP ne conserva la struttura                                 | Colonna `files.relative_path` (es. `progetto/img/logo.png`); l’albero si ricava dai percorsi, senza una tabella di cartelle                                                                                                     |
| Caricamento drag and drop dal PC   | Si trascinano file e cartelle intere nella pagina di upload                                                                                               | Niente di nuovo lato server: il frontend legge le cartelle trascinate e compila `relative_path` per ogni file                                                                                                                   |
| Richieste di caricamento a esterni | Un utente registrato crea una richiesta con messaggio, scadenza e spazio massimo; chi la riceve carica i file senza account, dopo un codice OTP via email | `transfers.origin` (`direct` o `request`) e `transfers.upload_request_id`; `upload_sessions.uploader_type` (`user` o `guest`) e `uploader_email`; tabella `otp_challenges` generica con uno scopo (`download` o `guest_upload`) |

**Regole per i percorsi delle cartelle**

- Validati sul server: niente `..`, niente percorsi assoluti, niente caratteri di controllo; ogni segmento normalizzato come i nomi file, al massimo 255 byte; profondità massima 32 livelli, percorso intero al massimo 1.024 caratteri.
- Nello ZIP gli stessi percorsi già validati, così chi lo estrae non può vedersi scrivere file fuori dalla cartella scelta (zip slip).
- Con le cartelle il limite di 100 file per trasferimento è basso: proposta di portarlo a 1.000, sempre configurabile.

**Regole per le richieste di caricamento**

- Riusano le due modalità dei link: **sicura** (link per ciascun invitato, codice solo alla sua email) o **standard** (link condivisibile, codice a qualunque email).
- L’ospite può solo caricare nella richiesta che ha aperto: un permesso a tempo legato a richiesta ed email, nessun accesso a file altrui né ai propri dopo l’invio.
- I file finiscono in un trasferimento del richiedente e pesano sulla sua quota; ogni richiesta ha uno spazio massimo e una scadenza.
- Il richiedente riceve una notifica a ogni caricamento e scarica dall’area personale.
- Sono il punto più esposto della piattaforma, perché chi carica non è un utente fidato: con le richieste attive l’antivirus è fortemente consigliato e i limiti per IP ed email valgono come nel download.

## Osservabilità e operatività

Ogni servizio espone gli stessi endpoint e produce log, metriche e tracce nello stesso formato, grazie al kit comune. Chi installa può collegare il proprio stack di monitoraggio senza modificare il codice.

- **Log**: JSON con pino, un ID di correlazione per richiesta propagato via HTTP e header NATS; password, token, cookie e header `Authorization` mascherati.
- **Tracce**: OpenTelemetry su HTTP, NATS e Postgres, esportate via OTLP solo se configurato.
- **Metriche**: formato Prometheus su `/metrics` (porta interna): richieste, latenze, pezzi ricevuti, byte trasferiti, code JetStream, errori.
- **Health**: `/healthz` (il processo è vivo) e `/readyz` (le dipendenze rispondono), usati da Kubernetes e da Compose.
- **Chiusura ordinata**: al segnale di stop il servizio smette di accettare richieste, finisce quelle in corso entro 25 secondi e chiude le connessioni.
- **Alert consigliati**: errori 5xx sopra l’1%, consumer JetStream in ritardo, storage oltre l’80%, picchi di login falliti, email non consegnate.
- **Runbook** nel repository per: ripristino da backup, rotazione delle chiavi, blocco di un utente abusivo, risposta a una segnalazione.

**Obiettivi di servizio (SLO, deciso)**. Valgono per i profili medium e large; nel profilo small sono un riferimento, non un impegno. Si misurano dal lato server su 30 giorni.

| Indicatore                                                                  | Obiettivo        |
| --------------------------------------------------------------------------- | ---------------- |
| Disponibilità di pagina di download e API di download (risposte non `5xx`)  | 99,5%            |
| Pezzi di upload accettati al primo tentativo, esclusi gli errori del client | 99,9%            |
| Latenza delle API JSON, 95° percentile                                      | sotto 300 ms     |
| Tempo di elaborazione di un pezzo nel server, 95° percentile                | sotto 500 ms     |
| Da “upload completato” a `ready` per 1 GiB senza antivirus, 95° percentile  | sotto 60 secondi |
| Email con codice consegnata al relay, 95° percentile                        | sotto 30 secondi |

Gli alert partono quando il margine di errore del mese si consuma troppo in fretta (alert su burn rate), non a ogni singolo errore.

**Dashboard incluse**: file Grafana nel repository e, se l’utente lo attiva, `ServiceMonitor` e `PrometheusRule` nel chart Helm. Sei pannelli: panoramica, upload, download, email, infrastruttura (NATS, Postgres, Valkey, storage), sicurezza (accessi falliti, codici richiesti, link inesistenti, segnalazioni).

## Distribuzione: immagini, CI, Docker Compose e Kubernetes

Chi installa non compila nulla: scarica immagini firmate da un registry pubblico e le avvia con Compose o con un chart Helm. La CI pubblica immagini e chart a ogni release.

**Struttura del monorepo**

- `apps/web` (Angular) e `apps/bff` (Fastify)
- `services/<nome>` per ogni microservizio
- `packages/contracts` (schemi e tipi condivisi) e `packages/service-kit` (avvio, log, health, NATS, Postgres, Valkey)
- `deploy/compose` e `deploy/helm`
- `docs/` con questo documento, le decisioni architetturali (ADR) e la checklist ASVS

**Immagini**

- Una immagine per componente, `ghcr.io/rommelandrea/tramuda-<servizio>`, per `amd64` e `arm64` (così gira anche su un Raspberry Pi o un Mac).
- Tag: versione semantica (`1.4.2`, `1.4`, `1`) e SHA del commit; mai solo `latest` in produzione.
- Base Node distroless, utente non root, nessuna shell; nginx non privilegiato per il frontend.
- Firma cosign, SBOM e attestazione di provenienza allegate a ogni immagine.

**Pipeline CI (GitHub Actions)**

1. Su ogni pull request: lint, type check, test unitari e di integrazione, CodeQL, Semgrep, audit delle dipendenze. Si compilano solo i pacchetti toccati.
2. Sul ramo principale: build di tutte le immagini, scansione Trivy, avvio dello stack Compose, test end-to-end e ZAP.
3. Su un tag di release: pubblicazione di immagini firmate e del chart Helm (come artefatto OCI nello stesso registry), note di rilascio generate dai commit.

**Docker Compose**

- Un `compose.yaml` e un `.env.example`: l’utente imposta dominio, email dell’admin e segreti, poi `docker compose up -d`.
- Include Postgres, NATS, Valkey, un volume per i file (o Azure Blob indicato nelle variabili), Caddy come reverse proxy con HTTPS automatico e il limite di 2 MiB; ClamAV con un profilo facoltativo.
- Un servizio `migrate` che parte prima degli altri e termina.
- Uno script genera i segreti casuali al primo avvio se mancano.

**Kubernetes con Helm (deploy principale)**

- Un unico chart che installa tutto: web, BFF, tutti i microservizi, più Postgres, NATS con JetStream, Valkey, un volume persistente per i file (adapter disco locale) e, se attivato, ClamAV. Con `helm install` e un file di values minimo (dominio, email dell’admin, SMTP) l’istanza funziona.
- Per la produzione il values consigliato usa Azure Blob Storage: si imposta `storage.driver: azure` con account e container, e il volume dei file non viene creato.
- L’infrastruttura usa i chart ufficiali dei progetti dove esistono (NATS, Valkey) e, altrove, StatefulSet semplici scritti da noi con le immagini ufficiali (Postgres, ClamAV). Niente chart di terze parti le cui immagini possono cambiare licenza o sparire.
- Ogni componente di infrastruttura ha `enabled: true` di default. **In una fase successiva** l’utente potrà spegnerlo e indicare un proprio servizio esterno nei values (Postgres gestito, NATS esistente). Il codice è pronto fin da subito: legge solo URL e credenziali da variabili.
- Job Helm prima dell’installazione e di ogni upgrade: migrazioni del database, preparazione dello storage e dei soggetti NATS, creazione del primo admin.
- Volumi persistenti per Postgres, JetStream, Valkey e file, con StorageClass e dimensioni configurabili. Con il disco locale e più repliche serve una StorageClass `ReadWriteMany`; di default i servizi che toccano i file hanno una replica.
- Ingress con limite del corpo a 2 MiB, HPA e PodDisruptionBudget per i servizi stateless.
- `securityContext` restrittivo e NetworkPolicy predefinite. I segreti si generano al primo install se non forniti e si conservano agli upgrade; in alternativa si usano Secret esistenti o External Secrets.
- Chart pubblicato come artefatto OCI nello stesso registry delle immagini e testato in CI su un cluster kind a ogni release.

**Configurazione**: all’installazione con variabili d’ambiente o valori Helm, validate all’avvio con uno schema; a runtime dal pannello admin, sotto i tetti fissati all’installazione (dettagli nella sezione Configurazione).

**Profili di dimensionamento.** Le risorse dipendono dal carico, quindi Helm e Compose offrono tre profili pronti (`profile: small | medium | large`). I valori sono stime iniziali, da confermare con i test di carico prima della prima release.

| Profilo | Carico tipico                                          | Repliche                    | CPU                    | RAM        | Note                                                         |
| ------- | ------------------------------------------------------ | --------------------------- | ---------------------- | ---------- | ------------------------------------------------------------ |
| Small   | Pochi utenti, qualche trasferimento al giorno          | 1 per servizio              | 1 vCPU (2 consigliate) | circa 2 GB | Va bene una VM piccola o un Raspberry Pi 5 da 4 GB           |
| Medium  | Decine di utenti, centinaia di trasferimenti al giorno | 2 per i servizi senza stato | 4 vCPU                 | 8 GB       | Alta disponibilità di base, aggiornamenti senza interruzioni |
| Large   | Organizzazioni grandi, upload paralleli continui       | HPA da 2 a 10               | 8+ vCPU su più nodi    | 16+ GB     | Postgres gestito e Azure Blob consigliati                    |

Con l’antivirus attivo si aggiungono circa 2 GB di RAM in ogni profilo. Lo storage dei file è a parte: va dimensionato sulle quote e sulle scadenze scelte.

Cosa rende leggero il profilo small:

- Una sola replica per servizio, niente HPA né PodDisruptionBudget.
- Richieste di risorse basse (50m di CPU e 96 MiB per ogni servizio Node) e heap di Node limitato con `--max-old-space-size`.
- Postgres, NATS e Valkey configurati con poca memoria (cache e buffer ridotti, JetStream su file).
- Antivirus spento, come da default.
- La maggior parte della memoria va agli 11 processi Node (circa 70-90 MB ciascuno a riposo). Se servisse scendere ancora, una possibile evoluzione è un’immagine “all-in-one” che avvia tutti i servizi nello stesso processo; il codice lo permette perché i servizi parlano solo via NATS e HTTP.

## Qualità e test

Una modifica entra nel ramo principale solo se passa tutti i controlli automatici e una revisione; i test di integrazione usano servizi veri, non simulati.

| Livello        | Strumento                                                 | Cosa copre                                                                                                           |
| -------------- | --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Statico        | TypeScript `strict`, linter, formattazione automatica     | Tipi, errori comuni, stile uniforme                                                                                  |
| Unitario       | Vitest                                                    | Logica di dominio: policy, stati del trasferimento, validazione nomi file                                            |
| Integrazione   | Vitest con Testcontainers (Postgres, NATS, Valkey, MinIO) | Ogni servizio con le sue dipendenze reali, migrazioni comprese                                                       |
| Contratto      | Schemi in `packages/contracts`                            | Ogni soggetto NATS ed evento ha uno schema versionato; produttori e consumatori sono testati contro lo stesso schema |
| Autorizzazione | Suite dedicata                                            | Ogni endpoint chiamato da anonimo, altro utente, utente proprietario e admin                                         |
| End-to-end     | Playwright                                                | Registrazione, upload di file grandi con interruzione e ripresa, download, revoca                                    |
| Carico         | k6                                                        | 50 upload paralleli da 1 GiB senza crescita di memoria nei servizi                                                   |
| Sicurezza      | CodeQL, Semgrep, Trivy, ZAP, fuzzing                      | Sezione sicurezza                                                                                                    |

**Regole di lavoro**

- Commit convenzionali, per generare versioni e note di rilascio in automatico.
- Una decisione architetturale importante = un ADR breve in `docs/adr`.
- Copertura minima dell’80% sulle righe dei servizi, misurata ma non usata come unico criterio.
- Definizione di “fatto”: test, documentazione, voce della checklist ASVS aggiornata, nessuna vulnerabilità nota alta o critica.

## Configurazione: installazione, pannello admin, singolo utente

La configurazione ha tre livelli. L’installazione fissa infrastruttura, segreti e **tetti massimi**; l’admin, dal pannello, sceglie i valori effettivi sotto quei tetti; per singoli utenti l’admin può fare eccezioni, sempre sotto i tetti. Così chi installa resta in controllo di costi e sicurezza, e chi amministra non deve ridistribuire per cambiare una quota.

| Livello       | Dove vive                                                               | Chi lo cambia       | Quando ha effetto            |
| ------------- | ----------------------------------------------------------------------- | ------------------- | ---------------------------- |
| Installazione | Variabili d’ambiente (prefisso `TRAMUDA_`), valori Helm, file `.env`    | Chi installa        | Al riavvio o al nuovo deploy |
| Istanza       | Tabella `settings` nello schema del servizio che possiede il dato       | Admin, dal pannello | Entro 60 secondi             |
| Utente        | Tabella `user_overrides` nello schema del servizio che possiede il dato | Admin, dal pannello | Entro 60 secondi             |

**Cosa sta a ogni livello**

| Impostazione                                           | Installazione                            | Istanza (admin) | Utente (admin) | Servizio proprietario         |
| ------------------------------------------------------ | ---------------------------------------- | --------------- | -------------- | ----------------------------- |
| Connessioni a Postgres, NATS, Valkey, storage, SMTP    | sì                                       | no              | no             | tutti                         |
| Segreti e chiavi                                       | sì                                       | no              | no             | tutti                         |
| Dominio, dominio separato per i download               | sì                                       | no              | no             | bff                           |
| Antivirus attivo                                       | sì                                       | no              | no             | scanner                       |
| Limite del corpo delle richieste, dimensione del pezzo | sì (deve coincidere con Ingress e proxy) | no              | no             | bff, upload                   |
| Provider OIDC                                          | sì                                       | attivazione sì  | no             | identity                      |
| Modalità di registrazione                              | default                                  | sì              | no             | identity                      |
| Durata della sessione                                  | tetto                                    | sì              | no             | identity                      |
| Modalità di link permesse (sicura, standard)           | tetto                                    | sì              | sì             | transfer                      |
| Dimensione massima trasferimento e file                | tetto                                    | sì              | sì             | transfer                      |
| Quota di spazio, trasferimenti attivi                  | tetto                                    | sì              | sì             | transfer                      |
| Scadenza predefinita e massima                         | tetto                                    | sì              | sì             | transfer                      |
| File non scansionati ammessi                           | no                                       | sì              | no             | transfer                      |
| Limiti di invio email e codici                         | tetto                                    | sì              | no             | notification, download        |
| Testi di termini d’uso e privacy                       | no                                       | sì              | no             | bff (file statici versionati) |

**Regole**

- Ogni servizio possiede le impostazioni dei propri dati: nessun servizio “settings” centrale. Il pannello admin è una schermata del BFF che compone le impostazioni di più servizi via NATS.
- Un valore di istanza o utente oltre il tetto viene rifiutato con un errore che indica il tetto; se un tetto viene abbassato con un nuovo deploy, i valori sopra di esso valgono come il tetto e il pannello lo segnala.
- Le impostazioni si leggono da una cache in memoria di 60 secondi; una modifica pubblica `settings.changed` e le repliche svuotano subito la cache.
- Ogni modifica finisce nell’audit con valore precedente, nuovo valore e autore.
- All’avvio ogni servizio valida le proprie variabili con uno schema e si ferma con un messaggio chiaro se manca qualcosa. I segreti si possono passare anche come file (`TRAMUDA_..._FILE`), come fanno i Secret di Kubernetes e Docker.
- La documentazione elenca ogni variabile con tipo, default e livello, generata dallo stesso schema.

## Macchine a stati

Ogni entità con un ciclo di vita ha stati e transizioni fissi, applicati dal servizio che la possiede. Una transizione è un `UPDATE ... WHERE stato = <atteso>` nella stessa transazione dell’evento in outbox: se due richieste arrivano insieme, una sola vince e l’altra riceve un errore `409`.

**Trasferimento** (servizio transfer)

| Da                                                       | Evento                                                 | A                | Effetti                                                                 |
| -------------------------------------------------------- | ------------------------------------------------------ | ---------------- | ----------------------------------------------------------------------- |
| —                                                        | creazione                                              | `uploading`      | Quota riservata, sessioni di upload aperte                              |
| `uploading`                                              | tutti i file ricevuti                                  | `processing`     | Parte la ricomposizione                                                 |
| `uploading`                                              | 24 ore senza completamento                             | `abandoned`      | Staging cancellato, quota liberata, mittente avvisato                   |
| `processing`                                             | ogni file in uno stato finale e almeno uno scaricabile | `ready`          | Email ai destinatari; **la scadenza parte da qui**                      |
| `processing`                                             | nessun file scaricabile                                | `failed`         | Mittente avvisato con il motivo per file                                |
| `ready`                                                  | scadenza raggiunta                                     | `expired`        | Link chiusi                                                             |
| `ready`                                                  | limite di download raggiunto                           | `exhausted`      | Link chiusi                                                             |
| `uploading`, `processing`, `ready`                       | revoca del mittente                                    | `revoked`        | Upload interrotti, link chiusi                                          |
| `uploading`, `processing`, `ready`                       | blocco dell’admin                                      | `blocked`        | Link chiusi; file conservati per l’indagine fino alla scadenza naturale |
| `blocked`                                                | sblocco dell’admin                                     | stato precedente | Link riaperti se non scaduto                                            |
| `abandoned`, `failed`, `expired`, `exhausted`, `revoked` | entro 1 ora                                            | `purged`         | File cancellati; metadati cancellati dopo 30 giorni                     |

**File** (servizi upload, assembler, scanner)

| Stato             | Significato                                                                                | Scaricabile    |
| ----------------- | ------------------------------------------------------------------------------------------ | -------------- |
| `uploading`       | Pezzi in arrivo                                                                            | no             |
| `assembling`      | Ricomposizione e calcolo dello SHA-256                                                     | no             |
| `scanning`        | Antivirus in corso                                                                         | no             |
| `ready`           | Pulito                                                                                     | sì             |
| `unscanned`       | Antivirus spento, file oltre il limite di scansione o archivio cifrato, ammesso dall’admin | sì, con avviso |
| `infected`        | Minaccia trovata; file cancellato subito                                                   | no             |
| `scan_failed`     | Antivirus non raggiungibile per 1 ora; l’admin rilascia (`ready`) o cancella               | no             |
| `assembly_failed` | Dimensione o hash non corrispondono                                                        | no             |
| `rejected`        | Oltre il limite di scansione e l’admin non ammette file non scansionati                    | no             |

**Sessione di upload** (servizio upload): `open` → `completing` → `completed`. Da `open` si passa a `expired` dopo 24 ore e da `open` o `completing` ad `aborted` per revoca o annullamento. I pezzi si accettano solo in `open`; in ogni altro stato la risposta è `410` e il browser smette di inviare.

**Codice OTP** (servizio download): `issued` → `verified`, oppure `exhausted` dopo 5 errori, `expired` dopo 10 minuti, `superseded` quando ne viene chiesto uno nuovo per lo stesso link ed email. Vale sempre solo l’ultimo codice emesso.

**Permesso di download.** Vale 2 ore, ma a ogni richiesta si ricontrolla lo stato del trasferimento e del link: dopo revoca, blocco o scadenza le nuove richieste ricevono `410`, anche con un permesso ancora valido. I download già in corso terminano. La cancellazione dei file attende 1 ora dalla chiusura proprio per non troncarli.

**Casi incrociati**

| Situazione                                       | Comportamento                                                                                                 |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| Revoca durante l’upload                          | Sessioni `aborted`, pezzi in arrivo rifiutati con `410`, staging cancellato, quota liberata                   |
| Scadenza mentre l’antivirus lavora               | Non succede: la scadenza parte solo da `ready`                                                                |
| Utente cancellato con trasferimenti attivi       | Tutti `revoked`, poi `purged`                                                                                 |
| Limite di download raggiunto durante un download | Il download in corso termina; i successivi ricevono `410`                                                     |
| Admin blocca durante l’upload                    | Come la revoca, ma lo stato resta `blocked` per l’audit                                                       |
| Ricomposizione fallita per un solo file          | Quel file è `assembly_failed`; il trasferimento va a `ready` con gli altri file e il mittente può ricaricarlo |

## Catalogo dei contratti

Tutti i contratti vivono nel pacchetto `contracts` come schemi TypeBox, da cui si generano JSON Schema, tipi TypeScript e documentazione. Un servizio non può pubblicare o accettare un messaggio che non sia nel catalogo: la validazione avviene in uscita e in entrata.

**Nomi dei soggetti NATS**

- Richieste sincrone (request/reply, core NATS): `tramuda.<servizio>.v<N>.<azione>`, per esempio `tramuda.transfer.v1.create`. Timeout 2 secondi; nuovi tentativi solo per le letture.
- Eventi (JetStream): `evt.<dominio>.<evento>.v<N>`, per esempio `evt.transfer.ready.v1`. Uno stream per dominio, conservazione 7 giorni, consumer durevoli e idempotenti.

**Busta comune degli eventi**: `id` (UUIDv7, usato per scartare i duplicati), `type`, `source` (servizio), `time`, `subject` (ID dell’entità), `traceparent` (per il tracing), `data`. È il formato di CloudEvents, così strumenti esterni possono leggerlo.

**Eventi**

| Evento                                                                                     | Produttore              | Consumatori                              |
| ------------------------------------------------------------------------------------------ | ----------------------- | ---------------------------------------- |
| `transfer.created`, `transfer.ready`, `transfer.failed`, `transfer.updated`                | transfer                | notification, audit                      |
| `transfer.revoked`, `transfer.blocked`, `transfer.expired`, `transfer.exhausted`           | transfer                | upload, download, notification, audit    |
| `transfer.expiring`                                                                        | retention               | notification                             |
| `transfer.purged`                                                                          | retention               | audit                                    |
| `upload.completed`                                                                         | upload                  | assembler                                |
| `file.assembled`, `file.assembly_failed`                                                   | assembler               | transfer, scanner                        |
| `file.scanned` (esito nel campo `result`)                                                  | scanner                 | transfer, notification, audit            |
| `file.downloaded`                                                                          | download                | transfer, notification, audit            |
| `user.invited`, `user.registered`, `user.deleted`                                          | identity                | notification, transfer, audit            |
| `settings.changed`                                                                         | ogni servizio           | le repliche dello stesso servizio, audit |
| `security.*` (accessi, codici chiesti e falliti, passkey, sessioni revocate, azioni admin) | identity, download, bff | audit                                    |

**Richieste sincrone principali**

| Soggetto                                                            | Chi chiama    | Scopo                                                                        |
| ------------------------------------------------------------------- | ------------- | ---------------------------------------------------------------------------- |
| `tramuda.identity.v1.session.get`                                   | bff           | Valida la sessione a ogni richiesta, senza cache, così la revoca è immediata |
| `tramuda.transfer.v1.create`, `.get`, `.list`, `.revoke`, `.extend` | bff           | Gestione dei trasferimenti                                                   |
| `tramuda.transfer.v1.link.resolve`                                  | bff, download | Da token a trasferimento e destinatario                                      |
| `tramuda.download.v1.otp.request`, `.otp.verify`                    | bff           | Codici dei destinatari                                                       |
| `tramuda.upload.v1.status`                                          | bff           | Pezzi ricevuti, per la ripresa                                               |
| `tramuda.<servizio>.v1.settings.get`, `.settings.set`               | bff           | Pannello admin                                                               |

Gli endpoint di Better Auth (`/api/auth/*`) sono l’unica eccezione: il BFF li inoltra via HTTP interno al servizio identity, perché la libreria espone un gestore HTTP.

**API HTTP del BFF**

- Specifica OpenAPI 3.1 generata dagli schemi delle rotte, pubblicata con la documentazione e verificata in CI: una modifica che rompe la compatibilità fa fallire la build.
- Prefisso `/api/v1`; errori sempre nel formato RFC 9457 (`application/problem+json`) con un codice stabile per la traduzione nel frontend.
- Paginazione a cursore; header `Idempotency-Key` sulle creazioni, così un doppio clic o un nuovo tentativo non creano due trasferimenti.

**Regole di versione**: aggiungere un campo facoltativo non cambia versione; togliere o cambiare un campo richiede `v<N+1>`, pubblicata in parallelo alla precedente per almeno una release, finché tutti i consumatori sono aggiornati.

**API pubblica con token** (deciso): non nella prima versione, ma predisposta. L’API del BFF è già documentata e stabile in `/api/v1`; nella versione successiva si aggiungono i token personali per script, CLI e integrazioni.

- Token creati dall’utente nel profilo, mostrati una sola volta, salvati come hash, con scadenza massima di un anno e permessi limitati (`transfers:read`, `transfers:write`).
- Stesse API e stessi controlli della sessione: il middleware di autenticazione del BFF accetta fin dalla v1 “sessione oppure token”, e la protezione CSRF si applica solo alle richieste con cookie.
- Una CLI ufficiale (`tramuda send file.zip --to ...`) usa le stesse API e lo stesso protocollo a pezzi.
- Tabella `api_tokens` prevista nello schema identity, vuota nella v1.

## Lavori con più repliche

Con due o più repliche dello stesso servizio, tre tipi di lavoro rischiano di girare due volte: i job periodici, la pubblicazione degli eventi dall’outbox e il consumo degli eventi. Ognuno ha una regola, e in più ogni lavoro è idempotente: rifarlo due volte non produce danni.

**Job periodici.** Li avvia il servizio retention con uno scheduler interno; non si usano i CronJob di Kubernetes, che in Docker Compose non esistono. Prima di ogni esecuzione la replica prende un **lease** nel key-value di NATS (bucket `locks`, una chiave per job, scadenza pari al doppio del periodo): solo chi lo ottiene esegue. Retention non tocca i dati altrui: chiede al servizio proprietario di fare il lavoro, che lo esegue a lotti con `SELECT ... FOR UPDATE SKIP LOCKED`.

| Job                                                                      | Ogni        | Servizio che esegue        |
| ------------------------------------------------------------------------ | ----------- | -------------------------- |
| Trasferimenti scaduti o esauriti                                         | 1 minuto    | transfer                   |
| Upload abbandonati dopo 24 ore                                           | 15 minuti   | upload, transfer           |
| Cancellazione dei file chiusi da più di 1 ora                            | 5 minuti    | transfer, storage          |
| File in `scan_failed` da segnalare                                       | 5 minuti    | transfer                   |
| Avviso di scadenza imminente (24 ore prima)                              | 1 ora       | transfer, notification     |
| Cancellazione dei metadati dopo 30 giorni                                | giornaliero | transfer, upload, download |
| Anonimizzazione degli IP dopo 14 giorni                                  | giornaliero | download, audit            |
| Pulizia dell’audit dopo 180 giorni                                       | giornaliero | audit                      |
| Riconciliazione storage-database (file senza record e record senza file) | giornaliero | transfer                   |

**Outbox.** Ogni replica legge le righe da pubblicare con `FOR UPDATE SKIP LOCKED`, quindi due repliche non prendono la stessa riga. Ogni messaggio porta l’header `Nats-Msg-Id` uguale all’ID dell’evento: JetStream scarta i doppioni entro la sua finestra di deduplicazione.

**Consumo degli eventi.** Le repliche di un servizio condividono lo stesso consumer durevole, quindi ogni evento arriva a una sola di esse. La conferma (`ack`) parte solo a lavoro finito; dopo 5 tentativi falliti l’evento va in uno stream `DLQ` e parte un alert. Il consumatore registra gli ID già elaborati per 7 giorni, come la conservazione degli stream.

## Chiavi e segreti

Ogni chiave applicativa vive in un **portachiavi** con un identificativo (`kid`): si firma sempre con la chiave corrente e si verifica con la corrente e la precedente. Così una rotazione non disconnette nessuno e non invalida link o codici in corso.

| Chiave                          | Uso                           | Tipo                   | Vita massima di ciò che protegge | Rotazione consigliata      |
| ------------------------------- | ----------------------------- | ---------------------- | -------------------------------- | -------------------------- |
| Segreto di Better Auth          | Firma dei cookie di sessione  | casuale 256 bit        | 6 ore                            | ogni 90 giorni             |
| Chiave dei token interni        | Firma dei token BFF → servizi | coppia EdDSA (Ed25519) | 60 secondi                       | ogni 30 giorni             |
| Chiave dei permessi di download | Firma dei cookie di download  | HMAC-SHA-256           | 2 ore                            | ogni 90 giorni             |
| Chiave dei codici OTP           | HMAC dei codici salvati       | HMAC-SHA-256           | 10 minuti                        | ogni 90 giorni             |
| Chiave CSRF                     | Token XSRF                    | HMAC-SHA-256           | sessione                         | con il segreto di sessione |

I token dei link non hanno una chiave: sono casuali a 128 bit e si salvano con un semplice SHA-256, quindi nessuna rotazione li invalida.

**Credenziali di infrastruttura**: utenti Postgres (uno per servizio più uno per le migrazioni), credenziali NATS per servizio (NKey), password di Valkey, credenziali di Azure o nessuna con Workload Identity, credenziali SMTP. Certificati TLS da cert-manager su Kubernetes e da Caddy in Compose.

**Dove vivono.** In Kubernetes come Secret, generati dal chart al primo install se non forniti e conservati agli upgrade; in Compose in file generati al primo avvio, montati in sola lettura. Mai nelle immagini, nel repository o nei log.

**Come si ruotano**

1. Si aggiunge la nuova chiave come corrente con un comando (`tramuda keys rotate <nome>`) o cambiando il Secret; la vecchia diventa “solo verifica”.
2. I servizi rileggono il portachiavi senza riavvio (controllo ogni 60 secondi).
3. Dopo la vita massima indicata in tabella la vecchia chiave si rimuove.

**In caso di compromissione** la chiave si rimuove subito senza periodo di grazia: chi era collegato deve riaccedere, chi stava scaricando deve reinserire il codice. È il prezzo accettato in cambio della sicurezza; la procedura sta nel runbook.

**Firma delle immagini**: cosign in modalità keyless con l’identità OIDC di GitHub Actions, quindi nessuna chiave privata da custodire.

## Aggiornamenti senza interruzione

Durante un aggiornamento su Kubernetes, per qualche minuto girano insieme pod della versione vecchia e della nuova, sullo stesso database e sugli stessi stream. Ogni release deve quindi funzionare con lo schema e i messaggi della release precedente. Senza interruzioni significa profilo medium o large con almeno 2 repliche; nel profilo small e in Compose si accettano pochi secondi di fermo.

**Versioni**

- Una sola versione semantica per tutta la piattaforma: tutte le immagini e il chart escono insieme con lo stesso numero.
- Percorso supportato: da una minor alla successiva (1.4 → 1.5) e dall’ultima minor alla major successiva. Le note di rilascio indicano eventuali passaggi intermedi obbligatori.

**Migrazioni in due tempi (expand e contract)**

1. **Release N, espansione**: si aggiunge senza togliere nulla (colonne facoltative, tabelle nuove, indici creati con `CONCURRENTLY`); il codice nuovo scrive nel vecchio e nel nuovo formato.
2. Un job in background copia i dati esistenti a lotti, mai dentro la migrazione.
3. **Release N+1, contrazione**: il codice usa solo il nuovo formato e la migrazione rimuove il vecchio.

Rinominare o cancellare una colonna nella stessa release che smette di usarla è vietato; un controllo in CI sulle migrazioni lo blocca. Ogni migrazione imposta `lock_timeout` e `statement_timeout`, così non blocca le tabelle a lungo.

**Ordine di un aggiornamento**

1. Facoltativo ma attivo di default: backup del database con un job prima dell’upgrade (`preUpgradeBackup: true`).
2. Job di migrazione (hook pre-upgrade di Helm, servizio `migrate` in Compose): applica solo espansioni.
3. Aggiornamento graduale dei servizi, con readiness che entra solo quando le dipendenze rispondono.
4. Il frontend nuovo viene servito subito; `index.html` non va mai in cache e i file statici hanno l’hash nel nome. Se il BFF segnala una versione più recente nell’header `X-Tramuda-Version`, l’app propone di ricaricare la pagina senza interrompere un upload in corso.

**Messaggi**: i consumatori ignorano i campi sconosciuti e le versioni dei soggetti seguono le regole del catalogo dei contratti, quindi vecchi e nuovi servizi convivono.

**Rollback**: `helm rollback` alla versione precedente funziona perché lo schema è stato solo espanso. Le migrazioni vanno solo avanti, senza script di ritorno; il ripristino da backup resta per i disastri.

**Verifica in CI**: a ogni release si installa la versione precedente, si creano dati di prova (utenti, trasferimenti in ogni stato, upload a metà), si aggiorna alla nuova e si eseguono i test end-to-end, compresa la ripresa dell’upload iniziato prima dell’aggiornamento.

## Quando una dipendenza si guasta (deciso)

Regola generale: sulle funzioni di sicurezza si sceglie di **bloccare** (meglio un `503` che un accesso senza controlli), sul resto si sceglie di **degradare** (funzionare più lentamente o con limiti più stretti). Ogni guasto produce un alert immediato e compare nella panoramica del pannello admin.

| Dipendenza       | Cosa usa                                             | Se non risponde                                                                                                                                                                                                                                                                                                                     |
| ---------------- | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Valkey           | Cache delle sessioni, contatori di rate limit, cache | Sessioni lette da Postgres, dove Better Auth le tiene come archivio principale: più lento ma funziona. Rate limit su accesso, richiesta e verifica dei codici, registrazione: **bloccati** con `503` e `Retry-After`. Rate limit sul resto (pezzi di upload, API generiche): limitatore in memoria per replica con valori dimezzati |
| Postgres         | Tutti i dati                                         | `503` ovunque; i download già in corso terminano, i nuovi no perché lo stato del link non si può verificare                                                                                                                                                                                                                         |
| NATS             | Richieste tra servizi ed eventi                      | Il BFF risponde `503`; gli eventi restano nell’outbox e partono al ritorno di NATS; i consumer riprendono da dove erano                                                                                                                                                                                                             |
| Storage dei file | Pezzi e file                                         | Upload e download `503`; il browser ritenta i pezzi in automatico; l’assembler ritenta con attesa crescente                                                                                                                                                                                                                         |
| SMTP             | Tutte le email                                       | Coda con nuovi tentativi per 24 ore. Senza email non arrivano codici: accessi con codice e download sono impossibili, quelli con passkey funzionano; la pagina lo spiega invece di fallire in silenzio                                                                                                                              |
| ClamAV           | Scansione                                            | File in `scanning` fino a 1 ora, poi `scan_failed` (sezione Upload)                                                                                                                                                                                                                                                                 |

**Health check**: la readiness di un servizio dipende solo da ciò senza cui non può lavorare (Postgres e NATS). Valkey e SMTP compaiono come “degradato” in `/readyz`, ma non tolgono i pod dal bilanciamento: altrimenti un guasto di Valkey spegnerebbe l’intera piattaforma.

## Repository e supply chain

Requisiti di rommel: monorepo pnpm gestito con mise, pensato per lavorare bene con strumenti di AI, pubblico su GitHub con Actions adatte a un progetto open source di una sola persona, e con Dependabot, Renovate, gitleaks e altri strumenti di sicurezza. Repository: `github.com/rommelandrea/tramuda`.

**Struttura e strumenti**

- **mise** fissa le versioni di Node, pnpm e degli strumenti a riga di comando (helm, kubectl, kind, trivy, gitleaks, nats) in `mise.toml`, ed è l’unico punto d’ingresso dei comandi: `mise run setup`, `mise run dev`, `mise run check`, `mise run test`, `mise run new:service <nome>`.
- **pnpm workspaces** con i _catalog_ per tenere una sola versione di ogni dipendenza condivisa; script di installazione dei pacchetti disattivati salvo quelli autorizzati in `onlyBuiltDependencies`; `minimumReleaseAge` di almeno 3 giorni, così una versione appena pubblicata e compromessa non entra subito.
- **Niente Turborepo** (deciso): build, lint e test solo sui pacchetti toccati e su chi ne dipende con i filtri di pnpm (`pnpm --filter "...[origin/main]" run test`); build incrementali con i project reference di TypeScript (`tsc -b`); in CI cache dello store di pnpm.
- **Lefthook** per i git hook locali: formattazione e lint con Biome, gitleaks sui file in commit, messaggio di commit convenzionale.
- **Biome** per lint e formattazione (deciso), al posto di ESLint e Prettier. Copre per intero TypeScript, JavaScript, CSS e JSON. Sui template HTML di Angular oggi non ha supporto: la sintassi propria di Angular e le regole di angular-eslint sui template (accessibilità, buone pratiche) restano scoperte. Rimedi senza reintrodurre ESLint: il compilatore Angular con `strictTemplates` e la diagnostica estesa trattata come errore ferma alla build tipi sbagliati e molti errori dei template; controlli di accessibilità automatici (axe) nei test Playwright su ogni pagina; formattatore HTML di Biome spento sui file `.html` finché non supporta Angular, rivalutato a ogni nuova versione proposta da Renovate.

**Pensato per gli strumenti di AI**

- `AGENTS.md` alla radice, il formato letto dalla maggior parte degli agenti: struttura del repo, comandi, convenzioni, cosa non fare. `CLAUDE.md` e `.github/copilot-instructions.md` rimandano ad esso, così le istruzioni non divergono.
- Un `AGENTS.md` breve per ogni servizio e app, con lo scopo del servizio, i contratti che usa e come testarlo.
- Documentazione di architettura in `docs/` come Markdown (questo documento esportato) più le ADR: un agente legge il perché delle scelte senza uscire dal repo.
- Un solo comando di verifica veloce e deterministico (`mise run check`: lint, tipi e test dei pacchetti toccati) che l’agente esegue prima di dichiarare finito un lavoro.
- Generatore di nuovi servizi dal kit comune: un agente copia un modello verificato invece di inventare una struttura.
- Contratti tipizzati e schemi in `packages/contracts`: errori di integrazione scoperti dal compilatore, non a runtime.
- Claude Code in GitHub Actions (deciso) per revisioni e triage, avviabile solo dal maintainer (mai in automatico su PR da fork, per evitare istruzioni malevole nel testo delle PR).

**GitHub Actions per un progetto pubblico di una persona**

| Workflow         | Quando                      | Cosa fa                                                                                                                                                  |
| ---------------- | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ci`             | ogni PR e push              | lint, tipi, test unitari e di integrazione, build delle immagini senza pubblicarle                                                                       |
| `e2e`            | push su `main` e ogni notte | stack completo con kind, Playwright, ZAP, test di aggiornamento dalla release precedente                                                                 |
| `release-please` | push su `main`              | (deciso) apre e aggiorna la PR di rilascio con versione e changelog dai commit convenzionali                                                             |
| `release`        | tag di versione             | immagini multi-architettura (runner arm64 nativi, gratuiti per i repo pubblici), firma cosign keyless, SBOM, attestazione di provenienza, chart Helm OCI |
| `security`       | ogni PR e ogni settimana    | gitleaks, Trivy, dependency review, zizmor (analisi di sicurezza dei workflow stessi)                                                                    |
| `scorecard`      | ogni settimana              | OpenSSF Scorecard, con badge nel README                                                                                                                  |

Regole comuni: permessi del token minimi e dichiarati per job; Actions fissate per SHA del commit; le PR da fork girano con `pull_request` (mai `pull_request_target`) e senza segreti; la pubblicazione avviene solo da `main` e dai tag. Con una sola persona non si può approvare la propria PR: la regola del ramo `main` richiede PR e controlli verdi, con zero approvazioni.

**Sicurezza della supply chain**

| Strumento                                   | Ruolo                                                                                                                                                     |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Renovate                                    | Aggiornamenti delle dipendenze: npm, immagini Docker, mise, Helm, GitHub Actions; raggruppati, con merge automatico di patch e minor quando la CI è verde |
| Dependabot                                  | Solo avvisi di vulnerabilità (alert), senza PR di aggiornamento: le apre Renovate, anche per le vulnerabilità                                             |
| gitleaks                                    | Segreti nei commit: hook locale e CI; l’azione ufficiale è gratuita per account personali                                                                 |
| Secret scanning e push protection di GitHub | Seconda rete per i segreti, gratuita sui repo pubblici                                                                                                    |
| CodeQL                                      | Analisi statica, configurazione predefinita di GitHub                                                                                                     |
| Trivy                                       | Vulnerabilità nelle immagini e nelle configurazioni Helm e Docker                                                                                         |
| Dependency review                           | Blocca le PR che introducono dipendenze vulnerabili o con licenze incompatibili con MIT                                                                   |
| zizmor                                      | Errori di sicurezza nei workflow di GitHub Actions                                                                                                        |
| OpenSSF Scorecard                           | Punteggio pubblico delle buone pratiche                                                                                                                   |
| cosign, SBOM, provenienza                   | Chi installa può verificare che l’immagine sia stata costruita da questo repo                                                                             |
| Segnalazione privata delle vulnerabilità    | Attiva su GitHub, descritta in `SECURITY.md`                                                                                                              |

**Sovrapposizione Dependabot e Renovate (deciso).** Se entrambi aprono PR di aggiornamento, ogni dipendenza arriva doppia. Renovate per tutti gli aggiornamenti (gestisce mise, i catalog di pnpm e i chart Helm, che Dependabot copre meno bene); Dependabot tenuto attivo solo per gli avvisi di vulnerabilità, con gli aggiornamenti di sicurezza automatici spenti.

## Decisioni di rommel

Ogni riga ha una raccomandazione con cui il documento è già scritto; cambiare scelta significa aggiornare le sezioni indicate.

| #   | Decisione                                            | Raccomandazione                                                                                                                            | Alternative                                                                                            | Sezioni                     | Stato  |
| --- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ | --------------------------- | ------ |
| 1   | Autenticazione: libreria, servizio esterno o da zero | Better Auth dentro il servizio identity, accesso senza password (codice email e passkey), sessioni di 6 ore; autorizzazione scritta da noi | Ory Kratos; scritta da zero                                                                            | Utenti                      | Deciso |
| 2   | Modalità di registrazione predefinita                | Solo su invito                                                                                                                             | Aperta con verifica email; solo OIDC                                                                   | Utenti, Policy              | Deciso |
| 3   | Passaggio dei byte tra BFF e servizi                 | HTTP interno in streaming; NATS solo per controllo ed eventi                                                                               | Tutto su NATS alzando il limite dei messaggi                                                           | Architettura, Upload        | Deciso |
| 4   | Ricomposizione dei pezzi                             | Assembler che crea un oggetto unico                                                                                                        | Tenere i pezzi e concatenarli al download (niente seconda scrittura, niente antivirus sul file intero) | Upload                      | Deciso |
| 5   | Storage dei file                                     | Adapter di storage: Azure Blob Storage (principale) e disco locale nella prima versione; S3, Google Cloud Storage e altri dopo             | S3 compatibile come primo adapter, con Garage o SeaweedFS incluso                                      | Architettura, Distribuzione | Deciso |
| 6   | Antivirus                                            | ClamAV attivabile o disattivabile all’installazione (deciso); spento di default (deciso) (richiede circa 2 GB di RAM)                      | Acceso di default; spento di default                                                                   | Policy, Sicurezza           | Deciso |
| 7   | Crittografia end-to-end nel browser                  | Non nella prima versione; cifratura lato server dello storage                                                                              | E2E con chiave nel frammento dell’URL, senza antivirus                                                 | Obiettivi, Sicurezza        | Deciso |
| 8   | Dimensione massima di un trasferimento               | 5 GiB                                                                                                                                      | 2 GiB; 20 GiB                                                                                          | Requisiti, Policy           | Deciso |
| 9   | Scadenza predefinita e massima                       | 7 e 30 giorni                                                                                                                              | 3 e 14 giorni                                                                                          | Link, Policy                | Deciso |
| 10  | Download da un dominio separato                      | Facoltativo, spento di default                                                                                                             | Obbligatorio                                                                                           | Sicurezza                   | Deciso |
| 11  | Nome, account GitHub e licenza del progetto          | Repository sul tuo account, licenza MIT; nome Tramuda (dal piemontese tramudé, trasferire). AGPL-3.0 considerata come alternativa          | Apache 2.0; AGPL-3.0 (obbliga chi lo offre come servizio a pubblicare le modifiche)                    | Distribuzione               | Deciso |
| 12  | Registry delle immagini                              | GitHub Container Registry                                                                                                                  | Docker Hub                                                                                             | Distribuzione               | Deciso |
| 13  | Lingue iniziali                                      | Italiano e inglese                                                                                                                         | Solo inglese                                                                                           | Requisiti                   | Deciso |

## Rischi e punti da chiarire

Il rischio maggiore non è tecnico: undici componenti sono tanti da mantenere per una persona sola. Il piano li introduce in modo graduale, e i servizi minori possono partire uniti finché non serve separarli.

| Rischio                                                 | Effetto                                     | Mitigazione                                                                                                           |
| ------------------------------------------------------- | ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Troppi servizi per le forze disponibili                 | Lentezza e manutenzione pesante             | Kit comune, contratti condivisi, generatore di nuovo servizio; retention e audit possono nascere dentro altri servizi |
| Istanza usata per distribuire malware                   | Dominio in blacklist, responsabilità legali | Registrazione su invito, quote, antivirus, segnalazioni, blocco da admin                                              |
| Molte richieste per file grandi (10 GiB = 10.240 pezzi) | Carico sul BFF e sul proxy                  | Upload paralleli, keep-alive HTTP/2, `chunkSize` alzabile se il proxy lo consente                                     |
| ClamAV pesante                                          | Installazioni piccole senza RAM sufficiente | Profilo facoltativo; il servizio scanner è sostituibile                                                               |
| Email non consegnate (SPF, DKIM)                        | Destinatari che non ricevono il link        | Senza email non si scarica: guida alla configurazione SMTP; stato degli invii visibile al mittente                    |
| Ripresa dopo ricarica della pagina                      | L’utente deve riselezionare il file         | Messaggio chiaro; il server riconosce il file da nome, dimensione e hash del primo pezzo e riprende                   |
| Libreria di autenticazione abbandonata o con falle      | Lavoro di migrazione                        | Isolata nel solo servizio identity, dietro un’interfaccia nostra                                                      |
| Orologi non sincronizzati tra nodi                      | Scadenze e token interni sbagliati          | NTP obbligatorio nei requisiti; tolleranza di 30 secondi sui token interni                                            |

**Da chiarire prima di scrivere codice**

- [x] Le decisioni della sezione precedente: tutte prese il 18 dicembre 2026.
- [x] Funzioni future da prevedere nel modello dati: cartelle, drag and drop dal PC, richieste di caricamento a esterni (sezione Dati).
- [x] Hardware: sostituito da tre profili di dimensionamento in base al carico (sezione Distribuzione).

**Fonti consultate**

- [OWASP Top 10:2025](https://top10.owasp.org/2025/0x00_2025-Introduction/)
- [OWASP ASVS](https://github.com/OWASP/ASVS)
- [Better Auth, integrazione con Fastify](https://www.better-auth.com/docs/integrations/fastify)

* [InfoQ, MinIO in modalità manutenzione e alternative S3](https://www.infoq.com/news/2025/12/minio-s3-api-alternatives)
