import type { BikeState } from '../core/bike-check';
import { SunTimes } from '../core/sun';
import { WindReading, compassPoint } from '../core/wind';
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

/** So viele fällige Dinge nennt die Startseite beim Namen; die ganze Liste hat die Werkstatt. */
const NAMED_NEEDS = 2;

const things = (n: number): string => (n === 1 ? 'Eine Sache' : `${n} Dinge`);

/**
 * Der Satz zum Rad. Bewusst kein „fahrbereit“: Luftdruck, Schrauben und Brüche kennt die App
 * nicht, sie weiß nur, was laut Kilometern und Zeit fällig ist.
 */
export function bikeLine(state: BikeState): CheckLine {
  if (state.total === 0) {
    return {
      headline: 'Noch keine Teile',
      detail: ['Trag sie in der Werkstatt ein, dann steht hier, was ansteht.'],
      tone: 'unknown',
    };
  }
  if (state.tracked === 0) {
    return {
      headline: 'Keine Daten',
      detail: ['Für die Teile ist noch keine Lebensdauer hinterlegt.'],
      tone: 'unknown',
    };
  }
  const overdue = state.needs.filter((n) => n.overdue);
  const shown = overdue.length ? overdue : state.needs;
  if (!shown.length) return { headline: 'Nichts fällig', detail: [], tone: 'ok' };

  const named = shown.slice(0, NAMED_NEEDS);
  const more = shown.length - named.length;
  const detail = named.map((n) => (n.remaining ? `${n.title}, ${n.remaining}` : n.title));
  if (more > 0) detail.push(more === 1 ? 'und eine weitere' : `und ${more} weitere`);
  return {
    headline: `${things(shown.length)} ${overdue.length ? 'überfällig' : 'bald fällig'}`,
    detail,
    tone: overdue.length ? 'critical' : 'warn',
  };
}

/** Niederschlag der letzten 15 Minuten in Worten, Stufen wie beim Wetterdienst (2,5 und 10 mm/h). */
export function rainWord(mm: number): string {
  if (mm < 0.1) return 'trocken';
  if (mm < 0.6) return 'leichter Regen';
  return mm < 2.5 ? 'Regen' : 'starker Regen';
}

/** „12°, trocken“, leer wenn der Dienst beides nicht liefert. */
export function weatherHeadline(reading: WindReading): string {
  const parts: string[] = [];
  // „-0°“ vermeiden: gerundet wird erst, dann die Null geglättet.
  if (reading.temperature_c != null) parts.push(`${Math.round(reading.temperature_c) || 0}°`);
  if (reading.precipitation_mm != null) parts.push(rainWord(reading.precipitation_mm));
  return parts.join(', ');
}

const COMPASS_WORD: Record<string, string> = {
  N: 'Norden',
  NO: 'Nordosten',
  O: 'Osten',
  SO: 'Südosten',
  S: 'Süden',
  SW: 'Südwesten',
  W: 'Westen',
  NW: 'Nordwesten',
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
  const speed = Math.round(reading.speed_kmh);
  const gust =
    reading.gusts_kmh != null && reading.gusts_kmh >= STRONG_GUST_KMH
      ? ` Böen bis ${Math.round(reading.gusts_kmh)} km/h.`
      : '';
  if (speed < 6) return `Fast windstill.${gust}`;
  if (speed < NOTICEABLE_KMH) return `Schwacher Wind aus ${from}.${gust}`;
  const wind = `Wind aus ${from}, ${speed} km/h.`;
  if (!points || points.length < 2) {
    return `${wind}${gust} Erst gegen ihn fahren, dann schiebt er dich heim.`;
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
  if (head < total * 0.05) return 'Auf deiner Route kommt er kaum von vorn.';
  const km = (m: number): string => (m / 1000).toFixed(total < 10000 ? 1 : 0).replace('.', ',');
  const when =
    first > second * LOPSIDED
      ? ', vor allem am Anfang'
      : second > first * LOPSIDED
        ? ', vor allem zum Schluss'
        : '';
  return `Auf ${km(head)} von ${km(total)} km kommt er von vorn${when}.`;
}

const MIN_MS = 60_000;
/** Kürzer, und man kommt wahrscheinlich im Dunkeln heim. */
const SHORT_DAYLIGHT_MS = 90 * MIN_MS;

const clock = (date: Date): string =>
  date.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

/** „3 h 12 min“, unter einer Stunde nur die Minuten. */
function duration(ms: number): string {
  const min = Math.floor(ms / MIN_MS);
  const h = Math.floor(min / 60);
  if (!h) return `${min} min`;
  return min % 60 ? `${h} h ${min % 60} min` : `${h} h`;
}

/** Wie lange es noch hell ist. */
export function daylightLine(now: number, sun: SunTimes): { headline: string; detail: string } {
  const rise = sun.sunrise.getTime();
  const set = sun.sunset.getTime();
  if (now < rise) {
    return { headline: 'Noch dunkel', detail: `Sonnenaufgang um ${clock(sun.sunrise)}.` };
  }
  if (now >= set) {
    return { headline: 'Dunkel', detail: `Sonnenuntergang war um ${clock(sun.sunset)}.` };
  }
  const left = set - now;
  const lights = left < SHORT_DAYLIGHT_MS ? ' Nimm Licht mit.' : '';
  return {
    headline: `Noch ${duration(left)} hell`,
    detail: `Sonnenuntergang um ${clock(sun.sunset)}.${lights}`,
  };
}
