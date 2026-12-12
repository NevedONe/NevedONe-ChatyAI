import { api } from '../api.js';
import { state, toast, esc } from '../ui.js';
import { navigate, crownSVG } from '../app.js';

function socialNote(name) {
  toast(`${name}-Anmeldung kommt bald – nutze E-Mail & Passwort.`, 'info', 4000);
}

export function renderAuth(el, params, mode = 'login') {
  const isRegister = mode === 'register';
  const minYear = new Date().getFullYear() - 13;
  el.innerHTML = `
  <div class="auth-bg"></div>
  <div class="auth-wrap">
    <div class="auth-hero">
      ${crownSVG(84)}
      <h1>Chaty<span style="background:linear-gradient(135deg,#a855f7,#e879f9);-webkit-background-clip:text;background-clip:text;color:transparent">AI</span></h1>
      <div class="claim">Deine KI. Deine Welt.</div>
      <div class="welcome">Willkommen bei ChatyAI!</div>
      <div class="welcome-sub">${isRegister ? 'Erstelle dein Konto – kostenlos, ab 13 Jahren.' : 'Deine persönliche KI – immer für dich da.'}</div>
      <div class="auth-hero-actions">
        ${isRegister
          ? `<button class="btn" data-go="#/login">👤 Anmelden</button>`
          : `<button class="btn btn-submit" style="padding:11px 22px" data-go="#/register">＋ Registrieren</button>`}
      </div>
    </div>
    <div class="auth-card">
      <form class="auth-form" id="auth-form" novalidate>
        ${isRegister ? `
        <div class="field"><label for="f-username">Benutzername</label>
          <div class="input-ico"><span class="ico">👤</span>
          <input id="f-username" type="text" autocomplete="username" placeholder="z. B. NeonGamer" required minlength="3" maxlength="24"></div></div>` : ''}
        <div class="field"><label for="f-email">E-Mail-Adresse</label>
          <div class="input-ico"><span class="ico">✉️</span>
          <input id="f-email" type="email" autocomplete="email" placeholder="du@beispiel.de" required></div></div>
        <div class="field"><label for="f-password">Passwort${isRegister ? ' (min. 8 Zeichen)' : ''}</label>
          <div class="input-ico"><span class="ico">🔒</span>
          <input id="f-password" type="password" autocomplete="${isRegister ? 'new-password' : 'current-password'}" placeholder="••••••••" required minlength="${isRegister ? 8 : 4}"></div></div>
        ${isRegister ? `
        <div class="field"><label for="f-year">Geburtsjahr (ChatyAI ist ab 13)</label>
          <div class="age-box"><input id="f-year" type="number" min="${minYear - 100}" max="${minYear}" placeholder="${minYear}" required><span class="hint">Mindestens ${minYear}</span></div></div>` : ''}
        <button class="btn-submit" type="submit" id="auth-submit">${isRegister ? 'Jetzt registrieren →' : 'Jetzt Anmelden →'}</button>
      </form>
      ${isRegister ? '' : `
      <div class="auth-divider">oder</div>
      <div class="social-row">
        <button class="social-btn" data-social="Google" title="Mit Google anmelden" aria-label="Google">G</button>
        <button class="social-btn" data-social="Discord" title="Mit Discord anmelden" aria-label="Discord">🎮</button>
        <button class="social-btn" data-social="Xbox" title="Mit Xbox anmelden" aria-label="Xbox">🎯</button>
      </div>`}
      <div class="auth-alt">
        ${isRegister ? 'Schon ein Konto? <a data-go="#/login">Anmelden</a>' : 'Noch kein Konto? <a data-go="#/register">Jetzt registrieren</a>'}
        <br><a data-go="#/forgot">Passwort vergessen?</a>
      </div>
    </div>
  </div>`;
  el.querySelectorAll('[data-go]').forEach((a) => a.onclick = () => navigate(a.dataset.go));
  el.querySelectorAll('[data-social]').forEach((b) => b.onclick = () => socialNote(b.dataset.social));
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
      btn.disabled = false; btn.textContent = isRegister ? 'Jetzt registrieren →' : 'Jetzt Anmelden →';
    }
  };
}

export function renderForgot(el) {
  el.innerHTML = `
  <div class="auth-bg"></div>
  <div class="auth-wrap"><div class="auth-card">
    <div class="auth-hero" style="margin-bottom:14px">${crownSVG(56)}
      <div class="welcome">Passwort vergessen?</div>
      <div class="welcome-sub">Wir erstellen dir einen Wiederherstellungscode</div>
    </div>
    <form class="auth-form" id="forgot-form">
      <div class="field"><label for="f-email">E-Mail</label>
        <div class="input-ico"><span class="ico">✉️</span><input id="f-email" type="email" required placeholder="du@beispiel.de"></div></div>
      <button class="btn-submit" type="submit">Code erstellen →</button>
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
  <div class="auth-bg"></div>
  <div class="auth-wrap"><div class="auth-card">
    <div class="auth-hero" style="margin-bottom:14px">${crownSVG(56)}
      <div class="welcome">Passwort zurücksetzen</div>
    </div>
    <form class="auth-form" id="reset-form">
      <div class="field"><label for="f-token">Wiederherstellungscode</label><input id="f-token" required placeholder="Code aus der Anfrage"></div>
      <div class="field"><label for="f-pass">Neues Passwort (min. 8 Zeichen)</label><input id="f-pass" type="password" minlength="8" required></div>
      <button class="btn-submit" type="submit">Passwort speichern →</button>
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
