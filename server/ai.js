'use strict';

const DEFAULT_TEXT_BASE = 'https://text.pollinations.ai/openai';
const FALLBACK_MODELS = ['openai', 'openai-fast', 'openai-large', 'mistral'];

function cfg() {
  return {
    baseURL: (process.env.AI_BASE_URL || DEFAULT_TEXT_BASE).replace(/\/$/, ''),
    apiKey: process.env.AI_API_KEY || '',
    imageBase: process.env.AI_IMAGE_URL || '',
  };
}

function headers(json = true) {
  const { apiKey } = cfg();
  const h = {};
  if (json) h['Content-Type'] = 'application/json';
  if (apiKey) h['Authorization'] = `Bearer ${apiKey}`;
  return h;
}

async function listModels() {
  const { baseURL } = cfg();
  try {
    const url = baseURL.endsWith('/openai')
      ? 'https://text.pollinations.ai/models'
      : baseURL.replace(/\/chat\/completions$/, '/models').replace(/\/openai$/, '/models');
    const r = await fetch(url, { headers: headers(false), signal: AbortSignal.timeout(12000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const data = await r.json();
    let ids = [];
    if (Array.isArray(data)) {
      ids = data.map((m) => (typeof m === 'string' ? m : m.name || m.id || m.model)).filter(Boolean);
      if (ids.length && typeof data[0] === 'object') {
        const vision = new Set(data.filter((m) => m.vision || (m.output_modalities || []).includes('image') === false && m.input_modalities?.includes('image')).map((m) => m.name || m.id));
        ids = ids.map((id) => ({ id, vision: vision.has(id) }));
      }
    } else if (data && Array.isArray(data.data)) {
      ids = data.data.map((m) => m.id).filter(Boolean);
    }
    if (!ids.length) throw new Error('leere Modellliste');
    return ids;
  } catch (e) {
    return FALLBACK_MODELS.map((id) => ({ id, vision: id.startsWith('openai') }));
  }
}

function upstreamUrl() {
  const { baseURL } = cfg();
  if (/\/chat\/completions$/.test(baseURL)) return baseURL;
  if (/\/openai$/.test(baseURL)) return `${baseURL}/chat/completions`;
  return `${baseURL}/v1/chat/completions`;
}

async function chatCompletion(messages, model, opts = {}) {
  const body = {
    model: model || 'openai',
    messages,
    stream: !!opts.stream,
  };
  if (opts.temperature != null) body.temperature = opts.temperature;
  if (opts.max_tokens) body.max_tokens = opts.max_tokens;
  let r;
  for (let attempt = 0; attempt < 2; attempt++) {
    r = await fetch(upstreamUrl(), {
      method: 'POST',
      headers: headers(true),
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(opts.stream ? 180000 : 90000),
    });
    if (r.ok) break;
    const probe = await r.text().catch(() => '');
    if ((r.status === 402 || r.status === 429) && attempt === 0) {
      await new Promise((res) => setTimeout(res, 47000));
      continue;
    }
    return finalizeError(r.status, probe);
  }
  if (!r.ok) {
    return finalizeError(r.status, '');
  }
  return r;
}

function finalizeError(status, text) {
  let msg = `KI-API-Fehler (HTTP ${status}): ${String(text).slice(0, 300)}`;
  if (status === 402 || /FREE_LIMIT|rate.?limit/i.test(text)) {
    msg = 'Kostenloses API-Limit erreicht – bitte ca. 45 Sekunden warten und erneut senden (oder einen eigenen API-Schlüssel in der .env hinterlegen).';
  } else if (status === 429) {
    msg = 'Zu viele Anfragen – bitte kurz warten und erneut versuchen.';
  }
  const err = new Error(msg);
  err.status = status;
  throw err;
}

async function generateImageUrl(prompt, size = '1024x1024', seed) {
  const custom = cfg().imageBase;
  const [w, h] = String(size).split('x').map((n) => parseInt(n, 10) || 1024);
  const s = seed != null ? seed : Math.floor(Math.random() * 1e6);
  if (custom) {
    const u = new URL(custom);
    u.searchParams.set('prompt', prompt);
    u.searchParams.set('width', w); u.searchParams.set('height', h); u.searchParams.set('seed', s);
    return u.toString();
  }
  const params = new URLSearchParams({ width: w, height: h, seed: s, nologo: 'true', model: 'flux' });
  return `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?${params}`;
}

async function fetchImage(url) {
  let r = await fetch(url, { signal: AbortSignal.timeout(120000) });
  if (r.status === 402 || r.status === 429 || r.status >= 500) {
    await new Promise((res) => setTimeout(res, 47000));
    r = await fetch(url, { signal: AbortSignal.timeout(120000) });
  }
  if (!r.ok) {
    if (r.status === 402 || r.status === 429) throw new Error('Kostenloses Bild-Limit erreicht – bitte ca. 45 Sekunden warten und erneut versuchen.');
    throw new Error(`Bild-API-Fehler (HTTP ${r.status})`);
  }
  const type = r.headers.get('content-type') || 'image/jpeg';
  if (!type.startsWith('image/')) throw new Error('Bild-API lieferte kein Bild');
  return { buffer: Buffer.from(await r.arrayBuffer()), type };
}

module.exports = { cfg, listModels, chatCompletion, generateImageUrl, fetchImage, FALLBACK_MODELS };
