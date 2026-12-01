/**
 * Der Sitzungsschlüssel der Store-App (Backend `app_auth/app_session.py`). Liegt im
 * `localStorage` der WebView, der bleibt in der App über Neustarts erhalten.
 */
const KEY = 'kudos.appSession';

export const APP_CLIENT_HEADER = 'X-Kudos-Client';
export const APP_SESSION_HEADER = 'X-Kudos-Session';

export function readAppSession(): string {
  try {
    return localStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
}

/** Leer heißt abgemeldet: dann wird der Schlüssel entfernt. */
export function storeAppSession(value: string): void {
  try {
    if (value) localStorage.setItem(KEY, value);
    else localStorage.removeItem(KEY);
  } catch {
    // ohne Speicher bleibt die App nur bis zum Neustart angemeldet
  }
}
