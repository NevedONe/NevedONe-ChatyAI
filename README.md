# ⚡ ChatyAI – Ultimate Edition

> **Deine KI. Deine Welt.**

Vollständige KI-Webanwendung mit Frontend, Backend, Datenbank und echten Funktionen – Gaming-Futuristic-Design in Schwarz, Lila und Rot mit Neon-Highlights und Glassmorphism.

**Kostenlos nutzbar:** ChatyAI ist ab Registration sofort komplett funktionsfähig – ohne eigenen API-Schlüssel (integrierte kostenlose Standard-API mit Ratenlimit). **Nutzer ab 13 Jahren** (Altersprüfung bei der Registrierung).

---

## 🚀 Schnellstart

```bash
npm install
npm start
# → http://localhost:3000 öffnen
```

## 🌍 Online hosting (kostenlos, Render.com)

1. Kostenlos auf [render.com](https://render.com) registrieren („Sign up with GitHub")
2. Dashboard → **New +** → **Blueprint** → Repo `NevedONe/NevedONe-ChatyAI` auswählen → **Apply**
3. Nach ~5 Minuten ist ChatyAI online unter `https://chatyai-xxxx.onrender.com`

Hinweise zum kostenlosen Tarif: Die App schläft nach 15 Minuten Inaktivität (erster Aufruf dauert dann ~1 Minute), und die Datenbank wird bei Neustarts zurückgesetzt. Für unbegrenzte KI-Antworten den `AI_API_KEY` als Umgebungsvariable setzen.

Der **erste registrierte Account wird automatisch Administrator**. Alternativ: `ADMIN_EMAILS=deine@mail.de` in der `.env` setzen.

## 🔑 API einrichten (optional)

Ohne Konfiguration nutzt ChatyAI die **kostenlose Pollinations-API** (kein Schlüssel nötig, ca. 1 Anfrage pro 45 Sekunden – bei Limit einfach kurz warten).

Für unbegrenzte Nutzung einen OpenAI-kompatiblen Schlüssel eintragen – Datei `.env` im Projektordner anlegen (Vorlage: `.env.example`):

```env
PORT=3000
AI_BASE_URL=https://text.pollinations.ai/openai   # oder eigene OpenAI-kompatible API
AI_API_KEY=                                       # dein Schlüssel (NIE im Frontend!)
AI_IMAGE_URL=                                     # optional: eigene Bild-API
ADMIN_EMAILS=deine@mail.de                        # optionale Admin-Adressen
```

Die API-Schlüssel liegen **ausschließlich serverseitig** in der `.env` und gelangen nie ins Frontend.

## ✨ Funktionen

| Bereich | Funktionen |
|---|---|
| 🔐 **Auth** | Registrierung (ab 13, Geburtsjahr-Prüfung), Login, Passwort vergessen/zurücksetzen, Sessions, Abmelden |
| 🏠 **Dashboard** | Begrüßung, 8 Kacheln, letzte Chats, Favoriten |
| 💬 **KI-Chat** | Streaming-Antworten, Modell-Auswahl (echte API-Modelle), Markdown + Codeblöcke + Tabellen, Kopieren, Regenerieren, 👍/👎, Stop-Button, Chat speichern/öffnen/umbenennen/löschen, Bild- & Datei-Uploads (Vision), Auto-Scroll |
| 🧰 **Werkzeuge** | Internetrecherche (Google News + Wikipedia, mit Quellen), Rechenwerkzeug (exakt), Zusammenfassen, Übersetzen, Textverbesserung, Dokument-Analyse |
| 💻 **Coding** | Chat-Modi: Erklären / Fehler finden / Optimieren, HTML/CSS/JS/Python |
| 🎮 **Gaming** | Fortnite, Minecraft, Roblox, Rocket League, Brawl Stars, Neverness to Everness – Tipps, Strategien, News per Recherche |
| 🎨 **Bilder** | Echte Bildgenerierung, Formate, Historie, Speichern, Neu generieren |
| 🎙️ **Sprachmodus** | Spracheingabe (Web Speech), deutsche Sprachausgabe, Pausieren/Stoppen, Wellen-Animation, transparente Berechtigungen |
| 🌐 **Recherche** | Live-Websuche, KI-Zusammenfassung, Quellen-Links |
| 📁 **Dateien** | PDF, TXT, DOCX, CSV, XLSX, Bilder – Analyse, Zusammenfassung, Fragen |
| 👤 **Profil** | Profilbild, Name, E-Mail, Statistiken, Passwort ändern, Konto löschen |
| ⚙️ **Einstellungen** | Sprache, Design, KI-Persönlichkeit, Antwortstil, Standardmodell, Sprach-Optionen, Datenschutz |
| 🗂️ **Chat-Verwaltung** | Favorisieren, Ordner, Archiv, Umbenennen, Löschen, Suchen, Export als Markdown |
| 🛡️ **Admin** | Benutzerverwaltung, Systemstatus, API-Status, Fehlerprotokolle, Nutzungsstatistiken |
| 🔔 **Benachrichtigungen** | Dezente Toasts für Erfolg, Fehler, Uploads, API-Hinweise |

## 🏗 Architektur

```
chatyai/
├── server/                 # Backend (Node.js + Express)
│   ├── index.js            # Einstiegspunkt
│   ├── db.js               # SQLite (node:sqlite, zero-native-deps)
│   ├── auth.js             # Sessions, Cookies, Rollen
│   ├── ai.js               # KI-Provider (OpenAI-kompatibel + kostenloser Standard)
│   ├── tools.js            # Websuche, Rechenwerkzeug
│   ├── extract.js          # PDF/DOCX/XLSX/CSV-Textextraktion
│   └── routes/             # auth, chat, assets, account
├── public/                 # Frontend (SPA, Vanilla JS ES-Module)
│   ├── css/styles.css      # Designsystem (Schwarz/Lila/Rot, Neon, Glass)
│   └── js/                 # Router, Views (Chat, Coding, Gaming, …)
├── data/                   # SQLite-Datenbank (auto erstellt)
└── uploads/                # Bilder & Dateien
```

**Sicherheit:** bcrypt-Passworthashing, HttpOnly-Session-Cookies, serverseitige API-Schlüssel, Eingabevalidierung, Besitzprüfung bei allen Ressourcen, geschützter Admin-Bereich, Upload-Whitelist + Größenlimits.

## 🧪 Entwicklung

```bash
npm start         # Server starten
```

Standard-Port: `3000` (über `PORT` in der `.env` änderbar). Die Datenbank wird beim ersten Start automatisch in `data/chatyai.db` erstellt.
