import { api } from '../api.js';
import { state, toast, esc } from '../ui.js';
import { navigate } from '../app.js';

const SIZES = [
  { id: '1024x1024', label: 'Quadrat (1024×1024)' },
  { id: '1024x1792', label: 'Hochformat (1024×1792)' },
  { id: '1792x1024', label: 'Querformat (1792×1024)' },
  { id: '768x768', label: 'Klein (768×768)' },
];

export async function renderImages(el) {
  el.innerHTML = `
  <div style="max-width:1000px;margin:0 auto" class="fade-in">
    <div class="glass card" style="margin-bottom:20px">
      <h2 class="section-title">🎨 Bildgenerierung</h2>
      <form id="img-form" style="display:flex;gap:10px;flex-wrap:wrap">
        <input id="img-prompt" placeholder="Beschreibe dein Bild, z. B. „neon cyberdrache über futurstadt“" style="flex:1;min-width:240px" required maxlength="1000">
        <select id="img-size" style="width:auto">${SIZES.map((s) => `<option value="${s.id}">${s.label}</option>`).join('')}</select>
        <button class="btn btn-primary" type="submit" id="img-btn">Generieren</button>
      </form>
      <div class="hint" style="margin-top:8px">Kostenlos über die integrierte Bild-API · Bilder werden in deiner Historie gespeichert</div>
    </div>
    <h2 class="section-title">🖼 Deine Bildhistorie</h2>
    <div class="img-grid" id="img-grid"></div>
  </div>`;
  const grid = document.getElementById('img-grid');
  let seedCounter = Date.now();

  async function loadHistory() {
    try {
      const { images } = await api('/images/history');
      grid.innerHTML = images.length ? images.map((im) => imgCard(im)).join('')
        : `<div class="glass card" style="grid-column:1/-1;color:var(--text-dim)">Noch keine Bilder – generiere dein erstes!</div>`;
      wireCards();
    } catch (e) { toast(e.message, 'error'); }
  }
  function imgCard(im) {
    return `<div class="img-card" data-id="${im.id}">
      <img src="${esc(im.url)}" alt="${esc(im.prompt)}" loading="lazy" data-full="${esc(im.url)}">
      <div class="ic-meta"><div class="ic-prompt">${esc(im.prompt)}</div>${esc(im.size)} · ${new Date(im.created_at.replace(' ', 'T') + 'Z').toLocaleDateString('de-DE')}</div>
      <div class="ic-actions">
        <button class="btn btn-sm" data-act="download">⬇︎ Speichern</button>
        <button class="btn btn-sm" data-act="regen">↻ Neu</button>
        <button class="btn btn-sm btn-danger" data-act="del">🗑</button>
      </div>
    </div>`;
  }
  function wireCards() {
    grid.querySelectorAll('.img-card').forEach((card) => {
      const id = parseInt(card.dataset.id, 10);
      card.querySelector('img').onclick = () => {
        const src = card.querySelector('img').dataset.full;
        const back = document.createElement('div');
        back.className = 'modal-backdrop';
        back.innerHTML = `<img src="${esc(src)}" style="max-width:94vw;max-height:92vh;border-radius:14px" alt="">`;
        back.onclick = () => back.remove();
        document.body.appendChild(back);
      };
      card.querySelectorAll('[data-act]').forEach((b) => b.onclick = async () => {
        const act = b.dataset.act;
        if (act === 'download') {
          const a = document.createElement('a');
          a.href = card.querySelector('img').src; a.download = `chatyai-${id}.jpg`; a.click();
        } else if (act === 'regen') {
          const prompt = card.querySelector('.ic-prompt').textContent;
          document.getElementById('img-prompt').value = prompt;
          generate();
        } else if (act === 'del') {
          if (!confirm('Bild löschen?')) return;
          try { await api(`/images/${id}`, { method: 'DELETE' }); card.remove(); toast('Bild gelöscht', 'ok'); }
          catch (e) { toast(e.message, 'error'); }
        }
      });
    });
  }
  async function generate() {
    const prompt = document.getElementById('img-prompt').value.trim();
    if (!prompt) return;
    const size = document.getElementById('img-size').value;
    const btn = document.getElementById('img-btn');
    btn.disabled = true; btn.textContent = 'Generiere…';
    try {
      const r = await api('/images/generate', { method: 'POST', body: { prompt, size } });
      grid.insertAdjacentHTML('afterbegin', imgCard(r.image));
      wireCards();
      toast('Bild generiert ✨', 'ok');
    } catch (e) { toast(e.message, 'error', 6000); }
    btn.disabled = false; btn.textContent = 'Generieren';
  }
  document.getElementById('img-form').onsubmit = (e) => { e.preventDefault(); generate(); };
  await loadHistory();
}

export async function renderVoice(el) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const synth = window.speechSynthesis;
  let listening = false;
  let recognition = null;
  let speaking = false;
  let paused = false;

  el.innerHTML = `
  <div class="voice-stage fade-in">
    <div class="mic-orb" id="mic-orb" role="button" tabindex="0" aria-label="Mikrofon starten">🎙️</div>
    <div class="wave" id="wave">${'<span></span>'.repeat(7)}</div>
    <div class="voice-status" id="voice-status">${SR ? 'Tippe auf das Mikrofon und sprich Deutsch.' : 'Spracheingabe wird von diesem Browser nicht unterstützt (Tipp: Chrome oder Edge).'}</div>
    <div style="display:flex;gap:10px">
      <button class="btn" id="voice-pause" hidden>⏸ Pausieren</button>
      <button class="btn" id="voice-stop" hidden>⏹ Stoppen</button>
      <button class="btn btn-ghost" id="voice-clear">🧹 Verlauf leeren</button>
    </div>
    <div class="voice-log" id="voice-log"></div>
    <div class="hint">🎙️ Mikrofonzugriff wird nur auf deine Anfrage aktiviert. Sprachausgabe über den Browser (Deutsch).</div>
  </div>`;

  const orb = document.getElementById('mic-orb');
  const wave = document.getElementById('wave');
  const status = document.getElementById('voice-status');
  const log = document.getElementById('voice-log');
  const pauseBtn = document.getElementById('voice-pause');
  const stopBtn = document.getElementById('voice-stop');

  function addLog(role, text) {
    const div = document.createElement('div');
    div.className = `msg ${role}`;
    div.innerHTML = `<div class="m-avatar">${role === 'user' ? '🧑' : '⚡'}</div><div class="m-body"><div class="m-content">${esc(text)}</div></div>`;
    log.appendChild(div);
    log.scrollTop = log.scrollHeight;
    return div.querySelector('.m-content');
  }

  function speak(text) {
    if (!state.settings.voice_enabled && state.settings.voice_enabled === false) { /* Nutzer hat TTS aus */ }
    if (!synth) return;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text.slice(0, 1200));
    u.lang = 'de-DE';
    u.rate = parseFloat(state.settings.voice_rate) || 1;
    const de = synth.getVoices().find((v) => v.lang.startsWith('de'));
    if (de) u.voice = de;
    u.onstart = () => { speaking = true; paused = false; wave.classList.add('active'); pauseBtn.hidden = false; stopBtn.hidden = false; status.textContent = '🔊 ChatyAI spricht…'; };
    u.onend = () => { speaking = false; wave.classList.remove('active'); pauseBtn.hidden = true; stopBtn.hidden = true; status.textContent = listening ? '🎙️ Hört zu…' : 'Bereit.'; };
    u.onerror = () => { speaking = false; wave.classList.remove('active'); };
    synth.speak(u);
  }
  pauseBtn.onclick = () => {
    if (!synth) return;
    if (paused) { synth.resume(); paused = false; pauseBtn.textContent = '⏸ Pausieren'; status.textContent = '🔊 ChatyAI spricht…'; }
    else { synth.pause(); paused = true; pauseBtn.textContent = '▶︎ Weiter'; status.textContent = '⏸ Pausiert'; }
  };
  stopBtn.onclick = () => { if (synth) { synth.cancel(); speaking = false; wave.classList.remove('active'); pauseBtn.hidden = true; stopBtn.hidden = true; status.textContent = 'Bereit.'; } };
  document.getElementById('voice-clear').onclick = () => { log.innerHTML = ''; };

  async function ask(text) {
    addLog('user', text);
    const cEl = addLog('assistant', '…');
    try {
      const res = await fetch('/api/chat', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin',
        body: JSON.stringify({ message: text, tool: 'chat', model: state.settings.default_model || undefined }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Fehler');
      const reader = res.body.getReader(); const dec = new TextDecoder();
      let buf = ''; let acc = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split('\n'); buf = lines.pop();
        for (const line of lines) {
          const t = line.trim();
          if (!t.startsWith('data:')) continue;
          try {
            const evt = JSON.parse(t.slice(5));
            if (evt.t === 'delta') acc += evt.v;
          } catch (e) {}
        }
        cEl.textContent = acc.slice(0, 400) || '…';
      }
      const plain = acc.replace(/[#*`_>|\[\]()-]/g, '').replace(/\s+/g, ' ').trim();
      speak(plain || 'Ich habe keine Antwort erhalten.');
    } catch (e) {
      addLog('assistant', `⚠ ${e.message}`);
      toast(e.message, 'error');
    }
  }

  function toggleMic() {
    if (listening) { recognition && recognition.stop(); return; }
    if (!SR) { toast('Spracheingabe wird nicht unterstützt – nutze z. B. Chrome.', 'error'); return; }
    navigator.permissions?.query({ name: 'microphone' }).then((p) => {
      if (p.state === 'denied') toast('Mikrofon-Zugriff ist blockiert – bitte in den Browser-Einstellungen erlauben.', 'error', 6000);
    }).catch(() => {});
    recognition = new SR();
    recognition.lang = 'de-DE';
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.onstart = () => { listening = true; orb.classList.add('listening'); wave.classList.add('active'); status.textContent = '🎙️ Hört zu… (sag etwas)'; };
    recognition.onresult = (e) => {
      const text = e.results[0][0].transcript;
      status.textContent = `Du: ${text}`;
      addLog('user', text);
      ask(text);
    };
    recognition.onerror = (e) => {
      if (e.error === 'not-allowed') toast('Mikrofon-Zugriff verweigert.', 'error');
      status.textContent = 'Bereit.';
    };
    recognition.onend = () => { listening = false; orb.classList.remove('listening'); if (!speaking) wave.classList.remove('active'); };
    recognition.start();
  }
  orb.onclick = toggleMic;
  orb.onkeydown = (e) => { if (e.key === 'Enter') toggleMic(); };
}
