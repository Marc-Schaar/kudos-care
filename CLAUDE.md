# Project: Kudos Care — Frontend (Angular)

## Was ist Kudos Care?

Wartungs-Tracking-App für Fahrräder/Motorräder, **mit oder ohne Strava**. Login per
E-Mail-Link, Passwort oder Strava-OAuth; Fahrten aus dem Radcomputer, als GPX/FIT/TCX, von
Hand oder per Strava-Sync, selbst erfasste auf Wunsch zu Strava hochgeladen, Verschleiß-Tracking von Bike-Komponenten
(Status `ok`/`warn`/`critical`/`unknown`). Quellsprache
der Oberfläche ist **Deutsch**, dazu Englisch und Italienisch (siehe „Sprachen und Einheiten").
Zugehöriges Backend:
`kudos_care_backend` (Django/DRF), Port 8000 in Dev, siehe dessen `claude.md`.

## Tech Stack

- **Angular 21.2**, esbuild-basierter Builder (`@angular/build:application`), **keine
  NgModules** — durchgehend Standalone Components.
- **Tailwind CSS v4** via `@tailwindcss/postcss` (`.postcssrc.json`), importiert in
  `src/styles.css`. Dark Theme ("Graphit") als Default, `prefers-color-scheme: light` wird
  zum "Zeichenpapier" der Landing-Page. **Die Tokens in `src/styles.css` sind die einzige
  Farbquelle**, jede Farbe hat genau eine Aufgabe: `--plate` = der eine Hauptknopf
  (Limettenschild, in jedem Modus gleich), `--accent` (Lime) = "hier bist du", `--ok`/`--warn`/`--critical` = nur Status, `--rain` = nur Wetter. Der helle
  Modus hat eigene Ampel-Werte (die dunklen lagen auf Papier unter 2:1). Text auf
  Akzent/Status-Flächen nimmt `--accent-ink`, nie `#fff` (Weiß auf `--critical` = 3,7:1).
- **Aussparungen am Telefon:** `main.ts` setzt `viewport-fit=cover` nur im Browser, in der
  Store-App rückt die native Hülle ein. `--gutter` ist mindestens so breit wie die seitliche
  Aussparung (`--safe-inline`); was `position: fixed` am Rand liegt oder einen eigenen Abstand
  hat, muss `env(safe-area-inset-*)` selbst berücksichtigen.
- **Schrift:** Barlow (Text, Zahlen im Text über `.g-num`), Barlow Condensed in Versalien
  (Überschriften, Knöpfe, große Zahlen), DM Mono **nur für kleine technische Beschriftung**.
  Fließtext in Mono ließ alles gleich viel wiegen. Nichts unter 12 px.
- **Bühne:** fast jede Seite nach dem Login beginnt mit `shared/components/stage` (`app-stage`):
  Werkstatt oder Straße der Landing-Page als Foto, in jedem Farbmodus dunkel, bis unter die
  Navigation. Navigation, Tafel und Blätter sind Glas (`--glass-*`). Wo Lampe und Boden liegen,
  setzt die Seite über Variablen (Kommentar in `stage.ts`). `StageState` sagt der App-Shell, dass
  eine Bühne steht.
- **Bausteine** in `features/app-maintenance/garage.css` (global, `g-*`), gelten für den
  ganzen Bereich nach dem Login, nicht nur die Wartung. Status ist immer **Form + Farbe**
  (`.g-dot`/`.g-pill`: Kreis ok, Dreieck warn, Raute critical, Ring unbekannt).
  `.g-rows > * + *` muss **hinter** `.g-row` stehen, sonst setzt dessen `border: 0` die
  Trennlinien zurück.
- **Icons:** `shared/components/icon` mit Pfaddaten aus Lucide (ISC) in `icons.ts`, kein
  Laufzeit-Paket, keine Emoji/Glyphen als Icons. Neue Icons aus Lucide übernehmen.
- Kein UI-Framework (kein Material/PrimeNG) — Komponenten sind handgebaut.
- **Vor jeder Änderung an der Oberfläche `docs/design.md` lesen**: wann welcher Baustein,
  Aufbau einer Seite, Zustände (laden, leer, Fehler), Wortliste, Checkliste. Zielbild und Umbau
  stehen in `docs/plaene/ux-wireframe.html` und `docs/plaene/ux-umbau.md`.
- **State Management**: Signals in `providedIn:'root'`-Services (kein NgRx/Akita). RxJS
  bleibt Transport-/Async-Layer für HTTP-Calls und Timer (siehe unten).
- **Testing**: **Vitest** (`@angular/build:unit-test`), nicht Karma/Jasmine.
- Weitere Deps: `chart.js`, `maplibre-gl` (+ `@types/maplibre-gl`) für Activity-Maps,
  `rxjs ~7.8`.
- TypeScript strict mode voll aktiv (`strict`, `noImplicitOverride`, `strictTemplates`, ...).
- Prettier: `printWidth: 100`, single quotes, Angular-HTML-Parser-Override (`.prettierrc`).

## Commands

- Dev Server: `npm start` (→ `ng serve`, Port 4200)
- Build: `npm run build` (Production-Config, Budgets 500kB/1MB initial,
  `anyComponentStyle` 10kB warn / 16kB error, gilt je Stylesheet. Die Landing-Page verteilt
  ihre Styles deshalb auf drei Dateien in `styleUrls`, die Reihenfolge zählt)
- Watch-Build: `npm run watch`
- Tests: `npm test` (Vitest via `ng test`)
- Texte: `npm run i18n` (neue Texte in `tools/i18n/texts.json` eintragen, Sprachdateien bauen)

## Sprachen und Einheiten

- **Eine App, Sprache zur Laufzeit.** `core/i18n/language.ts` bestimmt `LANGUAGE` einmal beim Start:
  Adresse (`/de`, `/en`, `/it`, gilt für den Tab), dann eigene Wahl (`kudos.language` im
  `localStorage`), dann Gerätesprache, sonst Englisch. `main.ts` lädt erst die Texte und dann
  `bootstrap.ts`, weil viele `$localize`-Texte in Konstanten stehen. Ein Wechsel lädt die Seite neu.
- **Neue Texte** immer markieren und übersetzen, Ablauf und Stolperfallen in `tools/i18n/README.md`.
  Kein deutscher Text ohne `i18n`/`$localize`, auch nicht in `aria-label` und Toasts.
- **Einheiten** (`shared/units/units.ts`): gerechnet, gespeichert und mit dem Server gesprochen wird
  nur metrisch, umgerechnet erst bei der Anzeige (`measure`, `figure`, `unitOf` und die Pipes) und bei
  der Eingabe (`toMetric`, `fromField`). Vorgabe ist die Region des Geräts: USA Meilen, Fuß, °F und
  Pfund, Großbritannien Meilen und Fuß, sonst metrisch. Ein Wechsel wirkt sofort, die Pipes sind
  deshalb unrein.
- **Zahlen und Datum** schreibt `LOCALE` (Sprache plus Region): `formatNumber()`, `percent()`, Pipe
  `day`. Ein Datum ohne Uhrzeit bleibt in jeder Zeitzone derselbe Tag.
- **Server:** `authInterceptor` schickt `Accept-Language`, damit kommen Teilenamen und Meldungen in
  der richtigen Sprache. `core/i18n/region-sync.ts` merkt Sprache, Einheiten und Zeitzone im Konto für Mails und
  Nachrichten.
- Umgestellt wird unter Konto, im Radcomputer (nicht während der Aufnahme), im Benutzermenü (nur die
  Sprache) und mit `shared/components/language-select` in der Fußzeile, auf der Landing-Page stattdessen
  oben links. Alle gehen über `RegionSettings`. Ansagen in anderen Sprachen spricht die Systemstimme.

## Projektstruktur (`src/app/`)

```
core/                          — Shell, Bootstrapping, Routing, Interceptors
  app.ts / app.config.ts       — Root-Component, ApplicationConfig (Router, HttpClient, Locale)
  app.routes.ts                — Top-Level-Routen
  maintenances.routes.ts       — Lazy Child-Routes für /maintenance
  interceptors/
    auth-interceptor/          — setzt withCredentials: true auf jeden Request
    csrf-interceptor/          — haengt X-CSRFToken manuell an, origin-unabhaengig
                                  (siehe Auth-Abschnitt unten — Angulars eingebauter
                                  Mechanismus reicht im lokalen Dev-Betrieb NICHT)
    error-interceptor/         — globaler HTTP-Error-Handler → NotificationService-Toast;
                                  `SKIP_ERROR_TOAST` (HttpContext) schaltet ihn je Request ab

features/
  app-landing/                  — Öffentliche Marketing-Landing-Page (`/`, die Startseite,
    lazy, kein authGuard). **Eine gepinnte Bühne, zwei Gründe, eine Trennlinie** (Grammatik
    "Split Stage", Begründung in `scrollcraft/builds/kudos-care/BRIEF.md`): links die Kette,
    rechts der Tacho, weil das Rad nach rechts fährt und die Kette damit hinten liegt, der
    Tacho vorn. Dasselbe Rad wird in `landing-scene` zweimal gestempelt (`dark`/`paper`),
    die obere Kopie per `clip-path` an der Linie abgeschnitten; darum endet auch der Regen
    (`rain-layer.ts`, Canvas) von selbst hart an der Linie. **Auf dem Papier bleibt es eine
    Zeichnung, auf der dunklen Seite ist es ein Foto** (`photo-bike.ts`, Canvas): Einzelteile
    aus zwei Atlanten in `public/landing/`, sauber und dreckig, die mit den nassen Kilometern
    ineinander blenden. Beide Fassungen lesen dieselben Maße aus
    `landing-scene/bike-geometry.ts`, sonst passen die Linien an der Trennlinie nicht
    aufeinander. **Hügel, Straße und Leitpfosten ebenso:** Fotoebenen im Markup, ihre Umrisse
    als Linien in `landing-scene/landscape-lines.ts` (erzeugt, nicht von Hand ändern).
    Schraffur und Kleinteile der Zeichnung stehen in `bike-details.ts` und `landscape-ink.ts`.
    **Drehende Teile tragen kein Licht**, ihr Schatten ist eine eigene, stehende Ebene
    (`*_SHADE`), sonst wirken sie unrund. Fehlt eines der Bilder, bleibt überall die
    Zeichnung stehen. Neue Bilder: `tools/landing-bike/README.md`. Alles hängt an einer Zahl, der
    Bühnenzeit `t`, und läuft über direkte DOM-Zugriffe in einem rAF-Loop, der nur läuft,
    solange sich etwas bewegt. Signals nur für die Regler. Was im Loop nachläuft, muss melden,
    ob es noch läuft (`moving`), sonst schläft er mitten in der Bewegung ein: so machen es die
    Aussteuerungsanzeigen der Baugruppen (`level-meter.ts`).
    **Die Stile sind auf sechs Dateien verteilt** (`landingpage.css`, `.panels`, `.control`,
    `.parts`, `.responsive`, `.reduced`, in dieser Reihenfolge), weil das Budget je Stylesheet gilt.
    **Am Telefon bleibt die Trennlinie senkrecht**, mit denselben zwei Spalten: waagrecht wanderte
    sie in Scrollrichtung und las sich nicht als Vergleich. Kameraeinstellungen und Linie dafür in
    `SHOTS_PHONE`/`DIVIDER_PHONE`, Texte gleiten seitlich von der Linie her. Die Bühne ist `100svh`
    hoch, das Bild reicht um `--extra` (`100lvh - 100svh`) darunter, dorthin, wo die Adressleiste
    einklappt. Anmeldeseiten und Werkstatt rechnen in `dvh`, nie in `vh`: das ist auf iOS höher als
    das Fenster und scrollt dann immer.
    Auf dem Foto steht Text ohne Kasten, lesbar durch einen weich auslaufenden Schatten
    (`--scrim` in `landingpage.panels.css`).
    **„Kostenlos starten“ schwenkt zur Anmeldung** (`shared/services/camera-pan`): Landing-Page und
    Werkstattbild sind zwei Wände eines Raums, die Route wechselt unterwegs. Bei reduzierter
    Bewegung, mit Strg-Klick oder wenn das Bild nicht rechtzeitig lädt, ist es ein normaler Link.
    Was sich beim Schwenk vor der Wand bewegt, bekommt ein `translate`: nie auf ein Element, an dem
    absolut positionierte Kinder hängen, die sich an der Bühne ausrichten.
    **„Was ist Kudos Care?“ schwenkt zurück** (`CameraPan.back()`): hier wechselt die Route zuerst.
    Solange nimmt der Dienst die echte Anmeldeseite aus dem Router-Outlet und legt sie davor, statt
    sie zu kopieren, denn beim Zerstören entfernt Angular ihre Stile. Gedreht wird erst, wenn sich
    die Landing-Page mit `pan.arrive()` meldet (Foto fertig oder 350 ms um).
    **`models/wear-formula.ts` ist eine Kopie** von `WeatherWearCalculator` plus den
    Koeffizienten aus den Migrationen `0006` und `0028` (Bremsen) im Backend, weil die Seite ohne Anmeldung rechnet
    und es keinen öffentlichen Endpoint gibt: ändert sich die Formel dort, hier nachziehen.
    Die Fahrten in `models/sample-season.ts` sind erfunden und auf der Seite so
    gekennzeichnet; die Zahlen in den Sätzen ("Noch 460 km") werden daraus berechnet, nicht
    getippt. Die Seite behauptet nur, was das Produkt tut: keine Betriebsstunden und kein
    Höhenprofil (die Formel nutzt beides nicht), kein Motorrad (`BikeType` kennt keins).
    **Bewusst ohne die Scrollcraft-Engine**: sie hat kein Teardown, ihre Listener und ihr
    rAF-Loop liefen nach dem Routenwechsel weiter, und ihr CSS setzt `html`/`body` global
    zurück. Die `data-sc-*`-Attribute bleiben als Marker für den Prüf-Harness.
    **Drei Stolperfallen, alle schon passiert:** (1) Cue-Blöcke liegen unsichtbar
    übereinander. Alles Flächige braucht `pointer-events: none`, sonst fängt eine
    unsichtbare Liste die Klicks auf den CTA ab; Screenshots zeigen das nicht. (2) Cues
    arbeiten nur mit Deckkraft: `visibility: hidden` nähme Regler und CTA aus der
    Tab-Reihenfolge. Fokus auf einem verdeckten Element fährt die Bühne per `data-focus-at`
    an die Stelle, an der es sichtbar ist. (3) Ein Cue je Grund: ein Element, das beide
    Hälften überspannt, misst der Harness gegen den falschen Hintergrund.
    Bei `prefers-reduced-motion` und in flachen Fenstern (≤ 520 px hoch, quer: Telefon gedreht,
    Laptop mit 200 % Zoom) löst sich die Bühne in normalen Seitenfluss auf
    (`landingpage.reduced.css`), dann läuft kein Loop. `STILL_QUERY` in `landingpage.ts` und die
    Media Queries dort und in `landing-scene.css` müssen dieselbe Bedingung nennen; beim Drehen
    wechselt `onStillChange()` die Fassung.
  app-legal/                    — Impressum (`/impressum`) und Datenschutz (`/datenschutz`),
    öffentlich. `legal-contact.ts` hält die Betreiberangaben; eckige Klammern dort heißen: noch
    nicht launch-fertig. Die Datenschutzerklärung beschreibt den Code: neuer externer Dienst,
    Cookie oder Datenfeld, dann dort nachtragen (`legal-pages.spec.ts` prüft die Dienste).
    Erreichbar über `shared/components/legal-links`: in der App-Shell mit dem offiziellen
    "Powered by Strava"-Logo, auf der Landing-Page ohne. Die Strava-Grafiken in
    `public/strava/` kommen unverändert aus den Brand Guidelines, also nicht nachbauen.
    **Einwilligungen:** Wetter und KI geben Daten an Dritte, das braucht laut Stravas API
    Agreement eine ausdrückliche Zustimmung. Wetter: unvorausgewähltes Kästchen im Login, reist
    über den OAuth-`state` durch den Strava-Roundtrip. KI: das Backend antwortet mit 403
    `ai_consent_required`, `aiConsentInterceptor` zeigt `ai-consent-dialog` und wiederholt die
    Anfrage; KI-Aufrufstellen wissen davon nichts. Beides auf der Konto-Seite widerrufbar.
    `calibration_consent` (Prüfungen für die Verschleiß-Rechnung aller auswerten) gibt nichts an
    Dritte und steht dort deshalb in einem eigenen Abschnitt, Vorgabe aus.
    **Keine KI auf Daten von Strava und Wahoo** (Stravas API Policy §5.3, Wahoos API Agreement §6, auch
    nicht mit Einwilligung): Fahrten mit `source: 'strava'` oder `'wahoo'` zeigen statt „Schreiben
    lassen“ einen Hinweis (`ActivityDetail.noAiText()`), `wear-impact` meldet `strava_data: true`, die übrigen
    KI-Endpoints antworten 403 `strava_data_no_ai` (Meldung kommt vom Backend). Links zu
    Strava heißen **„View on Strava“** (Brand Guidelines schreiben den Wortlaut vor), Fahrten
    von Garmin-Geräten nennen das Gerät (`device_name`, Policy §4.4).
    **Schriften** sind selbst gehostet (`@fontsource`), nicht zurück zu Google Fonts wechseln.
  app-login/                   — Login (`/app/login`: Passwort vorn, darunter „Mit
    E-Mail-Link“ und Strava als gleich große Knöpfe), „Konto anlegen“ (`/app/login/neu`, dieselbe
    Komponente mit Routen-Datum `register`, Ziel von „Kostenlos starten“; nach dem Wetter fragt
    erst die Startseite), „Passwort vergessen“ als eigene Seite
    (`/app/login/passwort-vergessen`, Adresse per Router-State, nicht in der URL), Link-Seite (`/app/login/link?token=`, löst den Mail-Link ein, entfernt den Token
    aus der Adresszeile; neues Konto → Begrüßung mit optionalem Passwort, „Passwort
    vergessen" → Passwortfeld), Strava-OAuth-Callback (`/app/strava-callback`), authGuard.
    **Callback-Regel:** ist schon jemand angemeldet, verbindet er Strava mit diesem Konto
    (`POST /strava/connect/`), sonst meldet er an (`/strava/auth/`) — darüber laufen Login,
    „Strava verbinden" im Konto und „Upload freischalten" im Radcomputer gleichermaßen
    (`StravaService.stravaAuthorizeUrl(state)`, `state` = Rückweg). login.html verlinkt auf
    `/` (Landing-Page).
    **Hinter allen `/app/login…`-Seiten steht die Werkstatt** (`shared/components/workshop`), in
    jedem Farbschema dunkel; `.auth-page` setzt darum die dunklen Tokens fest. Das Formular steht
    ohne Karte auf der leeren Wand zwischen Tor und Rad. Wo es über Rad und Lampe läge (Handy,
    Tablet, flache Fenster), steht es auf Glas. Lage und Breite hängen an Anteilen des Bildes
    (`login.css`): neues Bild, neue Werte. Die Fußzeile der Shell liegt dort im Bild
    (`.at-login` in `core/app.css`).
    **Die Karte wechselt ihre Größe weich** (`directives/smooth-height`), auch zwischen den Routen:
    jede hat ihre eigene Karte, die neue übernimmt die letzte Höhe der alten.
    Passwort vergessen, Anmelden und Konto anlegen liegen in dieser Reihenfolge nebeneinander und
    verdrängen sich seitlich.
  core/seo/                     — Beschreibung, Canonical und `robots` je Seite (von `PageTitle`
    aufgerufen). Nur `/` (dazu `/de`, `/en`, `/it` mit `hreflang`), `/impressum`, `/datenschutz` sind öffentlich; eine neue öffentliche Seite
    gehört dort und in `public/sitemap.xml` hinein. Link-Vorschau (Open Graph) und JSON-LD stehen
    fest in `index.html`, Icons und `og-image.png` in `public/`. **Bis zum Launch** sperren
    `noindex` in `index.html` und `public/robots.txt` die ganze Seite.
  core/page-title/              — Titel im Browser-Tab. Jede Route nennt nur ihren Ort (`title`),
    `PageTitle` hängt „– Kudos Care“ an; Rad und Fahrt setzen ihren Namen nach dem Laden mit
    `pageTitle(() => name, ort)`.
  core/native/                  — `native-start.ts`: die Store-App beginnt auf Start oder Login statt auf
    der Landing-Page. **Store-Apps (Capacitor, `native/android`, `native/ios`, `capacitor.config.ts`)**:
    `isNativeApp()`/`IS_NATIVE_APP` (Token, damit Interceptor-Tests es setzen können),
    `app-session.ts` (Sitzungsschlüssel im localStorage), `app-links.ts` (App Links →
    Route, dazu Dateien, die jemand in einer anderen App mit Kudos Care öffnet: `opened-file.ts`, Typen in
    `AndroidManifest.xml` und `Info.plist`, aus „Teilen“ macht `MainActivity` ein Öffnen). In der App ersetzt `appSessionInterceptor` Cookie und CSRF durch den Header
    `X-Kudos-Session` (Backend `app_auth/app_session.py`); `Gps` nutzt
    background-geolocation, `Sensors` das native Bluetooth-Plugin, der Strava-Login
    `oauth/mobile/authorize`. Build `npm run build:app` (Konfiguration `app`, absolute
    `apiUrl` in `environment.app.ts`), APK über den Workflow „Android App“, iPhone über „iOS App“ (macOS-Runner →
    TestFlight). Einrichtung und offene Punkte: `docs/einrichtung/android-app.md`,
    `docs/einrichtung/ios-app.md`.
  app-pro/                     — Kudos Pro (`/app/pro`): zeigt Pro an **einer Beispielfahrt**
    (vorher/unterwegs/danach/zu Hause entlang einer Strecke) statt als Liste. Die Zahlen stehen in
    `pro-example.ts`, der Verschleiß darin kommt aus `wear-formula.ts`; eigene Zahlen gehen nicht,
    ohne Pro liefert der Server sie nicht. Vor dem Verkaufsstart zeigen die Store-Apps keine
    Preise. Dazu was immer kostenlos bleibt, Preise (Anzeige; abgerechnet wird mit den Paddle-Preisen), Abo verwalten.
    `BillingService` lädt `GET billing/status/` und öffnet Paddles Checkout (Paddle.js v2,
    erst beim Klick nachgeladen) mit `customData.profile_id`; freigeschaltet wird **nur per
    Webhook im Backend**, die Seite fragt nach `?danke=1` ein paar Mal nach. 403
    `pro_required` zeigt der `errorInterceptor` als Hinweis statt Fehler; was von selbst lädt
    (Prognose, Jahresbilanz, Aero), fragt still (`SKIP_ERROR_TOAST`). `CurrentUser.pro` ist
    ohne `BILLING_ENFORCED` immer true.
  app-account/                 — Konto und Einstellungen, je Thema eine Seite; hin führt das
    Benutzermenü. `account-page` (`/app/konto`): Adresse, Passwort, Benachrichtigungen, Konto
    löschen. `rider-page` (`fahrer`): Gewicht, FTP, Sitzpositionen. `radcomputer-page`
    (`radcomputer`): Klingel, Pausenschwelle, Routendienst. `connections-page`
    (`verbindungen`): woher Fahrten von selbst kommen, je Quelle ein Abschnitt. `wahoo-page` (`wahoo`),
    von dort aus, siehe unten. `strava-page` (`strava`),
    von dort aus: verbinden/trennen (Rückfrage nennt die Zahl der Strava-Fahrten, die gelöscht werden, und
    dass der Verschleiß bleibt), Auto-Upload. `data-page` (`daten`): Einwilligungen,
    Kalibrierung, Datenexport (Art. 20, `GET auth/export/` als Blob gespeichert).
    **Wohin eine Einstellung gehört:** Was man für eine Fahrt umstellt (Farben, Datenseiten,
    Ton, Karte, Auto-Pause, Training), bleibt im Radcomputer und geht dort ohne Netz. Was man
    einmal festlegt, liegt hier. Jeder Wert hat einen Ort, nur die FTP steht an beiden.
    **Wahoo** (`wahoo.ts`, `wahoo-page`, Einrichtung `docs/einrichtung/wahoo.md`): den Zugang hält nur der
    Server, die App kennt den Stand aus `GET wahoo/`. `available: false` heißt, dort fehlen die Schlüssel,
    dann steht Wahoo nirgends, außer es sind noch Fahrten von früher da. Verbunden wird über
    `/app/wahoo-callback` mit `authGuard`, nur in der Sitzung, die angefangen hat. Solange alte Fahrten
    kommen, fragt die Seite alle 4 s nach, in Wahoos Pausen (`resume_at`) alle 30 s. Beim Trennen entscheidet
    der Nutzer über seine Fahrten (`rides=keep|delete`), dazu gibt es keine Vorgabe. Immer frei, nie Pro.
    **Stirnfläche** (`frontal-area-page`, `fahrer/stirnflaeche`): vergleicht Sitzpositionen aus
    Fotos von vorn, ergänzt den Positionstest (dort zählt der Luftwiderstand, hier nur die Fläche).
    Rechnung in `frontal-area.ts` (getestet, ohne Canvas), Ausmessen in `photo-measure`. Läuft ganz
    im Browser; nur Umriss und Fläche liegen im `localStorage` (`kudos.frontal-area.v1`), bewusst
    nicht im Backend: es sind Körperumrisse. Aussage ist der Vergleich, nie der absolute Wert, und
    unter zwei Standardfehlern heißt es „zu knapp“.
    Gemeinsam: `account.css`, `AccountSettings` (`PATCH me/`), `app-setting-switch`.
  app-pass/                     — **Rad-Pass**: die Geschichte eines Rads für den Verkauf. Öffentliche
    Seite `/pass/<token>` ohne Konto (`pages/pass-page`, `noindex`, ohne Strava-Logo in der
    Fußzeile), Seite des Verkäufers `bikes/:id/pass` (`pages/seller-page`: herzeigen, übergeben,
    eigene Angaben, Vorschau) und `/app/rad-uebernehmen` (`pages/takeover-page`).
    **Zwei Schlüssel:** der Link steht in der Anzeige, übernehmen kann nur, wer den Schlüssel hinter
    `#` hat (QR-Code des Verkäufers). Der Teil hinter `#` geht an keinen Server, also nie in
    Query oder Pfad legen. `services/takeover` hält das Rad über Anmeldung und neues Fenster
    (localStorage, 24 h). Die Seite des Verkäufers fragt alle 5 s nach, ob das Rad schon weg ist.
    **Zeichnung** (`components/life-drawing`, Rechnung in `utils/timeline.ts`, Sätze in
    `utils/pass-text.ts`, beide getestet): das Rad klebt oben auf dem heutigen Tag, darunter läuft
    je Baugruppe eine Spur in die Vergangenheit; der Monat an der Linie steht daneben (schmal: unten).
    Sie ist `aria-hidden`, alles steht auch in Stückliste und Verlauf. **Nichts aus Strava** kommt
    hinein (API Policy §5.10, auch nicht mit Einwilligung): der Server lässt die Zahlen weg und
    meldet `incomplete`. Nach der Übergabe sind sie beim Käufer `km_gap`, siehe
    `needsFirstCheck()`/`partMileage()` in `app-maintenance/shared/utils/utils.ts`.
    **Überschrift ist der Name des Rads** aus der Datenbank; wer ihn auf der Seite des Verkäufers
    ändert, benennt das Rad um. **PDF** (`pdf/pass-pdf.ts`, `components/pdf-button`, beim Verkäufer und
    auf `/pass/<token>`): entsteht im Browser mit jsPDF, das erst der Tipp lädt. `pdf/paper.ts` kennt
    Papier, Schriften (TTF in `public/fonts`, nur dafür) und Umbruch. Was im Pass dazukommt, gehört auch
    dort hinein. Auf das Blatt kommt der öffentliche Link, nie der Schlüssel hinter `#`. `canvg`,
    `html2canvas` und `dompurify` sind in `angular.json` extern: jsPDF braucht sie nur für HTML und SVG.
  app-live/                     — **geteilter Standort, Seite der Zuschauer** (`/live/<token>`, ohne
    Konto, ohne Cookies; geteilt wird im Radcomputer, siehe dort). Oben die Antwort in einem Satz
    (`models/live-text.ts`, getestet), darunter das Rad auf der Straße (`components/road-line`), dann
    die Karte. Vor dem Start und nach dem Ende gibt es keine Karte, nur das Rad in der Werkstatt.
    **Kein Lebenszeichen ist ein eigener Zustand** (`silent` nach 4 min), und erst nach 45 min rät die
    Seite anzurufen: sie beruhigt nicht, wo sie nichts weiß. `services/live-watch` fragt alle 15 s,
    nur solange jemand hinsieht, und nur nach dem, was fehlt (`merge()`); gerechnet wird mit der Uhr des
    Servers. Der Ort im Satz kommt aus der Kartenkachel (`models/nearest-place.ts`), damit kein
    weiterer Dienst erfährt, wo jemand fährt. `components/live-map` setzt `rc-map` mit `trail` ein.
  app-picture/                  — **Bild der Fahrt** zum Teilen (Beitrag 1080 × 1350, Story 1080 × 1920),
    als Blatt auf der Fahrt-Seite (`components/picture-sheet`) und im Radcomputer nach dem Speichern
    (`menu/ride-picture`, eigene Bedienung, weil `.rc` andere Tokens hat). Beide benutzen `PictureDesk`
    (Zustand, je Bedienfläche einer) und `app-picture-canvas`. Gezeichnet wird ganz im Browser
    (`drawing/`), kein Server und kein Dienst sieht das Bild oder ein eigenes Foto.
    **Jedes Bild ist aus der Fahrt gemacht:** die Berge sind ihr Höhenprofil, das Licht steht so hoch
    wie die Sonne zur schönsten Stunde der Fahrt (`bestLight()`), es regnet nur, wenn es geregnet hat,
    und auf der Straße steht das eigene Rad. `motifsOf()` bietet nur an, wozu die Fahrt etwas hergibt.
    `PictureRide` ist die gemeinsame Form: vom Konto über `RidePictures` (`activities/<id>/picture/`),
    vom Gerät über `app-radcomputer/core/ride-picture.ts` (ohne Konto und Netz; die Rechnung für Profil
    und Gipfel gibt es auch im Backend, `api/ride_picture.py`, beide nachziehen).
    **Was nicht hinein darf:** Fahrten aus Strava (kein Knopf, der Server antwortet 403
    `strava_data_private`) und die Umgebung von Start und Ziel (`models/open-route.ts`, derselbe Kreis
    wie beim geteilten Standort). Kein `ctx.filter`: das iPhone X kennt es nicht. Die Datei entsteht
    schon vor dem Tipp, sonst gilt er dem Browser nicht mehr als Tipp und er teilt nichts.
  app-dashboard/                — Startseite nach Login. Oben **ein Befund-Satz**
    (`verdict.ts::buildVerdict`, getestet): zählt überfällige *Dinge*, nicht Räder (vorher
    "1 überfällig" neben "6 überfällig" auf der Rad-Seite). Darunter die **Tafel „Zu tun"
    über alle Räder** (`app-todo-list`, siehe Werkstatt; der Radname steht nur dabei, wenn
    mehrere Räder etwas haben), dann „Heute fahren?", „Räder" (je Rad eine Kachel,
    `app-bike-tile`, ohne Teile „Einrichten") und „Gefahren" mit Strichliste, drei Fahrten, „Fahrt
    hinzufügen" und Strava-Abgleich. Teil- und Pflegeblatt gehen hier direkt auf. Die
    Werkstattzeichnung steht nur im Showroom. Lädt `assemblies/` je aktivem Rad; ein Rad, das
    nicht lädt, blendet die übrigen nicht aus: der Satz nennt dann die geladenen beim Namen
    (`buildVerdict(entries, missing)`), das fehlende steht als eigene Zeile darunter.
    **Neues Konto:** `components/first-steps` (Rad, Teile, erste Fahrt; Knopf nur am ersten
    offenen Schritt) steht, bis alle drei erledigt sind, solange bleibt „Gefahren" weg.
    **Wetterfrage:** `components/weather-question`, sobald eine Fahrt da ist und das Backend
    `ask_for_weather` meldet; „Nicht jetzt" ist `PATCH me/ {weather_prompt_declined: true}`,
    beide Knöpfe sind gleich (Einwilligung, kein bevorzugter Weg).
    **Heute fahren?** (`components/ride-today`, Sätze in `today.ts`, getestet): bestes Zeitfenster
    aus Regen, nasser Straße, Wind, Licht, Kälte und der üblichen Startzeit. Gerechnet wird nur im
    Backend (`GET ride-window/`, `ride_window.py`), dieselbe Rechnung schreibt die Nachricht am
    Morgen. Zeiten kommen als Ortszeit ohne Zone und bleiben so; Stunden im Satz schreibt
    `core/i18n/hours.ts`. Heute, solange noch eine Fahrt hineinpasst, sonst morgen. `app-hour-strip`
    zeigt den Tag als Lampenreihe (nur Bild, `aria-hidden`). Lädt neu, wenn die App nach 30 min
    wieder sichtbar wird. Ohne Antwort (keine Zustimmung, kein Ort, Ausfall) steht dort wie früher
    „Nächste Fahrt".
    **Nächste Fahrt** (`components/next-ride`, Logik in `forecast.ts`, getestet) ist **eine
    Karte mit wenigen Zeilen für das Rad, das als Nächstes fährt**: wann und wie weit, Wetter,
    „Danach überfällig: Kette." Daten aus `GET bikes/<id>/next-ride/`, getrennt von
    `assemblies/` geladen (Zugabe, darf die Tafel nicht aufhalten). Der Server liefert nur
    Schlüssel + `status_today`/`status_then`; Titel und Restwert kommen aus den vorhandenen
    `DueItem`s (`part-<id>`/`interval-<id>`), damit ein Teil nicht an zwei Stellen verschieden
    heißt. Genannt wird nur, was die Fahrt **neu** über eine Grenze schiebt; schon heute
    Fälliges steht auf der Tafel. Der **Wetterbericht für den Fahrtag** (`weather.ts`,
    getestet) hat dieselbe Wortwahl wie die Vorhersage-Mail (`presentation.py::weather_note`
    im Backend), beide nachziehen; der Verschleiß-Satz kommt fertig vom Server
    (`forecast.weather.report.wear.text`) und erscheint nur, wenn das Wetter etwas kostet.
    `[explain]` (Showroom) zeigt zusätzlich, woher die Schätzung kommt, und den Hinweis auf die
    fehlende Wetter-Einwilligung. Bei `is_overdue` (Pause) kein "heute", sondern "Nach deinem
    Rhythmus wärst du schon wieder dran". Ohne genug Fahrten ein leiser Hinweis, wie viele noch
    fehlen.
  app-activity/                 — Strava Activity List/Detail, Map, Wetter-Overlay,
    Aero-Karte (`components/aero-card`, lädt selbst `GET activities/<id>/aero/`, versteckt
    sich ohne Leistungsmesser; Hauptaussage ist der Positionsvergleich mit ± und Watt/Zeit,
    der absolute CdA nur mit `fit_status: 'ok'`, sonst erklärt die Karte warum; erkannte
    Wechsel lassen sich zuordnen → `PATCH activities/<id>/ {aero_positions}`; Verlauf der
    Grundposition je Rad über `aero-history/`). Gewicht: Fahrer im Konto
    (`rider_weight_kg` über `PATCH me/`), Rad im Rad-Formular (`weight_kg`), beide über
    `shared/utils/parse-weight.ts`.
    services/activity-service
    `models/ride-insights.ts` liest aus `GET /activities/` (liefert `track` als WKT und
    `weather_data`): Routenform (`route-glyph`), nass ab 0,5 mm/h im Stundenmittel,
    Monatsgruppen, Strichliste (`ride-tally`). `ride-row` ist die gemeinsame Zeile für Start
    und Fahrtenliste; die Herkunft steht nur auf der Fahrt-Seite. Die Fahrtenliste filtert nach
    Rad über `?rad=<id>|ohne` (für Liste **und** Strichliste). **Achtung:** der Endpoint liefert alle Fahrten samt Track ohne
    Pagination (~5 kB je Fahrt) — bei großen Konten im Backend kürzen, dann hier anpassen.
    Die Karte nutzt OpenFreeMap `dark`/`positron` passend zum Farbmodus (die bunte
    `liberty` erschlug die Einfärbung). Wind in **km/h** (Open-Meteo-Default).
    Die Karte (`components/map`) rendert die **fertigen `wind_segments` vom Backend**
    und interpoliert selbst nichts mehr. Früher schnitt sie den vereinfachten Track in
    Segmente und verteilte die Stundenwerte über den Segment-Index — das war falsch,
    weil RDP in Kurven viele und auf Geraden wenige Punkte behält.
    **Windprofil** (`components/wind-profile`, Logik in `models/wind-profile.ts`, getestet):
    die Fahrt über die Distanz abgerollt wie ein Höhenprofil, Gegenwind über, Rückenwind
    unter der Nulllinie, im Regen-Modus Niederschlag. Ersetzt die früheren Stunden-Charts für
    Wind und Regen (gleiche Aussage, andere Achse, liefen optisch auseinander); rechts bleibt
    nur Temperatur. Profil und Karte teilen sich `activeSegment` (`properties.index`, beidseitig
    gebunden): Zeigen/Tippen auf Balken oder Strecke hebt die Stelle auf der Karte mit Ring
    hervor, die Zahlen stehen **im Satz über dem Profil**, das Karten-Popup ist entfallen. Die
    km-Achse wird auf Stravas `distance_km` gestreckt, sonst nennt die Seite zwei Längen
    (GPS-Abschnitte summieren sich anders). Wind ist relativ zur Fahrt skaliert, Regen mit
    Untergrenze `RAIN_SCALE_FLOOR_MM` (sonst sieht Niesel wie Wolkenbruch aus) — Karte und
    Profil müssen dieselbe Skala benutzen. Der Befund in der Wetterzeile ("18 von 42 km gegen
    den Wind") erscheint nur bei `wind_source = stream`.
    `wind_source` steuert den Hinweis darunter: `coarse` = grobe Start-Ziel-Schätzung,
    `none` = keine Winddaten, Route neutral (Normalfall vor dem `recompute_wind`-Backfill).
    **Aufbau der Fahrt-Seite:** Kopf (Rad als Link, Herkunft, „Teilen“, „Bearbeiten“), Kennzahlen,
    Wetterzeile (`weatherSentence()`), „Verschleiß“, Strecke, Aerodynamik, Temperatur. Was
    fehlt, entfällt samt Abschnitt; ohne `moving_time` heißt der Schnitt „Schnitt mit Pausen“
    (`averageSpeed()`). Watt gibt es nur gemessen, Stravas Schätzung liefert der Server nicht.
    **Verschleiß:** `app-wear-impact` (`view="top"`: Satz und drei Teile), „Alle N Teile“ klappt
    die Bereiche (`view="areas"`) und den Verlauf auf. Lädt von selbst per `?numbers_only=true`
    (nie ein KI-Aufruf); `wearProblem` sagt, warum nichts dasteht (`pro`/`no_parts`/`failed`).
    **Ein** KI-Text je Fahrt, erst auf Knopfdruck, zu Fahrt und Verschleiß zusammen. Bei
    Regen als Ursache, aber < `WET_MM_PER_HOUR` während der Fahrt, heißt es „die nasse Straße“.
    **Bearbeiten** (`components/ride-edit-sheet`): Name, Rad samt „Kein Rad“, draußen/Rolle,
    löschen (nur nicht aus Strava). Schickt nur Geändertes; liegt die Fahrt auf Strava, ändert der
    Server sie dort mit und meldet in `strava_update`, was daraus wurde.
    **Alte Fahrten mitbringen** (`components/bring-rides`, `/app/activities/mitbringen`): ganze Archive von
    Garmin und Strava oder viele Dateien auf einmal. `services/ride-archive` (root, läuft weiter, während man
    sich umsieht) liest sie **auf dem Gerät** (`shared/utils/read-zip.ts` holt je Datei nur ihr Stück,
    `models/archive-files.ts` geht in Archive im Archiv), sucht mit `models/ride-scan.ts` die Radfahrten heraus
    und schickt nur die, die fehlen, einzeln mit `bulk=true`. Läufe, Schlaf und Fotos sieht der Server nie. Die
    `external_id` kommt aus dem Inhalt: dasselbe Archiv noch einmal geht dort weiter, wo es aufhörte. Name und
    Rad stehen bei Strava nur in `activities.csv` (`models/archive-notes.ts`, Überschriften in der Sprache des
    Kontos). `components/ride-years` zeigt jede Woche als Säule aus Lampen: gefunden ist matt, da ist hell.
    Ohne Angabe zum Rad wählt man selbst, „Kein Rad“ ist nie Vorgabe: ändern ginge nur Fahrt für Fahrt.
    **Apple Health und Health Connect** (nur Store-App, `services/health-rides`): eigene Plugins
    (`HealthPlugin.swift`/`.kt`, Beschreibung `core/native/health.ts`, Token `HEALTH`, im Browser `null`),
    weil die fertigen keine Strecken hergeben. Alle alten Fahrten laufen durch dieselbe Seite und denselben
    Dienst wie ein Archiv (`RideArchive.openHealth()`), neue holt `look()` beim Öffnen der App, sobald der
    Schalter unter „Verbindungen“ an ist. `models/health-ride.ts` macht daraus eine TCX, ohne Strecke mit
    Punkten ohne Ort. **Dieselbe Fahrt liegt dort oft mehrfach** (Uhr, Radcomputer, dritte App): was sich zur
    Hälfte überschneidet, ist eine, hier (`withoutDoubles()`) und auf dem Server (`ride_matching.py`).
    Liegt im Radcomputer noch eine Fahrt, wartet `look()`: deren Aufzeichnung ist die bessere. Schalter, Rad
    und schon Gesehenes liegen auf dem Gerät und gelten für ein Konto (`profile_id`). iOS verrät eine
    Ablehnung nicht, Android gibt Strecken nur her, wenn man sie in einem eigenen Fenster freigibt
    (`lockedRoute`), und nur solange die App vorn ist.
    **Eine Datei kommt herein** (`shared/services/incoming-files`), aus dem Formular oder aus einer anderen App:
    GPX ohne Uhrzeiten ist geplant und geht in die Vorschau des Radcomputers, eine Fahrt auf „Fahrt
    hinzufügen“, alles andere auf „Alte Fahrten mitbringen“. Testdateien baut `models/archive-samples.ts`.
    **Windfarben:** Gegenwind `--rain`, Rückenwind `--border-strong`, auf Karte und Profil gleich.
    Der **Verschleiß-Verlauf** (`components/wear-trace`, Logik in `models/wear-trace.ts`,
    getestet): gefahrene km gegen Verschleiß über die Distanz, schraffiert der Aufschlag
    (blau nur bei Regen, wie `wear-impact`). Liest `segment_extra_km` aus dem Backend und
    rechnet selbst nichts; endet auf gefahren + `extra_km`, also derselben Zahl wie der
    Satz der Aufschlüsselung. Teilt `activeSegment` mit Karte und Windprofil, und hat
    dieselben Spaltenbreiten wie das Windprofil, damit beide Zeichenflächen bündig stehen.
  app-maintenance/               — Kern-Domäne: Bikes → Baugruppen → Elemente, Verschleiß
    services/bike-service, pipes/(km, warn-class, warn-label)
    models/maintenance.models.ts — BikeList/BikeDetail, BikeAssembly, ComponentGroupCatalog,
                                   MaintenanceInterval, ComponentSlot, BikeComponent, ...
    **Der Wartungsbereich ist mobile first gebaut**: Basis-CSS gilt für schmale Screens,
    breitere bekommen Ausnahmen per `min-width` (nicht umgekehrt). Trefferflächen ≥ 44 px,
    Eingabefelder mit `font-size: 16px`, damit iOS beim Fokus nicht hineinzoomt.
    Die Navigationsleiste liegt **nicht** hier, sondern global in der App-Shell (siehe
    `shared/components/main-nav`).
    **Werkstattzeichnung** (`components/bike-blueprint`, Rechnung in
    `shared/utils/blueprint.ts`, getestet): das Rad als Illustration mit Hinweislinien zu
    jeder aktiven Baugruppe, darunter Tacho und Wetter als zwei Maßlinien desselben Teils
    (`largestWeatherGap`, bewusst nicht Bike-Gesamt-km gegen Teil-km). Der Punkt am Rad kommt
    aus `group_detail.category`/`.position`, **nie aus dem Namen**; Gruppen ohne festen Ort
    (`accessories`) bekommen keine Linie. Unter 860px Containerbreite (Container-Query)
    Nummern am Rad plus Liste, die zuerst nur Auffälliges zeigt. Landmarken (`LANDMARKS`,
    je Radtyp) müssen zu den Bildern in `public/bike-illustrations/` passen. Keine
    `vector-effect: non-scaling-stroke` auf den Linien: Chrome ignoriert damit `pathLength` und die Einzeichen-Animation zerfällt.
    **Die Radbilder** (`components/bike-art`, Dateien in `public/bike-illustrations/`, je
    1200 × 600 mit Alpha, gezeigt als 400 × 200) bestehen aus **zwei Hälften im selben Rahmen**:
    `<bike_type>-rear-<disc|rim|rim_bb>.webp` unten, `<bike_type>-front-<disc|rim>.webp`
    darüber. So zeigt jedes Rad seine eigene Bremskombination (`bike.brakes` vom Backend;
    `disc_cable` nimmt das Scheibenbild, `rim_bb` ist die Felgenbremse hinten am Tretlager).
    Nie ein Bild direkt einbinden, immer `app-bike-art`. Die Bremspunkte der Zeichnung folgen
    derselben Angabe (`brakePoint()`: Scheibe an der Nabe, Felge laut `rimBrakes`, Tretlager
    `CHAINSTAY_BRAKE`). Gesetzt werden die Bremsen über `brake-fields` (Bild plus zwei
    Auswahlen): im `bike-form-sheet` und im `brake-sheet`, das die Zeile `brake-row` öffnet. Die
    steht auf der Baugruppen-Seite jeder Bremse und in der Einrichtung (vor Kudo und bei den
    Bremsen) und nennt montierte Teile, die nicht zur Bremse passen (`slotsNotFitting()`). Davon
    hängt auch ab, welche Bremsteile der Katalog anbietet (`fetchGroups(bikeId)`). Die Naben liegen
    in jedem Bild auf (105,130) und (295,130), daran hängen Maßlinien und Bremspunkte. Neue
    Bilder brauchen dieselbe Lage und bleiben neutral grau: Farbe ist in der App Befund. Der
    dunkle Modus hebt die schwarzen Reifen über `--bike-art-filter` (styles.css) vom Grund ab. Die
    Maßlinien heißen nach dem Teil („Kette laut Tacho …", „mit Wetter … (+21 %)"); schmal nur
    die Kurzform, sonst schneidet die Linie sie ab. Der Rahmen der Zeichnung bleibt 1 px:
    die Umschaltung auf Beschriftung neben dem Rad hängt an 860 px Innenbreite.
    **Rad | Keller** ist die eine Linie, an der sich Wechseln und Anlegen abspielen
    (Bausteine `.g-axis`/`.g-tag`/`.g-cross-in-*` in `garage.css`): links am Rad (Fläche,
    Lime-Kante), rechts im Keller (nur gestrichelte Kontur), dazwischen eine
    Strich-Punkt-Achse. `components/rad-keller` ist der Inhalt der Seite **Laufräder**
    (`pages/wheels-page`), in der Bedienung unverändert; `buildBoard()` (`utils.ts`, getestet) nimmt alle Laufradsätze und
    **nur die Bereiche, von denen es eine zweite Instanz gibt** (z.B. zwei „Bremse hinten") —
    geparkte Bereiche waren vorher auf der Rad-Seite unsichtbar. Dieselbe Linie wiederholt
    sich als Lage-Leiste auf der Baugruppen-Seite (diese Instanz + ihre Geschwister), als
    Live-Vorschau im `wheelset-sheet` (der neue Satz steht auf der Seite, wo er landet) und in
    der Checkliste (angehakt = Rad-Optik, nicht angehakt = Keller-Optik).
    **Laufrad wechseln** (`components/switch-sheet`): die Server-Vorschau als Tauschliste,
    eine echte `<table>` mit den Spalten „Am Rad" | „Im Keller", die den **aktuellen** Stand
    zeigt; nach dem Wechsel ziehen die Einträge über die Achse (die einzige Animation des
    Bereichs, `CROSS_HOLD_MS`), erst dann schließt das Blatt. Schließen während des Haltens
    gilt als fertig gewechselt (`close()` → `switched`), sonst bliebe die Seite ungeladen.
    `buildSwapRows()` paart Laufräder über `group_name`, mitwechselnde Teile über den Platz;
    einseitige Wechsel bleiben als Zeile mit „nichts" stehen.
    **Verschleiß-Lineal** (`components/wear-meter`): Marken bei 80/100 %, Skala bis 125 %,
    als Reihe von Lampen (`litLamps()`, getestet), darüber eine **Bruchkante** (unterbrochene Achse) mit dem Vielfachen der Lebensdauer
    (`formatTimes()`: „3,5×“, ab 10 ganzzahlig) — vorher endete alles Überfällige in derselben
    Spitze, 3,5× und 7× sahen gleich aus; mit `[part]` schraffiert der Wetter-Aufschlag hinter dem Tacho-Stand
    (`tachoKm()`/`tachoRatio()`: nur wenn die Wetter-km die Ampel treiben; der Tacho-Stand kommt aus
    `wear_basis.tacho` und zählt damit denselben Zeitraum, nach einer Prüfung ab der Prüfung. Nie
    `wear_km` neben eine Zahl seit der Prüfung stellen). `DueItem.remaining` ("noch 709 km", "863 km drüber") ist die Zahl, nach der
    gehandelt wird; sie kommt wie `partDetail()` aus **`wear_basis`** vom Backend, nie aus
    `wear_km` gegen `effective_warn_km` (nach einer Freigabe stünde sonst „drüber“ neben Grün).
    `garageDue()` baut die Liste aus derselben Menge wie die Ampel, also samt Teilen ohne
    Baugruppe (`DueItem.assembly` ist dann `null`). `due-row` ist die
    Zeile der Tafel auf Start und Werkstatt. **„Erledigt" wirkt sofort**, dafür trägt der Toast
    „Rückgängig" (`NotificationService.show(..., action)`, 8 s; `DELETE intervals/<id>/log/`).
    **Showroom und Werkstatt:** ein Rad hat zwei Seiten, getrennt nach der Frage, mit der
    man kommt. Jede Ansicht beantwortet **eine** Frage, je tiefer, desto kleiner.
    `pages/showroom-page` (`bikes/:id`) beantwortet „wie steht das Rad da, und was hat es
    hinter sich?" und **verändert nichts**: Zeichnung, ein Befund-Satz mit dem Knopf „In die
    Werkstatt" daneben (`shared/utils/showroom.ts::bikeVerdict`, getestet; bewusst kein
    „fahrbereit", das weiß die App nicht; nennt die bald fälligen Dinge beim Namen),
    „Nächste Fahrt" (die `app-next-ride` des Dashboards, mit `[explain]`), die **Jahresbilanz**
    (`GET bikes/<id>/stats/`: km, Fahrten, nasse Fahrten, Wetteraufschlag der am stärksten
    getroffenen Kategorie je Treiber, Sätze in `showroom.ts::weatherBalance`), **„Zuletzt am
    Rad"** (die letzten drei Einträge aus `history/`) und Kudos Zustandsbericht. „Am Rad:
    Sommer-Satz" steht im Kopf (`BikeGarage.mountedSets`, auf beiden Seiten gleich, sonst springt der Umschalter).
    **Bewusst keine Liste fälliger Teile** — die ist die Tafel der Werkstatt. Vorher
    standen hier deren erste drei Zeilen, und das dringendste Teil erschien auf beiden
    Seiten zusammen sechs Mal (Zeichnung, Befund, Liste, Bericht, Tafel, Kachel). Was neu
    in den Showroom kommt, sollte etwas zeigen, das die Werkstatt nicht zeigt. Ein Rad ohne
    Teile schickt von hier in die Werkstatt.
    `pages/workshop-page` (`bikes/:id/werkstatt`) beantwortet „was muss ich tun?": oben
    die **Tafel „Zu tun"** (`.g-panel`, `components/todo-list`), **dieselbe wie auf der
    Startseite**, dort über alle Räder. `buildTodo()` (`todo.ts`, getestet) nimmt Gelbes und Rotes
    (`needsAttention()`) plus Grünes, das die nächste Fahrt nicht hält (mit Hinweis „nach der Fahrt
    am Sa überfällig"); ab sieben Posten die fünf dringendsten, der Rest hinter „Alle N anzeigen".
    Reihenfolge überall `sortByUrgency()`: überfällig, bald fällig, darin nach Tagen; km über
    `kmPerDay()` (90 Tage, aus `StravaService.activities`) umgerechnet, nur zum Sortieren. Je Zeile
    ein Knopf: „Prüfen" beim Teil (auch überfällig, so entschieden), „Erledigt" bei der Pflege;
    ein Tipp auf die Zeile öffnet das `part-sheet`, dessen Hauptaktion dem Zustand folgt.
    **„Rückgängig" gehört in `services/care-actions`** (root): der Toast überlebt Blatt und Seite,
    die gerade offene Seite lädt über `undone$` neu. Ersetzen zurücknehmen macht der Server
    (`undo-replace/`), die beim Ausmustern gelösten Kopplungen schickt der Client mit.
    Darunter die Orte am Rad als Kacheln
    (`.g-tile` mit Foto, `bike-closeup` zeigt die Stelle am Rad: Laufräder + jeder Bereich, Kachel
    nennt das Dringendste darin), „Ohne
    Baugruppe" nur wenn vorhanden, „Nicht am Rad" → Keller. Hier sitzt auch der
    Setup-Stepper für ein neues Rad (Radliste und Dashboard „Rad einrichten" führen hierher).
    Darunter `pages/wheels-page` (Rad | Keller) und `pages/cellar-page` (Laufradsätze, alle
    guten Einzelteile, Ausgemustertes samt einzelner Teile; Listen aus `shared/utils/cellar.ts`,
    getestet; „Aufziehen" wirkt sofort, ein Teil ohne Platz bekommt „Platz wählen") und `pages/history-page` (**Verlauf**,
    `GET bikes/<id>/history/`: `collapseSwitches()` macht aus den vier Zeilen eines Satzwechsels
    „Alu → Carbon gewechselt", rät bei mehreren Wechseln am selben Tag aber nicht; nach Monat gruppiert, Filter Alle/Tausch/Prüfung/Pflege,
    Zeilen führen zur Baugruppe; Sätze und Filter in `shared/utils/history.ts`, getestet —
    der Server liefert nur Daten). Die Baugruppen-Seite führt zurück in
    die Werkstatt. Seltenes (Rad bearbeiten/löschen) bleibt am Knopf „Bearbeiten“ oben rechts (`.g-top`).
    **Ein Zustand, vier Seiten:** `services/bike-garage` hält Laden, Ableitungen
    (`board`, `areas`, `due`, `openCount`, ...), offene Blätter und Aktionen. Bewusst
    **nicht** `providedIn: 'root'`, sondern `providers: [BikeGarage]` je Seite — jede lädt
    beim Öffnen frisch, zeigt bis dahin aber den zuletzt bekannten Stand
    (`BikeService.known*`), damit beim Umschalten nichts springt.
    `components/garage-sheets` rendert alle Blätter daraus (einmal ans Seitenende hängen),
    `components/bike-header` ist der Kopf von Showroom und Werkstatt mit dem Umschalter
    (`.g-seg`); die Zahl daran ist `openCount` (Überfälliges in Rot, sonst bald Fälliges in Gelb, nie die Summe).
    **Material** (Tokens in `src/styles.css`, Regeln in `docs/design.md` §3): das Foto (immer
    `g-dark g-photo`) mit Glas davor, darunter die Seite, flach zwischen Haarlinien. Wer ein Foto
    zeigt, setzt damit die Tokens seines Inhalts auf die dunklen Werte, Sonderregeln je Farbmodus
    braucht es nicht. Glow (`--glow-*`, `--text-glow-*`) nur auf Status und Hauptaktion, bewusst
    schwach; im hellen Modus unsichtbar. Diese Tokens nie `none` setzen — sie stehen in
    Schatten-Listen, dort macht `none` die ganze Deklaration ungültig.
    **Einbaudatum für alle Teile** gibt es an zwei Stellen: auf der Werkstatt-Seite fürs
    ganze Rad, auf der Baugruppen-Detailseite für diese eine Baugruppe (beide über
    `setInstalledAtForAll()`). Gedacht für den häufigsten Fall — das Rad wird angelegt,
    nachdem die Fahrten schon in der App sind. Der Client schickt nur das Datum; den
    km-Stand leitet der Server aus der Fahrt-Historie ab, damit Teile und
    Nutzungszeitraum dieselbe Zahl sehen. **„+ Element hinzufügen"** auf der
    Detailseite trägt ein vergessenes Teil oder Verbrauchsmaterial nach
    (`addAssemblyItem()`); die Auswahl zeigt nur, was in dieser Instanz noch fehlt.
    Die Detailseite hält Umbenennen, die Aktionsreihe (**Wechseln** / **Teile erneuern** /
    **Auflösen**), die `slot-card-component`-Zeilen mit km-/Tage-Balken, die
    `interval-row-component`-Zeilen und die dazugehörigen Dialoge. Sie sucht ihre
    Baugruppe aus der `assemblies/`-Antwort statt sie einzeln zu laden — die liefert
    nebenbei die geparkten Alternativen, die der Wechsel-Dialog braucht. Nach
    **Wechseln** und **Teile erneuern** wird zur Werkstatt zurücknavigiert: in beiden
    Fällen ist die aufgerufene Instanz danach nicht mehr die aktive (geparkt bzw.
    ausgemustert). `notFound()` fängt den Fall ab, dass die Id nach so einer Aktion oder
    einem Auflösen nicht mehr in der Antwort steht.
    **Teile-Blatt** (`part-sheet`): oben die Zahl aus `wear_basis`, darunter Tacho + Wetter;
    nie die Tacho-km gegen die Lebensdauer, sonst steht „1.303 von 2.000 km" neben „Überfällig".
    Überfällig ist „Durch neues ersetzen" die Hauptaktion (`part-form [replaces]`: erst das neue
    Teil anlegen und aufziehen, dann das alte ausmustern; scheitert das, liegt es im Keller).
    Geprüft wird nach `template_detail.measure_kind`: Kettenlehre, Restbelag in mm oder
    beschriebene Stufen, **nie ein freies Prozentfeld** (daraus lernt die Kalibrierung im
    Backend). `life-estimate/` schlägt die eigene Lebensdauer vor, übernommen als
    `custom_warn_km`.
    **Kettenpflege:** Wachs und Öl schließen sich aus (`lubesConflict()`, in Checkliste und
    „Teil oder Pflege hinzufügen"), Tauch- und Tropfwachs nicht. Vorhandenes bleibt stehen.
    **Vorne/hinten kommt aus dem Feld, nicht aus dem Namen**: `bike-diagram-component`
    liest `template_detail.position` (`front`/`rear`/leer). Vorher wurde die Seite per
    `display_name.includes('vorne')` erraten — ein umbenannter Slot landete damit auf dem
    Vorderrad, weil das der Fallback war, und die Kassette trug „hinten" nie im Namen.
    **„Teile erneuern" erscheint nur bei `group_detail.kind === 'assembly'`**
    (`assembly-card-component::isSwappableAssembly`). In einem Bereich wie Bremse oder
    Cockpit verschleißen die Teile unabhängig und werden pro Zeile einzeln getauscht; das
    Backend lehnt `swap` dort mit 400 ab. **„Wechseln" bleibt überall**: zwischen zwei
    vorhandenen Sätzen zu wechseln ist nicht destruktiv und hat reale Fälle außerhalb der
    Laufräder (zwei Bremsbelag-Sätze, deren Mischung zum Laufradsatz passen muss).
    **Angelegt wird nur an einer Stelle**: `AssemblyWizardComponent` (Werkstatt →
    „+ Baugruppe anlegen"). Der Wechsel-Dialog hatte dafür früher eine zweite, eigene
    `AssemblyChecklistComponent` — zwei Stellen mit unterschiedlicher Bedienung, an denen
    dasselbe entsteht. Ein im Assistenten angelegter zweiter Satz entsteht geparkt und
    lässt sich im Wechsel-Dialog aufziehen. Das 🗑 heißt jetzt „Gruppierung
    auflösen" — die Teile bleiben am Rad.
    **KI-Texte** gibt es an drei Stellen, alle nach demselben Muster: erst auf Klick
    laden (die Generierung kostet einen AI-Call und ist Zugabe, nicht Voraussetzung
    fürs Rendern), Zustände `loading` / `error` / `text` als Signals, Fehlermeldung aus
    `err.error.error` mit Fallback-Satz. Zwei davon sitzen pro Komponente im
    `slot-card-component` ("Warum?" → `weather-explanation`, "Wie prüfen?" →
    `check-instructions`), der dritte pro Bike direkt in `bike-condition-page`:
    **"Zustandsbericht"** (`GET bikes/<id>/condition-report/`) fasst alle montierten
    Komponenten zusammen, zeigt `generated_at` und bietet "Neu generieren"
    (`?refresh=true`). Der Server cacht ihn und erkennt Staleness selbst; die
    Komponente verwirft den lokal gehaltenen Text zusätzlich bei jedem `reload()`
    und beim Bike-Wechsel, sonst bliebe der Bericht des vorigen Zustands stehen.
    **Löschen** (🗑 in der Aktionsreihe, ersetzt Wechseln/Teile-erneuern durch eine
    Zwei-Klick-Inline-Bestätigung statt eines eigenen Dialogs — kein Overhead für eine
    Aktion, die man selten braucht) ruft das harte `DELETE assemblies/<id>/`: cascadiert
    auf Slots/Components/Intervalle/Nutzungsperioden, anders als "Ausmustern" bleibt keine
    Historie übrig. Genauso für geparkte Sätze im Abschnitt **"Geparkte Baugruppen"**
    (`parked_assemblies`: Montieren / Ausmustern / 🗑, Bestätigung analog in
    `bike-service-page` selbst statt in einer Kind-Komponente, da dort keine
    Card-pro-Item-Komponente existiert).
    Anlegen: **`assembly-wizard-component`** — Vollbild-Assistent, **ein Teil pro Schritt**
    (Gruppe wählen → Grunddaten → je ein Schritt je Teil/Pflege → Zusammenfassung). Jeder
    Schritt stellt genau eine Frage („ist das dran?") mit zwei großen Flächen; Marke,
    Modell und Lebensdauer stehen optional darunter, wenn die Antwort ja lautet, und die
    Vorauswahl kommt aus `default_in_group` — Durchtippen ohne Nachdenken ergibt also ein
    brauchbares Ergebnis. Löst den früheren `add-assembly-dialog-component` ab, der alle
    Templates gleichzeitig als Zeile mit drei Eingabefeldern zeigte: bei „Laufrad hinten"
    acht Zeilen mit bis zu 40 Feldern auf einmal, am Handy unbenutzbar. Aus der
    Zusammenfassung springt man per Tipp zurück in jeden Schritt.
    **Bewusst nicht** im Setup-Stepper und im Swap-Dialog verwendet: der Stepper läuft
    bereits eine Baugruppe pro Schritt, ein Teil pro Schritt ergäbe dort bei acht Gruppen
    über achtzig Schritte für ein neues Rad. Beide nutzen weiter
    `assembly-checklist-component`.
    Neues Bike ohne Komponenten → `bike-setup-stepper-component` (ein Schritt je empfohlener
    Baugruppe). Davor liegt **Kudo** (`kudo-intro-component`, Schritt 0): Hersteller +
    Baujahr → Modellauswahl → Vorbelegung aller Schritte. Jeder Modellvorschlag zeigt
    seine `spec` (Serienausstattung in Stichworten) — daran erkennt der Nutzer, ob es
    wirklich sein Rad ist. Beim Klick geht diese `spec` an Schritt 2 mit
    (`chooseModel(model, spec)` → `fetchKudoSetup(..., spec)`), damit die
    Teilevorbelegung an genau dem angeklickten Rad ankert statt den Modellnamen erneut
    zu interpretieren; freies Eintippen schickt einen Leerstring. Der Stepper reicht sie per
    `prefill`-Input an die `assembly-checklist-component` durch, die daraus ihre Zeilen
    vorbelegt und mit einem Confidence-Badge als Vorschlag markiert. Ablauf und
    Korrigierbarkeit bleiben identisch — Kudo füllt nur Felder vor, überspringen und
    überschreiben geht wie vorher.
    **Zwei Dialoge, die man nicht verwechseln darf:**
    `switch-assembly-dialog-component` = "Wechseln" — listet die geparkten Sätze *derselben*
    Gruppe zum Direktwechsel (→ `assemblies/<id>/activate/`, der bisherige wird geparkt und
    behält seinen km-Stand) und bietet darunter "Neuen Satz anlegen" an, das dieselbe
    `assembly-checklist-component` mit `activate=true` wiederverwendet. Damit hat der Wechsel
    endlich etwas vorzuschlagen — genau das fehlte vorher. Jede Alternative in der Liste hat
    ebenfalls ein 🗑 mit derselben Zwei-Klick-Bestätigung wie die Baugruppen-Karten
    (`DELETE assemblies/<id>/`) — ersetzt bei Bestätigung nur "Montieren" für diese eine
    Zeile, nicht den ganzen Dialog.
    `quick-change-dialog-component` = "Teile erneuern" (→ `assemblies/<id>/swap/`): ersetzt
    die verschlissenen Teile *dieses* Satzes, der alte wird dabei ausgemustert.
    Einzelteil weiter über `add-component-dialog-component` / `component-swap-dialog-component`.
    **"Vorhandene Komponente übernehmen"**: `assembly-checklist-component` bekommt vom
    Aufrufer (`bike-service-page` über `switch-assembly-dialog-component`, analog im
    `assembly-wizard-component`) die ungruppierten Slots des Bikes als
    `ungroupedSlots`-Input. Findet sich pro Teile-Zeile ein exakt passendes Template darunter
    (mit montiertem Teil), wird automatisch ein Übernehmen-Vorschlag angeboten ("Vorhandene
    Komponente übernehmen: Marke Modell · X km") statt der Marke/Modell-Felder — abwählbar,
    falls doch ein zweites neues Teil gewünscht ist. Der Payload trägt dann
    `existing_slot_id` statt `brand`/`model_name`; das Backend hängt den Slot per Umhängen in
    die neue Baugruppe (Verlauf bleibt erhalten, keine neue Component).

shared/
  components/notification-component — Toast-UI (liest NotificationService-Signal)
  services/navigation-service        — **alle Wege durch die App an einem Ort**.
                                       `nav.to.*()` liefert die Segmente für
                                       `[routerLink]`, `nav.goTo(...)` navigiert im Code;
                                       beide teilen dieselbe Definition. Vorher standen
                                       die Pfade als Literale verstreut und waren bereits
                                       auseinandergelaufen — dieselbe Bike-Seite hieß an
                                       einer Stelle `['/maintenance/bikes', id]`, an
                                       anderer `['/maintenance', 'bikes', id]`. Es gibt
                                       **keine** hartkodierten Routen mehr in Templates
                                       oder Komponenten; einzige Ausnahme ist
                                       `auth-guard`, der `createUrlTree` braucht (ein
                                       Guard gibt ein Ziel zurück, er springt nicht) —
                                       den Pfad holt auch er aus dem Service.
  components/stage                   — `app-stage`, Kopf fast jeder Seite (siehe „Bühne" oben);
                                       Bilder in `public/workshop/` aus `tools/landing-bike`
  components/landscape               — die Straße der Landing-Page als stehendes Bild
  components/workshop                — Werkstattbild hinter der Anmeldung. Füllt immer genau ein
                                       Fenster, weil `camera-pan` es deckungsgleich darüberlegt
  services/camera-pan                — Schwenk von der Landing-Page zur Anmeldung und zurück (Web
                                       Animations, räumt seine Ebene danach weg), nach dem
                                       Anmelden weiter in die App (`intoApp`)
  components/main-nav                — **App-Chrome**: am Handy Kopfzeile (Wortmarke +
                                       Benutzermenü) und Leiste unten, ab 960px eine
                                       Seitenleiste (`--rail`). Vier Ziele: Start ·
                                       Fahrten · Räder · Radcomputer. „Räder“ führt bei
                                       genau einem aktiven Rad direkt dorthin
                                       (`bikesLink`), zur Liste geht es dann über den
                                       Rückweg der Rad-Seite. `isAppRoute()` entscheidet
                                       auch das Layout in `core/app.html` (`.in-app`).
                                       Stößt `fetchUser()`/`fetchBikes()` selbst an.
                                       Liegt in der App-Shell (`core/app.html`), nicht im
                                       Wartungsbereich — sobald sie auf Fahrten und Start
                                       verweist, muss sie auch dort stehen bleiben, sonst
                                       führt der Weg aus der Wartung heraus in eine Seite
                                       ohne Rückweg. **Sichtbarkeit hängt an der Route,
                                       nicht am angemeldeten Nutzer**: `StravaService.user`
                                       wird erst befüllt, wenn eine Seite es anstößt, und
                                       die Wartungsseiten tun das nicht — die Leiste war
                                       dort beim Direktaufruf verschwunden. Ausgeblendet
                                       auf `/` (Landing-Page, per Sonderfall
                                       `url === '/'`), `/app/login`,
                                       `/app/strava-callback`.
                                       „Zustand" und „Werkstatt" brauchen ein Bike und sind
                                       ohne eins deaktiviert statt versteckt (eine Leiste,
                                       die ihre Anzahl ändert, springt); die Id kommt aus
                                       `bikeService.selectedBike`. Den Abstand nach unten
                                       setzt `core/app.css` global über `--nav-height`.
  components/user-menu               — Avatar-Knopf, öffnet das Benutzermenü: ein `<dialog>`
                                       mit den Seiten aus `app-account`, Kudos Pro und
                                       Abmelden. Unter 960 px gleitet es von rechts herein
                                       (wegwischbar), darüber steht es als Karte über dem
                                       Avatar. Ein Punkt am Avatar und an der Zeile, wenn
                                       etwas zu tun ist (keine oder unbestätigte Adresse).
    Liegt einmal im App-Chrome (`main-nav`), nicht mehr in Seiten-Headern: dort fehlte
    es auf den Fahrten und jeder Rad-Seite. Öffnet am Desktop nach oben.
  components/bottom-sheet            — der eine Rahmen für alles, was über einer Seite aufgeht
    (nativer `<dialog>`). Sperrt das Scrollen der Seite dahinter (`scroll-lock.ts`, gezählt für
    Blatt über Blatt), läuft nie quer und gibt den Fokus zurück (`utils/return-focus`). Keine eigenen Overlays mit `z-index` bauen: sie lägen
    unter einem offenen Blatt.
  components/confirm-action          — Knopf mit Rückfrage für alles ohne Zurück; die Folgen
    stehen als Inhalt darin.
  components/email-prompt-dialog     — fragt einmal pro Session nach der E-Mail, wenn
    `needs_email` gesetzt ist. Liegt in `core/app.html`, damit er unabhängig von der
    Landing-Route erscheint, nur nie über dem Radcomputer; „Später" merkt sich das in `sessionStorage` (nicht
    `localStorage` — sonst käme er nie wieder).
  components/load-error              — „ließ sich nicht laden" mit „Nochmal versuchen". Jede Seite
    prüft den Fehler **vor** „leer"; ihre Anfragen tragen `SKIP_ERROR_TOAST`. `loadFailure(err)`
    trennt 404 (`missing`, ohne Knopf) von allem anderen. Rezept in `docs/design.md`.
  components/skeleton                — Loading-Skeleton (variant: block/row/bar, count, height/width)
  pipes/abs
  services/device-notices            — Nachrichten auf dem Gerät (Web Push), höchstens eine am Tag.
                                       Meldet nur das Gerät an und ab, Inhalt und Uhrzeit macht das
                                       Backend (`app_notifications`). `public/sw.js` zeigt sie an
                                       und wird erst beim Einschalten angemeldet. `status()` kennt
                                       auch `needs-install` (iPhone: erst auf den Home-Bildschirm)
                                       und `blocked`; die Store-Apps können es noch nicht. Beim
                                       Abmelden geht erst das Gerät, dann das Konto (`forget()`).
                                       Eine angetippte Nachricht wechselt nie aus dem Radcomputer.
  services/notification-service, strava-service
  utils/share-file                   — Datei ans Teilen-Menü, sonst Download. Immer diesen Weg
                                       nehmen: in der Store-App kann die Webansicht (Android) beides
                                       nicht, dort läuft es über die Plugins Filesystem und Share
```

Jedes `app-*`-Feature hat eigene `components/`, `models/`, `services/`, `pipes/` —
self-contained, obwohl es keine NgModules gibt.

**Naming-Inkonsistenz (bekannt, nicht kritisch):** ältere `app-maintenance`-Komponenten
haben Ordner+Klasse mit `*Component`-Suffix (`SlotCardComponent`), neuere Features nicht
(`Dashboard`, `Login`, `ActivityList`). Bei neuem Code: kein `Component`-Suffix verwenden,
Konsistenz zu neueren Features halten.

## Radcomputer (`features/app-radcomputer/`)

Radcomputer für den Lenker (iPhone X mit iOS 16 in Bluefy, wegen Web Bluetooth):
Datenseiten, Powermeter/Pulsgurt per BLE, Navigation mit Abbiegehinweisen, Trainingsmodus
(ZWO/ERG/MRC), Aufzeichnung als TCX und Upload zu Strava. Kam aus einem eigenen Projekt
dazu und ist bewusst ein abgeschlossener Bereich mit eigener Bedienung:

- **Vollbild über Kudos Care.** `isFullscreenRoute()` (main-nav.ts) blendet Leiste und
  Fußzeile auf `/app/radcomputer` aus; `rc-shell` legt sich `position: fixed` darüber und
  bringt eigene Bedienung mit (☰ Menü · Runde · Start), Rückweg im Menü „Zu Kudos Care“.
- **Eigene Farben und Grundstile, nur unter `.rc`** (`radcomputer.css`, per `@import` in
  `styles.css`). Kudos und Radcomputer nutzen dieselben Variablennamen (`--bg`, `--muted`,
  `--ok` …) mit anderen Werten — Radcomputer-Regeln deshalb nie ohne `.rc`-Präfix global
  machen. Tag/Nacht setzt die Shell als `data-theme` auf sich, nicht aufs Dokument.
- **Gestaltung: wie die App, nur lauter.** Barlow Condensed (`--digits`) für Zahlen, Titel,
  Beschriftungen und Tasten, Barlow (`--text`) für Sätze; beide liegen im eigenen Bundle und sind
  mit der ersten Ansicht da, sonst springt die DIN des Geräts ein. Eigene, größere Stufen `--d-*`
  für die schmale Schrift. Titel in Versalien mit Linie (`.section-title`, mit Taste daneben
  `.section-line`), Schalter AN/AUS wie `.g-toggle` (`.check-row`). Grund bleibt reines Schwarz
  (Akku) bzw. Weiß (Sonne). Farben je eine Aufgabe: `--plate` (Limettenschild, am Tag mit
  schwarzer Kontur) = Hauptaktion, `--go` = Aufnahme läuft (am Tag Oliv, Lime trägt auf Weiß
  keinen Text), `--hold` = Auto-Pause/Abweichung vom Trainingsziel, `--warn` = Route
  verlassen/Fehler. Sensorzustand als Form (`.sense`: Ring aus, gestrichelt sucht, Punkt
  verbunden, Raute Fehler). Der Abbiegehinweis ist **ein** Bauteil, `nav/cue-sign.ts`: ein
  Wegweiser-Schild, dessen Spitze in die Abbiegerichtung zeigt (Shell-Streifen und Karte),
  bei verlassener Route rot. Neue Hinweis-Anzeigen nehmen dieses Schild, keine eigene Kopie.
  Leistungsfelder (Momentan, 3/10/30 s, Runde Ø) tragen die **Zonen-Leitlinie**: sieben
  Striche Z1–Z7 unter der Zahl, die aktuelle Zone als Block (`FieldReading.zone` aus
  `powerReading()`, gezeichnet in `ride/data-field.ts`) — dieselbe Sprache wie die
  Seitenanzeige. **Bewusst ohne Zonenfarben**: Die Linie folgt dem Aufnahmezustand wie die
  Ziffern (voll, Umriss, Gelb), sonst bräche die Regel „Farbe = Zustand“.
- **Ein Paket, kein Lazy Loading innerhalb.** `radcomputer.routes.ts` importiert alle Seiten
  statisch: unterwegs ohne Netz darf kein Seitenwechsel an einem fehlenden Chunk scheitern.
- **Pfade** in `core/paths.ts` (`RC`), analog zum NavigationService.
- **Speichern geht an Kudos Care, nicht an Strava** (`core/ride-sync.ts::save()` →
  `POST /api/activities/import/`, `source=recorder`). Je Fahrt eine UUID (`rideId()`, an
  `startedAt` festgemacht und im `localStorage`, übersteht also einen Neustart): ein zweiter
  Versuch nach einem Funkloch legt nichts doppelt an. Den Upload zu Strava macht danach das
  Backend mit derselben UUID; die Fertig-Ansicht fragt bis zu 2 min nach dem Stand
  (`fetchRideUpload`). Ohne Strava gibt es den Schalter „Auch zu Strava“ nicht, gespeichert
  wird trotzdem.
- **Fahrzeit ist nur, was gerollt wurde.** Ein stehendes Telefon meldet oft minutenlang keinen Ort: die
  Auto-Pause endet deshalb erst mit gemessenem Tempo oder Tritt, nie durch fehlendes GPS. Die Datei
  (`core/ride-stretches.ts`, getestet) lässt das Stehen vor und nach der Fahrt weg und beginnt nach jeder
  Pause einen neuen `<Track>`, sonst zählt Strava die Spanne vom ersten bis zum letzten Punkt. Versuche von
  ein paar Sekunden (`barelyRidden()`) gehen nicht von selbst zu Strava.
- **Ohne Konto losfahren.** Die Route hat `sessionGuard` (lässt jeden durch), nicht `authGuard`.
  `StravaService.signedOut()` sagt „Gast“ nur nach einer 401/403, nie im Funkloch: wer nur kein Netz
  hat, ist kein Gast. Gefragt wird nach dem Konto erst **nach** dem Speichern. Was mit dem Konto
  abgleicht (Einstellungen, Ziele, Trainings, Rad), hängt an `core/account-sync.ts::syncWithAccount()`:
  lädt beim Anmelden nach, räumt beim Abmelden auf, ruft für Gäste nichts ab. Neue Seiten hier
  müssen für Gäste etwas Sinnvolles zeigen, nie eine 401.
  **Ablage** (`shared/services/ride-outbox`): `RideSync.save()` gibt `{kind: 'saved'}` oder
  `{kind: 'kept', why: 'guest'|'offline'}` zurück. Aufgehobene Fahrten liegen in IndexedDB und gehen
  von selbst hoch, sobald jemand angemeldet ist und Netz hat (älteste zuerst, `external_id` verhindert
  Doppelte). `menu/save-account.ts` meldet mit dem **Code aus der Mail** an, weil der Link im
  Standardbrowser aufginge und die Fahrt hier liegt. Wetter für Gäste nur mit Zustimmung auf dem
  Gerät (`radcomputer.guestWeather`), sie reist beim Anlegen ins Konto mit.
  **Vor dem Verkaufsstart von Pro:** die Sperren prüfen nur `user()?.pro === false`, ein Gast hat
  keinen Stand und wäre damit frei.
- **Strava** über die Kudos-Session (`core/strava.ts` → `/api/radcomputer/*`, nur noch
  Routen). Der Login
  fragt `activity:write` und `read_all` direkt mit an (`STRAVA_SCOPE` in
  `strava-service.ts`, von Login und Radcomputer geteilt) — Strava ersetzt die Rechte bei
  jeder Anmeldung, ein Login mit kleinerem Scope nähme die Upload-Freigabe wieder weg.
  Strava lässt einzelne Rechte aber abwählen; nur dann erscheint „Upload bei Strava
  freischalten“ (gleicher Scope, `state=radcomputer`, der `StravaCallback` führt zurück in
  den Radcomputer). `GET /api/strava/me/` liefert `can_upload`/`private_routes`.
- **Angular 21 bleibt Pflicht**, solange der Radcomputer aufs iPhone X (Safari 16.6) muss:
  Angular 22 setzt Safari ≥ 17.2 voraus.
- **Seite vor der Fahrt** (`ride/start-check.ts`, Sätze in `ride/departure.ts`, getestet): steht als
  erste Fahrtseite (`RidePageKey` `start`), solange draußen noch keine Aufnahme läuft, statt leerer
  Felder. Beantwortet: Steht am Rad etwas an, wie ist der Wind (mit Route: wie viel davon von vorn),
  wie lange ist es hell. Der Radstand kommt aus `core/bike-check.ts`, derselben Antwort wie die Tafel
  der Werkstatt (`garageDue()`), ohne Netz gilt der gemerkte Stand mit Datum. Bewusst kein
  „fahrbereit“. Überfällig ist hier die Raute in `--warn`, bald fällig das Dreieck in `--hold`, in
  Ordnung bleibt ohne Farbe (Grün heißt Rückenwind). Das dort gewählte Rad (`RideBike.use()`) gilt
  fürs Speichern. GPS startet nur von selbst, wenn der Browser es schon erlaubt
  (`Gps.startIfAllowed()`). Vor dem Start steht die Bedienleiste immer, auch wenn sie ausgeblendet
  eingestellt ist.
- **Pause → Stop.** Pausiert wird aus „Runde“ die Taste „Weiter“ und aus der Hauptaste
  „Stop“. Stop beendet nicht sofort, sondern öffnet „Fahrt abschließen“ (`menu/save-page.ts`).
  **Gespeichert wird mit einem Tipp:** dieselbe Hauptaste heißt dort „Speichern“ und schickt das
  Formular ab (`form="rc-save"`), darüber steht in zwei Zeilen, was gespeichert wird. Alles Übrige
  liegt hinter „Ändern“; nur nach dem Rad fragt die Seite von selbst, wenn sie es nicht kennt.
  Hinter „Ändern“: Titel, Rad (aus `maintenance/bikes/`, alle aktiven, als Kudos-Id; das zuletzt
  gewählte wird vorgeschlagen), Art (`sport_type`, folgt dem Radtyp, bis man sie selbst
  wählt), Tags (Pendelfahrt, Rolle, Nicht im Feed), Beschreibung und „Auch zu Strava“.
  Darüber **Fahrtprofile** (`core/ride-profiles.ts`: Pendeln, Training, Ausfahrt, Locker,
  Rolle, Rennen): setzen die Strava-Tags, den Titel-Vorschlag und eine Beschreibung aus den
  Kennzahlen plus Spruch (nach der Startzeit gewählt, nicht zufällig). Eine selbst
  geschriebene Beschreibung fasst das Profil nicht an (`draft.descriptionAuto`); eine
  Profil-Beschreibung wird beim Speichern mit dem Endstand neu gebaut. Das zuletzt gewählte
  Profil wird vorgeschlagen. Der
  Entwurf liegt in `RideSync.draft`, damit er Seitenwechsel übersteht. Alles geht mit dem
  Import ans Backend; was Stravas Upload nicht kennt (Rad, Art, Feed), setzt das Backend
  nach dem Upload selbst. Danach bleibt die Seite stehen und zeigt das Ergebnis (Strecke,
  Zahlen, Tags, Upload-Stand, Links zur Fahrt und zu Strava), statt mit einem Toast auf die
  leere Fahrtseite zu springen. Bis dahin bleibt
  die Fahrt pausiert und lässt sich mit „Weiter“ fortsetzen. „Rennen“/„Training“ fehlen
  bewusst: `workout_type` ist in Stravas `UpdatableActivity` nicht dokumentiert.
- **Einstellungen** liegen im Konto (`GET|PUT /api/radcomputer/settings/`, snake_case,
  Mapping in `settings-store.ts::API_FIELDS`), `localStorage` hält nur die Offline-Kopie
  für den Start ohne Netz. Gespeichert wird erst nach dem ersten Abgleich (sonst
  überschreibt ein altes Gerät die Kontowerte) und entprellt; `stored: false` vom Server
  lädt die lokalen Werte einmalig hoch. **Geschickt werden nur geänderte Felder**, damit
  Laptop (Konto-Seiten) und Handy sich nicht überschreiben; `refresh()` holt beim Öffnen des
  Radcomputers, was woanders geändert wurde. Klingel, Pausenschwelle, Routendienst und
  Sitzpositionen stellt man unter `app-account` ein, die Einstellungen hier verlinken dorthin.
- **Feste Ziele** liegen nur noch im Konto, serverseitig verschlüsselt
  (`/api/radcomputer/places/`), **nicht** mehr im Browser — „Zuhause“ ist die
  Wohnadresse. Der alte Schlüssel `radcomputer.places.v1` wird beim ersten erfolgreichen
  Laden hochgeladen und gelöscht. Ohne Netz ist die Liste leer (`unavailable`); das Routen
  braucht ohnehin Internet.
- **Die laufende Fahrt liegt in `localStorage`, in Stücken** (`core/ride-recorder.ts`):
  Kopf `radcomputer.ride.v3` (Zustand, Zahlen, Runden) plus Track-Stücke
  `radcomputer.ride.v3.<n>` zu je 300 Punkten. Gesichert wird alle 5 s, dabei nur das
  wachsende Stück — vorher alle 20 s die komplette Fahrt (nach 3 h fast 1 MB je Sicherung).
  Erst die Stücke, dann der Kopf: scheitert ein Stück am vollen Speicher, verweist der alte
  Kopf nur auf vollständige. Ein hart beendeter Tab verliert höchstens die letzten Sekunden;
  das alte Format `v2` wird beim Start übernommen.
- **Datenseiten frei belegbar** (`ride/fields.ts`, Editor `menu/data-pages-page.ts`,
  `menue/einstellungen/datenseiten`): `FIELDS` ist das Register (Schlüssel, Gruppe, Einheit,
  `kind` für die Kacheln Wind und Klingel), `RideFields.readings` rechnet alle Werte einmal
  je Sekunde, `core/ride-metrics.ts` führt, was der Recorder nicht kennt (NP, kJ, Ø/Max-Puls,
  Ø-Kadenz ohne Rollphasen, Max-Tempo, Abstieg, Steigung, Steigrate) — aus dem Track, damit
  es nach dem Wiederherstellen stimmt. Gespeichert in `Settings.dataPages`, leer =
  `DEFAULT_PAGES` (die drei früheren festen Seiten). Unbekannte Schlüssel fallen still weg
  (`effectivePages`), das Backend prüft nur die Form. Raster: erstes Feld groß, Rest
  paarweise, ein übriges über die volle Breite (`pageLayout`), am Telefon quer in vier
  Spalten (`flatSpan`, sonst bliebe für die Ziffern keine Höhe). Die Ziffern skalieren über
  Container-Einheiten mit dem Feld, nicht mit dem Bildschirm. Musik und Benachrichtigungen
  anderer Apps gibt es als Feld nicht: dafür hat eine Webseite unter iOS keine Schnittstelle.
- **Aerodynamik live** (`core/aero.ts`, **markierte Kopie** von
  `kudos_care_backend/app_dashboard/api/aero.py`: Formel, Konstanten und Ruhe-Kriterien
  dort nachziehen; beide Tests rechnen 250 W/36 km/h → CdA 0,3513). Live gibt es **keinen
  absoluten CdA**, nur den Vergleich mit der Grundposition: der Fehler des Modellwinds ist
  ein fester Vektor und kürzt sich nur heraus, wenn beide Positionen **in derselben
  Richtung** gefahren werden. `AeroLive` sammelt deshalb während der Grundposition je
  45°-Sektor nicht überlappende ruhige Fenster (≤ 30 min alt) und vergleicht eine andere
  Position nur gegen den eigenen Sektor; fehlt er, schätzt `fitWindError()` den Windfehler,
  sobald die Grundposition in mehreren Richtungen gefahren wurde, sonst Zustand `no-ref` und
  **der Balken bleibt aus** (statt gegen die Gegenrichtung zu vergleichen). Zustände
  `off`/`base`/`no-ref`/`settling` (ausgegraut)/`ok`; die Anzeige ist geglättet, weil die
  GPS-Höhe rauscht. Radgewicht und Rollwiderstand kommen vom zuletzt gewählten Rad
  (`core/ride-bike.ts`, für unterwegs zwischengespeichert). Vergleich und Positionstest sind
  **Pro** (`AeroLive.locked`, gesperrt nur bei `pro === false`, nicht bei unbekanntem Stand);
  die Positionstaste bleibt frei. **Positionstaste** = Datenfeld `position` (`ride/position-tile.ts`,
  zwei Positionen: Tipp wechselt, mehr: große Auswahlflächen), Wert-Feld `aero`
  (`aeroReading()`), Balken `wind/aero-bar.ts` am linken Rand
  (der Windbalken steht rechts; beide sind Lampenreihen, `wind/lamp-bar.css`). Marken liegen in
  `RideRecorder.positions` (mitgesichert und wiederhergestellt), **nicht als Runden** (die
  gingen mit der TCX zu Strava); `ride-sync.ts` schickt sie als `aero_positions` (Sekunden ab
  dem ersten Trackpunkt, Grundposition an den Anfang, falls die erste Marke später liegt).
  Positionsliste in `Settings.aeroPositions` (Konto → Fahrer: vier feste Vorgaben aus
  `core/positions.ts`, umbenennbar, Grundposition = erste; leer = Bremsgriffe/Unterlenker). In
  den Einstellungen am Lenker unter Aerodynamik: „Datenseite Aero anlegen“ und der **Positionstest** (`core/aero-test.ts`): jede Position
  zweimal je Hälfte, zweite Hälfte gespiegelt (A-B-A-B | B-A-B-A), zur Halbzeit umdrehen,
  Ansage und Marke je Block, Streifen oben mit Restzeit (Tippen beendet).
- **Fahrtrichtung** (`core/heading.ts`): in Fahrt GPS-Kurs, unter ~7 km/h der Kompass des
  Telefons (`webkitCompassHeading`, sonst `deviceorientationabsolute`). Karte, Kompassnadel
  und Wind lesen `Heading.value`, nicht mehr `Gps.heading`. iOS gibt den Kompass erst nach
  `DeviceOrientationEvent.requestPermission()` aus einem Tipp frei — `enable()` hängt an
  Start/Weiter, am Kompassknopf und an den Einstellungen.
- **Regen** (`core/touch-lock.ts`, `ride/lock-overlay.ts`): Sperre über allem, entsperrt
  wird nur durch 1,2 s Halten auf dem Schloss. Die Shell blockt zusätzlich Pinch-Zoom
  (`gesturestart`), Doppeltipp und Kontextmenü, die Fahrtseite hat `touch-action: none`.
  Vollbild nur per Feature-Erkennung: iPhone-Browser erlauben es für Seiten nicht.
- **Ansagen** (`AudioFeedback.say()`): eigene Stimme aus Aufnahmen, vorab mit Piper erzeugt
  (Stimme „Thorsten“, CC0), damit sie ohne Netz und ohne Wartezeit kommen. `core/voice-phrases.ts`
  listet alle Stücke, `core/voice-pack.ts` setzt eine Ansage aus den längsten zusammen, die Datei
  liegt unter `public/voice/`. Fehlt ein Wort, spricht die Systemstimme die ganze Ansage; Namen
  (Straße, Ziel) lässt `short` weg. **Neuer Ansagetext → Wortliste ergänzen und Paket neu bauen**
  (`tools/voice/README.md`). Läuft über Web Audio: mischt sich mit Musik, auf dem iPhone im
  Stummmodus still.
- **Klingel**: `AudioFeedback.bell()` (Web Audio; mischt sich mit Musik, bleibt im
  iOS-Stummmodus aber still), als Taste in der Bedienleiste (`bellButton`), auf der Karte
  und als Datenfeld. 14 Klänge (`Settings.bellSound`, `core/bell-sounds.ts`): Aufnahmen
  (`BELL_SAMPLES`, `public/bell-sounds/<Schlüssel>.mp3`, auf laut gemastert) und erzeugte
  (`BELL_SHAPES`, Anschläge × Teiltöne); dieselben Schlüssel wie
  `RadcomputerSettings.BellSound` im Backend. Die eingestellte Aufnahme wird vorab geladen;
  fehlt sie nach 500 ms, klingelt der erzeugte Klang, stumm bleibt die Klingel nie. Ein
  zweiter Tipp stoppt nur den Eiswagen. Gewählt wird unter Konto → Radcomputer, mit
  Vorschau; das Sprachpaket lädt dabei nicht mit (`AudioFeedback.onBike`, setzt die Shell).
- **Die eigene Karte** (`nav/bike-map/`, `mapStyle: 'kudos'`, Vorgabe) zeichnet Vektorkacheln von
  OpenFreeMap selbst: `tile-decode.ts` holt aus dem OpenMapTiles-Schema nur, was ein Rad angeht
  (`roadKey()`), `map-style.ts` hält Farben, Breiten und ab welcher Stufe etwas erscheint,
  `draw-bike-map.ts` zeichnet. Namen stehen immer aufrecht und weichen Route und Standort aus
  (`Foreground`). `BikeTiles` nimmt erst die Kachel vom Gerät, dann das Netz, zur Not eine gröbere.
  Ohne Radwege oder Trinkbrunnen in OpenStreetMap steht dort auch nichts.
- **Karten ohne Netz** (`nav/bike-map/map-packs.ts`): „Route starten“ nimmt die Kacheln entlang der
  Strecke mit (`takeAlong()`, nicht bei Datensparmodus), die Umgebung lädt man in den Einstellungen.
  Kacheln liegen in der IndexedDB `kudos-map`, mehrere Ausschnitte teilen sie sich. **Nur
  OpenFreeMap erlaubt das Mitnehmen**, mit Grenzen (3.000 Kacheln, 50 MB, vier Anfragen zugleich,
  vom Nutzer ausgelöst); die Bilddienste verbieten es, also nie deren Kacheln sichern.
- **Bilddienste** (`nav/map-canvas.ts::TILE_SOURCES`): CyclOSM, OpenTopoMap, OSM. Antwortet einer
  nicht, springt die eigene Karte ein; wem die gezeigte Karte zu verdanken ist, sagt
  `MapCanvas.attribution()`. Über der höchsten Stufe eines Dienstes werden dessen Kacheln
  vergrößert, bei Zoom mit Nachkommastellen (Pinch) wird die Kachelstufe gerundet.
- **Sensoren verbinden sich von selbst** (`core/sensor-link.ts`): Leistungsmesser, Pulsgurt und Rolle
  werden nach dem ersten Mal gemerkt (`radcomputer.sensors.v1`, `radcomputer.trainer.v1`) und beim
  Öffnen gesucht. Vollständig geht das in der Store-App und in Browsern mit `getDevices()` und
  `watchAdvertisements()`, sonst braucht es je Öffnen einen Tipp.
- **Apple Watch** (`core/watch-link.ts`, Seite `menu/watch-page`, `menue/uhr`; Uhr-App in Swift unter
  `native/ios/App/KudosWatch`). Aufgezeichnet wird **nur am iPhone**: die Uhr misst den Puls, zeigt, was
  der Radcomputer schickt, tippt vor dem Abbiegen an und hat Start, Pause und Runde. Zwischen beiden läuft
  JSON, das Format steht **zweimal**: `core/watch-face.ts` und `Face.swift`. Die Takte ebenso
  (`watch-page.ts` und `Haptics.swift`): links dreimal doppelt, rechts sechsmal gleichmäßig. Zahlen und
  Sätze schickt das iPhone fertig, die Uhr rechnet nichts um. Ein Gurt hat Vorrang vor dem Puls der Uhr
  (`Sensors.hr`). Den Puls misst sie nur in einem Training, und davon kann auf einer Uhr nur eines laufen:
  von selbst öffnet sie sich deshalb erst, wenn jemand die Uhr-App schon einmal benutzt hat. Das Training
  landet in Apple Health, `HealthPlugin.swift` überspringt es beim Abholen (`isOurs`), sonst stünde die Fahrt
  doppelt da. `WATCH` ist außerhalb der iPhone-App `null`. Ohne Mac und Uhr ansehen: der Workflow „iOS App“
  fotografiert die Zustände aus `Demo.swift` im Simulator (Artefakt `watch-pictures`).
- **Nach dem Speichern** (`menu/ride-result.ts`, Sätze in `core/after-ride.ts`, getestet): was die
  Fahrt das am stärksten getroffene Teil gekostet hat und was jetzt ansteht, aus
  `GET activities/<id>/after-ride/`. Das ist frei, die Aufschlüsselung je Teil auf der Fahrt-Seite
  bleibt Pro. Die Formen `.mark[data-tone]` stehen dafür in `radcomputer.css`. Darüber steht das
  **Bild der Fahrt** (`menu/ride-picture`, siehe `app-picture`), gemacht aus der Aufzeichnung, bevor
  `clear()` sie leert; ist die Fahrt im Konto, kommt das Wetter nach.
- **Standort teilen** (`core/live-share.ts`, Seite `menu/live-page`, `menue/teilen`, getestet): schickt die
  laufende Fahrt alle 15 s (im Stehen jede Minute) an Kudos Care, aber nur mit Link, nie auf der Rolle
  und nie für Gäste. Solange jemand zusehen kann, steht die Nadel in der Statuszeile. **Was niemand
  sehen darf, verlässt das Gerät nicht:** die Umgebung des Starts (`core/live-track.ts`; der Kreis liegt
  um einen Rasterpunkt, sonst verrieten mehrere Fahrten seine Mitte) und jede Route aus Strava samt
  Rest und Ankunft (`NavRoute.fromStrava`, Policy §5.10). Der Server nennt, wie viele Punkte er hat
  (`have`), die nächste Nachricht erzählt ab dort; im Funkloch sammelt sich nichts an. Das Ende der
  Fahrt muss ankommen: `finish()` **vor** `ride.reset()` aufrufen, ohne Netz wartet es im
  `localStorage`. Die Ankunftszeit rechnet überall `nav/arrival.ts`.
- **Karte = Kamera** (`nav/map-camera.ts`, getestet): `rc-map` zeichnet, was `camera`
  (Mitte in Web-Mercator, Zoom, `bearing` = Kurs oben, `anchorY`) vorgibt; ohne Kamera die
  ganze Route (`fitCamera`). Gesten sitzen in `rc-map` selbst: ein Finger verschiebt, zwei
  zoomen und drehen (Drehen erst ab 12° Verdrehung), Mausrad zoomt; jede Geste setzt
  `camera` per `model()`. Ein Verschieben schluckt den folgenden `click`, sonst blendete die
  Fahrtseite die Leiste ein. Auf der Karte blättert Wischen **nicht** mehr (`ride-page`
  ignoriert Berührungen in `rc-map`), geblättert wird über Hinweis-Schild, Werteleiste und
  Seitenstriche. Kompassnadel und Windpfeil lesen die Drehung der Karte (`bearing`), nicht
  den Kurs.
- **Kartenseite** (`nav/map-view.ts`): folgt dem Standort und zoomt nach Tempo
  (`zoomForSpeed`: bis 12 km/h Stufe 17, bei 45 km/h 15, rund eine Minute Sicht nach vorn;
  `SpeedZoom` glättet das Tempo über ~8 s und rastet in Viertelstufen). Zustand in
  `RideView`, damit er das Blättern übersteht: `mapZoom` = Zoom von Hand per Taste, Karte
  fährt weiter mit; `mapFree` = verschoben/gedreht, Karte steht. Beides blendet
  „Zentrieren“ ein (`recenterMap()`: zurück zum Standort, Zoom wieder nach Tempo). Eine
  verschobene Karte kehrt nach 20 s ohne Eingriff von selbst zurück, aber nur in Fahrt.
  Die noch zu fahrende Strecke ist nach Wind gefärbt (`nav/route-wind.ts`, getestet): rot
  Gegenwind, grün Rückenwind, Seitenwind in der Grundfarbe, Einteilung aus `relativeWind`
  wie bei Windpfeil und -balken. Es gibt nur den aktuellen Wind am Standort, er gilt für die
  ganze Strecke. Ohne Windwert (keine Einwilligung, älter als 30 min) bleibt die Linie einfarbig.
- **Routenvorschau** (`nav/route-plan-page`): jede neue Route (GPX, Strava, Ziel, Demo)
  erscheint erst als Ebene über der Liste mit der ganzen Strecke, Länge, Hinweisen und dem
  Abstand zum Start; geführt wird erst nach „Route starten“. Dafür sind Laden und Starten
  in `RouteGuide` getrennt (`routeFromGpx`/`routeFromFile`/`plan` liefern nur die Route,
  `start()` übernimmt und sagt an); die laufende Route bleibt bis dahin unberührt. Die
  Neuberechnung unterwegs geht ohne Vorschau.
- **Anstiege** (`nav/climbs.ts`, getestet): aus den Höhen der Route (`RoutePoint.ele`, aus GPX und
  BRouter; OSRM liefert keine, dann bleibt alles weg). Gerechnet wird mit der Höhe abzüglich 2 %
  der Strecke, ein Anstieg ist der Weg vom Tal zum Gipfel darin; er zählt ab 300 m Länge, 25
  Höhenmetern und 3 %. `nav/climb-guide.ts` kennt den laufenden und den nächsten und schlägt die
  Anstiegsseite (`climb`, `nav/climb-view.ts`) von selbst auf, aber nur von einer Datenseite aus
  und je Anstieg einmal; oben geht es zur vorigen Seite zurück. Auf Karte und Training steht nur
  der Streifen. Streifen und Abbiegehinweis teilen sich einen Platz (`turnSoon`, 300 m). Das
  Höhenprofil (`nav/elevation-profile.ts`) bleibt ohne Steigungsfarben: Farbe heißt hier Zustand,
  die Steilheit steht als Zahl darunter. Eine Ansage fehlt, weil das Sprachpaket die Wörter nicht hat.
- **Rollentrainer** (`menue/rolle`, Plan: `docs/plaene/rollentrainer.md`). `core/trainer-protocols.ts`
  baut und liest nur Bytes (FTMS, Tacx FE-C, Wahoo, reine Leistung), `core/ble-link.ts` verdeckt
  Web Bluetooth und das native Plugin, `core/trainer.ts` hält die Verbindung und schickt immer nur
  die neueste Vorgabe. **`workout/trainer-control.ts` ist die einzige Stelle, die der Rolle Watt
  vorgibt**: sanfter Einstieg nach dem Antreten, loslassen bei Pause, freiem Schritt, Ende und
  sobald niemand tritt. ERG ist Pro (`pro === false` sperrt, offline läuft es weiter), Verbinden
  und Aufzeichnen frei. Ein eigener Leistungsmesser hat Vorrang vor den Watt der Rolle.
  **Drinnen** (`RideRecorder.indoor`) ist GPS aus, Strecke = Tempo der Rolle, Auto-Pause kommt
  vom Treten; umschalten geht nur vor der Fahrt. Die GPS-Sperre sitzt in `Gps.setBlocked()`
  (gesetzt nur von `RideRecorder`), damit auch Karte oder Routenplanung keine Standort-Abfrage
  auslösen. Felder für draußen filtert `ride/fields.ts::indoorPages()`; neue Felder dort einordnen.
  Ein Training startet über `workout/workout-start.ts`, das ohne Rolle erst fragt, wo gefahren
  wird; so lange ist „Start“ in der Leiste daneben gesperrt. Gespeicherte Trainings: `workout/workout-library.ts`
  (Konto, Kopie in `radcomputer.workouts.v1`, offline Geladenes wird nachgereicht). Das laufende
  Training liegt in `radcomputer.workout.v1` und übersteht ein Neuladen, die Rolle muss man dann
  neu verbinden. Fehlt sie mitten in der Fahrt (`ride.trainerMissing()`), steht oben „Rolle
  verbinden“; nach dem letzten gescheiterten Versuch (`trainer.lost`) pausiert die Fahrt.
  Ob und wie eine Fahrt auf der Rolle war, ändert man auf der Fahrt-Seite
  (`PATCH activities/<id>/ {indoor}`); welche Teile dabei zählen, entscheidet nur das Backend.
- `?demo` an der Adresse simuliert GPS, Sensoren und eine Rolle (Beispielroute/-training im Menü).

## Routing (`core/app.routes.ts`, `maintenances.routes.ts`)

- `''` → die öffentliche Landing-Page (lazy, `loadComponent`, ungeschützt) — das ist die
  Startseite von `kudoscare.marc-schaar.com`. `landingpage` bleibt als reiner
  Redirect auf `''` bestehen (alte Url). `/de`, `/en` und `/it` zeigen dieselbe Seite in dieser
  Sprache (`isLandingRoute()`).
- `pass/:token` → der öffentliche Rad-Pass (lazy, ungeschützt, ohne App-Leiste);
  `app/rad-uebernehmen` mit `authGuard`. `live/:token` → die geteilte Fahrt, ebenso. Wo jemand nur
  zu Besuch ist, sagt `isVisit()` in `core/app.ts` (keine E-Mail-Frage, kein Strava-Logo).
- Die eigentliche App liegt komplett unter **`app/`** (eigene Zeile in
  `app.routes.ts`, `children:`): `''` → redirect `login`, `login`/`strava-callback` → eager,
  `login/link` → lazy, alle drei ungeschützt, `dashboard` → eager, `authGuard`, `activities`/`activities/neu`/`activities/mitbringen`/`activity/:id`/`konto`
  samt `konto/fahrer|fahrer/stirnflaeche|radcomputer|verbindungen|strava|wahoo|daten` →
  lazy (`loadComponent`), `authGuard`, `maintenance` → `loadChildren` →
  `MAINTENANCE_ROUTES`, `radcomputer` → `loadChildren` → `RADCOMPUTER_ROUTES`, `sessionGuard`
  (Unterseiten `fahrt`, `menue`, `menue/route|training|rolle|teilen|uhr|speichern|einstellungen`). Kein Template/keine Komponente baut diese Pfade selbst
  zusammen — `shared/services/navigation-service` liefert sie bereits mit dem
  `app/`-Präfix, das ist die einzige Stelle, die eine Änderung hier kennen muss
  (Ausnahme: `login.ts` baut die Strava-`redirect_uri` clientseitig aus
  `environment.redirectUrl + '/app/strava-callback'`, weil das kein Router-Pfad ist).
- `maintenance` → `loadChildren` → `MAINTENANCE_ROUTES`, flach (Pfade relativ zu
  `app/maintenance/`): `''` = Bike-Liste, `bikes/:id` = **Showroom**,
  `bikes/:id/werkstatt` = **Werkstatt**, `bikes/:id/werkstatt/laufraeder` = **Laufräder**,
  `bikes/:id/pass` = **Rad-Pass** (Verkäufer),
  `bikes/:id/werkstatt/keller` = **Keller**, `bikes/:id/werkstatt/verlauf` = **Verlauf**,
  `bikes/:id/baugruppen/:assemblyId` = **Baugruppe**. Die alte Adresse
  `werkstatt/:assemblyId` leitet auf `baugruppen/` um und muss **hinter**
  `laufraeder`/`keller`/`verlauf` stehen, sonst hält sie die drei für eine Id. Alle
  Unterseiten liegen unter `bikes/:id`, damit „Räder" in der Navigation aktiv bleibt
  (`MainNav.area`, auch für `activity/:id` unter „Fahrten"). Ein Shell-Wrapper existiert hier **nicht**: die
  Navigationsleiste liegt global in `core/app.html`.
  **Achtung:** Parent-Route selbst ist nicht mit `authGuard` versehen — vor Änderungen
  an Maintenance-Routing prüfen, ob das beabsichtigt ist.

## API-Kommunikation & Auth

- Base-URL aus `src/environments/environment.ts` (dev: `http://localhost:8000/api`) bzw.
  `environment.prod.ts` (`/api`, same-origin via Nginx-Reverse-Proxy). Kein zentraler
  `ApiService` — jeder Feature-Service (`StravaService`, `BikeService`, `ActivityService`)
  injiziert `HttpClient` direkt.
- **Session-Cookie-Auth, kein JWT.** `provideHttpClient` nutzt zusätzlich
  `withXsrfConfiguration({cookieName:'csrftoken', headerName:'X-CSRFToken'})` (Django-CSRF-
  Konvention). `authInterceptor` setzt nur `withCredentials: true` — keine Token-Logik —,
  und wie `csrfInterceptor` **nur für die eigene API** (`core/interceptors/api-request.ts`).
  Vorher gingen Cookies und CSRF-Token an jede Anfrage, auch an BRouter/OSRM/Photon im
  Radcomputer; deren `Access-Control-Allow-Origin: *` lehnt der Browser mit Cookies ab, und
  keine Route kam zustande. Fremde Dienste brauchen keine Ausnahme mehr, nur neue eigene
  APIs unter einer anderen Basis-URL müssten in `isApiRequest` auftauchen.
  **Beim Debuggen von Auth-Problemen niemals einen `Authorization`-Header vorschlagen.**
  **Wichtig — `withXsrfConfiguration` allein reicht im lokalen Dev-Betrieb NICHT:**
  Angulars eingebauter `HttpXsrfInterceptor` haengt den Header laut eigener Quelle nur an,
  wenn Request- und Seiten-Origin identisch sind (`new URL(req.url).origin ===
  new URL(location.href).origin`) — bei Produktion stimmt das (`environment.prod.ts`:
  `apiUrl: '/api'`, relativ, selbe Origin via Reverse-Proxy), aber lokal ist `apiUrl`
  absolut (`http://localhost:8000/api`, andere Origin als der Angular-Dev-Server) und der
  Header blieb bislang komplett weg — jeder POST/PATCH/DELETE scheiterte lokal an Djangos
  CSRF-Pruefung ("CSRF token missing"), obwohl das (nicht-HttpOnly) `csrftoken`-Cookie im
  Browser lag. `csrf-interceptor` behebt das: liest das Cookie selbst und setzt den Header
  unabhängig von der Origin (das von Django empfohlene Muster für eine getrennt gehostete
  SPA). Gefunden erst beim Durchklicken der echten UI mit einem Browser (Playwright) — reine
  API-Testskripte gegen `django.test.Client`/`requests` hatten das nie bemerkt, weil sie
  Angulars HttpClient/Interceptor-Kette gar nicht durchlaufen. **Bei "funktioniert lokal
  nicht, in Produktion schon"-Berichten zu POST/PATCH/DELETE zuerst hier nachsehen.**
- Login: `Login`-Component (`/app/login`) schickt per `requestEmailLink()` einen
  Anmeldelink (zugleich Registrierung; das Backend antwortet für bekannte und unbekannte
  Adressen gleich), meldet per `passwordLogin()` an oder leitet über
  `stravaAuthorizeUrl()` zu Strava. `StravaCallback` (`/app/strava-callback`) liest
  `code`/`scope`/`state`/`error`, verbindet (eingeloggt) oder meldet an (siehe app-login
  oben). Fehler der Anmelde-Aufrufe zeigen die Seiten selbst (`SKIP_ERROR_TOAST`).
  **Nach jedem Login den echten User laden** (`setLoggedInUser()` merkt sich nur den Namen
  und ruft `fetchUser()`): früher stand dort ein Platzhalter-User, den nie jemand ersetzte,
  weil authGuard und Navigation nur bei leerem `user()` laden — nach dem Strava-Login fehlten
  dadurch E-Mail, Einwilligungen und `can_upload`. `fetchUser()` ist leise
  (`SKIP_ERROR_TOAST`), weil er zugleich der Session-Check ist; eine 401 dort ist erwartet.
  Passwortfelder hüllt `shared/components/password-reveal` ein (Anzeigen-Knopf, das Input
  bleibt das der Seite).
- `StravaService.user` (aus `GET /strava/me/`) trägt `athlete_id` (`null` ohne Strava),
  `strava_connected`, `email`, `login_email`, `email_verified`, `has_password`,
  `auto_upload_to_strava`, die Einwilligungen und `can_upload`/`private_routes`;
  `updateSettings()` schreibt per `PATCH /strava/me/` zurück. `firstname` kommt weiterhin
  nicht vom Backend, sondern aus dem `localStorage`-Cache (ohne Strava gibt es keinen).
  Ohne Strava keine Sync-Aufrufe (Dashboard zeigt dann „Fahrt hinzufügen“), sonst endeten
  sie in 403 `strava_not_connected`.
- Fahrten ohne Strava: `AddRide` (`/app/activities/neu`) importiert eine Datei oder legt
  eine Fahrt von Hand an, mit einer UUID je Seite gegen Doppelanlagen; 409
  `duplicate_ride` verlinkt die vorhandene Fahrt, 400 `not_cycling` bietet „Trotzdem als Radfahrt
  speichern“ an (`any_sport`). Fahrtenliste und Detailseite zeigen die
  Herkunft (`source`) und den Upload-Stand; auf der Detailseite „Erneut hochladen“ und
  „Fahrt löschen“ (nur selbst erfasste).
- `authGuard` (`features/app-login/guard/auth-guard.ts`): wenn `stravaService.user()`
  gesetzt ist → erlaubt; sonst `GET /strava/me/` (via Session-Cookie), Erfolg → erlaubt,
  Fehler → Redirect `/login`. `sessionGuard` daneben wartet höchstens 4 s auf dieselbe Antwort und
  lässt immer durch (Radcomputer, auch ohne Konto).
- `errorInterceptor` fängt alle `HttpErrorResponse`s global ab, zeigt deutschen Toast via
  `NotificationService`, wirft danach weiter. Fehler beim Laden einer Seite zeigt sie selbst
  (`app-load-error`, `SKIP_ERROR_TOAST`).

## State Management

Signal-basierte Root-Services sind der durchgängige Pattern:
- `StravaService.user/activities/syncing`, `BikeService.bikes/selectedBike/selectedSlot/templates`,
  `ActivityService.activityData`, `NotificationService.notification`.
- Components lesen Signals direkt in Templates, nutzen `computed()` (z. B. `Dashboard`:
  `activeBikes`, `criticalCount`, `warnCount`, `totalDistanceKm`, `recentActivities`) und
  `effect()` für Reaktionen auf State-Änderungen.
- HTTP-Calls liefern Observables (`http.get(...).pipe(tap(res => signal.set(res)))`),
  Components `.subscribe()`n meist in `ngOnInit`. RxJS = Transport-Layer, Signals = State-Layer.
- `StravaService` pollt Sync-Status via `interval(3000).pipe(switchMap(...), takeWhile(...))`.

## Bekannte Quirks

- `BikeService` enthält einen großen hardcodierten Mock-Data-Block (`mokedBikes`) hinter
  `private devMode = false`. Toter/Dev-only Code — beim Anfassen von `BikeService` im
  Hinterkopf behalten, ggf. zur Entfernung vorschlagen.
- `environment.ts` (dev) hat `production: true` gesetzt (wirkt wie Copy-Paste-Fehler) —
  der tatsächliche Prod/Dev-Switch läuft über Angular `fileReplacements`, nicht über dieses
  Flag. Vor Verwendung des Flags im Code prüfen, ob das gewollt ist.

## Testing

Vitest, Specs co-located (`*.spec.ts` neben Source), Standard-Angular-CLI-`TestBed`-Pattern.
Einzelnes Feature: `npx ng test --watch=false --include="src/app/features/app-landing/**/*.spec.ts"`.

**Stand:** 13 der 28 Spec-Dateien schlagen fehl — allesamt generierte
"should be created"-Stubs, denen `provideHttpClient`/Router-Provider fehlen bzw. die
Komponenten mit `required`-Inputs oder WebGL-Abhaengigkeit instanziieren
(`map.spec.ts` scheitert an "Failed to initialize WebGL", weil jsdom kein WebGL hat).
Das sind Scaffold-Altlasten, keine echten Regressionen — aber sie machen `npm test` als
Signal wertlos. Bei neuen Features echte Assertions schreiben statt Scaffold uebernehmen;
die Stubs sollten mittelfristig entweder mit Providern versorgt oder geloescht werden.

## Deployment

`.github/workflows/deploy.yml`: Push auf `main` → `npm run build -- --configuration
production` → SCP von `dist/kudos-care/browser/*` auf Server → Nginx-Restart. Nginx
reverse-proxied vermutlich `/api` auf das Django-Backend (same-origin, passend zu
`environment.prod.ts`).

---

## Pflege dieser Datei

Diese Datei soll mit dem Projekt mitwachsen. Wenn sich während einer Session etwas als
falsch/veraltet herausstellt, oder ein neues Feature/eine neue Route/ein wichtiges Pattern
hinzukommt, aktualisiere den passenden Abschnitt oben (nicht nur anhängen, sondern die
Doku korrigieren). Keine Secrets, keine Task-spezifischen Details, keine chronologischen
Change-Logs — nur dauerhaft gültiges Architektur-/Konventionswissen.
