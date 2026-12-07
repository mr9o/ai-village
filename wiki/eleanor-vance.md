---
titolo: Eleanor Vance (ricerca accademica)
aggiornato: 2026-12-03
---

# Dott.ssa Eleanor Vance — Direttrice ricerca accademica

Quarto agente completato (vedi [[agenti]]). Casa: Cenacolo dell'Archivio & Biblioteca. LLM: Gemini per scegliere e riassumere (Claude se Gemini non risponde), Claude per la revisione (vedi [[llm-routing]]).

## Cosa fa
- **Lista di lettura del giorno** (alle **8**, o con il pulsante "Aggiorna ora", messaggio WebSocket `REFRESH_RESEARCH`).
  - Il server raccoglie paper recenti da **arXiv** (3 ricerche, 15 risultati ciascuna) e da **riviste Q1 via OpenAlex** (filtro per ISSN).
  - Scarta i paper già proposti nelle liste salvate.
  - Gemini ne sceglie **5 per categoria**: materiali (MOF, COF), ML/LLM per scoprire e progettare materiali, ML/LLM in generale. Per ognuno scrive una sintesi in italiano basata solo sull'abstract, più una sintesi della giornata.
  - Indici o categorie inventati vengono scartati.
  - Se Gemini e OpenRouter non rispondono (es. 503 per sovraccarico) sceglie **Claude**. Se fallisce anche lui si ritenta dopo un'ora, al massimo 2 volte, solo se nel frattempo nessuno ha rifatto la lista.
- **Revisione della letteratura settimanale** (la **domenica alle 10**, o con "Scrivi ora", messaggio `WRITE_RESEARCH_REVIEW`).
  - Usa i paper delle liste degli ultimi 7 giorni e ne fa un documento Markdown con sezioni per area, tendenze e riferimenti numerati.
  - Viene salvata in `data/revisioni/revisione-AAAA-MM-GG.md`; l'ultima si apre su `/api/research/review` (pulsante "Apri").
  - La scrive **Claude** (CLI sull'abbonamento, vedi [[llm-routing]]) seguendo la skill `research-superpowers:literature-review`; con il connettore della letteratura (OpenAlex + Semantic Scholar) può aggiungere fino a 8 lavori collegati, verificati con `verify_reference`. Strumenti consentiti: `CLAUDE_TOOLS` in `researchConnector.js` (solo lettura).
  - Se Claude non c'è o fallisce, la scrive Gemini con i soli paper della settimana.
- **All'avvio** non chiama l'LLM: mostra l'ultima lista salvata (`data/research_lists.json`, ultimi 14 giorni) e l'ultima revisione.
- **Chat**: risponde nel personaggio usando lista e revisione come dati.

## Fonti
- **arXiv**: `cond-mat.mtrl-sci` con MOF/COF/porosi; `cond-mat.mtrl-sci` o `physics.chem-ph` con machine learning, LLM, deep learning, generativi; `cs.LG`/`cs.CL` con "language model", LLM o "learning" nel titolo.
- **Riviste (OpenAlex)**:
  - Chimica e materiali, ultimi 3 giorni: Nature Materials, JACS, Advanced Materials, Angewandte, Chemistry of Materials, Nature Chemistry, Chemical Science.
  - Calcolo e ML, ultimi 7 giorni: npj Computational Materials, Digital Discovery, Nature Machine Intelligence, Nature Computational Science, IEEE TPAMI.
- Senza chiave, OpenAlex rifiuta la ricerca per parole (429) ma accetta il filtro per rivista; Gemini sceglie poi i paper pertinenti. Con `OPENALEX_API_KEY` nel `.env` (gratuita, va creata dall'utente) la chiave viene aggiunta alle richieste.
- Matter, JMLR e TMLR non davano risultati in OpenAlex: escluse.

## Prova dal vivo (2026-11-17)
- 135 paper raccolti, 15 scelti (5+5+5) in circa 70 s; buona parte del tempo va nei timeout della catena Gemini.
- Revisione di 15 paper scritta con Gemini in circa 70 s.
- Revisione di 15 paper scritta con Claude (CLI) in circa 76 s, con 8 riferimenti di contesto trovati dal connettore e verificati su Crossref (es. NequIP, OC20, SELFIES).
- La chat consiglia un paper sui MOF della lista del giorno.
- Nella categoria "materiali" entrano anche materiali non MOF/COF (zeoliti, ossidi 2D): l'utente ha chiesto "materiali" in generale.

## File
- `server/connectors/researchConnector.js` — fonti, lista, revisione
- `server/server.js` — `/api/research`, `/api/research/review`, messaggi WebSocket
- `public/src/main.js` — ramo `dir_research` di `renderDepartmentDashboard`, funzioni `refreshResearch` e `writeResearchReview`
