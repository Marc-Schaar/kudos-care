import { anchorFor, Point } from '../../app-maintenance/shared/utils/blueprint';
import { worstStatus } from '../../app-maintenance/shared/utils/utils';
import { BikeType, WarnStatus } from '../../app-maintenance/models/maintenance.models';
import { PassPlace, PassSheet } from '../models/pass.models';

/**
 * Die Zeichnung des Rad-Passes: das Rad steht oben auf dem heutigen Tag, und von jeder Stelle läuft
 * eine Spur nach unten in die Zeit. Nach unten ist früher. Gerechnet wird in Anteilen von 0 (heute)
 * bis 1 (der erste Tag), die Maße in Pixeln macht `life-drawing`.
 */

const DAY_MS = 86_400_000;
/** Kürzer lohnt sich keine Zeitachse: dann steht alles auf derselben Linie. */
const MIN_DAYS = 14;

/** Kalendertag als Zahl, unabhängig von der Zeitzone des Lesers. */
export const dayNumber = (date: string): number => Math.round(Date.parse(date) / DAY_MS);
const monthOf = (day: number): string => new Date(day * DAY_MS).toISOString().slice(0, 7);

export interface NumberedPlace extends PassPlace {
  /** Positionsnummer wie auf einer Stückliste: dieselbe an der Zeichnung und in der Liste. */
  number: number;
  /** Wo es im 400 × 200-Bild sitzt, null ohne festen Ort oder im Keller. */
  anchor: Point | null;
}

/**
 * Auf dem Oberrohr, in der Mitte. Am Steuerrohr läge der Rahmen auf derselben Linie wie das Cockpit.
 * Die Höhe ist an den Radbildern gemessen.
 */
const frameAnchor = (type: BikeType): Point => ({ x: 204, y: FRAME_TUBE[type] ?? 51 });
const FRAME_TUBE: Partial<Record<BikeType, number>> = {
  mtb: 56,
  ebike_road: 53,
  ebike_mtb: 59,
  city: 80,
  ebike_city: 107,
};

/**
 * Von links nach rechts gezählt, so wie die Spuren unter dem Rad liegen. Ohne festen Ort am Ende,
 * was im Keller liegt ganz zum Schluss.
 */
export function numberPlaces(sheet: PassSheet): NumberedPlace[] {
  const anchorOf = (place: PassPlace): Point | null => {
    if (place.in_cellar) return null;
    if (place.category === 'frame') return frameAnchor(sheet.bike_type);
    return anchorFor(place.category, place.position, sheet.bike_type, sheet.brakes);
  };
  const rank = (place: { in_cellar: boolean; anchor: Point | null }): number =>
    place.in_cellar ? 2000 : (place.anchor?.x ?? 1000);
  return sheet.places
    .map((place) => ({ ...place, anchor: anchorOf(place) }))
    .sort((a, b) => rank(a) - rank(b))
    .map((place, index) => ({ ...place, number: index + 1 }));
}

/** Ein Teil, solange es am Rad war. */
export interface Bar {
  top: number;
  height: number;
  name: string;
  product: string;
  km: number | null;
  start: string;
  end: string | null;
}

/** Ein Strich auf der Spur: geprüft oder gepflegt. */
export interface Mark {
  at: number;
  /** Später nachgetragen. */
  late: boolean;
}

export interface Thread {
  key: string;
  /** `quiet`: alles, was seit dem ersten Tag unverändert ist, zusammen auf einer dünnen Linie. */
  kind: 'part' | 'quiet' | 'care';
  name: string;
  status: WarnStatus;
  bars: Bar[];
  marks: Mark[];
}

export interface Lane {
  place: NumberedPlace;
  /** Anteile der Breite. */
  left: number;
  width: number;
  threads: Thread[];
}

export interface Timeline {
  lanes: Lane[];
  days: number;
  months: number;
  years: { at: number; label: string }[];
  /** Monatsgrenzen für die Teilung am Rand. */
  ticks: number[];
  /** Welcher Monat liegt an dieser Stelle? `2026-08`. */
  monthAt: (share: number) => string;
}

/** Platz neben den Spuren einer Stelle, in Spurbreiten. */
const LANE_PADDING = 1.1;
/** So breit ist auch eine Stelle mit einem einzigen Teil, sonst passt ihr Name nicht darüber. */
const MIN_LANE = 2 + LANE_PADDING;

/** Null, wenn es noch keine Zeit zu zeigen gibt. */
export function buildTimeline(sheet: PassSheet, places = numberPlaces(sheet)): Timeline | null {
  const today = dayNumber(sheet.as_of);
  const first = Math.min(dayNumber(sheet.since), today);
  const days = today - first;
  if (days < MIN_DAYS) return null;

  const share = (date: string): number =>
    Math.min(1, Math.max(0, (today - dayNumber(date)) / days));

  const shown = places
    .filter((place) => !place.in_cellar)
    .map((place) => ({ place, threads: threadsOf(place, share) }))
    .filter(({ threads }) => threads.length > 0);
  const widthOf = (threads: Thread[]) => Math.max(MIN_LANE, threads.length + LANE_PADDING);
  const total = shown.reduce((sum, { threads }) => sum + widthOf(threads), 0);
  let left = 0;
  const lanes = shown.map(({ place, threads }): Lane => {
    const width = widthOf(threads) / total;
    const lane = { place, left, width, threads };
    left += width;
    return lane;
  });

  return {
    lanes,
    days,
    months: days / 30.44,
    ...calendar(first, today),
    monthAt: (at) => monthOf(Math.round(today - Math.min(1, Math.max(0, at)) * days)),
  };
}

function threadsOf(place: PassPlace, share: (date: string) => number): Thread[] {
  const threads: Thread[] = [];
  const quiet = [];
  for (const part of place.parts) {
    if (!part.segments.length) continue;
    const bars = part.segments.map((segment): Bar => {
      const top = segment.end ? share(segment.end) : 0;
      return {
        top,
        height: share(segment.start) - top,
        name: part.name,
        product: segment.product,
        km: segment.km,
        start: segment.start,
        end: segment.end,
      };
    });
    if (part.segments.length === 1 && !part.checks.length && !part.segments[0].end) {
      quiet.push({ part, bar: bars[0] });
      continue;
    }
    threads.push({
      key: part.key,
      kind: 'part',
      name: part.name,
      status: part.mounted?.status ?? 'unknown',
      bars,
      marks: part.checks.map((check) => ({
        at: share(check.date),
        late: check.on_time === false,
      })),
    });
  }

  const done = place.care.flatMap((care) => care.done);
  if (done.length) {
    threads.push({
      key: `${place.key}-care`,
      kind: 'care',
      name: place.care.map((care) => shortCare(care.name)).join(', '),
      status: worstStatus(place.care.map((care) => care.status)),
      bars: [],
      marks: done.map((log) => ({ at: share(log.date), late: log.on_time === false })),
    });
  }
  if (quiet.length) {
    const top = Math.min(...quiet.map(({ bar }) => bar.top));
    const bottom = Math.max(...quiet.map(({ bar }) => bar.top + bar.height));
    threads.push({
      key: `${place.key}-quiet`,
      kind: 'quiet',
      name: quiet.map(({ part }) => part.name).join(', '),
      status: worstStatus(quiet.map(({ part }) => part.mounted?.status ?? 'unknown')),
      bars: [{ ...quiet[0].bar, top, height: bottom - top }],
      marks: [],
    });
  }
  return threads;
}

/** „Kettenwachs (Tropf-/Flüssigwachs) auffrischen“ → „Kettenwachs auffrischen“. */
export const shortCare = (name: string): string => name.replace(/\s*\([^)]*\)/g, '');

function calendar(first: number, today: number): Pick<Timeline, 'years' | 'ticks'> {
  const years: Timeline['years'] = [];
  const ticks: number[] = [];
  const end = new Date(today * DAY_MS);
  let year = end.getUTCFullYear();
  let month = end.getUTCMonth();
  for (;;) {
    const day = Date.UTC(year, month, 1) / DAY_MS;
    if (day < first) break;
    const at = (today - day) / (today - first);
    ticks.push(at);
    if (month === 0) years.push({ at, label: String(year) });
    month -= 1;
    if (month < 0) {
      month = 11;
      year -= 1;
    }
  }
  return { years, ticks };
}
