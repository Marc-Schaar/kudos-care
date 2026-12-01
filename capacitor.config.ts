import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Store-Apps um die bestehende Angular-App (Plan: docs/plaene/monetarisierung.md, Abschnitt 5).
 * Die Seiten liegen in der App (offline nutzbar, wichtig für den Radcomputer unterwegs),
 * die API auf dem Server. Gebaut mit `npm run build:app`, Konfiguration `app`.
 * Die nativen Projekte liegen gebündelt unter `native/` statt im Wurzelordner.
 */
const config: CapacitorConfig = {
  appId: 'com.marcschaar.kudoscare',
  appName: 'Kudos Care',
  webDir: 'dist/kudos-care/browser',
  android: {
    path: 'native/android',
    // Die Seiten kommen von https://localhost; die API erlaubt diese Herkunft per CORS.
    allowMixedContent: false,
  },
  ios: {
    path: 'native/ios',
    // Unter iOS kommen die Seiten von capacitor://localhost (auch per CORS erlaubt).
    contentInset: 'always',
  },
  server: {
    androidScheme: 'https',
  },
};

export default config;
