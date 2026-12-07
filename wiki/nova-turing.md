---
titolo: Nova Turing (AI news)
aggiornato: 2026-11-19
---

# Nova Turing — Direttrice AI news

Secondo agente completato (vedi [[agenti]]). Casa: Atelier dell'Innovazione. LLM: Gemini (vedi [[llm-routing]]).

## Cosa fa
- **Dati live** (ogni 30 minuti, senza LLM): modelli di tendenza su HuggingFace e ultimi 5 paper AI su arXiv.
- **Rassegna**, in due parti:
  - **Notizie AI da [enkk.me/aio](https://enkk.me/aio/)** (Osservatorio AI), **senza LLM** (scelta dell'utente, per risparmiare token). La pagina è HTML statico: ogni notizia è un `<div class="it">` con data, titolo e link, categoria, impatto 1-5 e riassunto in italiano. Si tengono le 8 con impatto più alto degli ultimi 3 giorni (`AIO_MAX`); il riassunto diventa il "perché conta".
  - **Scienza, materiali e paper arXiv**: il server scarica i feed (`NEWS_SOURCES`), Gemini sceglie le 3-5 più importanti e scrive la sintesi della giornata (riceve anche i titoli AI, solo per la sintesi). Gemini **non legge pagine**: riceve solo titoli e link, quindi funziona anche con la riserva OpenRouter. I link non presenti nella lista vengono scartati.
  - Senza Gemini la rassegna mostra comunque le notizie di enkk; se enkk non risponde restano quelle di Gemini.
- **Orari**: automatica alle **7 e alle 18** (scelta dell'utente, `DIGEST_HOURS`), altrimenti con il pulsante "Aggiorna ora" (messaggio WebSocket `REFRESH_AINEWS`). All'avvio non chiama l'LLM: mostra l'ultima rassegna salvata in `data/ainews_digest.json`.
- **Chat**: risponde nel personaggio usando rassegna, modelli e paper come dati.

## Fonti (`NEWS_SOURCES` in `aiNewsConnector.js`)
- Le fonti di aziende AI (OpenAI, Anthropic, DeepMind…) e tech (The Verge, Ars Technica, MIT Tech Review) sono state tolte il 2026-11-19: ora le copre enkk.me/aio.
- **Scienza in generale**: Nature, Science, Quanta Magazine, New Scientist, Scientific American (Le Scienze non ha un feed funzionante).
- **Materiali**: arXiv `cond-mat.mtrl-sci`, Nature Materials, Phys.org, ScienceDaily.
- Si scartano le notizie con più di 3 giorni (se la fonte ha la data); al massimo 5 per fonte.

## Prova dal vivo (2026-11-17)
Tutte le 17 fonti raggiungibili, 63 notizie raccolte, 9 scelte (aziende, tech, ricerca, materiali) in circa 60 s. Chat provata: cita la notizia sui materiali della rassegna.
Con la scienza: tutte le 22 fonti raggiungibili, 84 notizie raccolte, 10 scelte (2 di scienza) in circa 45 s.
Con enkk.me/aio (2026-11-19): 8 notizie AI dalla pagina più 4 di scienza, materiali e ricerca scelte da Gemini.
Il feed di Science spezza la data su due righe (`2026-11-17\nT02:50`): `parseFeed` toglie lo spazio prima di `T`.

## File
- `server/connectors/aiNewsConnector.js` — fonti, raccolta, rassegna
- `server/feeds.js` — lettura di feed e pagine (`collectNews`), condivisa con [[cassian-vance]]
- `server/schedule.js` — orari fissi (condiviso con [[caelum-breeze]])
- `public/src/main.js` — ramo `dir_ainews` di `renderDepartmentDashboard`, funzione `refreshAiNews`
