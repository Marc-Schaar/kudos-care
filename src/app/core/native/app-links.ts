import { NgZone } from '@angular/core';
import { Router } from '@angular/router';
import { App as CapacitorApp } from '@capacitor/app';

import { environment } from '../../../environments/environment';
import { isNativeApp } from './native';
import { isFileUrl, readOpenedFile } from './opened-file';

/** `null`: da war eine Datei, aber sie ließ sich nicht lesen. */
type OnFile = (file: File | null) => void;

/**
 * Store-App: App Links (Strava-Rückleitung, Anmeldelinks aus Mails) landen als
 * `appUrlOpen` hier und werden auf dieselbe Route geleitet, die im Browser die Seite
 * öffnen würde. Auf demselben Weg kommen Fahrten und Strecken, die jemand in einer anderen App mit
 * Kudos Care öffnet. Was die App übernimmt, steht im AndroidManifest und in der Info.plist.
 */
export function listenForAppLinks(router: Router, zone: NgZone, onFile: OnFile): void {
  if (!isNativeApp()) return;
  void CapacitorApp.addListener('appUrlOpen', ({ url }) => {
    if (isFileUrl(url)) {
      readOpenedFile(url).then(
        (file) => zone.run(() => onFile(file)),
        () => zone.run(() => onFile(null)),
      );
      return;
    }
    const target = routeFor(url);
    if (target) zone.run(() => void router.navigateByUrl(target));
  });
}

/** Pfad samt Query, wenn die Adresse zu unserer Domain gehört — sonst null. */
export function routeFor(url: string): string | null {
  try {
    const link = new URL(url);
    const ours = new URL(environment.redirectUrl);
    if (link.host !== ours.host) return null;
    return `${link.pathname}${link.search}`;
  } catch {
    return null;
  }
}
