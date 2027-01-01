import { Injectable, computed, inject, signal } from '@angular/core';

import { StravaService } from '../../../shared/services/strava-service/strava-service';
import { syncWithAccount } from './account-sync';
import { store } from './storage';
import { KudosBike, Strava } from './strava';

/** Zuletzt gewähltes Rad (Kudos-Id): Wer pendelt, fährt fast immer dasselbe. */
const LAST_BIKE_KEY = 'radcomputer.lastBikeId';
/** Die Räder vom letzten Mal, damit die Aero-Anzeige auch im Funkloch mit dem richtigen rechnet. */
const BIKES_KEY = 'radcomputer.bikes';

/**
 * Welches Rad gerade gefahren wird: das zuletzt gewählte, sonst das einzige. Die Speichern-Seite
 * schlägt es vor, die Aero-Anzeige nimmt Gewicht und Rollwiderstand daraus.
 */
@Injectable({ providedIn: 'root' })
export class RideBike {
  private readonly strava = inject(Strava);
  private readonly kudos = inject(StravaService);

  readonly bikes = signal<KudosBike[]>(store.get<KudosBike[]>(BIKES_KEY) ?? []);
  /** Ob die Liste vom Server kommt: nur dann heißt „leer“ auch, dass es kein Rad gibt. */
  readonly state = signal<'loading' | 'ok' | 'failed'>('loading');
  private loading: Promise<void> | null = null;
  private readonly lastId = signal(store.get<number>(LAST_BIKE_KEY));

  readonly current = computed<KudosBike | null>(() => {
    const bikes = this.bikes();
    return bikes.find((b) => b.id === this.lastId()) ?? (bikes.length === 1 ? bikes[0] : null);
  });

  constructor() {
    // Meldet sich unterwegs jemand an, sind dessen Räder gleich da. Nach dem Abmelden keine mehr.
    syncWithAccount(
      () => void this.load(),
      () => {
        this.bikes.set([]);
        store.del(BIKES_KEY);
      },
    );
  }

  /** Lädt die Räder neu; ohne Netz bleiben die vom letzten Mal stehen. */
  load(): Promise<void> {
    if (this.kudos.signedOut()) return Promise.resolve();
    this.loading ??= this.fetch().finally(() => (this.loading = null));
    return this.loading;
  }

  private async fetch(): Promise<void> {
    try {
      const bikes = await this.strava.bikes();
      this.bikes.set(bikes);
      this.state.set('ok');
      // Nur, was gebraucht wird: die Antwort enthält je Rad deutlich mehr.
      store.set(
        BIKES_KEY,
        bikes.map(({ id, strava_bike_id, name, bike_type, retired, weight_kg, brakes }) => ({
          id,
          strava_bike_id,
          name,
          bike_type,
          retired,
          weight_kg,
          brakes,
        })),
      );
    } catch {
      // Die gemerkten Räder reichen.
      this.state.set('failed');
    }
  }

  use(id: number): void {
    this.lastId.set(id);
    store.set(LAST_BIKE_KEY, id);
  }
}
