import { CrankData, cadenceFrom, parsePower, uuid16 } from './ble-parsers';

/**
 * Bluetooth-Sprachen der Rollentrainer, als reine Funktionen ohne Verbindung.
 *
 * - **FTMS** („Fitness Machine Service“): der offene Standard, den fast alle neueren Rollen können.
 * - **Tacx**: ältere Tacx-Rollen sprechen ANT+ FE-C, verpackt in einen eigenen Bluetooth-Dienst.
 * - **Wahoo**: ältere KICKR haben eine eigene Steuerung im Leistungsmesser-Dienst.
 * - **power**: Rollen, die nur Leistung senden. Anzeigen geht, steuern nicht.
 *
 * Quellen der Bytes: pycycling (FTMS, Tacx), qdomyos-zwift (Wahoo). Wahoo und Tacx sind
 * nicht offiziell dokumentiert und hier nur gegen diese Projekte geprüft.
 */
export type TrainerKind = 'ftms' | 'tacx' | 'wahoo' | 'power';

/** Was die Rolle tun soll: Leistung halten oder wie eine flache Straße rollen. */
export type TrainerLoad = { mode: 'erg'; watts: number } | { mode: 'free' };

/** Ein Messwert; fehlt ein Feld, war es in dieser Meldung nicht dabei. */
export interface TrainerReading {
  power?: number;
  cadence?: number;
  /** m/s */
  speed?: number;
}

export interface PowerRange {
  min: number;
  max: number;
}

export const FTMS = {
  service: uuid16(0x1826),
  feature: uuid16(0x2acc),
  bikeData: uuid16(0x2ad2),
  powerRange: uuid16(0x2ad8),
  control: uuid16(0x2ad9),
} as const;
export const TACX = {
  service: '6e40fec1-b5a3-f393-e0a9-e50e24dcca9e',
  notify: '6e40fec2-b5a3-f393-e0a9-e50e24dcca9e',
  write: '6e40fec3-b5a3-f393-e0a9-e50e24dcca9e',
} as const;
export const POWER = {
  service: uuid16(0x1818),
  measurement: uuid16(0x2a63),
  /** Wahoos Erweiterung im selben Dienst. */
  wahooControl: 'a026e005-0a7d-4ab3-97fa-f1500f9feb8b',
} as const;

/** Rollwiderstand und Luft im freien Fahren: aufrecht auf Asphalt. */
const FREE_CRR = 0.004;
const FREE_CW = 0.51;

const bytes = (...values: number[]): DataView => new DataView(Uint8Array.from(values).buffer);
const lo = (n: number): number => n & 0xff;
const hi = (n: number): number => (n >> 8) & 0xff;

// ── FTMS ────────────────────────────────────────────────────────────────────

export const ftmsRequestControl = (): DataView => bytes(0x00);
export const ftmsStart = (): DataView => bytes(0x07);
export const ftmsTargetPower = (watts: number): DataView => bytes(0x05, lo(watts), hi(watts));
/** Simulation: kein Wind, flach. Wind und Steigung je sint16, dann Crr (0,0001) und Cw (0,01). */
export const ftmsFlatRoad = (): DataView =>
  bytes(0x11, 0, 0, 0, 0, Math.round(FREE_CRR * 10000), Math.round(FREE_CW * 100));

export interface FtmsFeatures {
  power: boolean;
  simulation: boolean;
}

/** Fitness Machine Feature: die zweiten vier Bytes sagen, was sich einstellen lässt. */
export function parseFtmsFeatures(dv: DataView): FtmsFeatures {
  if (dv.byteLength < 8) return { power: false, simulation: false };
  const targets = dv.getUint32(4, true);
  return { power: (targets & (1 << 3)) !== 0, simulation: (targets & (1 << 13)) !== 0 };
}

export function parsePowerRange(dv: DataView): PowerRange | null {
  if (dv.byteLength < 4) return null;
  const min = dv.getInt16(0, true);
  const max = dv.getInt16(2, true);
  return max > 0 && max > min ? { min: Math.max(0, min), max } : null;
}

/** Antwort auf einen Befehl; `ok` nur bei Ergebnis 0x01. */
export function parseFtmsResponse(dv: DataView): { op: number; result: number } | null {
  if (dv.byteLength < 3 || dv.getUint8(0) !== 0x80) return null;
  return { op: dv.getUint8(1), result: dv.getUint8(2) };
}
export const FTMS_OK = 0x01;
export const FTMS_NOT_PERMITTED = 0x05;

/** Indoor Bike Data: Flags, danach nur die Felder, deren Bit gesetzt ist, in fester Reihenfolge. */
export function parseIndoorBikeData(dv: DataView): TrainerReading {
  const flags = dv.getUint16(0, true);
  const out: TrainerReading = {};
  let o = 2;
  const has = (size: number): boolean => dv.byteLength >= o + size;
  // Bit 0 ist umgekehrt gemeint: 0 = Tempo ist dabei.
  if (!(flags & 0x01)) {
    if (has(2)) out.speed = dv.getUint16(o, true) / 100 / 3.6;
    o += 2;
  }
  if (flags & 0x02) o += 2; // Ø Tempo
  if (flags & 0x04) {
    if (has(2)) out.cadence = dv.getUint16(o, true) / 2;
    o += 2;
  }
  if (flags & 0x08) o += 2; // Ø Kadenz
  if (flags & 0x10) o += 3; // Strecke
  if (flags & 0x20) o += 2; // Widerstandsstufe
  if (flags & 0x40 && has(2)) out.power = Math.max(0, dv.getInt16(o, true));
  return out;
}

// ── Tacx (FE-C über Bluetooth) ──────────────────────────────────────────────

/** ANT+-Nachricht: Sync, Länge, Typ, Kanal, 8 Datenbytes, Prüfsumme. */
function fec(...data: number[]): DataView {
  const body = [0x09, 0x4f, 0x05, ...data];
  // Laut ANT+ XOR über alles samt Sync-Byte.
  return bytes(
    0xa4,
    ...body,
    body.reduce((sum, b) => sum ^ b, 0xa4),
  );
}
export const tacxTargetPower = (watts: number): DataView => {
  const quarter = Math.round(watts * 4);
  return fec(0x31, 0xff, 0xff, 0xff, 0xff, 0xff, lo(quarter), hi(quarter));
};
/** Steigung in 0,01 % ab −200 %, flach ist also 20000. */
export const tacxFlatRoad = (): DataView =>
  fec(0x33, 0xff, 0xff, 0xff, 0xff, lo(20000), hi(20000), Math.round(FREE_CRR / 5e-5));

export function parseTacx(dv: DataView): TrainerReading {
  if (dv.byteLength < 12 || dv.getUint8(0) !== 0xa4) return {};
  const at = (i: number): number => dv.getUint8(4 + i);
  if (at(0) === 0x10) {
    const raw = at(4) | (at(5) << 8);
    return raw === 0xffff ? {} : { speed: raw / 1000 };
  }
  if (at(0) === 0x19) {
    const out: TrainerReading = {};
    if (at(2) !== 0xff) out.cadence = at(2);
    const power = at(5) | ((at(6) & 0x0f) << 8);
    if (power !== 0xfff) out.power = power;
    return out;
  }
  return {};
}

// ── Wahoo ───────────────────────────────────────────────────────────────────

export const wahooUnlock = (): DataView => bytes(0x20, 0xee, 0xfc);
export const wahooTargetPower = (watts: number): DataView => bytes(0x42, lo(watts), hi(watts));
/** Simulation mit Gesamtgewicht (0,01 kg), Crr und Cw (je 0,001). Hebt den ERG-Modus auf. */
export const wahooFlatRoad = (massKg = 84): DataView => {
  const mass = Math.round(massKg * 100);
  const crr = Math.round(FREE_CRR * 1000);
  const cw = Math.round(FREE_CW * 1000);
  return bytes(0x43, lo(mass), hi(mass), lo(crr), hi(crr), lo(cw), hi(cw));
};

// ── Nur Leistung (auch Wahoo) ───────────────────────────────────────────────

const WHEEL_M = 2.105;

/** Radumdrehungen aus dem Leistungsmesser-Dienst: Zähler (uint32) und Zeit in 1/2048 s. */
export function parseWheel(dv: DataView): CrankData | null {
  const flags = dv.getUint16(0, true);
  if (!(flags & 0x10)) return null;
  const o = 4 + (flags & 0x01 ? 1 : 0) + (flags & 0x04 ? 2 : 0);
  return dv.byteLength >= o + 6
    ? { revs: dv.getUint32(o, true), time: dv.getUint16(o + 4, true) }
    : null;
}

/** Liest Leistung, Kadenz und Tempo; merkt sich die letzte Meldung, weil nur Zähler kommen. */
export class PowerServiceReader {
  private crank: CrankData | null = null;
  private wheel: CrankData | null = null;

  read(dv: DataView): TrainerReading {
    const { power, crank } = parsePower(dv);
    const out: TrainerReading = { power: Math.max(0, power) };
    if (crank && this.crank) {
      const rpm = cadenceFrom(this.crank, crank);
      if (rpm != null) out.cadence = rpm;
    }
    this.crank = crank ?? this.crank;
    const wheel = parseWheel(dv);
    if (wheel && this.wheel) {
      const revs = (wheel.revs - this.wheel.revs) >>> 0;
      const time = (wheel.time - this.wheel.time) & 0xffff;
      const speed = time ? (revs * WHEEL_M * 2048) / time : 0;
      if (revs && speed < 35) out.speed = speed;
    }
    this.wheel = wheel ?? this.wheel;
    return out;
  }
}
