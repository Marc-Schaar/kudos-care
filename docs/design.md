# Design: wie Kudos Care aussieht, funktioniert und spricht

Lies diese Datei, bevor du eine Oberfläche baust oder änderst. Sie gilt für alles nach dem
Login (`g-*`). Die Landing-Page und der Radcomputer haben eigene Regeln, siehe
[Abgrenzung](#abgrenzung).

- **Werte** (Farben, Größen, Schatten) stehen nur in `src/styles.css`, die Klassen in
  `src/app/features/app-maintenance/garage.css`. Hier steht, wann man was nimmt.
- **Zielbild je Seite:** [plaene/ux-wireframe.html](plaene/ux-wireframe.html), im Browser öffnen.
- **Reihenfolge des Umbaus:** [plaene/ux-umbau.md](plaene/ux-umbau.md).
- Was mit **Ziel, Paket n** markiert ist, gibt es im Code noch nicht. Baut ein neues Feature
  darauf auf, erst dieses Paket umsetzen oder mit den heutigen Bausteinen auskommen, nichts
  Drittes erfinden.

## 1. Worum es geht

Jemand öffnet die App kurz vor oder nach einer Fahrt, oft am Handy, und will wissen: **Muss ich
etwas tun?** Alles andere ist zweitrangig. Daraus folgt:

1. **Erst die Antwort, dann die Zahl, dann die Herleitung.** „2 Dinge am Grizl sind überfällig.“
   steht über „Kette, 398 km drüber“, und das über „gefahren 2.340 km, mit Wetter 2.898 km“.
2. **Eine Seite beantwortet eine Frage.** Was nicht dazu beiträgt, gehört auf eine andere Seite
   oder hinter „Alle 26 Teile“.
3. **Eine Sache steht an einer Stelle.** Dieselbe Aufgabe nicht im Satz, in der Liste und in der
   Prognose wiederholen.
4. **Behaupte nur, was du weißt.** „Alles in Ordnung“, „Noch keine Fahrten“ und „kein Aufschlag“
   sind Aussagen. Sie stehen erst da, wenn die Daten sie belegen.
5. **Verschleiß und Fälligkeit rechnet nur der Server.** Der Client sortiert, formatiert und
   formuliert.

| Seite | Frage |
| --- | --- |
| Start | Muss ich etwas tun? |
| Fahrten | Was bin ich gefahren, und mit welchem Rad? |
| Fahrt | Wie war die Fahrt, und was hat sie die Teile gekostet? |
| Rad: Showroom | Wie steht das Rad da, und wie war sein Jahr? |
| Rad: Werkstatt | Was ist zu tun, und wo mache ich es? |
| Teil-Blatt | Wie lange hält das Teil noch, und was mache ich jetzt damit? |
| Keller | Was habe ich noch liegen? |
| Verlauf | Wann habe ich das zuletzt gemacht? |

Eine neue Seite braucht zuerst so eine Frage. Beantwortet eine vorhandene Seite sie schon, wird
es ein Abschnitt dort.

## 2. Farbe

Jede Farbe hat genau eine Aufgabe.

| Token | Aufgabe | Nie für |
| --- | --- | --- |
| `--accent` (Lime) | „hier bist du“, Fokus, Links in einem Abschnittskopf | Erfolg, Zierde, einzelne Wörter |
| `--plate` (Limettenschild) | die eine Hauptaktion einer Ansicht, in jedem Modus dieselbe Farbe; auf Papier mit schwarzer Kontur (`--plate-edge`) | alles andere |
| `--ok` `--warn` `--critical` | Zustand von Teilen und Pflege | Wind, Löschen als Zierde, Diagramme ohne Status |
| `--rain` (Blau) | Wetter: Regen, Gegenwind (Rückenwind ist `--border-strong`) | Links, Hinweise |
| `--muted` | Nebensätze, Beschriftungen | Text, den man zum Handeln braucht |
| `--border-strong` | Linien, die man auch ohne Text lesen muss | normale Rahmen |

- Eine Ansicht hat **höchstens einen** Lime-Knopf. Ist nichts zu tun, hat sie keinen.
- Zustand ist immer **Form und Farbe**: Kreis in Ordnung, Dreieck bald fällig, Raute überfällig,
  Ring keine Daten. `.g-dot` und `.g-pill` liefern beides über `item.status | warnClass`.
- Text auf dem Limettenschild nimmt `--plate-ink`, auf anderem Lime und Ampelflächen `--accent-ink`,
  nie `#fff`.
- Keine festen Farbwerte in Komponenten. Abstufungen über `color-mix()` aus einem Token.
- Dunkel ist die Vorgabe, hell folgt dem System. Beide immer ansehen.
- Glow (`--glow-*`, `--text-glow-*`) gibt es nur an Status und Hauptaktion. Diese Tokens nie auf
  `none` setzen: sie stehen in Schatten-Listen, dort macht `none` die ganze Regel ungültig.

## 3. Material

Zwei Materialien: ein Foto und die Seite darunter. Die Stimmung kommt vom Foto, die Seite bleibt
flach.

| Material | Wo | So sieht es aus |
| --- | --- | --- |
| **Das Foto** | `app-stage`, `.g-tile`, `app-bike-tile`, Prognose, Wetterfrage | die Werkstatt oder die Straße der Landing-Page. In jedem Farbmodus dunkel, trägt immer `g-dark g-photo` |
| **Glas** | Navigation, `.g-panel`, `.g-seg` auf der Bühne, `app-bottom-sheet` | steht nur vor einem Foto oder über der Seite: `--glass-filter`, `--glass-bg`, `--glass-edge` |
| **Die Seite** | `.g-page` unter der Bühne | hell Zeichenpapier mit Raster, dunkel Graphit. Listen liegen zwischen Haarlinien, ohne Kartenschatten |

- **Bühne:** Fast jede Seite beginnt mit `app-stage`. Sie läuft über die ganze Fensterbreite, auch
  unter der Navigation durch, und endet mit einer harten Kante. Darauf stehen Name, Befund und das
  Wichtigste. Konto, Radliste und Blätter haben keine.
- **Szene nach Frage:** `room` (Werkbank) = was ist zu tun, `wall` (Wand und Lampe) = ein Ding
  ansehen, `road` = gefahren. `[wet]` macht die Straße nass, aber nur, wenn es wirklich nass war.
- **Text vor der Lampe** ist nicht lesbar. Den Satz links halten (`max-width`), sonst `--shade`
  setzen. Bei 320, 390 und 1024 px ansehen.
- **Lampen** zeigen Mengen und Verschleiß: Kästchen mit runden Ecken statt glatter Balken
  (`app-status-lamps`, `app-wear-meter`, `app-ride-tally`). Radius `--r-lamp`; ein Balken wird mit
  `mask: var(--lamp-row)` zur Lampenreihe.
- Tasten sind flach mit Kontur. Nichts sinkt ein, nichts wirft Schatten, außer Glas über dem Foto.
- Karten nicht ineinander schachteln. Ein einzelner Satz braucht keine.
- `.g-panel` und `.g-tile` nie ohne Foto dahinter oder darin.

## 4. Schrift und Zahlen

- **Barlow** für Text und Zahlen im Text (`.g-num` stellt sie nur untereinander), **Barlow
  Condensed** für Überschriften, Knöpfe und große Zahlen (`.g-figure`), **DM Mono** nur für kleine
  technische Beschriftung (`dt`, Achsen, Legenden). Kein Fließtext in Mono.
- Größen nur aus der Skala `--t-xs` bis `--t-3xl`. Nichts unter 12 px. Eingabefelder 16 px, sonst
  zoomt iOS hinein.
- Überschriften, Radnamen und Knöpfe stehen in Versalien, wie auf der Landing-Page. Immer über
  `text-transform`, der Text selbst bleibt normal geschrieben. Zeilen, Sätze und Etiketten nicht.
- Die Punkte auf Ä, Ö und Ü stehen über der Versalhöhe: Zeilenabstand der großen Titel nicht unter
  1,03.
- Zeilenabstand ohne Einheit. Alles, was drei Zeilen lang werden kann, bekommt mindestens 1,4, auch
  Kleinzeilen und Etiketten.
- Keine Kursive: Barlow ist nur aufrecht geladen, der Browser würde die Buchstaben schräg stellen.
- Kein einzelnes farbiges Wort in einer Überschrift.
- Text höchstens etwa 70 Zeichen breit (`.g-lead`, `.g-text`, `.g-hint` können das schon).

| Klasse | Wofür | Je Seite |
| --- | --- | --- |
| `.g-verdict` | der Befund, der die Seite trägt | höchstens einmal |
| `.g-stage-title` | die große Zeile auf der Bühne, `h1`: Radname, Fahrtname oder Befund | einmal |
| `.g-title` | Seitentitel ohne Bühne, `h1` | einmal |
| `.g-figure` | die eine Zahl, nach der man handelt | je Kachel oder Posten eine |
| `.g-lead` | ein Satz direkt darunter | höchstens einmal |
| `.g-section-title` | Abschnitt, `h2` | nach Bedarf |
| `.g-row-title` / `.g-row-sub` | Zeile / Kleinzeile | je Zeile |
| `.g-hint` | Erklärung zu einem Element | sparsam |

**Zahlen**

- Deutsch: `{{ km | number: '1.0-0' }} km` oder `{{ km | km }}`. Tausenderpunkt, Dezimalkomma.
- Zahl und Einheit nie trennen: `&nbsp;` oder `white-space: nowrap`.
- Ganze Kilometer bei Verschleiß, eine Nachkommastelle bei einer Fahrt.
- Fahrtzeiten immer mit `| date: '…' : 'UTC'`. Der Server schickt Ortszeit, die als UTC
  beschriftet ist. Ohne `'UTC'` verschiebt sich die Uhrzeit.
- Eine Zahl ohne Zeitraum oder Bezug sagt nichts: „Seit September: 31 Fahrten“, nicht „31 Fahrten“.

## 5. Abstände und Breiten

- Seite ist `.g-page` (Breite, Rand und Einblendung sind geregelt), Abschnitt ist `.g-section`.
- Seitenrand ist `--gutter`. Was fest am Bildschirmrand klebt, rechnet `env(safe-area-inset-*)`
  selbst ein.
- Radien: `--r-s` Kleines, `--r-m` Knöpfe und Felder, `--r-l` Karten.
- Erst das Handy bauen, dann mit `min-width` erweitern. Vorhandene Stufen benutzen:

| ab | was sich ändert |
| --- | --- |
| 640 / 720 px | Nebenwerte erscheinen, zwei Kacheln nebeneinander |
| 960 px | Navigation wandert vom unteren Rand in die Seitenleiste |
| 1160 px | `.g-split` wird zweispaltig: links die Hauptsache, rechts das Nebenbei |

- Antippbares ist mindestens 44 px hoch. `.g-btn.small` regelt das für Finger selbst.
- Nichts verlässt sich auf Hover. Was nur beim Überfahren erscheint, gibt es am Handy nicht.

## 6. Bausteine

Erst hier suchen, dann bauen. Kein UI-Framework.

### Klassen

| Klasse | Nimm sie für | Nicht für |
| --- | --- | --- |
| `.g-card` + `.g-rows` + `.g-row` | Listen. Die ganze Zeile ist die Trefferfläche | einzelne Werte |
| `.g-top` | erste Zeile der Bühne: `.g-back` links, „Bearbeiten“ rechts. Der Name darunter hat die ganze Breite | mehr als einen Knopf |
| `.g-tile` + `.g-tile-photo` | ein Ort als Foto, zu dem die ganze Fläche führt | Knöpfe, Listen |
| `.g-panel` | die Glastafel „Zu tun“ auf der Bühne | Seiten ohne Foto dahinter |
| `.g-floor` | der dunkle Teil direkt unter der Bühne, wenn sie dort weitergeht (Showroom) | helle Abschnitte |
| `.g-toggle` | Schalter AN/AUS mit Lampe | Aktionen |
| `.g-shelf` | was im Keller liegt, gestrichelt | normale Listen |
| `.g-stats` + `.g-stat` (`dl`/`dt`/`dd`) | zwei bis fünf Kennzahlen | eine einzelne Zahl |
| `.g-seg` | zwei Ansichten derselben Sache oder ein Filter, volle Breite | Aktionen |
| `.g-switch` | kleiner Umschalter an einem Diagramm oder Abschnitt | Navigation |
| `.g-pill`, `.g-dot` | Zustand | Kategorien, Schlagworte |
| `.g-count` | wie viel hinter einem Ziel wartet | Gesamtzahlen |
| `.g-note` | Hinweis im Seitenfluss (`.warn`, `.accent`) | Fehler nach einer Aktion, das ist ein Toast |
| `.g-empty` | leerer Abschnitt: ein Satz ohne Kasten. Ist die ganze Seite leer, steht er groß auf der Bühne (Fahrten, Keller) | Ladefehler |

### Knöpfe

| Klasse | Rolle |
| --- | --- |
| `.g-btn.primary` | die eine Hauptaktion, das Limettenschild |
| `.g-btn` | jede weitere Aktion |
| `.g-btn.ghost` | Abbrechen, Zurück |
| `.g-btn.danger` | führt zu einer Rückfrage; nur über `app-confirm-action` |
| `.g-link-btn` | Nebenweg im Text |
| `.g-icon-btn` | nur ein Icon, immer mit `aria-label` |

Aktionen sind `<button type="button">`, Wege sind `<a [routerLink]>`. Nie ein `div` mit Klick.

### Komponenten

| Komponente | Eingänge | Wofür |
| --- | --- | --- |
| `app-bottom-sheet` | `title`, `(closed)` | alles, was über der Seite aufgeht. Einblenden mit `@if` |
| `app-stage` | `scene` (`room`, `wall`, `road`, `null` = noch unbekannt), `wet` | der Kopf fast jeder Seite. Die Seite sagt über `--u`, `--lamp`, `--lamp-top` oder `--floor`, `--shade`, wo das Bild liegt (siehe `stage.ts`). Steht ohne `@if` ganz oben |
| `app-landscape` | `wet` | die Straße allein, für eine Kachel |
| `app-bike-tile` | `bike`, `link`, `status`, `label`, `statuses` | ein Rad in der Garage |
| `app-bike-closeup` | `type`, `brakes`, `at` | Ausschnitt des Rads an einer Baugruppe |
| `app-status-lamps` | `statuses`, `labels` | eine Lampe je Teil und Pflege; mit `labels` stehen die Zahlen darunter |
| `app-confirm-action` | `label`, `confirmLabel`, `busy`, `(confirmed)` | Löschen und anderes ohne Zurück. Die Folgen stehen als Inhalt darin |
| `app-setting-switch` | `label`, `on`, `disabled`, `(toggled)` | eine Einstellung zum An- und Ausschalten; die Erklärung steht als Inhalt darin |
| `app-skeleton` | `variant` (`block`, `row`, `bar`), `count`, `height`, `width` | Laden, in der Form dessen, was kommt |
| `app-icon` | `name`, `size`, `stroke` | jedes Icon. Neue aus Lucide nach `icons.ts` |
| `app-due-row` | `item`, `note`, `bikeName`, `limitLabel`, `(opened)`, `(acted)` | eine fällige Sache mit ihrem Knopf, nur über `app-todo-list` |
| `app-wear-meter` | `part` oder `ratio` + `status`, `limitLabel` | Lineal der Lebensdauer aus Lampen; das Wort „Grenze“ nur beim ersten in einer Liste |
| `app-wear-legend` | – | erklärt das Lineal, einmal je Liste |
| `app-ride-row` | `ride`, `bikes` | eine Fahrt, überall dieselbe. Mit `bikes` steht das Rad dabei, sobald es mehrere gibt; fehlt es, steht „ohne Rad“ in Gelb |
| `app-ride-tally` | `activities`, `months` | Strichliste mit Summe |
| `app-ride-years` | `rides` mit `start`, `km`, `here` | alle Jahre Woche für Woche als Lampen, matt = gefunden, hell = da. Nur vor der Bühne, und nur Bild: die Zahlen stehen daneben im Text |
| `app-ride-drop` | `describedBy`, `(picked)` | Dateien antippen oder hineinziehen, eine oder viele. Was darauf steht, kommt als Inhalt |
| `app-bike-header` | `onBike` | Kopf von Showroom und Werkstatt |
| `app-garage-sheets` | – | alle Blätter zu Teilen und Baugruppen eines Rads |
| `app-load-error` | `title`, `failure`, `busy`, `(retry)` | etwas ließ sich nicht laden; bei `failure="missing"` (404) ohne Knopf |
| `app-todo-list` | `todo` aus `buildTodo()`, `(opened)`, `(acted)` | die Glastafel „Zu tun“ auf Start und in der Werkstatt |
| `app-pass-sheet` | `sheet`, `embedded` | der Rad-Pass als Zeichnungsblatt, für Käufer und in der Vorschau. Was man damit tun kann, kommt als `[passAction]` unter den Titel |
| `app-qr-code` | `text`, `label` | ein Link zum Abscannen, in jedem Farbmodus schwarz auf weiß, sonst lesen ihn viele Kameras nicht |
| `app-road-line` | `bike`, `done`, `left`, `at` | wie weit jemand ist: das Rad rollt auf der Straße der Bühne, hinter ihm Lime, vor ihm gestrichelt. Nur vor `scene="road"`, die Seite setzt `--bike` |
| `app-live-map` | `ride`, `label` | die Karte für Zuschauer: erst die ganze Fahrt, dann der Fahrer aus der Nähe |
| `app-picture-canvas` | `picture` aus `buildPicture()`, `motif`, `format`, `photo`, `(drawn)` | das Bild der Fahrt, genau so, wie es geteilt wird. Als Anreißer klein, Höhe setzt die Seite |
| `app-next-ride` | `forecast`, `due`, `bikeName`, `explain` | die Prognose vor der Straße, in wenigen Zeilen, ohne Liste |

Dazu `NotificationService.show(text, 'success', { label: 'Rückgängig', run })` für Toasts und
`NavigationService.to.*` für jeden Weg in der App. Pfade nie von Hand schreiben. Jede Route hat einen
`title` für den Browser-Tab, Seiten mit eigenem Namen setzen ihn mit `pageTitle()`.

## 7. Rezepte

### Seite

```html
<app-stage class="stage" scene="room">
  <div class="g-page on-stage">
    <div class="g-top">
      <a class="g-back" [routerLink]="nav.to.workshop(bikeId())">
        <app-icon name="chevron-left" [size]="16" />
        Werkstatt
      </a>
    </div>
    <h1 class="g-stage-title">Verlauf</h1>
  </div>
</app-stage>

<div class="g-page below-stage">
  <section class="g-section" aria-labelledby="rides-title">
    <div class="g-section-head">
      <h2 class="g-section-title" id="rides-title">Gefahren</h2>
      <a class="g-section-link" [routerLink]="nav.to.activities()">Alle Fahrten</a>
    </div>
    …
  </section>
</div>
```

Der Zurück-Link nennt das Ziel („Werkstatt“), nicht „Zurück“.

### Liste mit allen Zuständen

Diese Reihenfolge ist Pflicht: **Fehler, Laden, leer, Inhalt.** Steht „leer“ vor „Fehler“,
behauptet die Seite nach einem Ausfall, es gäbe nichts.

```html
@if (failed()) {
  <app-load-error
    title="Deine Fahrten ließen sich nicht laden."
    [busy]="loading()"
    (retry)="load()"
  />
} @else if (rides() === null) {
  <app-skeleton variant="row" [count]="6" />
} @else if (rides()!.length === 0) {
  <p class="g-empty">Noch keine Fahrten. Zeichne eine auf oder lade eine Datei hoch.</p>
} @else {
  <div class="g-card g-rows">
    @for (ride of rides()!; track ride.id) {
      <app-ride-row [ride]="ride" />
    }
  </div>
}
```

`null` heißt „noch nicht geladen“, `[]` heißt „geladen und leer“. Nie mit `[]` starten und nie im
Fehlerfall auf `[]` setzen. Zeigt die Seite den Fehler selbst, bekommt die Anfrage
`new HttpContext().set(SKIP_ERROR_TOAST, true)`, sonst erscheint er doppelt.

- Ein Klick auf „Nochmal versuchen“ holt alles nach, was auf der Seite fehlt, nicht nur den
  Abschnitt am Knopf.
- `failed` bleibt beim neuen Versuch stehen, bis die Antwort da ist (`busy` sperrt den Knopf).
  Sonst springt die Seite.
- Steht nach einer Aktion schon ein Stand da und nur das Nachladen scheitert, bleibt er stehen;
  ein Toast sagt „Der neue Stand ließ sich nicht laden.“
- Fehlt eins von mehreren Rädern, zählt es in keinem Satz mit: der Befund nennt die geladenen
  beim Namen, das fehlende steht mit Ring darunter (`dashboard`).
- Ohne Daten keine Verneinung: „kein Aufschlag“ nur, wenn Wetter da ist (`wear-impact`).

Vorlage im Code: `pages/history-page`.

### Blatt

```html
@if (editing()) {
  <app-bottom-sheet title="Fahrt bearbeiten" (closed)="editing.set(false)">
    <form class="g-form" (ngSubmit)="save()">
      <label class="g-field">
        <span class="g-label">Name</span>
        <input class="g-input" name="name" [(ngModel)]="name" />
      </label>
      <button type="submit" class="g-btn primary" [disabled]="busy()">
        {{ busy() ? 'Speichert …' : 'Speichern' }}
      </button>
    </form>
    <app-confirm-action label="Fahrt löschen" [busy]="busy()" (confirmed)="remove()">
      Die Fahrt verschwindet, und ihre Kilometer zählen für kein Teil mehr.
    </app-confirm-action>
  </app-bottom-sheet>
}
```

- Blatt für eine Sache, die man in unter einer Minute erledigt. Was länger dauert oder einen Link
  verdient, ist eine Seite.
- Ein Blatt öffnet kein zweites. Weitere Schritte wechseln den Inhalt des Blatts.
- Beschriftung steht über dem Feld, nie nur als Platzhalter.
- Der Hauptknopf nennt die Tat und steht zuletzt, Löschen darunter mit Abstand.

### Aktion mit Rückmeldung

1. Knopf sperren, Text wechselt in die Verlaufsform („Speichert …“).
2. Erfolg: Blatt schließt, Zahlen laden neu, Toast in der Vergangenheit („Kette ersetzt.“).
3. Lässt es sich zurücknehmen, trägt der Toast „Rückgängig“.
4. Fehler: Blatt bleibt offen, Eingaben bleiben stehen, der Text sagt, was zu tun ist.

Lieber „Rückgängig“ anbieten als vorher fragen. Gefragt wird nur, wenn es kein Zurück gibt.

## 8. Verschleiß und Aufgaben zeigen

- Der Client formuliert, der Server rechnet. „noch 640 km“ und „398 km drüber“ kommen aus
  `partRemaining()` und `intervalRemaining()` (`shared/utils/utils.ts`), Grundlage ist
  `wear_basis`. Nie `wear_km` selbst gegen eine Grenze halten: nach einer Prüfung stimmt das nicht.
- Fällige Dinge sind `DueItem`s aus `buildDueList()` / `garageDue()`. Keine zweite Liste bauen.
- Wetteraufschlag steht neben den gefahrenen Kilometern, nicht statt ihrer.
- Jede Zeile hat genau einen Knopf: „Prüfen“ beim Teil, auch beim überfälligen, „Erledigt“ bei der
  Pflege. Ein Tipp auf die Zeile öffnet das Teil, dort steht die Hauptaktion nach Zustand:

| Zustand | Hauptaktion im Teil-Blatt | daneben |
| --- | --- | --- |
| Teil überfällig | Ersetzen | Prüfen |
| Teil bald fällig | Prüfen | Ersetzen |
| Teil in Ordnung | keine | Prüfen, Ersetzen |
| Teil im Keller | Aufziehen | – |

- **„Stand unbekannt“** heißt: das Rad kam mit dem Rad-Pass, und die Kilometer des Vorbesitzers fehlen
  (`km_gap`). Solche Teile stehen am Ende von „Zu tun“ und wollen einmal geprüft werden
  (`needsFirstCheck()`). Kein Satz sagt dann „alles in Ordnung“. Kilometer eines Teils schreibt
  `partMileage()`, das „seit der Übernahme“ selbst ergänzt.
- Seltenes liegt im Teil-Blatt unter „Mehr“ (`.g-more`). Den Tag fragt der jeweilige Schritt.

- Reihenfolge überall gleich: erst Überfälliges, dann bald Fälliges, darin das Eiligste zuerst
  (`sortByUrgency()`: Kilometer werden über den Fahrrhythmus in Tage umgerechnet, nur zum Sortieren,
  nie zum Anzeigen).
- Neue Stellen, die Zustände zusammenzählen, zählen dieselben Dinge wie der Satz oben auf der Seite.

## 9. Fahrten in Listen

- Eine Fahrt ist immer `app-ride-row`.
- **Regenfahrten tragen die Regentropfen**: Icon `droplets`, 15 px, `--rain`, zwischen Text und
  Kilometern, mit verstecktem „nass“ für Vorleseprogramme. So entschieden, nicht durch ein Wort,
  eine Farbe oder eine Zahl ersetzen. Wann eine Fahrt nass ist, sagt `rideWeather()`.
- In der Zeile steht nur, was beim Suchen hilft: Name, Datum, Dauer, Rad, Regen, Kilometer.
  Herkunft und Gerät stehen auf der Fahrt-Seite (**Ziel, Paket 4**; heute fehlt das Rad, und die
  Herkunft steht in der Zeile).
- Fahrten von Strava brauchen dort „View on Strava“ und bei Garmin den Gerätenamen nah am Titel.
  Das verlangen Stravas Regeln.

## 10. Sprache

Deutsch, Du, aktiv, kurze Sätze. Beschreibe, was passiert, nicht wie das System es nennt.

### Wortliste

| Sag | Nicht |
| --- | --- |
| Rad | Bike |
| Fahrt | Aktivität, Ride |
| Teil | Komponente |
| Keller | Regal, Garage, Lager |
| ersetzen: altes ab, neues drauf | tauschen, wechseln |
| wechseln: Laufradsatz gegen Laufradsatz | tauschen |
| abnehmen: kommt in den Keller | ausbauen, einlagern |
| aufziehen: aus dem Keller ans Rad | montieren, aktivieren |
| ausmustern: verschlissen, Verlauf bleibt | entsorgen, archivieren |
| löschen: samt Verlauf weg | entfernen |
| prüfen | freigeben |
| erledigt (Pflege) | abgeschlossen, geloggt |
| überfällig / bald fällig / in Ordnung / keine Daten | kritisch, Warnung, ok, unbekannt |
| Mit Strava abgleichen | Sync, synchronisieren |
| Konto | Benutzermenü, Profil |
| Rad-Pass: die Geschichte eines Rads für andere | Zertifikat, Historie, Bericht |
| übergeben (Verkäufer) / übernehmen (Käufer) | transferieren, Inhaberwechsel, importieren |
| Standort teilen, Link verschicken | Live-Tracking, Beacon, Freigabe |
| Funkloch, kein Netz | Verbindungsabbruch, Timeout |
| Stand unbekannt | keine Daten, fehlerhaft |
| Kudo (der KI-Assistent) | KI, Assistent |

Fachwörter, die am Rad üblich sind, bleiben: Kassette, Umwerfer, Tubeless.

### Drei Sprachen

Jeder Text steht deutsch im Code und wird übersetzt (`i18n`, `$localize`, dann `npm run i18n`).
Wie das geht, was dabei schiefläuft und welche Wörter auf Englisch und Italienisch gelten:
`tools/i18n/README.md`. Italienisch ist oft ein Drittel länger: Knöpfe und Überschriften bei 390 px
auch darin ansehen. Strecken, Tempo, Höhe, Temperatur, Regen und Gewicht gehen durch
`shared/units`, denn wer in den USA fährt, sieht Meilen.

### Regeln

- **Ein Name von Anfang bis Ende.** „Ersetzen“ an der Zeile, „Kette ersetzen“ als Titel,
  „Ersetzen“ am Knopf, „Kette ersetzt.“ als Toast.
- **Das Teil zuerst, das Produkt danach.** „Kette“, darunter „Shimano CN-HG701“.
- **Knöpfe sind Verben**: „Fahrt hinzufügen“, nicht „Fahrt“ oder „OK“.
- **Fehler** sagen, was fehlt und was man tun kann: „Die Fahrten ließen sich nicht laden.“ plus
  „Nochmal versuchen“. Keine Entschuldigung, kein Fehlercode. Eine Ursache nur nennen, wenn sie
  feststeht: „braucht Internet“ ist falsch, wenn der Server gestört ist.
- **Leere Listen** laden zum ersten Schritt ein und nennen Strava nur, wenn es verbunden ist
  oder als eine von mehreren Möglichkeiten.
- **Laden**: „Speichert …“, „Lädt …“, „Kudo schreibt …“. Leerzeichen vor dem Auslassungszeichen.
- Kein Pfeil hinter Beschriftungen, keine Ausrufezeichen, keine Emoji.
- Punkte zum Trennen (`·`) nur in der Kleinzeile, höchstens zwei.

## 11. Zustände, die jede Ansicht kennt

| Zustand | Verhalten |
| --- | --- |
| lädt | `app-skeleton` in der Form des Inhalts, nichts springt danach |
| leer | ein Satz und der nächste Schritt; keine Nullen und leeren Diagramme |
| neues Konto | `app-first-steps` auf Start: drei Schritte, Knopf nur am ersten offenen |
| Einwilligung erfragen | erst, wenn es etwas zu rechnen gibt; beide Antworten als gleiche Knöpfe |
| Fehler | siehe Rezept; der Rest der Seite bleibt benutzbar |
| nur ein Teil geladen | sagen, was fehlt; keine Aussage über das Ganze |
| ohne Strava | der Normalfall, kein Mangel. Strava-Knöpfe nur bei `strava_connected` |
| ohne Wetter-Einwilligung | sagen, dass Wetter fehlt, Link ins Konto; nie „kein Aufschlag“ oder „0 nass“ |
| ohne KI-Einwilligung oder KI-Ausfall | die Zahlen stehen trotzdem; der Text ist die Zugabe |
| Fahrt von Strava oder Wahoo | keine KI-Texte dazu (deren Regeln), kurzer Hinweis statt Knopf |
| ohne Pro | ein Hinweis an Ort und Stelle, kein Dialog. Warnungen, Ampel und Export sind nie Pro |
| ein Rad / viele Räder | bei einem Rad keine Auswahl; ab zweien steht dabei, welches gemeint ist |
| sehr lange Namen | umbrechen oder kürzen, nie aus der Karte laufen |

## 12. Bewegung

Bewegung beantwortet eine Handlung oder zeigt, wohin etwas gegangen ist. Vorhanden sind das kurze
Einblenden der Seite, das Wachsen des Limettenschilds beim Überfahren, das Hinübergleiten beim
Laufradwechsel (`.g-cross-*`), das Hereingleiten des Benutzermenüs und der Kameraschwenk nach dem
Anmelden (`camera-pan`). Mehr braucht es selten. Dauer 0,1 bis 0,25 s mit `--ease-out`, immer in
`@media (prefers-reduced-motion: no-preference)`. Nichts blinkt oder pulsiert dauerhaft,
auch der Regen auf der Bühne steht wie auf einem Foto.

## 13. Zugänglichkeit

- Reihenfolge der Überschriften stimmt: ein `h1`, darunter `h2`, keine Stufe auslassen.
- Icon ohne Text braucht `aria-label`; schmückende Icons sind versteckt.
- Diagramm bekommt `role="img"` und einen Satz als `aria-label`, der das Ergebnis nennt.
- Umschalter tragen `aria-pressed`, Aufklappbares `aria-expanded` oder `<details>`.
- Alles mit der Tastatur erreichbar; den Fokusrahmen nicht entfernen.
- Farbe ist nie der einzige Unterschied.
- Text mindestens 4,5:1, bedeutungstragende Linien 3:1, in beiden Modi. Vor einem Foto am Bildschirm
  messen, nicht aus den Tokens rechnen.
- Bei `prefers-reduced-transparency` wird Glas über seine Tokens zur festen Fläche. Keine eigenen
  `backdrop-filter`-Werte schreiben.

## 14. Abgrenzung

- **Radcomputer** (`.rc`, `radcomputer.css`): Vollbild am Lenker, gelesen bei Sonne aus einem
  Meter. Schrift, Töne, Titel, Knöpfe und Lampen wie hier, aber größer und auf reinem Schwarz oder
  Weiß. Eigene Klassen (`.btn`, `.hint`): `g-*` dort nicht benutzen und umgekehrt. Sprache und
  Wortliste gelten.
- **Landing-Page**: eigene Stylesheets. Die App teilt ihre Welt (Werkstatt, Straße, Limettenschild,
  Versalien), aber nicht das Scrollen als Erzählung, den laufenden Regen und Text in DM Mono.
- **Rad-Pass** (`app-pass`): liegt beim Käufer, nicht in der App. Deshalb ein eigenes Blatt: Rahmen,
  Positionsnummern, Maßlinie, Stückliste und Schriftfeld wie auf einer Werkstattzeichnung, flach und
  ohne Foto. Das eine Ungewöhnliche ist die Zeichnung selbst: Das Rad bleibt stehen, und wer
  scrollt, fährt an ihm entlang zurück in der Zeit. Alles andere bleibt still. Lime nur für
  „Rad übernehmen“ bzw. „Kostenlos starten“, nie beides.
- **Geteilte Fahrt** (`app-live`): für Menschen, die sich fragen, wo jemand bleibt, oft Ältere, oft am
  Telefon. Ein Satz, ein Rad auf der Straße, eine Karte. Lime ist hier nur die gefahrene Strecke und
  das Schild auf der Karte, die Einladung mit der Hauptaktion kommt erst, wenn die Fahrt vorbei ist.
- **Bild der Fahrt** (`app-picture`): das Einzige, was ohne die App drumherum gesehen wird, oft neben
  hundert anderen Bildern. Deshalb ein Motiv, ein Titel, drei Zahlen und sonst nichts: keine Karte,
  kein Diagramm, keine Platzierung. Lime ist nur die gefahrene Linie. Es zeigt immer die dunkle Welt
  (Straße, Werkstatt), in jedem Farbmodus. Text im Bild bleibt über dem unteren und unter dem oberen
  Rand, den Story-Ansichten mit ihren Knöpfen verdecken.
- **E-Mails**: im Backend, tabellenbasiert, helle Tokens.

## 15. Abweichungen im Bestand

Nicht als Vorbild nehmen. Wer die Datei ohnehin umbaut, räumt sie mit auf.

- Kleine Etiketten in Versalien: `account.css`, `aero-card.css`, `legal-page.css`.
- Die Anmeldung hat eigene Knöpfe und Felder statt `g-*`.

## 16. Neues Feature: so vorgehen

1. Welche Frage beantwortet es, und auf welcher Seite steht sie heute? Dort einbauen.
2. Was sieht man zuerst, wenn man nur zwei Sekunden hinschaut?
3. Bausteine aus Abschnitt 6 wählen. Fehlt einer, begründen und hier eintragen.
4. Texte vor dem Code schreiben: Titel, Knopf, Toast, leer, Fehler. Gegen die Wortliste prüfen.
5. Zustände aus Abschnitt 11 durchgehen.
6. Bauen, dann in der echten App ansehen.

### Fertig, wenn

- [ ] bei 390 px und 1440 px, hell und dunkel angesehen; kein Querscrollen
- [ ] Laden, leer, Fehler und Teilausfall gesehen, nicht nur angenommen
- [ ] mit einem Konto ohne Strava und ohne Wetter-Einwilligung geprüft
- [ ] höchstens ein Lime-Knopf, Farben nur aus Tokens, Status mit Form
- [ ] mit der Tastatur bedienbar, Trefferflächen 44 px
- [ ] Wörter aus der Wortliste, ein Name von Knopf bis Toast
- [ ] Auf Englisch und Italienisch angesehen, `npm run i18n` meldet „0 offen“
- [ ] Zahlen stimmen mit denen auf den anderen Seiten überein
- [ ] neuer Baustein oder neue Regel steht in dieser Datei
