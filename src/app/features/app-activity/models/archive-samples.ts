/** Testdateien für das Mitbringen alter Fahrten: FIT, GPX, TCX und ZIP. Nur für Tests. */

const FIT_EPOCH_MS = Date.UTC(1989, 11, 31);

interface FitSample {
  start: string;
  km?: number;
  hours?: number;
  /** Nach FIT-Profil: 1 Laufen, 2 Radfahren. */
  sport?: number;
  /** 4 = Aktivität, 32 = Tagesprotokoll der Uhr. */
  type?: number;
  session?: boolean;
  bigEndian?: boolean;
  /** Ein Feld von einer App auf dem Gerät, dessen Länge mitgezählt werden muss. */
  extraField?: boolean;
}

export function makeFit(sample: FitSample): Uint8Array<ArrayBuffer> {
  const { km = 30, hours = 1, sport, type = 4, session = true } = sample;
  const little = !sample.bigEndian;
  const start = (Date.parse(sample.start) - FIT_EPOCH_MS) / 1000;
  const body: number[] = [];
  const u32 = (value: number) => {
    const bytes = [value & 255, (value >>> 8) & 255, (value >>> 16) & 255, (value >>> 24) & 255];
    return little ? bytes : bytes.reverse();
  };
  const u16 = (value: number) => (little ? [value & 255, value >> 8] : [value >> 8, value & 255]);
  const define = (local: number, message: number, fields: number[][], extra = false) => {
    body.push(0x40 | (extra ? 0x20 : 0) | local, 0, little ? 0 : 1, ...u16(message));
    body.push(fields.length, ...fields.flat());
    if (extra) body.push(1, 0, 3, 0);
  };
  define(0, 0, [[0, 1, 0]]);
  body.push(0, type);
  define(
    1,
    20,
    [
      [253, 4, 0x86],
      [5, 4, 0x86],
    ],
    sample.extraField,
  );
  const extra = sample.extraField ? [1, 2, 3] : [];
  body.push(1, ...u32(start), ...u32(0), ...extra);
  body.push(1, ...u32(start + hours * 3600), ...u32(km * 100_000), ...extra);
  if (session) {
    define(2, 18, [
      [2, 4, 0x86],
      [7, 4, 0x86],
      [9, 4, 0x86],
      [5, 1, 0],
    ]);
    body.push(2, ...u32(start), ...u32(hours * 3_600_000), ...u32(km * 100_000), sport ?? 0xff);
  }
  const size = [0, 8, 16, 24].map((shift) => (body.length >>> shift) & 255);
  return new Uint8Array([14, 0x20, 0, 0, ...size, 0x2e, 0x46, 0x49, 0x54, 0, 0, ...body, 0, 0]);
}

/** `type` wie im GPX-Feld, `km` in einer geraden Linie nach Norden. Ohne `start`: nur geplant. */
export function makeGpx(
  start: string | null,
  { km = 30, hours = 1, type = '', name = 'Feierabend' } = {},
): string {
  const point = (share: number) => {
    const time = start ? new Date(Date.parse(start) + share * hours * 3_600_000).toISOString() : '';
    const lat = 50 + (share * km) / 111.195;
    return `<trkpt lat="${lat}" lon="7.1"><ele>60</ele>${time && `<time>${time}</time>`}</trkpt>`;
  };
  return (
    '<?xml version="1.0"?><gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1">' +
    `<metadata><time>2020-01-01T00:00:00Z</time></metadata><trk><name>${name}</name>` +
    `${type && `<type>${type}</type>`}<trkseg>${[0, 0.5, 1].map(point).join('')}</trkseg></trk></gpx>`
  );
}

export const makeTcx = (start: string, sport = 'Biking', laps = [12_000, 8_000]): string =>
  '<?xml version="1.0"?><TrainingCenterDatabase><Activities>' +
  `<Activity Sport="${sport}"><Id>${start}</Id>` +
  laps
    .map(
      (meters) =>
        `<Lap StartTime="${start}"><TotalTimeSeconds>1800</TotalTimeSeconds>` +
        `<DistanceMeters>${meters}</DistanceMeters><Track><Trackpoint>` +
        '<DistanceMeters>5</DistanceMeters></Trackpoint></Track></Lap>',
    )
    .join('') +
  '</Activity></Activities></TrainingCenterDatabase>';

/** Der Blob von Node: dem von jsdom fehlt `stream()`, und ohne den lässt sich nichts auspacken. */
export async function nodeBlob(content: string | Uint8Array<ArrayBuffer>): Promise<Blob> {
  return new Response(content).blob();
}

export async function pack(
  content: string | Uint8Array<ArrayBuffer>,
  format: CompressionFormat,
): Promise<Uint8Array<ArrayBuffer>> {
  const packed = (await nodeBlob(content)).stream().pipeThrough(new CompressionStream(format));
  return new Uint8Array(await new Response(packed).arrayBuffer());
}

type ZipContent = Record<string, string | Uint8Array<ArrayBuffer>>;

/** Ein ZIP wie von Garmin oder Strava. `large`: Größen und Orte stehen im Zusatzfeld (ZIP64). */
export async function makeZip(files: ZipContent, { stored = false, large = false } = {}) {
  const parts: Uint8Array<ArrayBuffer>[] = [];
  const directory: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;
  const add = (to: Uint8Array<ArrayBuffer>[], ...bytes: Uint8Array<ArrayBuffer>[]) => {
    to.push(...bytes);
    return bytes.reduce((sum, b) => sum + b.length, 0);
  };
  for (const [name, content] of Object.entries(files)) {
    const raw = new Uint8Array(await new Response(content).arrayBuffer());
    const data = stored ? raw : await pack(raw, 'deflate-raw');
    const label = new TextEncoder().encode(name);
    const method = stored ? 0 : 8;
    // Der Kopf vor den Daten darf ein anderes Zusatzfeld haben als der Eintrag im Verzeichnis.
    const local = record(30, [
      [0, 0x04034b50, 4],
      [8, method, 2],
      [26, label.length, 2],
      [28, 5, 2],
    ]);
    const extra = large ? zip64Extra(raw.length, data.length, offset) : new Uint8Array();
    const entry = record(46, [
      [0, 0x02014b50, 4],
      [10, method, 2],
      [20, large ? 0xffffffff : data.length, 4],
      [24, large ? 0xffffffff : raw.length, 4],
      [28, label.length, 2],
      [30, extra.length, 2],
      [42, large ? 0xffffffff : offset, 4],
    ]);
    add(directory, entry, label, extra);
    offset += add(parts, local, label, new Uint8Array(5), data);
  }
  const size = directory.reduce((sum, b) => sum + b.length, 0);
  const count = Object.keys(files).length;
  const end: Uint8Array<ArrayBuffer>[] = [];
  if (large) {
    end.push(
      record(56, [
        [0, 0x06064b50, 4],
        [32, count, 4],
        [40, size, 4],
        [48, offset, 4],
      ]),
      record(20, [
        [0, 0x07064b50, 4],
        [8, offset + size, 4],
      ]),
    );
  }
  end.push(
    record(22, [
      [0, 0x06054b50, 4],
      [10, large ? 0xffff : count, 2],
      [12, large ? 0xffffffff : size, 4],
      [16, large ? 0xffffffff : offset, 4],
      [20, 4, 2],
    ]),
    new TextEncoder().encode('Ende'),
  );
  const all = [...parts, ...directory, ...end];
  const zip = new Uint8Array(all.reduce((sum, b) => sum + b.length, 0));
  let at = 0;
  for (const bytes of all) {
    zip.set(bytes, at);
    at += bytes.length;
  }
  return zip;
}

/** Felder als [Stelle, Wert, Länge], der Rest ist null. */
function record(size: number, fields: [number, number, 2 | 4][]): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(size);
  const data = new DataView(bytes.buffer);
  for (const [at, value, length] of fields) {
    if (length === 2) data.setUint16(at, value, true);
    else data.setUint32(at, value, true);
  }
  return bytes;
}

const zip64Extra = (raw: number, packed: number, offset: number) =>
  record(28, [
    [0, 1, 2],
    [2, 24, 2],
    [4, raw, 4],
    [12, packed, 4],
    [20, offset, 4],
  ]);
