import { SportKind, sportKind } from './ride-sport';

/**
 * Was eine Datei über sich sagt, ohne sie hochzuladen: Radfahrt oder nicht, wann, wie weit. Das
 * reicht, um ein Archiv zu sortieren. Was in die Fahrt kommt, liest danach der Server
 * (`ride_files.py`), und nur er entscheidet.
 */
export interface RideScan {
  format: 'fit' | 'gpx' | 'tcx';
  sport: SportKind;
  start: Date;
  seconds: number;
  /** Meter. `null`, wenn die Datei keine Strecke nennt. */
  distance: number | null;
  name: string;
}

/** `null`: keine aufgezeichnete Aktivität (geplante Strecke, Schlaf, Einstellungen, kaputt). */
export function scanRide(bytes: Uint8Array): RideScan | null {
  if (isFit(bytes)) return scanFit(bytes);
  const text = new TextDecoder().decode(bytes);
  const head = text.slice(0, 2048).toLowerCase();
  if (head.includes('<gpx')) return scanGpx(text);
  if (head.includes('<trainingcenterdatabase')) return scanTcx(text);
  return null;
}

/** Ohne Angabe der Sportart gilt als Radfahrt, was schneller war als ein Mensch zu Fuß. */
const FASTER_THAN_WALKING = 8 / 3.6;
const FASTER_THAN_A_BIKE = 70 / 3.6;
const SHORTEST_M = 500;

export function isRide(scan: RideScan): boolean {
  if (scan.sport !== 'unknown') return scan.sport === 'cycling';
  if (!scan.distance || !scan.seconds || scan.distance < SHORTEST_M) return false;
  const speed = scan.distance / scan.seconds;
  return speed >= FASTER_THAN_WALKING && speed <= FASTER_THAN_A_BIKE;
}

// ── FIT ─────────────────────────────────────────────────────────────────────

const FIT_EPOCH_S = Date.UTC(1989, 11, 31) / 1000;
const ACTIVITY_FILE = 4;
const FILE_ID = 0;
const SPORT = 12;
const SESSION = 18;
const RECORD = 20;
const TIMESTAMP = 253;
const INVALID_32 = 0xffffffff;
const INVALID_8 = 0xff;

/** Die Nummern aus dem FIT-Profil, die Radfahren heißen. Motorrad (22) zählt nicht. */
const FIT_SPORTS: Record<number, string> = { 0: 'generic', 2: 'cycling', 21: 'e_biking' };

interface FitField {
  id: number;
  offset: number;
  size: number;
}

interface FitDefinition {
  message: number;
  little: boolean;
  fields: FitField[];
  size: number;
}

const isFit = (b: Uint8Array) =>
  b.length >= 12 && b[8] === 0x2e && b[9] === 0x46 && b[10] === 0x49 && b[11] === 0x54;

/** Geht die Nachrichten der Reihe nach durch und liest nur die paar Felder, die hier zählen. */
function scanFit(bytes: Uint8Array): RideScan | null {
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = Math.min(bytes.length, bytes[0] + data.getUint32(4, true));
  const definitions = new Map<number, FitDefinition>();
  let at = bytes[0];
  let fileType: number | null = null;
  let sport: number | null = null;
  let start: number | null = null;
  let seconds: number | null = null;
  let distance: number | null = null;
  let hasSession = false;
  let firstRecord: number | null = null;
  let lastRecord: number | null = null;
  let recordDistance: number | null = null;

  while (at < end) {
    const header = bytes[at++];
    const compressed = (header & 0x80) !== 0;
    if (!compressed && header & 0x40) {
      const size = readDefinition(data, at, end, header, definitions);
      if (size === null) break;
      at += size;
      continue;
    }
    const definition = definitions.get(compressed ? (header >> 5) & 3 : header & 15);
    if (!definition || at + definition.size > end) break;
    const u8 = (id: number) => number(data, at, definition, id, 1);
    const u32 = (id: number) => number(data, at, definition, id, 4);

    if (definition.message === FILE_ID) fileType ??= u8(0);
    else if (definition.message === SPORT) sport ??= u8(0);
    else if (definition.message === RECORD) {
      const time = u32(TIMESTAMP);
      firstRecord ??= time;
      lastRecord = time ?? lastRecord;
      recordDistance = u32(5) ?? recordDistance;
    } else if (definition.message === SESSION && !hasSession) {
      hasSession = true;
      sport = u8(5) ?? sport;
      start = u32(2);
      seconds = scaled(u32(7), 1000);
      distance = scaled(u32(9), 100);
    }
    at += definition.size;
  }

  if (!hasSession && (fileType ?? ACTIVITY_FILE) !== ACTIVITY_FILE) return null;
  start ??= firstRecord;
  if (start === null) return null;
  return {
    format: 'fit',
    sport: sport === null ? 'unknown' : sportKind(FIT_SPORTS[sport] ?? 'something else'),
    start: new Date((start + FIT_EPOCH_S) * 1000),
    seconds: seconds ?? Math.max(0, (lastRecord ?? start) - start),
    distance: distance ?? scaled(recordDistance, 100),
    name: '',
  };
}

function readDefinition(
  data: DataView,
  at: number,
  end: number,
  header: number,
  definitions: Map<number, FitDefinition>,
): number | null {
  if (at + 5 > end) return null;
  const little = data.getUint8(at + 1) === 0;
  const count = data.getUint8(at + 4);
  let length = 5 + count * 3;
  if (at + length > end) return null;
  const fields: FitField[] = [];
  let offset = 0;
  for (let i = 0; i < count; i++) {
    const field = at + 5 + i * 3;
    const size = data.getUint8(field + 1);
    fields.push({ id: data.getUint8(field), offset, size });
    offset += size;
  }
  // Felder von Apps auf dem Gerät: nur ihre Länge zählt.
  if (header & 0x20) {
    if (at + length + 1 > end) return null;
    const extra = data.getUint8(at + length);
    length += 1;
    if (at + length + extra * 3 > end) return null;
    for (let i = 0; i < extra; i++) offset += data.getUint8(at + length + i * 3 + 1);
    length += extra * 3;
  }
  const message = data.getUint16(at + 2, little);
  definitions.set(header & 15, { message, little, fields, size: offset });
  return length;
}

function number(
  data: DataView,
  at: number,
  definition: FitDefinition,
  id: number,
  size: 1 | 4,
): number | null {
  const field = definition.fields.find((f) => f.id === id && f.size === size);
  if (!field) return null;
  const value =
    size === 1
      ? data.getUint8(at + field.offset)
      : data.getUint32(at + field.offset, definition.little);
  return value === (size === 1 ? INVALID_8 : INVALID_32) ? null : value;
}

const scaled = (value: number | null, scale: number) => (value === null ? null : value / scale);

// ── GPX und TCX ─────────────────────────────────────────────────────────────
// Mit Mustern statt mit einem XML-Baum: ein Archiv hat leicht tausend Dateien zu je ein paar MB.

function scanGpx(text: string): RideScan | null {
  const track = text.slice(Math.max(0, text.search(/<(?:\w+:)?trk[\s>]/)));
  const before = track.slice(0, Math.max(0, track.search(/<(?:\w+:)?trkseg[\s>]/)));
  let first: number | null = null;
  let last: number | null = null;
  let meters = 0;
  let from: [number, number] | null = null;
  const points = /<(?:\w+:)?trkpt\s([^>]*)>([\s\S]*?)<\/(?:\w+:)?trkpt>/g;
  for (const [, place, inside] of track.matchAll(points)) {
    const time = Date.parse(tag(inside, 'time') ?? '');
    if (Number.isFinite(time)) {
      first ??= time;
      last = time;
    }
    const to: [number, number] = [attribute(place, 'lat'), attribute(place, 'lon')];
    if (!to.every(Number.isFinite)) continue;
    if (from) meters += metersBetween(from, to);
    from = to;
  }
  if (first === null || last === null) return null;
  return {
    format: 'gpx',
    sport: sportKind(tag(before, 'type')),
    start: new Date(first),
    seconds: (last - first) / 1000,
    distance: meters,
    name: plain(tag(before, 'name')),
  };
}

function scanTcx(text: string): RideScan | null {
  const activity = /<Activity\s[^>]*Sport="([^"]*)"/.exec(text);
  const laps = [
    ...text.matchAll(/<Lap\s[^>]*StartTime="([^"]+)"[^>]*>([\s\S]*?)(?:<Track>|<\/Lap>)/g),
  ];
  const start = Date.parse(laps[0]?.[1] ?? '');
  if (!activity || !Number.isFinite(start)) return null;
  const sum = (name: string) =>
    laps.reduce((total, [, , head]) => total + (Number(tag(head, name)) || 0), 0);
  return {
    format: 'tcx',
    sport: sportKind(activity[1]),
    start: new Date(start),
    seconds: sum('TotalTimeSeconds'),
    distance: sum('DistanceMeters') || null,
    name: plain(tag(text, 'Notes')),
  };
}

function tag(text: string, name: string): string | null {
  return (
    new RegExp(`<(?:\\w+:)?${name}[^>]*>([^<]*(?:<!\\[CDATA\\[[\\s\\S]*?\\]\\]>)?[^<]*)<`).exec(
      text,
    )?.[1] ?? null
  );
}

const attribute = (text: string, name: string) =>
  Number(new RegExp(`\\b${name}=["']([^"']+)["']`).exec(text)?.[1] ?? NaN);

/** Name ohne CDATA und mit aufgelösten Zeichen. Den endgültigen Namen liest der Server. */
function plain(value: string | null): string {
  return (value ?? '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .trim();
}

function metersBetween([lat1, lon1]: [number, number], [lat2, lon2]: [number, number]): number {
  const rad = Math.PI / 180;
  const x = (lon2 - lon1) * rad * Math.cos(((lat1 + lat2) / 2) * rad);
  const y = (lat2 - lat1) * rad;
  return Math.hypot(x, y) * 6_371_000;
}
