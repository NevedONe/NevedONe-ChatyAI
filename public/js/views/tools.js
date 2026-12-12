import { mountChat } from './chat.js';
import { api } from '../api.js';
import { state, toast, esc, renderMarkdown } from '../ui.js';
import { navigate } from '../app.js';

const CODING_GAMES = ['Fortnite', 'Minecraft', 'Roblox', 'Rocket League', 'Brawl Stars', 'Neverness to Everness'];

const GAME_KB = {
  Fortnite: 'Battle-Royale-Shooter von Epic Games. Kernmechaniken: Bauen (Wände/Rampen), Loot-Tiers, Storm-Zonen. Aktuell beliebt: Zero Build, Rangliste, Kollaboration-Events.',
  Minecraft: 'Sandbox-Survival von Mojang. Kernmechaniken: Crafting, Redstone, Enchanting, Nether/End. Versionstypen: Java & Bedrock.',
  Roblox: 'Spiele-Plattform mit Millionen User-Spielen. Beliebte Titel: Adopt Me!, Brookhaven, Blox Fruits. Robux als Währung.',
  'Rocket League': 'Fußball mit Autos von Psyonix. Kernmechaniken: Boost-Management, Aerials, Flicks, Rotation im Team. Modi: 1v1 bis 3v3.',
  'Brawl Stars': 'Mobile MOBA/Shooter von Supercell. Brawler-Klassen, Gadgets, Star Powers, Modi wie Gem Grab & Showdown.',
  'Neverness to Everness': 'Open-World-Action-RPG (Anime-Stil) mit urbaner Atmosphäre, Kampf-Kombos und Gacha-Elementen.',
};

export async function renderCoding(el) {
  el.innerHTML = `
  <div class="chat-shell">
    <div class="chat-head" style="gap:14px">
      <div style="display:flex;gap:6px;flex-wrap:wrap" id="code-mode">
        ${['Erklären', 'Fehler finden', 'Optimieren'].map((m, i) => `<button class="btn btn-sm${i === 0 ? ' btn-primary' : ''}" data-mode="${m}">${m}</button>`).join('')}
      </div>
      <span class="hint">HTML · CSS · JavaScript · Python</span>
    </div>
    <div id="coding-chat" style="flex:1;display:flex;flex-direction:column;min-height:0"></div>
  </div>`;
  const modes = ['Erklären', 'Fehler finden', 'Optimieren'];
  let mode = modes[0];
  el.querySelectorAll('[data-mode]').forEach((b) => b.onclick = () => {
    mode = b.dataset.mode;
    el.querySelectorAll('[data-mode]').forEach((x) => x.classList.toggle('btn-primary', x === b));
  });
  const chatEl = el.querySelector('#coding-chat');
  const origMount = mountChat;
  await origMount(chatEl, {
    tool: 'coding',
    suggestions: ['Schreibe eine HTML-Seite mit Neon-Design', 'Was macht dieser Python-Code?', 'Baue einen JS-Taschenrechner', 'Erkläre CSS Flexbox'],
  });
}

export async function renderGaming(el) {
  let game = CODING_GAMES[0];
  el.innerHTML = `
  <div class="chat-shell">
    <div class="chat-head">
      <select id="game-select" style="width:auto" aria-label="Spiel wählen">
        ${CODING_GAMES.map((g) => `<option>${g}</option>`).join('')}
      </select>
      <span class="hint">Tipps · Strategien · Mechaniken · News per Recherche</span>
    </div>
    <div id="gaming-chat" style="flex:1;display:flex;flex-direction:column;min-height:0"></div>
  </div>`;
  const select = el.querySelector('#game-select');
  const suggestionsFor = (g) => [
    `Die 5 wichtigsten Tipps für ${g}`,
    `Erkläre die Kernmechaniken von ${g}`,
    `Beste Strategie für Anfänger in ${g}`,
  ];
  await mountChat(el.querySelector('#gaming-chat'), {
    tool: 'gaming',
    suggestions: suggestionsFor(game),
  });
  select.onchange = () => {
    game = select.value;
    const kb = GAME_KB[game] || '';
    toast(`Gaming-Modus: ${game}`, 'info');
    const input = el.querySelector('#composer-input');
    if (input) { input.focus(); }
    el.querySelectorAll('.suggest').forEach((b) => b.remove());
    const empty = el.querySelector('.empty-chat');
    if (empty) {
      empty.querySelector('p').textContent = `Gaming-Assistent für ${game}`;
      const row = document.createElement('div');
      row.className = 'suggest-row';
      row.innerHTML = suggestionsFor(game).map((s) => `<button class="suggest">${esc(s)}</button>`).join('');
      empty.appendChild(row);
      row.querySelectorAll('.suggest').forEach((b) => b.onclick = () => {
        const inp = el.querySelector('#composer-input');
        inp.value = b.textContent;
        inp.dispatchEvent(new Event('input'));
        el.querySelector('#send-btn').click();
      });
    }
  };
}

export async function renderResearch(el) {
  el.innerHTML = `
  <div style="max-width:860px;margin:0 auto" class="fade-in">
    <div class="glass card" style="margin-bottom:18px">
      <h2 class="section-title">🌐 Internetrecherche</h2>
      <form id="search-form" style="display:flex;gap:10px;flex-wrap:wrap">
        <input type="search" id="search-q" placeholder="Was möchtest du herausfinden?" required style="flex:1;min-width:220px">
        <button class="btn btn-primary" type="submit">Suchen</button>
      </form>
      <div class="hint" style="margin-top:8px">Ergebnisse werden live aus dem Web geholt und von der KI zusammengefasst. Quellen werden als Links angezeigt.</div>
    </div>
    <div id="search-out"></div>
  </div>`;
  document.getElementById('search-form').onsubmit = async (e) => {
    e.preventDefault();
    const q = document.getElementById('search-q').value.trim();
    if (!q) return;
    const out = document.getElementById('search-out');
    out.innerHTML = `<div class="glass card" style="text-align:center;color:var(--text-dim)">🔍 Suche im Web…</div>`;
    try {
      const r = await api('/tools/search', { method: 'POST', body: { query: q } });
      if (r.note && !r.results.length) {
        out.innerHTML = `<div class="glass card">${esc(r.note)}</div>`;
        return;
      }
      out.innerHTML = `
        ${r.summary ? `<div class="glass card" style="margin-bottom:16px"><h2 class="section-title">KI-Zusammenfassung</h2><div class="m-content">${renderMarkdown(r.summary)}</div></div>` : ''}
        <h2 class="section-title">Quellen (${r.results.length})</h2>
        <div class="recent-list">
          ${r.results.map((s, i) => `
          <a class="recent-item" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;color:inherit">
            <div class="r-ico">${i + 1}</div>
            <div style="flex:1;min-width:0">
              <div class="r-title">${esc(s.title)}</div>
              <div class="hint" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(s.url)}</div>
              ${s.snippet ? `<div class="hint" style="margin-top:4px;white-space:normal">${esc(s.snippet)}</div>` : ''}
            </div>
          </a>`).join('')}
        </div>
        <div class="hint" style="margin-top:12px">🕐 Aktuelle Ergebnisse aus dem Web · <a href="#/chat">Weiterdiskutieren in der KI →</a></div>`;
    } catch (err) {
      out.innerHTML = `<div class="glass card" style="color:#fca5a5">⚠ ${esc(err.message)}</div>`;
    }
  };
}

export async function renderFiles(el) {
  el.innerHTML = `
  <div style="max-width:860px;margin:0 auto" class="fade-in">
    <div class="glass card" style="margin-bottom:18px">
      <h2 class="section-title">📁 Datei-Assistent</h2>
      <p class="hint" style="margin-bottom:14px">PDF · TXT · DOCX · CSV · XLSX · Bilder (Vision) – bis 20 MB pro Datei</p>
      <div id="drop" class="glass card" style="border-style:dashed;text-align:center;cursor:pointer;padding:34px">
        <div style="font-size:34px;margin-bottom:8px">⬆︎</div>
        <div>Dateien hierher ziehen oder klicken zum Auswählen</div>
      </div>
      <input type="file" id="file-input" multiple hidden accept=".pdf,.txt,.md,.csv,.docx,.xlsx,.xls,.json,.png,.jpg,.jpeg,.gif,.webp">
      <div id="att-list" style="margin-top:12px"></div>
    </div>
    <div id="file-chat" style="display:none;flex-direction:column;gap:12px">
      <h2 class="section-title">💬 Fragen zu deinen Dateien</h2>
      <div id="file-msgs" class="glass card" style="min-height:120px;max-height:420px;overflow-y:auto"></div>
      <form id="file-q-form" style="display:flex;gap:10px">
        <input id="file-q" placeholder="Frage zu den Dokumenten…" style="flex:1">
        <button class="btn btn-primary" type="submit">Senden</button>
      </form>
    </div>
  </div>`;
  const drop = document.getElementById('drop');
  const fi = document.getElementById('file-input');
  let docs = [];
  drop.onclick = () => fi.click();
  drop.ondragover = (e) => { e.preventDefault(); drop.style.borderColor = 'var(--purple)'; };
  drop.ondragleave = () => { drop.style.borderColor = ''; };
  drop.ondrop = (e) => { e.preventDefault(); drop.style.borderColor = ''; handle(e.dataTransfer.files); };
  fi.onchange = () => handle(fi.files);
  const attList = document.getElementById('att-list');
  function renderDocs() {
    attList.innerHTML = docs.map((d, i) => `<span class="att-chip">${d.kind === 'image' ? '🖼' : '📄'} ${esc(d.name)} (${Math.round(d.size / 1024)} KB)<span class="x" data-i="${i}" style="color:var(--red);cursor:pointer;margin-left:6px">✕</span></span>`).join('');
    attList.querySelectorAll('.x').forEach((x) => x.onclick = () => { docs.splice(+x.dataset.i, 1); renderDocs(); });
    document.getElementById('file-chat').style.display = docs.length ? 'flex' : 'none';
  }
  async function handle(files) {
    if (!files || !files.length) return;
    toast('Lade hoch & extrahiere Text…', 'info');
    try {
      const fd = new FormData();
      for (const f of files) fd.append('files', f);
      const res = await fetch('/api/upload', { method: 'POST', body: fd, credentials: 'same-origin' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Upload fehlgeschlagen.');
      docs.push(...data.attachments);
      renderDocs();
      toast(`${data.attachments.length} Datei(en) analysiert`, 'ok');
    } catch (e) { toast(e.message, 'error'); }
    fi.value = '';
  }
  const msgs = document.getElementById('file-msgs');
  function addMsg(role, html) {
    const div = document.createElement('div');
    div.className = 'msg ' + role;
    div.innerHTML = `<div class="m-avatar">${role === 'user' ? '🧑' : '⚡'}</div><div class="m-body"><div class="m-content">${html}</div></div>`;
    msgs.appendChild(div);
    msgs.scrollTop = msgs.scrollHeight;
    return div.querySelector('.m-content');
  }
  document.getElementById('file-q-form').onsubmit = async (e) => {
    e.preventDefault();
    const q = document.getElementById('file-q').value.trim();
    if (!q || !docs.length) return;
    document.getElementById('file-q').value = '';
    addMsg('user', esc(q));
    const cEl = addMsg('assistant', '<span class="typing-dots"><span></span><span></span><span></span></span>');
    try {
      const ctx = docs.filter((d) => d.kind === 'text').map((d) => `--- Datei: ${d.name} ---\n${(d.content || '').slice(0, 12000)}`).join('\n\n');
      const imgs = docs.filter((d) => d.kind === 'image').filter((d) => d.data_url).map((d) => d.data_url);
      const r = await api('/tools/ask-docs', { method: 'POST', body: { question: q, context: ctx, images: imgs } });
      cEl.innerHTML = renderMarkdown(r.answer);
    } catch (err) {
      cEl.innerHTML = `<span style="color:#fca5a5">⚠ ${esc(err.message)}</span>`;
    }
  };
}
