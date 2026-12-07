// Raccolta notizie da feed RSS/Atom e da pagine senza feed (usata da Nova e Cassian).

const fetch = require('node-fetch');

const decode = (s) => s.replace(/<[^>]+>/g, '').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
  .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim();

// Voci di un feed RSS o Atom: { title, url, date }
function parseFeed(xml) {
  return xml.split(/<item[\s>]|<entry[\s>]/).slice(1).map(it => {
    const tag = (n) => (it.match(new RegExp(`<${n}[^>]*>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${n}>`)) || [])[1]?.trim() || '';
    const url = tag('link') || (it.match(/<link[^>]*href="([^"]+)"/) || [])[1] || tag('id');
    const date = new Date((tag('pubDate') || tag('published') || tag('updated') || tag('dc:date')).replace(/\s+(?=T\d)/, '')); // Science: "2026-11-17\nT02:50…"
    return { title: decode(tag('title')).replace(/\s+/g, ' '), url: decode(url), date: isNaN(date) ? null : date };
  });
}

// Link agli articoli di una pagina senza feed; il titolo viene dall'indirizzo
function parsePage(html, source) {
  const paths = [...new Set([...html.matchAll(source.link)].map(m => m[1]))];
  return paths
    .map(p => ({ slug: p.split('/').pop().replace(/_\d+$/, ''), url: new URL(p, source.page).href }))
    .filter(p => p.slug.includes('-')) // scarta le pagine di categoria ("announcements", "features"…)
    .map(p => ({ title: p.slug.replace(/[-_]+/g, ' '), url: p.url, date: null }));
}

// Scarica tutte le fonti in parallelo; una fonte che fallisce viene saltata.
// sources: [{ name, cat, rss } | { name, cat, page, link }] → [{ title, url, date, fonte, cat }]
async function collectNews(sources, { maxAgeDays, perSource, who }) {
  const minDate = Date.now() - maxAgeDays * 86400000;
  const results = await Promise.allSettled(sources.map(async s => {
    const res = await fetch(s.rss || s.page, { headers: { 'User-Agent': 'Mozilla/5.0 (AI Village news reader)' }, timeout: 20000 });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    return (s.rss ? parseFeed(text) : parsePage(text, s))
      .filter(n => n.title && n.url && (!n.date || n.date >= minDate))
      .slice(0, perSource)
      .map(n => ({ ...n, fonte: s.name, cat: s.cat }));
  }));
  results.forEach((r, i) => { if (r.status === 'rejected') console.warn(`⚠️  ${who}: fonte ${sources[i].name} non raggiungibile (${r.reason.message})`); });
  return results.flatMap(r => r.status === 'fulfilled' ? r.value : []);
}

module.exports = { collectNews };
