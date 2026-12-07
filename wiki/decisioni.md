---
titolo: Decisioni
aggiornato: 2026-12-03
---

# Decisioni prese con l'utente

Ogni voce: cosa, perché. Le più recenti in fondo.

- **Linee guida Karpathy** (4 principi: ragionare prima, semplicità, modifiche chirurgiche, obiettivi verificabili). Stanno in `CLAUDE.md`. Un passo = un commit.
- **Lingua italiana** per codice, commenti, interfaccia e risposte.
- **Segreti solo in `.env`**. L'utente scrive le chiavi nel file da sé e non le incolla in chat.
- **Barnaby non invia mai email**: propone solo bozze in file `.md` (l'utente: "deve solo proporre la bozza in un file md"). Niente SMTP nel codice.
- **Gemini per cercare, Claude per scrivere**: vedi [[llm-routing]].
- **Un agente alla volta**, l'ordine lo sceglie l'utente. Primo: [[caelum-breeze]].
- **Caelum**: default Roma; rassegna dai 4 siti indicati dall'utente; nessun registro memoria, solo le previsioni di ieri (l'utente: "non mi serve una memoria lì").
- **Wiki del progetto** sul modello "LLM Wiki" di Karpathy: pagine Markdown collegate con `[[link]]`, [[index]] e [[log]], grafo nel villaggio invece di Obsidian (l'utente non usa Obsidian). Nota: le idee di Karpathy sono riportate a memoria, gli strumenti web della sessione non funzionavano.
- **Nova**: rassegna alle 7 e 18 con fonti di aziende AI, tech, scienza e materiali (scelte dall'utente). Vedi [[nova-turing]].
- **Cassian**: crypto più borse/ETF, cambi e materie prime; niente livelli di ingresso, target e stop (l'utente li ha fatti togliere); rassegna dei mercati alle 8 e 22. Vedi [[cassian-vance]].
- **Eleanor**: temi materiali (MOF, COF), ML/LLM per i materiali, ML/LLM in generale; ogni giorno 15 paper (5 per area) da arXiv e riviste Q1; ogni settimana una revisione salvata come documento; "Gemini ora, Claude dopo". Orari (lista alle 8, revisione la domenica alle 10) scelti da me, da confermare. Vedi [[eleanor-vance]].
- **Claude senza API a pagamento**: l'utente usa il suo abbonamento, quindi Claude passa dalla CLI (`claude -p`) e non dall'SDK. Per la revisione di Eleanor l'utente ha scelto il plugin `research-superpowers` (skill `literature-review`) e il connettore della letteratura (OpenAlex + Semantic Scholar). Le impostazioni utente di Claude Code non si toccano. Vedi [[llm-routing]].
- **Niente "Registro memoria & eventi"** nella scheda degli agenti: tolto per tutti (l'utente: "non ha più senso di esistere"). La memoria persistente resta in [[roadmap]].
- **Barnaby**:
  - caselle Gmail e Outlook;
  - compiti: smistare e riassumere, bozze di risposta, rassegna della posta, deleghe agli altri agenti;
  - controlli alle 0, 8, 13 e 17;
  - raggruppa le email per mittente e per argomento, anche quando le risposte arrivano da indirizzi diversi.

  Le ultime due scelte le ho prese io: posta letta solo da Claude (niente Gemini) e mailbox in sola lettura. Vedi [[barnaby-il-postino]].
- **Solo Claude per Barnaby e TheGreatClock.** Niente Gemini per la posta e per l'agente che organizza la vita dell'utente (l'utente: "deve essere fatto con Claude").
- **Villaggio autonomo.**
  - Gira 24 ore su 24 su un mini PC o un Raspberry di casa.
  - L'utente lo apre dal telefono e da un altro PC con Tailscale.
  - Il server ascolta solo in locale.
  - Il codice arriva sul mini PC copiando la cartella, senza repository online (scelta dell'utente).

  Vedi [[accesso-remoto]].
- **Silas**:
  - le spese arrivano dall'estratto conto della banca (xlsx o csv: il formato non è noto), da foto/screenshot e da testo dettato con la tastiera del telefono;
  - compiti: dove vanno i soldi, budget per categoria, abbonamenti e scadenze, obiettivi di risparmio;
  - solo Claude.

  Le categorie fisse, il riconoscimento degli abbonamenti fatto nel codice e l'invio dei file via WebSocket li ho scelti io. Vedi [[silas-sterling]].
- **Toolkit ECC, installazione selettiva** (2026-12-03): solo 6 agenti in `.claude/agents/` (planner, code-reviewer, security-reviewer, silent-failure-hunter, code-simplifier, homelab-architect) con `model: inherit`. Niente regole ECC (contesto sempre caricato, in inglese, troppo lungo) né hook o plugin (eseguono codice a ogni azione). `CLAUDE.md` integrato con l'articolo su Karpathy e una sezione sicurezza: l'app è pensata per girare sul mini server di casa ([[accesso-remoto]]).
