import { api } from '../api.js';
import { state, esc, timeAgo } from '../ui.js';
import { navigate, logoSVG } from '../app.js';

const TILES = [
  { route: 'chat', ico: '💬', name: 'Neuen Chat starten', desc: 'Mit der KI chatten' },
  { route: 'coding', ico: '💻', name: 'Coding', desc: 'Code schreiben & prüfen' },
  { route: 'gaming', ico: '🎮', name: 'Gaming', desc: 'Tipps & Strategien' },
  { route: 'images', ico: '🎨', name: 'Bildgenerierung', desc: 'Bilder aus Text' },
  { route: 'research', ico: '🌐', name: 'Internetrecherche', desc: 'Aktuelle Infos' },
  { route: 'voice', ico: '🎙️', name: 'Sprachmodus', desc: 'Rede mit der KI' },
  { route: 'files', ico: '📁', name: 'Dateien analysieren', desc: 'PDF, DOCX, CSV …' },
  { route: 'settings', ico: '⚙️', name: 'Einstellungen', desc: 'KI anpassen' },
];

export async function renderDashboard(el) {
  const hour = new Date().getHours();
  const greet = hour < 11 ? 'Guten Morgen' : hour < 18 ? 'Willkommen bei ChatyAI' : 'Guten Abend';
  let chats = [];
  try { chats = (await api('/chats?archived=0')).chats; } catch (e) {}
  const recent = chats.slice(0, 6);
  const favs = chats.filter((c) => c.favorite).slice(0, 6);
  el.innerHTML = `
  <div class="fade-in">
    <h1 class="dash-greet">${greet}, <span class="grad">${esc(state.user.username)}</span> 👋</h1>
    <p class="dash-sub">Willkommen bei ChatyAI. Was möchtest du heute machen?</p>
    <div class="tile-grid">
      ${TILES.map((t) => `<div class="tile" data-nav="${t.route}" tabindex="0" role="button" aria-label="${t.name}"><div class="t-ico">${t.ico}</div><div class="t-name">${t.name}</div><div class="t-desc">${t.desc}</div></div>`).join('')}
    </div>
    ${favs.length ? `
    <h2 class="section-title">⭐ Favorisierte Chats</h2>
    <div class="recent-list">${favs.map(chatRow).join('')}</div>` : ''}
    <h2 class="section-title" style="margin-top:24px">🕐 Letzte Unterhaltungen</h2>
    ${recent.length ? `<div class="recent-list">${recent.map(chatRow).join('')}</div>`
      : `<div class="glass card" style="color:var(--text-dim);font-size:14px">Noch keine Unterhaltungen – starte deinen ersten Chat!</div>`}
  </div>`;
  el.querySelectorAll('[data-nav]').forEach((t) => {
    t.onclick = () => navigate(`#/${t.dataset.nav}`);
    t.onkeydown = (e) => { if (e.key === 'Enter') t.click(); };
  });
  el.querySelectorAll('[data-chat]').forEach((t) => t.onclick = () => navigate(`#/chat/${t.dataset.chat}`));
}

function chatRow(c) {
  return `<div class="recent-item" data-chat="${c.id}" tabindex="0" role="button">
    <div class="r-ico">${c.favorite ? '<span class="fav-star">★</span>' : '💬'}</div>
    <div class="r-title">${esc(c.title)}</div>
    <div class="r-time">${timeAgo(c.updated_at)}</div>
  </div>`;
}
