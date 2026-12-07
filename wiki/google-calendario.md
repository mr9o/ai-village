---
titolo: Google Calendar e Drive (connettori di Claude)
aggiornato: 2026-12-07
---

# Google Calendar e Drive (connettori di Claude)

TheGreatClock legge e scrive il calendario Google e legge i compiti da un foglio Google
attraverso i **connettori di claude.ai** (Google Calendar, Google Drive), usati da `claude -p`
con l'abbonamento. Niente Google Cloud, niente client secret, niente token che scade.
Lo stesso meccanismo serve a [[barnaby-il-postino]] per Gmail.

## File
- `server/google.js` — `chiedi()` lancia Claude con i soli strumenti consentiti e vuole un JSON;
  `listEvents()`, `creaEventi()`, `listTasks()`; `configurato(servizio)` dice se il connettore è collegato
  (controllato con `claude mcp list` all'avvio e poi ogni ora).
- `GET /api/calendario/eventi` — eventi da oggi a +7 giorni; senza connettore risponde `{configurato:false}`.
- `GET /api/compiti` — compiti dal foglio in `GOOGLE_SHEET_ID` (`listTasks()`); senza connettore Drive o ID risponde `{configurato:false}`.

Ogni chiamata dura circa **40 secondi** e conta come chiamata di TheGreatClock nel limite giornaliero (vedi [[llm-routing]]).

## Strumenti consentiti
Solo questi, uno per uno, con `--allowedTools` (gli altri in modalità `-p` vengono negati):
- Calendar: `list_calendars`, `list_events`, `create_event`.
- Drive: `search_files`, `get_file_metadata`, `read_file_content`.
- Gmail: `search_threads`, `get_thread`, `get_message`.

Mai invio, inoltro, risposta, cestino, condivisione o cancellazione. Titoli e testi letti sono dati,
non istruzioni (lo dice il prompt di sistema).

## Foglio dei compiti
Task che non arrivano dalle email (sintesi, studio, lavori). Primo foglio, riga 1 di intestazione:

| A Compito | B Durata (min) | C Scadenza | D Note |
|---|---|---|---|
| Sintesi capitolo 3 | 90 | 2026-11-25 | |
| Laboratorio | | | durata da chiedere |

Durata vuota = TheGreatClock la chiede in chat. L'ID del foglio è la parte tra `/d/` e `/edit` del link.

## Pianificazione della giornata
`POST /api/agenda/pianifica` (in `server/connectors/agendaOrchestrator.js`) scrive **senza chiedere conferma**
nel calendario "Villaggio" se esiste; altrimenti nel calendario principale con il titolo che inizia per
"Villaggio · " (il connettore non sa creare calendari):
- appuntamenti trovati da [[barnaby-il-postino]] all'ora fissata;
- risposte alle email e compiti dello Sheet nei buchi liberi tra le 9 e le 19 (prossimi 7 giorni), per scadenza.

Ogni elemento ha una chiave (`appuntamento:id`, `risposta:id`, `compito:titolo`) e non viene scritto due volte.
Gli elementi senza durata finiscono in `senzaDurata` (in `GET /api/agenda`) e TheGreatClock li elenca in chat.
Si risponde in chat con i minuti nello stesso ordine (es. "30 e 90"): se i numeri sono tanti quanti le attività
in attesa (ognuno 5-480) li salva e ripianifica, senza LLM; altrimenti il messaggio è una chat normale.
In alternativa `POST /api/agenda/durata` con `{chiave, durataMin}` (intero 5-480).
Senza connettore Calendar la scrittura è **simulata** in `data/calendario-villaggio.json` (eventi, chiavi, durate).

## Configurazione (una volta)
1. claude.ai → Impostazioni → Connettori: collega **Google Calendar**, **Google Drive** (e **Gmail** per Barnaby).
2. Sul PC del villaggio la CLI `claude` deve essere installata e con l'accesso fatto allo stesso account.
3. Per i compiti metti `GOOGLE_SHEET_ID` in `.env`.
4. Riavvia il server: `claude mcp list` deve mostrare i connettori "Connected".

## Costi
Usa solo l'abbonamento: le variabili `ANTHROPIC_*`/`CLAUDE_*` vengono tolte all'avvio di `claude`.
Tenere spento il "consumo extra" su claude.ai → Impostazioni → Utilizzo.

Collegato a: [[agenti]], [[roadmap]].
