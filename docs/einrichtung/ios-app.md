# iPhone-App über TestFlight

Die iOS-App ist dieselbe Capacitor-Hülle wie die Android-App (siehe `android-app.md`) und
liegt unter `native/ios`. Lokal gibt es keinen Mac. Deshalb baut der GitHub-Workflow
**„iOS App“** auf einem macOS-Runner und lädt die App zu TestFlight hoch. Von dort
installierst du sie auf deinem iPhone.

## Einmalig einrichten

1. **Apple Developer Program** beitreten: https://developer.apple.com/programs/
   - Kosten: 99 $ im Jahr.
   - Als Einzelperson; die Freischaltung dauert meist ein bis zwei Tage.
2. **Team-ID** notieren: https://developer.apple.com/account → Mitgliedschaft → „Team ID“
   (zehn Zeichen).
3. **Bundle-ID registrieren:** Certificates, Identifiers & Profiles → Identifiers → „+“ →
   App IDs → App.
   - Bundle-ID: `com.marcschaar.kudoscare`, explizit.
   - Capability **HealthKit** anhaken (Fahrten aus Apple Health). „Clinical Health Records“ und
     „Background Delivery“ bleiben aus. Gibt es die Bundle-ID schon: dort anklicken, HealthKit
     anhaken, speichern. Fehlt der Haken, scheitert das Archivieren mit einer Meldung zum Profil.
   - Auf demselben Weg eine **zweite Bundle-ID für die Uhr**: `com.marcschaar.kudoscare.watchkitapp`,
     explizit, ebenfalls mit **HealthKit**. Die App für die Apple Watch steckt in der iPhone-App und
     braucht in App Store Connect keinen eigenen Eintrag.
4. **App in App Store Connect anlegen:** https://appstoreconnect.apple.com → Apps → „+“ → Neue
   App.
   - Plattform: iOS
   - Name: Kudos Care
   - Sprache: Deutsch
   - Bundle-ID: die von eben
   - SKU: frei, z. B. `kudoscare`
5. **API-Schlüssel für den Workflow:** App Store Connect → Benutzer und Zugriff →
   Integrationen → App Store Connect API → Team-Schlüssel → „+“.
   - Name: `GitHub`, Rolle **Admin**. Die Rolle braucht der Workflow, damit er Zertifikat
     und Profil selbst anlegen darf.
   - Die `.p8`-Datei herunterladen. Das geht **nur einmal**, also ins Backup damit.
   - Notieren: **Key ID** und **Issuer ID** (oben auf der Seite).
6. **GitHub-Secrets** im Repo `kudos-care`: Settings → Secrets and variables → Actions →
   „New repository secret“:

   | Secret | Wert |
   | --- | --- |
   | `APPLE_TEAM_ID` | die Team-ID |
   | `ASC_KEY_ID` | die Key ID |
   | `ASC_ISSUER_ID` | die Issuer ID |
   | `ASC_KEY_P8` | der komplette Inhalt der `.p8`-Datei, inklusive der `-----BEGIN…`-Zeilen |

## Server vorbereiten

Die iPhone-App lädt ihre Seiten von `capacitor://localhost`. Diese Herkunft muss der Server
erlauben, so wie `https://localhost` für Android. In der Server-`.env`:

```
CORS_ALLOWED_ORIGINS=…,https://localhost,capacitor://localhost
```

Danach die Dienste neu starten. Angemeldet wird über den Session-Header, nicht über
Cookies; die blockiert iOS sonst ganz (Backend `app_auth/app_session.py`).

## Bauen und aufs iPhone

1. GitHub → Actions → **„iOS App“** → „Run workflow“ mit `upload` angehakt. Das dauert etwa
   15–25 Minuten.
2. App Store Connect → Kudos Care → TestFlight: Nach ein paar Minuten Verarbeitung steht
   dort der Build.
3. Unter „Interne Tests“ eine Gruppe anlegen und dich selbst hinzufügen. Interne Tester
   brauchen keine Prüfung durch Apple.
4. Auf dem iPhone die App **TestFlight** aus dem App Store installieren, mit derselben
   Apple-ID anmelden. Kudos Care erscheint dort, „Installieren“.

Jeder weitere Lauf lädt einen neuen Build hoch; die Build-Nummer ist die Laufnummer des
Workflows. TestFlight-Builds laufen nach 90 Tagen ab.

Bei PRs, die die App betreffen, baut der Workflow nur für den Simulator. Das prüft, ob
alles kompiliert, und braucht keine Secrets.

## Auf dem iPhone prüfen

Dieselbe Liste wie in `android-app.md`, „Auf dem Handy prüfen“. Speziell für iOS:

- **Standort:** iOS fragt erst „Beim Verwenden“. Für die Aufzeichnung bei ausgeschaltetem
  Bildschirm später „Immer“ erlauben (Einstellungen → Kudos Care → Standort). Ob die
  Strecke mit gesperrtem Bildschirm lückenlos bleibt, ist der wichtigste Test.
- **Bluetooth:** Leistungsmesser verbinden. Im Browser ging das auf dem iPhone bisher gar
  nicht, das ist der Hauptgewinn der App.
- **Apple Health:** Fahrten → Alte Fahrten mitbringen → „Aus Apple Health“. Im Fenster von Apple
  alles erlauben. Prüfen: Stimmen Zahl und Kilometer, haben Fahrten der Apple Watch eine Karte? Danach
  eine neue Fahrt mit der Uhr aufzeichnen und die App öffnen: Sie kommt von selbst.

## Auf der Apple Watch prüfen

Braucht eine Uhr mit watchOS 9 oder neuer. Die App kommt mit der iPhone-App: Auf dem iPhone die App
„Watch“ öffnen, unten bei den verfügbaren Apps Kudos Care installieren. Der Simulator kann weder
Puls noch Tippen, deshalb ist das hier noch nie echt gelaufen. Der Reihe nach:

1. Kudos Care auf der Uhr öffnen. Sie fragt nach Apple Health: alles erlauben. Danach steht dort
   „Bereit“, solange der Radcomputer auf dem iPhone offen ist.
2. Radcomputer → Menü → „Apple Watch“: Bei „Links“ und „Rechts“ auf „Spüren“ tippen. Lassen sich die
   beiden am Lenker unterscheiden, ohne hinzusehen?
3. Losfahren am iPhone. Die Uhr soll von selbst aufgehen und nach ein paar Sekunden den Puls zeigen,
   auf beiden Geräten denselben. Oben im Radcomputer steht dabei „Uhr“.
4. **Der wichtigste Test:** eine Route starten, das iPhone mit gesperrtem Bildschirm in die
   Trikottasche, den Arm unten lassen. Kommt jedes Abbiegen an, und rechtzeitig? Bleibt der Puls in
   der Aufzeichnung ohne Lücken?
5. Runde, Pause und Weiter auf der Uhr drücken (die Tasten liegen links, also nach rechts wischen). Jede Taste soll in höchstens
   einer Sekunde quittiert sein.
6. Fahrt speichern. In der App „Fitness“ steht sie als Radfahren, in Kudos Care nur einmal. Holt sich
   Strava deine Trainings aus Apple Health: Steht sie dort doppelt, im Radcomputer unter „Apple Watch“
   „Fahrt auch in Apple Health sichern“ ausschalten.

Bleibt bei 4 etwas aus, schreib mir dazu, ob die Uhr „iPhone antwortet nicht“ gezeigt hat.

## Noch offen

- **Bilder der Uhr für den Store:** hat eine App eine Uhr-App, will App Store Connect auch davon
  Bilder. Der Workflow „iOS App“ macht sie bei jedem Lauf im Simulator (Artefakt `watch-pictures`).
- **App-Datenschutz in App Store Connect** (vor dem Eintrag im Store): unter „Gesundheit und
  Fitness“ die Fitnessdaten und wegen des Pulses auch die Gesundheitsdaten angeben, verknüpft mit dem
  Konto, nur für die Funktion der App, kein Tracking.
- **Universal Links** (Strava-Login, Wahoo und Mail-Links öffnen die App). Dafür braucht es die
  Capability „Associated Domains“ an der Bundle-ID, die Datei
  `/.well-known/apple-app-site-association` auf der Domain (mit Team-ID) und eine
  Entitlements-Datei. Kommt zusammen mit den Android App Links. Bis dahin gilt: mit
  Passwort anmelden, Strava und Wahoo im Browser verbinden.
- **Sign in with Apple:** Pflicht vor dem App-Store-Eintrag, weil es einen Strava-Login
  gibt (Guideline 4.8). Für TestFlight intern nicht nötig.
- **Startbild:** bisher die Vorgabe von Capacitor. Das Icon ist das K von Kudos Care, auch auf der Uhr.
- **Kauf in der App** (StoreKit über RevenueCat) statt Paddle, vor dem App-Store-Eintrag.
