/** Alle Wege im Radcomputer, an einer Stelle wie im NavigationService von Kudos Care. */
const BASE = '/app/radcomputer';

export const RC = {
  ride: `${BASE}/fahrt`,
  menu: `${BASE}/menue`,
  route: `${BASE}/menue/route`,
  training: `${BASE}/menue/training`,
  trainer: `${BASE}/menue/rolle`,
  save: `${BASE}/menue/speichern`,
  live: `${BASE}/menue/teilen`,
  watch: `${BASE}/menue/uhr`,
  settings: `${BASE}/menue/einstellungen`,
  dataPages: `${BASE}/menue/einstellungen/datenseiten`,
} as const;

/**
 * `state` beim Freischalten des Uploads. Der Strava-Callback von Kudos Care erkennt daran,
 * dass er danach zurück in den Radcomputer führen soll.
 */
export const RADCOMPUTER_GRANT_STATE = 'radcomputer';
