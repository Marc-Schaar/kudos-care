import { Injectable, computed, inject, signal } from '@angular/core';

import { AeroLive } from './aero';
import { AudioFeedback } from './audio-feedback';
import { AeroPosition } from './models';
import { RideRecorder } from './ride-recorder';
import { Ticker } from './ticker';
import { Toasts } from './toasts';

/**
 * Reihenfolge des Positionstests: jede Position zweimal je Hälfte, die zweite Hälfte
 * gespiegelt (A-B-A-B | B-A-B-A). Zur Halbzeit dreht man um: so fährt jede Position in
 * beiden Richtungen, mit und gegen den Windfehler, und eine langsame Windänderung
 * verteilt sich auf alle gleich (siehe Plan „Positionstest“).
 */
export function testSequence(positions: readonly AeroPosition[]): AeroPosition[] {
  const half = [...positions, ...positions];
  return [...half, ...[...half].reverse()];
}

/** Blocklänge: bei zwei Positionen 2 min (16 min gesamt), bei mehr 90 s. */
export function blockSeconds(count: number): number {
  return count > 2 ? 90 : 120;
}

/**
 * Geführter Positionstest: sagt jeden Wechsel an und setzt die Marke selbst. Die
 * Auswertung macht danach die Fahrt-Seite in Kudos Care, mit denselben Regeln wie jede
 * andere Fahrt.
 */
@Injectable({ providedIn: 'root' })
export class AeroTest {
  private readonly ride = inject(RideRecorder);
  private readonly aero = inject(AeroLive);
  private readonly audio = inject(AudioFeedback);
  private readonly toasts = inject(Toasts);
  private readonly ticker = inject(Ticker);

  readonly active = signal(false);
  readonly index = signal(0);
  private readonly sequence = signal<AeroPosition[]>([]);
  private readonly blockStart = signal(0);
  private readonly blockS = signal(120);

  readonly block = computed(() => this.sequence()[this.index()] ?? null);
  readonly total = computed(() => this.sequence().length);
  readonly remainingS = computed(() =>
    Math.max(0, Math.ceil(this.blockS() - (this.ticker.now() - this.blockStart()) / 1000)),
  );

  constructor() {
    this.ticker.onTick((now) => this.advance(now));
  }

  /** `false`, wenn der Test nicht losgeht. */
  start(): boolean {
    if (this.aero.locked()) {
      this.toasts.show(
        $localize`Der Positionstest gehört zu Kudos Pro. Mehr im Benutzermenü unter Kudos Pro.`,
      );
      return false;
    }
    const positions = this.aero.positions();
    if (positions.length < 2) {
      this.toasts.show($localize`Für den Test braucht es mindestens zwei Positionen.`);
      return false;
    }
    this.ride.start();
    this.sequence.set(testSequence(positions));
    this.blockS.set(blockSeconds(positions.length));
    this.index.set(0);
    this.blockStart.set(Date.now());
    this.active.set(true);
    this.aero.choose(this.sequence()[0]);
    const minutes = Math.round((this.sequence().length * this.blockS()) / 60);
    this.audio.say(
      $localize`Positionstest, ${minutes}:minutes: Minuten. Gleichmäßig treten, auf flacher Strecke. ` +
        $localize`Zur Halbzeit umdrehen. Zuerst ${this.sequence()[0].name}:name:.`,
    );
    return true;
  }

  stop(finished = false): void {
    if (!this.active()) return;
    this.active.set(false);
    this.audio.say(
      finished
        ? $localize`Positionstest fertig. Auswertung nach dem Speichern.`
        : $localize`Positionstest beendet.`,
    );
    this.toasts.show(
      finished
        ? $localize`Positionstest fertig. Nach dem Speichern zeigt die Fahrt-Seite den Vergleich.`
        : $localize`Positionstest beendet.`,
      5000,
    );
  }

  private advance(now: number): void {
    if (!this.active() || this.ride.status() !== 'running') return;
    if ((now - this.blockStart()) / 1000 < this.blockS()) return;
    const next = this.index() + 1;
    if (next >= this.sequence().length) {
      this.stop(true);
      return;
    }
    this.index.set(next);
    this.blockStart.set(now);
    const position = this.sequence()[next];
    this.aero.choose(position);
    const halfway = next === this.sequence().length / 2;
    this.audio.say(
      halfway
        ? $localize`Halbzeit, jetzt umdrehen. ${position.name}:name:.`
        : $localize`Jetzt ${position.name}:name:.`,
      {
        tone: 'go',
      },
    );
  }
}
