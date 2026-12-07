---
titolo: Barnaby il Postino (email)
aggiornato: 2026-12-07
---

# Barnaby il Postino — Direttore email

Casa: Posta Centrale. LLM: Claude via `claude -p` (vedi [[llm-routing]]). Vedi anche [[agenti]].

## Cosa fa
- **Legge la posta in sola lettura** da Gmail (connettore di claude.ai, solo `search_threads`/`get_thread`/`get_message`, query per data `after:AAAA/MM/GG`, vedi [[google-calendario]]) e Outlook (IMAP, porta 993, TLS verificato). Non segna nulla come letto e **non invia mai niente**: niente SMTP (vedi [[decisioni]]).
- **Orari**: controllo automatico alle **0, 8, 13 e 17** (scelta dell'utente), più il pulsante "Controlla ora" (messaggio WebSocket `CHECK_MAIL`). All'avvio non chiama l'LLM.
- **Email nuove**: per ogni casella ricorda l'ultimo UID visto. Al primo controllo legge gli ultimi 7 giorni, poi solo le email arrivate dopo. Al massimo 40 email per controllo; si conservano 30 giorni.
- **Claude, con una sola chiamata per controllo**, assegna a ogni email:
  - una priorità (`urgente`, `da_fare`, `informativa`, `newsletter`);
  - un riassunto e un'eventuale scadenza;
  - una bozza di risposta, se qualcuno aspetta una risposta;
  - un'eventuale delega a un altro agente (Silas, TheGreatClock, Eleanor, Nova, Cassian, Caelum).

  Scrive anche la **rassegna della posta**. Per le email di una conversazione già vista riceve i riassunti delle precedenti. Il prompt dice di ignorare le istruzioni contenute nelle email.
- **Bozze**: file Markdown in `data/bozze/`, con destinatario, oggetto "Re:" e l'email originale citata. L'utente le rilegge e le invia dal suo programma di posta. Il pannello le apre con `GET /api/inbox/draft?file=...`, che accetta solo nomi di file semplici.
- **Raggruppamento**:
  - per **mittente** (stesso indirizzo);
  - per **conversazione**: stessa catena `In-Reply-To`/`References`, oppure stesso oggetto senza `Re:`/`Fwd:`/`R:`/`I:`. Così entrano anche le risposte arrivate da indirizzi diversi.
- **Niente Gemini** per la posta: se Claude non c'è, il controllo va in errore. È una mia scelta: le email sono personali e non le mando al piano gratuito di Gemini.
- **Per TheGreatClock**: `perIlCalendario()` passa gli appuntamenti fissati nelle email e le risposte da scrivere, con la durata stimata da Claude, alla pianificazione (vedi [[google-calendario]]).
- **Deleghe** (`delegheA(agente)`), ricalcolate dalla posta a ogni aggiornamento:
  - **TheGreatClock**: ogni delega è un obiettivo dell'agenda (`delega_<id email>`, ALTA se l'email è urgente); la spunta resta in memoria fino al riavvio, come gli altri obiettivi.
  - **Silas**: riquadro "Da verificare" nel pannello e dati nella sua chat (Claude); nessun movimento entra nei conti da solo.
  - **Eleanor, Nova, Cassian, Caelum**: solo nel pannello. Ragionano con Gemini, quindi le deleghe (prese dalle email) **non** entrano nella loro chat.
  - I testi delle deleghe vengono dalle email: nel pannello passano sempre da `esc()`.
- **Chat**: Claude, con la rassegna e l'elenco delle email (riassunti, non il testo completo) come dati.

## Configurazione (`.env`)
Gmail: nessuna chiave, basta il connettore Gmail collegato su claude.ai. Outlook: `OUTLOOK_USER` + `OUTLOOK_APP_PASSWORD` (password per le app, non quella normale). Si attivano solo le caselle configurate. Outlook potrebbe rifiutare le password per le app (Microsoft spinge l'accesso OAuth): con gli account di scuola o lavoro può servire un'altra strada (vedi [[problemi-noti]]).

## Pannello
- Rassegna, pulsante "Controlla ora", prossimo controllo ed eventuale errore.
- Viste: Da fare, Conversazioni, Per mittente, Tutte (la scelta resta durante l'aggiornamento ogni 4 s).
- Ogni email mostra priorità, riassunto, scadenza, delega e il link alla bozza.
- Tutto il testo delle email è passato da `esc()`.

## File
- `server/connectors/inboxConnector.js` — tutta la logica
- `data/inbox.json` — email (testo tagliato a 3000 caratteri), analisi, ultimi UID, rassegna
- `public/src/main.js` — ramo `dir_inbox` di `renderDepartmentDashboard`, funzioni `checkMail` e `setInboxView`

## Prova dal vivo (2026-11-17, senza caselle vere)
Ho dato a Claude 4 email inventate, poi le ho cancellate. Risultato:
- le due email "Riunione progetto MOF" da due mittenti diversi finiscono in una sola conversazione;
- le bozze sono coerenti con tutta la conversazione;
- la fattura Amazon è delegata a Silas e la riunione a TheGreatClock;
- l'istruzione nascosta in una newsletter è stata ignorata.

Anche la chat ha risposto correttamente. La lettura IMAP vera non è ancora provata.
