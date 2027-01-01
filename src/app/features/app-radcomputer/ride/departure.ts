import { clockTime } from '../../../core/i18n/day-pipe';
import { compassPoint } from '../../../shared/units/compass';

import { figure, measure } from '../../../shared/units/units';
import type { BikeState } from '../core/bike-check';
import { SunTimes } from '../core/sun';
import { WindReading } from '../core/wind';
import { RoutePoint } from '../nav/nav-models';
import { routeWindRuns } from '../nav/route-wind';

/**
 * Die Sätze der Startseite (`start-check`): was am Rad ansteht, wie Wetter und Licht sind. Reine
 * Funktionen, damit sie sich ohne Bildschirm prüfen lassen. Sie formulieren nur; ob etwas fällig
 * ist, hat der Server gerechnet.
 */

export type CheckTone = 'critical' | 'warn' | 'ok' | 'unknown';

export interface CheckLine {
  headline: string;
  detail: string[];
  tone: CheckTone;
}

/** So viele fällige Dinge nennt die Startseite beim Namen, die eiligsten zuerst; alle stehen in der Werkstatt. */
const NAMED_NEEDS = 2;

const things = (n: number): string => (n === 1 ? $localize`Eine Sache` : $localize`${n}:n: Dinge`);

/**
 * Der Satz zum Rad. Bewusst kein „fahrbereit“: Luftdruck, Schrauben und Brüche kennt die App
 * nicht, sie weiß nur, was laut Kilometern und Zeit fällig ist.
 */
export function bikeLine(state: BikeState): CheckLine {
  if (state.total === 0) {
    return {
      headline: $localize`Noch keine Teile`,
      detail: [$localize`Trag sie in der Werkstatt ein, dann steht hier, was ansteht.`],
      tone: 'unknown',
    };
  }
  if (state.tracked === 0) {
    return {
      headline: $localize`Keine Daten`,
      detail: [$localize`Für die Teile ist noch keine Lebensdauer hinterlegt.`],
      tone: 'unknown',
    };
  }
  const overdue = state.needs.filter((n) => n.overdue);
  const shown = overdue.length ? overdue : state.needs;
  if (!shown.length) return { headline: $localize`Nichts fällig`, detail: [], tone: 'ok' };

  // Wie viele es sind, sagt schon die Überschrift.
  const detail = shown
    .slice(0, NAMED_NEEDS)
    .map((n) => (n.remaining ? `${n.title}, ${n.remaining}` : n.title));
  return {
    headline: overdue.length
      ? $localize`${things(shown.length)}:shownCount: überfällig`
      : $localize`${things(shown.length)}:shownCount: bald fällig`,
    detail,
    tone: overdue.length ? 'critical' : 'warn',
  };
}

/** Niederschlag der letzten 15 Minuten in Worten, Stufen wie beim Wetterdienst (2,5 und 10 mm/h). */
export function rainWord(mm: number): string {
  if (mm < 0.1) return $localize`trocken`;
  if (mm < 0.6) return $localize`leichter Regen`;
  return mm < 2.5 ? $localize`Regen` : $localize`starker Regen`;
}

/** „12°, trocken“, leer wenn der Dienst beides nicht liefert. */
export function weatherHeadline(reading: WindReading): string {
  const parts: string[] = [];
  if (reading.temperature_c != null) parts.push(`${figure(reading.temperature_c, 'temperature')}°`);
  if (reading.precipitation_mm != null) parts.push(rainWord(reading.precipitation_mm));
  return parts.join(', ');
}

const COMPASS_WORD: Record<string, string> = {
  N: $localize`Norden`,
  NO: $localize`Nordosten`,
  O: $localize`Osten`,
  SO: $localize`Südosten`,
  S: $localize`Süden`,
  SW: $localize`Südwesten`,
  W: $localize`Westen`,
  NW: $localize`Nordwesten`,
};

/** Darunter merkt man die Richtung kaum: kein Rat, nur die Feststellung. */
const NOTICEABLE_KMH = 12;
/** Ab hier rüttelt es am Lenker, dann gehört die Böe dazu. */
const STRONG_GUST_KMH = 45;
/** So viel mehr Gegenwind in einer Hälfte, dass man es dazusagt. */
const LOPSIDED = 2;

/**
 * Was der Wind für diese Fahrt heißt. Mit Route: wie viel davon gegen den Wind geht und wann. Ohne
 * Route der alte Rat, erst dagegen und dann mit ihm nach Hause.
 */
export function windSentence(reading: WindReading, points: RoutePoint[] | null): string {
  const from = COMPASS_WORD[compassPoint(reading.direction_deg)];
  const kmh = Math.round(reading.speed_kmh);
  const gust =
    reading.gusts_kmh != null && reading.gusts_kmh >= STRONG_GUST_KMH
      ? $localize` Böen bis ${measure(reading.gusts_kmh, 'speed')}:gusts_kmh:.`
      : '';
  if (kmh < 6) return $localize`Fast windstill.${gust}:gust:`;
  if (kmh < NOTICEABLE_KMH) return $localize`Schwacher Wind aus ${from}:from:.${gust}:gust:`;
  const wind = $localize`Wind aus ${from}:from:, ${measure(kmh, 'speed')}:kmh:.`;
  if (!points || points.length < 2) {
    return $localize`${wind}:wind:${gust}:gust: Erst gegen ihn fahren, dann schiebt er dich heim.`;
  }
  return `${wind}${gust} ${headwindSentence(points, reading)}`;
}

/** „Auf 9 von 42 km kommt er von vorn, vor allem am Anfang.“ */
function headwindSentence(points: RoutePoint[], reading: WindReading): string {
  const total = points[points.length - 1].dist;
  const half = total / 2;
  let first = 0;
  let second = 0;
  for (const run of routeWindRuns(points, reading.direction_deg, reading.speed_kmh)) {
    if (run.kind !== 'head') continue;
    const a = points[run.from].dist;
    const b = points[run.to].dist;
    first += Math.max(0, Math.min(b, half) - a);
    second += Math.max(0, b - Math.max(a, half));
  }
  const head = first + second;
  if (head < total * 0.05) return $localize`Auf deiner Route kommt er kaum von vorn.`;
  const digits = total < 10000 ? 1 : 0;
  const part = figure(head / 1000, 'distance', digits, digits);
  const whole = measure(total / 1000, 'distance', digits, digits);
  if (first > second * LOPSIDED) {
    return $localize`Auf ${part}:part: von ${whole}:whole: kommt er von vorn, vor allem am Anfang.`;
  }
  if (second > first * LOPSIDED) {
    return $localize`Auf ${part}:part: von ${whole}:whole: kommt er von vorn, vor allem zum Schluss.`;
  }
  return $localize`Auf ${part}:part: von ${whole}:whole: kommt er von vorn.`;
}

const MIN_MS = 60_000;
/** Kürzer, und man kommt wahrscheinlich im Dunkeln heim. */
const SHORT_DAYLIGHT_MS = 90 * MIN_MS;

/** „3 h 12 min“, unter einer Stunde nur die Minuten. */
function duration(ms: number): string {
  const min = Math.floor(ms / MIN_MS);
  const h = Math.floor(min / 60);
  if (!h) return $localize`${min}:min: min`;
  return min % 60 ? $localize`${h}:h: h ${min % 60}:min: min` : `${h} h`;
}

/** Wie lange es noch hell ist. */
export function daylightLine(now: number, sun: SunTimes): { headline: string; detail: string } {
  const rise = sun.sunrise.getTime();
  const set = sun.sunset.getTime();
  if (now < rise) {
    return {
      headline: $localize`Noch dunkel`,
      detail: $localize`Sonnenaufgang um ${clockTime(sun.sunrise)}:sunrise:.`,
    };
  }
  if (now >= set) {
    return {
      headline: $localize`Dunkel`,
      detail: $localize`Sonnenuntergang war um ${clockTime(sun.sunset)}:sunset:.`,
    };
  }
  const left = set - now;
  const lights = left < SHORT_DAYLIGHT_MS ? $localize` Nimm Licht mit.` : '';
  return {
    headline: $localize`Noch ${duration(left)}:left: hell`,
    detail: $localize`Sonnenuntergang um ${clockTime(sun.sunset)}:sunset:.${lights}:lights:`,
  };
}
