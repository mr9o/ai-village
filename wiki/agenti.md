---
titolo: Agenti
aggiornato: 2026-12-07
---

# Agenti

Fonte unica: `server/teamHierarchy.json` (profili, aspetto, case e cortili, TheGreatClock compreso); `server/worldState.js` ne ricava lo stato e il browser lo riceve da `/api/world`. Gerarchia: tu (Owner) → TheGreatClock (Chief of Staff) → 6 Direttori → tirocinanti (senza casa né personaggio: scrivono le bozze dei lavori a orario con un modello economico, il Direttore le rivede; vedi [[llm-routing]]).

| Agente | Dominio | Connettore | Dati | LLM previsto | Stato |
|---|---|---|---|---|---|
| TheGreatClock | Agenda e coordinamento | `agendaOrchestrator.js` | obiettivi in RAM + deleghe di Barnaby, calendario "Villaggio" (connettore Google Calendar, simulato senza, vedi [[google-calendario]]) | Claude | **fatto** (lettura provata con Google vero) |
| [[barnaby-il-postino]] | Email | `inboxConnector.js` | Gmail + Outlook via IMAP, sola lettura | Claude | **fatto** (manca la prova con le caselle vere) |
| [[silas-sterling]] | Finanza personale | `financeConnector.js` | estratto conto (xlsx/csv), foto e testo dettato, letti da Claude | Claude | **fatto** (manca la prova con un estratto conto vero) |
| [[eleanor-vance]] | Ricerca accademica | `researchConnector.js` | arXiv + riviste Q1 via OpenAlex | Gemini sceglie + Claude scrive | **fatto** |
| [[caelum-breeze]] | Meteo | `weatherConnector.js` | Open-Meteo + 4 siti via Gemini | Gemini | **fatto** |
| [[cassian-vance]] | Trading | `tradingConnector.js` | CoinGecko + Yahoo Finance + Fear & Greed + 7 feed finanziari | Gemini | **fatto** |
| [[nova-turing]] | AI news | `aiNewsConnector.js` | HuggingFace trending + arXiv + 22 fonti di notizie | Gemini | **fatto** |

Il modello per agente è deciso in [[llm-routing]]. Si costruisce **un agente alla volta**, nell'ordine scelto dall'utente (vedi [[decisioni]] e [[roadmap]]).

Note:
- I campi `model: "hydrogen"` e `advisor: "gemini flash 3.8"` nel JSON corrispondono a modelli Gemini reali (`gemini-4-hydrogen`, `gemini-3.8-flash`), ma il codice non li legge ancora: oggi conta solo il campo `llm`, e i modelli vengono dalla catena `GEMINI_MODELS` (vedi [[llm-routing]]).
- Le coordinate delle case (`house_coords`) sono in pixel sulla mappa `public/assets/village_map.jpg`.
- La chat di ogni agente riceve i dati del suo dipartimento: vedi [[architettura]].
