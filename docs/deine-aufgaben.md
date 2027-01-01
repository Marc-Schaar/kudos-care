# Deine Aufgaben

Alles, was nur du erledigen kannst: Konten, Schlüssel, Server-Einstellungen, Rechtliches.
Der Code dafür ist fertig und deployt. Hakst du etwas ab, sag mir Bescheid, falls danach
etwas für mich zu tun ist.

Stand: 1. Januar 2027.

## 1. Jetzt gleich (je ein paar Minuten)

- [ ] **Server-`.env`:** Die Store-Apps laden ihre Seiten von diesen Adressen, deshalb
      müssen sie bei `CORS_ALLOWED_ORIGINS` angehängt werden (kommagetrennt):
      ```
      CORS_ALLOWED_ORIGINS=<bisherige Werte>,https://localhost,capacitor://localhost
      ```
      Danach die Dienste neu starten wie beim Deploy. Ohne das kann sich keine App anmelden.
- [ ] **Gemini auf bezahlt umstellen:** Google Cloud Console → das Projekt des
      Gemini-Schlüssels → Abrechnung aktivieren. Für Nutzer in der EU erlauben die
      Gemini-Bedingungen nur den bezahlten Zugang. Bei Flash-Lite kostet das Cent-Beträge.
- [ ] **Fragen an Strava abschicken:** [`einrichtung/strava-fragen.md`](einrichtung/strava-fragen.md).
      Client-ID und deinen Namen einsetzen, dann über den Developer-Support von Strava
      schicken. Die Antwort brauche ich, bevor der Strava-Review eingereicht wird.
      Besonders wichtig ist Frage 2: ob die km-Summe der Teile nach dem Trennen von Strava
      bleiben darf.

## 2. iPhone-App auf dein iPhone

Anleitung: [`einrichtung/ios-app.md`](einrichtung/ios-app.md)

- [ ] Apple Developer Program beitreten (99 $/Jahr) und auf die Freischaltung warten.
- [ ] Team-ID notieren.
- [ ] Bundle-ID `com.marcschaar.kudoscare` registrieren und dabei **HealthKit** anhaken (Fahrten aus
      Apple Health). Gibt es sie schon: dort nachträglich anhaken.
- [ ] Für die Apple Watch eine zweite Bundle-ID registrieren: `com.marcschaar.kudoscare.watchkitapp`,
      ebenfalls mit **HealthKit**. Ohne sie bricht „iOS App“ beim Hochladen ab.
- [ ] App „Kudos Care“ in App Store Connect anlegen.
- [ ] API-Schlüssel (Rolle Admin) anlegen, die `.p8`-Datei **ins Backup**.
- [ ] Vier Secrets im GitHub-Repo `kudos-care` eintragen: `APPLE_TEAM_ID`, `ASC_KEY_ID`,
      `ASC_ISSUER_ID`, `ASC_KEY_P8`.
- [ ] GitHub → Actions → „iOS App“ → „Run workflow“.
- [ ] In TestFlight eine interne Testgruppe mit dir anlegen, App per TestFlight installieren.
- [ ] Testen nach der Liste in der Anleitung, vor allem: Strecke mit gesperrtem Bildschirm
      und Leistungsmesser per Bluetooth. Was nicht klappt, mir schreiben.
- [ ] Mit einer Apple Watch: die Liste „Auf der Apple Watch prüfen“ durchgehen. Hast du keine, leih
      dir eine für eine Ausfahrt. Ob das Abbiegen bei gesenktem Arm ankommt, zeigt nur eine echte Uhr.

Bricht der Workflow ab, schick mir den Link zum Lauf. Den ersten Upload zu TestFlight
konnte ich ohne die Schlüssel nicht ausprobieren.

## 3. Optional: Android ausprobieren

Anleitung: [`einrichtung/android-app.md`](einrichtung/android-app.md)

- [ ] Android Studio installieren und einen Emulator anlegen. Alternativ ein günstiges
      gebrauchtes Android-Handy, nur damit geht auch Bluetooth.
- [ ] GitHub → Actions → „Android App“ → „Run workflow“, das APK aus „Artifacts“ auf den
      Emulator ziehen und anmelden.

## 4. Kudos Pro verkaufen

Anleitung: [`einrichtung/pro-paddle.md`](einrichtung/pro-paddle.md)

- [ ] Paddle-Sandbox-Konto mit zwei Preisen (2,99 €/Monat, 24,99 €/Jahr), Client-Token,
      API-Key und Webhook.
- [ ] Die sechs `PADDLE_*`-Werte in die Server-`.env`, `BILLING_ENFORCED=False` lassen.
- [ ] Mit einem Testkonto einen Kauf, eine Kündigung und eine Kontolöschung durchspielen.
- [ ] Vor dem Live-Gang, rechtlich:
  - [ ] Gewerbe anmelden.
  - [ ] Einmal mit einem Steuerberater sprechen (Kleinunternehmerregelung, Umsatzsteuer
        über Paddle).
  - [ ] Falls du angestellt bist: die Nebentätigkeit beim Arbeitgeber anzeigen.
  - [ ] Datenschutzerklärung um Paddle ergänzen.
  - [ ] AGB auf die Website.
  - [ ] Ich kann Entwürfe dafür schreiben; prüfen lassen musst du sie selbst.
- [ ] Live-Konto bei Paddle verifizieren lassen. Das dauert einige Tage.
- [ ] Verkaufsstart: `python manage.py grant_pro --existing`, dann `BILLING_ENFORCED=True`.

## 5. Bevor die Apps in die Stores gehen

- [ ] **Namen prüfen:** im EUIPO-eSearch und beim DPMA nach „Kudos“ (Klassen 9 und 42)
      suchen; die Strava-Antwort zu Frage 8 abwarten.
- [ ] **Google-Play-Konto** anlegen (25 $ einmalig) und **12 Tester** suchen. Google
      verlangt einen geschlossenen Test über 14 Tage.
- [ ] **Android-Signaturschlüssel** anlegen (Befehl in der Android-Anleitung) und
      **ins Backup**. Danach richte ich mit dir die App Links ein: Damit öffnen Strava-Login
      und Mail-Links direkt die App.
- [ ] **Angaben zu Fitnessdaten** in beiden Stores machen, weil die App Fahrten aus Apple Health und
      Health Connect liest. Die Antworten stehen fertig in den beiden Anleitungen unter „Noch offen“.
- [ ] **App-Icon:** Hast du ein Motiv im Kopf, oder soll ich Vorschläge machen?
- [ ] **Für mich zu bauen, sobald die Konten stehen:**
  - Sign in with Apple
  - Universal Links (iOS)
  - Kauf in der App über Play Billing bzw. StoreKit (RevenueCat)
  - signierter Release-Build

## 6. Fahrten direkt von Geräten

Bis dahin kommen sie über „Alte Fahrten mitbringen“, über „Teilen“ aus anderen Apps, über Strava und in
den Store-Apps über Apple Health und Health Connect.

- [ ] **Wahoo:** Der Code ist fertig, es fehlen nur die Schlüssel. Anleitung:
      [`einrichtung/wahoo.md`](einrichtung/wahoo.md), rund 20 Minuten. Erst eine Sandbox-App für dich,
      vor dem Anbieten für alle die Freigabe beantragen. Lies dort den Abschnitt zum Wettbewerb.
- [ ] **Garmin:** Direkt geht es nur als Partner im
      [Garmin Connect Developer Program](https://developer.garmin.com/gc-developer-program/). Den Antrag
      kannst nur du stellen (2026 war das Programm zeitweise geschlossen), am besten nach dem Launch: Garmin will eine öffentliche Website und eine
      Datenschutzerklärung sehen. Nimm nicht die „Personal API“, die ist für Apps mit mehreren Nutzern
      ausdrücklich nicht erlaubt. Antwortet Garmin, schick mir die Zusage und ich baue die Verbindung.

## Nebenbei

- [ ] Im zweiten Profil (Scott Foil) ist das Intervall „Kettenöl“ doppelt angelegt.
      Einmal löschen, sonst kommt jede Erinnerung doppelt.
