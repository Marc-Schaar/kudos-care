import { describe, expect, it } from 'vitest';
import { BikeYearStats, WarnStatus } from '../../models/maintenance.models';
import { bikeVerdict, weatherBalance } from './showroom';
import { DueItem } from './utils';

function item(
  status: WarnStatus,
  ratio: number | null,
  title = 'Kette',
  remaining = 'noch 10 km',
): DueItem {
  return { key: title + ratio, status, ratio, title, remaining } as DueItem;
}

describe('bikeVerdict', () => {
  it('schickt ein Rad ohne Teile in die Werkstatt', () => {
    const verdict = bikeVerdict([]);
    expect(verdict.headline).toBe('Noch nichts eingetragen.');
    expect(verdict.tone).toBe('unknown');
  });

  it('nennt ein einzelnes überfälliges Teil beim Namen', () => {
    const verdict = bikeVerdict([
      item('critical', 1.08, 'Kette', '150 km drüber'),
      item('ok', 0.2),
    ]);
    expect(verdict.headline).toBe('Kette ist überfällig.');
    expect(verdict.lead).toBe('150 km drüber.');
    expect(verdict.tone).toBe('critical');
  });

  it('sagt nicht „alles in Ordnung“, wenn vom Vorbesitzer Kilometer fehlen', () => {
    const open = { ...item('unknown', null), component: { km_gap: true } } as DueItem;
    const verdict = bikeVerdict([item('ok', 0.2), open]);
    expect(verdict.tone).toBe('unknown');
    expect(verdict.headline).toBe('Nichts ist überfällig, aber nicht alles ist bekannt.');
    // Ein Teil ohne Grenze ist auch „unbekannt“, daran ist aber nichts offen.
    expect(bikeVerdict([item('ok', 0.2), item('unknown', null)]).tone).toBe('ok');
  });

  it('zählt mehrere überfällige Dinge und nennt das am weitesten drüber zuerst', () => {
    const verdict = bikeVerdict([
      item('critical', 1.1, 'Kette', '5 km drüber'),
      item('critical', 3, 'Dichtmilch', '20 Tage drüber'),
      item('warn', 0.9, 'Bremsbeläge hinten', 'noch 520 km'),
    ]);
    expect(verdict.headline).toBe('2 Dinge sind überfällig.');
    expect(verdict.lead).toBe(
      'Zuerst: Dichtmilch, 20 Tage drüber. Dazu bald fällig: Bremsbeläge hinten.',
    );
  });

  it('nennt neben dem Überfälligen die bald fälligen Dinge beim Namen', () => {
    const verdict = bikeVerdict([
      item('critical', 1.08, 'Kette', '150 km drüber'),
      item('warn', 0.9, 'Bremsbeläge', 'noch 310 km'),
      item('warn', 0.85, 'Kette ölen', 'noch 40 km'),
    ]);
    expect(verdict.lead).toBe('150 km drüber. Dazu bald fällig: Bremsbeläge und Kette ölen.');
  });

  it('kürzt lange Listen ab, statt alles aufzuzählen', () => {
    const verdict = bikeVerdict([
      item('critical', 1.08, 'Kette', '150 km drüber'),
      item('warn', 0.95, 'A'),
      item('warn', 0.9, 'B'),
      item('warn', 0.85, 'C'),
    ]);
    expect(verdict.lead).toBe('150 km drüber. Dazu bald fällig: A, B und ein weiteres.');
  });

  it('kündigt an, was bald fällig wird', () => {
    const verdict = bikeVerdict([item('warn', 0.85, 'Kette ölen', 'noch 40 km'), item('ok', 0.3)]);
    expect(verdict.headline).toBe('Bald wird etwas fällig.');
    expect(verdict.lead).toBe('Zuerst: Kette ölen, noch 40 km.');
    expect(verdict.tone).toBe('warn');
  });

  it('nennt im grünen Bereich, was als Nächstes kommt', () => {
    const verdict = bikeVerdict([
      item('ok', 0.2, 'Reifen'),
      item('ok', 0.6, 'Kette', 'noch 800 km'),
    ]);
    expect(verdict.headline).toBe('Alles in Ordnung.');
    expect(verdict.lead).toBe('Als Nächstes: Kette, noch 800 km.');
  });

  it('behauptet keine Reihenfolge, wenn keine Lebensdauer hinterlegt ist', () => {
    const verdict = bikeVerdict([item('unknown', null, 'Sattel', '')]);
    expect(verdict.lead).toBe('Für die eingetragenen Teile ist noch keine Lebensdauer hinterlegt.');
  });
});

function stats(weather_wear: BikeYearStats['weather_wear']): BikeYearStats {
  return { year: 2026, distance_km: 3240, ride_count: 61, wet_ride_count: 14, weather_wear };
}

describe('weatherBalance', () => {
  it('hat ohne Aufschlag nichts zu sagen', () => {
    expect(weatherBalance(stats([]))).toBeNull();
  });

  it('nennt die am stärksten getroffene Kategorie und ihre Treiber, größter zuerst', () => {
    const balance = weatherBalance(
      stats([
        {
          category: 'drivetrain',
          category_display: 'Antrieb',
          extra_km: 182,
          drivers: { rain: 121, cold: 38, heat: 0, wind: 23 },
        },
        {
          category: 'brakes',
          category_display: 'Bremsen',
          extra_km: 80,
          drivers: { rain: 80, cold: 0, heat: 0, wind: 0 },
        },
      ]),
    )!;
    expect(balance.subject).toBe('den Antrieb');
    expect(balance.extraKm).toBe(182);
    expect(balance.bars.map((bar) => bar.label)).toEqual(['Regen', 'Kälte', 'Wind']);
    expect(balance.bars[0].pct).toBe(100);
    expect(balance.others).toBe('Bremsen +80 km');
  });
});
