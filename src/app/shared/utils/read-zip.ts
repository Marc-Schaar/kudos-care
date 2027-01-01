/**
 * Liest ZIP-Archive, ohne sie ganz in den Speicher zu holen: nur das Verzeichnis am Ende und dann
 * je Datei ihr Stück. Ein Archiv mit allen Fahrten und Fotos hat leicht mehrere Gigabyte.
 *
 * Entpackt wird mit dem, was der Browser mitbringt (`DecompressionStream`, Safari ab 16.4).
 */
export interface ZipEntry {
  /** Pfad im Archiv, mit `/` getrennt. */
  name: string;
  /** Größe ausgepackt, in Byte. */
  size: number;
  read(): Promise<Blob>;
}

const END_OF_DIRECTORY = 0x06054b50;
const ZIP64_LOCATOR = 0x07064b50;
const ZIP64_END = 0x06064b50;
const DIRECTORY_ENTRY = 0x02014b50;
const LOCAL_ENTRY = 0x04034b50;
const END_SIZE = 22;
/** Am Ende darf ein Kommentar von bis zu 64 kB stehen. */
const MAX_COMMENT = 0xffff;
const IN_ZIP64 = 0xffffffff;

const STORED = 0;
const DEFLATED = 8;
const ENCRYPTED = 1;

export const canUnpack = (): boolean => typeof DecompressionStream !== 'undefined';

export class NotAZip extends Error {}

export async function readZip(archive: Blob): Promise<ZipEntry[]> {
  const { offset, size, count } = await findDirectory(archive);
  const directory = await view(archive, offset, size);
  const entries: ZipEntry[] = [];
  let at = 0;
  for (let i = 0; i < count; i++) {
    if (at + 46 > directory.byteLength || directory.getUint32(at, true) !== DIRECTORY_ENTRY) break;
    const flags = directory.getUint16(at + 8, true);
    const method = directory.getUint16(at + 10, true);
    const nameLength = directory.getUint16(at + 28, true);
    const extraLength = directory.getUint16(at + 30, true);
    const commentLength = directory.getUint16(at + 32, true);
    const name = text(directory, at + 46, nameLength);
    const place = sizes(directory, at, at + 46 + nameLength, extraLength);
    at += 46 + nameLength + extraLength + commentLength;

    const readable = method === STORED || method === DEFLATED;
    if (name.endsWith('/') || flags & ENCRYPTED || !readable) continue;
    entries.push({
      name,
      size: place.size,
      read: async () => {
        const packed = await dataOf(archive, place.offset, place.packed);
        return method === STORED ? packed : unpack(packed, 'deflate-raw');
      },
    });
  }
  return entries;
}

/** Packt eine einzelne `.gz`-Datei oder einen Eintrag aus. */
export function unpack(packed: Blob, format: CompressionFormat = 'gzip'): Promise<Blob> {
  return new Response(packed.stream().pipeThrough(new DecompressionStream(format))).blob();
}

async function findDirectory(archive: Blob) {
  const tailSize = Math.min(archive.size, END_SIZE + MAX_COMMENT);
  const tailStart = archive.size - tailSize;
  const tail = await view(archive, tailStart, tailSize);
  let end = tailSize - END_SIZE;
  while (end >= 0 && tail.getUint32(end, true) !== END_OF_DIRECTORY) end--;
  if (end < 0) throw new NotAZip();

  const count = tail.getUint16(end + 10, true);
  const size = tail.getUint32(end + 12, true);
  const offset = tail.getUint32(end + 16, true);
  const large = count === 0xffff || size === IN_ZIP64 || offset === IN_ZIP64;
  const locator = end - 20;
  if (!large || locator < 0 || tail.getUint32(locator, true) !== ZIP64_LOCATOR) {
    return { offset, size, count };
  }
  const record = await view(archive, big(tail, locator + 8), 56);
  if (record.getUint32(0, true) !== ZIP64_END) throw new NotAZip();
  return { count: big(record, 32), size: big(record, 40), offset: big(record, 48) };
}

/** Größen und Ort eines Eintrags. Was nicht in 32 Bit passt, steht im Zusatzfeld 1. */
function sizes(directory: DataView, at: number, extraAt: number, extraLength: number) {
  const place = {
    packed: directory.getUint32(at + 20, true),
    size: directory.getUint32(at + 24, true),
    offset: directory.getUint32(at + 42, true),
  };
  let field = extraAt;
  while (field + 4 <= extraAt + extraLength) {
    const id = directory.getUint16(field, true);
    const length = directory.getUint16(field + 2, true);
    if (id === 1) {
      let value = field + 4;
      // In dieser Reihenfolge, und nur was oben fehlt.
      for (const key of ['size', 'packed', 'offset'] as const) {
        if (place[key] !== IN_ZIP64 || value + 8 > field + 4 + length) continue;
        place[key] = big(directory, value);
        value += 8;
      }
    }
    field += 4 + length;
  }
  return place;
}

/** Vor den Daten steht der Kopf noch einmal, mit eigener Länge. */
async function dataOf(archive: Blob, offset: number, packed: number): Promise<Blob> {
  const head = await view(archive, offset, 30);
  if (head.getUint32(0, true) !== LOCAL_ENTRY) throw new NotAZip();
  const start = offset + 30 + head.getUint16(26, true) + head.getUint16(28, true);
  return archive.slice(start, start + packed);
}

async function view(blob: Blob, offset: number, size: number): Promise<DataView> {
  const bytes = await blob.slice(offset, offset + size).arrayBuffer();
  if (bytes.byteLength < size) throw new NotAZip();
  return new DataView(bytes);
}

const big = (data: DataView, at: number): number => Number(data.getBigUint64(at, true));

const utf8 = new TextDecoder();

function text(data: DataView, at: number, length: number): string {
  return utf8.decode(new Uint8Array(data.buffer, data.byteOffset + at, length));
}
