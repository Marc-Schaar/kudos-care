import { measure } from '../../../shared/units/units';
import { clamp } from '../core/format';
import { RoutePoint } from './nav-models';

/** Höhen entlang der Route in gleichen Abständen, geglättet. */
export interface Elevation {
  lengthM: number;
  /** Abstand zweier Werte in Metern. */
  stepM: number;
  samples: number[];
}

export interface Climb {
  /** Der wievielte auf der Route, ab 1. */
  number: number;
  startM: number;
  endM: number;
  /** Höhenunterschied vom Fuß bis oben. */
  gainM: number;
  /** Mittlere Steigung in Prozent. */
  grade: number;
}

/** Ein Stück des Anstiegs mit seiner Steigung, Strecke ab dem Fuß gerechnet. */
export interface ClimbSegment {
  fromM: number;
  toM: number;
  grade: number;
}

export interface Terrain {
  elevation: Elevation;
  climbs: Climb[];
  /** Höhenmeter bergauf auf der ganzen Route. */
  ascentM: number;
}

const STEP_M = 50;
/** Höhen kommen aus Geländemodellen und springen: über so viele Werte davor und dahinter mitteln. */
const SMOOTH = 2;
/** Fehlt mehr, ist die Höhe nur geraten, dann lieber nichts zeigen. */
const MIN_COVERAGE = 0.9;
/** Was flacher ist, tritt sich wie Ebene und gehört nicht zum Anstieg (Höhe je Meter Strecke). */
const FLAT = 0.02;
/** Ein Anstieg ist erst einer ab so viel Länge, Höhe und Steigung. */
const MIN_LENGTH_M = 300;
const MIN_GAIN_M = 25;
const MIN_GRADE = 3;
/** Kleine Senken zerlegen einen Anstieg nicht: je höher er schon ist, desto mehr ist klein. */
const DIP_MIN_M = 10;
const DIP_MAX_M = 30;
const DIP_SHARE = 0.1;
/** Höhenmeter zählen erst, wenn es so weit wieder in die andere Richtung ging. */
const ASCENT_NOISE_M = 5;
/** So viele Stücke passen in die Zeichnung, damit die Prozentzahlen lesbar bleiben. */
const MAX_SEGMENTS = 7;
const SEGMENT_LENGTHS = [100, 200, 250, 500, 1000, 2000, 2500, 5000];

/** `null` ohne brauchbare Höhen (OSRM liefert keine, manche GPX-Dateien auch nicht). */
export function routeElevation(points: readonly RoutePoint[]): Elevation | null {
  const known = points.filter((p): p is RoutePoint & { ele: number } => p.ele != null);
  if (points.length < 2 || known.length < points.length * MIN_COVERAGE) return null;
  // Überall derselbe Wert heißt: das Programm hatte keine Höhen und hat 0 hingeschrieben.
  if (known.every((p) => p.ele === known[0].ele)) return null;

  const lengthM = points[points.length - 1].dist;
  const steps = Math.max(1, Math.round(lengthM / STEP_M));
  const stepM = lengthM / steps;
  const raw: number[] = [];
  let i = 0;
  for (let s = 0; s <= steps; s++) {
    const at = s * stepM;
    while (i < known.length - 2 && known[i + 1].dist < at) i++;
    const a = known[i];
    const b = known[Math.min(i + 1, known.length - 1)];
    const f = b.dist > a.dist ? clamp((at - a.dist) / (b.dist - a.dist), 0, 1) : 0;
    raw.push(a.ele + (b.ele - a.ele) * f);
  }
  const samples = raw.map((_, s) => {
    const near = raw.slice(Math.max(0, s - SMOOTH), s + SMOOTH + 1);
    return near.reduce((sum, v) => sum + v, 0) / near.length;
  });
  return { lengthM, stepM, samples };
}

/** Höhe an einer Stelle der Route. */
export function elevationAt(e: Elevation, distM: number): number {
  const x = clamp(distM / e.stepM, 0, e.samples.length - 1);
  const i = Math.min(Math.floor(x), e.samples.length - 2);
  return e.samples[i] + (e.samples[i + 1] - e.samples[i]) * (x - i);
}

/** Steigung in Prozent zwischen zwei Stellen. */
export function gradeBetween(e: Elevation, fromM: number, toM: number): number {
  return toM > fromM ? ((elevationAt(e, toM) - elevationAt(e, fromM)) / (toM - fromM)) * 100 : 0;
}

/**
 * Sucht die Anstiege. Gerechnet wird mit der Höhe abzüglich 2 % der Strecke: darin fällt alles
 * Flache, und ein Anstieg ist schlicht der Weg von einem Tal zum nächsten Gipfel. Er endet, sobald
 * es danach deutlich abwärts oder lange flach weitergeht.
 */
export function findClimbs(e: Elevation): Climb[] {
  const climbs: Climb[] = [];
  const above = e.samples.map((v, i) => v - i * e.stepM * FLAT);
  let low = 0;
  let high = 0;

  const close = (): void => {
    const startM = low * e.stepM;
    const endM = high * e.stepM;
    const gainM = e.samples[high] - e.samples[low];
    const grade = gradeBetween(e, startM, endM);
    if (endM - startM >= MIN_LENGTH_M && gainM >= MIN_GAIN_M && grade >= MIN_GRADE)
      climbs.push({ number: climbs.length + 1, startM, endM, gainM, grade });
  };

  for (let i = 1; i < above.length; i++) {
    if (above[i] > above[high]) high = i;
    const dip = clamp((above[high] - above[low]) * DIP_SHARE, DIP_MIN_M, DIP_MAX_M);
    if (above[i] < above[low] || above[high] - above[i] > dip) {
      close();
      low = i;
      high = i;
    }
  }
  close();
  return climbs;
}

/** Höhenmeter bergauf, ohne das Zittern der Höhendaten mitzuzählen. */
export function totalAscent(e: Elevation): number {
  let sum = 0;
  let low = e.samples[0];
  let high = low;
  const take = (): void => {
    if (high - low > ASCENT_NOISE_M) sum += high - low;
  };
  for (const v of e.samples) {
    if (v > high) high = v;
    if (high - v > ASCENT_NOISE_M || v < low) {
      take();
      low = v;
      high = v;
    }
  }
  take();
  return sum;
}

/** Weniger Stützstellen zum Zeichnen: auf dem Telefon sind mehr nicht zu sehen. */
export function thinOut(samples: readonly number[], max: number): number[] {
  if (samples.length <= max) return [...samples];
  const step = (samples.length - 1) / (max - 1);
  return Array.from({ length: max }, (_, i) => samples[Math.round(i * step)]);
}

/** Alles, was die Höhe über eine Route sagt; `null` ohne Höhen. */
export function routeTerrain(points: readonly RoutePoint[]): Terrain | null {
  const elevation = routeElevation(points);
  if (!elevation) return null;
  return { elevation, climbs: findClimbs(elevation), ascentM: totalAscent(elevation) };
}

/** Teilt einen Anstieg in gleich lange, runde Stücke. Ein kurzer Rest geht im letzten auf. */
export function climbSegments(e: Elevation, climb: Climb): ClimbSegment[] {
  const length = climb.endM - climb.startM;
  const size =
    SEGMENT_LENGTHS.find((s) => length / s <= MAX_SEGMENTS) ??
    SEGMENT_LENGTHS[SEGMENT_LENGTHS.length - 1];
  const count = Math.max(1, Math.round(length / size));
  return Array.from({ length: count }, (_, i) => {
    const fromM = i * size;
    const toM = i === count - 1 ? length : (i + 1) * size;
    return { fromM, toM, grade: gradeBetween(e, climb.startM + fromM, climb.startM + toM) };
  });
}

/** „42 km, 480 m hoch, 3 Anstiege“, ohne Höhen nur, was man weiß. */
export function terrainWords(terrain: Terrain | null): string[] {
  if (!terrain) return [];
  const words = [$localize`${measure(terrain.ascentM, 'height')}:ascentM: hoch`];
  const n = terrain.climbs.length;
  if (n) words.push(n === 1 ? $localize`1 Anstieg` : $localize`${n}:n: Anstiege`);
  return words;
}
