import { compassPoint } from './compass';
import {
  deviceRegion,
  figure,
  fromField,
  measure,
  measureRain,
  setUnitChoice,
  toField,
  toMetric,
  unitOf,
  unitsFor,
} from './units';

describe('Einheiten', () => {
  afterEach(() => setUnitChoice('metric'));

  it('richtet sich nach der Region des Geräts', () => {
    expect(deviceRegion(['en-US'], 'America/Denver')).toBe('US');
    expect(deviceRegion(['en-GB'], 'Europe/London')).toBe('GB');
    expect(deviceRegion(['it-IT', 'en-US'], 'Europe/Rome')).toBe('IT');
    expect(['US', 'GB', 'DE', 'CA', ''].map(unitsFor)).toEqual([
      'imperial',
      'imperial',
      'metric',
      'metric',
      'metric',
    ]);
  });

  it('hält „en-US“ in Europa für eine Vorgabe des Browsers, nicht für Meilen', () => {
    expect(unitsFor(deviceRegion(['en-US'], 'Europe/Berlin'))).toBe('metric');
    expect(unitsFor(deviceRegion(['en-US'], 'Europe/London'))).toBe('imperial');
    expect(unitsFor(deviceRegion(['en'], 'Europe/Vienna'))).toBe('metric');
  });

  it('schreibt metrisch ohne Umrechnung und ohne „-0“', () => {
    expect(measure(1234.56, 'distance')).toBe('1.235 km');
    expect(measure(12.3, 'distance', 1, 1)).toBe('12,3 km');
    expect(figure(-0.2, 'temperature')).toBe('0');
    expect(measureRain(3.4, true)).toBe('3,4 mm/h');
  });

  it('rechnet in Meilen, Fuß, Fahrenheit und Pfund um', () => {
    setUnitChoice('imperial');
    expect(measure(100, 'distance')).toBe('62 mi');
    expect(measure(36, 'speed', 1)).toBe('22,4 mph');
    expect(measure(100, 'height')).toBe('328 ft');
    expect(measure(20, 'temperature')).toBe('68 °F');
    expect(measure(75, 'weight')).toBe('165 lb');
    expect(measureRain(2.54, true)).toBe('0,1 in/h');
    expect(unitOf('distance')).toBe('mi');
  });

  it('gibt Eingaben metrisch weiter', () => {
    setUnitChoice('imperial');
    expect(fromField(3000)).toBe(4828);
    expect(toField(4828)).toBe(3000);
    expect(toMetric(165, 'weight')).toBeCloseTo(74.84, 2);
    expect(toField(null)).toBeNull();
  });

  it('merkt sich die Wahl und vergisst sie bei „automatisch“', () => {
    setUnitChoice('imperial');
    expect(localStorage.getItem('kudos.units')).toBe('imperial');
    setUnitChoice(null);
    expect(localStorage.getItem('kudos.units')).toBeNull();
  });

  it('nennt die Himmelsrichtung', () => {
    expect(compassPoint(0)).toBe('N');
    expect(compassPoint(-90)).toBe('W');
    expect(compassPoint(135)).toBe('SO');
  });
});
