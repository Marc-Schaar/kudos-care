import { bootstrapApplication } from '@angular/platform-browser';

import { App } from './app/core/app';
import { appConfig } from './app/core/app.config';

/** Eigene Datei, damit die App erst geladen wird, wenn die Texte da sind (siehe `main.ts`). */
export const start = () => bootstrapApplication(App, appConfig);
