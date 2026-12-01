/**
 * Store-App (Capacitor, `npm run build:app`). Die Seiten liegen in der App, die API auf dem
 * Server — `apiUrl` ist deshalb absolut. Angemeldet wird über den Session-Header statt
 * Cookies (`core/interceptors/app-session-interceptor`, Backend `app_auth/app_session.py`).
 */
export const environment = {
  production: true,
  apiUrl: 'https://kudoscare.marc-schaar.com/api',
  /** Strava leitet hierhin zurück; Android öffnet die Adresse per App Link in der App. */
  redirectUrl: 'https://kudoscare.marc-schaar.com',
  clientID: 249812,
  devLoginEnabled: false,
};
