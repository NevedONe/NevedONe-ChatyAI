import { api } from './api.js';
import { state, toast, esc } from './ui.js';
import { renderAuth, renderForgot, renderReset } from './views/auth.js';
import { renderDashboard } from './views/dashboard.js';
import { renderChat } from './views/chat.js';
import { renderCoding, renderGaming, renderResearch, renderFiles } from './views/tools.js';
import { renderImages, renderVoice } from './views/media.js';
import { renderProfile, renderSettings, renderAdmin, renderChats } from './views/account.js';

export function crownSVG(size = 34) {
  return `<svg class="mark" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="cg${size}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c084fc"/><stop offset="1" stop-color="#7c3aed"/></linearGradient></defs><path d="M6 18 L16 34 L32 10 L48 34 L58 18 L52 50 L12 50 Z" fill="url(#cg${size})" stroke="rgba(255,255,255,.35)" stroke-width="1.5" stroke-linejoin="round"/><circle cx="6" cy="15" r="3.4" fill="#e9d5ff"/><circle cx="32" cy="7" r="3.4" fill="#e9d5ff"/><circle cx="58" cy="15" r="3.4" fill="#e9d5ff"/></svg>`;
}
export const logoSVG = crownSVG;

const ROUTES = {
  login: { render: renderAuth, public: true, title: 'Anmelden' },
  register: { render: (el, params) => renderAuth(el, params, 'register'), public: true, title: 'Registrieren' },
  forgot: { render: renderForgot, public: true, title: 'Passwort vergessen' },
  reset: { render: renderReset, public: true, title: 'Passwort zurücksetzen' },
  dashboard: { render: renderDashboard, title: 'Dashboard', icon: '🏠' },
  chat: { render: renderChat, title: 'KI-Chat', icon: '💬' },
  coding: { render: renderCoding, title: 'Coding', icon: '💻' },
  gaming: { render: renderGaming, title: 'Gaming', icon: '🎮' },
  research: { render: renderResearch, title: 'Internetrecherche', icon: '🌐' },
  files: { render: renderFiles, title: 'Datei-Assistent', icon: '📁' },
  images: { render: renderImages, title: 'Bildgenerierung', icon: '🎨' },
  voice: { render: renderVoice, title: 'Sprachmodus', icon: '🎙️' },
  chats: { render: renderChats, title: 'Chat-Verwaltung', icon: '🗂️' },
  profile: { render: renderProfile, title: 'Profil', icon: '👤' },
  settings: { render: renderSettings, title: 'Einstellungen', icon: '⚙️' },
  admin: { render: renderAdmin, title: 'Administration', icon: '🛡️', adminOnly: true },
};

const NAV = [
  { sep: 'Menü' },
  { route: 'dashboard', label: 'Start', ico: '🏠' },
  { route: 'chat', label: 'Chat', ico: '💬' },
  { route: 'chats', label: 'Meine Chats', ico: '🗂️' },
  { sep: 'Entdecken' },
  { route: 'coding', label: 'Projekte', ico: '💻' },
  { route: 'images', label: 'Galerie', ico: '🎨' },
  { route: 'research', label: 'Recherche', ico: '🌐' },
  { route: 'gaming', label: 'Gaming', ico: '🎮' },
  { route: 'files', label: 'Dateien', ico: '📁' },
  { route: 'voice', label: 'Sprachmodus', ico: '🎙️' },
  { sep: 'Konto' },
  { route: 'profile', label: 'Profil', ico: '👤' },
  { route: 'settings', label: 'Einstellungen', ico: '⚙️' },
  { route: 'admin', label: 'Admin', ico: '🛡️', adminOnly: true },
];

export function navigate(hash) { location.hash = hash; }

function currentRoute() {
  const raw = (location.hash || '#/dashboard').replace(/^#\//, '');
  const [name, ...rest] = raw.split('/');
  const params = {};
  if (rest.length) {
    const [k, v] = rest.join('/').split('=');
    params[k || 'id'] = decodeURIComponent(v || '');
  }
  return { name: ROUTES[name] ? name : (state.user ? 'dashboard' : 'login'), params };
}

function renderShell(routeName, params) {
  const route = ROUTES[routeName];
  const isAdmin = state.user.role === 'admin';
  document.getElementById('app').innerHTML = `
  <div class="shell">
    <aside class="sidebar" id="sidebar">
      <div class="sidebar-head" data-nav="dashboard">${logoSVG(34)}<span class="name">Chaty<span class="grad">AI</span></span></div>
      <nav class="sidebar-nav" aria-label="Hauptnavigation">
        ${NAV.map((n) => n.sep
          ? `<div class="nav-sep">${n.sep}</div>`
          : (n.adminOnly && !isAdmin ? '' : `<div class="nav-item${routeName === n.route ? ' active' : ''}" data-nav="${n.route}" tabindex="0" role="link" aria-label="${n.label}"><span class="ico-badge">${n.ico}</span>${n.label}</div>`)).join('')}
      </nav>
      <div class="sidebar-foot">
        <div class="user-chip" data-nav="profile" title="Profil öffnen">
          ${state.user.avatar
            ? `<img class="avatar" src="${state.user.avatar}" alt="">`
            : `<div class="avatar">${esc(state.user.username[0].toUpperCase())}</div>`}
          <div class="meta"><div class="n">${esc(state.user.username)}</div><div class="e">${esc(state.user.email)}</div></div>
        </div>
        <button class="btn btn-ghost btn-sm" id="logout-btn" style="width:100%;margin-top:6px">⏻ Abmelden</button>
      </div>
    </aside>
    <div class="main">
      <div class="topbar">
        <button class="btn btn-ghost btn-sm menu-toggle" id="menu-toggle" aria-label="Menü">☰</button>
        <h1>${route.icon ? route.icon + ' ' : ''}${route.title}</h1>
      </div>
      <div class="content" id="view"></div>
    </div>
  </div>`;
  document.querySelectorAll('[data-nav]').forEach((el) => {
    el.addEventListener('click', () => { navigate(`#/${el.dataset.nav}`); document.getElementById('sidebar')?.classList.remove('open'); });
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter') el.click(); });
  });
  document.getElementById('logout-btn').onclick = async () => {
    await api('/auth/logout', { method: 'POST' });
    state.user = null;
    toast('Erfolgreich abgemeldet', 'ok');
    navigate('#/login');
  };
  document.getElementById('menu-toggle').onclick = () => document.getElementById('sidebar').classList.toggle('open');
  route.render(document.getElementById('view'), params);
}

async function boot() {
  const { name, params } = currentRoute();
  if (!state.user) {
    try {
      const me = await api('/auth/me');
      state.user = me.user;
      state.settings = me.user.settings || {};
      const s = await api('/settings');
      state.settings = s.settings;
      api('/models').then((m) => { state.models = m.models; }).catch(() => {});
    } catch (e) { state.user = null; }
  }
  const route = ROUTES[name];
  if (!state.user) {
    if (route.public) { renderPublic(name, params); return; }
    navigate('#/login'); return;
  }
  if (route.public) { navigate('#/dashboard'); return; }
  if (route.adminOnly && state.user.role !== 'admin') { toast('Kein Zugriff – nur für Administratoren.', 'error'); navigate('#/dashboard'); return; }
  renderShell(name, params);
}

function renderPublic(name, params) {
  const el = document.getElementById('app');
  if (name === 'forgot') renderForgot(el, params);
  else if (name === 'reset') renderReset(el, params);
  else renderAuth(el, params, name === 'register' ? 'register' : 'login');
}

window.addEventListener('hashchange', boot);
boot();
