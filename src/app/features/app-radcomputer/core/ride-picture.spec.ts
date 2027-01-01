import { describe, expect, it } from 'vitest';

import { RideStats, TrackPoint } from './models';
import { pictureOfRecording } from './ride-picture';
import { KudosBike } from './strava';

const START = new Date(2027, 4, 10, 7, 30).getTime();
const STATS: RideStats = {
  startedAt: START,
  movingMs: 3_600_000,
  distanceM: 24_000,
  ascentM: 410,
  pwrSum: 36_000,
  pwrN: 200,
  pwrMax: 600,
};
/** 2000 Sekunden bergauf, mit einer Pause oben und einem Ausreißer der GPS-Höhe. */
const TRACK: TrackPoint[] = Array.from({ length: 2000 }, (_, i) => {
  const at = Math.min(i, 1500);
  const alt = i === 700 ? 2000 : 100 + at * 0.2;
  return [START + i * 1000, 50.7 + at * 1e-4, 7.1, alt, at * 16, null, null, 180];
});
const BIKE = { id: 1, name: 'Grizl', bike_type: 'gravel' } as KudosBike;

const picture = (track = TRACK, indoor = false, bike: KudosBike | null = BIKE) =>
  pictureOfRecording({ track, stats: STATS, indoor }, 'Morgenfahrt', bike, 'MountainBikeRide');

describe('Bild aus der Aufzeichnung', () => {
  it('kommt ohne Server auf dieselben Angaben', () => {
    expect(picture()).toMatchObject({
      title: 'Morgenfahrt',
      day: '2027-05-10',
      distanceKm: 24,
      movingS: 3600,
      ascentM: 410,
      avgWatts: 180,
      startedAt: START,
      endedAt: START + 1_999_000,
      bike: { type: 'gravel' },
      weather: '',
    });
  });

  it('trägt die Höhe über die Strecke auf, nicht über die Zeit', () => {
    const profile = picture().profile!;
    expect(profile.length).toBeLessThanOrEqual(360);
    expect(profile[0][0]).toBe(0);
    expect(profile.at(-1)![0]).toBe(1);
    // Auf halber Strecke halb oben, obwohl die Pause ein Viertel der Zeit ausmacht.
    expect(profile[90][1]).toBeCloseTo(175, -1);
  });

  it('nimmt einen einzelnen Ausreißer nicht für den Gipfel', () => {
    expect(picture().highestM).toBeCloseTo(400, 0);
  });

  it('dünnt die Strecke aus und behält ihr Ende', () => {
    const route = picture().route!;
    expect(route.length).toBeLessThanOrEqual(602);
    expect(route.at(-1)).toEqual([7.1, TRACK.at(-1)![1]]);
  });

  it('hat drinnen weder Berge noch Strecke', () => {
    expect(picture(TRACK, true)).toMatchObject({ profile: null, route: null, ascentM: null });
  });

  it('kommt ohne GPS und ohne Rad zurecht', () => {
    const blind = TRACK.map(
      ([t, , , , dist]): TrackPoint => [t, null, null, null, dist, null, null, null],
    );
    expect(picture(blind, false, null)).toMatchObject({
      profile: null,
      highestM: null,
      route: null,
      bike: { type: 'mtb' },
    });
  });
});
