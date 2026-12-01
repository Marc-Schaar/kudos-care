import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Store-App um die bestehende Angular-App (Plan: docs/plan-monetarisierung.md, Abschnitt 5).
 * Die Seiten liegen in der App (offline nutzbar, wichtig für den Radcomputer unterwegs),
 * die API auf dem Server. Gebaut mit `npm run build:app`, Konfiguration `app`.
 */
const config: CapacitorConfig = {
  appId: 'com.marcschaar.kudoscare',
  appName: 'Kudos Care',
  webDir: 'dist/kudos-care/browser',
  android: {
    // Die Seiten kommen von https://localhost; die API erlaubt diese Herkunft per CORS.
    allowMixedContent: false,
  },
  server: {
    androidScheme: 'https',
  },
};

export default config;
