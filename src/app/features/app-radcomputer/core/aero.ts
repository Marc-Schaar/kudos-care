import { Injectable, computed, effect, inject, signal } from '@angular/core';

import { StravaService } from '../../../shared/services/strava-service/strava-service';
import { AudioFeedback } from './audio-feedback';
import { angleDiff, bearing, haversine } from './geo';
import { AeroPosition, AeroPositionKey, TrackPoint } from './models';
import { RideBike } from './ride-bike';
import { RideRecorder } from './ride-recorder';
import { SettingsStore } from './settings-store';
import { Wind } from './wind';

/**
 * Aerodynamik live am Lenker. **Kopie** der Formel und Konstanten aus
 * `kudos_care_backend/app_dashboard/api/aero.py` — Änderungen dort nachziehen; beide Tests
 * rechnen dasselbe Beispiel (250 W, 36 km/h -> CdA 0,3513).
 *
 * Live gibt es keinen absoluten CdA, nur den Vergleich mit der Grundposition: Der Fehler
 * des Modellwinds ist über eine Stunde ein fester Vektor und kürzt sich heraus, **wenn**
 * beide Positionen in derselben Richtung gefahren werden. Deshalb merkt sich der
 * Radcomputer die Grundposition je 45°-Sektor. Fehlt sie in der aktuellen Richtung und
 * lässt sich der Windfehler noch nicht schätzen, bleibt der Balken aus, statt gegen die
 * Gegenrichtung zu vergleichen (dort läge er um den doppelten Windfehler daneben).
 */

export const ETA = 0.975;
export const G = 9.80665;
export const R_AIR = 287.05;
export const WIND_HEIGHT_FACTOR = 0.7;

export const WINDOW_S = 20;
export const MIN_WINDOW_S = 15;
export const MAX_GAP_S = 5;
export const SETTLE_S = 10;
export const EDGE_S = 5;

export const MIN_SPEED = 22 / 3.6;
export const MIN_POWER = 100;
export const MAX_GRADE = 0.02;
export const MAX_ACCEL = 0.15;
export const MAX_TURN_DEG = 20;
export const MIN_STRAIGHTNESS = 0.9;
export const COAST_WATTS = 30;
export const MAX_COAST_SHARE = 0.15;

export const SECTOR_DEG = 45;
export const REF_MAX_AGE_S = 1800;
export const MIN_REF_WINDOWS = 3;
export const MAX_RESULTANT = 0.85;
export const GRID_STEP = 0.25;
export const GRID_LIMIT = 4;

export const DEFAULT_RIDER_KG = 75;
export const DEFAULT_BIKE_KG: Record<string, number> = {
  road: 8.5,
  triathlon: 9,
  gravel: 9.5,
  cx: 9,
  mtb: 13,
  city: 16,
  ebike_road: 12.5,
  ebike_city: 25,
  ebike_mtb: 24,
};
export const DEFAULT_BIKE_KG_OTHER = 12;
export const CRR: Record<string, number> = {
  road: 0.004,
  triathlon: 0.004,
  gravel: 0.006,
  cx: 0.006,
  mtb: 0.009,
  city: 0.007,
  ebike_road: 0.0045,
  ebike_city: 0.007,
  ebike_mtb: 0.009,
};
export const CRR_OTHER = 0.006;

/** Radgewicht (oder Vorgabe je Typ) und Rollwiderstand, wie `bike_mass_and_crr()` im Backend. */
export function bikeMassAndCrr(bike: { bike_type: string; weight_kg?: number | null } | null): {
  massKg: number;
  crr: number;
} {
  const type = bike?.bike_type ?? 'other';
  return {
    massKg: bike?.weight_kg || (DEFAULT_BIKE_KG[type] ?? DEFAULT_BIKE_KG_OTHER),
    crr: CRR[type] ?? CRR_OTHER,
  };
}

export const POSITION_NAMES: Record<AeroPositionKey, string> = {
  hoods: 'Bremsgriffe',
  drops: 'Unterlenker',
  tops: 'Oberlenker',
  aerobars: 'Aufleger',
};
export const POSITION_KEYS = Object.keys(POSITION_NAMES) as AeroPositionKey[];
export const DEFAULT_POSITIONS: AeroPosition[] = [
  { key: 'hoods', name: POSITION_NAMES.hoods },
  { key: 'drops', name: POSITION_NAMES.drops },
];

/** Die Positionen aus den Einstellungen, ohne Doppelte; leer = Vorgabe. */
export function effectivePositions(
  list: readonly AeroPosition[] | null | undefined,
): AeroPosition[] {
  const seen = new Set<string>();
  const own = (list ?? []).filter(
    (p) => POSITION_KEYS.includes(p.key) && !seen.has(p.key) && seen.add(p.key),
  );
  return own.length
    ? own.slice(0, 4).map((p) => ({ key: p.key, name: p.name.trim() || POSITION_NAMES[p.key] }))
    : DEFAULT_POSITIONS;
}

export function airDensity(tempC: number | null, altitudeM: number | null): number {
  const t = (tempC ?? 15) + 273.15;
  const pressure = 101325 * (1 - 2.25577e-5 * (altitudeM ?? 0)) ** 5.25588;
  return pressure / (R_AIR * t);
}

/** `[y, x]` eines Fensters: `y` = Leistung in die Luft, `x` = ½·ρ·v_luft·|v_luft|·v; CdA = y / x. */
export function windowPowerBalance(
  power: number,
  speed: number,
  rho: number,
  massKg: number,
  crr: number,
  climbM = 0,
  durationS = 1,
  speedStart: number = speed,
  speedEnd: number = speed,
  headwind = 0,
): [number, number] {
  const y =
    power * ETA -
    crr * massKg * G * speed -
    (massKg * G * climbM) / durationS -
    (massKg * (speedEnd * speedEnd - speedStart * speedStart)) / (2 * durationS);
  const vAir = speed + headwind;
  return [y, 0.5 * rho * vAir * Math.abs(vAir) * speed];
}

export function sector(headingDeg: number): number {
  return Math.floor((((headingDeg % 360) + 360 + SECTOR_DEG / 2) % 360) / SECTOR_DEG);
}

export interface AeroWindow {
  t0: number;
  t1: number;
  heading: number;
  speed: number;
  headwind: number;
  rho: number;
  y: number;
  x0: number;
  calm: boolean;
}

export interface WindowContext {
  massKg: number;
  crr: number;
  /** Modellwind auf 10 m: km/h und Richtung, aus der er weht. */
  wind: { speedKmh: number; fromDeg: number } | null;
  tempC: number | null;
  /** Letztes Umsitzen (Epoch-ms); Fenster bis `SETTLE_S` danach zählen nicht. */
  lastChangeMs: number | null;
}

const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;

/**
 * Ein Fenster aus Trackpunkten `[t, lat, lon, alt, dist, hr, cad, pwr]`, wie im Backend
 * `_windows()`: Tempo aus der Distanz, Steigung aus der Höhe, Kurs aus Anfang und Ende.
 */
export function evaluateWindow(
  points: readonly TrackPoint[],
  ctx: WindowContext,
): AeroWindow | null {
  const pts = points.filter((p) => p[1] != null && p[2] != null);
  if (pts.length < 3) return null;
  for (let i = 1; i < pts.length; i++)
    if (pts[i][0] - pts[i - 1][0] > MAX_GAP_S * 1000) return null;
  const t0 = pts[0][0];
  const t1 = pts[pts.length - 1][0];
  const duration = (t1 - t0) / 1000;
  if (duration < MIN_WINDOW_S) return null;

  const watts = pts.map((p) => p[7]);
  const known = watts.filter((w): w is number => w != null);
  if (known.length < watts.length * 0.8) return null;
  const alts = pts.map((p) => p[3]).filter((a): a is number => a != null);
  if (!alts.length) return null;

  const span = pts[pts.length - 1][4] - pts[0][4];
  const speed = span / duration;
  if (speed < 3) return null;
  const power = mean(known);
  const k = Math.max(1, Math.min(3, Math.floor(alts.length / 3)));
  const climb = mean(alts.slice(-k)) - mean(alts.slice(0, k));

  const head = pts.findIndex((p) => p[0] >= t0 + EDGE_S * 1000);
  let tail = -1;
  for (let i = pts.length - 1; i >= 0; i--) {
    if (pts[i][0] <= t1 - EDGE_S * 1000) {
      tail = i;
      break;
    }
  }
  let vStart = speed;
  let vEnd = speed;
  if (head > 0 && tail >= 0 && tail < pts.length - 1) {
    vStart = (pts[head][4] - pts[0][4]) / ((pts[head][0] - t0) / 1000);
    vEnd = (pts[pts.length - 1][4] - pts[tail][4]) / ((t1 - pts[tail][0]) / 1000);
  }

  // Oben schon auf Punkte mit Position gefiltert.
  const at = (p: TrackPoint): [number, number] => [p[1]!, p[2]!];
  const [lat0, lon0] = at(pts[0]);
  const [lat1, lon1] = at(pts[pts.length - 1]);
  const [latm, lonm] = at(pts[Math.floor((pts.length - 1) / 2)]);
  const heading = bearing(lat0, lon0, lat1, lon1);
  const turn = Math.abs(
    angleDiff(bearing(lat0, lon0, latm, lonm), bearing(latm, lonm, lat1, lon1)),
  );
  const straight = span ? haversine(lat0, lon0, lat1, lon1) / span : 0;

  const headwind = ctx.wind
    ? (ctx.wind.speedKmh / 3.6) *
      WIND_HEIGHT_FACTOR *
      Math.cos(((ctx.wind.fromDeg - heading) * Math.PI) / 180)
    : 0;
  const rho = airDensity(ctx.tempC, mean(alts));
  const [y, x0] = windowPowerBalance(
    power,
    speed,
    rho,
    ctx.massKg,
    ctx.crr,
    climb,
    duration,
    vStart,
    vEnd,
    headwind,
  );
  const coast = watts.filter((w) => (w ?? 0) < COAST_WATTS).length / watts.length;
  const settled = ctx.lastChangeMs == null || t0 >= ctx.lastChangeMs + SETTLE_S * 1000;
  const calm =
    speed >= MIN_SPEED &&
    power >= MIN_POWER &&
    Math.abs(climb / span) <= MAX_GRADE &&
    Math.abs(vEnd - vStart) / duration <= MAX_ACCEL &&
    turn <= MAX_TURN_DEG &&
    straight >= MIN_STRAIGHTNESS &&
    coast <= MAX_COAST_SHARE &&
    y > 0 &&
    x0 > 0 &&
    settled;
  return { t0, t1, heading, speed, headwind, rho, y, x0, calm };
}

/** Grundposition im selben Sektor, nicht älter als 30 min: Summe y durch Summe x. */
export function referenceCda(
  entries: readonly AeroWindow[],
  headingDeg: number,
  now: number,
): number | null {
  const s = sector(headingDeg);
  const near = entries.filter((e) => sector(e.heading) === s && now - e.t1 <= REF_MAX_AGE_S * 1000);
  if (near.length < MIN_REF_WINDOWS) return null;
  return near.reduce((a, e) => a + e.y, 0) / near.reduce((a, e) => a + e.x0, 0);
}

export interface WindFit {
  a: number;
  b: number;
  cda: number;
}

/**
 * Windfehler aus den Fenstern der Grundposition, wenn sie in mehreren Richtungen gefahren
 * wurde (wie `_fit()` im Backend, nur mit einer Position). Der zusätzliche Gegenwind ist
 * `a·cos φ + b·sin φ`; liegt das Optimum am Gitterrand, ist er nicht bestimmbar.
 */
export function fitWindError(entries: readonly AeroWindow[]): WindFit | null {
  const counts = new Map<number, number>();
  for (const e of entries) counts.set(sector(e.heading), (counts.get(sector(e.heading)) ?? 0) + 1);
  if ([...counts.values()].filter((n) => n >= MIN_REF_WINDOWS).length < 2) return null;
  const phis = entries.map((e) => (e.heading * Math.PI) / 180);
  const c = mean(phis.map(Math.cos));
  const s = mean(phis.map(Math.sin));
  if (Math.hypot(c, s) > MAX_RESULTANT) return null;

  let best: WindFit | null = null;
  let bestSse = Infinity;
  const yy = entries.reduce((acc, e) => acc + e.y * e.y, 0);
  for (let a = -GRID_LIMIT; a <= GRID_LIMIT + 1e-9; a += GRID_STEP) {
    for (let b = -GRID_LIMIT; b <= GRID_LIMIT + 1e-9; b += GRID_STEP) {
      let sxy = 0;
      let sxx = 0;
      entries.forEach((e, i) => {
        const vAir = e.speed + e.headwind + a * Math.cos(phis[i]) + b * Math.sin(phis[i]);
        const x = 0.5 * e.rho * vAir * Math.abs(vAir) * e.speed;
        sxy += x * e.y;
        sxx += x * x;
      });
      if (sxx <= 0) continue;
      const sse = yy - (sxy * sxy) / sxx;
      if (sse < bestSse) {
        bestSse = sse;
        best = { a, b, cda: sxy / sxx };
      }
    }
  }
  if (!best || Math.abs(best.a) >= GRID_LIMIT - 1e-9 || Math.abs(best.b) >= GRID_LIMIT - 1e-9)
    return null;
  return best;
}

/** Wie aerodynamisch die aktuelle Position gegenüber dem Gefitteten ist. */
export function ratioToFit(w: AeroWindow, fit: WindFit): number {
  const phi = (w.heading * Math.PI) / 180;
  const vAir = w.speed + w.headwind + fit.a * Math.cos(phi) + fit.b * Math.sin(phi);
  const x = 0.5 * w.rho * vAir * Math.abs(vAir) * w.speed;
  return w.y / (fit.cda * x);
}

/**
 * `off`: kein Leistungsmesser, keine Fahrt oder kein Pro. `base`: man fährt die Grundposition (der
 * Radcomputer sammelt dabei Bezugswerte). `no-ref`: andere Position, aber in dieser
 * Richtung noch keine Grundposition. `settling`: gerade umgesessen, gebremst, Kurve.
 * `ok`: `pct` ist die Abweichung zur Grundposition.
 */
export type AeroState = 'off' | 'base' | 'no-ref' | 'settling' | 'ok';

/** Glättung der Anzeige je Sekunde: die GPS-Höhe rauscht. */
const SMOOTHING = 0.2;
const FIT_EVERY_MS = 30_000;

@Injectable({ providedIn: 'root' })
export class AeroLive {
  private readonly ride = inject(RideRecorder);
  private readonly settings = inject(SettingsStore);
  private readonly wind = inject(Wind);
  private readonly kudos = inject(StravaService);
  private readonly audio = inject(AudioFeedback);
  private readonly rideBike = inject(RideBike);

  readonly positions = computed(() => effectivePositions(this.settings.value().aeroPositions));
  readonly base = computed(() => this.positions()[0]);
  /** Position der Fahrt; vor dem ersten Umsitzen die Grundposition. */
  readonly current = computed<AeroPosition>(() => {
    const mark = this.ride.currentPosition();
    return mark ? { key: mark.key, name: mark.name } : this.base();
  });
  /**
   * Vergleich und Positionstest gehören zu Kudos Pro. Gesperrt nur bei einem klaren Nein: offline
   * ist der Stand unbekannt, und mitten in der Fahrt soll nichts verschwinden. Umsitzen geht immer.
   */
  readonly locked = computed(() => this.kudos.user()?.pro === false);
  readonly state = signal<AeroState>('off');
  /** Abweichung in Prozent, negativ = aerodynamischer als die Grundposition. */
  readonly pct = signal<number | null>(null);

  private readonly bike = computed(() => bikeMassAndCrr(this.rideBike.current()));
  private readonly massKg = computed(
    () => (this.kudos.user()?.rider_weight_kg ?? DEFAULT_RIDER_KG) + this.bike().massKg,
  );
  private readonly crr = computed(() => this.bike().crr);

  private entries: AeroWindow[] = [];
  private lastEntryEnd = 0;
  private fit: WindFit | null = null;
  private fitAt = 0;
  private announced = false;
  private calmTicks = 0;

  constructor() {
    this.ride.onRideTick((_dt, counting) => {
      if (counting) this.tick(Date.now());
    });
    // Neue Position: Anzeige von vorn, eine neue Ansage.
    effect(() => {
      this.ride.currentPosition();
      this.pct.set(null);
      this.announced = false;
      this.calmTicks = 0;
    });
    effect(() => {
      if (this.ride.status() === 'idle') this.clear();
    });
    // Anderes Rad oder Gewicht: die alten Bezugswerte sind mit falscher Masse gerechnet.
    effect(() => {
      this.massKg();
      this.crr();
      this.clear();
    });
  }

  /** Umsitzen; mit nur zwei Positionen wechselt ein Tipp, sonst wählt man. */
  choose(position: AeroPosition): void {
    this.ride.setPosition(position);
  }

  next(): void {
    const list = this.positions();
    const i = list.findIndex((p) => p.key === this.current().key);
    this.choose(list[(i + 1) % list.length]);
  }

  private clear(): void {
    this.entries = [];
    this.lastEntryEnd = 0;
    this.fit = null;
    this.state.set('off');
    this.pct.set(null);
  }

  private context(): WindowContext {
    const reading = this.wind.current();
    return {
      massKg: this.massKg(),
      crr: this.crr(),
      wind: reading ? { speedKmh: reading.speed_kmh, fromDeg: reading.direction_deg } : null,
      tempC: reading?.temperature_c ?? null,
      lastChangeMs: this.ride.currentPosition()?.t ?? null,
    };
  }

  private tick(now: number): void {
    if (this.locked()) {
      this.state.set('off');
      this.pct.set(null);
      return;
    }
    const w = evaluateWindow(this.ride.recent(WINDOW_S), this.context());
    if (!w) {
      this.state.set('off');
      return;
    }
    this.entries = this.entries.filter((e) => now - e.t1 <= REF_MAX_AGE_S * 1000);

    if (this.current().key === this.base().key) {
      // Nicht überlappend sammeln, sonst zählte dieselbe Strecke zwanzigmal.
      if (w.calm && w.t0 >= this.lastEntryEnd) {
        this.entries.push(w);
        this.lastEntryEnd = w.t1;
      }
      this.state.set('base');
      this.pct.set(null);
      return;
    }

    let ratio: number | null = null;
    const ref = referenceCda(this.entries, w.heading, now);
    if (ref != null) {
      ratio = w.y / w.x0 / ref;
    } else {
      if (now - this.fitAt > FIT_EVERY_MS) {
        this.fit = fitWindError(this.entries);
        this.fitAt = now;
      }
      if (this.fit) ratio = ratioToFit(w, this.fit);
    }
    if (ratio == null) {
      this.state.set('no-ref');
      this.pct.set(null);
      return;
    }
    if (!w.calm) {
      this.state.set('settling');
      this.calmTicks = 0;
      return;
    }
    const raw = (ratio - 1) * 100;
    const previous = this.pct();
    this.pct.set(previous == null ? raw : previous + (raw - previous) * SMOOTHING);
    this.state.set('ok');
    this.calmTicks += 1;
    if (!this.announced && this.calmTicks >= 15) {
      this.announced = true;
      const value = Math.round(this.pct()!);
      const word = value <= 0 ? 'minus' : 'plus';
      this.audio.say(`${this.current().name} ${word} ${Math.abs(value)} Prozent`);
    }
  }
}
