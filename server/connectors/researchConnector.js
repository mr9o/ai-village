// AI Village — Eleanor Vance | Ricerca accademica LIVE
// Ogni giorno: paper nuovi da arXiv e da riviste Q1 (via OpenAlex) → lista di lettura di 15 paper
// (5 materiali, 5 ML/LLM per i materiali, 5 ML/LLM in generale) con sintesi in italiano.
// Ogni settimana: una revisione della letteratura salvata come documento Markdown.

const fs = require('fs');
const path = require('path');
const fetch = require('node-fetch');
const llm = require('../llm');
const { msToNext, everyDayAt } = require('../schedule');

const DATA_DIR = path.join(__dirname, '..', '..', 'data');
const LISTS_FILE = path.join(DATA_DIR, 'research_lists.json'); // liste degli ultimi giorni
const REVIEWS_DIR = path.join(DATA_DIR, 'revisioni');           // revisioni settimanali (.md)
const LIST_HOURS = [8];      // lista di lettura ogni giorno alle 8
const REVIEW_HOURS = [10];   // revisione la domenica alle 10
const REVIEW_DAY = 0;        // 0 = domenica
const KEEP_DAYS = 14;        // liste conservate (servono per la revisione e per non ripetere paper)
const PER_CAT = 5;

// Strumenti che Claude può usare senza chiedere durante la revisione: la skill e il connettore
// della letteratura (solo lettura). Il plugin si abilita in data/claude/.claude/settings.local.json.
const LIT = 'mcp__claude_ai_fasttrack_literature_open__';
const CLAUDE_TOOLS = ['Skill', 'ToolSearch', ...['search_papers', 'get_paper', 'recommend_similar', 'verify_reference'].map(t => LIT + t)];

const CATEGORIES = {
  materiali: 'Materiali (MOF, COF, scienza dei materiali)',
  ml_materiali: 'ML e LLM per scoprire e progettare materiali',
  ml: 'ML e LLM in generale'
};

// arXiv: una ricerca per categoria, i più recenti per data di invio
const ARXIV_QUERIES = {
  materiali: 'cat:cond-mat.mtrl-sci AND (abs:"metal-organic framework" OR abs:"covalent organic framework" OR abs:MOF OR abs:COF OR abs:porous)',
  ml_materiali: '(cat:cond-mat.mtrl-sci OR cat:physics.chem-ph) AND (abs:"machine learning" OR abs:"language model" OR abs:"deep learning" OR abs:generative)',
  ml: '(cat:cs.LG OR cat:cs.CL) AND (ti:"language model" OR ti:LLM OR ti:learning)'
};

// Riviste Q1 (ISSN) lette da OpenAlex. Senza chiave OpenAlex non permette la ricerca per
// parole, ma il filtro per rivista sì: Gemini sceglie poi i paper pertinenti.
const JOURNALS = {
  chimica: { days: 3, issn: ['1476-1122', '0002-7863', '0935-9648', '1433-7851', '0897-4756', '1755-4330', '2041-6520'] },
  calcolo: { days: 7, issn: ['2057-3960', '2635-098X', '2522-5839', '2662-8457', '0162-8828'] }
};

class ResearchConnector {
  constructor() {
    // All'avvio niente chiamate all'LLM: si mostrano l'ultima lista e l'ultima revisione salvate
    this.lists = [];
    try { this.lists = JSON.parse(fs.readFileSync(LISTS_FILE, 'utf8')); } catch { /* nessuna lista salvata */ }
    this.listStatus = { status: this.lists.length ? 'ok' : 'idle', error: null };
    const last = this._lastReview();
    this.review = { status: last.file ? 'ok' : 'idle', error: null, ...last };

    everyDayAt(LIST_HOURS, () => this.refreshList());
    everyDayAt(REVIEW_HOURS, () => { if (new Date().getDay() === REVIEW_DAY) this.writeReview(); });
  }

  // ── Lista di lettura del giorno ─────────────────────────────────────────
  // Se fallisce si ritenta dopo un'ora, al massimo 2 volte (solo se nel frattempo nessuno l'ha rifatta)
  async refreshList(tentativo = 0) {
    if (this.listStatus.status === 'loading') return;
    if (!llm.isAvailable('gemini') && !llm.isAvailable('claude')) {
      this.listStatus = { status: 'error', error: 'Serve GEMINI_API_KEY nel file .env' };
      return;
    }
    this.listStatus = { status: 'loading', error: null };
    try {
      const seen = new Set(this.lists.flatMap(l => l.items.map(p => p.url)));
      const results = await Promise.allSettled([
        ...Object.entries(ARXIV_QUERIES).map(([cat, q]) => this._fetchArxiv(q, cat)),
        ...Object.values(JOURNALS).map(j => this._fetchOpenAlex(j))
      ]);
      results.filter(r => r.status === 'rejected').forEach(r => console.warn('⚠️  Eleanor: fonte non raggiungibile.', r.reason.message));
      const byUrl = new Map();
      results.flatMap(r => r.status === 'fulfilled' ? r.value : [])
        .filter(p => p.url && !seen.has(p.url))
        .forEach(p => byUrl.set(p.url, p));
      const papers = [...byUrl.values()];
      if (!papers.length) throw new Error('Nessun paper nuovo dalle fonti');

      const prompt = [
        'Paper candidati (n · fonte · data · titolo · abstract):',
        ...papers.map((p, i) => `${i} · ${p.fonte} · ${p.data} · ${p.titolo} · ${p.abstract.slice(0, 700)}`),
        '',
        `Scegli ${PER_CAT} paper per ciascuna categoria, i più rilevanti e solidi:`,
        ...Object.entries(CATEGORIES).map(([k, v]) => `- ${k}: ${v}`),
        'Un paper va in una sola categoria; se una categoria ha meno candidati adatti, scegline meno.',
        'Per ognuno scrivi una sintesi in italiano di 2-3 frasi basata solo sull\'abstract (cosa fanno, risultato principale).',
        'Rispondi SOLO con un oggetto JSON:',
        '{"sintesi": "2-3 frasi sulle tendenze del giorno", "paper": [{"n": 0, "categoria": "materiali|ml_materiali|ml", "sintesi": "..."}]}'
      ].join('\n');

      const richiesta = {
        agente: 'dir_research',
        system: 'Sei la Dott.ssa Eleanor Vance, ricercatrice rigorosa in scienza dei materiali e machine learning. Rispondi in italiano, con precisione e senza esagerare i risultati.',
        prompt
      };
      let text;
      try {
        if (!llm.isAvailable('gemini')) throw new Error('Gemini non configurato');
        text = await llm.bozzaERevisione('gemini', richiesta);
      } catch (err) {
        // Gemini e OpenRouter non rispondono (es. 503 per sovraccarico): sceglie Claude
        if (!llm.isAvailable('claude')) throw err;
        console.warn('⚠️  Eleanor: Gemini non disponibile, la lista la sceglie Claude.', err.message.slice(0, 120));
        text = await llm.bozzaERevisione('claude', richiesta);
      }
      const json = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
      const items = (json.paper || [])
        .filter(x => papers[x.n] && CATEGORIES[x.categoria]) // scarta indici o categorie inventati
        .map(x => ({ ...papers[x.n], abstract: undefined, categoria: x.categoria, sintesi: x.sintesi }));

      this.lists = [{ date: new Date().toISOString(), sintesi: json.sintesi || '', items }, ...this.lists].slice(0, KEEP_DAYS);
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(LISTS_FILE, JSON.stringify(this.lists, null, 2));
      this.listStatus = { status: 'ok', error: null };
      console.log(`📜 Eleanor: lista di lettura aggiornata (${items.length} paper scelti su ${papers.length})`);
    } catch (err) {
      this.listStatus = { status: 'error', error: err.message };
      console.warn('⚠️  Eleanor: lista di lettura fallita.', err.message);
      if (tentativo < 2) {
        setTimeout(() => { if (this.listStatus.status === 'error') this.refreshList(tentativo + 1); }, 3600000);
      }
    }
  }

  async _fetchArxiv(query, cat) {
    const url = `https://export.arxiv.org/api/query?search_query=${encodeURIComponent(query)}&max_results=15&sortBy=submittedDate&sortOrder=descending`;
    const res = await fetch(url, { timeout: 30000 });
    if (!res.ok) throw new Error(`arXiv ${res.status}`);
    const xml = await res.text();
    const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();
    return xml.split('<entry>').slice(1).map(e => ({
      titolo: clean((e.match(/<title>([\s\S]*?)<\/title>/) || [])[1]),
      abstract: clean((e.match(/<summary>([\s\S]*?)<\/summary>/) || [])[1]),
      url: clean((e.match(/<id>([\s\S]*?)<\/id>/) || [])[1]).replace(/^http:/, 'https:'),
      data: ((e.match(/<published>([\s\S]*?)<\/published>/) || [])[1] || '').slice(0, 10),
      autori: [...e.matchAll(/<name>([\s\S]*?)<\/name>/g)].map(m => m[1].trim()).slice(0, 3).join(', '),
      fonte: `arXiv (${cat === 'ml' ? 'ML' : 'materiali'})`
    }));
  }

  async _fetchOpenAlex({ days, issn }) {
    const since = new Date(Date.now() - days * 864e5).toISOString().slice(0, 10);
    const key = process.env.OPENALEX_API_KEY ? `&api_key=${process.env.OPENALEX_API_KEY}` : '';
    const url = `https://api.openalex.org/works?filter=primary_location.source.issn:${issn.join('|')},from_publication_date:${since},has_abstract:true,type:article&sort=publication_date:desc&per_page=60&select=doi,id,title,publication_date,primary_location,abstract_inverted_index,authorships${key}`;
    const res = await fetch(url, { timeout: 30000 });
    if (!res.ok) throw new Error(`OpenAlex ${res.status}`);
    const data = await res.json();
    return (data.results || []).map(w => ({
      titolo: (w.title || '').replace(/<[^>]+>/g, ''),
      abstract: abstractFromIndex(w.abstract_inverted_index),
      url: w.doi || w.id,
      data: w.publication_date,
      autori: (w.authorships || []).slice(0, 3).map(a => a.author?.display_name).filter(Boolean).join(', '),
      fonte: w.primary_location?.source?.display_name || 'OpenAlex'
    }));
  }

  // ── Revisione settimanale della letteratura ─────────────────────────────
  // Scrive Claude se disponibile (vedi llm-routing), altrimenti Gemini
  async writeReview() {
    if (this.review.status === 'loading') return;
    let writer = llm.isAvailable('claude') ? 'claude' : 'gemini';
    if (!llm.isAvailable(writer)) {
      this.review = { ...this.review, status: 'error', error: 'Serve GEMINI_API_KEY nel file .env' };
      return;
    }
    const weekAgo = Date.now() - 7 * 864e5;
    const papers = this.lists.filter(l => new Date(l.date) >= weekAgo).flatMap(l => l.items);
    if (!papers.length) {
      this.review = { ...this.review, status: 'error', error: 'Nessuna lista di lettura negli ultimi 7 giorni' };
      return;
    }
    this.review = { ...this.review, status: 'loading', error: null };
    try {
      const today = new Date().toLocaleDateString('sv-SE');
      const prompt = [
        `Paper letti questa settimana (categoria · titolo · autori · fonte · data · url · sintesi), in tutto ${papers.length}:`,
        ...papers.map(p => `- [${p.categoria}] ${p.titolo} · ${p.autori} · ${p.fonte} · ${p.data} · ${p.url} · ${p.sintesi}`),
        '',
        `Scrivi una revisione della letteratura in italiano, in Markdown, intitolata "# Revisione della letteratura — settimana al ${today}".`,
        'Struttura: un paragrafo introduttivo; una sezione "##" per ciascuna delle tre aree',
        `(${Object.values(CATEGORIES).join('; ')}) che colleghi i paper fra loro per temi, metodi e risultati;`,
        'una sezione "## Tendenze e domande aperte"; infine "## Riferimenti" con l\'elenco numerato dei paper (titolo, autori, fonte, link).',
        'Cita i paper nel testo con il numero fra parentesi quadre, ad es. [3]. Usa solo le informazioni fornite: non inventare risultati.',
        'Rispondi solo con il documento Markdown.'
      ].join('\n');
      const system = 'Sei la Dott.ssa Eleanor Vance, ricercatrice rigorosa in scienza dei materiali e machine learning. Scrivi revisioni chiare, ben argomentate e fedeli alle fonti.';
      // Solo Claude: skill literature-review (plugin research-superpowers) e connettore della letteratura
      const claudePrompt = prompt + '\n\n' + [
        'Segui il metodo della skill research-superpowers:literature-review.',
        'Con gli strumenti del connettore fasttrack literature (search_papers, get_paper, recommend_similar, verify_reference)',
        'puoi collegare i paper della settimana ad altri lavori importanti: al massimo 8 riferimenti in più,',
        'aggiunti in fondo ai Riferimenti con link aperto, e verificati con verify_reference. Non inventare nulla.'
      ].join('\n');
      let text;
      try {
        text = await llm.bozzaERevisione(writer, writer === 'claude'
          ? { system, prompt: claudePrompt, tools: CLAUDE_TOOLS, agente: 'dir_research' }
          : { system, prompt, agente: 'dir_research' });
      } catch (err) {
        // Claude non disponibile (es. CLI senza login): scrive Gemini
        if (writer !== 'claude' || !llm.isAvailable('gemini')) throw err;
        console.warn('⚠️  Eleanor: Claude non disponibile, scrive Gemini.', err.message);
        writer = 'gemini';
        text = await llm.bozzaERevisione(writer, { system, prompt, agente: 'dir_research' });
      }
      const doc = text.replace(/^```(?:markdown)?\s*|\s*```$/g, '').trim();
      const file = path.join(REVIEWS_DIR, `revisione-${today}.md`);
      fs.mkdirSync(REVIEWS_DIR, { recursive: true });
      fs.writeFileSync(file, doc + '\n');
      this.review = { status: 'ok', error: null, ...this._lastReview() };
      console.log(`📜 Eleanor: revisione settimanale salvata (${path.basename(file)}, scritta con ${writer}, ${papers.length} paper)`);
    } catch (err) {
      this.review = { ...this.review, status: 'error', error: err.message };
      console.warn('⚠️  Eleanor: revisione fallita.', err.message);
    }
  }

  // Ultima revisione salvata: nome del file, data e testo
  _lastReview() {
    try {
      const file = fs.readdirSync(REVIEWS_DIR).filter(f => /^revisione-.*\.md$/.test(f)).sort().pop();
      if (!file) return {};
      const full = path.join(REVIEWS_DIR, file);
      return { file, updatedAt: fs.statSync(full).mtime.toISOString(), text: fs.readFileSync(full, 'utf8') };
    } catch { return {}; }
  }

  getSummary() {
    const latest = this.lists[0] || null;
    const nextReview = new Date(Date.now() + msToNext(REVIEW_HOURS));
    while (nextReview.getDay() !== REVIEW_DAY) nextReview.setDate(nextReview.getDate() + 1);
    return {
      categories: CATEGORIES,
      readingList: {
        ...this.listStatus,
        updatedAt: latest?.date || null,
        sintesi: latest?.sintesi || '',
        items: latest?.items || [],
        nextAt: new Date(Date.now() + msToNext(LIST_HOURS)).toISOString()
      },
      review: {
        status: this.review.status,
        error: this.review.error,
        file: this.review.file || null,
        updatedAt: this.review.updatedAt || null,
        writer: llm.isAvailable('claude') ? 'Claude' : 'Gemini',
        nextAt: nextReview.toISOString()
      }
    };
  }

  // Testo completo dell'ultima revisione (per la pagina /api/research/review)
  getReviewText() {
    return this.review.text || null;
  }
}

// OpenAlex dà l'abstract come indice parola → posizioni: lo si ricompone
function abstractFromIndex(index) {
  if (!index) return '';
  const words = [];
  for (const [word, positions] of Object.entries(index)) positions.forEach(p => { words[p] = word; });
  return words.filter(Boolean).join(' ');
}

module.exports = { ResearchConnector };
