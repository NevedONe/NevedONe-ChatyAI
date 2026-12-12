import { api, uploadAvatar } from '../api.js';
import { state, toast, esc, timeAgo, formatDateDE, TOOL_LABELS } from '../ui.js';
import { navigate } from '../app.js';

export async function renderProfile(el) {
  let profile;
  try { profile = (await api('/profile')).profile; } catch (e) { toast(e.message, 'error'); return; }
  el.innerHTML = `
  <div style="max-width:640px;margin:0 auto" class="fade-in">
    <div class="glass card" style="display:flex;gap:18px;align-items:center;flex-wrap:wrap;margin-bottom:18px">
      ${profile.avatar
        ? `<img class="avatar" style="width:76px;height:76px;font-size:28px" src="${esc(profile.avatar)}" alt="Profilbild">`
        : `<div class="avatar" style="width:76px;height:76px;font-size:30px">${esc(profile.username[0].toUpperCase())}</div>`}
      <div style="flex:1;min-width:180px">
        <h2 style="margin-bottom:4px">${esc(profile.username)} ${profile.role === 'admin' ? '<span class="badge red">Admin</span>' : ''}</h2>
        <div class="hint">${esc(profile.email)}</div>
        <div class="hint">Mitglied seit ${formatDateDE(profile.created_at)}</div>
      </div>
      <button class="btn" id="avatar-btn">📷 Profilbild</button>
      <input type="file" id="avatar-input" accept="image/*" hidden>
    </div>
    <div class="stat-grid">
      <div class="glass stat-card"><div class="s-val">${profile.stats.chats}</div><div class="s-label">Chats</div></div>
      <div class="glass stat-card"><div class="s-val">${profile.stats.messages}</div><div class="s-label">Nachrichten</div></div>
      <div class="glass stat-card"><div class="s-val">${profile.stats.images}</div><div class="s-label">Bilder</div></div>
    </div>
    <div class="glass card" style="margin-top:18px">
      <h2 class="section-title">👤 Konto verwalten</h2>
      <div class="set-row"><label>Benutzername</label>
        <div style="display:flex;gap:10px"><input id="uname" value="${esc(profile.username)}" maxlength="24"><button class="btn" id="uname-btn">Speichern</button></div>
      </div>
      <div class="set-row"><label>Passwort ändern</label>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <input id="pw-cur" type="password" placeholder="Aktuelles Passwort" style="flex:1;min-width:160px">
          <input id="pw-new" type="password" placeholder="Neues Passwort (min. 8)" style="flex:1;min-width:160px">
          <button class="btn" id="pw-btn">Ändern</button>
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;margin-top:10px">
        <button class="btn btn-danger btn-sm" id="del-acc">🗑 Konto löschen</button>
      </div>
    </div>
  </div>`;
  document.getElementById('avatar-btn').onclick = () => document.getElementById('avatar-input').click();
  document.getElementById('avatar-input').onchange = async (e) => {
    if (!e.target.files[0]) return;
    try {
      const r = await uploadAvatar(e.target.files[0]);
      state.user.avatar = r.avatar;
      toast('Profilbild gespeichert', 'ok');
      renderProfile(el);
    } catch (err) { toast(err.message, 'error'); }
  };
  document.getElementById('uname-btn').onclick = async () => {
    try {
      await api('/username', { method: 'PATCH', body: { username: document.getElementById('uname').value } });
      state.user.username = document.getElementById('uname').value;
      toast('Benutzername gespeichert', 'ok');
      navigate('#/profile'); window.dispatchEvent(new HashChangeEvent('hashchange'));
    } catch (e) { toast(e.message, 'error'); }
  };
  document.getElementById('pw-btn').onclick = async () => {
    try {
      await api('/auth/password', { method: 'PUT', body: { current: document.getElementById('pw-cur').value, next: document.getElementById('pw-new').value } });
      toast('Passwort geändert', 'ok');
      document.getElementById('pw-cur').value = ''; document.getElementById('pw-new').value = '';
    } catch (e) { toast(e.message, 'error'); }
  };
  document.getElementById('del-acc').onclick = async () => {
    if (!confirm('Konto wirklich löschen? Alle Chats und Bilder werden unwiderruflich entfernt.')) return;
    if (!confirm('Letzte Bestätigung: Konto endgültig löschen?')) return;
    try { await api('/auth/account', { method: 'DELETE' }); state.user = null; toast('Konto gelöscht. Auf Wiedersehen!', 'ok'); navigate('#/login'); window.dispatchEvent(new HashChangeEvent('hashchange')); }
    catch (e) { toast(e.message, 'error'); }
  };
}

export async function renderSettings(el) {
  let s;
  try { s = (await api('/settings')).settings; state.settings = s; } catch (e) { toast(e.message, 'error'); return; }
  el.innerHTML = `
  <div class="settings-grid fade-in">
    <div class="glass card">
      <h2 class="section-title">🌐 Sprache & Design</h2>
      <div class="set-row"><label for="set-lang">Sprache</label>
        <select id="set-lang"><option value="de" ${s.language === 'de' ? 'selected' : ''}>Deutsch</option><option value="en" ${s.language === 'en' ? 'selected' : ''}>English</option></select>
      </div>
      <div class="set-row"><label for="set-theme">Design</label>
        <select id="set-theme"><option value="dark" ${s.theme === 'dark' ? 'selected' : ''}>Dunkel (Standard)</option><option value="midnight" ${s.theme === 'midnight' ? 'selected' : ''}>Mitternachts-Lila</option></select>
      </div>
    </div>
    <div class="glass card">
      <h2 class="section-title">🧠 KI-Verhalten</h2>
      <div class="set-row"><label for="set-personality">KI-Persönlichkeit</label>
        <select id="set-personality">
          ${['freundlich & professionell', 'knackig & direkt', 'humorvoll', ' sachlich & präzise', 'motivierend'].map((p) => `<option ${s.personality === p ? 'selected' : ''}>${p.trim()}</option>`).join('')}
        </select>
      </div>
      <div class="set-row"><label for="set-style">Antwortstil</label>
        <select id="set-style">
          ${['ausführlich', 'kurz & knapp', 'mit Beispielen', 'Schritt für Schritt'].map((p) => `<option ${s.style === p ? 'selected' : ''}>${p}</option>`).join('')}
        </select>
      </div>
      <div class="set-row"><label for="set-instr">Benutzerdefinierte Anweisungen</label>
        <textarea id="set-instr" rows="3" placeholder="z. B. „Du bist mein Lerncoach für Informatik.“">${esc(s.custom_instructions || '')}</textarea>
      </div>
      <div class="set-row"><label for="set-model">Standardmodell</label>
        <select id="set-model"><option value="">Standard der API</option>${state.models.map((m) => `<option value="${esc(typeof m === 'string' ? m : m.id)}" ${s.default_model === (typeof m === 'string' ? m : m.id) ? 'selected' : ''}>${esc(typeof m === 'string' ? m : m.id)}</option>`).join('')}</select>
      </div>
    </div>
    <div class="glass card">
      <h2 class="section-title">🎙️ Sprache</h2>
      <div class="set-row" style="flex-direction:row;align-items:center;gap:12px">
        <div class="switch ${s.voice_enabled !== false ? 'on' : ''}" id="set-voice" role="switch" aria-checked="${s.voice_enabled !== false}" tabindex="0"></div>
        <label style="cursor:pointer" for="set-voice">Sprachausgabe aktiv</label>
      </div>
      <div class="set-row"><label for="set-rate">Sprechgeschwindigkeit (<span id="rate-val">${s.voice_rate || 1}</span>×)</label>
        <input id="set-rate" type="range" min="0.6" max="1.6" step="0.1" value="${s.voice_rate || 1}">
      </div>
    </div>
    <div class="glass card">
      <h2 class="section-title">🗂️ Chatverwaltung & Datenschutz</h2>
      <p class="hint" style="margin-bottom:12px">Deine Daten liegen in deiner eigenen Datenbank. Chats kannst du jederzeit verwalten, exportieren oder löschen.</p>
      <div style="display:flex;gap:10px;flex-wrap:wrap">
        <a class="btn" href="#/chats">🗂️ Chats verwalten</a>
        <button class="btn" id="del-all">🗑 Alle Chats löschen</button>
      </div>
    </div>
    <div style="grid-column:1/-1;display:flex;justify-content:flex-end">
      <button class="btn btn-primary" id="save-settings">💾 Einstellungen speichern</button>
    </div>
  </div>`;
  document.getElementById('set-voice').onclick = (e) => {
    e.currentTarget.classList.toggle('on');
  };
  document.getElementById('set-rate').oninput = (e) => document.getElementById('rate-val').textContent = e.target.value;
  document.getElementById('del-all').onclick = async () => {
    if (!confirm('Wirklich ALLE Chats löschen?')) return;
    try {
      const { chats } = await api('/chats');
      for (const c of chats) await api(`/chats/${c.id}`, { method: 'DELETE' });
      toast('Alle Chats gelöscht', 'ok');
    } catch (e) { toast(e.message, 'error'); }
  };
  document.getElementById('save-settings').onclick = async () => {
    try {
      const body = {
        language: document.getElementById('set-lang').value,
        theme: document.getElementById('set-theme').value,
        personality: document.getElementById('set-personality').value,
        style: document.getElementById('set-style').value,
        custom_instructions: document.getElementById('set-instr').value,
        default_model: document.getElementById('set-model').value,
        voice_enabled: document.getElementById('set-voice').classList.contains('on'),
        voice_rate: parseFloat(document.getElementById('set-rate').value),
      };
      const r = await api('/settings', { method: 'PUT', body });
      state.settings = r.settings;
      toast('Einstellungen gespeichert ✅', 'ok');
    } catch (e) { toast(e.message, 'error'); }
  };
}

export async function renderChats(el) {
  let chats;
  try { chats = (await api('/chats')).chats; } catch (e) { toast(e.message, 'error'); return; }
  el.innerHTML = `
  <div class="fade-in" style="max-width:900px;margin:0 auto">
    <div class="chat-tools-row">
      <input type="search" id="chat-search" placeholder="🔍 Chats durchsuchen…">
      <button class="btn btn-sm" data-f="">Alle</button>
      <button class="btn btn-sm" data-f="fav">⭐ Favoriten</button>
      <button class="btn btn-sm" data-f="arch">📦 Archiv</button>
    </div>
    <div class="glass" style="overflow-x:auto">
      <table class="table"><thead><tr><th>Titel</th><th>Werkzeug</th><th>Aktualisiert</th><th style="width:220px">Aktionen</th></tr></thead>
      <tbody id="chat-rows"></tbody></table>
    </div>
  </div>`;
  let filter = '';
  function rows() {
    let list = chats;
    if (filter === 'fav') list = list.filter((c) => c.favorite);
    if (filter === 'arch') list = list.filter((c) => c.archived);
    if (filter === '') list = list.filter((c) => !c.archived);
    const q = document.getElementById('chat-search').value.toLowerCase();
    if (q) list = list.filter((c) => c.title.toLowerCase().includes(q));
    document.getElementById('chat-rows').innerHTML = list.length ? list.map((c) => `
      <tr data-id="${c.id}">
        <td style="cursor:pointer" data-open="1">${c.favorite ? '<span class="fav-star">★</span> ' : ''}${esc(c.title)}</td>
        <td><span class="badge purple">${esc(TOOL_LABELS[c.tool] || c.tool || 'Chat')}</span></td>
        <td class="hint">${timeAgo(c.updated_at)}</td>
        <td>
          <button class="icon-btn" data-a="fav" title="Favorit">${c.favorite ? '★' : '☆'}</button>
          <button class="icon-btn" data-a="ren" title="Umbenennen">✏️</button>
          <button class="icon-btn" data-a="folder" title="In Ordner legen">📁</button>
          <button class="icon-btn" data-a="arch" title="Archivieren">${c.archived ? '📤' : '📦'}</button>
          <a class="icon-btn" href="/api/chats/${c.id}/export" title="Exportieren" download>⬇︎</a>
          <button class="icon-btn" data-a="del" title="Löschen">🗑</button>
        </td>
      </tr>`).join('') : '<tr><td colspan="4" class="hint" style="text-align:center;padding:24px">Keine Chats gefunden.</td></tr>';
    wire();
  }
  function wire() {
    document.querySelectorAll('#chat-rows tr[data-id]').forEach((tr) => {
      const id = parseInt(tr.dataset.id, 10);
      tr.querySelector('[data-open]').onclick = () => navigate(`#/chat/${id}`);
      tr.querySelectorAll('[data-a]').forEach((b) => b.onclick = async (e) => {
        e.stopPropagation();
        const a = b.dataset.a;
        try {
          if (a === 'fav') { const c = chats.find((x) => x.id === id); const r = await api(`/chats/${id}`, { method: 'PATCH', body: { favorite: !c.favorite } }); Object.assign(c, r.chat); rows(); }
          else if (a === 'arch') { const c = chats.find((x) => x.id === id); const r = await api(`/chats/${id}`, { method: 'PATCH', body: { archived: !c.archived } }); Object.assign(c, r.chat); rows(); }
          else if (a === 'ren') {
            const title = prompt('Neuer Titel:', chats.find((x) => x.id === id).title);
            if (title) { const r = await api(`/chats/${id}`, { method: 'PATCH', body: { title } }); Object.assign(chats.find((x) => x.id === id), r.chat); rows(); }
          } else if (a === 'folder') {
            const folder = prompt('Ordnername (leer = kein Ordner):', chats.find((x) => x.id === id).folder || '');
            if (folder !== null) { const r = await api(`/chats/${id}`, { method: 'PATCH', body: { folder: folder || null } }); Object.assign(chats.find((x) => x.id === id), r.chat); rows(); }
          } else if (a === 'del') {
            if (!confirm('Chat löschen?')) return;
            await api(`/chats/${id}`, { method: 'DELETE' });
            chats = chats.filter((x) => x.id !== id); rows(); toast('Chat gelöscht', 'ok');
          }
        } catch (err) { toast(err.message, 'error'); }
      });
    });
  }
  document.querySelectorAll('[data-f]').forEach((b) => b.onclick = () => { filter = b.dataset.f; rows(); });
  document.getElementById('chat-search').oninput = () => rows();
  rows();
}

export async function renderAdmin(el) {
  let data;
  try { data = (await api('/admin/stats')); } catch (e) { toast(e.message, 'error'); return; }
  const sys = data.system;
  el.innerHTML = `
  <div class="fade-in" style="max-width:1000px;margin:0 auto">
    <div class="stat-grid">
      <div class="glass stat-card"><div class="s-val">${data.stats.users}</div><div class="s-label">Benutzer</div></div>
      <div class="glass stat-card"><div class="s-val">${data.stats.chats}</div><div class="s-label">Chats</div></div>
      <div class="glass stat-card"><div class="s-val">${data.stats.messages}</div><div class="s-label">Nachrichten</div></div>
      <div class="glass stat-card"><div class="s-val">${data.stats.images}</div><div class="s-label">Bilder</div></div>
    </div>
    <div class="glass card" style="margin-bottom:16px">
      <h2 class="section-title">🖥 Systemstatus</h2>
      <div class="hint">Node ${esc(sys.node)} · Laufzeit ${Math.floor(sys.uptime / 60)} min · RAM ${sys.memory_mb} MB</div>
      <div class="hint">KI-API: ${esc(sys.ai_base_url)} · API-Schlüssel: ${sys.api_key_configured ? '<span class="badge green">konfiguriert</span>' : '<span class="badge gray">nicht gesetzt (kostenloser Standard aktiv)</span>'}</div>
    </div>
    <div class="glass card" style="margin-bottom:16px;overflow-x:auto">
      <h2 class="section-title">👥 Benutzerverwaltung</h2>
      <table class="table"><thead><tr><th>ID</th><th>Benutzer</th><th>E-Mail</th><th>Rolle</th><th>Seit</th><th></th></tr></thead>
      <tbody>${data.users.map((u) => `<tr>
        <td>${u.id}</td><td>${esc(u.username)}</td><td class="hint">${esc(u.email)}</td>
        <td><span class="badge ${u.role === 'admin' ? 'red' : 'purple'}">${u.role}</span></td>
        <td class="hint">${timeAgo(u.created_at)}</td>
        <td style="white-space:nowrap">
          <button class="icon-btn" data-u="${u.id}" data-a="role" title="Rolle wechseln">🛡</button>
          <button class="icon-btn" data-u="${u.id}" data-a="del" title="Löschen">🗑</button>
        </td></tr>`).join('')}</tbody></table>
    </div>
    <div class="glass card" style="margin-bottom:16px">
      <h2 class="section-title">📊 Nutzung (7 Tage)</h2>
      ${data.usage.length ? data.usage.map((u) => `<div class="hint" style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--border-soft)"><span>${esc(u.kind)}</span><b>${u.c}</b></div>`).join('') : '<div class="hint">Noch keine Nutzungsdaten.</div>'}
    </div>
    <div class="glass card">
      <h2 class="section-title">🧨 Fehlerprotokoll</h2>
      ${data.errors.length ? data.errors.map((l) => `<div class="log-line ${esc(l.level)}">[${esc(l.created_at)}] ${esc(l.level).toUpperCase()}: ${esc(l.message)}</div>`).join('') : '<div class="hint">Keine Fehler. 🎉</div>'}
    </div>
  </div>`;
  el.querySelectorAll('[data-u]').forEach((b) => b.onclick = async () => {
    const id = b.dataset.u; const a = b.dataset.a;
    try {
      if (a === 'role') {
        const role = confirm('OK = Admin, Abbrechen = Benutzer') ? 'admin' : 'user';
        await api(`/admin/users/${id}/role`, { method: 'PATCH', body: { role } });
        toast('Rolle geändert', 'ok'); renderAdmin(el);
      } else if (a === 'del') {
        if (!confirm('Benutzer wirklich löschen?')) return;
        await api(`/admin/users/${id}`, { method: 'DELETE' });
        toast('Benutzer gelöscht', 'ok'); renderAdmin(el);
      }
    } catch (e) { toast(e.message, 'error'); }
  });
}
