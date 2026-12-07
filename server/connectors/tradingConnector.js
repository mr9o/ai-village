// AI Village — Cassian Vance | Connettore Trading LIVE
// Prezzi: CoinGecko (crypto) e Yahoo Finance (indici, ETF, cambi, materie prime), senza chiavi.
// Rassegna: notizie dai feed finanziari, scelte e commentate da Gemini alle 8 e alle 22.

const fs = require('fs');
const path = require('path');
const fetch = require('node-fetch');
const llm = require('../llm');
const { msToNext, everyDayAt } = require('../schedule');
const { collectNews } = require('../feeds');

const DIGEST_FILE = path.join(__dirname, '..', '..', 'data', 'trading_digest.json'); // ultima rassegna
const DIGEST_HOURS = [8, 22]; // apertura europea e dopo la chiusura USA
const REFRESH_MS = 5 * 60 * 1000;

// Watchlist: per cambiarla basta modificare queste liste
const CRYPTO = [
  { id: 'bitcoin', symbol: 'BTC', name: 'Bitcoin' },
  { id: 'ethereum', symbol: 'ETH', name: 'Ethereum' },
  { id: 'solana', symbol: 'SOL', name: 'Solana' }
];
const MARKETS = [ // simboli Yahoo Finance
  { symbol: '^GSPC', name: 'S&P 500', group: 'azioni' },
  { symbol: '^NDX', name: 'Nasdaq 100', group: 'azioni' },
  { symbol: '^STOXX50E', name: 'Euro Stoxx 50', group: 'azioni' },
  { symbol: 'FTSEMIB.MI', name: 'FTSE MIB', group: 'azioni' },
  { symbol: 'VWCE.DE', name: 'ETF FTSE All-World', group: 'azioni' },
  { symbol: 'EURUSD=X', name: 'EUR/USD', group: 'cambi' },
  { symbol: 'GC=F', name: 'Oro', group: 'materie' },
  { symbol: 'BZ=F', name: 'Petrolio Brent', group: 'materie' }
];
const NEWS_SOURCES = [
  { name: 'CoinDesk', cat: 'crypto', rss: 'https://www.coindesk.com/arc/outboundfeeds/rss/' },
  { name: 'Cointelegraph', cat: 'crypto', rss: 'https://cointelegraph.com/rss' },
  { name: 'CNBC Markets', cat: 'mercati', rss: 'https://www.cnbc.com/id/100003114/device/rss/rss.html' },
  { name: 'MarketWatch', cat: 'mercati', rss: 'https://feeds.content.dowjones.io/public/rss/mw_topstories' },
  { name: 'Financial Times', cat: 'mercati', rss: 'https://www.ft.com/markets?format=rss' },
  { name: 'Investing.com', cat: 'mercati', rss: 'https://www.investing.com/rss/news.rss' },
  { name: 'Il Sole 24 Ore', cat: 'mercati', rss: 'https://www.ilsole24ore.com/rss/finanza.xml' }
];

const pct = (now, prev) => (prev ? parseFloat((((now - prev) / prev) * 100).toFixed(2)) : 0);

class TradingConnector {
  constructor() {
    this.cache = null;
    this.fetchError = null;

    // All'avvio niente chiamate all'LLM: si mostra l'ultima rassegna salvata
    this.marketDigest = { status: 'idle', sintesi: '', items: [], updatedAt: null, error: null };
    try { this.marketDigest = { ...JSON.parse(fs.readFileSync(DIGEST_FILE, 'utf8')), status: 'ok', error: null }; } catch { /* nessuna rassegna salvata */ }

    this._fetchLive().catch(err => {
      this.fetchError = err.message;
      console.warn('⚠️  Cassian: fetch trading fallito, uso demo.', err.message);
    });
    setInterval(() => { this._fetchLive().catch(err => { this.fetchError = err.message; }); }, REFRESH_MS);
    everyDayAt(DIGEST_HOURS, () => this.refreshDigest());
  }

  async _fetchCrypto() {
    const ids = CRYPTO.map(c => c.id).join(',');
    const res = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=usd,eur&include_24hr_change=true&include_market_cap=true`, { timeout: 20000 });
    if (!res.ok) throw new Error(`CoinGecko HTTP ${res.status}`);
    const prices = await res.json();
    return CRYPTO.map(c => {
      const p = prices[c.id];
      if (!p) return { ...c, price: 'N/D', change24h: null };
      return {
        ...c,
        price: p.usd.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }),
        priceEur: p.eur ? p.eur.toLocaleString('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }) : 'N/D',
        change24h: p.usd_24h_change ? parseFloat(p.usd_24h_change.toFixed(2)) : 0,
        marketCapB: p.usd_market_cap ? `$${(p.usd_market_cap / 1e9).toFixed(1)}B` : 'N/D'
      };
    });
  }

  // Ultimo prezzo e variazione rispetto alla chiusura precedente
  async _fetchMarkets() {
    const results = await Promise.allSettled(MARKETS.map(async m => {
      const res = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(m.symbol)}?range=1d&interval=1d`, { headers: { 'User-Agent': 'Mozilla/5.0' }, timeout: 20000 });
      if (!res.ok) throw new Error(`Yahoo HTTP ${res.status}`);
      const meta = (await res.json()).chart.result[0].meta;
      const price = meta.regularMarketPrice;
      return {
        ...m,
        price: price.toLocaleString('it-IT', { maximumFractionDigits: price < 10 ? 4 : 2 }),
        currency: meta.currency,
        change: pct(price, meta.chartPreviousClose),
        time: new Date(meta.regularMarketTime * 1000).toISOString()
      };
    }));
    results.forEach((r, i) => { if (r.status === 'rejected') console.warn(`⚠️  Cassian: ${MARKETS[i].name} non disponibile (${r.reason.message})`); });
    return results.filter(r => r.status === 'fulfilled').map(r => r.value);
  }

  async _fetchFearGreed() {
    const res = await fetch('https://api.alternative.me/fng/?limit=1', { timeout: 20000 });
    if (!res.ok) throw new Error(`F&G HTTP ${res.status}`);
    const val = parseInt((await res.json()).data[0].value);
    return {
      value: val,
      label: ['Paura estrema', 'Paura', 'Neutro', 'Avidità', 'Avidità estrema'][val <= 25 ? 0 : val <= 45 ? 1 : val <= 55 ? 2 : val <= 75 ? 3 : 4],
      color: val <= 25 ? '#e74c3c' : val <= 45 ? '#e67e22' : val <= 55 ? '#f1c40f' : val <= 75 ? '#27ae60' : '#2ecc71'
    };
  }

  async _fetchLive() {
    const [crypto, markets, fg] = await Promise.allSettled([this._fetchCrypto(), this._fetchMarkets(), this._fetchFearGreed()]);
    if (crypto.status === 'rejected' && !(markets.value || []).length) throw crypto.reason;
    const fearGreed = fg.status === 'fulfilled' ? fg.value : { value: 50, label: 'N/D', color: '#888' };
    this.cache = {
      watchlist: crypto.status === 'fulfilled' ? crypto.value : (this.cache?.watchlist || []),
      markets: markets.value || [],
      fearGreed,
      marketSentiment: fearGreed.value > 60 ? '📈 Sentiment crypto in fase di avidità'
        : fearGreed.value < 35 ? '📉 Sentiment crypto in fase di paura'
        : '📊 Sentiment crypto neutro',
      source: 'live',
      fetchedAt: new Date().toISOString()
    };
    this.fetchError = crypto.status === 'rejected' ? crypto.reason.message : null;
    console.log(`📈 Cassian: prezzi aggiornati (BTC: ${this.cache.watchlist[0]?.price || 'N/D'}, ${this.cache.markets.length} mercati)`);
  }

  // Rassegna: il server raccoglie notizie e prezzi veri, Gemini sceglie e commenta
  async refreshDigest() {
    if (this.marketDigest.status === 'loading') return;
    if (!llm.isAvailable('gemini')) {
      this.marketDigest = { ...this.marketDigest, status: 'error', error: 'Serve GEMINI_API_KEY nel file .env' };
      return;
    }
    this.marketDigest = { ...this.marketDigest, status: 'loading', error: null };
    try {
      await this._fetchLive().catch(() => {});
      const news = await collectNews(NEWS_SOURCES, { maxAgeDays: 2, perSource: 6, who: 'Cassian' });
      if (!news.length) throw new Error('Nessuna fonte raggiungibile');
      const d = this.cache || {};
      const sign = (n) => `${n >= 0 ? '+' : ''}${n}%`;
      const today = new Date().toLocaleString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
      const prompt = [
        `Oggi è ${today}. Prezzi attuali:`,
        ...(d.watchlist || []).map(c => `- ${c.name}: ${c.price} (${sign(c.change24h)} 24h)`),
        ...(d.markets || []).map(m => `- ${m.name}: ${m.price} ${m.currency} (${sign(m.change)} dalla chiusura precedente)`),
        `- Fear & Greed crypto: ${d.fearGreed?.value} (${d.fearGreed?.label})`,
        '',
        'Notizie raccolte (categoria · fonte · titolo · url):',
        ...news.map(n => `- [${n.cat}] ${n.fonte} · ${n.title} · ${n.url}`),
        '',
        'Scegli le 8-10 notizie più importanti per capire cosa muove crypto, borse, cambi e materie prime.',
        'Rispondi SOLO con un oggetto JSON:',
        '{"sintesi": "3-4 frasi sul quadro dei mercati, usando i prezzi sopra", "notizie": [{"titolo": "titolo in italiano", "fonte": "...", "url": "url esatto dalla lista", "categoria": "crypto|borse|macro|materie", "perche": "una frase: perché conta per i mercati"}]}',
        'Usa solo notizie della lista e non inventare dati oltre a titoli e prezzi.'
      ].join('\n');

      const text = await llm.bozzaERevisione('gemini', {
        agente: 'dir_trading',
        system: 'Sei Cassian Vance, analista di mercato: freddo, preciso, ragioni per probabilità. Descrivi cosa succede e perché, senza dare consigli di acquisto o vendita. Rispondi in italiano.',
        prompt
      });
      const json = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
      const urls = new Set(news.map(n => n.url));
      const items = (json.notizie || []).filter(n => urls.has(n.url)); // scarta link inventati
      this.marketDigest = { status: 'ok', sintesi: json.sintesi || '', items, updatedAt: new Date().toISOString(), error: null };
      fs.mkdirSync(path.dirname(DIGEST_FILE), { recursive: true });
      fs.writeFileSync(DIGEST_FILE, JSON.stringify({ sintesi: this.marketDigest.sintesi, items, updatedAt: this.marketDigest.updatedAt }, null, 2));
      console.log(`📈 Cassian: rassegna aggiornata (${items.length} notizie scelte su ${news.length})`);
    } catch (err) {
      this.marketDigest = { ...this.marketDigest, status: 'error', error: err.message };
      console.warn('⚠️  Cassian: rassegna fallita.', err.message);
    }
  }

  _getDemoData() {
    return {
      watchlist: [
        { symbol: 'BTC', name: 'Bitcoin', price: '$67,000', priceEur: '€62.000', change24h: 2.3, marketCapB: '$1.3T' },
        { symbol: 'ETH', name: 'Ethereum', price: '$3,500', priceEur: '€3.260', change24h: 1.8, marketCapB: '$420B' }
      ],
      markets: [],
      fearGreed: { value: 50, label: 'N/D', color: '#888' },
      marketSentiment: 'Modalità demo: prezzi non raggiungibili.',
      source: 'demo',
      fetchedAt: null
    };
  }

  getReport() {
    return {
      ...(this.cache || this._getDemoData()),
      marketDigest: { ...this.marketDigest, nextAt: new Date(Date.now() + msToNext(DIGEST_HOURS)).toISOString() },
      fetchError: this.fetchError,
      liveActive: !!this.cache
    };
  }
}

module.exports = { TradingConnector };
