# Plan: Mit Kudos Care Geld verdienen

Stand: 1. Dezember 2026. Grundlage sind Stravas API Agreement und API Policy (beide gültig
ab 1. Juni 2026), die Brand Guidelines (29. September 2025) und der Stand der Stores
im Herbst 2026, Quellen am Ende. **Das ist kein Rechtsrat.** Die Strava-Punkte sind am
Vertragstext gelesen, Steuer und Verbraucherrecht gehören einmal zu einem Steuerberater.

## Kurzfassung

1. **Strava kann nicht das Geschäft sein.** Geld nehmen darf man nur für eigene
   Funktionen, die Strava nicht hat (Policy §5.8). Strava-Daten dürfen nicht in eine KI,
   auch nicht für einen Text, den nur der Nutzer selbst sieht (§5.3). Weitergeben oder
   verkaufen darf man sie nicht (§5.10). Kostenpflichtig wird also, was Kudos Care selbst
   rechnet. Alles, was mit Strava zu tun hat, bleibt kostenlos.
2. **Zuerst die Lücken von heute schließen** (Abschnitt 2). KI-Texte auf Strava-Fahrten,
   auf Strava gelöschte Fahrten, die hier liegen bleiben, und der kostenlose Gemini-Zugang
   für Nutzer in der EU sind schon ohne einen Euro Umsatz ein Problem.
3. **Modell: Freemium mit „Pro“-Abo**, etwa 2,99 €/Monat oder 24,99 €/Jahr.
   Sicherheitswarnungen, Strava-Anbindung, Datenexport und Kontolöschung bleiben
   immer kostenlos.
4. **Verkauf über drei Kassen, eine Berechtigung.** Im Web über einen Merchant of Record,
   der Umsatzsteuer und Rechnungen übernimmt, auf dem iPhone per In-App-Kauf, unter Android
   über Play Billing. Das Backend kennt nur „hat Pro bis …“.
5. **Store-Apps als Capacitor-Hülle um die bestehende Angular-App.** Der echte Gewinn
   liegt beim Radcomputer: GPS bei ausgeschaltetem Bildschirm und Leistungsmesser per
   Bluetooth gehen auf dem iPhone nur nativ. Safari kennt kein Web Bluetooth.

Realistisch ist ein **Nebeneinkommen**, kein Gehalt. Die Fixkosten decken rund 15
Jahresabos, siehe Abschnitt 3.

## 1. Was Strava erlaubt

| Regel (Fundstelle) | Wortlaut, gekürzt | Folge für Kudos Care |
| --- | --- | --- |
| Bezahlen (Policy §5.8) | Keine Gebühr „for access to or use of the Strava API Materials or any services or functionality … related to“ sie. Ausnahme: Funktionen, die Strava nicht bietet und die „not substantially duplicative“ sind | Pro darf Verschleiß-Logik, Prognose, Aero und KI (ohne Strava-Daten) enthalten. Sync, Import, Upload und Fahrtenliste bleiben kostenlos, ebenso das bloße Aufzeichnen (das kann Strava selbst) |
| KI (Policy §5.3) | Strava-Daten dürfen weder direkt noch indirekt in „development, training, evaluation, or operation of any AI Application“ fließen. Ausdrücklich genannt ist die „ingestion into a context window“. Das gilt auch für abgeleitete Daten „in any form“ | Fahrt-Zusammenfassung, Verschleiß-Erzähltext, Zustandsbericht und Wetter-Erklärung sind auf Strava-Fahrten verboten, auch mit Einwilligung. Erlaubt ist die KI nur auf Daten ohne Strava-Anteil |
| Anzeige (Agreement, Policy §2.3, §6.2, §5.13) | Strava-Daten eines Nutzers nur diesem Nutzer zeigen, an Dritte nur mit ausdrücklicher Einwilligung | Nichts Soziales, keine Bestenlisten. Eine Werkstatt-Ansicht ginge nur ohne Strava-Daten |
| Verkauf (Policy §5.10) | Strava-Daten nicht „for monetary or other valuable consideration“ an Dritte | Kein Datenverkauf, auch nicht anonymisiert oder aggregiert |
| Werbung (Policy §5.9) | Werbung ist erlaubt, aber ohne Strava-Daten und nicht „targeted“ | „Deine Kette ist fällig, hier kaufen“ wäre bei Strava-Fahrten gezielte Werbung aus abgeleiteten Daten |
| Löschen (Policy §6.3, §7.4) | Auf Strava gelöschte Fahrten innerhalb von 48 h entfernen. Nach Trennen oder Kontolöschung alles Abgeleitete innerhalb von 30 Tagen löschen | Trennen und Konto löschen erfüllen das. Die 48 h nicht, siehe Abschnitt 2 |
| Wettbewerb (Agreement, Policy §5.2) | Keine Apps, die mit Strava konkurrieren oder Strava-Funktionen nachbauen. Strava entscheidet „in its sole discretion“ | Der Radcomputer zeichnet auf wie Strava. Ein Upload zu Strava ist ausdrücklich vorgesehen (Agreement §7.1). Feed, Segmente und Bestenlisten also nie bauen |
| Name (Policy §4.1, Guidelines §4) | Kein Strava-Zeichen und nichts „confusingly similar“ im App-Namen oder -Icon | Für „Kudos“ habe ich keine eingetragene Strava-Marke gefunden. Das Wort ist aber Strava-Jargon. Vor dem Store-Eintrag prüfen, siehe Abschnitt 6 |
| Pflichtangaben (Guidelines §3, §4; Policy §4.4) | Link zu Strava heißt „View on Strava“. „Powered by Strava“ oder „Compatible with Strava“. Bei Garmin-Daten Garmin nennen | Die App schreibt „Auf Strava ansehen“. Ändern und den Garmin-Hinweis ergänzen |
| Zugang (Getting Started, Policy §3.3, §3.6) | Neue Apps starten im Single-Player-Modus, per Selbstbedienung gehen 10 Athleten, darüber nur nach Prüfung („not guaranteed“). Ein Strava-Abo ist Voraussetzung | Mehr als 10 Strava-Nutzer erst nach dem Review. Nutzer ohne Strava zählen nicht mit |
| Cache (Policy §6.2, §5.5) | Strava-Daten höchstens 7 Tage „in your cache“ halten, kein „Persistent Index“ aus Strava-Daten oder Abgeleitetem | **Unklar.** Die Definition habe ich nicht gelesen. Weit gelesen träfe das jede Wartungs-App, die Fahrten speichert. Schriftlich bei Strava klären |

**Bei Strava schriftlich klären** (Developer-Support, bevor Geld fließt):

1. Was mit „Persistent Index“ und „cache“ gemeint ist.
2. Ob gerundete Startkoordinaten an Open-Meteo eine Weitergabe an Dritte sind. Die
   Einwilligung des Nutzers liegt vor.
3. Ob ein Radcomputer, der nach Strava hochlädt, als Konkurrenz gilt.

## 2. Was heute schon nicht passt

> **Stand 1. Dezember 2026: Punkte 1, 2, 4 und 5 sind umgesetzt** (Branch
> `feature/strava-compliance` in Backend und Frontend). Offen ist Punkt 3, die Abrechnung
> für Gemini; das ist eine Einstellung im Google-Cloud-Projekt, kein Code.

Diese Punkte gelten unabhängig vom Geldverdienen. Sie sind Voraussetzung für den
Strava-Review und damit für mehr als 10 Strava-Nutzer.

1. **KI auf Strava-Daten.** Betroffen sind `activities/<id>/summary/`, der Erzähltext von
   `wear-impact/`, `condition-report/`, `weather-explanation/` und
   `check-instructions/`, denn der Status hängt an km aus Strava-Fahrten.
   - **Lösung:** Die KI läuft nur, wenn keine Strava-Fahrt in die Zahlen einfließt. Je
     Fahrt heißt das `source != strava`, je Teil oder Rad: keine Strava-Fahrt in den
     Nutzungszeiträumen. Sonst kommen nur die Zahlen, wie heute schon bei
     `ai_unavailable`.
   - **Altbestand:** Gecachte Texte zu Strava-Fahrten löschen, sie sind abgeleitete
     Daten.
   - **Kudo** (Rad-Assistent) bleibt erlaubt, solange er nur Hersteller und Modell bekommt,
     die der Nutzer eingetippt hat, und nicht den Gear-Namen aus Strava.
2. **Auf Strava gelöschte Fahrten, die der Webhook verpasst hat, bleiben liegen.** Der
   Webhook läuft in Produktion und löscht. Der Voll-Sync löscht aber nichts, er legt nur
   an.
   - **Hinweis:** Die 9 Fahrten, an denen der Stream-Backfill mit HTTP-Fehler scheiterte
     (885, 886, 869, 868, 727, 694, 659, 108, 143), sind sehr wahrscheinlich solche
     Fälle.
   - **Lösung:** Der Backfill behandelt ein 404 auf Streams **und** Aktivität wie ein
     Webhook-`delete`: Fahrten mit `source=strava` werden gelöscht, eigene Fahrten werden
     entknüpft.
3. **Gemini kostenlos für EU-Nutzer.** Die Gemini-Zusatzbedingungen erlauben für Apps
   mit Nutzern im EWR, in der Schweiz und in Großbritannien nur die bezahlten Dienste.
   - **Lösung:** Abrechnung im Google-Cloud-Projekt aktivieren. Die Kosten liegen bei
     Flash-Lite im Cent-Bereich je Nutzer und Monat. Für Groq die Auftragsverarbeitung
     prüfen.
4. **Datenexport (Art. 20 DSGVO)** fehlt noch, steht in `CLAUDE.md` als offen. Er muss
   vor dem ersten Abo da sein und bleibt kostenlos.
5. **„View on Strava“ und den Garmin-Hinweis** einbauen (Abschnitt 1).

## 3. Geschäftsmodell

| Modell | Bewertung |
| --- | --- |
| **Freemium-Abo „Pro“** | ✔ Empfohlen. Planbar, passt zu laufenden Kosten (KI, Server, Strava-Abo) |
| Einmalkauf / Lebenslang | ◐ Nur als Gründer-Angebot mit fester Stückzahl, sonst laufen die Kosten ohne Einnahmen weiter |
| Werbung | ✘ Zu wenig Reichweite. Ohne Strava-Daten und ohne Targeting bleibt nur Bannerwerbung, die die App billig wirken lässt, dazu ein Cookie-Banner |
| Affiliate-Links für Ersatzteile | ◐ Nur ohne Personalisierung, etwa ein Link beim Teil, den der Nutzer selbst eingetragen hat. Nicht ausgelöst durch „fällig“ bei Strava-Fahrten (§5.9) |
| Daten verkaufen | ✘ Verboten (§5.10) und mit der DSGVO kaum machbar |
| Werkstatt / Händler (B2B) | ◐ Später. Teilen nur mit Einwilligung und nur für Konten ohne Strava-Daten. Lohnt erst mit vielen Nutzern in einer Region |
| Spenden | ◐ Nett, aber nicht planbar |

### Was kostenlos bleibt, was Pro wird

**Grundsatz:** Pro schaltet nur frei, was Kudos Care selbst kann. Strava-Funktionen,
Sicherheit und Datenschutzrechte sind nie kostenpflichtig. Die Ampel rechnet für alle
gleich, also auch mit dem Wetter. Sonst wäre dieselbe Kette für Gratis-Nutzer grün und für
Pro-Nutzer rot.

| Kostenlos | Pro |
| --- | --- |
| Konto, beliebig viele Räder (Räder kommen oft von Strava, ein Limit wäre nah an „Bezahlen für Strava“) | Prognose „nächste Fahrt“ samt Wetterbericht für den Fahrtag, Vorhersage-Mails |
| Baugruppen, Teile, Intervalle, Ampel mit Wetter-Gewichtung | Was eine Fahrt gekostet hat: Aufschlüsselung, Verlauf entlang der Strecke, Jahresbilanz |
| Warn-Mails bei `warn`/`critical` (Sicherheit) | Mehrere Laufradsätze mit Kopplungen und Wechsel-Vorschau |
| Strava-Sync, Upload zu Strava, Datei-Import, manuelle Fahrten | Aero-Auswertung, Aero live, Positionstest |
| Radcomputer: aufzeichnen, Datenseiten, Wind, Sensoren | KI-Texte, nur ohne Strava-Daten (deckt die KI-Kosten) |
| Verlauf, Datenexport, Kontolöschung | Kudo, der KI-Assistent beim Rad-Anlegen (nach den ersten zwei Rädern) |

**Bestandsnutzer:** Wer heute schon Laufradsätze oder Aero nutzt, behält Pro ein Jahr
kostenlos. Etwas wegzunehmen, das jemand gerade benutzt, kostet mehr Vertrauen, als das
Abo einbringt.

### Preis und Rechnung

Zum Vergleich: ProBikeGarage, der nächste Mitbewerber, verlangt im App Store 2,99 $/Monat
bzw. CHF 25/Jahr. Vorschlag: **2,99 €/Monat oder 24,99 €/Jahr**, im Web gleich teuer.

Was von 24,99 € übrig bleibt: 21,00 € ohne 19 % USt. Davon gehen ab:

| Kanal | Gebühr | Rest |
| --- | --- | --- |
| App Store | 15 %, Small Business Program unter 1 Mio. $ | ≈ 17,85 € |
| Google Play (EWR, seit 30.06.2026) | 10 % Servicegebühr + 5 % Billing | ≈ 17,85 € |
| Web über Merchant of Record | ≈ 5 % + 0,50 $ | ≈ 19,50 € |

Feste Kosten im Jahr, grob:

| Posten | Kosten |
| --- | --- |
| Strava-Abo (Voraussetzung für die API, laut Presse 11,99 $/Monat; falls du es ohnehin hast, entfällt der Posten) | ≈ 130 € |
| Apple Developer Program | 99 $ ≈ 92 € |
| Google Play | einmalig 25 $ |
| Gemini bezahlt | Cent-Beträge |
| Server und Brevo | wie heute |

**Ohne Server decken etwa 13–15 Jahresabos die Kosten.** Eine verbreitete Faustregel für
Freemium sind 2–5 % zahlende Nutzer. 1.000 aktive Nutzer ergäben damit 20–50 Abos, also
350–900 € im Jahr.

## 4. Verkaufen: eine Berechtigung, drei Kassen

**Backend.** Ein neues Model `Entitlement` am `Profile`: `plan`, `source`
(`web`|`apple`|`google`|`grant`), `expires_at`, `status`. Eine einzige Prüfung,
`has_pro(profile)`, entscheidet überall. Gesperrt wird serverseitig mit 403
`pro_required`, das Frontend blendet nur aus. Gesetzt wird das Entitlement ausschließlich
per Webhook der jeweiligen Kasse, nie vom Client. `grant` ist für Bestandsnutzer und Tester
gedacht.

**Web.** Über einen Merchant of Record, etwa Paddle oder Lemon Squeezy. Der verkauft im
eigenen Namen und übernimmt damit EU-Umsatzsteuer (OSS), Rechnungen, Widerrufsbelehrung und
Kündigung. Bei Stripe direkt wärst du selbst Verkäufer und müsstest all das selbst
erledigen.

**iOS.** Pro muss in der App per In-App-Kauf angeboten werden (Guideline 3.1.1). Wer im
Web gekauft hat, darf sich in der App anmelden und Pro nutzen, solange es auch als In-App-Kauf
angeboten wird (3.1.3(b), „Multiplatform Services“). Links zum günstigeren Web-Kauf:

- Außerhalb der USA nicht erlaubt.
- In den USA erlaubt, aber über Apples Provision dafür wird noch gestritten (Stand August
  2026). Zum Start nicht nötig.

**Android.** Play Billing. Im EWR gibt es zusätzlich alternative Abrechnung (User Choice
Billing), die lohnt erst bei Umsatz.

**Belege prüfen.** Gültigkeit und Verlängerungen der Store-Käufe prüft man entweder:

- über App Store Server Notifications v2 und Google Real-Time Developer Notifications, oder
- über RevenueCat, das beides bündelt und an einen Webhook meldet. Bekommt nur eine
  anonyme Nutzer-Id; Preis auf deren Seite prüfen.

**Empfehlung:** RevenueCat für die Stores, der Merchant of Record fürs Web, beide melden an
denselben Endpoint.

## 5. Store-Apps

**Hülle: Capacitor** um die bestehende Angular-App, eine Codebasis, kein Neubau. Eine
installierbare Web-App allein hilft auf dem iPhone nicht.

**Was nativ besser wird:**

- **GPS im Hintergrund.** iOS beendet Web-Apps bei ausgeschaltetem Bildschirm.
- **Bluetooth-Sensoren.** Safari hat kein Web Bluetooth, auf dem iPhone fehlt heute also
  der Leistungsmesser und damit Aero.
- **Push** statt nur E-Mail, und ein Display, das zuverlässig anbleibt.

**Größte technische Hürde: die Anmeldung per Session-Cookie.** Die Hülle lädt die App von
`capacitor://localhost` bzw. `https://localhost`, die API liegt auf einer anderen Domain.
WKWebView blockiert solche Drittanbieter-Cookies. Zwei Wege:

- **Native HTTP-Schicht** (CapacitorHttp), die Cookies selbst verwaltet. Weniger Umbau,
  hier zuerst probieren.
- **Token-Auth nur für die App.**

**Strava-Login nativ.** Über `https://www.strava.com/oauth/mobile/authorize`, zurück per
App-Link bzw. Universal Link.

**Apple-Pflichten:**

- **Sign in with Apple einbauen.** Der Strava-Login ist ein Drittanbieter-Login, dafür
  verlangt Guideline 4.8 eine gleichwertige Option, bei der die Adresse privat bleiben
  kann. Der E-Mail-Link erfüllt das vermutlich nicht.
- **Konto in der App löschen** (5.1.1(v)) gibt es schon.
- **Datenschutz-Angaben** im Store: präziser Standort, Fitness- und Fahrtdaten, Gewicht,
  kein Tracking. Dazu Begründungstexte für Standort im Hintergrund und Bluetooth.

**Google-Pflichten:**

- **Standort im Hintergrund** braucht eine eigene Erklärung samt Video.
- **Geschlossener Test vor dem Start:** Private Entwicklerkonten müssen vor dem ersten
  Produktiv-Release mit mindestens 12 Testern über 14 Tage testen (Stand 2025, vor dem
  Anlegen prüfen).

**Reihenfolge: Android zuerst.** Billiger, schnellere Prüfung, und der Test mit 12 Leuten
passt zur Beta. Danach iOS, dort ist der Gewinn am größten.

## 6. Datenschutz und Recht

- **Name.** Vor dem Store-Eintrag im EUIPO-eSearch und beim DPMA nach „Kudos“ in den
  Klassen 9 und 42 suchen. Für den Fall, dass Strava oder ein Dritter widerspricht, einen
  Ausweichnamen bereithalten. Ein Umbenennen nach dem Start kostet Bewertungen und
  Suchtreffer.
- **Datenschutzerklärung** ergänzen:
  - Zahlungsabwicklung: Store, Merchant of Record, RevenueCat
  - Rechtsgrundlage fürs Abo: Vertrag, Art. 6 Abs. 1 lit. b DSGVO
  - Push-Benachrichtigungen
  - Sign in with Apple
- **Auftragsverarbeitung (Art. 28)** mit Hoster, Brevo, Google (bezahltes Gemini), Groq
  und RevenueCat. Der Merchant of Record und die Stores sind für die Zahlung selbst
  Verantwortliche.
- **Gesundheitsnähe.** Körpergewicht und Fahrtdaten können als Gesundheitsdaten gelten
  (Art. 9). Das Gewicht ist heute freiwillig und bleibt einwilligungsbasiert.
  Herzfrequenz wird bewusst nicht gespeichert, das sollte so bleiben.
- **Impressum** (§ 5 DDG) mit ladungsfähiger Anschrift, sobald etwas verkauft wird.
  Dazu AGB. Widerruf und Rechnungen übernehmen Stores und Merchant of Record.
- **Steuer und Gewerbe:**
  - Gewerbeanmeldung und Fragebogen zur steuerlichen Erfassung.
  - Kleinunternehmerregelung (§ 19 UStG): Grenzen seit 2025 25.000 € im Vorjahr und
    100.000 € im laufenden Jahr.
  - Weil Stores und Merchant of Record an die Endkunden verkaufen, verkaufst du nur an
    sie. Das vereinfacht die Umsatzsteuer.
  - Einmal mit einem Steuerberater durchgehen.
  - Bei einer Anstellung die Nebentätigkeit beim Arbeitgeber anzeigen.

## 7. Reihenfolge

> **Stand 1. Dezember 2026:** Phase 0 ist live. Strava steht auf 10 Athleten, die Fragen
> an Strava liegen in `docs/einrichtung/strava-fragen.md`. Phase 2 ist gebaut (Backend `app_billing`,
> Frontend `/app/pro`), die Sperren greifen aber erst mit `BILLING_ENFORCED=True`.
> Abweichend vom Plan: Wechseln zwischen vorhandenen Laufradsätzen bleibt kostenlos, nur ein
> weiterer Satz ist Pro (sonst säße nach dem Abo-Ende einer fest), und Kudo beim Rad-Anlegen
> bleibt ganz kostenlos (er hilft beim Einstieg).

| Phase | Inhalt | Ergebnis |
| --- | --- | --- |
| 0 | Abschnitt 2 umsetzen: KI ohne Strava-Daten, 404 → löschen, Gemini bezahlt, Datenexport, „View on Strava“/Garmin | App ist Strava- und DSGVO-sauber |
| 1 | Auf 10 Athleten hochstufen, Fragen aus Abschnitt 1 stellen, Review einreichen. Namen prüfen | Weg zu mehr als 10 Strava-Nutzern |
| 2 | `Entitlement`, `has_pro`, Sperren im Backend, Pro-Seite und Kauf im Web, Bestandsnutzer per `grant` | Erste zahlende Nutzer im Web. Beta mit bis zu 10 Strava-Nutzern plus beliebig vielen ohne Strava |
| 3 | Capacitor, Cookie-Frage lösen, Hintergrund-GPS, Bluetooth, Android-Test mit 12 Personen, Play Billing über RevenueCat | Android-App |
| 4 | iOS: Sign in with Apple, In-App-Kauf, Datenschutz-Angaben, Review | iPhone-App |
| 5 | Später: Werkstatt-Ansicht ohne Strava-Daten, Gründer-Lizenz, Push-Prognosen | – |

## 8. Offene Entscheidungen

1. Name „Kudos Care“ behalten oder vor dem Store-Start wechseln?
2. Preise wie vorgeschlagen (2,99 €/24,99 €)?
3. Der Zuschnitt Kostenlos/Pro aus Abschnitt 3, besonders: Laufradsätze in Pro?
4. Bestandsnutzer: ein Jahr Pro geschenkt?
5. RevenueCat oder Belegprüfung selbst bauen?

## Quellen

- Strava API Agreement, gültig ab 1. Juni 2026: https://www.strava.com/legal/api
- Strava API Policy, gültig ab 1. Juni 2026: https://www.strava.com/legal/api_policy
- Strava Brand Guidelines, Stand 29. September 2025: https://developers.strava.com/guidelines/
- Strava Getting Started (Single-Player-Modus, 10 Athleten, Review):
  https://developers.strava.com/docs/getting-started/
- Strava-Entwicklerabo, Presseberichte:
  https://www.tipranks.com/news/private-companies/strava-tightens-data-access-and-adds-api-fees-ahead-of-potential-ipo,
  https://forum.intervals.icu/t/strava-api-update-new-terms-subs-required-for-api-access/130240
- Gemini API Additional Terms, EWR nur bezahlte Dienste:
  https://ai.google.dev/gemini-api/terms-archive/terms_10_07_25
- Apple, Provision auf externe Links in den USA:
  https://www.macrumors.com/2025/12/11/apple-app-store-fees-external-payment-links/,
  https://www.macrumors.com/2026/08/13/app-store-fees-apple-link-outs/
- Apple Guideline 4.8, Login-Dienste: https://developer.apple.com/forums/thread/760302
- Google Play, Gebühren ab 30.06.2026:
  https://support.google.com/googleplay/android-developer/answer/112622,
  https://www.ghacks.net/2026/06/25/google-play-billing-choice-program-goes-live-june-30-with-lower-developer-fees-and-third-party-billing/
- ProBikeGarage im App Store: https://apps.apple.com/us/app/probikegarage/id1422489202
- Marken von Strava (keine KUDOS-Marke gefunden): https://trademark.justia.com/owners/strava-inc-1619024
