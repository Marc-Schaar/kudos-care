import { describe, expect, it } from 'vitest';

import { buildYears, LAMPS, WEEKS, YearRide } from './ride-years';

const ride = (date: string, km: number, here = false): YearRide => ({
  start: new Date(`${date}T10:00:00`),
  km,
  here,
});

describe('buildYears', () => {
  it('lässt kein Jahr aus, auch wenn darin niemand gefahren ist', () => {
    const years = buildYears([ride('2023-05-01', 40), ride('2020-05-01', 20)]);
    expect(years.map((year) => [year.year, year.km])).toEqual([
      [2020, 20],
      [2021, 0],
      [2022, 0],
      [2023, 40],
    ]);
    expect(years[1].weeks).toHaveLength(WEEKS);
  });

  it('legt Neujahr nach vorn und Silvester ans Ende', () => {
    const [year] = buildYears([ride('2024-01-01', 10), ride('2024-12-31', 10)]);
    expect(year.weeks[0].lamps).toBe(LAMPS);
    expect(year.weeks[WEEKS - 1].lamps).toBe(LAMPS);
  });

  it('zeigt mehr Lampen für mehr Kilometer, aber mindestens eine je Fahrt', () => {
    const [year] = buildYears([
      ride('2024-03-04', 120),
      ride('2024-04-08', 60),
      ride('2024-05-06', 1),
    ]);
    const lamps = year.weeks.filter((week) => week.lamps).map((week) => week.lamps);
    expect(lamps).toEqual([LAMPS, LAMPS / 2, 1]);
  });

  it('lässt sich von einer einzelnen großen Tour nicht klein machen', () => {
    const usual = Array.from({ length: 40 }, (_, i) =>
      ride(new Date(Date.UTC(2024, 0, 3 + i * 7)).toISOString().slice(0, 10), 50),
    );
    const [year] = buildYears([...usual, ride('2024-12-02', 1_400)]);
    expect(year.weeks[3].lamps).toBe(LAMPS);
  });

  it('beleuchtet, was schon da ist, und die ganze Säule erst, wenn alles da ist', () => {
    const week = (...rides: YearRide[]) => buildYears(rides)[0].weeks.find((w) => w.lamps);
    const a = (here: boolean) => ride('2024-03-04', 60, here);
    const b = (here: boolean) => ride('2024-03-05', 60, here);
    expect(week(a(false), b(false))).toEqual({ lamps: LAMPS, lit: 0 });
    expect(week(a(true), b(false))).toEqual({ lamps: LAMPS, lit: LAMPS / 2 });
    expect(week(a(true), b(true))).toEqual({ lamps: LAMPS, lit: LAMPS });
  });

  it('bleibt ohne Fahrten leer', () => {
    expect(buildYears([])).toEqual([]);
  });
});
