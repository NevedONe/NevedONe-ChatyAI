'use strict';

function decode(s) {
  return String(s || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n))
    .replace(/\s+/g, ' ').trim();
}

async function fromGoogleNews(query, limit) {
  try {
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=de&gl=DE&ceid=DE:de`;
    const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(15000) });
    if (!r.ok) return [];
    const xml = await r.text();
    const items = xml.split('<item>').slice(1, limit + 1);
    return items.map((item) => {
      const pick = (tag) => { const m = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`).exec(item); return m ? decode(m[1]) : ''; };
      const linkM = /<link[^>]*>([\s\S]*?)<\/link>/.exec(item) || /<link[^>]*href="([^"]+)"/.exec(item);
      return {
        title: pick('title'),
        url: (linkM ? decode(linkM[1]) : '').trim(),
        snippet: `${pick('pubDate')}${pick('source') ? ' · ' + pick('source') : ''}`,
      };
    }).filter((x) => x.url.startsWith('http'));
  } catch (e) { return []; }
}

async function fromWikipedia(query, limit) {
  try {
    const url = `https://de.wikipedia.org/w/api.php?action=query&list=search&srlimit=${limit}&srsearch=${encodeURIComponent(query)}&format=json&origin=*`;
    const r = await fetch(url, { headers: { 'User-Agent': 'ChatyAI/1.0' }, signal: AbortSignal.timeout(12000) });
    if (!r.ok) return [];
    const data = await r.json();
    return (data.query?.search || []).map((s) => ({
      title: s.title,
      url: `https://de.wikipedia.org/wiki/${encodeURIComponent(s.title.replace(/ /g, '_'))}`,
      snippet: decode(s.snippet),
    }));
  } catch (e) { return []; }
}

async function webSearch(query, limit = 6) {
  const [news, wiki] = await Promise.all([fromGoogleNews(query, limit), fromWikipedia(query, 3)]);
  const seen = new Set();
  const merged = [];
  for (const r of [...news, ...wiki]) {
    if (!r.title || seen.has(r.url)) continue;
    seen.add(r.url);
    merged.push(r);
    if (merged.length >= limit + 2) break;
  }
  return merged;
}

function evaluateMath(expr) {
  const src = String(expr).replace(/,(\d)/g, '.$1').replace(/\bpi\b/gi, 'PI').replace(/\be\b/g, 'E');
  const tokens = [];
  const re = /\s*(\d+\.?\d*|\.\d+|[A-Za-z_]\w*|[()+\-*/%^,])/y;
  let i = 0;
  while (i < src.length) {
    re.lastIndex = i;
    const m = re.exec(src);
    if (!m) throw new Error(`Ungültiges Zeichen bei Position ${i}`);
    tokens.push(m[1]); i = re.lastIndex;
  }
  let pos = 0;
  const peek = () => tokens[pos];
  const next = () => tokens[pos++];
  const FN = { sqrt: Math.sqrt, sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan, log: Math.log10, ln: Math.log, abs: Math.abs, round: Math.round, floor: Math.floor, ceil: Math.ceil, exp: Math.exp };
  const CONST = { PI: Math.PI, E: Math.E };
  function parseExpr() {
    let v = parseTerm();
    while (peek() === '+' || peek() === '-') { const op = next(); const r = parseTerm(); v = op === '+' ? v + r : v - r; }
    return v;
  }
  function parseTerm() {
    let v = parseUnary();
    while (peek() === '*' || peek() === '/' || peek() === '%') { const op = next(); const r = parseUnary(); v = op === '*' ? v * r : op === '/' ? v / r : v % r; }
    return v;
  }
  function parseUnary() {
    if (peek() === '-') { next(); return -parseUnary(); }
    if (peek() === '+') { next(); return parseUnary(); }
    return parsePow();
  }
  function parsePow() {
    const base = parseAtom();
    if (peek() === '^') { next(); return Math.pow(base, parseUnary()); }
    return base;
  }
  function parseAtom() {
    const t = next();
    if (t === undefined) throw new Error('Unerwartetes Ende');
    if (t === '(') { const v = parseExpr(); if (next() !== ')') throw new Error('Klammer fehlt'); return v; }
    if (/^\d/.test(t) || t.startsWith('.')) return parseFloat(t);
    if (t === ',') throw new Error('Unerwartetes Komma');
    const up = t.toUpperCase();
    if (up === 'PI' || up === 'E') { const c = CONST[up]; return peek() === '(' ? callWithArg(() => c) : c; }
    const fn = FN[t.toLowerCase()];
    if (fn) return callWithArg(fn);
    throw new Error(`Unbekannter Ausdruck: ${t}`);
  }
  function callWithArg(fn) {
    if (next() !== '(') throw new Error('( erwartet');
    const arg = parseExpr();
    if (next() !== ')') throw new Error(') erwartet');
    const v = fn(arg);
    if (!isFinite(v)) throw new Error('Ergebnis nicht endlich');
    return v;
  }
  const result = parseExpr();
  if (pos !== tokens.length) throw new Error(`Unerwartetes Token: ${tokens[pos]}`);
  if (!isFinite(result)) throw new Error('Ergebnis nicht endlich');
  return result;
}

module.exports = { webSearch, evaluateMath };
