// AI Village — Caelum Breeze | Connettore Meteo LIVE via Open-Meteo (free, no API key)
// Open-Meteo: https://open-meteo.com/ — 100% gratuito, nessuna registrazione

const fs = require('fs');
const path = require('path');
const fetch = require('node-fetch');
const llm = require('../llm');
const { msToNext, everyDayAt } = require('../schedule');

// Storico rassegne: solo oggi e ieri, i giorni più vecchi vengono cancellati
const HISTORY_FILE = path.join(__dirname, '..', '..', 'data', 'weather_history.json');
const dayKey = (offsetDays = 0) => new Date(Date.now() - offsetDays * 86400000).toLocaleDateString('sv-SE'); // AAAA-MM-GG

function loadHistory() {
  try { return JSON.parse(fs.readFileSync(HISTORY_FILE, 'utf8')); } catch { return {}; }
}

function saveToday(entry) {
  const today = dayKey(0), yesterday = dayKey(1);
  const old = loadHistory();
  const history = { [today]: entry };
  if (old[yesterday]) history[yesterday] = old[yesterday];
  fs.mkdirSync(path.dirname(HISTORY_FILE), { recursive: true });
  fs.writeFileSync(HISTORY_FILE, JSON.stringify(history, null, 2));
}

// Coordinate geografiche — modificabile nel .env
const DEFAULT_LAT = parseFloat(process.env.WEATHER_LAT || '41.9028'); // Roma
const DEFAULT_LON = parseFloat(process.env.WEATHER_LON || '12.4964');
const DEFAULT_CITY = process.env.WEATHER_CITY || 'Roma';
const DIGEST_HOURS = [8, 14, 20]; // rassegna siti automatica solo a queste ore (le altre su richiesta)

// Siti meteo da consultare per la località. Il Dip. di Fisica UniTo copre solo Torino.
function forecastSites(city) {
  const slug = city.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim().replace(/[^a-z0-9]+/g, '-');
  const sites = [
    { site: '3BMeteo', url: `https://www.3bmeteo.com/meteo/${slug}` },
    { site: 'Aeronautica Militare (MeteoAM)', url: `https://www.meteoam.it/it/meteo-citta/${slug}` },
    { site: 'ilMeteo.it', url: `https://www.ilmeteo.it/meteo/${encodeURIComponent(city)}` }
  ];
  if (slug === 'torino') sites.push({ site: 'Dip. di Fisica UniTo', url: 'https://www.meteo.dfg.unito.it/' });
  return sites;
}

const WMO_CODES = {
  0: { label: 'Cielo sereno', icon: '☀️' },
  1: { label: 'Prevalentemente sereno', icon: '🌤️' },
  2: { label: 'Parzialmente nuvoloso', icon: '⛅' },
  3: { label: 'Coperto', icon: '☁️' },
  45: { label: 'Nebbia', icon: '🌫️' },
  48: { label: 'Nebbia ghiacciata', icon: '🌫️' },
  51: { label: 'Pioviggine leggera', icon: '🌦️' },
  61: { label: 'Pioggia leggera', icon: '🌧️' },
  63: { label: 'Pioggia moderata', icon: '🌧️' },
  65: { label: 'Pioggia intensa', icon: '⛈️' },
  71: { label: 'Neve leggera', icon: '🌨️' },
  80: { label: 'Rovescio leggero', icon: '🌦️' },
  95: { label: 'Temporale', icon: '⛈️' },
};

class WeatherConnector {
  constructor() {
    this.city = DEFAULT_CITY;
    this.lat = DEFAULT_LAT;
    this.lon = DEFAULT_LON;
    this.cache = null;
    this.cacheTime = null;
    this.CACHE_DURATION_MS = 15 * 60 * 1000; // 15 minuti
    this.fetchError = null;
    this.region = 'Piemonte';
    this.sitesDigest = { status: 'idle', items: [], updatedAt: null, error: null };

    // Primo fetch automatico
    this._fetchLive().catch(err => {
      this.fetchError = err.message;
      console.warn('⚠️  Caelum: fetch meteo fallito, uso dati demo.', err.message);
    });
    // All'avvio niente chiamate all'LLM: si mostra l'ultima rassegna di oggi, se c'è
    const saved = loadHistory()[dayKey(0)];
    if (saved?.city === this.city) this.sitesDigest = { status: 'ok', items: saved.items, updatedAt: saved.updatedAt, error: null };

    // Auto-refresh ogni 15 minuti
    setInterval(() => {
      this._fetchLive().catch(err => { this.fetchError = err.message; });
    }, this.CACHE_DURATION_MS);
    everyDayAt(DIGEST_HOURS, () => this._fetchSitesDigest());
  }

  // Cambia località: cerca le coordinate con il geocoding gratuito di Open-Meteo.
  // Il meteo base si aggiorna subito; la rassegna dei siti parte in background.
  async setCity(name) {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=1&language=it&format=json`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Geocoding HTTP ${res.status}`);
    const place = (await res.json()).results?.[0];
    if (!place) throw new Error(`Località "${name}" non trovata`);

    this.city = place.name;
    this.region = [place.admin1, place.country].filter(Boolean).join(', ');
    this.lat = place.latitude;
    this.lon = place.longitude;
    this.cache = null;
    await this._fetchLive();
    this._fetchSitesDigest();
    return { city: this.city, region: this.region };
  }

  // Chiede a Gemini di leggere i siti meteo e riassumere la previsione di oggi per ognuno.
  async _fetchSitesDigest() {
    if (!llm.isAvailable('gemini')) {
      this.sitesDigest = { status: 'error', items: [], updatedAt: null, error: 'Serve GEMINI_API_KEY nel file .env' };
      return;
    }
    const city = this.city;
    const sites = forecastSites(city);
    this.sitesDigest = { ...this.sitesDigest, status: 'loading', error: null };

    const today = new Date().toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const prompt = [
      `Oggi è ${today}. Leggi queste pagine e riporta la previsione meteo di OGGI per ${city} (${this.region}):`,
      ...sites.map(s => `- ${s.site}: ${s.url}`),
      'Rispondi SOLO con un array JSON, un oggetto per sito, nello stesso ordine:',
      '[{"site": "...", "url": "...", "previsione": "riassunto in max 2 frasi: cielo, precipitazioni, vento", "min": numero o null, "max": numero o null}]',
      'Se per un sito non trovi dati, metti "previsione": "Non disponibile" e min/max null. Non inventare valori.'
    ].join('\n');

    try {
      const text = await llm.bozzaERevisione('gemini', {
        agente: 'dir_weather',
        system: 'Sei un assistente che estrae previsioni meteo da siti web. Rispondi in italiano.',
        prompt,
        tools: ['url_context'] // google_search non è incluso nella quota gratuita
      });
      const items = JSON.parse(text.slice(text.indexOf('['), text.lastIndexOf(']') + 1));
      if (this.city !== city) return; // la località è cambiata nel frattempo
      this.sitesDigest = { status: 'ok', items, updatedAt: new Date().toISOString(), error: null };
      saveToday({ city, items, updatedAt: this.sitesDigest.updatedAt });
      console.log(`🌤️  Caelum: rassegna siti aggiornata per ${city} (${items.length} siti)`);
    } catch (err) {
      if (this.city !== city) return;
      this.sitesDigest = { status: 'error', items: [], updatedAt: null, error: err.message };
      console.warn('⚠️  Caelum: rassegna siti fallita.', err.message);
    }
  }

  async _fetchLive() {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${this.lat}&longitude=${this.lon}` +
      `&current=temperature_2m,apparent_temperature,weathercode,windspeed_10m,relative_humidity_2m,surface_pressure,uv_index` +
      `&hourly=temperature_2m,weathercode&forecast_days=1&timezone=auto`;

    const res = await fetch(url);
    if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
    const data = await res.json();

    const c = data.current;
    const wmo = WMO_CODES[c.weathercode] || { label: 'Sconosciuto', icon: '🌡️' };

    // Forecast orario per le prossime ore
    const now = new Date();
    const hourly = [];
    for (let i = 0; i < data.hourly.time.length; i++) {
      const t = new Date(data.hourly.time[i]);
      if (t > now && hourly.length < 6) {
        const hw = WMO_CODES[data.hourly.weathercode[i]] || { label: 'Variabile', icon: '🌡️' };
        hourly.push({
          hour: t.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }),
          temp: Math.round(data.hourly.temperature_2m[i]),
          condition: hw.label,
          icon: hw.icon
        });
      }
    }

    this.cache = {
      city: this.city,
      current: {
        temp: Math.round(c.temperature_2m),
        feelsLike: Math.round(c.apparent_temperature),
        condition: wmo.label,
        icon: wmo.icon,
        humidity: Math.round(c.relative_humidity_2m),
        pressure: Math.round(c.surface_pressure),
        uvIndex: Math.round(c.uv_index || 0),
        windSpeed: Math.round(c.windspeed_10m)
      },
      hourlyForecast: hourly,
      source: 'live',
      fetchedAt: new Date().toISOString()
    };
    this.cacheTime = Date.now();
    this.fetchError = null;
    console.log(`🌤️  Caelum: meteo aggiornato — ${wmo.label} ${Math.round(c.temperature_2m)}°C`);
  }

  _getDemoData() {
    return {
      city: this.city,
      current: {
        temp: 17, feelsLike: 16, condition: 'Parzialmente nuvoloso', icon: '⛅',
        humidity: 58, pressure: 1018, uvIndex: 3, windSpeed: 12
      },
      hourlyForecast: [
        { hour: '13:00', temp: 19, condition: 'Sereno', icon: '☀️' },
        { hour: '15:00', temp: 18, condition: 'Nubi sparse', icon: '⛅' },
        { hour: '17:00', temp: 16, condition: 'Sole velato', icon: '🌤️' },
        { hour: '19:00', temp: 14, condition: 'Fresco sereno', icon: '🌆' },
        { hour: '21:00', temp: 12, condition: 'Notte limpida', icon: '🌙' }
      ],
      source: 'demo',
      fetchedAt: null
    };
  }

  getReport() {
    const data = this.cache || this._getDemoData();
    const temp = data.current.temp;
    const wind = data.current.windSpeed;

    const isGoodForOutdoor = temp >= 14 && temp <= 28 && wind < 25;
    const focusScore = temp >= 18 && temp <= 22 ? 'OTTIMALE' : temp < 14 ? 'FREDDO' : 'CALDO';

    return {
      ...data,
      outdoorSuitability: isGoodForOutdoor ? 'IDEALE' : 'SCONSIGLIATO',
      focusScore,
      caelumRecommendation: isGoodForOutdoor
        ? `${data.current.icon} Pressione ${data.current.pressure}hPa stabile. Focus bio-ritmico ${focusScore}. Finestra outdoor consigliata tra le prossime ore.`
        : `🏠 Condizioni non ottimali per outdoor (${data.current.condition}). Suggerisco sessione di deep work in ambiante controllato.`,
      region: this.region,
      sitesDigest: { ...this.sitesDigest, nextAt: new Date(Date.now() + msToNext(DIGEST_HOURS)).toISOString() },
      yesterdayDigest: loadHistory()[dayKey(1)] || null,
      fetchError: this.fetchError,
      liveActive: !!this.cache
    };
  }
}

module.exports = { WeatherConnector };
