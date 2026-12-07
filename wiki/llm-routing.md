---
titolo: Routing LLM
aggiornato: 2026-12-03
---

# Quale LLM usa ogni agente

Regola decisa dall'utente (vedi [[decisioni]]):
- agenti che **cercano informazioni sul web** → **Gemini** (ha la ricerca web integrata e costa poco);
- agenti che **redigono documenti** → **Claude** (scrive meglio);
- agenti misti (es. Eleanor) → Gemini cerca, Claude scrive.

Assegnazione: vedi la tabella in [[agenti]].

## `server/llm.js`
- `ask(provider, { system, prompt, tools, agente })` e `isAvailable(provider)`. `agente` (id di chi chiama) è obbligatorio.
- **Limite giornaliero**: al massimo `LLM_LIMITE_GIORNALIERO` chiamate al giorno per agente (default 60), contate in `data/chiamate-llm.json` e azzerate a mezzanotte. Oltre il limite la chiamata fallisce con un errore («Limite giornaliero … raggiunto»), che finisce nella chat o nell'esito del lavoro. Ha preso il posto di `core/system/AgentCreditManager.js` (mai collegato, rimosso).
- **Tirocinanti** — `bozzaERevisione(provider, {…})`: il tirocinante scrive la bozza con il modello economico (Gemini: `GEMINI_MODELLO_TIROCINANTE`, default l'ultimo di `GEMINI_MODELS`, senza catena di riserva; Claude: `CLAUDE_MODELLO_TIROCINANTE`, default `haiku`), poi il Direttore la rilegge col suo modello, senza strumenti, e restituisce la versione finale nello stesso formato. Se la bozza fallisce lavora direttamente il Direttore; se fallisce la revisione il lavoro non è completato. Ogni lavoro costa quindi 2 chiamate. La usano i lavori a orario dei connettori (posta, resoconto di Silas, lista e revisione di Eleanor, rassegne di Caelum, Cassian e Nova); la chat e l'estrazione dei movimenti di Silas restano a chiamata singola. Il contenuto delle email resta su Claude anche per il tirocinante.
- Gemini: REST `generateContent`, chiave `GEMINI_API_KEY`, catena di modelli `GEMINI_MODELS` provata in ordine: `gemini-4-hydrogen` → `gemini-3.8-flash` → `gemini-3.5-flash` → `gemini-3.1-flash-lite`. Si passa al successivo su 429, 503 o timeout (30 s per modello, 90 s per l'ultimo). L'ordine si cambia con `GEMINI_MODELS` nel `.env`. `gemini-2.5-flash` non è più dato ai nuovi account. Strumenti opzionali `url_context` e `google_search` (quest'ultimo fuori quota gratuita).
- Ultima riserva: **OpenRouter** (`OPENROUTER_API_KEY`, modello `OPENROUTER_MODEL`, default `openrouter/free`; la chiave gratuita dà circa 50 chiamate al giorno). Si usa solo se tutta la catena Gemini fallisce e **solo per richieste senza strumenti** (la chat): non sa leggere le pagine, quindi per la rassegna inventerebbe.
- Claude: **CLI di Claude Code** (`claude -p`) sull'abbonamento dell'utente, niente API a pagamento né `ANTHROPIC_API_KEY`. `isAvailable('claude')` è vero se il comando `claude` è nel PATH.
  - Gira nella cartella `data/claude` con `--setting-sources project,local` e senza le variabili `ANTHROPIC_*`/`CLAUDE*`: le impostazioni utente del PC mandano Claude Code su OpenRouter, così invece usa il login claude.ai (`claude auth login --claudeai`, fatto dall'utente).
  - Plugin abilitati in `data/claude/.claude/settings.local.json` (installati con `claude plugin install … --scope local` da quella cartella; serve git nel PATH). Oggi: `research-superpowers` (skill `literature-review`).
  - I connettori claude.ai dell'utente sono visibili (es. `fasttrack literature open`, strumenti `mcp__claude_ai_fasttrack_literature_open__*`).
  - `tools` = strumenti consentiti senza chiedere (`--allowedTools`); timeout 15 minuti.
  - Usato da [[eleanor-vance]] per la revisione settimanale; se fallisce scrive Gemini.
  - Usato da [[barnaby-il-postino]] e [[silas-sterling]] per tutto, senza ripiego su Gemini (dati personali). Silas gli fa leggere anche le foto: le salva per poco in `data/claude/uploads/` e consente il tool `Read`.
- Un agente usa l'LLM solo se nel suo profilo in `server/teamHierarchy.json` c'è il campo `llm` (oggi [[caelum-breeze]], [[nova-turing]], [[cassian-vance]], [[eleanor-vance]], [[barnaby-il-postino]], [[silas-sterling]]).

## Account e chiavi
- Le chiavi stanno solo in `.env`, mai nel codice o nei commit.
- Per i servizi Google l'utente usa un account Google dedicato (istituzionale); la chiave Gemini va creata su aistudio.google.com con quell'account.
