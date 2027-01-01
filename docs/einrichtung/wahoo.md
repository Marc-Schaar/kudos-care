# Wahoo verbinden: Einrichtung

Wer ein Gerät von Wahoo hat (ELEMNT, BOLT, ROAM, KICKR mit der Wahoo-App), verbindet es unter Konto →
Verbindungen → Wahoo. Danach kommen die Fahrten von selbst, auf Wunsch auch die alten. Der Code ist
fertig. Solange die Schlüssel auf dem Server fehlen, zeigt die App nichts davon.

Ausprobiert ist es bisher nur gegen eine nachgebaute Wahoo-Cloud, nicht gegen die echte.

## 1. App bei Wahoo anlegen

1. Auf <https://developers.wahooligan.com> mit einem Wahoo-Konto anmelden und unter „Applications“
   eine App anlegen, Art **Sandbox**. Damit geht alles, nur mit wenigen Anfragen (25 in fünf
   Minuten, 250 am Tag). Zum Ausprobieren mit deinem eigenen Konto reicht das.
2. Eintragen, die Felder können etwas anders heißen:

   | Feld | Wert |
   | --- | --- |
   | Name | Kudos Care |
   | Redirect / Callback URL | `https://kudoscare.marc-schaar.com/app/wahoo-callback`, genau so, ohne Schrägstrich am Ende |
   | Scopes | `user_read`, `workouts_read`, `offline_data`, sonst nichts |
   | Webhook URL | `https://kudoscare.marc-schaar.com/api/wahoo/webhook/`, mit Schrägstrich am Ende |
   | Webhook Token | selbst ausdenken, zum Beispiel mit `openssl rand -hex 32` |

3. Client-ID, Client-Secret und Webhook-Token **ins Backup**.

## 2. Server

In die `.env` des Backends, danach die Dienste neu starten wie beim Deploy (Web **und** Celery):

```
WAHOO_CLIENT_ID=…
WAHOO_CLIENT_SECRET=…
WAHOO_WEBHOOK_TOKEN=…
```

Fehlt eins der drei, bleibt Wahoo unsichtbar.

## 3. Ausprobieren

1. Konto → Verbindungen → Wahoo → „Mit Wahoo verbinden“. Du landest bei Wahoo, erlaubst den Zugriff
   und kommst zurück.
2. Rad wählen, dann „Alte Fahrten holen“. In der Sandbox macht Wahoo bei vielen Fahrten bald Pause; die
   Seite sagt, wann es weitergeht.
3. Eine kurze Fahrt mit dem Gerät aufzeichnen und hochladen. Sie muss nach ein paar Minuten in der
   Fahrtenliste stehen, mit „von Wahoo“ und Karte.
4. Trennen, einmal mit „behalten“, einmal mit „löschen“.

Kommst du nach dem Erlauben auf eine Seite mit „Das Verbinden hat hier nicht begonnen“, war der Browser
beim Zurückkommen ein anderer als beim Losgehen. In den Store-Apps ist das so, bis die App Links
eingerichtet sind ([`android-app.md`](android-app.md), [`ios-app.md`](ios-app.md)): dann verbindest du im
Browser, die Fahrten kommen trotzdem in die App.

## 4. Freigabe für alle

Für mehr als ein paar Nutzer braucht die App bei Wahoo die Art **Production**. Die prüft Wahoo von Hand,
danach gelten 200 Anfragen in fünf Minuten und 5.000 am Tag, **für alle Nutzer zusammen**. Eine Fahrt
kostet eine Anfrage, beim Nachholen gehen 30 auf einmal.

Vorher anzusehen ist das [API Agreement](https://au.wahoofitness.com/wahoo-api-agreement). Der Code hält
ein, was ich darin gefunden habe:

- kostenlos für alle, nie Teil von Pro
- keine KI-Texte, nichts davon im Rad-Pass, in der gemeinsamen Verschleiß-Rechnung oder bei Strava
- beim Trennen entscheidet der Nutzer, ob seine Fahrten bleiben
- steht in der Datenschutzerklärung

**Das solltest du wissen, bevor du es anbietest:**

- **Wettbewerb (§7):** Wahoo verbietet Apps, die in Konkurrenz zu Wahoo stehen, und entscheidet das allein.
  Kudos Care hat einen Radcomputer, Wahoo verkauft welche. Nenn ihn im Antrag offen, dann weißt du es
  vorher und nicht, wenn schon Nutzer daran hängen.
- **Standort (§7):** Das Sammeln und Speichern von Standortdaten ist eingeschränkt. Kudos Care speichert die
  Strecke der eigenen Fahrten für ihren Besitzer. Ich lese das als erlaubt, sicher ist es erst mit Wahoos
  Antwort.
- **Logo:** Wahoo will genannt werden, mit den Grafiken aus dem
  [Media Kit](https://au.wahoofitness.com/press-kit). Bisher steht überall nur der Name als Text. Lad das
  Logo herunter und schick es mir, dann baue ich es ein.

Frage für den Antrag, zum Kopieren:

> Kudos Care tracks wear on bicycle parts. With the user’s permission we read completed cycling workouts
> through the Cloud API and store them, including the GPS track, in that user’s own account, to calculate
> wear. We do not sell or share this data and do not use it for AI. The app also contains a simple bike
> computer for the phone. Is this use, including storing the track for its owner, covered by the API
> Agreement? If a user disconnects, we ask whether to keep or delete the rides. Is that acceptable under
> section 8?
