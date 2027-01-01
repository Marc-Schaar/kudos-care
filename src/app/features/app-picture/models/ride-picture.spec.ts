import { describe, expect, it } from 'vitest';

import { LonLat, PictureRide, ProfilePoint, buildPicture, motifsOf } from './ride-picture';

/** Rund 7 km nach Norden, ab Bonn. */
const ROUTE: LonLat[] = Array.from({ length: 60 }, (_, i) => [7.1, 50.7 + i * 0.001] as const);
const PROFILE: ProfilePoint[] = Array.from({ length: 20 }, (_, i) => [i / 19, 100 + i * 10]);

const ride = (over: Partial<PictureRide> = {}): PictureRide => ({
  title: 'Feierabendrunde',
  day: '2027-06-21',
  distanceKm: 42.26,
  movingS: 6000,
  ascentM: 640,
  avgWatts: 181.4,
  indoor: false,
  startedAt: Date.UTC(2027, 5, 21, 16),
  endedAt: Date.UTC(2027, 5, 21, 18),
  profile: PROFILE,
  highestM: 290,
  route: ROUTE,
  wet: false,
  weather: 'Trocken bei 21 °C',
  bike: { type: 'gravel' },
  ...over,
});

const figures = (over: Partial<PictureRide> = {}) =>
  buildPicture(ride(over)).figures.map(({ value, unit }) => `${value} ${unit}`);

describe('Motive', () => {
  it('beginnt mit Bergen, wenn es welche gab, sonst mit der Strecke', () => {
    expect(motifsOf(ride())).toEqual(['horizon', 'route', 'photo']);
    expect(motifsOf(ride({ ascentM: 90 }))).toEqual(['route', 'horizon', 'photo']);
  });

  it('bietet nur an, wozu die Fahrt etwas hergibt', () => {
    expect(motifsOf(ride({ profile: null }))).toEqual(['route', 'photo']);
    expect(motifsOf(ride({ route: null }))).toEqual(['horizon', 'photo']);
    expect(motifsOf(ride({ profile: null, route: null }))).toEqual(['horizon', 'photo']);
    expect(motifsOf(ride({ indoor: true }))).toEqual(['room', 'photo']);
  });
});

describe('Bild der Fahrt', () => {
  it('nennt höchstens drei Zahlen, in Einheiten und Schreibweise von dem, der teilt', () => {
    expect(figures()).toEqual(['42,3 km', '1:40 h', '640 m']);
    expect(figures({ movingS: 1740 })).toEqual(['42,3 km', '29 min', '640 m']);
  });

  it('nimmt ohne Höhenmeter den Schnitt und auf der Rolle die Watt', () => {
    expect(figures({ ascentM: null })).toEqual(['42,3 km', '1:40 h', '25,4 km/h']);
    expect(figures({ ascentM: 0 })).toEqual(['42,3 km', '1:40 h', '25,4 km/h']);
    expect(figures({ indoor: true })).toEqual(['42,3 km', '1:40 h', '181 W']);
  });

  it('erfindet nichts, was fehlt', () => {
    expect(figures({ distanceKm: null, movingS: null, ascentM: null })).toEqual([]);
    const picture = buildPicture(ride({ highestM: null, day: '', bike: null }));
    expect(picture.summit).toBeNull();
    expect(picture.date).toBe('');
    // Eins muss auf der Straße stehen, also das unauffällige.
    expect(picture.bike).toEqual({ type: 'other' });
  });

  it('nimmt das schönste Licht, das die Fahrt gesehen hat', () => {
    // Sonnenuntergang in Bonn am 21. Juni: kurz vor 20 Uhr UTC.
    const evening = buildPicture(ride({ endedAt: Date.UTC(2027, 5, 21, 21) }));
    expect(evening.sun).toBeCloseTo(-2, 0);
    expect(evening.morning).toBe(false);

    const early = buildPicture(
      ride({ startedAt: Date.UTC(2027, 5, 21, 2), endedAt: Date.UTC(2027, 5, 21, 9) }),
    );
    expect(early.sun).toBeCloseTo(-2, 0);
    expect(early.morning).toBe(true);

    expect(buildPicture(ride({ startedAt: null })).sun).toBeNull();
  });
});
