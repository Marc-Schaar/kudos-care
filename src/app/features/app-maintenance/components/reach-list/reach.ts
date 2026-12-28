import { NextRideForecast } from '../../models/maintenance.models';
import { DueItem } from '../../shared/utils/utils';

/** Was auf der gemeinsamen km-Achse steht. Breiten und Positionen in Prozent der Spur. */
export interface ReachRow {
  item: DueItem;
  over: boolean;
  left: number;
  width: number;
  /** Der Balken reicht über die Achse hinaus. */
  broken: boolean;
  /** Die Prognose des Servers: die nächste Fahrt macht das Teil überfällig. */
  failsNextRide: boolean;
}

export interface Reach {
  rows: ReachRow[];
  /** Alles, was nach Tagen fällig wird (oder keine Grenze in km hat). */
  others: DueItem[];
  /** "jetzt" auf der Spur. */
  zero: number;
  /** Die nächste Fahrt auf der Spur, null ohne Prognose. */
  next: number | null;
  nextKm: number | null;
}

/** So weit reicht die Achse mindestens, und höchstens, damit ein Rahmenlager nicht alles staucht. */
const MIN_AXIS_KM = 100;
const MAX_AXIS_KM = 1500;

/** Schlüssel der Posten, die heute noch halten, nach der nächsten Fahrt aber überfällig sind. */
export function failingNextRide(forecast: NextRideForecast | null): Set<string> {
  return new Set(
    (forecast?.items ?? [])
      .filter((entry) => entry.status_then === 'critical' && entry.status_today !== 'critical')
      .map((entry) => `${entry.kind}-${entry.id}`),
  );
}

export function buildReach(items: DueItem[], forecast: NextRideForecast | null): Reach {
  const kmItems = items
    .filter((item) => item.left?.unit === 'km')
    .sort((a, b) => a.left!.value - b.left!.value);
  const others = items.filter((item) => item.left?.unit !== 'km');

  const nextKm = (forecast?.predicted_date && forecast.predicted_km) || null;
  const cap = Math.max(MAX_AXIS_KM, 6 * (nextKm ?? 0));
  const lefts = kmItems.map((item) => item.left!.value);
  const posMax = Math.min(cap, Math.max(MIN_AXIS_KM, 1.3 * (nextKm ?? 0), ...lefts));
  const overMax = Math.min(cap / 2, Math.max(0, ...lefts.map((value) => -value)));
  // Links von "jetzt" nur so viel Platz, wie das Überfällige braucht.
  const zero = overMax > 0 ? Math.min(45, Math.max(18, (overMax / (overMax + posMax)) * 100)) : 2;
  const ahead = 100 - zero;

  const fails = failingNextRide(forecast);

  const rows = kmItems.map((item): ReachRow => {
    const value = item.left!.value;
    const over = value < 0;
    const width = over ? Math.min(-value / overMax, 1) * zero : Math.min(value / posMax, 1) * ahead;
    return {
      item,
      over,
      left: over ? zero - width : zero,
      width,
      broken: over ? -value > overMax : value > posMax,
      failsNextRide: fails.has(item.key),
    };
  });

  return {
    rows,
    others,
    zero,
    next: nextKm ? zero + Math.min(nextKm / posMax, 1) * ahead : null,
    nextKm,
  };
}
