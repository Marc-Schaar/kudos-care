import { InjectionToken } from '@angular/core';
import { Capacitor, PluginListenerHandle, registerPlugin } from '@capacitor/core';

import { isNativeApp } from './native';

/**
 * Verbindung zu Kudos Care auf der Apple Watch. Das Plugin liegt in der App (`WatchPlugin.swift`) und
 * trägt nur JSON hin und her; was darin steht, bestimmen `app-radcomputer/core/watch-face.ts` und
 * `native/ios/App/KudosWatch/Face.swift`.
 */
export interface WatchState {
  /** Mit diesem iPhone ist eine Apple Watch gekoppelt. */
  paired: boolean;
  /** Kudos Care ist auf der Uhr installiert. */
  installed: boolean;
  /** Die Uhr-App ist offen oder misst gerade den Puls: Nachrichten kommen sofort an. */
  reachable: boolean;
}

export interface WatchPlugin {
  status(): Promise<WatchState>;
  /** Öffnet Kudos Care auf der Uhr. Scheitert, wenn sie aus, zu weit weg oder nicht entsperrt ist. */
  open(options: { indoor: boolean }): Promise<void>;
  /** `lasting`: kommt auch später noch an, wenn die Uhr gerade nicht zuhört. Nur das letzte zählt. */
  send(options: { json: string; lasting: boolean }): Promise<void>;
  addListener(name: 'state', listener: (state: WatchState) => void): Promise<PluginListenerHandle>;
  addListener(
    name: 'message',
    listener: (message: { json: string }) => void,
  ): Promise<PluginListenerHandle>;
}

/** Nur in der iPhone-App, sonst `null`. */
export const WATCH = new InjectionToken<WatchPlugin | null>('WATCH', {
  providedIn: 'root',
  factory: () =>
    isNativeApp() && Capacitor.getPlatform() === 'ios'
      ? registerPlugin<WatchPlugin>('Watch')
      : null,
});
