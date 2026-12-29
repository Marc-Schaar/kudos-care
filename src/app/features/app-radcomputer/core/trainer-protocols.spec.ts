import { describe, expect, it } from 'vitest';

import {
  PowerServiceReader,
  ftmsFlatRoad,
  ftmsTargetPower,
  parseFtmsFeatures,
  parseFtmsResponse,
  parseIndoorBikeData,
  parsePowerRange,
  parseTacx,
  tacxFlatRoad,
  tacxTargetPower,
  wahooFlatRoad,
  wahooTargetPower,
} from './trainer-protocols';

const dv = (...b: number[]): DataView => new DataView(Uint8Array.from(b).buffer);
const hex = (v: DataView): string =>
  [...new Uint8Array(v.buffer)].map((b) => b.toString(16).padStart(2, '0')).join(' ');

describe('FTMS', () => {
  it('schreibt Zielleistung und flache Straße', () => {
    expect(hex(ftmsTargetPower(250))).toBe('05 fa 00');
    expect(hex(ftmsTargetPower(300))).toBe('05 2c 01');
    expect(hex(ftmsFlatRoad())).toBe('11 00 00 00 00 28 33');
  });

  it('liest Tempo, Kadenz und Leistung, auch hinter übersprungenen Feldern', () => {
    // Tempo 36 km/h, Kadenz 90, Strecke (3 Byte), Widerstand (2 Byte), 250 W
    const r = parseIndoorBikeData(
      dv(0x74, 0x00, 0x10, 0x0e, 0xb4, 0x00, 1, 2, 3, 4, 5, 0xfa, 0x00),
    );
    expect(r.speed).toBeCloseTo(10);
    expect(r.cadence).toBe(90);
    expect(r.power).toBe(250);
  });

  it('Bit 0 gesetzt heißt: kein Tempo dabei', () => {
    expect(parseIndoorBikeData(dv(0x41, 0x00, 0xc8, 0x00))).toEqual({ power: 200 });
  });

  it('verkraftet abgeschnittene Meldungen', () => {
    expect(parseIndoorBikeData(dv(0x44, 0x00, 0x10))).toEqual({});
  });

  it('liest Fähigkeiten, Leistungsbereich und Antworten', () => {
    expect(parseFtmsFeatures(dv(0, 0, 0, 0, 0x08, 0x20, 0, 0))).toEqual({
      power: true,
      simulation: true,
    });
    expect(parseFtmsFeatures(dv(0, 0, 0, 0, 0x04, 0, 0, 0)).power).toBe(false);
    expect(parsePowerRange(dv(0, 0, 0xd0, 0x07, 1, 0))).toEqual({ min: 0, max: 2000 });
    expect(parsePowerRange(dv(0, 0, 0, 0, 0, 0))).toBeNull();
    expect(parseFtmsResponse(dv(0x80, 0x05, 0x01))).toEqual({ op: 5, result: 1 });
  });
});

describe('Tacx', () => {
  it('schreibt Viertelwatt mit XOR-Prüfsumme', () => {
    const bytes = [...new Uint8Array(tacxTargetPower(200).buffer)];
    expect(bytes.slice(0, 5)).toEqual([0xa4, 0x09, 0x4f, 0x05, 0x31]);
    expect(bytes[10] | (bytes[11] << 8)).toBe(800);
    for (const message of [tacxTargetPower(200), tacxFlatRoad()]) {
      const all = [...new Uint8Array(message.buffer)];
      expect(all).toHaveLength(13);
      expect(all.reduce((a, b) => a ^ b, 0)).toBe(0);
    }
  });

  it('liest Tempo aus Seite 16 und Leistung aus Seite 25', () => {
    expect(parseTacx(dv(0xa4, 9, 0x4e, 5, 0x10, 25, 0, 0, 0x10, 0x27, 0xff, 0x30, 0))).toEqual({
      speed: 10,
    });
    expect(parseTacx(dv(0xa4, 9, 0x4e, 5, 0x19, 0, 88, 0, 0, 0x2c, 0xf1, 0x30, 0))).toEqual({
      cadence: 88,
      power: 300,
    });
  });
});

describe('Wahoo', () => {
  it('schreibt ERG und Simulation', () => {
    expect(hex(wahooTargetPower(260))).toBe('42 04 01');
    expect(hex(wahooFlatRoad(80))).toBe('43 40 1f 04 00 fe 01');
  });
});

describe('Rolle, die nur Leistung sendet', () => {
  it('rechnet Tempo aus Radumdrehungen', () => {
    const reader = new PowerServiceReader();
    const message = (revs: number, time: number): DataView =>
      dv(0x10, 0, 0xc8, 0, revs, 0, 0, 0, time & 0xff, time >> 8);
    expect(reader.read(message(10, 0))).toEqual({ power: 200 });
    // 4 Umdrehungen in einer Sekunde (2048/2048 s)
    expect(reader.read(message(14, 2048)).speed).toBeCloseTo(8.42);
  });
});
