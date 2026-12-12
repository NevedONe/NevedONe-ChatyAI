'use strict';
const express = require('express');
const { db, log, track } = require('../db');
const { requireAuth } = require('../auth');
const ai = require('../ai');
const { webSearch, evaluateMath } = require('../tools');

const router = express.Router();

const TOOL_PROMPTS = {
  coding: 'Du bist ein professioneller Coding-Assistent. Antworte mit sauberem, kommentiertem Code in Codeblöcken und erkläre kurz.',
  gaming: 'Du bist ein Gaming-Assistent. Antworte praxisnah mit Tipps, Strategien und Mechanik-Erklärungen.',
  research: 'Du unterstützt bei Internetrecherche. Nutze die bereitgestellten Quellen, fasse zusammen und nenne die Quellen mit Links.',
  summarize: 'Fasse den Inhalt präzise und strukturiert in Markdown zusammen.',
  translate: 'Du bist ein Übersetzer. Übersetze präzise und nenne am Ende die Zielsprache.',
  improve: 'Verbessere den Text: Grammatik, Stil, Klarheit. Zeige das Ergebnis und optional kurze Hinweise.',
  math: 'Du bist ein Rechen-Assistent. Rechne exakt, zeige den Rechenweg und nutze das Rechenwerkzeug-Ergebnis als Basis.',
  files: 'Du bist ein Dokument-Assistent. Analysiere die bereitgestellten Inhalte präzise und antworte auf Fragen dazu.',
};
const TOOL_INSTRUCTIONS = {
  translate: 'Aufgabe: Übersetze den folgenden Text. Wenn der Nutzer keine Zielsprache nennt, übersetze ins Deutsche bzw. ins Englische, falls er schon Deutsch ist.',
  improve: 'Aufgabe: Verbessere den folgenden Text.',
  summarize: 'Aufgabe: Fasse den folgenden Text zusammen.',
};

router.get('/models', requireAuth, async (req, res) => {
  try {
    const models = await ai.listModels();
    res.json({ models });
  } catch (e) {
    log('error', `Modellliste fehlgeschlagen: ${e.message}`, req.user.id);
    res.json({ models: ai.FALLBACK_MODELS.map((id) => ({ id, vision: id.startsWith('openai') })) });
  }
});

router.get('/chats', requireAuth, (req, res) => {
  const { q, folder, favorite, archived, tool } = req.query;
  let sql = 'SELECT * FROM chats WHERE user_id = ?';
  const params = [req.user.id];
  if (q) { sql += ' AND (title LIKE ? OR id IN (SELECT chat_id FROM messages WHERE content LIKE ?))'; params.push(`%${q}%`, `%${q}%`); }
  if (folder) { sql += ' AND folder = ?'; params.push(folder); }
  if (favorite === '1') sql += ' AND favorite = 1';
  if (archived === '1') sql += ' AND archived = 1'; else if (archived === '0') sql += ' AND archived = 0';
  if (tool) { sql += ' AND tool = ?'; params.push(tool); }
  sql += ' ORDER BY updated_at DESC LIMIT 200';
  res.json({ chats: db.prepare(sql).all(...params) });
});

router.post('/chats', requireAuth, (req, res) => {
  const { title, tool, model, folder } = req.body || {};
  const info = db.prepare('INSERT INTO chats (user_id, title, tool, model, folder) VALUES (?, ?, ?, ?, ?)')
    .run(req.user.id, title || 'Neue Unterhaltung', tool || 'chat', model || null, folder || null);
  const chat = db.prepare('SELECT * FROM chats WHERE id = ?').get(info.lastInsertRowid);
  res.json({ chat });
});

router.get('/chats/:id', requireAuth, (req, res) => {
  const chat = db.prepare('SELECT * FROM chats WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!chat) return res.status(404).json({ error: 'Chat nicht gefunden.' });
  const messages = db.prepare('SELECT * FROM messages WHERE chat_id = ? ORDER BY id').all(chat.id);
  res.json({ chat, messages: messages.map(decorateMessage) });
});

router.patch('/chats/:id', requireAuth, (req, res) => {
  const chat = db.prepare('SELECT * FROM chats WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!chat) return res.status(404).json({ error: 'Chat nicht gefunden.' });
  const allowed = ['title', 'folder', 'model'];
  const sets = []; const params = [];
  for (const k of allowed) if (k in (req.body || {})) { sets.push(`${k} = ?`); params.push(req.body[k] || null); }
  for (const k of ['favorite', 'archived']) if (k in (req.body || {})) { sets.push(`${k} = ?`); params.push(req.body[k] ? 1 : 0); }
  if (sets.length) {
    sets.push(`updated_at = datetime('now')`);
    params.push(chat.id, req.user.id);
    db.prepare(`UPDATE chats SET ${sets.join(', ')} WHERE id = ? AND user_id = ?`).run(...params);
  }
  res.json({ chat: db.prepare('SELECT * FROM chats WHERE id = ?').get(chat.id) });
});

router.delete('/chats/:id', requireAuth, (req, res) => {
  const info = db.prepare('DELETE FROM chats WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  if (!info.changes) return res.status(404).json({ error: 'Chat nicht gefunden.' });
  res.json({ ok: true });
});

router.get('/chats/:id/export', requireAuth, (req, res) => {
  const chat = db.prepare('SELECT * FROM chats WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!chat) return res.status(404).json({ error: 'Chat nicht gefunden.' });
  const messages = db.prepare('SELECT role, content, created_at FROM messages WHERE chat_id = ? ORDER BY id').all(chat.id);
  const md = [`# ${chat.title}`, '', `ChatyAI Export – ${new Date().toLocaleString('de-DE')}`, '', ...messages.map((m) => `**${m.role === 'user' ? 'Du' : 'ChatyAI'}** (${m.created_at}):\n\n${m.content}\n---\n`)].join('\n');
  res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="chatyai-chat-${chat.id}.md"`);
  res.send(md);
});

router.delete('/messages/:id', requireAuth, (req, res) => {
  const row = db.prepare(`SELECT m.id FROM messages m JOIN chats c ON c.id = m.chat_id
    WHERE m.id = ? AND c.user_id = ?`).get(req.params.id, req.user.id);
  if (!row) return res.status(404).json({ error: 'Nachricht nicht gefunden.' });
  db.prepare('DELETE FROM messages WHERE id = ?').run(row.id);
  res.json({ ok: true });
});

router.post('/messages/:id/rating', requireAuth, (req, res) => {
  const rating = req.body && (req.body.rating === 1 || req.body.rating === -1) ? req.body.rating : null;
  const info = db.prepare(`UPDATE messages SET rating = ? WHERE id = ?
    AND chat_id IN (SELECT id FROM chats WHERE user_id = ?)`).run(rating, req.params.id, req.user.id);
  if (!info.changes) return res.status(404).json({ error: 'Nachricht nicht gefunden.' });
  res.json({ ok: true });
});

function decorateMessage(m) {
  return { ...m, attachments: m.attachments ? JSON.parse(m.attachments) : [] };
}

function buildSystemPrompt(user, tool, custom) {
  const settings = JSON.parse(user.settings || '{}');
  const parts = [`Du bist ChatyAI, eine professionelle KI-Plattform. Claim: „Deine KI. Deine Welt.“ Antworte in der Sprache des Nutzers (Standard: Deutsch). Nutze Markdown und Codeblöcke, wo sinnvoll.`];
  if (settings.personality) parts.push(`KI-Persönlichkeit: ${settings.personality}.`);
  if (settings.style) parts.push(`Antwortstil: ${settings.style}.`);
  if (settings.custom_instructions) parts.push(`Nutzeranweisungen: ${settings.custom_instructions}`);
  if (TOOL_PROMPTS[tool]) parts.push(TOOL_PROMPTS[tool]);
  if (custom) parts.push(custom);
  return parts.join(' ');
}

function buildApiMessages(chat, settings) {
  const history = db.prepare('SELECT role, content, attachments FROM messages WHERE chat_id = ? ORDER BY id DESC LIMIT 40').all(chat.id).reverse();
  const apiMessages = [{ role: 'system', content: buildSystemPrompt({ settings: JSON.stringify(settings) }, chat.tool, null) }];
  for (const m of history) {
    if (m.role === 'user' && m.attachments) {
      const attsParsed = JSON.parse(m.attachments || '[]');
      const images = attsParsed.filter((a) => a.kind === 'image');
      if (images.length) {
        const content = [{ type: 'text', text: m.content }];
        for (const img of images) {
          if (img.data_url) content.push({ type: 'image_url', image_url: { url: img.data_url } });
        }
        apiMessages.push({ role: 'user', content });
        continue;
      }
      const docs = attsParsed.filter((a) => a.kind === 'text' && a.content);
      if (docs.length) {
        const ctx = docs.map((d) => `--- Datei: ${d.name} ---\n${String(d.content).slice(0, 12000)}`).join('\n\n');
        apiMessages.push({ role: 'user', content: `${m.content}\n\nAngehängte Dokumente:\n${ctx}` });
        continue;
      }
    }
    apiMessages.push({ role: m.role, content: m.content });
  }
  return apiMessages;
}

function streamToClient(req, res, chat, apiMessages, model) {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.write(`data: ${JSON.stringify({ t: 'chat', id: chat.id })}\n\n`);

  const controller = new AbortController();
  req.on('close', () => controller.abort());
  let full = '';
  (async () => {
    try {
      const upstream = await ai.chatCompletion(apiMessages, model || chat.model, { stream: true });
      const reader = upstream.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop();
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const payload = trimmed.slice(5).trim();
          if (payload === '[DONE]') continue;
          try {
            const json = JSON.parse(payload);
            const delta = json.choices?.[0]?.delta?.content || json.choices?.[0]?.message?.content || '';
            if (delta) { full += delta; res.write(`data: ${JSON.stringify({ t: 'delta', v: delta })}\n\n`); }
          } catch (e) { /* chunk-Übergang */ }
        }
      }
    } catch (e) {
      if (!controller.signal.aborted) {
        log('error', `KI-Stream-Fehler: ${e.message}`, chat.user_id);
        res.write(`data: ${JSON.stringify({ t: 'error', v: e.message })}\n\n`);
      }
    }
    if (full) {
      const info = db.prepare('INSERT INTO messages (chat_id, role, content) VALUES (?, ?, ?)').run(chat.id, 'assistant', full);
      res.write(`data: ${JSON.stringify({ t: 'done', chat_id: chat.id, message_id: info.lastInsertRowid })}\n\n`);
    } else {
      res.write(`data: ${JSON.stringify({ t: 'done', chat_id: chat.id })}\n\n`);
    }
    res.end();
  })();
}

router.post('/chat', requireAuth, async (req, res) => {
  const { chat_id, message, model, tool, attachments, web_results, math_result } = req.body || {};
  if (!message || typeof message !== 'string' || message.length > 32000) {
    return res.status(400).json({ error: 'Nachricht fehlt oder ist zu lang (max. 32.000 Zeichen).' });
  }
  let chat;
  if (chat_id) {
    chat = db.prepare('SELECT * FROM chats WHERE id = ? AND user_id = ?').get(chat_id, req.user.id);
    if (!chat) return res.status(404).json({ error: 'Chat nicht gefunden.' });
  } else {
    const info = db.prepare('INSERT INTO chats (user_id, title, tool, model) VALUES (?, ?, ?, ?)')
      .run(req.user.id, message.slice(0, 60), tool || 'chat', model || null);
    chat = db.prepare('SELECT * FROM chats WHERE id = ?').get(info.lastInsertRowid);
  }
  const atts = Array.isArray(attachments) ? attachments.slice(0, 6) : [];
  db.prepare('INSERT INTO messages (chat_id, role, content, attachments) VALUES (?, ?, ?, ?)')
    .run(chat.id, 'user', message, JSON.stringify(atts));

  const settings = JSON.parse(req.user.settings || '{}');
  const apiMessages = buildApiMessages(chat, settings);
  if (Array.isArray(web_results) && web_results.length) {
    apiMessages[0].content += `\n\nAktuelle Web-Recherche-Ergebnisse (nutze diese, kennzeichne Aktualität und nenne Quellen als Markdown-Links):\n${
      web_results.slice(0, 6).map((r, i) => `[${i + 1}] ${r.title}\n${r.url}\n${r.snippet}`).join('\n\n')}`;
  }
  if (math_result !== undefined && math_result !== null) {
    apiMessages[0].content += `\n\nRechenwerkzeug-Ergebnis für die letzte Anfrage: ${math_result}`;
  }

  db.prepare(`UPDATE chats SET updated_at = datetime('now')${model ? ', model = ?' : ''} WHERE id = ?`)
    .run(...(model ? [model, chat.id] : [chat.id]));
  track('chat_message', req.user.id);

  streamToClient(req, res, chat, apiMessages, model);
});

router.post('/regenerate', requireAuth, async (req, res) => {
  const { chat_id, model } = req.body || {};
  const chat = db.prepare('SELECT * FROM chats WHERE id = ? AND user_id = ?').get(chat_id, req.user.id);
  if (!chat) return res.status(404).json({ error: 'Chat nicht gefunden.' });
  const lastAssistant = db.prepare("SELECT id FROM messages WHERE chat_id = ? AND role = 'assistant' ORDER BY id DESC LIMIT 1").get(chat.id);
  if (lastAssistant) db.prepare('DELETE FROM messages WHERE id = ?').run(lastAssistant.id);
  const lastUser = db.prepare("SELECT id FROM messages WHERE chat_id = ? AND role = 'user' ORDER BY id DESC LIMIT 1").get(chat.id);
  if (!lastUser) return res.status(400).json({ error: 'Keine Nutzerfrage zum Regenerieren.' });
  const settings = JSON.parse(req.user.settings || '{}');
  const apiMessages = buildApiMessages(chat, settings);
  db.prepare(`UPDATE chats SET updated_at = datetime('now')${model ? ', model = ?' : ''} WHERE id = ?`)
    .run(...(model ? [model, chat.id] : [chat.id]));
  track('regenerate', req.user.id);
  streamToClient(req, res, chat, apiMessages, model);
});

router.post('/tools/search', requireAuth, async (req, res) => {
  const { query } = req.body || {};
  if (!query || typeof query !== 'string') return res.status(400).json({ error: 'Suchbegriff fehlt.' });
  try {
    const results = await webSearch(query);
    track('web_search', req.user.id);
    if (!results.length) {
      return res.json({ results: [], summary: null, note: 'Die Websuche lieferte momentan keine Ergebnisse. Bitte später erneut versuchen.' });
    }
    const summaryPrompt = [
      { role: 'system', content: 'Fasse Web-Recherche-Ergebnisse in Deutsch zusammen. Nenne Quellen als Markdown-Links mit [1], [2] usw. Kennzeichne, dass die Informationen aktuell aus dem Web stammen.' },
      { role: 'user', content: `Frage: ${query}\n\nErgebnisse:\n${results.map((r, i) => `[${i + 1}] ${r.title}\n${r.url}\n${r.snippet}`).join('\n\n')}` },
    ];
    let summary = '';
    try {
      const r = await ai.chatCompletion(summaryPrompt, 'openai-fast', { stream: false });
      const j = await r.json();
      summary = j.choices?.[0]?.message?.content || '';
    } catch (e) { summary = ''; }
    res.json({ results, summary });
  } catch (e) {
    log('error', `Recherche-Fehler: ${e.message}`, req.user.id);
    res.status(502).json({ error: 'Die Recherche ist momentan nicht verfügbar.' });
  }
});

router.post('/tools/ask-docs', requireAuth, async (req, res) => {
  const { question, context, images } = req.body || {};
  if (!question) return res.status(400).json({ error: 'Frage fehlt.' });
  const content = [];
  let text = String(question);
  if (context) text += `\n\nDokumente:\n${String(context).slice(0, 60000)}`;
  content.push({ type: 'text', text });
  for (const img of (Array.isArray(images) ? images : []).slice(0, 4)) {
    if (typeof img === 'string' && img.startsWith('data:image/')) {
      content.push({ type: 'image_url', image_url: { url: img } });
    }
  }
  try {
    const r = await ai.chatCompletion([
      { role: 'system', content: TOOL_PROMPTS.files },
      { role: 'user', content },
    ], 'openai', { stream: false });
    const j = await r.json();
    res.json({ answer: j.choices?.[0]?.message?.content || '(Keine Antwort)' });
  } catch (e) {
    log('error', `Dokument-Analyse fehlgeschlagen: ${e.message}`, req.user.id);
    res.status(502).json({ error: `Analyse fehlgeschlagen: ${e.message}` });
  }
});

router.post('/tools/math', requireAuth, (req, res) => {
  const { expression } = req.body || {};
  if (!expression) return res.status(400).json({ error: 'Ausdruck fehlt.' });
  try {
    const result = evaluateMath(expression);
    res.json({ result });
  } catch (e) {
    res.status(400).json({ error: `Rechenfehler: ${e.message}` });
  }
});

module.exports = router;
