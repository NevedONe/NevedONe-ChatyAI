import { api } from '../api.js';
import { state, esc, timeAgo } from '../ui.js';
import { navigate, crownSVG } from '../app.js';

const ACTIONS = [
  { route: 'chat', ico: '💬', label: 'Chatten' },
  { route: 'images', ico: '🎨', label: 'Bilder erstellen' },
  { route: 'research', ico: '🌐', label: 'Im Internet suchen' },
  { route: 'coding', ico: '💻', label: 'Projekte planen' },
];

const MORE_TILES = [
  { route: 'gaming', ico: '🎮', name: 'Gaming', desc: 'Tipps & Strategien' },
  { route: 'files', ico: '📁', name: 'Dateien analysieren', desc: 'PDF, DOCX, CSV …' },
  { route: 'voice', ico: '🎙️', name: 'Sprachmodus', desc: 'Rede mit der KI' },
  { route: 'chats', ico: '🗂️', name: 'Meine Chats', desc: 'Verwaltung & Suche' },
  { route: 'profile', ico: '👤', name: 'Profil', desc: 'Konto & Statistiken' },
  { route: 'settings', ico: '⚙️', name: 'Einstellungen', desc: 'KI anpassen' },
];

export async function renderDashboard(el) {
  let chats = [];
  try { chats = (await api('/chats?archived=0')).chats; } catch (e) {}
  const recent = chats.slice(0, 5);
  const favs = chats.filter((c) => c.favorite).slice(0, 5);
  const now = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

  el.innerHTML = `
  <div class="home-bg"></div>
  <div class="home-stage fade-in">
    <div class="home-welcome">
      ${crownSVG(64)}
      <h2>Willkommen bei <span style="background:linear-gradient(135deg,#a855f7,#e879f9);-webkit-background-clip:text;background-clip:text;color:transparent">ChatyAI</span>!</h2>
      <p>Deine persönliche KI – immer für dich da.</p>
      <div class="home-actions">
        ${ACTIONS.map((a) => `<div class="home-action" data-nav="${a.route}" tabindex="0" role="button" aria-label="${a.label}"><span>${a.ico}</span>${a.label}</div>`).join('')}
      </div>
    </div>

    <div class="home-greet">
      <div class="g-head">
        ${state.user.avatar ? `<img class="avatar" src="${esc(state.user.avatar)}" alt="">` : `<div class="g-avatar">${esc(state.user.username[0].toUpperCase())}</div>`}
        <div class="g-text">Hey <b>${esc(state.user.username)}</b>! Schön, dass du wieder da bist! Was kann ich heute für dich tun?</div>
        <span class="g-time">${now}</span>
      </div>
      <div class="home-quick">
        <input id="home-quick-input" placeholder="Schreib hier deine Frage…" aria-label="Schnell chatten">
        <button class="send-btn" id="home-quick-send" aria-label="Senden">➤</button>
      </div>
    </div>

    ${favs.length ? `
    <div style="width:min(680px,100%);margin-top:22px">
      <h3 class="section-title">⭐ Favoriten</h3>
      <div class="recent-list">${favs.map(chatRow).join('')}</div>
    </div>` : ''}
    ${recent.length ? `
    <div style="width:min(680px,100%);margin-top:22px">
      <h3 class="section-title">🕐 Letzte Unterhaltungen</h3>
      <div class="recent-list">${recent.map(chatRow).join('')}</div>
    </div>` : ''}

    <div style="width:min(760px,100%);margin-top:26px">
      <h3 class="section-title">✨ Mehr entdecken</h3>
      <div class="tile-grid" style="margin-bottom:0">
        ${MORE_TILES.map((t) => `<div class="tile" data-nav="${t.route}" tabindex="0" role="button" aria-label="${t.name}"><div class="t-ico">${t.ico}</div><div class="t-name">${t.name}</div><div class="t-desc">${t.desc}</div></div>`).join('')}
      </div>
    </div>
  </div>`;

  el.querySelectorAll('[data-nav]').forEach((t) => {
    t.onclick = () => navigate(`#/${t.dataset.nav}`);
    t.onkeydown = (e) => { if (e.key === 'Enter') t.click(); };
  });
  el.querySelectorAll('[data-chat]').forEach((t) => t.onclick = () => navigate(`#/chat/${t.dataset.chat}`));

  const input = document.getElementById('home-quick-input');
  const send = document.getElementById('home-quick-send');
  const go = async () => {
    const q = input.value.trim();
    if (!q) return;
    try {
      const r = await api('/chats', { method: 'POST', body: { title: q.slice(0, 60) } });
      sessionStorage.setItem('chatyai-pending', q);
      navigate(`#/chat/${r.chat.id}`);
    } catch (e) { toast(e.message, 'error'); }
  };
  send.onclick = go;
  input.onkeydown = (e) => { if (e.key === 'Enter') go(); };
}

function chatRow(c) {
  return `<div class="recent-item" data-chat="${c.id}" tabindex="0" role="button">
    <div class="r-ico">${c.favorite ? '<span class="fav-star">★</span>' : '💬'}</div>
    <div class="r-title">${esc(c.title)}</div>
    <div class="r-time">${timeAgo(c.updated_at)}</div>
  </div>`;
}
