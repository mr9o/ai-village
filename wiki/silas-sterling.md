---
titolo: Silas Sterling (finanza personale)
aggiornato: 2026-12-03
---

# Silas Sterling — Direttore finanza personale

Casa: La Zecca. LLM: **solo Claude** via `claude -p` (vedi [[llm-routing]]). I dati bancari sono personali e non vanno a Gemini. Vedi anche [[agenti]].

## Come entrano i movimenti
Tutto passa dal WebSocket, anche i file (in base64): niente nuovi endpoint HTTP.
- **Estratto conto** `.xlsx` o `.csv` (messaggio `FIN_UPLOAD`). Il formato cambia da banca a banca, quindi le colonne non sono fissate: Claude le capisce da sé.
  - Il server legge le righe (Excel con `exceljs`) e le manda a Claude a blocchi di 100. Ogni blocco porta con sé le prime 15 righe del file, cioè le intestazioni.
- **Foto o screenshot** delle transazioni (sempre `FIN_UPLOAD`).
  - L'immagine viene salvata per poco in `data/claude/uploads/` e Claude la legge con il tool `Read`.
  - Il file viene cancellato subito dopo.
- **Testo scritto o dettato** con la tastiera del telefono (`FIN_TEXT`, massimo 2000 caratteri), es. "ieri benzina 45 euro". Nel codice non c'è audio.
- Limite di 15 MB per file. Un caricamento alla volta.
- Claude restituisce per ogni movimento:
  - data, descrizione, esercente e importo (negativo = uscita);
  - una delle 12 categorie fisse;
  - se il pagamento è ricorrente.

  Il prompt dice che il contenuto dei file è un dato, non un'istruzione.
- **Niente doppioni**: un movimento conta come già salvato se ce n'è uno con la stessa data e lo stesso importo, qualunque sia la descrizione; entra solo l'eccedenza (due caffè uguali nello stesso giorno restano due). Così si può ricaricare lo stesso estratto conto o uno che si sovrappone, e la foto dell'app non raddoppia i movimenti già arrivati dall'estratto (descrizioni diverse) né quelli "non contabilizzati" che poi vengono contabilizzati.

## Cosa calcola (`getSummary`, in codice e senza LLM)
- **Mesi**: uscite, entrate e spesa per categoria degli ultimi 6 mesi. I giroconti (`Trasferimenti`) non contano né come spesa né come entrata.
- **Budget** per categoria nel mese corrente: speso / limite e percentuale. Avviso dall'80%, superato oltre il 100%.
- **Abbonamenti**: stesso esercente in almeno 2 mesi, con importo simile (±25%) e intervallo regolare (mensile, trimestrale o annuale). Da qui la prossima data attesa. Anche un movimento segnato "ricorrente" da Claude conta, con periodo "da verificare". Le **scadenze** sono quelle dei prossimi 7 giorni.
- **Servizi a cui l'utente è abbonato**: gli esercenti con addebiti nella categoria "Abbonamenti" (bollette e rate no), con periodo, ultimo addebito e speso negli ultimi 12 mesi.
  - Lo stesso servizio scritto in due modi si unisce se un nome è l'inizio dell'altro ("Anthropic" e "Anthropic Claude"); "Apple Music" e "Apple iCloud" restano separati.
  - **Forse disdetto**: nessun addebito da più di un periodo e mezzo, o da più di 45 giorni se il periodo non è noto (un servizio annuale può finire qui per errore).
- **Obiettivi di risparmio**: nome, cifra da raggiungere e quanto è già da parte. Quanto è da parte lo scrive l'utente.

## Chat
- Quando l'utente scrive a Silas, Claude riceve il riepilogo del pannello più **tutti** i movimenti salvati, una riga per movimento (`movimentiPerChat`: data;esercente;importo;categoria;descrizione). Il pannello invece ne mostra solo 60.
- Così Silas può cercare anche nel passato ("quanto ho speso di benzina da giugno?"). Con 625 movimenti sono circa 43 mila caratteri per messaggio.
- Il file Excel non viene riaperto: le sue righe sono già in `data/finanze.json`.
- Provato con due domande su mesi vecchi (gennaio 2026, dicembre 2025): numero di movimenti e totale giusti.

## Dashboard della settimana (`/finanze`)
- Pagina a sé (`public/finanze.html`), aperta dal link nel pannello. Legge `/api/finance/resoconto`.
- Il resoconto si rifà **una volta a settimana**, il lunedì alle 8 (`writeResoconto`), e riguarda la settimana appena finita (lunedì–domenica).
  - All'avvio del server si rifà solo se manca quello dell'ultima settimana finita.
  - Salvato in `data/finanze_resoconto.json`.
  - Verificato il 2026-12-03: il recupero all'avvio ha rifatto la settimana 23–29 novembre (4 osservazioni); la partenza del lunedì alle 8 è provata con un orologio finto.
- I numeri li calcola il codice (`_calcolaResoconto`):
  - speso nella settimana e confronto con la media delle 11 settimane prima (solo quelle coperte dai movimenti);
  - uscite delle ultime 12 settimane;
  - categorie della settimana con la loro media settimanale;
  - i 5 esercenti dove si è speso di più;
  - entrate meno uscite dei mesi interi;
  - servizi in abbonamento attivi e quanto costano al mese.
- Un clic sulla scheda **Abbonamenti** apre una finestra con l'elenco dei servizi attivi (servizio, ultimo addebito, periodo, speso in 12 mesi), presa da `servizi.elenco` del resoconto. Si chiude con ✕, Esc o un clic fuori.
- Claude riceve solo questi numeri e scrive da 3 a 4 osservazioni ("Il commento di Silas"). Se Claude non risponde, la pagina mostra i numeri senza commento.
- Grafici a una serie nel verde del pannello; la media è un segno chiaro (linea tratteggiata o trattino); il saldo negativo è rosso e ha sempre il segno −. Tooltip al passaggio del mouse, tabella "Vedi i numeri". Controllata su desktop e a 375 px.

## Pannello
- Pulsante "Estratto conto o foto" e campo di testo per scrivere o dettare. Sotto, lo stato dell'ultima lettura.
- Avviso delle scadenze vicine.
- **Dove vanno i soldi**:
  - barre per categoria nel mese scelto (importo e percentuale);
  - colonne delle uscite degli ultimi mesi; un clic su una colonna sceglie il mese.
  - Un solo colore, `#059669`, verificato sul fondo scuro.
- Budget con barre e stato scritto ("in linea", "quasi al limite", "superato"). Il colore non è l'unico segnale.
- Servizi in abbonamento (quanti e quanto in 12 mesi), pagamenti ricorrenti con la prossima data, obiettivi, elenco dei movimenti con il pulsante per cancellarli.
- Nella barra in alto: uscite del mese e numero di scadenze.

## File
- `server/connectors/financeConnector.js` — tutta la logica
- `data/finanze.json` — movimenti, budget, obiettivi
- `data/finanze_resoconto.json` — ultimo resoconto settimanale
- `public/finanze.html` — dashboard della settimana
- `public/src/main.js` — ramo `dir_money` di `renderDepartmentDashboard`, funzioni `uploadFinance`, `sendFinanceText`, `setFinanceBudget`, `addFinanceGoal`, `setFinanceGoal`, `delFinanceGoal`, `delFinanceMov`, `setFinanceMonth`

## Prova (2026-11-18, solo dati finti, poi cancellati)
- CSV in stile banca italiana: 15 movimenti, categorie giuste. Enel e Netflix sono stati riconosciuti come mensili e il giroconto è stato escluso dai totali.
- Lo stesso CSV ricaricato ha dato 0 movimenti nuovi.
- Testo "ieri benzina 45 euro e oggi aperitivo al bar 12 euro": 2 movimenti, con le date giuste.
- Excel con intestazione e righe vuote prima della tabella: letto bene, e Spotify è stato riconosciuto come abbonamento.
- Pannello controllato su desktop e a 375 px.
- Poi provati anche un estratto conto vero e una foto vera (vedi [[log]]).
