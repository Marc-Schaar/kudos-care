import { EXAMPLE_KM, exampleBreakdown } from './pro-example';

describe('exampleBreakdown', () => {
  it('charges the surcharge only for the wet part of the ride', () => {
    const [drivetrain, , wheels] = exampleBreakdown().categories;
    // 2 mm/h = Stufe 1,5 · Empfindlichkeit 0,9 · 40 % der Strecke nass
    expect(drivetrain.extra_pct).toBe(54);
    expect(EXAMPLE_KM + drivetrain.extra_km).toBeCloseTo(92.4);
    expect(wheels.extra_pct).toBe(21);
  });

  it('lists the most expensive area first, as the server does', () => {
    const pcts = exampleBreakdown().categories.map((c) => c.extra_pct);
    expect(pcts).toEqual([...pcts].sort((a, b) => b - a));
  });
});
