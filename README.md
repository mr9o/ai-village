# AI Village

Un villaggio 2D in cui vivono agenti AI che si occupano della tua giornata:

| Agente | Si occupa di | Dati |
|---|---|---|
| TheGreatClock | agenda, coordinamento, calendario | Google Calendar e Drive (connettori di Claude) |
| Barnaby il Postino | posta in sola lettura, bozze di risposta | Gmail (connettore di Claude) o Outlook (IMAP) |
| Silas Sterling | spese e budget | estratti conto, foto, testo |
| Dott.ssa Eleanor Vance | lista di lettura scientifica | arXiv e riviste |
| Caelum Breeze | meteo | Open-Meteo (gratis) |
| Cassian Vance | mercati | CoinGecko e feed (gratis) |
| Nova Turing | notizie AI | HuggingFace, arXiv, feed (gratis) |

## Avvio rapido
1. Installa [Node.js](https://nodejs.org/) 20 o più recente e [Claude Code](https://claude.com/claude-code).
2. Apri questa cartella con Claude Code e scrivi: **"collega il villaggio"**.
   Claude legge `CLAUDE.md` e ti guida passo passo: quale AI usare, quale posta, calendario, città.
3. Oppure a mano: `npm install`, copia `.env.example` in `.env`, compila ciò che ti serve, `npm start`
   e apri http://localhost:3000.

Nessuna chiave è obbligatoria: senza, il villaggio parte con mappa e dati pubblici, e gli agenti
che non hanno un collegamento restano in modalità dimostrativa.

## Costi
- Con un abbonamento Claude gli agenti "di fiducia" (posta, finanze, agenda) passano dalla CLI `claude`,
  senza API a pagamento.
- Gemini e OpenRouter si usano sul piano gratuito.
- C'è un limite giornaliero di chiamate per agente (`LLM_LIMITE_GIORNALIERO`).

## Privacy
Tutto resta sul tuo computer: `.env` (chiavi) e `data/` (posta letta, finanze, memoria degli agenti)
sono esclusi da git. Barnaby non invia mai email. Documentazione tecnica in `wiki/` (aprila anche da `/wiki`).

## Licenza
MIT, vedi `LICENSE`. Gli agenti di supporto in `.claude/agents/` vengono da ECC (licenza MIT, `LICENSE-ECC`).
