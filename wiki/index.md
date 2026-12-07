---
titolo: Indice del wiki
aggiornato: 2026-12-07
---

# Indice del wiki di AI Village

Punto di partenza di ogni sessione. Una riga per pagina; il grafo è su http://localhost:3000/wiki.

- [[architettura]] — come sono collegati server, WebSocket, connettori e frontend Phaser
- [[agenti]] — TheGreatClock e i 6 Direttori: dominio, connettore, fonte dati, stato
- [[caelum-breeze]] — Direttore meteo: Open-Meteo, rassegna di 4 siti con Gemini, storico oggi/ieri
- [[nova-turing]] — Direttrice AI news: notizie AI da enkk.me/aio senza LLM; scienza, materiali e paper scelti da Gemini alle 7 e 18
- [[cassian-vance]] — Direttore trading: crypto, borse, cambi e materie prime live; rassegna dei mercati alle 8 e 22
- [[eleanor-vance]] — Direttrice ricerca: ogni giorno 15 paper (arXiv + riviste Q1) con sintesi, ogni domenica una revisione della letteratura
- [[barnaby-il-postino]] — Direttore email: Gmail + Outlook in sola lettura, Claude smista e riassume, bozze in `.md` mai inviate, conversazioni e mittenti
- [[silas-sterling]] — Direttore finanza: movimenti da estratto conto, foto o testo dettato letti da Claude; dove vanno i soldi, budget, abbonamenti, obiettivi
- [[google-calendario]] — Google Calendar, Drive e Gmail attraverso i connettori di claude.ai: configurazione e `/api/calendario/eventi`
- [[accesso-remoto]] — villaggio autonomo sul mini PC di casa, visto da telefono e PC con Tailscale; sicurezza del server
- [[llm-routing]] — quale modello usa ogni agente (Gemini per cercare, Claude per scrivere) e `server/llm.js`
- [[decisioni]] — scelte fatte con l'utente e il perché
- [[problemi-noti]] — bug e limiti conosciuti, non ancora risolti
- [[roadmap]] — cosa resta da fare, in ordine
- [[log]] — registro cronologico delle modifiche
