/**
 * Aufnahmen der Ansagen in einer Datei: 4 Byte Länge (little endian), JSON-Verzeichnis
 * `{ Schlüssel: [Beginn, Länge] }`, danach die MP3-Stücke. Eine Datei statt tausend, weil sie
 * vor dem Losfahren komplett da sein muss: unterwegs fehlt oft das Netz.
 */
export interface VoicePack {
  index: ReadonlyMap<string, readonly [number, number]>;
  clips: ArrayBuffer;
}

/** Beim Neubau hochzählen (`tools/voice/build.mjs`), sonst liefert der Browser-Cache das alte. */
export const VOICE_FILE = 'voice/thorsten-1.bin';

/** Kleinschreibung, ohne Satzzeichen: „Runde 3.“ und „Runde 3“ sind dasselbe Stück. */
export function voiceKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/[.,:;!?]+(?=\s|$)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function readVoicePack(file: ArrayBuffer): VoicePack {
  const length = new DataView(file).getUint32(0, true);
  const json = new TextDecoder().decode(new Uint8Array(file, 4, length));
  const index = new Map(Object.entries(JSON.parse(json) as Record<string, [number, number]>));
  return { index, clips: file.slice(4 + length) };
}

/**
 * Zerlegt eine Ansage in die längsten vorhandenen Stücke. `null`, wenn ein Wort fehlt: eine
 * lückenhafte Ansage wäre schlimmer als die Systemstimme.
 */
export function matchClips(text: string, known: { has(key: string): boolean }): string[] | null {
  const words = voiceKey(text).split(' ').filter(Boolean);
  const keys: string[] = [];
  let at = 0;
  while (at < words.length) {
    let end = words.length;
    while (end > at && !known.has(words.slice(at, end).join(' '))) end--;
    if (end === at) return null;
    keys.push(words.slice(at, end).join(' '));
    at = end;
  }
  return keys.length ? keys : null;
}
