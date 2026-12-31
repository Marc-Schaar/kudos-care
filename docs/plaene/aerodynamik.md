# Plan: Aerodynamik verbessern (CdA)

Stand: 1. Dezember 2026, umgesetzt (Phasen 1–4). Entschieden wurde nach den Empfehlungen
unten: Positionen als feste Vorgaben, umbenennbar, höchstens vier; Fahrergewicht einmal im
Konto, Radgewicht je Rad; Live-Balken ohne Bezug in der aktuellen Richtung ausgeblendet.

**Was beim Bauen dazukam (gegenüber dem Plan):**

- Ohne Positionsmarken gibt es einen absoluten CdA erst ab **drei** Richtungen, nicht zwei.
  Bei zwei Richtungen verschwindet ein Umsitzen an der Kurve im Windfehler. Beim
  Durchklicken stand so „CdA 0,13, Windmodell 4,8 m/s daneben“ da. Dazu: Werte außerhalb von
  0,15–0,7 m² gelten als unplausibel, und eine Fahrt mit erkannten, noch nicht zugeordneten
  Wechseln bekommt keinen einzelnen CdA.
- Erkannte Wechsel brauchen neben 6 % auch drei Standardfehler; vorher schlug reines
  Rauschen Wechsel vor.
- Ohne Tempo-Stream (Radcomputer, viele GPX) kommt die Beschleunigung aus der Distanz der
  ersten und letzten 5 s eines Fensters, sonst sähe Anfahren aus wie Luftwiderstand.
- Die GPS-Höhe rauscht: 2 m über 20 s sind bei 84 kg rund 80 W. Live wird deshalb über
  mehrere Fenster gemittelt und die Anzeige geglättet. Ein Barometer gibt es im Browser nicht.
- `Crr` ist noch nicht überschreibbar (Vorgabe je Radtyp); für den Positionsvergleich kürzt
  es sich heraus, für den absoluten Wert nicht.

**Ergänzt um Fotos:** Konto → Fahrer → „Stirnfläche vergleichen“
(`app-account/frontal-area-page`) misst auf der Rolle die Fläche von vorn und zeigt, welche
Positionen einen Positionstest wert sind. Nur im Browser, ohne Backend.

Wo was steht: `kudos_care_backend/app_dashboard/api/aero.py` (Auswertung),
`app-radcomputer/core/aero.ts` (Live-Kopie), `core/aero-test.ts` (Positionstest),
`app-activity/components/aero-card` (Fahrt-Seite). Altfahrten: `manage.py
backfill_ride_streams`.

## Ziel

Fahrer mit Leistungsmesser erfahren, **welche ihrer Sitzpositionen wie viel bringt**, und
bekommen das in Watt und Minuten übersetzt:

1. **Umsitzen markieren** (Radcomputer): eine Taste für „jetzt Unterlenker“, „jetzt Aufleger“.
2. **Live am Lenker**: ein Balken wie beim Wind, der nach dem Umsitzen zeigt, wie viel
   aerodynamischer (oder schlechter) die neue Position ist als die Grundposition.
3. **Auswertung nach der Fahrt** (App): Vergleich der Positionen dieser Fahrt („Unterlenker
   −11 % gegenüber Bremsgriffen, bei deinem Tempo 24 W oder 3:10 min auf dieser Fahrt“), Verlauf
   über Wochen, dazu ein absoluter CdA als Zugabe.

## Physik (eine Formel, zwei Orte)

Leistungsbilanz je Messpunkt:

```
P·η = ½·ρ·CdA·v_luft²·v  +  Crr·m·g·cos θ·v  +  m·g·sin θ·v  +  m·a·v
```

| Größe | Herkunft |
| --- | --- |
| `P` | Leistungsmesser (Pflicht, ohne Watt keine Schätzung) |
| `v` | GPS bzw. Geschwindigkeitssensor, geglättet |
| `v_luft` | `v` + Gegenwindanteil. Wind aus `api/wind.py` bzw. live aus `GET radcomputer/wind/`, auf Fahrerhöhe umgerechnet (10 m → ~1 m, Faktor ~0,7, log. Profil) |
| `ρ` | aus Temperatur, Luftdruck, Höhe (Open-Meteo, schon unter Wetter-Einwilligung) |
| `m` | Fahrer + Rad, **neue Eingabe** (siehe Datenschutz) |
| `Crr` | Vorgabe je Radtyp/Reifen (Straße 0,004, Gravel 0,006, MTB 0,008), überschreibbar |
| `θ`, `a` | aus Höhe bzw. Geschwindigkeit, geglättet |
| `η` | 0,975 (Antrieb) |

Nach `CdA` aufgelöst. Wie bei der Verschleißformel gibt es **eine** Implementierung im
Backend (`app_dashboard/api/aero.py`) und **eine** markierte Kopie im Radcomputer
(`core/aero.ts`). Änderungen werden in beiden nachgezogen, Tests prüfen dieselben Beispielwerte.

Gezählt werden nur „ruhige“ Abschnitte: > 22 km/h, Leistung > 100 W, Steigung zwischen −2 und
+2 %, kaum Beschleunigung, kein Bremsen, Kurs stabil, kein Windschatten erkennbar. Alles
andere fällt heraus, bevor gerechnet wird.

## Der Kern: Was innerhalb einer Fahrt gleich bleibt

Ein absoluter CdA ist schwer zu treffen. Der Modellwind von Open-Meteo liegt pro Ort und
Stunde oft 1–3 m/s daneben, und bei 30 km/h verschiebt schon **1 m/s Gegenwindfehler den CdA
um rund 25 %** (der Fehler geht quadratisch über `v_luft` ein: (9,33 / 8,33)² ≈ 1,25). Das ist
mehr als der Unterschied zwischen Bremsgriffen und Unterlenker (typisch 10–15 %).

Die meisten Fehlerquellen sind aber **innerhalb einer Fahrt dieselben**:

| Fehlerquelle | über die Fahrt | im Vergleich zweier Positionen |
| --- | --- | --- |
| Skalierung des Leistungsmessers (±1–2 %) | gleich | kürzt sich ganz heraus |
| Gewicht, Antriebsverlust, Luftdichte | gleich bzw. langsam | kürzt sich heraus |
| Rollwiderstand `Crr` | fast gleich | kürzt sich bei ähnlichem Tempo weitgehend heraus |
| Fehler des Modellwinds (ein Vektor) | gleich über ~1 h und ein paar km | kürzt sich heraus, **wenn beide Positionen in derselben Richtung gefahren werden** |
| Böen, Windschatten, Straßenbelag | wechselt | Rauschen, wird durch Mitteln kleiner |

Der Haken steckt in der vorletzten Zeile. Der Windfehler ist zwar ein fester Vektor, er wirkt
aber je nach Fahrtrichtung verschieden: auf dem Hinweg als Gegenwind, auf dem Rückweg als
Rückenwind. Beispiel bei 30 km/h und 1 m/s Fehler:

- Bremsgriffe und Unterlenker **in derselben Richtung**: beide Werte sind um ~25 % zu hoch,
  das Verhältnis stimmt auf etwa 1 % (der Rest kommt nur daher, dass man im Unterlenker etwas
  schneller fährt).
- Bremsgriffe **hin**, Unterlenker **zurück**: der eine Wert ist 25 % zu hoch, der andere 23 %
  zu niedrig, das Verhältnis liegt **60 % daneben**.

Daraus folgen drei Regeln, die den ganzen Plan tragen:

1. **Umsitzen wird markiert**, damit die Rechnung weiß, welche Abschnitte zu welcher Position
   gehören.
2. **Positionen werden nur innerhalb derselben Fahrt, in ähnlicher Richtung (±25°) und zeitlich
   nah (≤ 30 min) verglichen.** Dann kürzen sich alle festen Fehler heraus, inklusive Yaw-Winkel
   bei Seitenwind.
3. **Fährt man in mehreren Richtungen, lässt sich der Windfehler selbst schätzen** (siehe
   Auswertung). Erst damit wird auch der absolute CdA brauchbar.

## Umsitzen erfassen

**Positionstaste im Radcomputer** (Hauptweg):

- Eigene Liste von 2–4 Positionen, vorbelegt mit Bremsgriffe, Unterlenker, Oberlenker,
  Aufleger; umbenennbar (z. B. „Aero-Hoods“). Eine davon ist die **Grundposition**.
- Eine große Taste auf der Fahrtseite zeigt die aktuelle Position. Antippen öffnet die 2–4
  Positionen als große Flächen, ein Tipp wählt. Bei nur zwei Positionen wechselt ein Tipp
  direkt.
- Gespeichert als eigene Liste `positions: [{t, key}]` im Recorder, **nicht als Runde**: Runden
  gehen mit der TCX-Datei zu Strava, dort stünden sonst lauter Runden für jedes Umsitzen. Beim
  Speichern geht die Liste als zusätzliches Feld an `activities/import/` und landet an der Fahrt.
- Umsitzen beim Anfahren oder Bremsen ist kein Problem: die ersten 10 s nach jeder Markierung
  werden verworfen, ebenso alles, was nicht ruhig ist.

**Automatische Erkennung** (Zugabe, nach der Fahrt):

- Sprünge im gleitenden CdA von ≥ 6 %, die ≥ 30 s bei stabilem Kurs anhalten, werden als
  „vermutlich umgesessen“ vorgeschlagen. Auf der Fahrt-Seite lassen sie sich einer Position
  zuordnen oder verwerfen.
- Das ist der einzige Weg für Fahrten von Strava oder einem anderen Gerät, die keine
  Markierungen haben.

## Auswertung je Fahrt (Backend + App)

`GET /api/activities/<id>/aero/` → `{status, positions: [...], cda, cda_range, wind_error,
share: {air, roll, climb}}`. `status` erklärt das Fehlen: `no_power`, `no_mass`,
`too_few_segments`, `no_weather`, `no_positions`.

**Positionsvergleich (die Hauptaussage):**

- Ruhige Abschnitte werden nach Richtung (8 Sektoren à 45°) und Zeit (30-min-Fenster) in
  Fächer sortiert. Verglichen wird nur innerhalb eines Fachs, in dem beide Positionen vorkommen;
  die Fächer werden nach der kleineren Abschnittszahl gewichtet.
- Ergebnis je Position gegenüber der Grundposition: Abweichung in % mit Spanne, dazu übersetzt
  in Watt bei deinem Tempo (`ΔP = ½·ρ·ΔCdA·v_luft²·v`) und in Zeit auf dieser Fahrt.
- Gibt es kein gemeinsames Fach, sagt die Seite das („Unterlenker nur auf dem Rückweg gefahren,
  kein fairer Vergleich möglich“), statt eine Zahl zu erfinden.

**Absoluter CdA mit geschätztem Windfehler (Zugabe):**

Unbekannt sind je Position ein `CdA_k` und für die ganze Fahrt **ein** Windfehler-Vektor
`(Δu, Δv)`. Je Abschnitt `i` mit Kurs `φ_i`:

```
v_luft,i = v_i + h_i + Δu·cos φ_i + Δv·sin φ_i
y_i      = P_i·η − P_roll,i − P_steig,i − P_beschl,i  =  CdA_k(i) · ½·ρ·v_luft,i²·v_i
```

Für einen festen Windfehler ist das in `CdA_k` linear (Ausgleich durch den Ursprung, eine Zeile
je Position). Der Windfehler wird über ein Gitter gesucht (±4 m/s in 0,25-m/s-Schritten, 33×33
Punkte); das kostet bei ein paar hundert Abschnitten Millisekunden, numpy ist im Backend
vorhanden. Bestimmbar ist der Windfehler nur, wenn die Fahrt mindestens zwei Richtungen mit
≥ 60° Abstand enthält, sonst bleibt `cda` aus und nur der Positionsvergleich steht da.

Daneben: Anteil der Leistung für Luft, Rollen und Steigung, und der CdA der Grundposition über
die letzten Fahrten je Rad (zeigt, ob eine neue Sitzposition oder ein neuer Helm etwas bringt).
Die optionale KI erzählt nur diese Zahlen nach (Einwilligung, Prüfung direkt vor dem Aufruf).

## Live im Radcomputer

- **Vergleichsbalken** wie der Windbalken: Mitte = Grundposition, nach unten grün
  (aerodynamischer), nach oben rot, dazu die Zahl („−9 %“). Gerechnet aus einem gleitenden
  Fenster von 20–30 s.
- **Bezug ist die Grundposition in derselben Richtung.** Der Radcomputer merkt sich je
  45°-Sektor den letzten ruhigen Grundpositions-Wert der vergangenen 30 min. Nach dem
  Umsitzen vergleicht der Balken gegen den Wert aus dem Sektor, in dem man gerade fährt.
- Fehlt dieser Bezug (andere Richtung als vorhin), zeigt der Balken das an („kurz in
  Grundposition fahren“), statt einen Vergleich gegen den Wert aus der Gegenrichtung zu zeigen,
  der um den doppelten Windfehler daneben läge. Sobald die Fahrt zwei Richtungen hatte, kann
  der im Browser geschätzte Windfehler (dieselbe Gitter-Suche, `core/aero.ts`) diese Lücke
  schließen.
- Ausgegraut, solange der Abschnitt nicht ruhig ist („wartet auf gleichmäßige Fahrt“), damit
  beim Anfahren oder Bremsen keine Zahl springt.
- Datenfeld `aero` mit derselben Zahl für frei belegte Datenseiten; optional eine kurze Ansage
  nach dem Umsitzen (vorhandenes `audio-feedback.ts`).

## Positionstest (geführt)

Für eine belastbare Zahl in 15–20 Minuten, als Modus im Radcomputer:

- Flache Strecke hin und zurück (oder eine Runde mit mehreren Richtungen).
- **Jede Position in jeder Richtung**, abwechselnd in Blöcken von 1–2 min: hin A–B–A–B, zurück
  B–A–B–A. So steht jede Position gleich oft mit und gegen den Windfehler, und eine langsame
  Änderung des Windes verteilt sich auf beide.
- Konstante Leistung vorgeben (Zielwatt aus dem Trainingsmodus), der Radcomputer sagt die Wechsel
  an und setzt die Markierungen selbst.

## Phasen

### 1. Rohdaten und Markierungen speichern (Backend, Voraussetzung)

- `RideStream` hat heute nur `latlngs` und `time_series`. Dazu kommen `watts`, `altitude`,
  `velocity_smooth` und `temp`, wo vorhanden: Strava-Streams-Abfrage erweitern, Datei-Import
  (GPX/TCX/FIT) und Radcomputer-TCX lesen Leistung und Höhe mit ein, Backfill-Command analog
  `recompute_wind` (`--pause` wegen Strava-Limits).
- Positionsmarken: Feld an der Fahrt (`positions` als JSON), über `activities/import/` befüllt.
- Positionsliste und Gewicht je Nutzer (siehe offene Entscheidungen).

### 2. Positionstaste und Auswertung

- Taste im Radcomputer, Speichern der Marken.
- `app_dashboard/api/aero.py`: ruhige Abschnitte, Fächer nach Richtung/Zeit,
  Positionsvergleich, Windfehler-Gitter, absoluter CdA.
- Fahrt-Seite: Karte „Aerodynamik“ mit dem Vergleich, Abschnitte auf der Strecke nach Position
  einfärbbar (gleiche Abschnittslogik wie `wind_segments`).

### 3. Live-Balken

`core/aero.ts`, Bezug je Richtungssektor, Balken und Datenfeld.

### 4. Feinschliff

Geführter Positionstest, automatische Erkennung des Umsitzens, Kalibrierung von `Crr` über eine
Ausrollprobe.

## Datenschutz

- Gewicht ist ein personenbezogener, gesundheitsnaher Wert: freiwillig, nur Fahrer+Rad als eine
  Zahl, löschbar im Konto, nie an die KI ohne KI-Einwilligung, nie in Logs.
- Keine neuen Drittanbieter: Wind und Luftdichte kommen aus den schon eingewilligten
  Open-Meteo-Abrufen.
- Positionsmarken und Strava-Daten (Leistung, Höhe) bleiben in Kudos Care; die Marken gehen
  nicht zu Strava, Strava-Daten werden beim Trennen mitgelöscht.

## Aufwand (grob)

| Phase | Aufwand |
| --- | --- |
| 1 Rohdaten, Marken, Backfill | 2 Tage |
| 2 Positionstaste + Auswertung | 4–5 Tage |
| 3 Live-Balken | 2–3 Tage |
| 4 Positionstest, Auto-Erkennung | 3–4 Tage |

## Offene Entscheidungen

1. **Positionsliste**: feste Vorgaben zum Auswählen oder frei benennbar? Empfohlen: Vorgaben,
   umbenennbar, maximal vier, damit die Taste am Lenker bedienbar bleibt.
2. **Gewicht**: je Rad (Rad wechselt) oder einmal Fahrergewicht plus Radgewicht je Rad?
   Empfohlen: Fahrergewicht einmal, Radgewicht je Rad. Für den Positionsvergleich allein ist
   das Gewicht übrigens fast egal (es kürzt sich heraus), wichtig wird es erst für den
   absoluten CdA und am Berg.
3. **Live ohne Bezug in der aktuellen Richtung**: Balken ausblenden (empfohlen, bis der
   Windfehler geschätzt ist) oder mit Warnhinweis trotzdem zeigen?
4. **Reihenfolge**: Phase 2 vor 3 (empfohlen). Die Auswertung zeigt erst, ob die echten Fahrten
   genug ruhige Abschnitte je Richtung hergeben.
