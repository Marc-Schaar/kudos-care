import { RideStats } from '../core/models';

/** Nach einer Minute Fahrt zählt der eigene Schnitt, davor das aktuelle Tempo (ms). */
const AVERAGE_AFTER_MS = 60_000;
/** Langsamer als das (m/s) steht man eher, dann wäre jede Ankunftszeit geraten. */
const MIN_SPEED = 1.5;

/** Wann man nach dem bisherigen Schnitt am Ziel ist, `null`, solange sich das nicht sagen lässt. */
export function arrivalAt(
  now: number,
  remainingM: number | null | undefined,
  stats: RideStats,
  speed: number | null,
): number | null {
  if (remainingM == null) return null;
  const average =
    stats.movingMs > AVERAGE_AFTER_MS ? stats.distanceM / (stats.movingMs / 1000) : speed;
  return average == null || average < MIN_SPEED ? null : now + (remainingM / average) * 1000;
}
