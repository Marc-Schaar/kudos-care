import { computed, signal } from '@angular/core';

import { LANGUAGE, LOCALE, deviceLocales } from '../../core/i18n/language';

export type UnitSystem = 'metric' | 'imperial';
/** `null` heißt: nach der Region des Geräts richten. */
export type UnitChoice = UnitSystem | null;

/** Was es an Größen gibt. Der Server und die Rechnungen kennen nur die metrischen. */
export type Quantity = 'distance' | 'speed' | 'height' | 'temperature' | 'rain' | 'weight';

interface Measure {
  unit: string;
  from: (metric: number) => number;
  back: (shown: number) => number;
}

const KM_PER_MILE = 1.609344;
const M_PER_FOOT = 0.3048;
const KG_PER_POUND = 0.45359237;
const MM_PER_INCH = 25.4;

const same = (unit: string): Measure => ({ unit, from: (v) => v, back: (v) => v });
const scaled = (unit: string, per: number): Measure => ({
  unit,
  from: (v) => v / per,
  back: (v) => v * per,
});

const METRIC: Record<Quantity, Measure> = {
  distance: same('km'),
  speed: same('km/h'),
  height: same('m'),
  temperature: same('°C'),
  rain: same('mm'),
  weight: same('kg'),
};

/** Meilen auf der Straße, sonst metrisch: so misst man in Großbritannien. */
const MILES: Record<Quantity, Measure> = {
  ...METRIC,
  distance: scaled('mi', KM_PER_MILE),
  speed: scaled('mph', KM_PER_MILE),
  height: scaled('ft', M_PER_FOOT),
};

const US: Record<Quantity, Measure> = {
  ...MILES,
  temperature: { unit: '°F', from: (c) => (c * 9) / 5 + 32, back: (f) => ((f - 32) * 5) / 9 },
  rain: scaled('in', MM_PER_INCH),
  weight: scaled('lb', KG_PER_POUND),
};

const STORAGE_KEY = 'kudos.units';
/** Länder, in denen Entfernungen auf der Straße in Meilen stehen. */
const MILE_REGIONS = ['US', 'GB', 'LR', 'MM'];

/**
 * Region des Geräts. Nennt der Browser keine, hilft die Zeitzone. Sie entscheidet auch, wenn „en-US“
 * auf einem Gerät in Europa steht: das ist dort meist nur die Vorgabe des Browsers.
 */
export function deviceRegion(locales = deviceLocales(), zone = timeZone()): string {
  const named = locales.map((locale) => /[-_]([a-z]{2})\b/i.exec(locale)?.[1]).find(Boolean);
  const region = named?.toUpperCase() ?? '';
  const inEurope = zone.startsWith('Europe/');
  if (zone === 'Europe/London' && (!region || region === 'US')) return 'GB';
  return region === 'US' && inEurope ? '' : region;
}

function timeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

export const unitsFor = (region: string): UnitSystem =>
  MILE_REGIONS.includes(region) ? 'imperial' : 'metric';

function stored(): UnitChoice {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === 'metric' || value === 'imperial' ? value : null;
  } catch {
    return null;
  }
}

const REGION = deviceRegion();

/** Was ohne eigene Wahl gilt. */
export const deviceUnits = (): UnitSystem => unitsFor(REGION);

/** Was eingestellt ist. Wirkt sofort, auch mitten in der Fahrt. */
export const unitChoice = signal<UnitChoice>(stored());
export const unitSystem = computed<UnitSystem>(() => unitChoice() ?? deviceUnits());

export function setUnitChoice(choice: UnitChoice): void {
  unitChoice.set(choice);
  try {
    if (choice) localStorage.setItem(STORAGE_KEY, choice);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Gilt dann nur bis zum Neuladen.
  }
}

const measures = computed(() => {
  if (unitSystem() === 'metric') return METRIC;
  return REGION === 'GB' ? MILES : US;
});

/** Einheiten für Mails: in Großbritannien Meilen, aber Grad Celsius. */
export type UnitRegion = 'metric' | 'uk' | 'us';
export const unitRegion = computed<UnitRegion>(() => {
  if (unitSystem() === 'metric') return 'metric';
  return REGION === 'GB' ? 'uk' : 'us';
});

/** „km“ oder „mi“, passend zu `convert()`. */
export const unitOf = (quantity: Quantity): string => measures()[quantity].unit;
/** Metrischer Wert in der Einheit, die angezeigt wird. */
export const convert = (value: number, quantity: Quantity): number =>
  measures()[quantity].from(value);
/** Eingetippter Wert zurück ins Metrische, so will ihn der Server. */
export const toMetric = (value: number, quantity: Quantity): number =>
  measures()[quantity].back(value);

const formats = new Map<string, Intl.NumberFormat>();

/** Zahl in der Schreibweise der Sprache: „1.234,5“ oder „1,234.5“. */
export function formatNumber(value: number, max = 0, min = 0): string {
  const key = `${min}-${max}`;
  let format = formats.get(key);
  if (!format) {
    format = new Intl.NumberFormat(LOCALE, {
      minimumFractionDigits: min,
      maximumFractionDigits: max,
    });
    formats.set(key, format);
  }
  // Ohne `+ 0` käme aus -0,2 die Zahl „-0“.
  const factor = 10 ** max;
  return format.format(Math.round(value * factor) / factor + 0);
}

/** Nur die Zahl, umgerechnet. Für Anzeigen, in denen die Einheit klein daneben steht. */
export const figure = (value: number, quantity: Quantity, max = 0, min = 0): string =>
  formatNumber(convert(value, quantity), max, min);

/** Zahl mit Einheit: „1.234 km“, „767 mi“. */
export const measure = (value: number, quantity: Quantity, max = 0, min = 0): string =>
  `${figure(value, quantity, max, min)} ${unitOf(quantity)}`;

/** Prozent in der Schreibweise der Sprache: „8 %“, auf Englisch und Italienisch „8%“. */
export const percent = (value: string | number): string =>
  LANGUAGE === 'de' ? `${value}\u00a0%` : `${value}%`;

/**
 * Stelle auf der Strecke: „km 8,4“ oder „Meile 5,2“. Ausgeschrieben, weil man „ab mi 5,2“ nicht
 * sagt. `distanceMark()` rechnet um, `markAt()` nimmt die Zahl, wie sie ist.
 */
export const markAt = (shown: string | number): string =>
  unitOf('distance') === 'km' ? `km\u00a0${shown}` : $localize`Meile\u00a0${shown}:shown:`;
export const distanceMark = (km: number, max = 0): string => markAt(figure(km, 'distance', max));

/** Für Eingabefelder: ganze Zahl in der angezeigten Einheit, und aus ihr wieder Kilometer. */
export const toField = (km: number | null): number | null =>
  km == null ? null : Math.round(convert(km, 'distance'));
export const fromField = (shown: number | null): number | null =>
  shown == null ? null : Math.round(toMetric(shown, 'distance'));

/**
 * Strecke aus einem erfundenen Beispiel (Landing-Page, Pro): dieselbe runde Zahl, nur mit der
 * vertrauten Einheit. Umgerechnet stünde dort „26 mi, ab Meile 19,9 Regen“.
 */
export const exampleDistance = (value: number): string =>
  `${formatNumber(value)}\u00a0${unitOf('distance')}`;

/**
 * Regen: in Zoll braucht es zwei Stellen, sonst wäre fast jeder Schauer „0 in“. `perHour` ergänzt
 * die Einheit zu „mm/h“.
 */
export function measureRain(mm: number, perHour = false): string {
  return `${figure(mm, 'rain', rainDigits())} ${unitOf('rain')}${perHour ? '/h' : ''}`;
}
export const rainDigits = (): number => (unitOf('rain') === 'in' ? 2 : 1);
