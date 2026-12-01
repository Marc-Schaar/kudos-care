# 🚴 Kudos Care

**Wartungs-Tracking-App für Fahrräder, mit oder ohne Strava**, gebaut mit Angular 21 (Standalone Components, Signals) und Tailwind CSS – im Browser und als Android-/iPhone-App (Capacitor).

![Angular](https://img.shields.io/badge/Angular-21-DD0031?logo=angular&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?logo=tailwindcss&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-testing-6E9F18?logo=vitest&logoColor=white)
![Strava](https://img.shields.io/badge/Strava-OAuth-FC4C02?logo=strava&logoColor=white)

📁 **Repository:** [github.com/Marc-Schaar/kudos-care](https://github.com/Marc-Schaar/kudos-care) · 🖥️ **Backend:** [kudos_care_backend](https://github.com/Marc-Schaar/kudos_care_backend) · 🌐 **Portfolio:** [marc-schaar.com](https://marc-schaar.com)

> Persönliches Projekt mit echten Strava-Trainingsdaten – kein öffentlicher Live-Demo-Link, aber vollständig produktiv im Einsatz.

---

> 🇬🇧 **English:** Kudos Care is a maintenance-tracking app for bikes/motorcycles with Strava integration, built with Angular 21 (standalone components, signals, no NgModules) and Tailwind CSS v4. Sign in by email link, password or Strava OAuth, record rides with the built-in bike computer or import GPX/FIT/TCX files, browse rides on an interactive map (MapLibre), and track component wear (chain, tires, brake pads, …) across all your bikes with weather-weighted `ok`/`warn`/`critical` status. Talks to the companion [Django backend](https://github.com/Marc-Schaar/kudos_care_backend) over session auth (cookie in the browser, a session header in the Capacitor store apps).

## Über das Projekt

Kudos Care ist das Angular-Frontend zur gleichnamigen Wartungs-Tracking-App für Fahrräder/Motorräder. Nach dem Login (E-Mail-Link, Passwort oder Strava) zeigt das Dashboard alle Bikes samt Verschleiß-Status auf einen Blick, Aktivitäten lassen sich inklusive Route (MapLibre) und Wetter-Overlay im Detail ansehen, und pro Bike-Komponente kann der aktuelle Zustand geprüft und freigegeben werden. UI-Sprache ist durchgehend Deutsch.

Das Frontend spricht mit dem zugehörigen **[kudos_care_backend](https://github.com/Marc-Schaar/kudos_care_backend)** (Django/DRF) über Django-Sessions – im Browser per Cookie, in den Store-Apps per Header (`X-Kudos-Session`), kein JWT.

## ✨ Features

- **Anmeldung** – E-Mail-Link, Passwort oder Strava-OAuth; Strava ist optional
- **Fahrten** – aus Strava, aus dem eingebauten Radcomputer, als GPX/FIT/TCX-Datei oder von Hand; Upload zu Strava ohne Duplikate
- **Radcomputer** – Aufzeichnung am Lenker mit Wind, Leistungsmesser und Aerodynamik-Vergleich der Sitzpositionen
- **Dashboard** – Bikes-Übersicht mit Sync-Status, kritischen/warnenden Komponenten und zuletzt gefahrenen Aktivitäten
- **Aktivitäten** – Liste und Detailansicht mit Karte (MapLibre GL), Wetter- und Gegenwind-Overlay pro Ride
- **Wartungs-Tracking** – Bikes, Component-Slots und Komponenten verwalten, Verschleiß-Status (`ok`/`warn`/`critical`/`unknown`) einsehen, Prüfungen protokollieren und freigeben
- **Live-Sync-Status** – Polling des laufenden Strava-Syncs mit Fortschrittsanzeige
- **Kudos Pro** – optionales Abo (Paddle) für Prognosen, Fahrt-Verschleiß, Laufradsätze und Aerodynamik
- **Store-Apps** – Android und iPhone über Capacitor, mit GPS im Hintergrund und Bluetooth-Sensoren
- **Responsives Dark-Theme** als Default (Light-Theme-Override über `prefers-color-scheme`)

## 🛠️ Tech-Stack

| Bereich        | Technologie                                                    |
|-----------------|------------------------------------------------------------------|
| Framework       | Angular 21 (Standalone Components, keine NgModules), esbuild-Builder |
| Sprache         | TypeScript (strict mode, `strictTemplates`)                      |
| State           | Signals in `providedIn: 'root'`-Services, RxJS als Transport-Layer für HTTP/Timer |
| Styling         | Tailwind CSS v4 (via `@tailwindcss/postcss`)                      |
| Karten & Charts | MapLibre GL (Activity-Maps), Chart.js                            |
| Testing         | Vitest (`@angular/build:unit-test`)                               |
| Auth            | Django-Session: Cookie + CSRF im Browser, Header `X-Kudos-Session` in den Apps, kein JWT |
| Store-Apps      | Capacitor 9 (`native/android`, `native/ios`), Builds per GitHub Actions |
| Deployment      | GitHub Actions → Build → SCP auf Server → Nginx-Restart; APK bzw. TestFlight über eigene Workflows |

## 🚀 Lokal starten

**Voraussetzungen:** Node.js 24+, npm, ein laufendes [kudos_care_backend](https://github.com/Marc-Schaar/kudos_care_backend) unter `http://localhost:8000`

```bash
git clone https://github.com/Marc-Schaar/kudos-care.git
cd kudos-care
npm install
npm start
```

Die App läuft anschließend unter `http://localhost:4200/` und spricht per Default mit dem Backend unter `http://localhost:8000/api` (siehe `src/environments/environment.ts`).

### Build

```bash
npm run build
```

Das Ergebnis liegt in `dist/kudos-care/browser/`.

### Store-Apps

```bash
npm run build:app   # Web-Build mit absoluter API-Adresse, danach in native/ kopieren
```

Gebaut werden die Apps auf GitHub (Workflows „Android App“ und „iOS App“), Einrichtung in [`docs/einrichtung/`](docs/einrichtung/).

### Tests

```bash
npm test
```

## 📁 Projektstruktur

```
├── src/
│   ├── app/
│   │   ├── core/            # Shell, Routing, Interceptors, native/ (Erkennung der Store-App, App Links)
│   │   ├── features/
│   │   │   ├── app-landing/     # Startseite ohne Anmeldung
│   │   │   ├── app-login/       # Login (Passwort, E-Mail-Link, Strava), Passwort vergessen
│   │   │   ├── app-dashboard/   # Startseite nach dem Login, Prognose
│   │   │   ├── app-activity/    # Fahrten: Liste, Detail, Karte, Import, Aerodynamik
│   │   │   ├── app-maintenance/ # Räder, Baugruppen, Teile, Werkstatt, Showroom
│   │   │   ├── app-radcomputer/ # Radcomputer am Lenker (Vollbild)
│   │   │   ├── app-account/     # Konto, Einwilligungen, Datenexport
│   │   │   ├── app-pro/         # Kudos Pro
│   │   │   └── app-legal/       # Impressum, Datenschutz
│   │   └── shared/          # Komponenten, Services, Pipes, Hilfsfunktionen
│   └── environments/        # Browser (dev/prod) und Store-App (app)
├── public/                  # Statische Dateien (Strava-Grafiken, Illustrationen)
├── native/
│   ├── android/             # Capacitor-Projekt Android
│   └── ios/                 # Capacitor-Projekt iPhone
├── docs/
│   ├── plaene/              # Pläne größerer Vorhaben
│   └── einrichtung/         # Anleitungen: Paddle, Android, iPhone, Strava
├── patches/                 # Korrekturen an npm-Paketen (patch-package)
├── scrollcraft/             # Design-Briefings der Landing-Page
└── .github/workflows/       # Deploy, Android-APK, iOS/TestFlight
```

Die Architektur im Detail steht in [`CLAUDE.md`](CLAUDE.md).

## 👤 Kontakt

**Marc Schaar**
📧 [kontakt@marc-schaar.com](mailto:kontakt@marc-schaar.com) · 🌐 [marc-schaar.com](https://marc-schaar.com) · 💻 [GitHub](https://github.com/Marc-Schaar)

Dieses Projekt ist ein persönliches Side-Project, das im Alltag zur eigenen Fahrrad-Wartung genutzt wird – gleichzeitig Teil meines Portfolios als Beispiel für modernes, signal-basiertes Angular ohne UI-Framework.
