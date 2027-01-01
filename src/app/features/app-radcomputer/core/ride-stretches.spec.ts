import { describe, expect, it } from 'vitest';

import { Lap, RideStats, TrackPoint } from './models';
import { Recording, stretches, withoutStandstill } from './ride-stretches';
import { buildTcx } from './tcx';

interface Part {
  /** Beginn in Sekunden. */
  at: number;
  seconds: number;
  /** Gefahrene Meter je Sekunde. */
  speed: number;
  watts?: number;
  /** Kein Ort in diesem Stück. */
  lost?: boolean;
}

/** Eine Aufzeichnung aus Stücken. Liegt Zeit dazwischen, war dort Pause. */
function recording(parts: Part[], lapsAt: number[] = [0]): Recording {
  const track: TrackPoint[] = [];
  let metres = 0;
  for (const { at, seconds, speed, watts, lost } of parts) {
    for (let s = 0; s < seconds; s++) {
      metres += speed;
      const [lat, lon] = lost ? [null, null] : [50, 8];
      track.push([(at + s) * 1000, lat, lon, null, metres, null, null, watts ?? null]);
    }
  }
  const laps: Lap[] = lapsAt.map((trackIdx) => ({
    trackIdx,
    t0: trackIdx * 1000,
    d0: trackIdx ? track[trackIdx - 1][4] : 0,
    pwrSum: 0,
    pwrN: 0,
    label: null,
  }));
  const stats: RideStats = {
    startedAt: 0,
    movingMs: track.length * 1000,
    distanceM: metres,
    ascentM: 0,
    pwrSum: 0,
    pwrN: 0,
    pwrMax: 0,
  };
  return { track, laps, stats };
}

const span = ({ track }: Recording): number => (track[track.length - 1][0] - track[0][0]) / 1000;

describe('Stehen vor und nach der Fahrt', () => {
  it('macht aus acht Sekunden Fahrt keine sieben Minuten', () => {
    // Acht Sekunden gerollt, dann lag das Telefon da, und das GPS zappelte zweimal.
    const ride = recording([
      { at: 0, seconds: 8, speed: 4 },
      { at: 8, seconds: 3, speed: 0 },
      { at: 200, seconds: 1, speed: 2 },
      { at: 458, seconds: 2, speed: 2 },
    ]);
    expect(span(ride)).toBe(459);

    const saved = withoutStandstill(ride);

    expect(span(saved)).toBeLessThanOrEqual(8);
    expect(saved.stats.movingMs).toBeLessThanOrEqual(9000);
  });

  it('auch nicht, wenn die Auto-Pause nie gegriffen hat', () => {
    // In der Wohnung meldet das Telefon nach dem ersten Ort lange keinen neuen.
    const saved = withoutStandstill(
      recording([
        { at: 0, seconds: 8, speed: 2 },
        { at: 8, seconds: 451, speed: 0, lost: true },
      ]),
    );
    expect(span(saved)).toBeLessThanOrEqual(8);
  });

  it('lässt auch das Warten vor dem Losfahren weg', () => {
    const ride = recording([
      { at: 0, seconds: 120, speed: 0 },
      { at: 120, seconds: 600, speed: 6 },
    ]);

    const saved = withoutStandstill(ride);

    expect(saved.track[0][0]).toBeGreaterThanOrEqual(118_000);
    expect(saved.track[0][0]).toBeLessThanOrEqual(121_000);
    expect(saved.track.at(-1)).toBe(ride.track.at(-1));
    expect(saved.stats.movingMs).toBeCloseTo(600_000, -4);
  });

  it('lässt kurzes Stehen am Anfang und am Ende stehen', () => {
    const ride = recording([
      { at: 0, seconds: 10, speed: 0 },
      { at: 10, seconds: 600, speed: 6 },
      { at: 610, seconds: 10, speed: 0 },
    ]);
    expect(withoutStandstill(ride)).toBe(ride);
  });

  it('rührt Pausen zwischendrin nicht an', () => {
    const ride = recording([
      { at: 0, seconds: 300, speed: 6 },
      { at: 900, seconds: 2, speed: 1 },
      { at: 1800, seconds: 300, speed: 6 },
    ]);
    expect(withoutStandstill(ride)).toBe(ride);
  });

  it('behält die Minuten, in denen das GPS am Anfang noch gesucht hat', () => {
    const ride = recording([
      { at: 0, seconds: 90, speed: 0, lost: true },
      { at: 90, seconds: 600, speed: 6 },
    ]);
    expect(withoutStandstill(ride)).toBe(ride);
  });

  it('behält das Ende, wenn mitten in der Fahrt das GPS abreißt', () => {
    const ride = recording([
      { at: 0, seconds: 600, speed: 7 },
      { at: 600, seconds: 300, speed: 0, lost: true },
    ]);
    expect(withoutStandstill(ride)).toBe(ride);
  });

  it('behält, was getreten wurde, auch ohne Strecke', () => {
    const ride = recording([
      { at: 0, seconds: 300, speed: 0, watts: 150 },
      { at: 600, seconds: 300, speed: 0, watts: 160 },
    ]);
    expect(withoutStandstill(ride)).toBe(ride);
  });

  it('behält eine Aufzeichnung, in der sich nichts bewegt', () => {
    const ride = recording([{ at: 0, seconds: 900, speed: 0, lost: true }]);
    expect(withoutStandstill(ride)).toBe(ride);
  });

  it('verschiebt die Runden mit', () => {
    const ride = recording(
      [
        { at: 0, seconds: 61, speed: 0 },
        { at: 61, seconds: 100, speed: 6 },
        { at: 161, seconds: 60, speed: 0 },
      ],
      [0, 111, 200],
    );

    const { laps, stats, track } = withoutStandstill(ride);

    const cut = ride.track.indexOf(track[0]);
    expect(laps.map((l) => [l.trackIdx, l.t0])).toEqual([
      [0, 0],
      [111 - cut, (111 - cut) * 1000],
    ]);
    expect(stats.movingMs).toBeGreaterThanOrEqual(99_000);
    expect(stats.movingMs).toBeLessThanOrEqual(104_000);
  });

  it('kommt mit einer leeren Aufzeichnung zurecht', () => {
    const empty = { ...recording([]), laps: [] };
    expect(withoutStandstill(empty)).toBe(empty);
  });
});

describe('Pausen in der Datei', () => {
  it('beginnt nach jeder Pause einen neuen Track', () => {
    const ride = recording([
      { at: 0, seconds: 60, speed: 6 },
      { at: 600, seconds: 60, speed: 6 },
    ]);
    const doc = new DOMParser().parseFromString(
      buildTcx(ride.track, ride.laps, ride.stats)!,
      'application/xml',
    );
    expect(doc.getElementsByTagName('Lap')).toHaveLength(1);
    expect(doc.getElementsByTagName('Track')).toHaveLength(2);
    expect(doc.getElementsByTagName('Trackpoint')).toHaveLength(120);
  });

  it('hält eine Lücke für Fahrt, wenn das Rad dabei weitergerollt ist', () => {
    // Das Telefon schlief zwanzig Sekunden, das Rad fuhr weiter.
    const { track } = recording([{ at: 0, seconds: 10, speed: 6 }]);
    const later: TrackPoint = [30_000, 50, 8, null, 180, null, null, null];
    expect(stretches([...track, later])).toEqual([{ from: 0, to: 11 }]);
  });
});
