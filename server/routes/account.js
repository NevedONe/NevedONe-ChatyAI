'use strict';
const express = require('express');
const multer = require('multer');
const fs = require('node:fs');
const path = require('node:path');
const { db, log, track } = require('../db');
const { requireAuth, requireAdmin, publicUser } = require('../auth');

const router = express.Router();

const DEFAULT_SETTINGS = {
  language: 'de',
  theme: 'dark',
  personality: 'freundlich & professionell',
  style: 'ausführlich',
  default_model: '',
  voice_enabled: true,
  voice_rate: 1,
  custom_instructions: '',
};

router.get('/settings', requireAuth, (req, res) => {
  const settings = { ...DEFAULT_SETTINGS, ...JSON.parse(req.user.settings || '{}') };
  res.json({ settings });
});

router.put('/settings', requireAuth, (req, res) => {
  const current = { ...DEFAULT_SETTINGS, ...JSON.parse(req.user.settings || '{}') };
  const next = { ...current };
  for (const k of Object.keys(DEFAULT_SETTINGS)) {
    if (k in (req.body || {})) next[k] = req.body[k];
  }
  db.prepare('UPDATE users SET settings = ? WHERE id = ?').run(JSON.stringify(next), req.user.id);
  log('info', 'Einstellungen gespeichert', req.user.id);
  res.json({ settings: next });
});

router.get('/profile', requireAuth, (req, res) => {
  const chatCount = db.prepare('SELECT COUNT(*) c FROM chats WHERE user_id = ?').get(req.user.id).c;
  const msgCount = db.prepare(`SELECT COUNT(*) c FROM messages m JOIN chats c2 ON c2.id = m.chat_id WHERE c2.user_id = ?`).get(req.user.id).c;
  const imageCount = db.prepare('SELECT COUNT(*) c FROM images WHERE user_id = ?').get(req.user.id).c;
  res.json({
    profile: {
      ...publicUser(req.user),
      stats: { chats: chatCount, messages: msgCount, images: imageCount },
    },
  });
});

const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
});
router.post('/avatar', requireAuth, (req, res) => {
  avatarUpload.single('avatar')(req, res, (err) => {
    if (err || !req.file) return res.status(400).json({ error: 'Profilbild fehlgeschlagen (max. 2 MB).' });
    if (!/^image\//.test(req.file.mimetype)) return res.status(400).json({ error: 'Nur Bilder erlaubt.' });
    const dataUrl = `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`;
    db.prepare('UPDATE users SET avatar = ? WHERE id = ?').run(dataUrl, req.user.id);
    res.json({ ok: true, avatar: dataUrl });
  });
});

router.patch('/username', requireAuth, (req, res) => {
  const { username } = req.body || {};
  if (!username || String(username).trim().length < 3 || String(username).length > 24) {
    return res.status(400).json({ error: 'Benutzername: 3–24 Zeichen.' });
  }
  db.prepare('UPDATE users SET username = ? WHERE id = ?').run(String(username).trim(), req.user.id);
  res.json({ ok: true });
});

router.get('/admin/stats', requireAdmin, (req, res) => {
  const users = db.prepare('SELECT COUNT(*) c FROM users').get().c;
  const chats = db.prepare('SELECT COUNT(*) c FROM chats').get().c;
  const messages = db.prepare('SELECT COUNT(*) c FROM messages').get().c;
  const images = db.prepare('SELECT COUNT(*) c FROM images').get().c;
  const lastUsers = db.prepare("SELECT id, email, username, role, created_at FROM users ORDER BY id DESC LIMIT 20").all();
  const errors = db.prepare("SELECT * FROM logs WHERE level IN ('error','warn') ORDER BY id DESC LIMIT 30").all();
  const usage = db.prepare(`SELECT kind, COUNT(*) c FROM usage_stats WHERE created_at > datetime('now','-7 days') GROUP BY kind ORDER BY c DESC`).all();
  res.json({
    stats: { users, chats, messages, images },
    users: lastUsers,
    errors,
    usage,
    system: {
      node: process.version,
      uptime: Math.round(process.uptime()),
      memory_mb: Math.round(process.memoryUsage().rss / 1048576),
      ai_base_url: (process.env.AI_BASE_URL || 'https://text.pollinations.ai/openai'),
      api_key_configured: !!process.env.AI_API_KEY,
    },
  });
});

router.patch('/admin/users/:id/role', requireAdmin, (req, res) => {
  const { role } = req.body || {};
  if (!['user', 'admin'].includes(role)) return res.status(400).json({ error: 'Ungültige Rolle.' });
  if (parseInt(req.params.id, 10) === req.user.id) return res.status(400).json({ error: 'Eigene Rolle nicht änderbar.' });
  const info = db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, req.params.id);
  if (!info.changes) return res.status(404).json({ error: 'Benutzer nicht gefunden.' });
  res.json({ ok: true });
});

router.delete('/admin/users/:id', requireAdmin, (req, res) => {
  if (parseInt(req.params.id, 10) === req.user.id) return res.status(400).json({ error: 'Eigenes Konto nicht löschbar.' });
  const info = db.prepare('DELETE FROM users WHERE id = ?').run(req.params.id);
  if (!info.changes) return res.status(404).json({ error: 'Benutzer nicht gefunden.' });
  log('warn', `Benutzer #${req.params.id} von Admin gelöscht`, req.user.id);
  res.json({ ok: true });
});

module.exports = router;
