'use strict';

async function extractText(buffer, filename, mimetype) {
  const name = (filename || '').toLowerCase();
  const ext = name.split('.').pop();
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);

  if (ext === 'pdf' || mimetype === 'application/pdf') {
    const { PDFParse } = require('pdf-parse');
    const parser = new PDFParse({ data: new Uint8Array(buf) });
    try {
      const out = await parser.getText();
      return out.text;
    } finally {
      await parser.destroy();
    }
  }
  if (ext === 'docx' || mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    const mammoth = require('mammoth');
    const out = await mammoth.extractRawText({ buffer: buf });
    return out.value;
  }
  if (ext === 'xlsx' || ext === 'xls' || mimetype.includes('spreadsheet')) {
    const XLSX = require('xlsx');
    const wb = XLSX.read(buf, { type: 'buffer' });
    const parts = [];
    for (const sheetName of wb.SheetNames) {
      const csv = XLSX.utils.sheet_to_csv(wb.Sheets[sheetName]);
      parts.push(`## Tabelle: ${sheetName}\n${csv}`);
    }
    return parts.join('\n\n');
  }
  if (['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(ext) || mimetype.startsWith('image/')) {
    return null; // Bilder werden als Vision-Anhang behandelt
  }
  if (['csv', 'txt', 'md', 'json', 'log', 'xml', 'html', 'js', 'ts', 'css', 'py', 'java', 'c', 'cpp', 'sh', 'yml', 'yaml'].includes(ext) || mimetype.startsWith('text/')) {
    return buf.toString('utf8');
  }
  try { return buf.toString('utf8'); } catch (e) { throw new Error('Dateityp nicht unterstützt.'); }
}

module.exports = { extractText };
