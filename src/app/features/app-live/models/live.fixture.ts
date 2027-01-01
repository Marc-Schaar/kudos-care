import { LiveAnswer, LiveRide } from './live.models';

export const NOW = Date.parse('2027-05-10T17:00:00+02:00');

/** Nur für Tests: eine Fahrt, die gerade läuft. */
export function rideOf(change: Partial<LiveRide> = {}): LiveRide {
  return {
    name: 'Jo',
    every_ride: false,
    state: 'riding',
    ride_id: 'fahrt-1',
    bike: { type: 'gravel', brakes: { front: 'disc', rear: 'disc' } },
    started_at: new Date(NOW - 50 * 60_000).toISOString(),
    paused_since: null,
    ended_at: null,
    received_at: new Date(NOW - 10_000).toISOString(),
    distance_m: 18_240,
    moving_s: 2_700,
    near_start: false,
    here: [47.33, 8.57],
    heading: 150,
    remaining_m: 6_080,
    eta: new Date(NOW + 20 * 60_000).toISOString(),
    route_id: 'r1',
    track: [
      [47.36, 8.54],
      [47.34, 8.56],
    ],
    route: [
      [47.36, 8.54],
      [47.33, 8.57],
      [47.27, 8.64],
    ],
    ...change,
  };
}

export function answerOf(change: Partial<LiveAnswer> = {}): LiveAnswer {
  return { ...rideOf(), now: new Date(NOW).toISOString(), track_from: 0, ...change };
}
