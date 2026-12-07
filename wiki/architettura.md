---
titolo: Architettura
aggiornato: 2026-12-03
---

# Architettura

Node.js (CommonJS, nessun framework) + frontend senza build. Avvio: `npm start` → http://localhost:3000.

## Server — `server/server.js`
- Un solo server HTTP che fa tre cose: file statici da `public/`, API REST `/api/...`, WebSocket (`ws`) sulla stessa porta.
- Crea `WorldState` e un connettore per Direttore (vedi [[agenti]]).
- `getFullDepartmentPayload()` = snapshot del mondo + `departments[idAgente]` con i dati di ogni connettore.
- Ogni **4 secondi** manda il payload completo a tutti i client.
- Ogni **30 secondi** controlla la routine giornaliera di tutti gli agenti (`getScheduledActivity`):
  - TheGreatClock: Municipio la mattina e la sera, Piazza del Municipio dalle 13 alle 17;
  - Direttori: casa 8–11, riunione in Piazza del Municipio alle 12 (un posto a testa), cortile 13–17, casa con «Revisione serale» 18–22 e «Riposo» la notte.
  Il cammino lo anima il browser, che non fa più passeggiate a caso; per il server (`dispatchAgentCommand`) l'agente arriva subito. Un agente spostato a mano torna al suo posto entro 30 secondi.
- **Routine di lavoro**: gli orari dei lavori restano nei connettori; `registraLavoro` in `server.js` scrive l'esito («fatto» / «non riuscito», senza dettagli d'errore) nella memoria del Direttore: posta, resoconto spese, lista di lettura e revisione, rassegne meteo, mercati e AI.
- Messaggi WebSocket in ingresso:
  - `COMMAND_MOVE`, `CHAT_MESSAGE`, `TOGGLE_GOAL`;
  - `FIN_UPLOAD` (file in base64), `FIN_TEXT`, `FIN_BUDGET`, `FIN_GOAL_ADD`, `FIN_GOAL_SET`, `FIN_GOAL_DEL`, `FIN_MOV_DEL` (vedi [[silas-sterling]]);
  - `CHECK_MAIL`, `REFRESH_AINEWS`, `REFRESH_TRADING`, `REFRESH_RESEARCH`, `WRITE_RESEARCH_REVIEW`;
  - `SET_WEATHER_CITY`.
- Ascolta solo su `127.0.0.1` (`HOST` nel `.env` per cambiarlo).
- Il WebSocket rifiuta le connessioni che arrivano da pagine di altri siti (controllo di `Origin`).
- Niente CORS. Dagli altri dispositivi si entra con Tailscale: vedi [[accesso-remoto]].
- `/api/world` restituisce lo snapshot completo: utile per verificare a mano.
- `/api/wiki` restituisce le pagine di questo wiki; `/wiki` mostra il grafo.
- `/api/finance/resoconto` restituisce il resoconto settimanale delle spese; `/finanze` lo mostra (vedi [[silas-sterling]]).

## Stato del mondo — `server/worldState.js`
- Legge `server/teamHierarchy.json` e crea TheGreatClock + i 6 Direttori con la stessa funzione (`buildAgent`): nome, ruolo, avatar, colori, velocità, casa e cortile.
- `AgentMemory`: per ogni agente un `shortTermLog` (ultimi 25 eventi, con data e ora) e il `workingContext`. Salvati in `data/memoria-agenti.json` a ogni evento (file temporaneo + rinomina) e ricaricati all'avvio: sopravvivono ai riavvii. Un file rovinato viene spostato in `.illeggibile` e si riparte da zero.
- **Memoria a lungo termine** (`data/memoria/<agente>/`): ogni evento finisce anche nel registro della giornata `AAAA-MM-GG.log`. Ogni ora (e un minuto dopo l'avvio) `scriviDiari()` fa scrivere all'agente, col suo modello, il diario dei giorni finiti che non l'hanno ancora: `diario-AAAA-MM-GG.md`, 3-8 punti su cosa ricordare (richieste e preferenze dell'utente, impegni, lavori non riusciti). Al massimo 3 giorni per agente alla volta, un tentativo per giorno a ogni avvio. TheGreatClock scrive con Claude. Nella chat il prompt include gli ultimi 3 diari («Ricordi dei giorni scorsi»). Il registro è trattato come dato, non come istruzioni.
- `handleUserChatMessage` è async: se l'agente ha `llm` nel JSON chiama [[llm-routing|server/llm.js]], altrimenti risposte preimpostate.

## Frontend — `public/`
- `index.html` + `src/main.js` (Phaser 3, Tailwind e lucide da CDN). Gli agenti non sono scritti nel frontend: `preload()` li scarica da `/api/world`.
- `src/roadNetwork.js` + `src/pathfinding.js`: rete stradale modificabile (salvata nel localStorage) e A* per far camminare gli agenti.
- Il pannello del dipartimento viene ridisegnato ad ogni payload (4 s); se stai scrivendo in un campo del pannello (o hai aperto una tendina) il ridisegno salta.
- Sotto i 640 px (telefono) l'interfaccia è ridotta: niente legenda, Dimore ed Editor Strade, e la scheda dell'agente occupa tutta la larghezza.
- `public/wiki.html`: grafo del wiki, aperto dal pulsante "Wiki" nella barra in alto del villaggio.
- `public/finanze.html`: dashboard settimanale delle spese, aperta dal pannello di Silas.

## Altro
- `data/` (ignorata da git): dati runtime, es. lo storico di [[caelum-breeze]].
- Segreti solo in `.env` (modello: `.env.example`).
