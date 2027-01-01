/**
 * Was ein Archiv außer den Dateien noch über die Fahrten weiß. Strava legt eine Tabelle bei
 * (`activities.csv`): dort stehen der Name der Fahrt und das Rad, in den Dateien selbst nicht.
 *
 * Die Überschriften sind in der Sprache des Kontos. Gesucht wird deshalb zuerst die Spalte mit den
 * Dateinamen, die erkennt man am Inhalt. Passt etwas nicht, fehlen eben Name und Rad.
 */
export interface RideNote {
  name: string;
  /** Name des Rads, leer ohne. */
  gear: string;
}

const RIDE_FILE = /\.(fit|gpx|tcx)(\.gz)?$/i;
const NAME_HEADER =
  /activity name|name der aktivit|nome (dell.)?attivit|nom de l.activit|nombre de la actividad/i;
const GEAR_HEADER = /gear|ausrüstung|attrezzatura|équipement|equipamiento/i;
/** So steht der Name in Stravas Tabelle, falls die Überschrift in keiner bekannten Sprache ist. */
const NAME_COLUMN = 2;

/** Schlüssel ist der Dateiname ohne Ordner (`12345.fit.gz`). */
export function readNotes(csv: string): Map<string, RideNote> {
  const [header = [], ...rows] = parseCsv(csv);
  const files = header.findIndex((_, i) =>
    rows.slice(0, 50).some((r) => RIDE_FILE.test(r[i] ?? '')),
  );
  const notes = new Map<string, RideNote>();
  if (files < 0) return notes;
  const named = header.findIndex((title) => NAME_HEADER.test(title));
  const name = named >= 0 ? named : NAME_COLUMN;
  const gear = header.findIndex((title) => GEAR_HEADER.test(title));
  for (const row of rows) {
    const file = baseName(row[files] ?? '');
    if (!file) continue;
    const bike = gear >= 0 ? (row[gear] ?? '').trim() : '';
    notes.set(file, {
      name: (row[name] ?? '').trim(),
      // Weiter hinten steht dieselbe Spalte noch einmal, als Nummer.
      gear: /^[\d.]*$/.test(bike) ? '' : bike,
    });
  }
  return notes;
}

export const baseName = (path: string): string => path.slice(path.lastIndexOf('/') + 1);

/** Kommas und Zeilenumbrüche in Anführungszeichen gehören zum Wert. */
export function parseCsv(csv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let value = '';
  let quoted = false;
  for (let i = csv.charCodeAt(0) === 0xfeff ? 1 : 0; i < csv.length; i++) {
    const char = csv[i];
    if (quoted) {
      if (char !== '"') value += char;
      else if (csv[i + 1] === '"') value += csv[++i];
      else quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === ',') {
      row.push(value);
      value = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && csv[i + 1] === '\n') i++;
      rows.push([...row, value]);
      row = [];
      value = '';
    } else value += char;
  }
  if (value || row.length) rows.push([...row, value]);
  return rows;
}
