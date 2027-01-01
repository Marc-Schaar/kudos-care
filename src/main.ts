import { LANGUAGE, loadLanguage } from './app/core/i18n/language';
import { isNativeApp } from './app/core/native/native';

// Ohne `viewport-fit=cover` sind alle `env(safe-area-inset-*)` 0. In der Store-App rückt die
// native Hülle selbst ein (`contentInset` in capacitor.config.ts), dort zählte es doppelt.
if (!isNativeApp()) {
  document
    .querySelector('meta[name=viewport]')
    ?.setAttribute('content', 'width=device-width, initial-scale=1, viewport-fit=cover');
}

async function main(): Promise<void> {
  const texts = loadLanguage();
  // Viele Texte stehen in Konstanten und werden beim Laden der Datei übersetzt: dann müssen die
  // Übersetzungen schon da sein. Deutsch ist die Quellsprache und muss darauf nicht warten.
  if (LANGUAGE !== 'de') await texts;
  const app = import('./bootstrap');
  await texts;
  await (await app).start();
}

main().catch((err) => console.error(err));
