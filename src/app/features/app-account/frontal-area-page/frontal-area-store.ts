import { Injectable, computed, signal } from '@angular/core';

import { store } from '../../app-radcomputer/core/storage';
import { Shot, groupByPosition, noisePerShot } from './frontal-area';

const KEY = 'kudos.frontal-area.v1';

/**
 * Gemessene Silhouetten. Bleiben **nur auf diesem Gerät**: es sind Körperumrisse, und das Backend
 * braucht sie für nichts. Ein Umriss belegt wenige kB, der localStorage reicht für Hunderte.
 */
@Injectable({ providedIn: 'root' })
export class FrontalAreaStore {
  private readonly list = signal<Shot[]>(store.get<Shot[]>(KEY) ?? []);

  readonly shots = this.list.asReadonly();
  readonly groups = computed(() => groupByPosition(this.list()));
  readonly noise = computed(() => noisePerShot(this.groups()));

  /** `false`, wenn der Browser nichts mehr speichern kann; die Messung gilt dann bis zum Neuladen. */
  add(shot: Shot): boolean {
    this.list.update((shots) => [...shots, shot].sort((a, b) => a.takenAt - b.takenAt));
    return this.persist();
  }

  remove(id: string): boolean {
    this.list.update((shots) => shots.filter((s) => s.id !== id));
    return this.persist();
  }

  private persist(): boolean {
    return store.set(KEY, this.list());
  }
}
