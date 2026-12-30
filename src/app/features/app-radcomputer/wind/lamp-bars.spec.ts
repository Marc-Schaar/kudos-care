import { aeroLamps } from './aero-bar';
import { windLamps } from './wind-bar';

describe('windLamps', () => {
  it('zündet eine Lampe je 2 km/h und bei Windstille trotzdem eine', () => {
    expect(windLamps(0)).toBe(1);
    expect(windLamps(22)).toBe(11);
    expect(windLamps(70)).toBe(20);
  });
});

describe('aeroLamps', () => {
  it('zählt weniger Widerstand nach unten, mehr nach oben', () => {
    expect(aeroLamps(-9)).toEqual({ worse: 0, better: 5 });
    expect(aeroLamps(6)).toEqual({ worse: 3, better: 0 });
  });

  it('bleibt ohne Bezug dunkel und deckelt bei 20 %', () => {
    expect(aeroLamps(null)).toEqual({ worse: 0, better: 0 });
    expect(aeroLamps(-55)).toEqual({ worse: 0, better: 10 });
  });
});
