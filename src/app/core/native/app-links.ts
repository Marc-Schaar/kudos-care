import { NgZone } from '@angular/core';
import { Router } from '@angular/router';
import { App as CapacitorApp } from '@capacitor/app';

import { environment } from '../../../environments/environment';
import { isNativeApp } from './native';

/**
 * Store-App: App Links (Strava-Rückleitung, Anmeldelinks aus Mails) landen als
 * `appUrlOpen` hier und werden auf dieselbe Route geleitet, die im Browser die Seite
 * öffnen würde. Welche Adressen die App übernimmt, steht im AndroidManifest.
 */
export function listenForAppLinks(router: Router, zone: NgZone): void {
  if (!isNativeApp()) return;
  void CapacitorApp.addListener('appUrlOpen', ({ url }) => {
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
