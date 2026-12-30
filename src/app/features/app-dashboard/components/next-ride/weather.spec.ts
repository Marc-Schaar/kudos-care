import { describe, expect, it } from 'vitest';
import {
  RideDayWeather,
  RideDayWeatherReport,
} from '../../../app-maintenance/models/maintenance.models';
import { buildWeather } from './weather';

function report(overrides: Partial<RideDayWeatherReport> = {}): RideDayWeatherReport {
  return {
    date: '2026-11-19',
    condition: 'Regen',
    weather_code: 61,
    temp_min: 4.2,
    temp_max: 9.6,
    precipitation_mm: 3.4,
    precipitation_probability: 70,
    wind_kmh: 24,
    gusts_kmh: 46,
    wind_direction_deg: 270,
    wind_from: 'West',
    wear: {
      extra_pct: 45,
      category: 'drivetrain',
      driver: 'rain',
      text: 'Bei Nässe verschleißt der Antrieb etwa 45 % schneller.',
    },
    ...overrides,
  };
}

const ok = (r: RideDayWeatherReport): RideDayWeather => ({ status: 'ok', report: r });

describe('buildWeather', () => {
  it('nennt Temperatur, Regenrisiko und Wind mit den Worten der Mail', () => {
    expect(buildWeather(ok(report()))).toMatchObject({
      kind: 'ready',
      condition: 'Regen',
      figures: [
        { label: 'Temperatur', value: '4 bis 10', unit: '°C', note: null },
        { label: 'Regenrisiko', value: '70', unit: '%', note: '3,4 mm' },
        { label: 'Wind aus West', value: '24', unit: 'km/h', note: 'Böen 46' },
      ],
      wet: true,
      tone: 'warn',
    });
  });

  it('lässt Kleinstmengen Regen und gleiche Temperaturen knapp', () => {
    const view = buildWeather(
      ok(report({ precipitation_mm: 0.2, temp_min: -1.2, temp_max: -0.8 })),
    );
    expect(view).toMatchObject({
      figures: [{ value: '−1' }, { value: '70', note: null }, { value: '24' }],
      wet: false,
    });
  });

  it('lässt das Regenrisiko weg, wenn die Vorhersage keins nennt', () => {
    const view = buildWeather(ok(report({ precipitation_probability: null })));
    expect(view.kind === 'ready' && view.figures.map((figure) => figure.label)).toEqual([
      'Temperatur',
      'Wind aus West',
    ]);
  });

  it('färbt den Verschleiß-Satz nur mit Wetteraufschlag', () => {
    const calm = report({
      wear: { extra_pct: 0, category: null, driver: null, text: 'Kein Wetteraufschlag.' },
    });
    expect(buildWeather(ok(calm))).toMatchObject({ tone: 'ok' });
  });

  it('erklärt nur die fehlende Einwilligung, andere Gründe bleiben still', () => {
    expect(buildWeather({ status: 'consent_required', report: null }).kind).toBe('consent');
    expect(buildWeather({ status: 'out_of_range', report: null }).kind).toBe('none');
    expect(buildWeather({ status: 'unavailable', report: null }).kind).toBe('none');
    expect(buildWeather(undefined).kind).toBe('none');
  });
});
