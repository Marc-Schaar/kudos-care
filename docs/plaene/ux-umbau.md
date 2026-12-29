# Plan: Oberfläche umbauen

Stand: 29. Dezember 2026. Alle fünf Pakete gebaut.

- Befund mit Screenshots: [ux-audit.html](ux-audit.html)
- Zielbild je Seite, mit nummerierten Anmerkungen: [ux-wireframe.html](ux-wireframe.html)
- Regeln, Bausteine, Wortliste: [../design.md](../design.md)

## Ziel

Wer die App öffnet, sieht sofort, ob etwas zu tun ist, und erledigt es von dort aus. Die App
behauptet nichts, was sie nicht weiß, und nennt jede Sache überall gleich.

## Entschieden

- **Regentropfen bleiben** in der Fahrtenliste, genau wie heute (`droplets`, `--rain`).
- Farben, Schriften und Materialien bleiben. Es ändern sich Aufbau, Reihenfolge und Texte.
- Verschleiß-Rechnung, Ampel-Grenzen und Mails bleiben unberührt.
- Fünf Pakete, jedes für sich auslieferbar.
- **E1, ein KI-Text je Fahrt:** ein Knopf, der Text beschreibt Fahrt und Verschleiß zusammen.
- Änderungen an einer Fahrt, die auf Strava liegt, gehen auch dorthin.
- Gegenwind blau, Rückenwind grau. Leistung nur, wenn sie gemessen ist.

## Deine Entscheidungen

Zu jeder Frage steht der Vorschlag, nach dem das Wireframe gezeichnet ist.

| # | Frage | Vorschlag | Nötig vor |
| --- | --- | --- | --- |
| E2 | Balken „jetzt bis nächste Fahrt“ in der Werkstatt (`reach-list`) streichen? | Ja. Sie zeigen den Rest, das Lineal daneben den Verbrauch; zusammen liest man sie falsch. | entschieden: ja |
| E3 | „Mein Rad“ aus der Navigation nehmen? | Ja, vier Ziele: Start, Fahrten, Räder, Radcomputer. Bei einem Rad führt „Räder“ direkt dorthin. | entschieden: ja |
| E4 | Nach dem Wetter erst fragen, wenn die erste Fahrt da ist? | Ja, aber erst, wenn alte Fahrten nach dem Zustimmen von selbst nachgerechnet werden. | entschieden: ja, „Nicht jetzt“ kommt nach 30 Tagen genau einmal wieder |

## Überblick

| Paket | Ergebnis | Frontend | Backend | Umfang |
| --- | --- | --- | --- | --- |
| 1 Falsche Aussagen abstellen (gebaut) | Ausfälle sehen nicht mehr aus wie „alles gut“ | ja | – | klein |
| 2 Fahrt-Seite (gebaut) | Kennzahlen oben, Verschleiß als Satz, Rad änderbar | ja | drei Felder | mittel |
| 3 Start, Werkstatt, Teil-Blatt (gebaut) | eine Aufgabenliste mit Knopf je Zeile | ja | Ersetzen zurücknehmen | groß |
| 4 Teile und Räder beim Namen (gebaut) | Filter nach Rad, vollständiger Keller, lesbarer Verlauf | ja | Verlauf | mittel |
| 5 Einstieg (gebaut) | Konto anlegen ohne Umweg, Frage zur richtigen Zeit | ja | Nachrechnen | mittel |

Reihenfolge: 1 zuerst, denn `app-load-error` wird danach überall gebraucht. 2, 3 und 4 hängen
nicht voneinander ab. 5 zuletzt, weil es auf der neuen Startseite aufbaut.

---

## Paket 1: Falsche Aussagen abstellen

**Ergebnis:** Fällt der Server aus, steht das da. „Alles in Ordnung“, „Noch keine Fahrten“ und
„kein Aufschlag“ erscheinen nur, wenn es stimmt.

| Schritt | Wo |
| --- | --- |
| Baustein `app-load-error`: Eingänge `title`, `text`, Ausgang `(retry)`, Knopf „Nochmal versuchen“, `role="alert"` | neu: `shared/components/load-error` |
| Start: Ladefehler nicht mehr als leere `Map` speichern. Drei Zustände: geladen, teilweise, fehlgeschlagen | `dashboard.ts` `reload()`, `loadGarage()` |
| Befund bekommt die Zahl der nicht geladenen Räder. Fehlt eins, nennt der Satz nur die geladenen beim Namen; die fehlenden stehen mit Ring „ließ sich nicht laden“ darunter | `verdict.ts`, `dashboard.html` |
| Fahrtenliste: Fehler vor „leer“ prüfen; dasselbe im Abschnitt „Gefahren“ auf Start | `activity-list.ts`, `dashboard.ts` |
| Showroom und Werkstatt: Fehler zeigen statt leerer Seite | `bike-garage.ts` `reload()` |
| Fahrt ohne Wetterdaten: „Für diese Fahrt fehlt das Wetter, der Verschleiß ist nur nach Kilometern gerechnet.“ | `wear-impact.html`, `activity-detail.html` |
| Anfragen, deren Fehler die Seite selbst zeigt, mit `SKIP_ERROR_TOAST` | `bike-service.ts`, `strava-service.ts` |
| Texte aus der Tabelle unten, Spalte „1“ | siehe dort |

**Tests:** `load-error` (neu); `verdict.spec.ts`: ein Rad fehlt, alle fehlen; `dashboard.spec.ts`:
500 auf `bikes/` und auf ein einzelnes `assemblies/`; Fahrtenliste (neu): 500 zeigt den Fehler,
`[]` zeigt „Noch keine Fahrten“; `wear-impact.spec.ts`: ohne Wetter kein „kein Aufschlag“.

**Fertig, wenn** bei gestopptem Backend jede Hauptseite sagt, was fehlt, „Nochmal versuchen“ nach
dem Neustart funktioniert und kein zweiter Toast erscheint.

**Entschieden und beim Bauen dazugekommen:**

- Ohne Netz steht der Fehler da, kein gespeicherter alter Stand.
- Fehlt das Wetter einer Fahrt, bleibt es beim Satz, ohne Link ins Konto. Auf der Rolle heißt es
  „Auf der Rolle zählen nur die Kilometer, kein Wetter.“
- Ein Klick auf „Nochmal versuchen“ holt alles nach, was auf der Seite fehlt.
- Zusätzlich behoben: „Noch nichts passiert“ und endloses Laden der Jahresbilanz im Showroom
  nach einem Fehler, „Wetter hat nichts gekostet“ bei ausgeschaltetem Wetter, die vorige Fahrt
  unter der Fehlermeldung der nächsten.

---

## Paket 2: Fahrt-Seite

**Ergebnis:** Oben stehen die Zahlen, die man nach einer Fahrt sucht. Der Verschleiß ist ein Satz
mit drei Teilen. Das Rad lässt sich ändern. Braucht E1.

**Backend**

| Schritt | Wo |
| --- | --- |
| `Ride.moving_time` (s), `ascent_m`, `avg_watts`, alle leer erlaubt | `app_dashboard/models.py`, Migration |
| Von Strava: `moving_time`, `total_elevation_gain`, `average_watts`. Watt nur bei `device_watts`, sonst ist es Stravas Schätzung (Feldnamen beim Bauen gegen Stravas Doku prüfen) | `sync_activity_to_db()` |
| Aus Dateien: FIT nimmt die Werte der Sitzung, sonst aus den Messreihen. Höhenmeter mit 2 m Hysterese wie in `ride-recorder.ts` | `ride_files.py`, `ingest.py` |
| Bestand: der volle Strava-Abgleich überspringt vorhandene Fahrten. Er füllt künftig nur diese drei Felder nach, wenn sie leer sind. Eigene Fahrten: Command `backfill_ride_figures` mit `--dry-run` | `services.py`, neues Command |
| Felder in `GET activities/<id>/` | Detail-View |

**Frontend**

| Schritt | Wo |
| --- | --- |
| Reihenfolge: Kopf, Kennzahlen, Wetterzeile, Verschleiß, Strecke, Aerodynamik, Temperaturverlauf | `activity-detail.html` |
| Kennzahlen: Distanz, Dauer, Schnitt, Höhenmeter, Ø Leistung. Fehlendes entfällt. Ohne `moving_time` heißt es „Schnitt mit Pausen“ | ebenda, `averageSpeed()` in `ride-insights.ts` |
| Rad als Link in den Showroom, Herkunft in Worten, „View on Strava“ und Garmin-Gerät nah am Titel | ebenda |
| Verschleiß: Satz, die drei Teile mit dem größten Anteil, „Alle 26 Teile“ klappt Bereiche und Verlauf auf | `wear-impact`, neue Ansicht `top` |
| Ein Knopf „Von Kudo erklären lassen“; „Kudos Auswertung“ entfällt (E1) | `activity-detail` |
| Gegenwind `--rain`, Rückenwind grau, auf Karte und Profil | `map.ts`, `wind-profile` |
| Blatt „Fahrt bearbeiten“: Name, Rad samt „Kein Rad“, Gefahren (draußen/Rolle), Löschen | neu: `components/ride-edit-sheet`, `PATCH activities/<id>/` |

Von Hand geänderte Strava-Fahrten bleiben geändert: der Abgleich überspringt vorhandene Fahrten.
Das muss auch nach dem Nachfüllen gelten, also dort nur die drei neuen Felder anfassen.

**Tests:** Backend: je Quelle die drei Werte, `device_watts: false` bleibt leer, Nachfüllen ändert
Name und Rad nicht, Query-Zahl. Frontend: fehlende Kennzahl entfällt, „Schnitt mit Pausen“, ohne
Wetter, ohne Rad, ohne Pro, Strava-Fahrt ohne Löschen und ohne KI-Knopf, Radwechsel lädt neu.

**Beim Deploy:** Migration, danach `backfill_ride_figures`.

**Fertig, wenn** Distanz, Dauer und Schnitt am Handy ohne Scrollen zu sehen sind und ein
Radwechsel die Kilometer beider Räder verschiebt.

---

## Paket 3: Start, Werkstatt und Teil-Blatt

**Ergebnis:** Eine Aufgabenliste, auf beiden Seiten dieselbe. Jede Zeile hat den einen passenden
Knopf. Braucht E2.

| Schritt | Wo |
| --- | --- |
| `daysUntilDue(item, kmPerDay)`: Tage direkt, Kilometer über die gefahrenen Kilometer je Tag der letzten 90 Tage dieses Rads. Nur zum Sortieren, nie anzeigen. Ohne Fahrten zählt `ratio` | `shared/utils/utils.ts` |
| Sortierung: überfällig, dann bald fällig, darin nach Tagen | ebenda |
| `app-todo-list` auf `.g-paper`: Zeilen aus `app-due-row`, ab sieben Posten fünf plus „Alle 9 anzeigen“, leer mit „Als Nächstes: …“ | neu: `app-maintenance/components/todo-list` |
| Knopf je Zeile: Ersetzen (überfälliges Teil), Prüfen (bald fällig), Erledigt (Pflege) | `due-row` |
| Teil-Blatt mit Eingang `start` (`main`, `replace`, `check`); Tipp auf die Zeile öffnet das Teil, nicht die Baugruppe | `part-sheet.ts`, `garage-sheets` |
| Start: Zettel über alle Räder, Rad in der Kleinzeile ab zwei Rädern; darunter Räder, Nächste Fahrt, Gefahren. Keine Zeichnung mehr | `dashboard` |
| „Nächste Fahrt“ als eine Zeile, auch im Showroom | `next-ride`, schmale Ansicht |
| Werkstatt: derselbe Zettel mit Lineal; `reach-list` samt `reach.ts` und Test entfällt (E2) | `workshop-page` |
| Lineal: Wort „Grenze“ am zweiten Strich, beim ersten Posten | `wear-meter` |
| Zahl am Reiter: Überfälliges in Rot, sonst bald Fälliges in Gelb, nie die Summe | `bike-header`, `openCount` |
| Teil-Blatt: Titel ist das Teil, Hauptaktion nach Zustand, Rest unter „Mehr“, Datumsfeld im jeweiligen Schritt | `part-sheet`, `part-form` |
| Ein Name von Knopf bis Toast (Tabelle, Spalte „3“) | ebenda |

Die Startseite braucht dafür Teil-Blätter für mehrere Räder. `BikeGarage` hält heute genau ein
Rad: beim Öffnen einer Zeile das betroffene setzen, statt den Dienst auf mehrere umzubauen.

**Tests:** `utils.spec.ts`: 4 Tage vor 60 km, Überfälliges immer zuerst, Rad ohne Fahrten;
`todo-list` (neu): Knopf je Zustand, Grenze 6/7 Posten, leer; `dashboard.spec.ts`: Posten zweier
Räder in einer Liste, Satz und Liste zählen gleich; `part-sheet.spec.ts`: `start="replace"`,
Hauptaktion je Zustand, Datum geht mit an die API; `showroom.spec.ts` unverändert grün.

**Fertig, wenn** eine überfällige Kette von der Startseite aus in drei Schritten ersetzt ist
(Ersetzen, ausfüllen, Ersetzen) und Satz, Liste, Reiter und Werkstatt dieselbe Anzahl nennen.

**Entschieden und beim Bauen dazugekommen:**

- Der Knopf am überfälligen Teil heißt „Prüfen“, nicht „Ersetzen“. Ersetzt wird im Teil-Blatt:
  Zeile, Ersetzen, Ersetzen.
- „Kette ersetzt.“ trägt „Rückgängig“. Dafür gibt es `components/<id>/undo-replace/` im Backend: aus
  einzelnen Aufrufen blieben zwei Zeiträume und gelöste Kopplungen zurück. **Backend zuerst
  ausrollen.**
- Das Rad steht nur an der Zeile, wenn mehrere Räder Aufgaben haben; sonst nennt es der Satz.
- „Wie prüfe ich das selbst?“ steht im Schritt „Prüfen“ statt unter „Mehr“.
- „Regal“ heißt im Teil-Blatt schon „Keller“, die übrigen Stellen folgen in Paket 4.

---

## Paket 4: Teile und Räder beim Namen

**Ergebnis:** Man findet Fahrten nach Rad, sieht im Keller alles, was dort liegt, und liest im
Verlauf, was passiert ist.

| Schritt | Wo |
| --- | --- |
| Fahrten: Auswahl „Alle Räder / Grizl / Ohne Rad“ ab zwei Rädern, in der Adresse als `?rad=`; gilt für Strichliste, Monate und Liste | `activity-list` |
| Strichliste mit Zeitraum: „Seit September: 31 Fahrten, 1.525 km, davon 8 nass“ | `ride-tally` |
| Zeile: Radname dazu, wenn nicht klar ist, um welches es geht; „Radcomputer“, „Datei“, „Von Hand“ raus, „Rolle“ bleibt als Text. **Regentropfen nicht anfassen.** `contain-intrinsic-size` an die Höhe anpassen | `ride-row.ts` |
| Keller: Laufradsätze, Einzelne Teile (alle aus `spare_components`), Ausgemustert. Teil ohne Platz bekommt „Platz wählen“ | `cellar-page` |
| „Regal“ wird überall „Keller“ | Tabelle, Spalte „4“ |
| Backend: Verlauf liefert Teilname, Produkt, Platz- und Teil-Id und beim Ausmustern die gefahrenen km | `history.py` |
| Backend: ausgemustert und eingebaut, selber Tag, selber Platz, wird ein Eintrag „ersetzt“ | ebenda |
| „Kette ersetzt“, darunter „Die alte hielt 2.140 km.“ | `shared/utils/history.ts` |

**Tests:** Backend `test_history.py`: Tausch wird ein Eintrag, km der alten samt Vor-km, zwei
Tausche am selben Tag, Query-Zahl wächst nicht. Frontend: `history.spec.ts`; `ride-row` (neu):
Regenfahrt zeigt `droplets` und „nass“, trockene nicht; Filter samt „Ohne Rad“ und Zurück-Taste;
Keller zeigt auch Teile, deren Baugruppe noch da ist.

**Entschieden und beim Bauen dazugekommen:**

- „Aufziehen“ im Keller tauscht sofort, ohne Rückfrage; der Toast sagt, was dafür in den Keller ging.
  Einen anderen Tag wählt man im Teil-Blatt.
- Auch einzeln Ausgemustertes steht im Keller, eingeklappt, mit „Zurückholen“.
- Fahrten ohne Rad: „ohne Rad“ in Gelb an der Zeile, dazu der Filter. Kein Hinweis über der Liste.
- „Das alte Teil hielt 2.140 km, 310 km weniger als das davor.“ „Teil“, weil Kette, Reifen und
  Bremsbeläge verschiedene Artikel brauchen. Bis 3 % Abstand heißt es „etwa so viel“.
- Der Server meldet den Tausch als `installed` mit `replaces` statt als neue Art. So versteht ihn
  auch die alte Oberfläche, und die Reihenfolge beim Ausrollen ist egal.
- Platz- und Teil-Id liefert der Verlauf nicht: eine Zeile führt zur Baugruppe, mehr braucht sie nicht.
- Die Strichliste beginnt am Monatsersten, sonst fehlten in „Seit Juli“ die ersten Julitage.

**Fertig, wenn** ein abgenommener Bremsbelag im Keller steht und eine Regenfahrt aussieht wie
heute.

---

## Paket 5: Einstieg

**Ergebnis:** Vom Knopf auf der Landing-Page bis zum ersten Rad ohne Umweg. Braucht E3 und E4.

| Schritt | Wo |
| --- | --- |
| Ansicht „Konto anlegen“ unter `/app/login/neu`: E-Mail, „Link schicken“, Strava-Knopf (Originalbild), „Ich habe schon ein Konto“. Der Aufruf bleibt `email-link/` | `login`, `app.routes.ts`, `nav.to.register()` |
| Landing-Page: „Kostenlos starten“ führt dorthin | `landingpage.html` |
| Leeres Konto: „Leg dein erstes Rad an.“ und drei Schritte (Rad, Teile, erste Fahrt), Knopf nur am offenen; keine Nullen, keine leere Strichliste | `dashboard` |
| Backend: Aufgabe, die nach dem Zustimmen das Wetter der alten Fahrten holt und den Verschleiß neu rechnet; Kern aus `recompute_wind`, mit Pause wegen der Limits von Open-Meteo, je Konto nur einmal gleichzeitig | `app_dashboard/api/tasks.py`, Auslöser in `PATCH me/` |
| Danach: Wetterfrage als Karte auf Start nach der ersten Fahrt, „Nicht jetzt“ blendet aus; Häkchen auf der Anmeldung entfällt (E4) | `dashboard`, `login`, `strava-callback` |
| Navigation mit vier Zielen (E3) | `main-nav` |
| Seitentitel im Browser-Tab: `title` je Route, „Fahrten – Kudos Care“, bei Rad und Fahrt mit Namen | `app.routes.ts`, `maintenances.routes.ts`, `index.html` |

Die Nachrechnung muss vor der verschobenen Frage fertig sein. Sonst bleibt der erste
Strava-Import dauerhaft ohne Wetter.

**Tests:** Backend: Zustimmen startet die Aufgabe einmal, Widerruf während des Laufs stoppt weitere
Abfragen, nichts geht ohne Einwilligung raus. Frontend: `login.spec.ts` neue Ansicht;
`landingpage.spec.ts` Ziel; Karte nur mit Fahrt und ohne Einwilligung; Navigation mit einem und
mit mehreren Rädern.

**Fertig, wenn** ein neues Konto ohne Strava mit einem Rad und einer Fahrt dasteht, ohne dass eine
Seite etwas Falsches oder Leeres zeigt.

---

## Texte

| Heute | Neu | Paket |
| --- | --- | --- |
| „Erneut versuchen“, „Noch einmal versuchen“ | „Nochmal versuchen“ | 1 |
| „Speichert…“, „Kudo schreibt…“, „Wird berechnet…“ | mit Leerzeichen: „Speichert …“ | 1 |
| „im Benutzermenü“ (Fahrt, KI-Dialog, E-Mail-Dialog, Datenschutz) | „im Konto“ | 1 |
| „Die Liste braucht Internet.“ bei jedem Fehler | „Die Strava-Routen ließen sich nicht laden.“ | 1 |
| „Fahrten kommen nur bei Rädern an, die auch bei Strava stehen.“ | „Beim Speichern einer Fahrt wählst du dieses Rad aus. Fahrten von Strava landen hier, wenn das Rad dort genauso heißt.“ | 1 |
| „Sobald Strava eine meldet“ (Showroom, Jahr ohne Fahrt) | „Sobald eine Fahrt dazukommt“ | 1 |
| „In den iOS-Einstellungen für diesen Browser erlauben“ auf jedem Gerät | „In den Einstellungen des Geräts erlauben“ | 1 |
| „Was diese Fahrt gekostet hat“ | „Verschleiß“ | 2 |
| „Als Nächstes dran“ (Werkstatt) | „Zu tun“ | 3 |
| „Alles im grünen Bereich. …“, „Nichts, auch nicht nach der nächsten Fahrt.“ | „Nichts zu tun, auch nicht nach der nächsten Fahrt.“ | 3 |
| „Durch neues ersetzen“ | „Ersetzen“ | 3 |
| „Prüfen / Freigeben“ | „Prüfen“ | 3 |
| „Das war an einem anderen Tag“ | Datumsfeld im Schritt: „Ersetzt am“, „Abgenommen am“, „Ausgemustert am“ | 3 |
| „Neues Teil ist drauf. … ist ausgemustert.“ | „Kette ersetzt.“ | 3 |
| „Geprüft. Der Status zählt ab jetzt neu.“ | „Kette geprüft.“ | 3 |
| „Unbekannt“ | „Keine Daten“ | 3 |
| Knopf „Fahrt“ | „Fahrt hinzufügen“ | 4 |
| „Im Regal“, „ins Regal“, „Im Regal, ohne Platz“ | „Im Keller“, „in den Keller“, „Braucht einen neuen Platz“ | 4 |
| „Wartet aufs Aufziehen“ | „Laufradsätze“ | 4 |
| „Anmeldelink schicken“ beim Anlegen | „Link schicken“ | 5 |
| „Noch kein Rad in der Garage.“ | „Leg dein erstes Rad an.“ | 5 |

## Für jedes Paket

1. Eigener Branch, `docs/design.md` und den Abschnitt im Wireframe lesen.
2. Bauen, Tests schreiben, `prettier` und im Backend `isort`, `black`, `flake8`.
3. In der echten App ansehen: 390 und 1440 px, hell und dunkel, mit und ohne Strava, Backend aus.
4. Checkliste am Ende von `design.md` abhaken.
5. `CLAUDE.md` des betroffenen Repos und `design.md` nachziehen: gebaute Bausteine verlieren den
   Vermerk „Ziel“, erledigte Abweichungen verschwinden. Hier den Stand oben ändern.

Backend vor Frontend ausliefern. Neue Felder sind immer leer erlaubt, damit eine ältere
Store-App weiterläuft.

**Auftrag für eine Sitzung:** „Setz Paket 1 aus docs/plaene/ux-umbau.md um. Halte dich an
docs/design.md und das Wireframe.“

## Später

Nicht Teil dieses Umbaus, im Audit als fehlend notiert:

- Preis je Teil und Kosten je Kilometer
- Liste „Ausstattung“: alles, was am Rad verbaut ist, auf einer Seite
- Teil direkt in den Keller legen, ohne es erst zu montieren (`POST slots/<id>/components/` mit
  `mount: false` gibt es schon)
