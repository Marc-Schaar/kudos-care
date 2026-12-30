# Kudos Care: Landingpage

**Self-authored under explicit creative delegation.** Der Auftraggeber hat das Interview
mit "entscheide du" beantwortet. Alles unten ist eine eigene Entscheidung, keine Aussage
von ihm. Einzige wörtliche Vorgabe: "nutze den scroll craft skill und mache besser".
Bestätigt: die `robots.txt`-Sperre bleibt, die Seite ist vor dem Launch nicht indexiert.

## Fakten (aus dem Code, nicht angenommen)

- Formel: `app_maintenance/api/services.py::WeatherWearCalculator`, Koeffizienten aus
  Migration `0006`. Heuristische Startwerte, noch nicht kalibriert. Muss auf der Seite stehen.
- Lebensdauer aus `component_templates.json`: Kette 2.000 km, Kassette 8.000 km,
  Reifen hinten 4.000 km, Reifen vorne 5.000 km, Bremsbeläge 3.000 km, Dichtmilch 120 Tage,
  Bremsflüssigkeit 730 Tage.
- Ampel: ab 80 % warn, ab 100 % kritisch.
- Nicht behaupten: Betriebsstunden, Höhenprofil, Gegenwind als Eingang der Formel, Motorrad,
  "0 manuelle Einträge", "Physik", "messbar".
- Marke: `KUDOS` + `CARE`, Lime `#c8f060`, Barlow Condensed + DM Mono, Rain `#38bdf8`,
  Status `#4ade80` / `#f59e0b` / `#f43f5e`. Keine Fotos, kein KIE-Key.

## Die acht Themen

1. **Stimmung:** Werkstatthandbuch trifft Regenfahrt. Präzise, trocken-witzig, nass.
   Referenzen: Explosionszeichnung im Shimano-Dealer-Manual; die Regenszene in "Blade Runner"
   als Stimmung, nicht als Look; Dieter Rams' Braun-Beschriftungen.
2. **Ablauf:** Satz über die Trennlinie. Beide Zähler laufen gleich. Stille. Regen, nur auf
   einer Seite. Selbst am Wetter drehen. Was der Tacho alles nicht weiß. Die Trennlinie
   wandert weg, das ganze Rad steht im Klartext da.
3. **Energie:** ruhig, ruhig, still, dann laut, dann ruhig mit eigener Hand, dann knapp,
   dann Ruhe.
4. **Gefühl:** siehe Kurve. Der eine Moment: der Regen, der an der Linie aufhört.
5. **Was keine andere Seite tut:** Regen fällt nur auf einer Hälfte des Bildschirms, und dort
   läuft dieselbe Fahrt doppelt so schnell. Die Zahl kommt aus der echten Formel im Browser.
6. **Stil:** dicht und technisch statt premium-minimal: technische Zeichnung, Bemaßung,
   zwei harte Gründe (Graphit und Zeichenpapier).
7. **Struktur:** getrennte Hälften, keine durchgehende Welt. Split Stage.
8. **Material:** keins. Zeichnung als ehrliches Mittel für ein Produkt, das rechnet
   (Welt 8 "Technical drawing"), plus die Bike-Geometrie in echten Millimetern.

## Zweck

- **Für wen:** Leute, die regelmäßig Rad fahren, Strava nutzen und ihre Teile selbst oder in
  der Werkstatt pflegen. Sie wissen, dass eine Kette irgendwann fällig ist, aber nicht wann.
- **Was am Ende geglaubt werden soll:** "Mein Tacho sagt mir nicht, wann mein Rad Wartung
  braucht. Kudos Care schon."
- **Eine Aktion, ein Label:** `Mit Strava verbinden`.

## Die Reise

| # | Beat | Was sich ändert |
|---|---|---|
| 1 | Neugier | Ein Satz läuft über eine Trennlinie durch dasselbe Rad |
| 2 | Einverständnis | Beide Zähler laufen im Gleichschritt: "Da sind sich beide einig" |
| 3 | Stille | Räder stehen, kein Text, die ersten Tropfen |
| 4 | Wende (Peak) | Regen nur links, die Zahl läuft davon, die Linie kippt |
| 5 | Selbst prüfen | Der Besucher dreht am Wetter, die Formel rechnet |
| 6 | Überzeugung | Vier Dinge, die der Tacho nicht kann. Papier wird schmaler |
| 7 | Auflösung | Linie am Rand, Regen hört auf, neue Kette, eine Aktion |

## Feeling Curve

Eine Zeile je Akt: erst das Gefühl, dann was es auslöst.

```
1  Neugier          ein Satz über die Trennlinie, dasselbe Rad in zwei Welten, nichts erklärt sich
2  Sorglosigkeit    0 km | 0 km, beide Zähler laufen gleich, die Räder drehen, "da sind sich beide einig"
3  Anspannung       Text weg, Räder stehen, Kamera geht auf die Kette, die ersten Tropfen
4  Ungläubigkeit    es regnet nur links, die Zahl läuft davon, 2.026 km gegen 1.540 km
5  Kontrolle        die eigene Hand am Wetter, die Hälfte reagiert sofort, die Zahlen stimmen
6  Gewissheit       vier knappe Vergleiche, das Papier schrumpft, der Tacho verstummt
7  Erleichterung    Regen hört auf, Papier ist weg, neue Kette, ein Knopf
```

**Authored silence:** Akt 3 (t 1,9 bis 2,5) ist Absicht. Kein Text, keine Kilometer, die Räder
stehen. Nur die Kamera fährt und die ersten Tropfen fallen.

**Der Peak (Akt 4):** "Der Bildschirm ist zweigeteilt, es regnet nur auf der einen Hälfte, und
da läuft die Zahl plötzlich doppelt so schnell."

**Tell-someone:** Es ist die Seite, auf der es nur auf der einen Hälfte des Bildschirms regnet
und deine Kette dort doppelt so schnell altert.

## Struktur

**Grammatik: Split Stage.** Der Vergleich ist das Produkt, und "Tacho gegen Kette" ist exakt ein
Argument mit zwei Seiten. Warum die anderen nicht:

- *Filmic one-shot:* braucht Footage und verbietet sichtbare Abfolge. Hier gibt es kein Material
  und die Fahrtenliste ist Information.
- *Chaptered editorial:* zu viel Text für ein Produkt, dessen Aussage in zwei Zahlen passt.
- *Live surface:* das Produkt hat Screens, aber die Aussage ist die Abweichung, nicht die UI.
- *Continuous world:* teuer und ohne Footage nicht machbar.
- *Typographic poster:* die Zeichnung trägt mehr als ein Satz.
- *Gallery:* es gibt keine Auswahl zu zeigen.
- *Rhythmic cutlist:* Tempo widerspricht einem Produkt, das auf Genauigkeit baut.

**Signature Move:** Das Wetter gehört nur einer Hälfte. Der Regen endet hart an der Trennlinie;
drei Regler (Regen, Temperatur, Wind) färben und durchnässen nur die dunkle Seite und rechnen mit
der echten Formel. Das eingestellte Wetter landet im Abschluss-Satz.

**Lage der Hälften:** Links die Kette, rechts der Tacho. Das folgt dem Rad: in der
Antriebsseiten-Ansicht fährt es nach rechts, die Kette liegt hinten, der Tacho vorn am Lenker.

## Score

| Akt | Span (vh) | Device | Warum |
|---|---|---|---|
| 1 Neugier | 0,55 | `pin`, Ebenen + Pointer-Parallaxe | Zeichnung mit echter Tiefe vor dem ersten Scroll |
| 2 Sorglosigkeit | 1,35 | `count`, im Gleichschritt | Gleichlauf ist die Aussage, Zahlen tragen sie |
| 3 Stille | 0,6 | leeres `pin`, Kamera | Der Peak braucht etwas, wovon er sich abhebt |
| 4 Peak | 3,6 | bespoke Canvas-Regen + Teilung kippt | Größte Fläche, größte Änderung |
| 5 Kontrolle | 1,5 | Eingabe, kein Scroll | Scroll hört auf, die Hand übernimmt |
| 6 Gewissheit | 1,4 | `reveal` je Seite, Linie wandert | Jede Zeile drückt das Papier weiter weg |
| 7 Auflösung | 1,2 + Hold | Kollaps, `reveal` über die volle Fläche | Das Ende der Grammatik |

Sechs Familien, gesamt rund 10,5 vh, kein Band 13,6 bis 13,8. Der Peak ist der längste Akt.
Verboten durch die Grammatik und nicht verwendet: `pan`, `spotlight`, `magnet`, `drift`, `scrub`.

## Ebenen-Vertrag

| Ebene | Inhalt | Bewegung | Occlusion |
|---|---|---|---|
| Fern | Höhenlinien, je Seite im eigenen Ton | kleinste Verschiebung | hinter allem |
| Mitte | Fahrbahn mit Maßstabs-Strichen | mittel | Räder stehen darauf |
| Motiv | Das Rad, Räder und Kette drehen physikalisch korrekt | Kamera, Kontaktpunkt am Boden | Rohre verdecken Speichen |
| Nah | Leitpfosten, die vorbeiziehen | stärkste Verschiebung | laufen vor dem Rad durch |
| Atmosphäre | Regen, nur dunkle Seite | eigene Zeit, Intensität aus den Daten | vor dem Rad, hinter dem Text |
| Text + Regler | Semantisches HTML | stehen | immer lesbar |

## Abweichung vom Skill, bewusst

Die Engine wird nicht eingebunden: sie hat kein Teardown (Listener und rAF-Loop laufen nach dem
Routenwechsel weiter) und `scrollcraft.css` setzt `html`/`body` global zurück, was die übrige App
träfe. Die Seite treibt ihre Bühne lokal und behält die `data-sc-*`-Marker, damit der Harness läuft.

## Feel-Check

Nicht wirklich kalt: ich habe die Seite selbst gebaut. Ein Durchlauf über die Kontaktblätter, ein
Wort je Akt, erst danach mit der Kurve oben verglichen.

| Akt | Geplant | Gespürt | Folge |
|---|---|---|---|
| 1 | Neugier | Neugier | keine |
| 2 | Sorglosigkeit | Ruhe | passt |
| 3 | Anspannung | Erwartung, schwächer als geplant | Offen: die Zähler bleiben stehen, die Stille ist nicht ganz leer |
| 4 | Ungläubigkeit | Ungläubigkeit | Größte Änderung auf dem Blatt und längster Akt, wie geplant |
| 5 | Kontrolle | zuerst Unruhe | Rad tritt jetzt vor den Reglern zurück, Regen hinter den Text |
| 6 | Gewissheit | Gewissheit, mit Humor | keine |
| 7 | Erleichterung | Erleichterung | Regen hört vor dem letzten Bild auf, neue Kette statt Rot |

## Nachtrag: Scroll-Hinweis und Erklärtexte

Auf ausdrücklichen Wunsch des Auftraggebers, gegen die Skill-Regel „kein Scroll-Cue“: eine
Beschriftung `Scrollen: eine Saison fahren` unten auf dem Papier, ohne Pfeil. Daneben läuft
ein kurzer Strich wie eine Fahrbahnmarkierung nach unten. Sie erscheint nach 1,2 s und bleibt
stehen, bis das Papier schrumpft (`HINT_END`, Ende des Vergleichs). Bei reduzierter Bewegung
entfällt sie, dort scrollt die Seite normal.
Die Nebentexte erklären jetzt den Ablauf (Strava, Kudo, Ampel, Vorhersage-Mail, Einwilligung);
der fünfte Vergleich (Fahrrhythmus) bekommt seine Cue-Zeit aus derselben Verteilung.

## Nachtrag: das echte Rad

Wunsch des Auftraggebers: die Scroll-Animation mit dem Rad auf ein neues Level bringen, mit
Higgsfield, aber sehr wenigen Credits. Der Rest ist eigene Entscheidung. Damit gelten oben
„Keine Fotos“ (Fakten) und „Material: keins“ (Thema 8) nicht mehr.

**Idee:** Papier ist die Theorie, die dunkle Seite die Wirklichkeit. Rechts bleibt die Zeichnung,
links steht dasselbe Rad als Foto und wird dreckig, während der Tacho nichts davon merkt. An der
Trennlinie läuft jede gezeichnete Linie in das fotografierte Bauteil.

**Material:** zwei Standbilder, kein Video. Teileblatt sauber, dasselbe Blatt dreckig. Räder,
Kurbel und Kette bewegt der Browser, dadurch hängt alles weiter an Scroll, Reglern und Formel.

| Ebene | Neu | Bewegung |
|---|---|---|
| Motiv, dunkel | Foto aus Einzelteilen, Kette in der Ampelfarbe | wie die Zeichnung, bei Tempo unscharfe Speichen |
| Dreck | dreckiges Blatt über dem sauberen | mit den nassen Kilometern, vor der neuen Kette gewaschen |
| Straße | Spiegelung und Spritzwasser | mit Regen und Radtempo, trocknet langsam ab |

- **Erster Blick:** Das Foto wischt einmal über die Zeichnung, sobald es geladen ist. Ohne Bilder
  bleibt die Zeichnung, die Seite funktioniert genauso.
- **Kamera:** Im Regen näher dran, aber mit Straße im Bild, weil die Spiegelung zum Regen gehört.
  Am Telefon steht das Rad auf der Trennlinie, auch wenn sie wandert.
- **Peak:** bleibt der Regen an der Linie. Der Dreck verstärkt ihn, er ist kein zweiter Höhepunkt.
- **Reduzierte Bewegung und flache Fenster:** Foto im Endzustand der Saison, dreckig, ohne Loop.

## Nachtrag: Landschaft, Pedale, Radcomputer und stehendes Licht

Wunsch des Auftraggebers: Hintergrund, Pedale und Radcomputer ebenfalls als Foto, und das Licht auf den
drehenden Teilen von ihnen lösen, weil es wie eine Unwucht aussah.

**Idee:** dieselbe wie beim Rad. Links die Landschaft als Foto, rechts dieselben Umrisse als Linie, an
der Trennlinie läuft jede Hügelkante weiter.

| Ebene | Neu | Bewegung |
|---|---|---|
| Hügel, Waldkante, Bäume | Foto, je eine nahtlose Kachel | je ferner, desto langsamer und desto weniger Kamerafahrt |
| Straße | Foto mit Randlinie und Gras, im Regen nass | schlupffrei unter den Reifen, bei Tempo unscharf |
| Leitpfosten | Foto, Reflektor in Lime | vor dem Rad, der letzte ist durch, wenn es bei 1.000 km steht |
| Pedale | Foto, das hintere im Schatten | hängen an der Kurbel und bleiben waagerecht |
| Radcomputer | Foto, flach von der Seite, vom Bildschirm nur ein Streifen in Lime | fest am Lenker |
| Licht und Schatten | eigene Ebene über Rädern, Kassette, Kettenblatt | steht still, nur das Teil dreht sich |

- **Himmel oben fast schwarz**, damit die Texte darauf stehen können. Der Kleintext der dunklen Seite ist
  dafür etwas heller als vorher.
- **Hinter den Reglern und dem Vergleich** tritt die Landschaft mit dem Rad zurück, aber nicht so weit.

## Nachtrag: Texte, Regen, Zeichnung, Knopf und Anzeigen

Wunsch des Auftraggebers: Die Texte wirkten zu schlicht, vor allem auf viel Hintergrund. Regen detaillierter,
Zeichnung hochwertiger, ein Hover mit Übergang am Knopf, und die Balken der Baugruppen sollen sich beim Drehen
am Wetter langsam füllen wie an einem alten Verstärker.

**Idee:** Die Texte bekommen die Instrumente, von denen sie sprechen, statt Kästen und Schmuck.

| Ebene | Neu | Bewegung |
|---|---|---|
| Tachostand, Kettenverschleiß | Zählwerk mit rollenden Ziffern, Skala mit Warn- und Grenzmarke | mit der Fahrt |
| Text auf Foto | kein Kasten, weich auslaufender Schatten hinter den Zeilen | steht |
| Regen | drei Tiefen, Tropfen mit Kopf und Spur, Aufschlag auf Rad und Straße, Tropfen laufen an der Trennlinie ab | aus Regen und Wind der Daten |
| Zeichnung | Schraffur statt Fläche, Kleinteile, Achsen, Maß 28″, Millimeterpapier | Papier wandert mit der Trennlinie |
| Baugruppen | 20 Lampen je Zeile von ×1 bis zur Kappe ×3, Lime, Orange, Rot | in knapp 0,5 s hinauf, die Spitze bleibt kurz stehen und fällt Lampe für Lampe |
| Knopf | im Hover wird die Fläche etwas größer und heller, die Schrift steht | 0,2 s |

- **Der Faktor springt sofort**, nur die Lampen laufen nach. Die Zahl ist die Aussage.
- **Reduzierte Bewegung:** Lampen und Knopf wechseln ohne Übergang.

## Nachtrag: Stückliste, Schwenk zur Anmeldung, Werkstatt

Wunsch des Auftraggebers: Die Zahlen am Rad im Schlussbild besser darstellen, der Radcomputer zeigte zu viel
Bildschirm, und „Kostenlos starten“ soll wie in einer 3D-Szene zur Seite schwenken und bei der Anmeldung
ankommen, die einen eigenen Hintergrund haben darf.

**Idee:** Die Zahlen werden zur Stückliste einer technischen Zeichnung. Und die Anmeldung ist kein neuer Ort,
sondern der Raum neben der Straße: Wer bei Regen heimkommt, schwenkt durch das offene Tor in die Werkstatt.

| Ebene | Neu | Bewegung |
|---|---|---|
| Zahlen am Rad | keine Kästen: Skala, Zahl, Teil und Restweg auf einer Linie unter dem Rad, je Teil eine Hinweislinie | zählen mit dem Scrollen hoch |
| Schwenk | Landing-Page und Werkstatt als zwei Wände, die sich an einer Kante berühren | 1,2 s, Text und Rad ziehen schneller vorbei als die Wand |
| Anmeldung | Foto einer dunklen Werkstatt, links das Tor zur Straße, ein Rad unter der Lampe | steht |
| Formular | frei auf der dunklen Wand, sonst auf Glas | kommt im Schwenk mit herein |

- **Steht die Trennlinie im Rad** (Startszene am Desktop), bleibt das Rad beim Schwenk an der Wand, sonst
  risse es an der Linie auf.
- **Zurück geht es genauso:** „Was ist Kudos Care?“ dreht die Kamera wieder zur Straße. Das Formular geht als
  Teil der Wand mit hinaus.
- **In der Werkstatt** wechselt das Formular seine Größe weich, und die Knöpfe haben denselben Übergang wie
  der Knopf der Landing-Page.
- **Reduzierte Bewegung:** kein Schwenk, ein normaler Seitenwechsel.

## Nachtrag: Einfachere Texte, Telefon mit senkrechter Linie

Wunsch des Auftraggebers: leicht verständlich, nicht zu technisch, professionell und trotzdem locker. Am
Telefon überzeugte die waagrechte Trennlinie nicht, und die Anmeldung soll ohne Rollen passen.

- **Überschrift:** „Regen setzt der Kette zu. Dein Tacho merkt nichts.“
- **Regen in Worten** (leicht, mäßig, stark) statt in Millimetern, im Abschluss drei Schritte bis zur ersten Mail.
- **Telefon:** dieselbe Teilung wie am großen Bildschirm. Links Foto und Kette, rechts Zeichnung und Tacho,
  alles bewegt sich quer zum Scrollen.
- **Einwilligung genau benannt:** Zustimmung brauchen nur die standortbezogenen Wetterdaten.
