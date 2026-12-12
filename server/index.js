'use strict';
require('dotenv').config();
const express = require('express');
const path = require('node:path');
const { log } = require('./db');
const { getSessionUser, publicUser } = require('./auth');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'same-origin');
  if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH' || req.method === 'DELETE') {
    if (req.path.startsWith('/api/')) {
      const user = getSessionUser(req);
      const origin = req.headers.origin;
      if (origin && process.env.ALLOWED_ORIGIN && origin !== process.env.ALLOWED_ORIGIN) {
        return res.status(403).json({ error: 'Herkunft nicht erlaubt.' });
      }
      req.user = user;
    }
  }
  next();
});

app.use(express.json({ limit: '2mb' }));
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads'), { maxAge: '7d' }));

app.use('/api/auth', require('./routes/auth'));
app.use('/api', require('./routes/chat'));
app.use('/api', require('./routes/assets'));
app.use('/api', require('./routes/account'));

app.use('/api', (req, res) => res.status(404).json({ error: 'Endpunkt nicht gefunden.' }));
app.use('/api', (err, req, res, next) => {
  log('error', `API-Fehler: ${err.message}`, req.user ? req.user.id : null);
  if (!res.headersSent) res.status(500).json({ error: 'Interner Serverfehler.' });
});

app.use(express.static(path.join(__dirname, '..', 'public')));
app.use((req, res, next) => {
  if (req.method !== 'GET') return next();
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`ChatyAI läuft auf http://localhost:${PORT}`);
  log('info', `Server gestartet auf Port ${PORT}`);
});
