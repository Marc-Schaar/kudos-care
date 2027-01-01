# Android-App (Capacitor)

Phase 3 aus `docs/plaene/monetarisierung.md`. Die Store-App ist eine Capacitor-Hülle um die
bestehende Angular-App. Die Seiten liegen in der App und funktionieren damit auch ohne Netz
im Radcomputer, die API bleibt auf dem Server.

## Was in der App anders ist

| Thema | Browser | App |
| --- | --- | --- |
| Anmeldung | Session-Cookie + CSRF | dieselbe Session im Header `X-Kudos-Session` (Backend `app_auth/app_session.py`, Frontend `appSessionInterceptor`) |
| GPS | `navigator.geolocation`, endet bei ausgeschaltetem Bildschirm | `@capacitor-community/background-geolocation`, Vordergrunddienst mit Benachrichtigung „Kudos Care zeichnet auf“ |
| Leistungsmesser / Puls | Web Bluetooth (iPhone nur in Bluefy) | `@capacitor-community/bluetooth-le` |
| Strava-Login | `oauth/authorize` | `oauth/mobile/authorize` (öffnet die Strava-App), zurück per App Link |
| Links aus Mails | öffnen die Seite | öffnen per App Link die App |

Erkannt wird die App über `isNativeApp()` bzw. das Token `IS_NATIVE_APP`
(`src/app/core/native/`).

## Bauen

- **APK zum Ausprobieren:** GitHub → Actions → „Android App“ → „Run workflow“. Läuft auch
  automatisch bei PRs, die die App betreffen. Das Ergebnis `kudos-care-debug-apk` lädst du
  herunter und installierst es auf dem Handy. Dafür musst du in den Android-Einstellungen
  die Installation aus unbekannten Quellen erlauben.
- **Lokal:** `npm run build:app` baut die Seiten mit der Konfiguration `app` und kopiert sie
  nach `native/android/` (und `native/ios/`). Zum Öffnen und Starten brauchst du Android Studio, das lokal noch nicht
  installiert ist.

**Patch:** `@capacitor-community/background-geolocation` 1.3.2 nutzt noch
`proguard-android.txt`, was das Android-Build-Werkzeug 9 ablehnt. `patches/` korrigiert das
beim `npm install` (`patch-package`, `postinstall`). Bei einem Update des Plugins prüfen, ob
der Patch noch nötig ist. Die Capacitor-CLI braucht Node 24.

## Bevor die App mit dem Server spricht

1. **CORS.** In der Server-`.env` `https://localhost` zu `CORS_ALLOWED_ORIGINS` hinzufügen
   (kommagetrennt). Danach die Dienste neu starten. Ohne diesen Eintrag blockiert die
   WebView jede API-Antwort.
2. **Deploy des Backends** mit `app_session.py`. Ohne ihn setzt der Server Cookies, die die
   App nicht zurückbekommt; Anmelden klappt dann scheinbar, bleibt aber nicht bestehen.

Danach funktionieren die Anmeldung mit **Passwort** und alles, was nach der Anmeldung
kommt.

## App Links (Strava-Login und Mail-Links)

Damit `https://kudoscare.marc-schaar.com/app/strava-callback`, `/app/wahoo-callback` und `/app/login/link` die App
öffnen statt des Browsers, muss die Domain der App das erlauben:

1. Einen **Signaturschlüssel** anlegen (Upload-Key für Google Play):
   ```
   keytool -genkeypair -v -keystore kudos-upload.jks -alias kudos -keyalg RSA -keysize 2048 -validity 10000
   ```
   Die Datei und das Passwort gehören ins Backup, **nicht ins Repo**. Für den Workflow
   kommen sie später als GitHub-Secrets dazu.
2. Den SHA-256-Fingerabdruck auslesen:
   `keytool -list -v -keystore kudos-upload.jks -alias kudos`. Mit Google Play App
   Signing kommt zusätzlich der Fingerabdruck aus der Play Console dazu.
3. Im Frontend `public/.well-known/assetlinks.json` anlegen, ausgeliefert unter
   `https://kudoscare.marc-schaar.com/.well-known/assetlinks.json`:
   ```json
   [{
     "relation": ["delegate_permission/common.handle_all_urls"],
     "target": {
       "namespace": "android_app",
       "package_name": "com.marcschaar.kudoscare",
       "sha256_cert_fingerprints": ["AB:CD:…"]
     }
   }]
   ```

**Bis dahin:** Der Strava-Login in der App landet nach der Freigabe im Browser statt in der
App. Mit Passwort oder Mail-Code anmelden und Strava danach im Browser verbinden geht
trotzdem.

## Auf dem Handy prüfen

Nichts davon ist bisher auf einem echten Gerät gelaufen. Durchgehen:

1. Mit Passwort anmelden, App schließen und wieder öffnen: Du bist noch angemeldet.
2. Abmelden und neu anmelden.
3. Radcomputer: GPS antippen und die Standortfreigabe „immer“ erteilen. Dann den
   Bildschirm 10 Minuten ausschalten und fahren. Die Strecke muss danach lückenlos sein.
4. Leistungsmesser und Pulsgurt verbinden, Bluetooth-Freigabe erteilen. Werte ansehen,
   den Sensor kurz ausschalten: Er verbindet sich von selbst wieder.
5. Fahrt speichern und hochladen.
6. Fahrten → Alte Fahrten mitbringen → „Aus Health Connect“. Im Fenster alles erlauben, auch frühere
   Daten, danach bei „Strecken freigeben“ alle Strecken. Haben die Fahrten eine Karte?
7. Nach dem Einrichten der App Links: Strava-Login, Link aus einer Anmelde-Mail.

## Noch offen für Google Play

- Signierter Release-Build (`bundleRelease`) im Workflow, Schlüssel als Secrets
- App-Icon und Startbild (bisher die Capacitor-Vorgaben)
- Store-Eintrag:
  - Datenschutz-Angaben (präziser Standort, Fitnessdaten, kein Tracking)
  - Erklärung samt Video für den Standort im Hintergrund
  - **Health Connect:** Play Console → App-Inhalte → „Gesundheits-Apps“ ausfüllen. Passend ist
    Aktivität und Fitness: Die App führt Buch über Radfahrten. Zu jeder Berechtigung will Google eine
    Begründung:

    | Berechtigung | Begründung |
    | --- | --- |
    | `READ_EXERCISE` | Radfahrten, die Uhren und andere Apps aufgezeichnet haben, ins Fahrtenbuch übernehmen |
    | `READ_DISTANCE` | Kilometer dieser Fahrten |
    | `READ_EXERCISE_ROUTES` | Strecke auf der Karte zeigen und das Wetter entlang der Strecke zuordnen |
    | `READ_HEALTH_DATA_HISTORY` | beim ersten Mal auch ältere Fahrten übernehmen |

    Die Datenschutzerklärung im Store muss dieselbe sein wie in der App (`/datenschutz`). Google prüft
    die Angaben vor der Veröffentlichung.
    ([Anleitung von Google](https://developer.android.com/health-and-fitness/health-connect/publish))
  - **Genauer Standort:** Laut Google braucht es dafür ab dem 27. Januar 2027 unter Android 17 eine
    eigene Erklärung.
    ([Richtlinie](https://support.google.com/googleplay/android-developer/answer/16558241))
  - geschlossener Test mit mindestens 12 Personen über 14 Tage
- Kauf in der App über Play Billing (RevenueCat), siehe `docs/einrichtung/pro-paddle.md`. Bis
  dahin zeigt die Pro-Seite in der App den Web-Kauf; vor dem Store-Eintrag muss das
  geklärt sein.
- Die GPS-Benachrichtigung bleibt, solange die App läuft. Ein „Stopp“ nach dem Speichern
  der Fahrt fehlt noch.
