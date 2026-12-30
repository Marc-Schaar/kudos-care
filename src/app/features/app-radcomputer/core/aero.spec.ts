import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { StravaService, CurrentUser } from '../../../shared/services/strava-service/strava-service';
import {
  AeroLive,
  AeroWindow,
  airDensity,
  bikeMassAndCrr,
  evaluateWindow,
  fitWindError,
  ratioToFit,
  referenceCda,
  sector,
  windowPowerBalance,
} from './aero';
import { effectivePositions } from './positions';
import { AeroTest, blockSeconds, testSequence } from './aero-test';
import { TrackPoint } from './models';
import { RideBike } from './ride-bike';
import { RideRecorder } from './ride-recorder';
import { aeroReading } from '../ride/fields';

/** Ein Punkt je Sekunde nach Osten, `speed` m/s, flach, konstante Leistung. */
function straightRide(seconds: number, speed: number, power: number, startMs = 0): TrackPoint[] {
  const points: TrackPoint[] = [];
  const metersPerDegLon = 111_320 * Math.cos((50 * Math.PI) / 180);
  for (let i = 0; i <= seconds; i++) {
    points.push([
      startMs + i * 1000,
      50,
      7 + (i * speed) / metersPerDegLon,
      100,
      i * speed,
      null,
      null,
      power,
    ]);
  }
  return points;
}

const ctx = { massKg: 84, crr: 0.004, wind: null, tempC: 15, lastChangeMs: null };

describe('Aero-Formel (dasselbe Beispiel wie app_dashboard/test_aero.py)', () => {
  it('250 W bei 36 km/h ergibt CdA 0,3513', () => {
    const [y, x] = windowPowerBalance(250, 10, 1.2, 84, 0.004);
    expect(x).toBeCloseTo(600, 6);
    expect(y / x).toBeCloseTo(0.3513, 4);
  });

  it('Luftdichte auf Meereshöhe bei 15 °C', () => {
    expect(airDensity(15, 0)).toBeCloseTo(1.225, 3);
  });

  it('Sektoren à 45°, Norden um 0 herum', () => {
    expect(sector(350)).toBe(0);
    expect(sector(10)).toBe(0);
    expect(sector(90)).toBe(2);
    expect(sector(180)).toBe(4);
  });
});

describe('evaluateWindow', () => {
  it('ruhige Fahrt: Kurs, Tempo und CdA wie die Formel', () => {
    const w = evaluateWindow(straightRide(20, 10, 250), ctx)!;
    expect(w.calm).toBe(true);
    expect(w.heading).toBeCloseTo(90, 0);
    expect(w.speed).toBeCloseTo(10, 5);
    const [y, x] = windowPowerBalance(250, 10, airDensity(15, 100), 84, 0.004);
    expect(w.y / w.x0).toBeCloseTo(y / x, 4);
  });

  it('zu langsam, zu wenig Leistung oder kurz nach dem Umsitzen: nicht ruhig', () => {
    expect(evaluateWindow(straightRide(20, 5, 250), ctx)!.calm).toBe(false);
    expect(evaluateWindow(straightRide(20, 10, 60), ctx)!.calm).toBe(false);
    expect(evaluateWindow(straightRide(20, 10, 250), { ...ctx, lastChangeMs: 0 })!.calm).toBe(
      false,
    );
  });

  it('ohne Leistung kein Fenster', () => {
    const pts = straightRide(20, 10, 250).map((p) => [...p.slice(0, 7), null] as TrackPoint);
    expect(evaluateWindow(pts, ctx)).toBeNull();
  });

  it('Gegenwind aus dem Modell geht auf Fahrerhöhe ein', () => {
    const w = evaluateWindow(straightRide(20, 10, 250), {
      ...ctx,
      wind: { speedKmh: 36, fromDeg: 90 },
    })!;
    expect(w.headwind).toBeCloseTo(10 * 0.7, 2);
  });
});

/** Fenster einer Position mit bekanntem CdA, einem Modellwind von 0 und einem echten Windfehler. */
function entry(heading: number, cda: number, errorFromNorth: number, t: number): AeroWindow {
  const rho = 1.2;
  const speed = 10;
  const phi = (heading * Math.PI) / 180;
  const vAirTrue = speed + errorFromNorth * Math.cos(phi);
  const y = cda * 0.5 * rho * vAirTrue * Math.abs(vAirTrue) * speed;
  const x0 = 0.5 * rho * speed ** 3;
  return { t0: t, t1: t + 20_000, heading, speed, headwind: 0, rho, y, x0, calm: true };
}

describe('Vergleich nur in derselben Richtung', () => {
  it('Bezug kommt aus demselben Sektor und ist höchstens 30 min alt', () => {
    const entries = [0, 1, 2].map((i) => entry(90, 0.32, 1, i * 20_000));
    expect(referenceCda(entries, 95, 60_000)).toBeCloseTo(0.32, 3);
    expect(referenceCda(entries, 270, 60_000)).toBeNull();
    expect(referenceCda(entries, 90, 40 * 60_000)).toBeNull();
  });

  it('der feste Windfehler kürzt sich im selben Sektor heraus', () => {
    // Fehler 1 m/s aus Norden, Fahrt nach Norden: beide Werte zu hoch, das Verhältnis stimmt.
    const base = [0, 1, 2].map((i) => entry(0, 0.32, 1, i * 20_000));
    const drops = entry(0, 0.28, 1, 80_000);
    const ratio = drops.y / drops.x0 / referenceCda(base, 0, 100_000)!;
    expect(ratio).toBeCloseTo(0.28 / 0.32, 6);
  });

  it('der Windfehler lässt sich aus mehreren Richtungen schätzen', () => {
    const base = [0, 90, 180, 270].flatMap((h, k) =>
      [0, 1, 2].map((i) => entry(h, 0.32, 1, (k * 3 + i) * 20_000)),
    );
    const fit = fitWindError(base)!;
    expect(fit.a).toBeCloseTo(1, 1);
    expect(fit.b).toBeCloseTo(0, 1);
    expect(fit.cda).toBeCloseTo(0.32, 3);
    // In einer Richtung ohne eigenen Bezug: Vergleich gegen den Fit.
    expect(ratioToFit(entry(45, 0.28, 1, 0), fit)).toBeCloseTo(0.28 / 0.32, 2);
  });

  it('nur eine Richtung: kein Windfehler', () => {
    const base = [0, 1, 2, 3, 4, 5].map((i) => entry(90, 0.32, 1, i * 20_000));
    expect(fitWindError(base)).toBeNull();
  });
});

describe('Rad der Aero-Anzeige', () => {
  it('nimmt das eingetragene Gewicht, sonst die Vorgabe je Typ', () => {
    expect(bikeMassAndCrr({ bike_type: 'mtb', weight_kg: 11.2 })).toEqual({
      massKg: 11.2,
      crr: 0.009,
    });
    expect(bikeMassAndCrr({ bike_type: 'gravel', weight_kg: null })).toEqual({
      massKg: 9.5,
      crr: 0.006,
    });
    expect(bikeMassAndCrr(null)).toEqual({ massKg: 12, crr: 0.006 });
  });

  it('ist das zuletzt gewählte, sonst das einzige', () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const rideBike = TestBed.inject(RideBike);
    const bike = (id: number) => ({
      id,
      strava_bike_id: null,
      name: `Rad ${id}`,
      bike_type: 'road',
      retired: false,
    });
    expect(rideBike.current()).toBeNull();
    rideBike.bikes.set([bike(1)]);
    expect(rideBike.current()?.id).toBe(1);
    rideBike.bikes.set([bike(1), bike(2)]);
    expect(rideBike.current()).toBeNull();
    rideBike.use(2);
    expect(rideBike.current()?.id).toBe(2);
    localStorage.clear();
  });
});

describe('Aero und Kudos Pro', () => {
  function setup(pro: boolean | undefined) {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    TestBed.inject(StravaService).user.set({ pro } as CurrentUser);
    return { live: TestBed.inject(AeroLive), test: TestBed.inject(AeroTest) };
  }

  it('startet ohne Pro keinen Positionstest und keine Fahrt', () => {
    const { live, test } = setup(false);
    expect(live.locked()).toBe(true);
    expect(test.start()).toBe(false);
    expect(TestBed.inject(RideRecorder).status()).toBe('idle');
  });

  it('sperrt nicht, solange der Stand unbekannt ist', () => {
    expect(setup(undefined).live.locked()).toBe(false);
  });
});

describe('Positionen und Positionstest', () => {
  it('Vorgabe ohne Einstellungen, eigene Namen, keine Doppelten', () => {
    expect(effectivePositions([]).map((p) => p.key)).toEqual(['hoods', 'drops']);
    expect(
      effectivePositions([
        { key: 'drops', name: 'Tief' },
        { key: 'drops', name: 'Doppelt' },
        { key: 'hoods', name: '' },
      ]),
    ).toEqual([
      { key: 'drops', name: 'Tief' },
      { key: 'hoods', name: 'Bremsgriffe' },
    ]);
  });

  it('zweite Hälfte gespiegelt, jede Position gleich oft', () => {
    const seq = testSequence(effectivePositions([])).map((p) => p.key);
    expect(seq).toEqual(['hoods', 'drops', 'hoods', 'drops', 'drops', 'hoods', 'drops', 'hoods']);
    expect(seq.length * blockSeconds(2)).toBe(16 * 60);
  });

  it('Aero-Feld: ohne Bezug leer statt falsch', () => {
    expect(aeroReading('no-ref', null, 'Unterlenker', 'Bremsgriffe').value).toBe('--');
    expect(aeroReading('ok', -9.4, 'Unterlenker', 'Bremsgriffe')).toEqual({
      value: '−9',
      label: 'Unterlenker ggü. Bremsgriffe',
    });
    expect(aeroReading('base', null, 'Bremsgriffe', 'Bremsgriffe').value).toBe('Basis');
  });
});
