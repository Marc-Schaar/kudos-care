import { BikeBrakes, BikeType } from '../../app-maintenance/models/maintenance.models';

export type LatLon = [lat: number, lon: number];
export type LiveState = 'waiting' | 'riding' | 'paused' | 'finished';

interface LiveFacts {
  name: string;
  /** Derselbe Link gilt auch für die nächste Fahrt. */
  every_ride: boolean;
  state: LiveState;
  ride_id: string | null;
  bike: { type: BikeType; brakes: BikeBrakes } | null;
  started_at: string | null;
  paused_since: string | null;
  ended_at: string | null;
  /** Letzte Nachricht vom Lenker. */
  received_at: string | null;
  distance_m: number;
  moving_s: number;
  /** Zu nah am Start, um die Stelle zu zeigen. Dann ist `here` leer. */
  near_start: boolean;
  here: LatLon | null;
  heading: number | null;
  remaining_m: number | null;
  eta: string | null;
  route_id: string;
}

/** Antwort von `GET live/<token>/`: nur, was die Seite noch nicht hat. */
export interface LiveAnswer extends LiveFacts {
  now: string;
  track_from: number;
  track: LatLon[];
  route?: LatLon[];
}

/** Die ganze Fahrt, wie die Seite sie zeigt. */
export interface LiveRide extends LiveFacts {
  track: LatLon[];
  route: LatLon[];
}

export function merge(known: LiveRide | null, answer: LiveAnswer): LiveRide {
  const { now: _now, track_from, track, route, ...facts } = answer;
  const same = known?.ride_id === answer.ride_id;
  return {
    ...facts,
    track: same && track_from ? [...known!.track.slice(0, track_from), ...track] : track,
    route: route ?? known?.route ?? [],
  };
}
