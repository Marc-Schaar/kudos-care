# Rad und Landschaft der Landing-Page

Nötig nur, wenn etwas anders aussehen soll. Erzeugt `public/landing/`, je groß und fürs Telefon
(`-m`):

- `bike-{clean,dirty}`: Atlas mit Rahmen, Laufrad, Kurbel, Kassette, Pedal und Radcomputer, dazu Licht
  und Schatten der drehenden Teile. `photo-bike.ts` setzt daraus das Rad zusammen und bewegt es.
- `land-{far,wood,trees,road,rush}`, `land-post`: Hügel, Waldkante, Bäume, Straße, Straße in Fahrt,
  Leitpfosten. Dazu entsteht `landing-scene/landscape-lines.ts`, dieselben Umrisse als Linien für das
  Papier.

Dazu `public/workshop/` für Anmeldung und App:

- `workshop.py`: `workshop.webp`, `workshop-m.webp`, das Bild hinter der Anmeldung.
- `empty_workshop.py`: `room.webp` (ohne Rad) und `wall.webp` (auch ohne Werkbank), die Bühnen der App.
  Dort steht das Rad des Nutzers. Braucht nur `workshop.webp`.
- `wheel.py`: `wheel.webp`, das einzelne Laufrad im Keller, aus dem Atlas der Landing-Page.

1. Vorlagen besorgen (PNG), siehe unten.
2. Außerhalb des Projekts eine Python-Umgebung anlegen:
   `pip install pillow numpy scipy opencv-python-headless`.
3. In `tools/landing-bike` bauen, unter Windows mit `PYTHONUTF8=1`:
   - `python build.py <sauber.png> <dreckig.png> <anbauteile.png> ../../public/landing`
   - `python landscape.py <landschaft.png> <strasse.png> <anbauteile.png> ../../public/landing ../../src/app/features/app-landing/components/landing-scene/landscape-lines.ts`
   - `python workshop.py <werkstatt.png> ../../public/workshop`
   - `python empty_workshop.py ../../public/workshop/workshop.webp ../../public/workshop`
   - `python wheel.py ../../public/landing/bike-clean.webp ../../public/workshop/wheel.webp`
4. Dateinamen ändern, wenn sich Bilder ändern (hier, in `photo-bike.ts` und `landing-scene.css`), sonst
   zeigen Browser die alten aus dem Cache.

## Licht und Schatten

Im Foto ist das Licht eingebrannt. Dreht sich das Teil, dreht sich der Glanz mit, und das sieht aus wie
eine Unwucht. `turning.py` trennt beides:

- **Das Teil** wird auf jedem Radius rundum gleich hell, Material und Dreck bleiben. Nur das dreht sich.
- **Der Schatten** kommt als eigenes Bild (schwarz mit Deckkraft) unverdreht darüber. In Grundstellung
  ergeben beide zusammen wieder das Foto.
- **Die Form** wird dabei gerade gezogen: Felge und Zahnkranz waren im Bild um 2 bis 4 Pixel unrund.

Am Kettenblatt liegt der Schatten nur auf dem Zahnkranz. Kurbelarm und Stern haben eigene Flanken, deren
Licht sich beim Drehen wirklich ändert, dort ist der Glanz nur gedämpft.

## Neues Teileblatt

Achsen, Speichenwinkel und Schriftzüge sind in `build.py` für genau diese beiden Blätter vermessen.
Ein neues Blatt braucht dort neue Werte und in `landing-scene/bike-geometry.ts` neue Maße: Zeichnung
und Foto müssen an der Trennlinie ineinanderlaufen. Zum Prüfen die Zeichnung über das Foto legen.

## Herkunft

Higgsfield, am 29. und 30.12.2026, zusammen 2,39 Credits. Die Vorlagen (je rund 4 MB) liegen nicht im Repo,
sondern im Higgsfield-Verlauf:

| Vorlage | Modell | Job |
|---|---|---|
| Rad sauber | `nano_banana_3` | `f34f42c6-d673-438b-830e-3530b09424f7` |
| Rad dreckig | `nano_banana_3` | `e9610228-91d8-4ac8-a768-176f33bff79e` |
| Anbauteile | `nano_banana_3` | `a3cd52b1-153f-44d9-a720-ff60ecfa9b58` |
| Landschaft | `soul_cinematic` | `dad5899b-7880-4400-955c-4d2929053756` |
| Straße | `soul_cinematic` | `ea078433-0e64-47d6-b568-8c592728d6c7` |
| Werkstatt | `z_image` | `18d818ab-b8b2-4152-96f1-7bb7477c609b` |

**Sauber:** Vorlage war ein eigenes, früher erzeugtes Rennrad-Bild, per Skript grob in Teile
zerschnitten und angeordnet. Der Auftrag dazu: Anordnung, Maßstab und Winkel beibehalten, strenge
Seitenansicht von der Antriebsseite, vier getrennte Teile (Rahmen ohne Räder und Antrieb, Laufrad
ohne Gabel, Kurbel waagerecht, Kassette von vorn), Grün auch zwischen den Speichen, keine Schrift.

**Dreckig:** Bearbeitung des sauberen Blatts. Der Auftrag: jede Kontur bleibt deckungsgleich, nur
die Oberfläche ändert sich (Straßendreck an Unterrohr und Streben, Tropfen, schwarzer Schmier im
Antrieb), nichts außerhalb der Teile. Nur weil beide Blätter deckungsgleich sind, kann die Seite
von sauber nach dreckig blenden.

**Anbauteile:** Pedal, Radcomputer am Halter und Leitpfosten auf Grün, einzeln und in Seitenansicht. Der
Radcomputer kam trotzdem schräg von oben, `side_view()` staucht ihn zur Seitenansicht. Den Bildschirm
färbt `build.py`, damit kein erfundener Text darauf steht.

**Landschaft und Straße:** bewaldete Hügel in der Dämmerung und eine Landstraße genau von der Seite, ohne
Menschen, Autos und Schilder. Das Zerlegen in Ebenen und die nahtlose Kachel macht `landscape.py`.

**Werkstatt:** dunkler Raum am Abend, links ein offenes Tor zur nassen Straße, in der Mitte leere Wand für
das Formular, rechts ein Rad unter einer Lampe, keine Menschen, keine Schrift. `login.css` richtet das
Formular an Tor und Vorderrad aus, ein neues Bild braucht dort neue Anteile, ebenso die Maße oben in
`empty_workshop.py`, in `stage.css` (Tor, Lampe, Bodenkante) und in `bike-tile.ts`.

Das sparsame Prinzip: Bilder liefern nur Material, jede Bewegung rechnet der Browser. Ein Video
hätte ein Vielfaches gekostet und ließe sich weder an die Regler noch an die Formel hängen.
