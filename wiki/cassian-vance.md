---
titolo: Cassian Vance (trading)
aggiornato: 2026-11-17
---

# Cassian Vance — Direttore trading e mercati

Terzo agente completato (vedi [[agenti]]). Casa: Chalet dei Mercati. LLM: Gemini (vedi [[llm-routing]]).

## Cosa fa
- **Prezzi live** (ogni 5 minuti, senza LLM, senza chiavi):
  - crypto BTC, ETH, SOL da CoinGecko (prezzo in USD/EUR, variazione 24h, capitalizzazione);
  - borse, ETF, cambi e materie prime da Yahoo Finance (`/v8/finance/chart/<simbolo>?range=1d`): ultimo prezzo e variazione rispetto alla chiusura precedente (`chartPreviousClose`);
  - indice Fear & Greed crypto da alternative.me, con etichetta in italiano.
- **Watchlist** nelle costanti `CRYPTO` e `MARKETS` di `tradingConnector.js`: S&P 500, Nasdaq 100, Euro Stoxx 50, FTSE MIB, ETF FTSE All-World (VWCE), EUR/USD, oro, Brent. Per cambiarla si modificano quelle liste (simboli Yahoo).
- **Niente livelli di ingresso, target e stop**: tolti su scelta dell'utente (vedi [[decisioni]]). Il pannello mostra solo prezzi e variazioni.
- **Rassegna**: il server raccoglie notizie da CoinDesk, Cointelegraph, CNBC Markets, MarketWatch, Financial Times, Investing.com e Il Sole 24 Ore (Finanza). Gemini riceve titoli, link e i prezzi attuali; restituisce 8-10 notizie (categorie crypto, borse, macro, materie) e una sintesi del quadro. Nel prompt di sistema Cassian descrive i mercati **senza dare consigli di acquisto o vendita**. I link non presenti nella lista raccolta vengono scartati.
- **Orari**: automatica alle **8 e alle 22** (`DIGEST_HOURS`), altrimenti con il pulsante "Aggiorna ora" (messaggio WebSocket `REFRESH_TRADING`). All'avvio mostra l'ultima rassegna salvata in `data/trading_digest.json`.
- **Chat**: risponde nel personaggio usando prezzi e rassegna come dati.

## Prova dal vivo (2026-11-17)
- Prezzi: 3 crypto e 8 mercati, tutti presenti.
- Rassegna: tutte le 7 fonti raggiungibili, 8 notizie scelte in circa 50 s.
- Chat: cita i cali di Euro Stoxx e S&P e il Fear & Greed a 12.
- Fonti provate e scartate: Stooq (CSV ora 404), Yahoo Finance RSS, Milano Finanza e la pagina Mercati del Sole 24 Ore (404); Teleborsa (nessun feed).

## File
- `server/connectors/tradingConnector.js` — watchlist, prezzi, rassegna
- `server/feeds.js` — lettura dei feed, condivisa con [[nova-turing]]
- `server/schedule.js` — orari fissi
- `public/src/main.js` — ramo `dir_trading` di `renderDepartmentDashboard`, funzione `refreshTrading`
