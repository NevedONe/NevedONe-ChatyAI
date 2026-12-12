'use strict';
const express = require('express');
const crypto = require('node:crypto');
const { db, log, track } = require('../db');
const {
  bcrypt, createSession, setSessionCookie, clearSessionCookie,
  destroySession, getSessionUser, requireAuth, publicUser,
} = require('../auth');

const router = express.Router();
const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
const MIN_AGE = 13;

function currentYear() { return new Date().getFullYear(); }

router.post('/register', (req, res) => {
  const { email, username, password, birth_year } = req.body || {};
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Bitte eine gültige E-Mail-Adresse angeben.' });
  if (!username || String(username).trim().length < 3 || String(username).length > 24) return res.status(400).json({ error: 'Benutzername: 3–24 Zeichen.' });
  if (!password || String(password).length < 8) return res.status(400).json({ error: 'Das Passwort braucht mindestens 8 Zeichen.' });
  const by = parseInt(birth_year, 10);
  if (!by || by < currentYear() - 120 || by > currentYear() - MIN_AGE) {
    return res.status(400).json({ error: `ChatyAI ist erst ab ${MIN_AGE} Jahren verfügbar. Bitte gib dein Geburtsjahr an (mindestens ${currentYear() - MIN_AGE}).` });
  }
  const emailNorm = String(email).trim().toLowerCase();
  const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(emailNorm);
  if (exists) return res.status(409).json({ error: 'Diese E-Mail ist bereits registriert.' });
  const hash = bcrypt.hashSync(String(password), 10);
  const role = ADMIN_EMAILS.includes(emailNorm) || db.prepare('SELECT COUNT(*) c FROM users').get().c === 0 ? 'admin' : 'user';
  const info = db.prepare('INSERT INTO users (email, username, password_hash, role, birth_year) VALUES (?, ?, ?, ?, ?)')
    .run(emailNorm, String(username).trim(), hash, role, by);
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
  const { token } = createSession(user.id);
  setSessionCookie(res, token);
  track('register', user.id);
  log('info', `Neue Registrierung: ${emailNorm}`, user.id);
  res.json({ user: publicUser(user) });
});

router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'E-Mail und Passwort erforderlich.' });
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(String(email).trim().toLowerCase());
  if (!user || !bcrypt.compareSync(String(password), user.password_hash)) {
    log('warn', `Fehlgeschlagene Anmeldung: ${email}`);
    return res.status(401).json({ error: 'E-Mail oder Passwort ist falsch.' });
  }
  const { token } = createSession(user.id);
  setSessionCookie(res, token);
  track('login', user.id);
  res.json({ user: publicUser(user) });
});

router.post('/logout', (req, res) => {
  destroySession(req);
  clearSessionCookie(res);
  res.json({ ok: true });
});

router.get('/me', (req, res) => {
  const user = getSessionUser(req);
  if (!user) return res.status(401).json({ error: 'Nicht angemeldet.' });
  res.json({ user: publicUser(user) });
});

router.post('/forgot', (req, res) => {
  const { email } = req.body || {};
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(String(email || '').trim().toLowerCase());
  if (!user) return res.json({ ok: true, message: 'Falls die E-Mail existiert, wurde ein Wiederherstellungscode erstellt.' });
  const token = crypto.randomBytes(24).toString('hex');
  db.prepare('INSERT INTO resets (token, user_id, expires_at) VALUES (?, ?, datetime("now", "+1 hour"))').run(token, user.id);
  log('info', `Passwort-Reset angefordert: ${user.email}`, user.id);
  res.json({
    ok: true,
    message: 'Wiederherstellungscode erstellt (1 Stunde gültig). E-Mail-Versand ist nicht konfiguriert – Code siehe unten.',
    reset_token: token,
  });
});

router.post('/reset', (req, res) => {
  const { token, password } = req.body || {};
  if (!password || String(password).length < 8) return res.status(400).json({ error: 'Das Passwort braucht mindestens 8 Zeichen.' });
  const row = db.prepare('SELECT * FROM resets WHERE token = ? AND used = 0 AND expires_at > datetime(\'now\')').get(String(token || ''));
  if (!row) return res.status(400).json({ error: 'Code ungültig oder abgelaufen.' });
  const hash = bcrypt.hashSync(String(password), 10);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, row.user_id);
  db.prepare('UPDATE resets SET used = 1 WHERE token = ?').run(row.token);
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(row.user_id);
  log('info', 'Passwort wurde zurückgesetzt', row.user_id);
  res.json({ ok: true });
});

router.put('/password', requireAuth, (req, res) => {
  const { current, next } = req.body || {};
  if (!bcrypt.compareSync(String(current || ''), req.user.password_hash)) {
    return res.status(400).json({ error: 'Aktuelles Passwort ist falsch.' });
  }
  if (!next || String(next).length < 8) return res.status(400).json({ error: 'Neues Passwort braucht mindestens 8 Zeichen.' });
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(bcrypt.hashSync(String(next), 10), req.user.id);
  res.json({ ok: true });
});

router.delete('/account', requireAuth, (req, res) => {
  db.prepare('DELETE FROM users WHERE id = ?').run(req.user.id);
  clearSessionCookie(res);
  res.json({ ok: true });
});

module.exports = router;
