'use strict';
const express = require('express');
const multer = require('multer');
const fs = require('node:fs');
const path = require('node:path');
const { db, log, track } = require('../db');
const { requireAuth } = require('../auth');
const ai = require('../ai');
const { extractText } = require('../extract');

const router = express.Router();

const UPLOAD_DIR = path.join(__dirname, '..', '..', 'uploads', 'files');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const IMAGE_DIR = path.join(__dirname, '..', '..', 'uploads', 'images');
if (!fs.existsSync(IMAGE_DIR)) fs.mkdirSync(IMAGE_DIR, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (req, file, cb) => cb(null, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${path.extname(file.originalname || '').slice(0, 12)}`),
  }),
  limits: { fileSize: 20 * 1024 * 1024, files: 5 },
});

const ALLOWED_EXT = ['.pdf', '.txt', '.md', '.csv', '.docx', '.xlsx', '.xls', '.json', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.log', '.xml', '.html', '.js', '.ts', '.css', '.py', '.java', '.c', '.cpp', '.sh', '.yml', '.yaml'];
const IMAGE_EXT = ['.png', '.jpg', '.jpeg', '.gif', '.webp'];

router.post('/upload', requireAuth, (req, res) => {
  upload.array('files', 5)(req, res, async (err) => {
    if (err) {
      log('warn', `Upload-Fehler: ${err.message}`, req.user.id);
      return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'Datei zu groß (max. 20 MB).' : 'Upload fehlgeschlagen.' });
    }
    if (!req.files || !req.files.length) return res.status(400).json({ error: 'Keine Dateien erhalten.' });
    const out = [];
    for (const f of req.files) {
      const ext = path.extname(f.originalname || '').toLowerCase();
      if (!ALLOWED_EXT.includes(ext)) {
        fs.unlinkSync(f.path);
        return res.status(400).json({ error: `Dateityp nicht erlaubt: ${ext || f.originalname}` });
      }
      const isImage = IMAGE_EXT.includes(ext);
      let content = null;
      if (!isImage) {
        try { content = (await extractText(fs.readFileSync(f.path), f.originalname, f.mimetype)) || ''; }
        catch (e) {
          fs.unlinkSync(f.path);
          return res.status(400).json({ error: `${f.originalname}: ${e.message}` });
        }
        if (!content.trim()) content = '(Kein Textinhalt gefunden.)';
      }
      out.push({
        name: f.originalname, size: f.size, kind: isImage ? 'image' : 'text',
        stored: `/uploads/files/${f.filename}`, content,
        data_url: isImage ? `data:${f.mimetype};base64,${fs.readFileSync(f.path).toString('base64')}` : undefined,
      });
    }
    track('upload', req.user.id);
    res.json({ attachments: out });
  });
});

router.post('/images/generate', requireAuth, async (req, res) => {
  const { prompt, size } = req.body || {};
  if (!prompt || typeof prompt !== 'string' || prompt.length > 1000) {
    return res.status(400).json({ error: 'Bildbeschreibung fehlt oder zu lang (max. 1000 Zeichen).' });
  }
  const allowedSizes = ['1024x1024', '1024x1792', '1792x1024', '768x768', '1280x720'];
  const chosen = allowedSizes.includes(size) ? size : '1024x1024';
  try {
    const url = await ai.generateImageUrl(prompt, chosen);
    const { buffer } = await ai.fetchImage(url);
    const file = `img-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
    fs.writeFileSync(path.join(IMAGE_DIR, file), buffer);
    const info = db.prepare('INSERT INTO images (user_id, prompt, size, file) VALUES (?, ?, ?, ?)')
      .run(req.user.id, prompt, chosen, file);
    track('image', req.user.id);
    res.json({ image: { id: info.lastInsertRowid, prompt, size: chosen, url: `/uploads/images/${file}` } });
  } catch (e) {
    log('error', `Bildgenerierung fehlgeschlagen: ${e.message}`, req.user.id);
    res.status(502).json({ error: `Bildgenerierung fehlgeschlagen: ${e.message}` });
  }
});

router.get('/images/history', requireAuth, (req, res) => {
  const rows = db.prepare('SELECT * FROM images WHERE user_id = ? ORDER BY id DESC LIMIT 60').all(req.user.id);
  res.json({ images: rows.map((r) => ({ ...r, url: `/uploads/images/${r.file}` })) });
});

router.delete('/images/:id', requireAuth, (req, res) => {
  const row = db.prepare('SELECT * FROM images WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!row) return res.status(404).json({ error: 'Bild nicht gefunden.' });
  try { fs.unlinkSync(path.join(IMAGE_DIR, row.file)); } catch (e) {}
  db.prepare('DELETE FROM images WHERE id = ?').run(row.id);
  res.json({ ok: true });
});

module.exports = router;
