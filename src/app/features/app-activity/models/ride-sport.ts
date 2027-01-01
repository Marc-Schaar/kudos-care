/**
 * Steht in der Datei, dass es eine Radfahrt war? **Kopie** von
 * `kudos_care_backend/app_dashboard/api/ride_sport.py`, dort nachziehen: der Server entscheidet,
 * die App fragt nur vorher, damit Läufe gar nicht erst hochgeladen werden.
 */
export type SportKind = 'cycling' | 'other' | 'unknown';

const SAYS_NOTHING = new Set(['', 'generic', 'other', 'default', 'unknown', 'all', '0']);
/** Stravas GPX-Dateien nannten die Sportart lange als Zahl. */
const STRAVA_RIDE = '1';
const MOTOR = /motor(_|\s)?(cycl|bik)/;
const BY_BIKE =
  /cycl|bik|v[eé]lo|cicl|bici|radfahr|radsport|rennrad|mtb|gravel|(^|[^a-z])e?ride($|[^a-z])/;

export function sportKind(sport: string | null | undefined): SportKind {
  const value = (sport ?? '').trim().toLowerCase();
  if (SAYS_NOTHING.has(value)) return 'unknown';
  if (value === STRAVA_RIDE) return 'cycling';
  if (MOTOR.test(value)) return 'other';
  return BY_BIKE.test(value) ? 'cycling' : 'other';
}
