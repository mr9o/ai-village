---
titolo: Accesso remoto
aggiornato: 2026-12-03
---

# Accesso remoto: villaggio sul mini PC, visto da telefono e PC

Decisione dell'utente (vedi [[decisioni]]):
- il villaggio gira da solo, 24 ore su 24, su un mini PC o un Raspberry di casa;
- l'utente lo guarda dal telefono e da un altro PC, attraverso Tailscale.

Non ancora provato: manca la macchina. I passi qui sotto sono il piano.

## Come è protetto
- Il server ascolta solo su `127.0.0.1` (variabile `HOST`). Gli altri dispositivi non arrivano direttamente alla porta 3000.
- `tailscale serve` fa da ponte. Apre `https://<nome-macchina>.<tailnet>.ts.net`, raggiungibile solo dai dispositivi collegati all'account Tailscale dell'utente, e gira le richieste a `localhost:3000`.
- Il WebSocket accetta solo le pagine del villaggio (controllo di `Origin` in `server/server.js`). Così un altro sito aperto sul telefono non può leggere i riassunti delle email.
- Niente più CORS `*`.
- Il frontend usa `wss:` quando la pagina è in `https:`.

## Preparare la macchina (una volta)
1. **Sistema a 64 bit.** Raspberry Pi OS 64-bit (Pi 4/5 con almeno 4 GB) oppure Ubuntu sul mini PC. Claude Code non gira su sistemi a 32 bit.
2. **Fuso orario.** `sudo timedatectl set-timezone Europe/Rome`: gli orari delle rassegne (`server/schedule.js`) usano l'ora locale.
3. **Programmi.**
   - Node.js: la stessa versione principale del PC di sviluppo.
   - git.
4. **Claude Code.** Installatore ufficiale, poi `claude` una volta per accedere con l'abbonamento: [[barnaby-il-postino]], [[eleanor-vance]] e TheGreatClock usano `claude -p` (vedi [[llm-routing]]).
5. **Il progetto: si copia la cartella** (scelta dell'utente, niente repository online).
   - Copiare tutta `Ai_Village` (chiavetta USB, oppure `scp -r` / Taildrop una volta attivo Tailscale) in `/home/utente/Ai_Village`.
   - Si può lasciare fuori `node_modules`: sul mini PC si rifà con `npm install`.
   - `.env` va copiato: contiene le chiavi. Va trattato come una password, quindi niente cartelle condivise o cloud.
   - `data/` si può copiare per tenere storico, posta già letta e revisioni; senza, il villaggio riparte da zero.
   - Con la cartella arriva anche `.git`: gli aggiornamenti futuri si portano ricopiando i file cambiati.
6. **Plugin di Eleanor.** Dentro `data/claude` lanciare `claude plugin install research-superpowers@anthropic-plugin-directory --scope local`.

## Avvio automatico (systemd)
File `/etc/systemd/system/ai-village.service`. Al posto di `utente` va il proprio nome utente.

```ini
[Unit]
Description=AI Village
After=network-online.target
Wants=network-online.target

[Service]
User=utente
WorkingDirectory=/home/utente/Ai_Village
Environment=PATH=/home/utente/.local/bin:/usr/local/bin:/usr/bin:/bin
ExecStart=/usr/bin/env npm start
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
```

Poi:
- `sudo systemctl enable --now ai-village`;
- i log si leggono con `journalctl -u ai-village -f`.

Il `PATH` deve contenere la cartella dove sta `claude`, altrimenti `isAvailable('claude')` restituisce falso.

Allo stop (`systemctl stop/restart`) systemd manda `SIGTERM`: il server chiude le connessioni ed esce, al massimo dopo 5 secondi (fine di `server/server.js`).

## Tailscale
1. **Sul mini PC.**
   - Installare Tailscale.
   - `sudo tailscale up` e accedere.
   - `sudo tailscale serve --bg 3000`: lo serve resta attivo anche dopo un riavvio.
2. **Sul telefono e sull'altro PC.** Installare l'app Tailscale e accedere con lo stesso account.
3. **Aprire il villaggio.** `https://<nome-macchina>.<tailnet>.ts.net`. Si può salvare sulla schermata home del telefono.

## Controllo e backup
- **Salute.** `GET /api/salute` risponde `{ ok: true, uptime }`. Senza dati interni, si può usare per un controllo periodico, per esempio `curl -fs localhost:3000/api/salute || systemctl restart ai-village` da cron.
- **Backup.** Contano solo `.env` (chiavi e token Google) e `data/` (storico, posta letta, revisioni). Basta una copia periodica su un disco esterno, cifrata se esce di casa. Il resto si ricrea dal codice.
- **Errori verso il browser.** Le rotte `/api/...` rispondono con messaggi generici. Il dettaglio va solo nel log (`journalctl`).

## Da verificare la prima volta
- La pagina si apre e il badge diventa "connettori attivi". Se resta su "riconnessione", il controllo `Origin` non riconosce l'host inoltrato da `tailscale serve`: va guardato in `verifyClient`.
- Sul telefono il layout ridotto è attivo. Sotto i 640 px restano solo nome, orologio, indicatori, zoom e Wiki, e la scheda dell'agente occupa tutta la larghezza.
- Dopo un riavvio del mini PC il villaggio riparte da solo.
