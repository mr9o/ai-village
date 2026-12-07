require('dotenv').config();
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const { WorldState } = require('./worldState');
const { InboxConnector } = require('./connectors/inboxConnector');
const { FinanceConnector } = require('./connectors/financeConnector');
const { ResearchConnector } = require('./connectors/researchConnector');
const { WeatherConnector } = require('./connectors/weatherConnector');
const { TradingConnector } = require('./connectors/tradingConnector');
const { AiNewsConnector } = require('./connectors/aiNewsConnector');
const { AgendaOrchestrator } = require('./connectors/agendaOrchestrator');
const google = require('./google');

const PORT = process.env.PORT || 3000;
// Solo da questa macchina: dagli altri dispositivi si entra con Tailscale (`tailscale serve`), vedi wiki/accesso-remoto.md
const HOST = process.env.HOST || '127.0.0.1';
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const WIKI_DIR = path.join(__dirname, '..', 'wiki');

// Legge wiki/*.md: titolo dal frontmatter, testo e pagine collegate con [[nome]] o [[nome|testo]]
function readWiki() {
  return fs.readdirSync(WIKI_DIR).filter(f => f.endsWith('.md')).map(file => {
    const raw = fs.readFileSync(path.join(WIKI_DIR, file), 'utf8').replace(/\r\n/g, '\n');
    const fm = raw.match(/^---\n([\s\S]*?)\n---\n/);
    const name = file.slice(0, -3);
    return {
      name,
      title: fm?.[1].match(/^titolo:\s*(.+)$/m)?.[1] || name,
      updated: fm?.[1].match(/^aggiornato:\s*(.+)$/m)?.[1] || null,
      content: fm ? raw.slice(fm[0].length) : raw,
      links: [...new Set([...raw.matchAll(/\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g)].map(m => m[1].trim()))]
    };
  });
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp'
};

// ─── 1. Inizializza World Engine & TUTTI i Connettori ─────────────────────
const world = new WorldState();
const inbox = new InboxConnector();
const finance = new FinanceConnector();
const research = new ResearchConnector();
const weather = new WeatherConnector();
const trading = new TradingConnector();
const aiNews = new AiNewsConnector();
const agenda = new AgendaOrchestrator(() => inbox.delegheA('clock'));
// Deleghe di Barnaby mostrate nel pannello degli altri Direttori
const DELEGHE_PER = { dir_money: 'silas', dir_research: 'eleanor', dir_ainews: 'nova', dir_trading: 'cassian', dir_weather: 'caelum' };
// Questi ragionano con Gemini: le deleghe (prese dalle email) non entrano nella loro chat
const SENZA_EMAIL_IN_CHAT = ['dir_research', 'dir_ainews', 'dir_trading', 'dir_weather'];

// ─── Helper: parsing body JSON dalle richieste POST ───────────────────────
function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => { body += chunk.toString(); });
    req.on('end', () => {
      try { resolve(JSON.parse(body || '{}')); }
      catch (e) { resolve({}); }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, data) {
  const json = JSON.stringify(data);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(json)
  });
  res.end(json);
}

// ─── 2. Server HTTP (statico + API REST) ──────────────────────────────────
const server = http.createServer(async (req, res) => {
  const parsedUrl = new URL(req.url, `http://${req.headers.host}`);
  const pathname = parsedUrl.pathname;

  // ── API REST ──────────────────────────────────────────────────────────
  if (pathname.startsWith('/api/')) {
    // --- Barnaby il Postino (Email) ---
    if (pathname === '/api/inbox' && req.method === 'GET') {
      return sendJson(res, 200, inbox.getEmails());
    }
    if (pathname === '/api/inbox/draft' && req.method === 'GET') {
      // Bozza di risposta come testo Markdown (Barnaby non invia mai nulla)
      const text = inbox.getDraft(parsedUrl.searchParams.get('file'));
      if (text === null) return sendJson(res, 404, { error: 'Bozza non trovata' });
      res.writeHead(200, { 'Content-Type': 'text/markdown; charset=utf-8' });
      return res.end(text);
    }

    // --- Caelum Breeze (Meteo) ---
    if (pathname === '/api/weather' && req.method === 'GET') {
      return sendJson(res, 200, weather.getReport());
    }

    // --- Cassian Vance (Trading) ---
    if (pathname === '/api/trading' && req.method === 'GET') {
      return sendJson(res, 200, trading.getReport());
    }

    // --- Nova Turing (AI News) ---
    if (pathname === '/api/ainews' && req.method === 'GET') {
      return sendJson(res, 200, aiNews.getDigest());
    }

    // --- Silas Sterling (Finance) ---
    if (pathname === '/api/finance' && req.method === 'GET') {
      return sendJson(res, 200, finance.getSummary());
    }
    if (pathname === '/api/finance/resoconto' && req.method === 'GET') {
      return sendJson(res, 200, finance.getResoconto());
    }

    // --- Eleanor Vance (Research) ---
    if (pathname === '/api/research' && req.method === 'GET') {
      return sendJson(res, 200, research.getSummary());
    }
    if (pathname === '/api/research/review' && req.method === 'GET') {
      // Ultima revisione settimanale come testo Markdown
      const text = research.getReviewText() || 'Nessuna revisione ancora scritta.';
      res.writeHead(200, { 'Content-Type': 'text/markdown; charset=utf-8' });
      return res.end(text);
    }

    // --- TheGreatClock (Agenda) ---
    if (pathname === '/api/agenda' && req.method === 'GET') {
      return sendJson(res, 200, agenda.getAgenda());
    }
    // Controllo di salute per il gestore di processi / monitoraggio sul mini server
    if (pathname === '/api/salute' && req.method === 'GET') {
      return sendJson(res, 200, { ok: true, uptime: Math.round(process.uptime()) });
    }

    if (pathname === '/api/agenda/toggle' && req.method === 'POST') {
      const body = await parseBody(req);
      if (typeof body.goalId !== 'string') return sendJson(res, 400, { error: 'goalId mancante' });
      agenda.toggleGoal(body.goalId);
      broadcast(getFullDepartmentPayload());
      return sendJson(res, 200, { success: true });
    }
    if (pathname === '/api/agenda/pianifica' && req.method === 'POST') {
      try {
        return sendJson(res, 200, await pianificaOra());
      } catch (e) {
        console.error("[pianifica]", e.message);
        return sendJson(res, 502, { errore: "Pianificazione non riuscita" });
      }
    }
    if (pathname === '/api/agenda/durata' && req.method === 'POST') {
      // Risposta dell'utente a TheGreatClock: durata di un elemento rimasto senza, poi ripianifica
      const body = await parseBody(req);
      const { chiave, durataMin } = body;
      if (typeof chiave !== 'string' || !Number.isInteger(durataMin) || durataMin < 5 || durataMin > 480) {
        return sendJson(res, 400, { errore: "Servono chiave e durataMin (intero da 5 a 480)" });
      }
      if (!agenda.impostaDurata(chiave, durataMin)) return sendJson(res, 404, { errore: "Nessuna attività in attesa con questa chiave" });
      try {
        return sendJson(res, 200, await pianificaOra());
      } catch (e) {
        console.error("[durata]", e.message);
        return sendJson(res, 502, { errore: "Pianificazione non riuscita" });
      }
    }

    if (pathname === '/api/calendario/eventi' && req.method === 'GET') {
      // Eventi di Google Calendar da oggi ai prossimi 7 giorni
      if (!google.configurato()) return sendJson(res, 200, { configurato: false, eventi: [] });
      const inizio = new Date(); inizio.setHours(0, 0, 0, 0);
      const fine = new Date(inizio.getTime() + 7 * 24 * 3600 * 1000);
      try {
        return sendJson(res, 200, { configurato: true, eventi: await google.listEvents(inizio.toISOString(), fine.toISOString()) });
      } catch (e) {
        console.error("[calendario] Google Calendar:", e.message);
        return sendJson(res, 502, { configurato: true, errore: "Google Calendar non raggiungibile" });
      }
    }

    if (pathname === '/api/compiti' && req.method === 'GET') {
      // Compiti non da email (sintesi, studio, lavori) dal Google Sheet in GOOGLE_SHEET_ID
      if (!google.configurato('drive') || !process.env.GOOGLE_SHEET_ID) return sendJson(res, 200, { configurato: false, compiti: [] });
      try {
        return sendJson(res, 200, { configurato: true, compiti: await google.listTasks(process.env.GOOGLE_SHEET_ID) });
      } catch (e) {
        console.error("[compiti] Google Sheets:", e.message);
        return sendJson(res, 502, { configurato: true, errore: "Google Sheets non raggiungibile" });
      }
    }

    // --- Wiki del progetto: pagine e collegamenti [[...]] per il grafo ---
    if (pathname === '/api/wiki' && req.method === 'GET') {
      return sendJson(res, 200, readWiki());
    }

    // --- World state full snapshot ---
    if (pathname === '/api/world' && req.method === 'GET') {
      return sendJson(res, 200, getFullDepartmentPayload());
    }

    return sendJson(res, 404, { error: 'API endpoint non trovato' });
  }

  // ── File statici ──────────────────────────────────────────────────────
  let filePath = pathname === '/' ? '/index.html' : pathname === '/wiki' ? '/wiki.html' : pathname === '/finanze' ? '/finanze.html' : pathname;
  const safePath = path.normalize(filePath).replace(/^(\.\.[\\/\\])+/, '');
  const fullPath = path.join(PUBLIC_DIR, safePath);

  fs.stat(fullPath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end(`404 Not Found: ${pathname}`);
    }

    const ext = path.extname(fullPath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': contentType, 'Cache-Control': 'no-cache', 'Content-Length': stats.size });
    fs.createReadStream(fullPath).pipe(res);
  });
});

// ─── 3. WebSocket Real-time ───────────────────────────────────────────────
// Solo dalle pagine del villaggio: un altro sito aperto sul telefono non può collegarsi e leggere la posta
const wss = new WebSocketServer({
  server,
  verifyClient: ({ origin, req }) => {
    try { return [req.headers.host, req.headers['x-forwarded-host']].includes(new URL(origin).host); } catch { return false; }
  }
});

// TheGreatClock: appuntamenti e risposte di Barnaby + compiti dello Sheet → calendario "Villaggio"
async function pianificaOra() {
  const compiti = google.configurato('drive') && process.env.GOOGLE_SHEET_ID ? await google.listTasks(process.env.GOOGLE_SHEET_ID) : [];
  const esito = await agenda.pianificaCalendario({ ...inbox.perIlCalendario(), compiti });
  broadcast(getFullDepartmentPayload());
  return esito;
}

function getFullDepartmentPayload() {
  const snapshot = world.getSnapshot();
  snapshot.departments = {
    the_great_clock: agenda.getAgenda(),
    dir_inbox: inbox.getEmails(),
    dir_money: finance.getSummary(),
    dir_research: research.getSummary(),
    dir_weather: weather.getReport(),
    dir_trading: trading.getReport(),
    dir_ainews: aiNews.getDigest()
  };
  for (const [id, agente] of Object.entries(DELEGHE_PER)) snapshot.departments[id].delegheDaBarnaby = inbox.delegheA(agente);
  return snapshot;
}

function broadcast(data) {
  const message = JSON.stringify(data);
  wss.clients.forEach(client => {
    if (client.readyState === 1) client.send(message);
  });
}

wss.on('connection', (ws) => {
  console.log('📡 Nuovo client connesso al villaggio!');
  ws.send(JSON.stringify(getFullDepartmentPayload()));

  ws.on('message', async (raw) => {
    try {
      const msg = JSON.parse(raw);

      if (msg.type === 'COMMAND_MOVE') {
        const { agentId, x, y, label } = msg;
        const updatedAgent = world.dispatchAgentCommand(agentId, x, y, label);
        if (updatedAgent) {
          broadcast({ type: 'AGENT_MOVED', agentId, x, y, label, status: updatedAgent.status, thought: updatedAgent.thought });
        }

      } else if (msg.type === 'CHAT_MESSAGE') {
        const { agentId, text } = msg;
        if (typeof text !== 'string') return;
        // TheGreatClock: se il messaggio risponde alla domanda sulle durate, le salva e ripianifica
        const impostate = agentId === 'the_great_clock' ? agenda.durateDaTesto(text) : null;
        if (impostate) {
          let reply = `[TheGreatClock - Chief of Staff]: Segnato: ${impostate.map(x => `«${x.titolo}» ${x.durataMin} min`).join(', ')}.`;
          try {
            const esito = await pianificaOra();
            reply += ` Messe in calendario: ${esito.nuovi.length}.`;
          } catch (e) {
            console.error("[durata chat]", e.message);
            reply += ' Non sono riuscito a pianificare, riprovo più tardi.';
          }
          broadcast({ type: 'AGENT_CHAT_REPLY', agentId, reply, thought: reply });
          return;
        }
        let context = getFullDepartmentPayload().departments[agentId];
        if (agentId === 'dir_inbox') context = { rassegna: context.rassegna, emails: context.emails }; // senza le viste doppie
        // Silas vede tutti i movimenti salvati (non solo gli ultimi 60 del pannello), per cercare anche nel passato
        if (agentId === 'dir_money') context = { ...context, movimenti: undefined, tuttiIMovimenti: finance.movimentiPerChat() };
        if (SENZA_EMAIL_IN_CHAT.includes(agentId)) context = { ...context, delegheDaBarnaby: undefined };
        const result = await world.handleUserChatMessage(agentId, text, context);
        if (result) {
          broadcast({ type: 'AGENT_CHAT_REPLY', agentId, reply: result.reply, thought: result.agent.thought });
        }

      } else if (msg.type === 'TOGGLE_GOAL') {
        if (typeof msg.goalId !== 'string') return;
        agenda.toggleGoal(msg.goalId);
        broadcast(getFullDepartmentPayload());

      // --- Silas: movimenti da file/foto/testo (letti da Claude), budget, obiettivi ---
      } else if (msg.type === 'FIN_UPLOAD') {
        finance.importFile(msg.name, msg.data); // il pannello mostra lo stato "loading" → "ok"
      } else if (msg.type === 'FIN_TEXT') {
        finance.addText(msg.text);
      } else if (msg.type === 'FIN_BUDGET') {
        finance.setBudget(msg.categoria, msg.limite);
        broadcast(getFullDepartmentPayload());
      } else if (msg.type === 'FIN_GOAL_ADD') {
        finance.addObiettivo(msg.nome, msg.target);
        broadcast(getFullDepartmentPayload());
      } else if (msg.type === 'FIN_GOAL_SET') {
        finance.setRisparmiato(msg.id, msg.valore);
        broadcast(getFullDepartmentPayload());
      } else if (msg.type === 'FIN_GOAL_DEL') {
        finance.removeObiettivo(msg.id);
        broadcast(getFullDepartmentPayload());
      } else if (msg.type === 'FIN_MOV_DEL') {
        finance.removeMovimento(msg.id);
        broadcast(getFullDepartmentPayload());

      } else if (msg.type === 'CHECK_MAIL') {
        inbox.checkMail(); // il pannello si aggiorna da solo con lo stato "loading" → "ok"

      } else if (msg.type === 'REFRESH_AINEWS') {
        aiNews.refreshDigest(); // il pannello si aggiorna da solo con lo stato "loading" → "ok"

      } else if (msg.type === 'REFRESH_TRADING') {
        trading.refreshDigest();

      } else if (msg.type === 'REFRESH_RESEARCH') {
        research.refreshList();

      } else if (msg.type === 'WRITE_RESEARCH_REVIEW') {
        research.writeReview();

      } else if (msg.type === 'SET_WEATHER_CITY') {
        try {
          const place = await weather.setCity(String(msg.city || '').trim() || 'Roma');
          ws.send(JSON.stringify({ type: 'WEATHER_CITY_SET', ok: true, ...place }));
        } catch (err) {
          ws.send(JSON.stringify({ type: 'WEATHER_CITY_SET', ok: false, error: err.message }));
        }
        broadcast(getFullDepartmentPayload());
      }

    } catch (e) {
      console.error('Errore gestione messaggio WebSocket:', e);
    }
  });

  ws.on('close', () => console.log('Client disconnesso.'));
});

// ─── 4. Tick del World Engine (ogni 4 secondi) ───────────────────────────
setInterval(() => {
  broadcast(getFullDepartmentPayload());
}, 4000);

// ─── 5. Routine giornaliera di TheGreatClock e dei Direttori (ogni 30 secondi) ─
setInterval(() => {
  for (const [id, agent] of Object.entries(world.agents)) {
    const activity = world.getScheduledActivity(id);
    if (!activity) continue;
    if (agent.location !== activity.location) {
      world.dispatchAgentCommand(id, activity.target.x, activity.target.y, activity.location);
      broadcast({ type: 'AGENT_MOVED', agentId: id, x: activity.target.x, y: activity.target.y, label: activity.location, status: activity.action, thought: activity.thought });
    } else if (agent.status === activity.action) {
      continue;
    }
    agent.status = activity.action;
    agent.thought = activity.thought;
  }
}, 30000);

// ─── 6. Routine di lavoro: ogni lavoro dei Direttori finisce nella loro memoria ─
// (gli orari restano nei connettori; qui si registra solo l'esito, senza dettagli d'errore)
function registraLavoro(connettore, metodo, agentId, descrizione, stato) {
  const originale = connettore[metodo].bind(connettore);
  connettore[metodo] = async (...args) => {
    const prima = stato();
    await originale(...args);
    const s = stato();
    if (s === prima) return; // il lavoro non è partito (già in corso o niente da fare)
    const riuscito = s && s.status !== 'error' && !s.errore;
    world.agents[agentId].memory.logEvent(`${descrizione}: ${riuscito ? 'fatto' : 'non riuscito'}`);
  };
}
registraLavoro(inbox, 'checkMail', 'dir_inbox', 'Controllo della posta', () => inbox.check);
registraLavoro(finance, 'writeResoconto', 'dir_money', 'Resoconto settimanale delle spese', () => finance.resoconto);
registraLavoro(research, 'refreshList', 'dir_research', 'Lista di lettura', () => research.listStatus);
registraLavoro(research, 'writeReview', 'dir_research', 'Revisione della letteratura', () => research.review);
registraLavoro(weather, '_fetchSitesDigest', 'dir_weather', 'Rassegna dei siti meteo', () => weather.sitesDigest);
registraLavoro(trading, 'refreshDigest', 'dir_trading', 'Rassegna dei mercati', () => trading.marketDigest);
registraLavoro(aiNews, 'refreshDigest', 'dir_ainews', 'Rassegna AI', () => aiNews.newsDigest);

// ─── 7. Memoria a lungo termine: ogni ora i diari dei giorni finiti ─────────
setTimeout(() => world.scriviDiari(), 60000);
setInterval(() => world.scriviDiari(), 3600000);

server.listen(PORT, HOST, () => {
  console.log(`===============================================`);
  console.log(`🏰 AI Village World Engine & WebSocket Server`);
  console.log(`👉 Porta: ${PORT} (HTTP & WebSocket + API REST)`);
  console.log(`👉 Barnaby il Postino (Inbox): ${inbox.getEmails().caselle.join(' + ') || 'nessuna casella nel .env'} (sola lettura)`);
  console.log(`👉 Caelum Breeze (Meteo):      LIVE open-meteo.com`);
  console.log(`👉 Cassian Vance (Trading):    LIVE CoinGecko + Yahoo + F&G`);
  console.log(`👉 Nova Turing (AI News):      LIVE HuggingFace + arXiv`);
  console.log(`👉 Silas, Eleanor, Agenda:     ATTIVI`);
  console.log(`👉 Apri nel browser:           http://localhost:${PORT}`);
  console.log(`👉 API snapshot world:         http://localhost:${PORT}/api/world`);
  console.log(`===============================================`);
});

// Spegnimento pulito (systemd/pm2 inviano SIGTERM): chiude il server e termina
for (const segnale of ['SIGTERM', 'SIGINT']) {
  process.on(segnale, () => {
    console.log(`[server] ${segnale} ricevuto, chiusura in corso`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  });
}
