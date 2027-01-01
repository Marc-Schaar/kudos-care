import { describe, expect, it } from 'vitest';

import { WindReading } from '../core/wind';
import { buildRoute } from '../nav/route-builder';
import { bikeLine, daylightLine, rainWord, weatherHeadline, windSentence } from './departure';

const M_LAT = 111_320;

const wind = (patch: Partial<WindReading> = {}): WindReading => ({
  speed_kmh: 18,
  gusts_kmh: 30,
  temperature_c: 12,
  precipitation_mm: 0,
  direction_deg: 0,
  observed_at: null,
  lat: 51,
  lon: 7,
  ...patch,
});

/** Gerade Strecke nach Norden (positiv) oder Süden, Teilstücke in Metern. */
function northSouth(...legs: number[]) {
  const coords: [number, number][] = [[51, 7]];
  let north = 0;
  for (const leg of legs) {
    const steps = Math.abs(leg) / 50;
    for (let i = 1; i <= steps; i++) coords.push([51 + (north + (leg * i) / steps) / M_LAT, 7]);
    north += leg;
  }
  return buildRoute('Test', coords).points;
}

describe('Satz zum Rad', () => {
  const overdue = (title: string, remaining = '') => ({ title, remaining, overdue: true });
  const soon = (title: string, remaining = '') => ({ title, remaining, overdue: false });

  it('nennt Überfälliges beim Namen und zählt den Rest', () => {
    const line = bikeLine({
      needs: [overdue('Kette', '398 km drüber'), overdue('Dichtmilch'), overdue('Kassette')],
      tracked: 9,
      total: 12,
    });
    expect(line.headline).toBe('3 Dinge überfällig');
    expect(line.detail).toEqual(['Kette, 398 km drüber', 'Dichtmilch', 'und eine weitere']);
    expect(line.tone).toBe('critical');
  });

  it('mischt bald Fälliges nicht unter Überfälliges', () => {
    const line = bikeLine({ needs: [overdue('Kette'), soon('Reifen')], tracked: 2, total: 2 });
    expect(line.headline).toBe('Eine Sache überfällig');
    expect(line.detail).toEqual(['Kette']);
  });

  it('meldet bald Fälliges, wenn nichts drüber ist', () => {
    const line = bikeLine({ needs: [soon('Reifen', 'noch 120 km')], tracked: 2, total: 2 });
    expect(line.headline).toBe('Eine Sache bald fällig');
    expect(line.tone).toBe('warn');
  });

  it('behauptet „nichts fällig“ nur, wenn es Daten gibt', () => {
    expect(bikeLine({ needs: [], tracked: 3, total: 5 }).headline).toBe('Nichts fällig');
    expect(bikeLine({ needs: [], tracked: 0, total: 5 }).headline).toBe('Keine Daten');
    expect(bikeLine({ needs: [], tracked: 0, total: 0 }).headline).toBe('Noch keine Teile');
  });
});

describe('Wetter in Worten', () => {
  it('fasst Temperatur und Regen zusammen und lässt Fehlendes weg', () => {
    expect(weatherHeadline(wind())).toBe('12°, trocken');
    expect(weatherHeadline(wind({ temperature_c: -0.3, precipitation_mm: 0.4 }))).toBe(
      '0°, leichter Regen',
    );
    expect(weatherHeadline(wind({ temperature_c: null, precipitation_mm: null }))).toBe('');
  });

  it('stuft Regen nach der Menge in 15 Minuten', () => {
    expect([0, 0.3, 1, 3].map(rainWord)).toEqual([
      'trocken',
      'leichter Regen',
      'Regen',
      'starker Regen',
    ]);
  });

  it('rät ohne Route, erst gegen den Wind zu fahren, aber nur wenn er zählt', () => {
    expect(windSentence(wind({ direction_deg: 270 }), null)).toBe(
      'Wind aus Westen, 18 km/h. Erst gegen ihn fahren, dann schiebt er dich heim.',
    );
    expect(windSentence(wind({ speed_kmh: 8 }), null)).toBe('Schwacher Wind aus Norden.');
    expect(windSentence(wind({ speed_kmh: 2 }), null)).toBe('Fast windstill.');
  });

  it('nennt starke Böen auch bei schwachem Wind', () => {
    expect(windSentence(wind({ speed_kmh: 9, gusts_kmh: 52 }), null)).toContain(
      'Böen bis 52 km/h.',
    );
  });

  it('sagt mit Route, wie viel davon gegen den Wind geht und wann', () => {
    // Nordwind: nach Norden geht es dagegen, nach Süden schiebt er.
    expect(windSentence(wind(), northSouth(6000, -6000))).toBe(
      'Wind aus Norden, 18 km/h. Auf 6 von 12 km kommt er von vorn, vor allem am Anfang.',
    );
    expect(windSentence(wind(), northSouth(-6000, 6000))).toContain('vor allem zum Schluss');
    expect(windSentence(wind(), northSouth(8000))).toBe(
      'Wind aus Norden, 18 km/h. Auf 8,0 von 8,0 km kommt er von vorn.',
    );
    expect(windSentence(wind(), northSouth(-8000))).toContain('kaum von vorn');
  });
});

describe('Tageslicht', () => {
  const at = (h: number, m = 0) => new Date(2027, 4, 10, h, m);
  const sun = { sunrise: at(5, 30), sunset: at(21, 0) };

  it('sagt, wie lange es noch hell ist', () => {
    expect(daylightLine(at(17, 48).getTime(), sun)).toEqual({
      headline: 'Noch 3 h 12 min hell',
      detail: 'Sonnenuntergang um 21:00.',
    });
    expect(daylightLine(at(18).getTime(), sun).headline).toBe('Noch 3 h hell');
  });

  it('erinnert ans Licht, wenn es knapp wird', () => {
    const line = daylightLine(at(20, 20).getTime(), sun);
    expect(line.headline).toBe('Noch 40 min hell');
    expect(line.detail).toContain('Nimm Licht mit.');
  });

  it('kennt Nacht und Morgengrauen', () => {
    expect(daylightLine(at(22).getTime(), sun).headline).toBe('Dunkel');
    expect(daylightLine(at(4).getTime(), sun).detail).toBe('Sonnenaufgang um 05:30.');
  });
});
