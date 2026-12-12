export const state = { user: null, models: [], settings: {}, currentChat: null };

export function toast(msg, type = 'info', ms = 3800) {
  const box = document.getElementById('toasts');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .3s'; setTimeout(() => el.remove(), 320); }, ms);
}

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function renderMarkdown(text) {
  try {
    if (window.marked && window.DOMPurify) {
      const html = marked.parse(text, { breaks: true, gfm: true });
      const clean = DOMPurify.sanitize(html, { ADD_ATTR: ['target'] });
      const wrap = document.createElement('div');
      wrap.innerHTML = clean;
      wrap.querySelectorAll('pre code').forEach((b) => {
        if (window.hljs) { try { window.hljs.highlightElement(b); } catch (e) {} }
        const pre = b.parentElement;
        if (!pre.parentElement.classList.contains('code-block')) {
          const block = document.createElement('div');
          block.className = 'code-block';
          const head = document.createElement('div');
          head.className = 'cb-head';
          const lang = (b.className.match(/language-([\w-]+)/) || [])[1] || 'code';
          const btn = document.createElement('button');
          btn.className = 'icon-btn'; btn.textContent = '⧉ Kopieren';
          btn.onclick = () => { navigator.clipboard.writeText(b.textContent); toast('Code kopiert', 'ok', 1600); };
          head.innerHTML = `<span>${esc(lang)}</span>`;
          head.appendChild(btn);
          pre.replaceWith(block);
          block.appendChild(head);
          block.appendChild(pre);
        }
      });
      wrap.querySelectorAll('a').forEach((a) => { a.target = '_blank'; a.rel = 'noopener noreferrer'; });
      return wrap.innerHTML;
    }
  } catch (e) { /* Fallback unten */ }
  return `<p>${esc(text).replace(/\n/g, '<br>')}</p>`;
}

export function copyText(text) {
  navigator.clipboard.writeText(text).then(() => toast('Kopiert', 'ok', 1500)).catch(() => toast('Kopieren nicht möglich', 'error'));
}

export function timeAgo(iso) {
  if (!iso) return '';
  const d = new Date(iso.replace(' ', 'T') + 'Z');
  const s = (Date.now() - d.getTime()) / 1000;
  if (isNaN(s)) return '';
  if (s < 60) return 'gerade eben';
  if (s < 3600) return `vor ${Math.floor(s / 60)} Min.`;
  if (s < 86400) return `vor ${Math.floor(s / 3600)} Std.`;
  if (s < 604800) return `vor ${Math.floor(s / 86400)} Tg.`;
  return d.toLocaleDateString('de-DE');
}

export function openModal(html) {
  const back = document.createElement('div');
  back.className = 'modal-backdrop';
  back.innerHTML = `<div class="modal fade-in">${html}</div>`;
  back.addEventListener('click', (e) => { if (e.target === back) back.remove(); });
  document.body.appendChild(back);
  return back;
}

export function formatDateDE(iso) {
  if (!iso) return '–';
  const d = new Date(iso.replace(' ', 'T') + 'Z');
  return isNaN(d) ? iso : d.toLocaleDateString('de-DE', { day: '2-digit', month: 'long', year: 'numeric' });
}

export const ICONS = {
  chat: '💬', coding: '💻', gaming: '🎮', images: '🎨', research: '🌐',
  voice: '🎙️', files: '📁', settings: '⚙️', profile: '👤', admin: '🛡️', chats: '🗂️',
};

export const TOOL_LABELS = {
  chat: 'Chat', coding: 'Coding', gaming: 'Gaming', research: 'Recherche',
  summarize: 'Zusammenfassung', translate: 'Übersetzung', improve: 'Textverbesserung', math: 'Rechenwerkzeug', files: 'Dateien',
};
