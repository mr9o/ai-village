---
titolo: Problemi noti
aggiornato: 2026-12-03
---

# Problemi noti

Quando un problema viene risolto: toglierlo da qui e scriverlo nel [[log]].

- **`/api/world` mostra la memoria degli agenti**, comprese le ultime chat con l'utente (ora salvate su disco). Va bene finché il villaggio è raggiungibile solo dai propri dispositivi via Tailscale ([[accesso-remoto]]); non esporlo su Internet senza togliere la memoria dalla risposta.
- **Gemini a volte sovraccarico (503)**, soprattutto `gemini-4-hydrogen`, `gemini-3.8-flash` e `gemini-3.5-flash`. La catena `GEMINI_MODELS` passa al modello successivo, ma se è sovraccarico anche l'ultimo (`gemini-3.1-flash-lite`), la rassegna resta in errore fino all'orario successivo: la riserva OpenRouter non vale per la rassegna, perché non sa leggere le pagine (vedi [[llm-routing]]).
- **Quota gratuita Gemini**: `google_search` dà 429, `url_context` funziona.
- **ilMeteo.it e meteo UniTo** non vengono letti da `url_context` (vedi [[caelum-breeze]]).
- **Strumenti web della sessione di Claude Code** (ricerca e lettura pagine) danno errore di modello "openrouter/free": le informazioni esterne vanno verificate a mano. Ancora così il 2026-12-03 dopo aver tolto OpenRouter dalle impostazioni globali: da riprovare in una sessione nuova.
- **Outlook (account di scuola o lavoro)**: con ogni probabilità Microsoft non accetta più la password per le app via IMAP, quindi [[barnaby-il-postino]] non legge Outlook. Le regole le decide l'organizzazione. Due strade:
  1. inoltro automatico da Outlook a Gmail (Outlook web → Impostazioni → Posta → Inoltro): zero codice, ma l'organizzazione può bloccare l'inoltro verso l'esterno;
  2. Microsoft Graph con OAuth in sola lettura (`Mail.Read`), come per Google: serve che l'organizzazione permetta di approvare app, altrimenti approvazione dell'IT.
  Non usare le credenziali di altri programmi (es. Thunderbird) per aggirare le regole dell'organizzazione.
- **Il pannello si ridisegna ogni 4 s** con innerHTML: riferimenti a elementi del pannello scadono subito (nei test cliccare per coordinate).
