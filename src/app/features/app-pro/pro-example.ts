import { measure } from '../../shared/units/units';
import { WearImpactBreakdown, WearImpactCategory } from '../app-activity/models/wear-impact';
import { rideMultiplier, WearCategory, Weather } from '../app-landing/models/wear-formula';

/**
 * Die Beispielfahrt der Pro-Seite. Echte Zahlen des Nutzers gehen hier nicht: wer kein Pro hat,
 * bekommt sie vom Server nicht (403 `pro_required`). Der Verschleiß ist deshalb mit der
 * Formel der App gerechnet statt ausgedacht, alles andere passt zu dieser einen Fahrt.
 */
export const EXAMPLE_KM = 60;
/** Ab hier regnet es bis zum Ende. */
export const EXAMPLE_RAIN_FROM_KM = 36;

const RAIN: Weather = { precipitation: 2, temperature: 11, windSpeed: 14 };

const CATEGORIES: { key: WearCategory; label: string }[] = [
  { key: 'drivetrain', label: 'Antrieb' },
  { key: 'brakes', label: 'Bremsen' },
  { key: 'wheels', label: 'Laufräder' },
];

/** Der Aufschlag zählt nur für den nassen Teil der Strecke, wie im Backend (`ride_wetness()`). */
export function exampleBreakdown(): WearImpactBreakdown {
  const wetShare = (EXAMPLE_KM - EXAMPLE_RAIN_FROM_KM) / EXAMPLE_KM;
  const categories = CATEGORIES.map(({ key, label }): WearImpactCategory => {
    const extra = (rideMultiplier(RAIN, key).multiplier - 1) * wetShare;
    return {
      category: key,
      category_display: label,
      multiplier: 1 + extra,
      extra_pct: Math.round(extra * 100),
      extra_km: extra * EXAMPLE_KM,
      dominant_driver: 'rain',
      dominant_driver_display: 'Regen',
      components: [],
    };
  });
  return {
    distance_km: EXAMPLE_KM,
    conditions: {
      precipitation: RAIN.precipitation,
      temperature: RAIN.temperature,
      wind_speed: RAIN.windSpeed,
    },
    categories,
    component_count: 0,
  };
}

/** Wie weit die Teile vor der Fahrt noch kommen. */
export const EXAMPLE_REACH: { name: string; km: number; status: 'ok' | 'critical' }[] = [
  { name: 'Kette wachsen', km: 29, status: 'critical' },
  { name: 'Bremsbeläge hinten', km: 96, status: 'ok' },
  { name: 'Reifen vorne', km: 1340, status: 'ok' },
];
/** Ende der Achse. Was weiter reicht, läuft aus dem Bild. */
export const REACH_SCALE_KM = 120;

/** Abstand zur Grundposition „Bremsgriffe“ in Prozent. */
export const EXAMPLE_POSITIONS = [
  { name: 'Unterlenker', pct: -8, text: `rund 17 W weniger bei ${measure(36, 'speed')}` },
  { name: 'Oberlenker', pct: 6, text: `rund 13 W mehr bei ${measure(36, 'speed')}` },
];

/** Jeder Satz behält seine eigenen Kilometer. */
export const EXAMPLE_WHEELS = [
  { part: 'Reifen', off: 1180, on: 3420 },
  { part: 'Kassette', off: 2650, on: 5900 },
  { part: 'Bremsbeläge', off: 740, on: 1310 },
];
