import { toMetric } from '../units/units';

/**
 * Gewicht in kg aus einem Eingabefeld (je nach Einstellung kg oder Pfund): „8,4“ -> 8.4, leer -> `null` (keine Angabe),
 * Unsinn oder außerhalb von `min`..`max` -> `undefined`. Genutzt für Rad- und Fahrergewicht.
 */
export function parseWeight(text: string, min = 3, max = 40): number | null | undefined {
  const raw = text.trim().replace(',', '.');
  if (!raw) return null;
  const kg = Math.round(toMetric(Number(raw), 'weight') * 100) / 100;
  return Number.isFinite(kg) && kg >= min && kg <= max ? kg : undefined;
}
