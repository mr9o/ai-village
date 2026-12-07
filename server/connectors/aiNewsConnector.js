// AI Village — Nova Turing | Connettore AI News LIVE
// Fonti: Hugging Face Trending Models + arXiv recenti (via API) e, per la rassegna,
// le notizie AI già riassunte da enkk.me/aio (senza LLM) più i feed di scienza e materiali.

const fs = require('fs');
const path = require('path');
const fetch = require('node-fetch');
const llm = require('../llm');
const { msToNext, everyDayAt } = require('../schedule');
const { collectNews } = require('../feeds');

const DIGEST_FILE = path.join(__dirname, '..', '..', 'data', 'ainews_digest.json'); // ultima rassegna
const DIGEST_HOURS = [7, 18]; // rassegna automatica solo a queste ore (le altre su richiesta)
const MAX_AGE_DAYS = 3;       // notizie più vecchie scartate (se la fonte ha la data)
const PER_SOURCE = 5;         // notizie per fonte passate a Gemini
const AIO_URL = 'https://enkk.me/aio/'; // Osservatorio AI: notizie AI già scelte e riassunte in italiano
const AIO_MAX = 8;            // notizie AI mostrate (le più importanti degli ultimi giorni)

// Fonti di scienza e materiali per la rassegna (le notizie AI arrivano da enkk.me/aio). rss = feed RSS/Atom. page = pagina senza feed: si prendono i link
// agli articoli e il titolo si ricava dall'indirizzo (senza data).
const NEWS_SOURCES = [
  // Scienza in generale
  { name: 'Nature', cat: 'scienza', rss: 'https://www.nature.com/nature.rss' },
  { name: 'Science', cat: 'scienza', rss: 'https://www.science.org/rss/news_current.xml' },
  { name: 'Quanta Magazine', cat: 'scienza', rss: 'https://www.quantamagazine.org/feed/' },
  { name: 'New Scientist', cat: 'scienza', rss: 'https://www.newscientist.com/feed/home/' },
  { name: 'Scientific American', cat: 'scienza', rss: 'http://rss.sciam.com/ScientificAmerican-Global' },
  // Ricerca sui materiali
  { name: 'arXiv (materiali)', cat: 'materiali', rss: 'https://export.arxiv.org/api/query?search_query=cat:cond-mat.mtrl-sci&max_results=5&sortBy=submittedDate&sortOrder=descending' },
  { name: 'Nature Materials', cat: 'materiali', rss: 'https://www.nature.com/nmat.rss' },
  { name: 'Phys.org (materiali)', cat: 'materiali', rss: 'https://phys.org/rss-feed/physics-news/materials/' },
  { name: 'ScienceDaily (materiali)', cat: 'materiali', rss: 'https://www.sciencedaily.com/rss/matter_energy/materials_science.xml' }
];

class AiNewsConnector {
  constructor() {
    this.cache = null;
    this.cacheTime = null;
    this.CACHE_DURATION_MS = 30 * 60 * 1000; // 30 minuti
    this.fetchError = null;

    // All'avvio niente chiamate all'LLM: si mostra l'ultima rassegna salvata
    this.newsDigest = { status: 'idle', sintesi: '', items: [], updatedAt: null, error: null };
    try { this.newsDigest = { ...JSON.parse(fs.readFileSync(DIGEST_FILE, 'utf8')), status: 'ok', error: null }; } catch { /* nessuna rassegna salvata */ }

    this._fetchLive().catch(err => {
      this.fetchError = err.message;
      console.warn('⚠️  Nova: fetch AI news fallito, uso demo.', err.message);
    });

    setInterval(() => {
      this._fetchLive().catch(err => { this.fetchError = err.message; });
    }, this.CACHE_DURATION_MS);
    everyDayAt(DIGEST_HOURS, () => this.refreshDigest());
  }

  // Rassegna: le notizie AI arrivano già riassunte da enkk.me/aio (nessun token);
  // Gemini sceglie solo tra scienza, materiali e paper arXiv, e scrive la sintesi.
  async refreshDigest() {
    if (this.newsDigest.status === 'loading') return;
    this.newsDigest = { ...this.newsDigest, status: 'loading', error: null };
    try {
      const aio = await this._fetchAio().catch(err => { console.warn('⚠️  Nova: enkk.me/aio non raggiungibile.', err.message); return []; });
      let sintesi = '';
      let others = [];
      if (llm.isAvailable('gemini')) {
        await this._fetchLive().catch(() => {}); // modelli HF e paper arXiv aggiornati
        const news = await collectNews(NEWS_SOURCES, { maxAgeDays: MAX_AGE_DAYS, perSource: PER_SOURCE, who: 'Nova' });
        const papers = (this.cache?.latestPapers || []).map(p => ({ title: p.title, url: p.url, date: p.published, fonte: 'arXiv (AI)', cat: 'ricerca' }));
        const all = [...news, ...papers];
        if (all.length) {
          const today = new Date().toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
          const fmt = (d) => d ? new Date(d).toLocaleDateString('sv-SE') : 'senza data';
          const prompt = [
            `Oggi è ${today}. Notizie AI già scelte (solo per la sintesi, non ripeterle):`,
            ...aio.map(n => `- ${n.titolo}`),
            '',
            'Notizie di scienza, materiali e ricerca raccolte (categoria · fonte · data · titolo · url):',
            ...all.map(n => `- [${n.cat}] ${n.fonte} · ${fmt(n.date)} · ${n.title} · ${n.url}`),
            '',
            'Da questa seconda lista scegli le 3-5 notizie più importanti, con almeno una di scienza e una sui materiali se ce ne sono. Rispondi SOLO con un oggetto JSON:',
            '{"sintesi": "2-3 frasi sul quadro della giornata, AI compresa", "notizie": [{"titolo": "titolo in italiano", "fonte": "...", "url": "url esatto dalla lista", "categoria": "ricerca|scienza|materiali", "perche": "una frase: perché conta"}]}',
            'Usa solo notizie della lista e non inventare dettagli oltre il titolo.'
          ].join('\n');
          const text = await llm.bozzaERevisione('gemini', {
            agente: 'dir_ainews',
            system: 'Sei Nova Turing, scout delle novità su AI, tecnologia, scienza e ricerca sui materiali. Rispondi in italiano, in modo chiaro e senza gergo inutile.',
            prompt
          });
          const json = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
          const urls = new Set(all.map(n => n.url));
          others = (json.notizie || []).filter(n => urls.has(n.url)); // scarta link inventati
          sintesi = json.sintesi || '';
        }
      }
      const items = [...aio, ...others];
      if (!items.length) throw new Error(llm.isAvailable('gemini') ? 'Nessuna fonte raggiungibile' : 'enkk.me/aio non raggiungibile e GEMINI_API_KEY assente');
      this.newsDigest = { status: 'ok', sintesi, items, updatedAt: new Date().toISOString(), error: null };
      fs.mkdirSync(path.dirname(DIGEST_FILE), { recursive: true });
      fs.writeFileSync(DIGEST_FILE, JSON.stringify({ sintesi, items, updatedAt: this.newsDigest.updatedAt }, null, 2));
      console.log(`🤖 Nova: rassegna aggiornata (${aio.length} da enkk.me/aio, ${others.length} di scienza e ricerca)`);
    } catch (err) {
      this.newsDigest = { ...this.newsDigest, status: 'error', error: err.message };
      console.warn('⚠️  Nova: rassegna fallita.', err.message);
    }
  }

  // Notizie AI di enkk.me/aio: HTML statico, ogni notizia è un <div class="it"> con data,
  // titolo e link, categoria, impatto (1-5) e riassunto. Si tengono le più importanti recenti.
  async _fetchAio() {
    const res = await fetch(AIO_URL, { headers: { 'User-Agent': 'Mozilla/5.0 (AI Village)' }, timeout: 15000 });
    if (!res.ok) throw new Error(`enkk.me/aio ${res.status}`);
    const html = await res.text();
    const text = (s) => (s || '').replace(/<[^>]+>/g, '').replace(/&#0?39;/g, "'").replace(/&quot;/g, '"')
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim();
    const cutoff = Date.now() - MAX_AGE_DAYS * 86400000;
    return html.split('<div class="it"').slice(1).map(it => ({
      date: (it.match(/<time datetime="([\d-]+)"/) || [])[1],
      url: (it.match(/<h3><a href="([^"]+)"/) || [])[1],
      titolo: text((it.match(/<h3><a [^>]*>([\s\S]*?)<\/a>/) || [])[1]),
      categoria: text((it.match(/<span class="cat">([\s\S]*?)<\/span>/) || [])[1]).toLowerCase(),
      impatto: Number((it.match(/Impatto[^:]*: (\d)/) || [])[1] || 0),
      perche: text((it.match(/<p>([\s\S]*?)<\/p>/) || [])[1]),
      fonte: text((it.match(/<div class="refs"><a [^>]*>([\s\S]*?)<\/a>/) || [])[1]) || 'enkk.me/aio'
    }))
      .filter(n => n.url && n.titolo && Date.parse(n.date) >= cutoff)
      .sort((a, b) => b.impatto - a.impatto || b.date.localeCompare(a.date))
      .slice(0, AIO_MAX)
      .map(({ titolo, fonte, url, categoria, perche }) => ({ titolo, fonte, url, categoria, perche }));
  }

  async _fetchLive() {
    const results = await Promise.allSettled([
      this._fetchHuggingFaceTrending(),
      this._fetchArxivCS()
    ]);

    const hfModels = results[0].status === 'fulfilled' ? results[0].value : [];
    const arxivPapers = results[1].status === 'fulfilled' ? results[1].value : [];

    this.cache = {
      trendingModels: hfModels,
      latestPapers: arxivPapers,
      novaDigest: this._buildDigest(hfModels, arxivPapers),
      source: 'live',
      fetchedAt: new Date().toISOString()
    };
    this.fetchError = null;
    console.log(`🤖 Nova: AI news aggiornate (${hfModels.length} modelli, ${arxivPapers.length} paper)`);
  }

  async _fetchHuggingFaceTrending() {
    const url = 'https://huggingface.co/api/models?sort=trendingScore&direction=-1&limit=8&full=false';
    const res = await fetch(url, { headers: { 'Accept': 'application/json' } });
    if (!res.ok) throw new Error(`HF API ${res.status}`);
    const data = await res.json();

    return data.map(m => ({
      id: m.id,
      name: m.id.split('/').pop(),
      author: m.id.split('/')[0] || 'unknown',
      likes: m.likes || 0,
      downloads: m.downloads || 0,
      pipeline: m.pipeline_tag || 'N/D',
      url: `https://huggingface.co/${m.id}`,
      trendingScore: m.trendingScore ? Math.round(m.trendingScore) : 0
    }));
  }

  async _fetchArxivCS() {
    // arXiv API: Ultimi 5 paper su AI/ML/LLM
    const query = encodeURIComponent('ti:LLM OR ti:language model OR ti:transformer OR ti:diffusion OR ti:agent');
    const url = `https://export.arxiv.org/api/query?search_query=cat:cs.AI+AND+${query}&start=0&max_results=5&sortBy=submittedDate&sortOrder=descending`;

    const res = await fetch(url);
    if (!res.ok) throw new Error(`arXiv API ${res.status}`);
    const text = await res.text();

    // Parse XML semplice senza dipendenze
    const entries = text.split('<entry>').slice(1);
    return entries.map(e => {
      const title = (e.match(/<title>([\s\S]*?)<\/title>/) || [])[1]?.replace(/\s+/g, ' ').trim() || 'N/D';
      const summary = (e.match(/<summary>([\s\S]*?)<\/summary>/) || [])[1]?.replace(/\s+/g, ' ').trim().substring(0, 150) + '...' || '';
      const id = (e.match(/<id>([\s\S]*?)<\/id>/) || [])[1]?.trim() || '';
      const published = (e.match(/<published>([\s\S]*?)<\/published>/) || [])[1]?.substring(0, 10) || '';
      const authors = [...e.matchAll(/<name>([\s\S]*?)<\/name>/g)].map(m => m[1].trim()).slice(0, 3).join(', ');

      return { title, summary, url: id, published, authors };
    });
  }

  _buildDigest(models, papers) {
    const topModel = models[0];
    const digestLines = [];

    if (topModel) {
      digestLines.push(`🔥 Trending su HuggingFace: **${topModel.name}** di ${topModel.author} (${topModel.likes.toLocaleString()} ❤️)`);
    }
    if (papers[0]) {
      digestLines.push(`📄 Paper caldo su arXiv: "${papers[0].title.substring(0, 60)}..." (${papers[0].published})`);
    }
    digestLines.push(`Nova sta monitorando ${models.length} modelli trending e ${papers.length} paper recenti.`);

    return digestLines.join('\n');
  }

  _getDemoData() {
    return {
      trendingModels: [
        { id: 'meta-llama/Llama-3.1-70B-Instruct', name: 'Llama-3.1-70B-Instruct', author: 'meta-llama', likes: 12400, downloads: 2800000, pipeline: 'text-generation', url: 'https://huggingface.co/meta-llama/Llama-3.1-70B-Instruct', trendingScore: 980 },
        { id: 'mistralai/Mistral-7B-Instruct-v0.3', name: 'Mistral-7B-Instruct-v0.3', author: 'mistralai', likes: 8900, downloads: 1500000, pipeline: 'text-generation', url: 'https://huggingface.co/mistralai/Mistral-7B-Instruct-v0.3', trendingScore: 740 },
        { id: 'google/gemma-2-27b-it', name: 'gemma-2-27b-it', author: 'google', likes: 4200, downloads: 890000, pipeline: 'text-generation', url: 'https://huggingface.co/google/gemma-2-27b-it', trendingScore: 620 }
      ],
      latestPapers: [
        { title: 'Large Language Models as Autonomous Agents: A Survey', summary: 'Comprehensive survey on LLM-based autonomous agents, covering architecture, planning, memory and execution frameworks...', url: 'https://arxiv.org/abs/2406.01234', published: '2026-11-15', authors: 'Wang, L., Zhang, Y., Liu, M.' },
        { title: 'Efficient Inference for Billion-Scale Language Models', summary: 'Novel quantization techniques enabling deployment of 70B+ models on consumer hardware with minimal quality degradation...', url: 'https://arxiv.org/abs/2406.05678', published: '2026-11-14', authors: 'Chen, X., Kim, J., Patel, A.' }
      ],
      novaDigest: '🔥 Trending: Llama-3.1-70B-Instruct\n📄 Paper caldo: "LLMs as Autonomous Agents"\nModalità demo — configura .env per dati live.',
      source: 'demo',
      fetchedAt: null
    };
  }

  getDigest() {
    const data = this.cache || this._getDemoData();
    return {
      ...data,
      newsDigest: { ...this.newsDigest, nextAt: new Date(Date.now() + msToNext(DIGEST_HOURS)).toISOString() },
      fetchError: this.fetchError,
      liveActive: !!this.cache
    };
  }
}

module.exports = { AiNewsConnector };
