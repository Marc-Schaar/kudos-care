/**
 * Gewicht aus einem Eingabefeld: „8,4“ -> 8.4, leer -> `null` (keine Angabe),
 * Unsinn oder außerhalb von `min`..`max` -> `undefined`. Genutzt für Rad- und Fahrergewicht.
 */
export function parseWeight(text: string, min = 3, max = 40): number | null | undefined {
  const raw = text.trim().replace(',', '.');
  if (!raw) return null;
  const value = Number(raw);
  return Number.isFinite(value) && value >= min && value <= max ? value : undefined;
}
