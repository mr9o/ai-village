---
titolo: Caelum Breeze (meteo)
aggiornato: 2026-11-17
---

# Caelum Breeze — Direttore meteo

Primo agente completato (vedi [[agenti]]). Casa: Torre dei Venti. LLM: Gemini (vedi [[llm-routing]]).

## Cosa fa
- **Meteo base**: Open-Meteo (gratis, senza chiave), aggiornato ogni 15 minuti.
- **Località**: default Roma (o `WEATHER_CITY` in `.env`); dal pannello scrivi un paese e il geocoding di Open-Meteo trova le coordinate (messaggio WebSocket `SET_WEATHER_CITY`).
- **Rassegna dei siti**: automatica solo alle **8, 14 e 20** (scelta dell'utente, `DIGEST_HOURS`), altrimenti solo su richiesta (cambio di località). All'avvio del server non chiama l'LLM: mostra l'ultima rassegna di oggi salvata nello storico. Il pannello indica l'ora dell'ultimo aggiornamento e della prossima rassegna. Gemini legge 3BMeteo, MeteoAM, ilMeteo e, solo per Torino, il Dip. di Fisica UniTo, con lo strumento `url_context` (`google_search` non è nella quota gratuita: errore 429). Risponde con un array JSON `[{site, url, previsione, min, max}]`; se un sito non ha dati scrive "Non disponibile" invece di inventare.
- **Storico**: `data/weather_history.json` tiene solo oggi e ieri; i giorni più vecchi vengono cancellati a ogni salvataggio. Nel pannello c'è la sezione "Previsioni di ieri".
- **Chat**: risponde nel personaggio usando il report meteo come dati.

## Pannello
Titolo "Meteo — Caelum Breeze · città", regione a destra, ricerca località + pulsante Roma, rassegna di oggi, previsioni di ieri. Il registro memoria nella scheda dell'agente non c'è più per nessun agente (vedi [[decisioni]]).

## File
- `server/connectors/weatherConnector.js` — tutta la logica
- `public/src/main.js` — ramo `dir_weather` di `renderDepartmentDashboard`, funzione `setWeatherCity`

## Prova dal vivo (2026-11-17, `gemini-3.1-flash-lite`)
- Chat: risponde nel personaggio usando i dati Open-Meteo.
- Rassegna: 3BMeteo e MeteoAM letti con min/max; ilMeteo e UniTo "Non disponibile" (pagine non leggibili da Gemini).
- Senza `GEMINI_API_KEY` la rassegna mostra l'errore e la chat usa risposte preimpostate.
- Se Gemini è sovraccarico (503) la rassegna resta in errore fino all'orario successivo (8, 14, 20) o a un cambio di località (vedi [[problemi-noti]]).
