import { computed, Injectable, signal } from '@angular/core';

/** Weiß, ob gerade eine Bühne steht: die Kopfzeile der Navigation liegt dann im Bild. */
@Injectable({ providedIn: 'root' })
export class StageState {
  /** Ein Zähler, weil beim Seitenwechsel kurz zwei Bühnen da sein können. */
  private readonly count = signal(0);

  readonly present = computed(() => this.count() > 0);

  /** Meldet eine Bühne an und gibt die Abmeldung zurück. */
  enter(): () => void {
    this.count.update((n) => n + 1);
    return () => this.count.update((n) => n - 1);
  }
}
