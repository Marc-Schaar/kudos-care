# Texte und Übersetzungen

Deutsch ist die Quellsprache und steht im Code. Englisch und Italienisch stehen in `texts.json`,
je Text ein Eintrag mit `de`, `en` und `it`. Daraus entstehen `src/locale/en.json` und `it.json`, die
die App beim Start lädt. Diese beiden nie von Hand ändern.

## Neuer oder geänderter Text

1. Im Code deutsch schreiben und markieren:
   - Template: `<p i18n>Text</p>`, Attribut: `title="Text" i18n-title`
   - TypeScript: `` $localize`Noch ${days}:days: Tage` ``
2. `npm run i18n` trägt neue Texte in `texts.json` ein und nennt die offenen.
3. Dort `en` und `it` ausfüllen, Platzhalter wie `{days}` oder `<b>` übernehmen.
4. `npm run i18n` noch einmal, bis „0 offen“ dasteht.

`npm run i18n -- --check` ändert nichts und schlägt fehl, wenn etwas fehlt. Was im Code nicht mehr
vorkommt, fliegt aus `texts.json`.

## Stolperfallen

- **Ein Satz bleibt ein Text.** Nie aus Stücken zusammensetzen: die Reihenfolge ist in jeder Sprache
  anders. Was mitten im Satz steht und von woanders kommt, durch `midSentence()` schicken.
- **Zwei Texte hintereinander** (`<ng-container i18n>…</ng-container> @if …`) kleben zusammen, Angular
  wirft den Leerraum weg. Dazwischen gehört `&ngsp;`.
- **`aria-label` mit Platzhalter** heißt `ariaLabel="Löschen: {{ name }}" i18n-ariaLabel`. Mit
  `aria-label` oder `attr.aria-label` verschwindet es ohne Fehlermeldung.
- **Gleiches Wort, andere Bedeutung** („Start“ als Taste und als Uhrzeit) braucht eine Notiz:
  `i18n="Taste|Taste"` oder `` $localize`:Taste|Taste:Start` ``. In `texts.json` steht sie in Klammern.
- **Zahlen mit Einheit** kommen aus `shared/units/units.ts` (`measure()`, `figure()`, `percent()`,
  `distanceMark()`), nie „km“ oder „%“ in den Text schreiben. Datum über die Pipe `day`.

## Wörter

| Deutsch | Englisch | Italienisch |
| --- | --- | --- |
| Radcomputer | bike computer | ciclocomputer |
| Werkstatt / Keller | workshop / shelf | officina / cantina |
| Baugruppe | part group | gruppo |
| Laufradsatz | wheelset | set di ruote |
| aufziehen / ausmustern | put on / retire | monta / dismetti |
| überfällig / bald fällig / in Ordnung | overdue / due soon / all good | oltre il limite / quasi al limite / a posto |
| Pflege | maintenance, als Filter „Care“ | manutenzione, als Filter „Cura“ |
| Tacho | odometer | contachilometri |
| Rolle | trainer | rullo |
| Lebensdauer | lifespan | durata |

Englisch in amerikanischer Schreibweise, Anführungszeichen “ ” und « ». Kurz wie im Deutschen, sonst
passen Knöpfe nicht.
