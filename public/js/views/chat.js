import { api, uploadFiles } from '../api.js';
import { state, toast, esc, renderMarkdown, copyText, TOOL_LABELS } from '../ui.js';
import { navigate } from '../app.js';

const TOOLS = [
  { id: 'chat', label: 'Normaler Chat', ico: '💬', desc: 'Standard-Konversation' },
  { id: 'research', label: 'Internetrecherche', ico: '🌐', desc: 'Mit aktuellen Web-Quellen' },
  { id: 'summarize', label: 'Zusammenfassung', ico: '📝', desc: 'Texte zusammenfassen' },
  { id: 'translate', label: 'Übersetzung', ico: '🌍', desc: 'In andere Sprachen übersetzen' },
  { id: 'improve', label: 'Textverbesserung', ico: '✨', desc: 'Stil & Grammatik optimieren' },
  { id: 'math', label: 'Rechenwerkzeug', ico: '🧮', desc: 'Exakt rechnen' },
];

export async function mountChat(el, opts = {}) {
  const { chatId, tool = 'chat', suggestions = [], extraActions = '', hideToolMenu = false } = opts;
  let chat = null;
  let messages = [];
  let model = state.settings.default_model || '';
  let activeTool = tool;
  let attachments = [];
  let streaming = false;
  let aborter = null;

  el.innerHTML = `
  <div class="chat-shell">
    <div class="chat-head">
      <button class="btn btn-ghost btn-sm" id="new-chat" title="Neue Unterhaltung">＋ Neu</button>
      <input class="chat-title-input" id="chat-title" value="${esc(chat ? chat.title : 'Neue Unterhaltung')}" aria-label="Chat-Titel">
      <div class="model-select">
        <span style="font-size:12px;color:var(--text-dim)">Modell</span>
        <select id="model-select" aria-label="Modell auswählen"><option value="">Lade Modelle…</option></select>
      </div>
      ${hideToolMenu ? '' : `
      <div style="position:relative">
        <button class="tool-btn" id="tool-toggle" title="Werkzeuge">🧰</button>
        <div class="tool-menu" id="tool-menu" hidden>
          ${TOOLS.map((t) => `<div class="tm-item${t.id === activeTool ? ' on' : ''}" data-tool="${t.id}">${t.ico} ${t.label}<span style="margin-left:auto;font-size:11px">${t.id === activeTool ? '●' : ''}</span></div>`).join('')}
        </div>
      </div>`}
      <button class="btn btn-ghost btn-sm" id="export-chat" title="Chat exportieren (Markdown)">⬇︎</button>
      <button class="btn btn-ghost btn-sm btn-danger" id="delete-chat" title="Chat löschen">🗑</button>
      ${extraActions}
    </div>
    <div class="messages" id="messages"></div>
    <div class="composer-wrap">
      <div class="composer">
        <div class="att-preview" id="att-preview" hidden></div>
        <textarea id="composer-input" rows="1" placeholder="Schreibe eine Nachricht… (Enter senden, Shift+Enter neue Zeile)" aria-label="Nachricht eingeben"></textarea>
        <div class="composer-row">
          <button class="tool-btn" id="attach-btn" title="Dateien & Bilder anhängen" style="position:relative">📎<input type="file" id="file-input" multiple hidden accept=".pdf,.txt,.md,.csv,.docx,.xlsx,.xls,.json,.png,.jpg,.jpeg,.gif,.webp,.py,.js,.ts,.css,.html,.xml,.yml,.yaml,.log"></button>
          ${hideToolMenu ? '' : `<button class="tool-btn" id="web-btn" title="Internetrecherche für diese Nachricht">🌐</button>`}
          <button class="send-btn" id="send-btn" aria-label="Senden">➤</button>
        </div>
      </div>
    </div>
  </div>`;

  const messagesEl = el.querySelector('#messages');
  const input = el.querySelector('#composer-input');
  const sendBtn = el.querySelector('#send-btn');
  const modelSelect = el.querySelector('#model-select');

  const pending = sessionStorage.getItem('chatyai-pending');
  if (pending && !chatId) {
    sessionStorage.removeItem('chatyai-pending');
    setTimeout(() => send(pending), 400);
  }

  // --- Modelle ---
  async function loadModels() {
    if (!state.models.length) {
      try { state.models = (await api('/models')).models; } catch (e) { state.models = []; }
    }
    const list = state.models.map((m) => (typeof m === 'string' ? { id: m, vision: false } : m));
    modelSelect.innerHTML = list.length
      ? list.map((m) => `<option value="${esc(m.id)}">${esc(m.id)}${m.vision ? ' 👁' : ''}</option>`).join('')
      : '<option value="">Standard</option>';
    model = model || state.settings.default_model || (list[0] ? list[0].id : '');
    if (![...modelSelect.options].some((o) => o.value === model) && modelSelect.options.length) model = modelSelect.options[0].value;
    modelSelect.value = model;
  }
  modelSelect.onchange = () => { model = modelSelect.value; if (chat) saveMeta({ model }); };
  loadModels();

  // --- Verlauf laden ---
  if (chatId) {
    try {
      const r = await api(`/chats/${chatId}`);
      chat = r.chat; messages = r.messages.map(decor);
      model = chat.model || model;
      if (modelSelect.querySelector(`option[value="${CSS.escape(model)}"]`)) modelSelect.value = model;
      activeTool = chat.tool || activeTool;
      el.querySelector('#chat-title').value = chat.title;
      renderMessages();
    } catch (e) { toast(e.message, 'error'); }
  } else {
    renderEmpty();
  }

  function decor(m) { return { ...m, attachments: typeof m.attachments === 'string' ? JSON.parse(m.attachments || '[]') : (m.attachments || []) }; }

  function renderEmpty() {
    messagesEl.innerHTML = `
      <div class="empty-chat">
        <div class="ec-logo">⚡</div>
        <h2>Chaty<span class="grad">AI</span></h2>
        <p>Womit kann ich dir helfen?</p>
        ${suggestions.length ? `<div class="suggest-row">${suggestions.map((s) => `<button class="suggest">${esc(s)}</button>`).join('')}</div>` : ''}
      </div>`;
    messagesEl.querySelectorAll('.suggest').forEach((b) => b.onclick = () => { input.value = b.textContent; send(); });
  }

  function renderMessages() {
    messagesEl.innerHTML = messages.map((m, i) => messageHTML(m, i)).join('') || '';
    wireMessageActions();
    scrollBottom();
  }

  function messageHTML(m, i) {
    const isLastAssistant = m.role === 'assistant' && !messages.slice(i + 1).some((x) => x.role === 'assistant');
    const atts = (m.attachments || []).map((a) => a.kind === 'image' && a.data_url
      ? `<img class="att-img" src="${esc(a.data_url)}" alt="${esc(a.name)}">`
      : `<span class="att-chip">📄 ${esc(a.name)}</span>`).join('');
    return `
    <div class="msg ${m.role}" data-mid="${m.id || ''}">
      <div class="m-avatar">${m.role === 'user' ? (state.user.avatar ? `<img class="avatar" src="${esc(state.user.avatar)}">` : '🧑') : '⚡'}</div>
      <div class="m-body">
        ${atts}
        <div class="m-content">${m.role === 'assistant' ? renderMarkdown(m.content) : esc(m.content).replace(/\n/g, '<br>')}</div>
        ${m.role === 'assistant' ? `
        <div class="m-actions">
          <button class="icon-btn" data-act="copy" title="Kopieren">⧉</button>
          ${isLastAssistant ? `<button class="icon-btn" data-act="regen" title="Neu generieren">↻</button>` : ''}
          <button class="icon-btn${m.rating === 1 ? ' active' : ''}" data-act="up" title="Gut">👍</button>
          <button class="icon-btn${m.rating === -1 ? ' active' : ''}" data-act="down" title="Schlecht">👎</button>
        </div>` : ''}
      </div>
    </div>`;
  }

  function wireMessageActions() {
    messagesEl.querySelectorAll('.msg.assistant').forEach((node) => {
      const mid = parseInt(node.dataset.mid, 10);
      node.querySelectorAll('[data-act]').forEach((btn) => {
        btn.onclick = async () => {
          const act = btn.dataset.act;
          const m = messages.find((x) => x.id === mid);
          if (act === 'copy') copyText(m ? m.content : node.querySelector('.m-content').textContent);
          else if (act === 'up' || act === 'down') {
            if (!mid) return;
            const rating = act === 'up' ? 1 : -1;
            const next = m.rating === rating ? null : rating;
            try {
              await api(`/messages/${mid}/rating`, { method: 'POST', body: { rating: next } });
              m.rating = next; renderMessages();
            } catch (e) { toast(e.message, 'error'); }
          } else if (act === 'regen') {
            if (streaming) return;
            await regenerate();
          }
        };
      });
    });
  }

  function scrollBottom() { messagesEl.scrollTop = messagesEl.scrollHeight; }

  function autoGrow() { input.style.height = 'auto'; input.style.height = `${Math.min(input.scrollHeight, 180)}px`; }
  input.oninput = autoGrow;
  input.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } };

  el.querySelector('#new-chat').onclick = () => navigate(activeTool === 'chat' ? '#/chat' : `#/${activeTool}`);
  el.querySelector('#export-chat').onclick = () => {
    if (!chat) return toast('Erst eine Nachricht senden', 'info');
    window.open(`/api/chats/${chat.id}/export`, '_blank');
  };
  el.querySelector('#delete-chat').onclick = async () => {
    if (!chat) { navigate('#/dashboard'); return; }
    if (!confirm('Diesen Chat wirklich löschen?')) return;
    try { await api(`/chats/${chat.id}`, { method: 'DELETE' }); toast('Chat gelöscht', 'ok'); navigate('#/dashboard'); }
    catch (e) { toast(e.message, 'error'); }
  };
  const titleInput = el.querySelector('#chat-title');
  let titleTimer;
  titleInput.onchange = () => { if (chat) saveMeta({ title: titleInput.value }); };
  function saveMeta(patch) {
    clearTimeout(titleTimer);
    titleTimer = setTimeout(async () => {
      try { const r = await api(`/chats/${chat.id}`, { method: 'PATCH', body: patch }); chat = { ...chat, ...r.chat }; }
      catch (e) { toast(e.message, 'error'); }
    }, 500);
  }

  // --- Werkzeugmenü ---
  if (!hideToolMenu) {
    const toolToggle = el.querySelector('#tool-toggle');
    const toolMenu = el.querySelector('#tool-menu');
    toolToggle.onclick = (e) => { e.stopPropagation(); toolMenu.hidden = !toolMenu.hidden; };
    document.addEventListener('click', () => { toolMenu.hidden = true; }, { once: true });
    toolMenu.querySelectorAll('[data-tool]').forEach((item) => item.onclick = () => {
      activeTool = item.dataset.tool;
      toolMenu.querySelectorAll('.tm-item').forEach((x) => x.classList.toggle('on', x.dataset.tool === activeTool));
      toast(`Werkzeug: ${TOOLS.find((t) => t.id === activeTool).label}`, 'info', 1800);
    });
  }

  // --- Anhänge ---
  const webBtn = el.querySelector('#web-btn');
  let webForNext = false;
  if (webBtn) webBtn.onclick = () => {
    webForNext = !webForNext;
    webBtn.classList.toggle('active', webForNext);
    toast(webForNext ? 'Internetrecherche aktiv für die nächste Nachricht' : 'Recherche aus', 'info', 2000);
  };
  el.querySelector('#attach-btn').onclick = (e) => { if (e.target.tagName !== 'INPUT') el.querySelector('#file-input').click(); };
  el.querySelector('#file-input').onchange = async (e) => {
    const files = [...e.target.files];
    if (!files.length) return;
    toast('Lade Dateien hoch…', 'info', 1500);
    try {
      const atts = await uploadFiles(files);
      attachments.push(...atts);
      renderAttPreview();
      toast(`${atts.length} Datei(en) bereit`, 'ok');
    } catch (err) { toast(err.message, 'error'); }
    e.target.value = '';
  };
  function renderAttPreview() {
    const box = el.querySelector('#att-preview');
    box.hidden = !attachments.length;
    box.innerHTML = attachments.map((a, i) => `<span class="ap">${a.kind === 'image' ? '🖼' : '📄'} ${esc(a.name)}<span class="x" data-i="${i}">✕</span></span>`).join('');
    box.querySelectorAll('.x').forEach((x) => x.onclick = () => { attachments.splice(parseInt(x.dataset.i, 10), 1); renderAttPreview(); });
  }

  // --- Senden & Streaming ---
  async function send(text) {
    const content = (text !== undefined ? text : input.value).trim();
    if (!content && !attachments.length) return;
    if (streaming) return;
    input.value = ''; autoGrow();
    const atts = attachments.splice(0);
    renderAttPreview();

    let webResults = null; let mathResult = null;
    try {
      if (webForNext || activeTool === 'research') {
        webResults = await doWebSearch(content);
      }
      if (activeTool === 'math') {
        try { mathResult = (await api('/tools/math', { method: 'POST', body: { expression: content } })).result; }
        catch (e) { /* KI rechnet selbst */ }
      }
    } catch (e) { toast(e.message, 'error'); }

    const userMsg = { role: 'user', content, attachments: atts };
    messages.push(userMsg);
    if (!chat) { renderMessages(); } else { renderMessages(); }

    const holder = document.createElement('div');
    holder.className = 'msg assistant';
    holder.innerHTML = `<div class="m-avatar">⚡</div><div class="m-body"><div class="m-content"><span class="typing-dots"><span></span><span></span><span></span></span></div></div>`;
    messagesEl.appendChild(holder);
    scrollBottom();

    streaming = true;
    aborter = new AbortController();
    setSendState(true);
    const contentEl = holder.querySelector('.m-content');
    let acc = ''; let pending = false;
    const flush = () => {
      pending = false;
      contentEl.innerHTML = renderMarkdown(acc) + '<span class="typing-dots"><span></span><span></span><span></span></span>';
      scrollBottom();
    };

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        signal: aborter.signal,
        body: JSON.stringify({
          chat_id: chat ? chat.id : null,
          message: content || '(Anhang senden)',
          model, tool: activeTool, attachments: atts,
          web_results: webResults || undefined,
          math_result: mathResult !== null ? mathResult : undefined,
        }),
      });
      if (!res.ok || !res.body) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Fehler ${res.status}`);
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = '';
      let chatIdFromStream = chat ? chat.id : null;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split('\n');
        buf = lines.pop();
        for (const line of lines) {
          const t = line.trim();
          if (!t.startsWith('data:')) continue;
          let evt;
          try { evt = JSON.parse(t.slice(5)); } catch (e) { continue; }
          if (evt.t === 'chat') { chatIdFromStream = evt.id; }
          else if (evt.t === 'delta') { acc += evt.v; if (!pending) { pending = true; requestAnimationFrame(flush); } }
          else if (evt.t === 'error') { toast(evt.v, 'error', 6000); }
          else if (evt.t === 'done') {
            if (!chat && chatIdFromStream) {
              chat = { id: chatIdFromStream, title: content.slice(0, 60), tool: activeTool, model };
              const r = await api(`/chats/${chat.id}`).catch(() => null);
              if (r) { chat = r.chat; el.querySelector('#chat-title').value = r.chat.title; }
              history.replaceState(null, '', `#/chat/${chat.id}`);
            }
          }
        }
      }
      contentEl.innerHTML = renderMarkdown(acc || '_(Keine Antwort erhalten)_');
      messages.push({ role: 'assistant', content: acc, id: Date.now(), rating: null, attachments: [] });
      // Nachricht mit echter ID laden (für Bewertung)
      if (chat) {
        const r = await api(`/chats/${chat.id}`).catch(() => null);
        if (r) { messages = r.messages.map(decor); renderMessages(); }
      }
    } catch (e) {
      if (e.name === 'AbortError') {
        contentEl.innerHTML = renderMarkdown(acc + '\n\n*⏹ Generation gestoppt.*');
        messages.push({ role: 'assistant', content: acc + '\n\n*⏹ Generation gestoppt.*', id: null, rating: null, attachments: [] });
        toast('Generation gestoppt', 'info');
      } else {
        contentEl.innerHTML = `<p style="color:#fca5a5">⚠ ${esc(e.message)}</p>`;
        toast(e.message, 'error', 6000);
      }
    } finally {
      streaming = false; aborter = null; setSendState(false); scrollBottom();
    }
  }

  async function doWebSearch(q) {
    toast('🔍 Recherchiere im Web…', 'info', 2500);
    const r = await api('/tools/search', { method: 'POST', body: { query: q } });
    if (r.note) { toast(r.note, 'info', 4000); return null; }
    toast(`${r.results.length} Quellen gefunden`, 'ok');
    return r.results;
  }

  async function regenerate() {
    if (!chat || streaming) return;
    messages = messages.filter((m, i) => !(m.role === 'assistant' && i === messages.length - 1));
    renderMessages();
    const holder = document.createElement('div');
    holder.className = 'msg assistant';
    holder.innerHTML = `<div class="m-avatar">⚡</div><div class="m-body"><div class="m-content"><span class="typing-dots"><span></span><span></span><span></span></span></div></div>`;
    messagesEl.appendChild(holder);
    scrollBottom();
    streaming = true; setSendState(true);
    aborter = new AbortController();
    const contentEl = holder.querySelector('.m-content');
    let acc = '';
    try {
      const res = await fetch('/api/regenerate', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin', signal: aborter.signal,
        body: JSON.stringify({ chat_id: chat.id, model }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Fehler');
      const reader = res.body.getReader(); const dec = new TextDecoder();
      let buf = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split('\n'); buf = lines.pop();
        for (const line of lines) {
          const t = line.trim();
          if (!t.startsWith('data:')) continue;
          let evt; try { evt = JSON.parse(t.slice(5)); } catch (e) { continue; }
          if (evt.t === 'delta') acc += evt.v;
          if (evt.t === 'error') toast(evt.v, 'error', 6000);
        }
        contentEl.innerHTML = renderMarkdown(acc);
      }
    } catch (e) {
      if (e.name !== 'AbortError') toast(e.message, 'error');
    } finally {
      streaming = false; aborter = null; setSendState(false);
      if (chat) {
        const r = await api(`/chats/${chat.id}`).catch(() => null);
        if (r) { messages = r.messages.map(decor); renderMessages(); }
      }
    }
  }

  function setSendState(isStreaming) {
    sendBtn.classList.toggle('stop', isStreaming);
    sendBtn.textContent = isStreaming ? '⏹' : '➤';
    sendBtn.setAttribute('aria-label', isStreaming ? 'Stoppen' : 'Senden');
  }
  sendBtn.onclick = () => {
    if (streaming && aborter) { aborter.abort(); return; }
    send();
  };
}

export async function renderChat(el, params) {
  await mountChat(el, {
    chatId: params.id ? parseInt(params.id, 10) : null,
    suggestions: ['Erkläre mir Quantencomputer einfach', 'Schreibe ein Gedicht über Gaming', 'Hilf mir, Python zu lernen', 'Plane meinen Tag'],
  });
}
