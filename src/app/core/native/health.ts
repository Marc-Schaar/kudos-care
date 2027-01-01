import { InjectionToken } from '@angular/core';
import { Capacitor, registerPlugin } from '@capacitor/core';

import { isNativeApp } from './native';

/**
 * Radfahrten aus den Gesundheitsdaten des Telefons: Apple Health auf dem iPhone, Health Connect auf
 * Android. Dort legen Uhren und andere Apps ab, was sie aufzeichnen. Die Plugins liegen in der App
 * selbst (`HealthPlugin.swift`, `HealthPlugin.kt`), weil die fertigen keine Strecken hergeben.
 *
 * Gelesen werden nur Radfahrten mit Zeit, Kilometern und Strecke, keine Gesundheitswerte.
 */
export type HealthKind = 'apple_health' | 'health_connect';

/** Produktnamen, in jeder Sprache gleich. */
export const HEALTH_NAME: Record<HealthKind, string> = {
  apple_health: 'Apple Health',
  health_connect: 'Health Connect',
};

export interface HealthState {
  /** `update`: Health Connect fehlt oder ist zu alt (bis Android 13 eine App aus dem Play Store). */
  available: 'yes' | 'update' | 'no';
  /**
   * Darf die App lesen? Auf dem iPhone nur, ob schon gefragt wurde: eine Ablehnung verrät iOS
   * nicht, dann ist die Liste leer.
   */
  allowed: boolean;
  /** Auch Fahrten, die älter sind als 30 Tage vor der Freigabe? Auf dem iPhone immer. */
  history: boolean;
}

export interface HealthRide {
  id: string;
  /** Millisekunden. */
  start: number;
  end: number;
  /** Sekunden ohne Pausen. */
  active: number;
  /** 0, wenn die andere App keine Kilometer angibt. */
  meters: number;
  title: string;
  /** Name der App oder Uhr, auf Android der Paketname. */
  app: string;
  indoor: boolean;
  /** Es gibt eine Strecke. Auf Android heißt das noch nicht, dass die App sie lesen darf. */
  route: boolean;
}

/** Zeit (ms), Breite, Länge, Höhe (m). */
export type HealthPoint = [number, number, number, number | null];

export interface HealthRoute {
  /** `ask`: gibt es, ist aber nicht freigegeben (nur Android). */
  state: 'ok' | 'none' | 'ask';
  points: HealthPoint[];
}

export interface HealthPlugin {
  status(): Promise<HealthState>;
  /** Öffnet das Fenster mit den Freigaben, solange noch etwas offen ist. */
  connect(): Promise<HealthState>;
  rides(options: { since: number }): Promise<{ rides: HealthRide[] }>;
  route(options: { id: string }): Promise<HealthRoute>;
  /** Nur Android: fragt nach dieser Strecke, im selben Fenster lassen sich alle freigeben. */
  allowRoutes(options: { id: string }): Promise<HealthState>;
}

/** Womit das Plugin sagt, dass Health Connect gerade nicht öfter gelesen werden darf. */
export const HEALTH_BUSY = 'BUSY';

/** Im Browser `null`. */
export const HEALTH = new InjectionToken<{ kind: HealthKind; plugin: HealthPlugin } | null>(
  'HEALTH',
  {
    providedIn: 'root',
    factory: () =>
      isNativeApp()
        ? {
            kind: Capacitor.getPlatform() === 'ios' ? 'apple_health' : 'health_connect',
            plugin: registerPlugin<HealthPlugin>('Health'),
          }
        : null,
  },
);
