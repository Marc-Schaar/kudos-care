import { describe, expect, it } from 'vitest';

import { makeFit, makeGpx, makeTcx } from './archive-samples';
import { isRide, scanRide } from './ride-scan';

const START = '2023-06-04T07:30:00.000Z';
const scan = (content: string | Uint8Array) =>
  scanRide(typeof content === 'string' ? new TextEncoder().encode(content) : content);
const counts = (content: string | Uint8Array) => {
  const found = scan(content);
  return found !== null && isRide(found);
};

describe('scanRide', () => {
  it('liest Start, Dauer und Strecke aus FIT', () => {
    const found = scan(makeFit({ start: START, km: 42.5, hours: 2, sport: 2 }));
    expect(found?.start.toISOString()).toBe(START);
    expect(found).toMatchObject({ format: 'fit', sport: 'cycling', seconds: 7200 });
    expect(found?.distance).toBeCloseTo(42_500);
  });

  it('kommt mit anderer Bytefolge und mit Feldern von Geräte-Apps zurecht', () => {
    for (const sample of [{ bigEndian: true }, { extraField: true }]) {
      const found = scan(makeFit({ start: START, km: 20, sport: 2, ...sample }));
      expect(found?.start.toISOString()).toBe(START);
      expect(found?.distance).toBeCloseTo(20_000);
    }
  });

  it('nimmt ohne Zusammenfassung die Aufzeichnung selbst', () => {
    const found = scan(makeFit({ start: START, km: 20, session: false }));
    expect(found).toMatchObject({ sport: 'unknown', seconds: 3600 });
    expect(found?.distance).toBeCloseTo(20_000);
  });

  it('erkennt, was die Uhr nebenbei mitschreibt', () => {
    expect(scan(makeFit({ start: START, type: 32, session: false }))).toBeNull();
  });

  it('liest GPX samt Name und misst die Strecke nach', () => {
    const found = scan(
      makeGpx(START, { km: 25, hours: 1, type: 'cycling', name: 'Rhein &amp; Ahr' }),
    );
    expect(found?.start.toISOString()).toBe(START);
    expect(found).toMatchObject({ sport: 'cycling', seconds: 3600, name: 'Rhein & Ahr' });
    expect(found!.distance! / 1000).toBeCloseTo(25, 1);
  });

  it('hält eine geplante Strecke nicht für eine Fahrt', () => {
    expect(scan(makeGpx(null))).toBeNull();
  });

  it('zählt in TCX die Runden zusammen', () => {
    expect(scan(makeTcx(START))).toMatchObject({
      sport: 'cycling',
      seconds: 3600,
      distance: 20_000,
    });
  });

  it('gibt bei Unbekanntem und Kaputtem auf, statt zu raten', () => {
    expect(scan('{"sleep": []}')).toBeNull();
    expect(scan(makeFit({ start: START }).slice(0, 20))).toBeNull();
    expect(scan(new Uint8Array())).toBeNull();
  });
});

describe('isRide', () => {
  it('folgt der Sportart, wenn eine dasteht', () => {
    expect(counts(makeFit({ start: START, sport: 2 }))).toBe(true);
    expect(counts(makeFit({ start: START, sport: 1, km: 30 }))).toBe(false);
    expect(counts(makeTcx(START, 'Running'))).toBe(false);
  });

  it('nimmt sonst das Tempo: schneller als zu Fuß, langsamer als ein Auto', () => {
    expect(counts(makeGpx(START, { km: 24, hours: 1 }))).toBe(true);
    expect(counts(makeGpx(START, { km: 5, hours: 1 }))).toBe(false);
    expect(counts(makeGpx(START, { km: 110, hours: 1 }))).toBe(false);
    expect(counts(makeGpx(START, { km: 0.2, hours: 0.01 }))).toBe(false);
  });
});
