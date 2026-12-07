// AI Village — Accesso unico ai modelli linguistici.
// Gemini (agenti che cercano/leggono informazioni) via API; Claude (agenti che scrivono)
// via la CLI di Claude Code, che usa l'abbonamento dell'utente: niente API a pagamento.
const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

// Modelli Gemini in ordine di preferenza: se uno è sovraccarico (503), fuori quota (429)
// o non risponde in tempo, si passa al successivo. L'ultimo (flash-lite) è il più affidabile.
const GEMINI_MODELS = (process.env.GEMINI_MODELS || 'gemini-4-hydrogen,gemini-3.8-flash,gemini-3.5-flash,gemini-3.1-flash-lite')
  .split(',').map(m => m.trim()).filter(Boolean);
const RETRY_STATUS = [429, 503];

// La CLI `claude` c'è? (controllato una volta all'avvio)
let CLAUDE_CLI = false;
try { execFileSync(process.platform === 'win32' ? 'where' : 'which', ['claude'], { stdio: 'ignore' }); CLAUDE_CLI = true; } catch { /* non installata */ }

function isAvailable(provider) {
  if (provider === 'gemini') return !!process.env.GEMINI_API_KEY;
  if (provider === 'claude') return CLAUDE_CLI;
  return false;
}

// Claude Code in modalità non interattiva (`claude -p`), nella cartella data/claude:
// - senza le impostazioni utente (--setting-sources) e senza le variabili ANTHROPIC_*/CLAUDE*,
//   che sul PC dell'utente mandano Claude Code su OpenRouter: così usa il login all'abbonamento;
// - plugin e connettori si abilitano nelle impostazioni locali di quella cartella;
// - allowedTools: strumenti che può usare senza chiedere (es. il connettore della letteratura).
const CLAUDE_DIR = path.join(__dirname, '..', 'data', 'claude');

function askClaude(system, prompt, allowedTools = [], model = null) {
  fs.mkdirSync(CLAUDE_DIR, { recursive: true });
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(ANTHROPIC|CLAUDE)/.test(k)));
  const args = ['-p', '--output-format', 'json', '--no-session-persistence',
    '--setting-sources', 'project,local', '--append-system-prompt', system,
    ...(model ? ['--model', model] : []),
    ...(allowedTools.length ? ['--allowedTools', ...allowedTools] : [])];
  return new Promise((resolve, reject) => {
    const child = spawn('claude', args, { cwd: CLAUDE_DIR, env, windowsHide: true });
    let out = '', errOut = '';
    const timer = setTimeout(() => { child.kill(); reject(new Error('Claude: timeout (15 minuti)')); }, 15 * 60000);
    child.stdout.on('data', d => { out += d; });
    child.stderr.on('data', d => { errOut += d; });
    child.on('error', err => { clearTimeout(timer); reject(err); });
    child.on('close', () => {
      clearTimeout(timer);
      let data;
      try { data = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1)); }
      catch { return reject(new Error(`Claude: risposta non leggibile ${errOut.slice(0, 200)}`)); }
      if (data.is_error || !data.result) return reject(new Error(`Claude: ${data.result || 'risposta vuota'}`));
      resolve(data.result.trim());
    });
    child.stdin.end(prompt);
  });
}

async function askGeminiModel(model, body, timeoutMs) {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(`Gemini HTTP ${res.status}: ${data.error?.message || 'errore sconosciuto'}`);
    err.retry = RETRY_STATUS.includes(res.status);
    throw err;
  }
  const text = data.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('').trim();
  if (!text) throw new Error('Gemini ha restituito una risposta vuota');
  return text;
}

// Limite giornaliero di chiamate LLM per agente, salvato in data/ (riparte ogni giorno).
// Protegge quote e abbonamento da un agente che chiama in loop.
const LIMITE_GIORNALIERO = Number(process.env.LLM_LIMITE_GIORNALIERO ?? 60);
const CONTEGGIO_FILE = path.join(__dirname, '..', 'data', 'chiamate-llm.json');
let conteggio = {};
try { conteggio = JSON.parse(fs.readFileSync(CONTEGGIO_FILE, 'utf8')); } catch { /* primo avvio o file rovinato: si riparte da zero */ }

function contaChiamata(agente) {
  const oggi = new Date().toLocaleDateString('sv-SE');
  if (conteggio.giorno !== oggi || !conteggio.agenti) conteggio = { giorno: oggi, agenti: {} };
  const fatte = conteggio.agenti[agente] || 0;
  if (fatte >= LIMITE_GIORNALIERO) throw new Error(`Limite giornaliero di ${LIMITE_GIORNALIERO} chiamate LLM raggiunto`);
  conteggio.agenti[agente] = fatte + 1;
  try {
    fs.mkdirSync(path.dirname(CONTEGGIO_FILE), { recursive: true });
    fs.writeFileSync(CONTEGGIO_FILE, JSON.stringify(conteggio, null, 2));
  } catch (err) {
    console.warn('⚠️  LLM: conteggio delle chiamate non salvato.', err.message);
  }
}

// Restituisce il testo della risposta. Lancia un errore se falliscono tutti i modelli.
// agente — id dell'agente che chiama (per il limite giornaliero).
// tirocinante — usa il modello economico (vedi bozzaERevisione).
// tools — Gemini: ['url_context'] per leggere URL citati nel prompt, ['google_search'] per cercare sul web;
// Claude: nomi degli strumenti consentiti (vedi askClaude).
async function ask(provider, { system, prompt, tools = [], agente, tirocinante = false }) {
  if (!agente) throw new Error("llm.ask: manca l'agente che chiama");
  if (provider !== 'claude' && provider !== 'gemini') throw new Error(`Provider LLM non supportato: ${provider}`);
  if (provider === 'gemini' && !process.env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY mancante nel file .env');
  contaChiamata(agente);
  if (provider === 'claude') return askClaude(system, prompt, tools, tirocinante ? MODELLO_TIROCINANTE.claude : null);

  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    ...(tools.length ? { tools: tools.map(t => ({ [t]: {} })) } : {})
  };

  const modelli = tirocinante ? [MODELLO_TIROCINANTE.gemini] : GEMINI_MODELS;
  for (const [i, model] of modelli.entries()) {
    const last = i === modelli.length - 1;
    try {
      // 30 s per i modelli di riserva, 90 s per l'ultimo
      return await askGeminiModel(model, body, last ? 90000 : 30000);
    } catch (err) {
      const timeout = err.name === 'TimeoutError';
      if (!(err.retry || timeout)) throw err;
      // Ultima riserva: OpenRouter, ma solo senza strumenti (non sa leggere le pagine web)
      if (last) {
        if (!process.env.OPENROUTER_API_KEY || tools.length || tirocinante) throw err;
        console.warn(`⚠️  LLM: Gemini non disponibile, provo OpenRouter (${OPENROUTER_MODEL})`);
        return askOpenRouter(system, prompt);
      }
      console.warn(`⚠️  LLM: ${model} non disponibile (${timeout ? 'timeout' : err.message.slice(0, 60)}), provo ${modelli[i + 1]}`);
    }
  }
}

// Tirocinanti (workers_model_spec in teamHierarchy.json): un modello economico scrive la bozza,
// il modello del Direttore la rilegge e la approva o la corregge. Se la bozza non riesce
// lavora direttamente il Direttore; senza revisione riuscita il lavoro non è completato.
const MODELLO_TIROCINANTE = {
  gemini: process.env.GEMINI_MODELLO_TIROCINANTE || GEMINI_MODELS[GEMINI_MODELS.length - 1],
  claude: process.env.CLAUDE_MODELLO_TIROCINANTE || 'haiku'
};

async function bozzaERevisione(provider, { system, prompt, tools = [], agente }) {
  let bozza;
  try {
    bozza = await ask(provider, { system, prompt, tools, agente, tirocinante: true });
  } catch (err) {
    if (err.message.startsWith('Limite giornaliero')) throw err;
    console.warn(`⚠️  Tirocinante di ${agente}: bozza non riuscita, lavora il Direttore.`, err.message.slice(0, 120));
    return ask(provider, { system, prompt, tools, agente });
  }
  return ask(provider, {
    system,
    agente,
    prompt: [
      prompt,
      '',
      'BOZZA DEL TUO TIROCINANTE (da rivedere):',
      bozza,
      '',
      'Sei il Direttore: controlla la bozza sui dati qui sopra, correggi gli errori, togli ciò che è inventato e completa ciò che manca.',
      'Rispondi SOLO con la versione finale, nello stesso formato richiesto sopra.'
    ].join('\n')
  });
}

// OpenRouter: API compatibile OpenAI; con la chiave gratuita ~50 chiamate al giorno
const OPENROUTER_MODEL = process.env.OPENROUTER_MODEL || 'openrouter/free';

async function askOpenRouter(system, prompt) {
  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}` },
    body: JSON.stringify({
      model: OPENROUTER_MODEL,
      messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }]
    }),
    signal: AbortSignal.timeout(90000)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`OpenRouter HTTP ${res.status}: ${data.error?.message || 'errore sconosciuto'}`);
  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error('OpenRouter ha restituito una risposta vuota');
  return text;
}

module.exports = { ask, bozzaERevisione, isAvailable, GEMINI_MODELS, CLAUDE_DIR };
