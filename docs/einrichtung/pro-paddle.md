# Kudos Pro einrichten

Checkliste vom Paddle-Konto bis zum Verkaufsstart. Der Code ist fertig (Backend
`app_billing`, Frontend `/app/pro`), es fehlen nur Konto, Schlüssel und das Einschalten.
Hintergrund steht in `docs/plaene/monetarisierung.md`.

**Wichtig vorweg:** Solange `BILLING_ENFORCED` nicht `True` ist, hat jeder Pro. Deployen,
Testen und Einrichten ändern für die Nutzer also nichts.

## 1. Paddle-Konto, erst Sandbox

1. Sandbox-Konto anlegen: https://sandbox-vendors.paddle.com/signup
2. **Catalog → Products:** ein Produkt „Kudos Pro“ mit zwei Preisen:
   - 2,99 € monatlich, wiederkehrend
   - 24,99 € jährlich, wiederkehrend

   Steuermodus „inklusive“, damit der Endpreis 2,99 € bleibt. Die Preis-Ids beginnen mit
   `pri_…`.
3. **Developer Tools → Authentication:** einen **Client-side token** anlegen (`test_…`,
   öffentlich, für den Browser) und einen **API key** (geheim, nur fürs Backend; braucht
   das Recht, Abos zu kündigen).
4. **Developer Tools → Notifications:** neues Ziel anlegen.
   - URL: `https://<deine-domain>/api/billing/paddle/webhook/`
   - Ereignisse: alle `subscription.*`
   - Das angezeigte **Secret key** (`pdl_ntfset_…`) ist das Webhook-Secret.
5. **Checkout → Checkout settings:** die eigene Domain als erlaubte Domain eintragen,
   sonst öffnet sich der Checkout nicht. Standard-Zahlungslink: `https://<deine-domain>/app/pro`.

## 2. Server-`.env`

```
PADDLE_ENV=sandbox
PADDLE_CLIENT_TOKEN=test_…
PADDLE_PRICE_MONTHLY=pri_…
PADDLE_PRICE_YEARLY=pri_…
PADDLE_WEBHOOK_SECRET=pdl_ntfset_…
PADDLE_API_KEY=…
BILLING_ENFORCED=False
```

Danach die Dienste neu starten (wie beim Deploy). Werte nie ins Repo oder in die Doku.

## 3. In der Sandbox durchspielen

Mit einem **Testkonto**, nicht mit deinem eigenen Profil (das bekommt später ein
Geschenk). Paddles Testkarte: `4242 4242 4242 4242`, beliebiges künftiges Datum, CVC `100`.

1. Unter `/app/pro` „Pro holen“, jährlich, bezahlen. Die Seite zeigt nach ein paar
   Sekunden „Pro jährlich, verlängert sich am …“.
2. Im Admin unter **Pro-Berechtigungen** steht ein Eintrag `web` mit `sub_…`.
3. Kündigen über den Link auf der Pro-Seite. Der Status wird zu „Läuft bis …“, Pro bleibt
   bis zum Periodenende.
4. Ein zweites Testkonto kaufen lassen und dann das **Konto löschen**. In Paddle muss das
   Abo sofort gekündigt sein.
5. Optional `BILLING_ENFORCED=True` in der Sandbox setzen. Mit einem Konto ohne Pro sollten
   die Prognose und die Aero-Karte verschwinden, und ein KI-Knopf zeigt „Das gehört zu
   Kudos Pro.“. Danach wieder auf `False` stellen.

Klappt Schritt 1 nicht: Server-Log nach `Paddle:` durchsuchen. Paddle zeigt außerdem unter
Notifications jede Zustellung mit Antwortcode. 401 heißt, das Secret passt nicht oder die
Serveruhr geht falsch.

## 4. Live gehen

1. Live-Konto bei Paddle anlegen und die **Verifizierung** durchlaufen (Identität, Bank,
   Website-Prüfung). Paddle prüft, ob auf der Website Preise, AGB, Datenschutz und
   Impressum zu finden sind; das dauert einige Tage.
2. Produkte und Preise, Tokens und Notification im Live-Konto noch einmal anlegen. Die
   Sandbox-Ids gelten dort nicht.
3. Vorher erledigen (siehe Plan, Abschnitt 6):
   - Datenschutzerklärung um Paddle ergänzen
   - AGB auf der Website
   - Gewerbe anmelden, einmal mit dem Steuerberater sprechen
4. `.env` auf die Live-Werte umstellen, `PADDLE_ENV=production`.

## 5. Verkaufsstart

In dieser Reihenfolge, am selben Tag:

1. Das Geschenk für alle, die schon da sind. Erst als Probelauf, dann wirklich:
   ```
   python manage.py grant_pro --existing --dry-run
   python manage.py grant_pro --existing
   ```
   Das Jahr zählt ab diesem Moment. Der Befehl ist wiederholbar, niemand bekommt zwei
   Geschenke. Einzelne Tester: `--profile <id> --days 90 --note "Tester"`.
2. `BILLING_ENFORCED=True` und die Dienste neu starten.
3. Mit einem frischen Konto prüfen: `/app/pro` zeigt die Preise, eine Pro-Funktion zeigt
   den Hinweis.

## Zurück, falls etwas schiefgeht

`BILLING_ENFORCED=False` setzen und die Dienste neu starten. Damit hat sofort wieder jeder
Pro. Gekaufte Abos und Geschenke bleiben dabei unverändert gespeichert.
