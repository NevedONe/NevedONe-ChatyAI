import { api } from '../api.js';
import { state, toast, esc } from '../ui.js';
import { navigate, logoSVG } from '../app.js';

export function renderAuth(el, params, mode = 'login') {
  const isRegister = mode === 'register';
  const minYear = new Date().getFullYear() - 13;
  el.innerHTML = `
  <div class="auth-wrap">
    <div class="glass auth-card">
      <div class="auth-logo">${logoSVG(46)}</div>
      <div class="auth-title">Chaty<span class="grad">AI</span></div>
      <div class="auth-claim">Deine KI. Deine Welt.</div>
      <form class="auth-form" id="auth-form" novalidate>
        ${isRegister ? `
        <div class="field"><label for="f-username">Benutzername</label>
          <input id="f-username" type="text" autocomplete="username" placeholder="z. B. NeonGamer" required minlength="3" maxlength="24"></div>` : ''}
        <div class="field"><label for="f-email">E-Mail</label>
          <input id="f-email" type="email" autocomplete="email" placeholder="du@beispiel.de" required></div>
        <div class="field"><label for="f-password">Passwort${isRegister ? ' (min. 8 Zeichen)' : ''}</label>
          <input id="f-password" type="password" autocomplete="${isRegister ? 'new-password' : 'current-password'}" placeholder="••••••••" required minlength="${isRegister ? 8 : 4}"></div>
        ${isRegister ? `
        <div class="field"><label for="f-year">Geburtsjahr (ChatyAI ist ab 13)</label>
          <div class="age-box"><input id="f-year" type="number" min="${minYear - 100}" max="${minYear}" placeholder="${minYear}" required><span class="hint">Mindestens ${minYear}</span></div></div>` : ''}
        <button class="btn btn-primary" type="submit" id="auth-submit">${isRegister ? 'Konto erstellen' : 'Anmelden'}</button>
      </form>
      <div class="auth-alt">
        ${isRegister
          ? `Schon ein Konto? <a data-go="#/login">Anmelden</a>`
          : `Neu bei ChatyAI? <a data-go="#/register">Konto erstellen</a>`}
        <br><a data-go="#/forgot">Passwort vergessen?</a>
      </div>
    </div>
  </div>`;
  el.querySelectorAll('[data-go]').forEach((a) => a.onclick = () => navigate(a.dataset.go));
  document.getElementById('auth-form').onsubmit = async (e) => {
    e.preventDefault();
    const btn = document.getElementById('auth-submit');
    btn.disabled = true; btn.textContent = 'Bitte warten…';
    try {
      if (isRegister) {
        await api('/auth/register', {
          method: 'POST',
          body: {
            username: document.getElementById('f-username').value,
            email: document.getElementById('f-email').value,
            password: document.getElementById('f-password').value,
            birth_year: document.getElementById('f-year').value,
          },
        });
        toast('Willkommen bei ChatyAI! 🎉', 'ok');
      } else {
        await api('/auth/login', {
          method: 'POST',
          body: { email: document.getElementById('f-email').value, password: document.getElementById('f-password').value },
        });
        toast('Erfolgreich angemeldet', 'ok');
      }
      state.user = null;
      navigate('#/dashboard');
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    } catch (err) {
      toast(err.message, 'error', 5000);
      btn.disabled = false; btn.textContent = isRegister ? 'Konto erstellen' : 'Anmelden';
    }
  };
}

export function renderForgot(el) {
  el.innerHTML = `
  <div class="auth-wrap"><div class="glass auth-card">
    <div class="auth-logo">${logoSVG(46)}</div>
    <div class="auth-title">Passwort <span class="grad">vergessen</span></div>
    <div class="auth-claim">Wir erstellen dir einen Wiederherstellungscode</div>
    <form class="auth-form" id="forgot-form">
      <div class="field"><label for="f-email">E-Mail</label><input id="f-email" type="email" required placeholder="du@beispiel.de"></div>
      <button class="btn btn-primary" type="submit">Code erstellen</button>
      <div class="hint" id="forgot-result"></div>
    </form>
    <div class="auth-alt"><a data-go="#/login">Zurück zur Anmeldung</a></div>
  </div></div>`;
  el.querySelector('[data-go]').onclick = () => navigate('#/login');
  document.getElementById('forgot-form').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const r = await api('/auth/forgot', { method: 'POST', body: { email: document.getElementById('f-email').value } });
      const out = document.getElementById('forgot-result');
      out.innerHTML = `${esc(r.message)}${r.reset_token ? `<br><br>Dein Code:<br><code style="user-select:all;font-size:12px;word-break:break-all">${esc(r.reset_token)}</code><br><br><a data-go="#/reset">Weiter zur Passwort-Zurücksetzung →</a>` : ''}`;
      out.querySelectorAll('[data-go]').forEach((a) => a.onclick = () => navigate(a.dataset.go));
      toast('Wiederherstellungscode erstellt', 'ok');
    } catch (err) { toast(err.message, 'error'); }
  };
}

export function renderReset(el) {
  el.innerHTML = `
  <div class="auth-wrap"><div class="glass auth-card">
    <div class="auth-logo">${logoSVG(46)}</div>
    <div class="auth-title">Passwort <span class="grad">zurücksetzen</span></div>
    <form class="auth-form" id="reset-form">
      <div class="field"><label for="f-token">Wiederherstellungscode</label><input id="f-token" required placeholder="Code aus der Anfrage"></div>
      <div class="field"><label for="f-pass">Neues Passwort (min. 8 Zeichen)</label><input id="f-pass" type="password" minlength="8" required></div>
      <button class="btn btn-primary" type="submit">Passwort speichern</button>
    </form>
    <div class="auth-alt"><a data-go="#/login">Zurück zur Anmeldung</a></div>
  </div></div>`;
  el.querySelector('[data-go]').onclick = () => navigate('#/login');
  document.getElementById('reset-form').onsubmit = async (e) => {
    e.preventDefault();
    try {
      await api('/auth/reset', { method: 'POST', body: { token: document.getElementById('f-token').value, password: document.getElementById('f-pass').value } });
      toast('Passwort gespeichert – jetzt anmelden', 'ok');
      navigate('#/login');
    } catch (err) { toast(err.message, 'error'); }
  };
}
