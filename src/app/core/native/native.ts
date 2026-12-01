import { InjectionToken } from '@angular/core';
import { Capacitor } from '@capacitor/core';

/**
 * Läuft die App als Store-App (Capacitor) statt im Browser? Dort gelten andere Wege für
 * Anmeldung (Session-Header statt Cookie), GPS (im Hintergrund) und Bluetooth (nativ statt
 * Web Bluetooth). Im Browser und in Tests immer false.
 */
export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

/** Dasselbe als Token, damit Interceptoren es in Tests überschreiben lassen. */
export const IS_NATIVE_APP = new InjectionToken<boolean>('IS_NATIVE_APP', {
  providedIn: 'root',
  factory: isNativeApp,
});
