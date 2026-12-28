import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/core/app';
import { appConfig } from './app/core/app.config';
import { isNativeApp } from './app/core/native/native';

// Ohne `viewport-fit=cover` sind alle `env(safe-area-inset-*)` 0. In der Store-App rückt die
// native Hülle selbst ein (`contentInset` in capacitor.config.ts), dort zählte es doppelt.
if (!isNativeApp()) {
  document
    .querySelector('meta[name=viewport]')
    ?.setAttribute('content', 'width=device-width, initial-scale=1, viewport-fit=cover');
}

bootstrapApplication(App, appConfig).catch((err) => console.error(err));
