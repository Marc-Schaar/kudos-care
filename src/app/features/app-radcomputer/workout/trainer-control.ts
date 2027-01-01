import { Injectable, computed, inject, signal } from '@angular/core';

import { StravaService } from '../../../shared/services/strava-service/strava-service';
import { clamp } from '../core/format';
import { RideRecorder } from '../core/ride-recorder';
import { Sensors } from '../core/sensors';
import { store } from '../core/storage';
import { Ticker } from '../core/ticker';
import { Toasts } from '../core/toasts';
import { Trainer } from '../core/trainer';
import { WorkoutPlayer } from './workout-player';

const KEY = 'radcomputer.erg.v1';
/** So lange braucht das Ziel nach dem Antreten bis zur vollen Leistung. */
const EASE_MS = 8000;
const EASE_FROM = 0.5;
/** Dieselbe Vorgabe gelegentlich wiederholen, falls die Rolle sie verloren hat. */
const REPEAT_MS = 10_000;
/** Erst nach so vielen erfolglosen Sekunden melden. */
const FAIL_TICKS = 5;

/**
 * Verbindet Training und Rolle (ERG): hält die Zielleistung des laufenden Schritts.
 *
 * Losgelassen wird die Rolle, sobald nichts vorgegeben ist: freier Schritt, Pause, Ende
 * oder wenn man aufhört zu treten. Letzteres ist wichtig: im ERG-Modus erhöht die Rolle
 * den Widerstand, je langsamer man tritt, und beim Antreten stünde man vor einer Wand.
 * Danach kommt das Ziel deshalb über `EASE_MS` zurück.
 */
@Injectable({ providedIn: 'root' })
export class TrainerControl {
  private readonly trainer = inject(Trainer);
  private readonly player = inject(WorkoutPlayer);
  private readonly ride = inject(RideRecorder);
  private readonly sensors = inject(Sensors);
  private readonly toasts = inject(Toasts);
  private readonly kudos = inject(StravaService);

  readonly enabled = signal(store.get<boolean>(KEY) ?? true);
  /** Wie beim Aero-Vergleich: gesperrt nur bei einem klaren Nein, offline läuft es weiter. */
  readonly locked = computed(() => this.kudos.user()?.pro === false);
  /** Steuert Kudos Care die Rolle in diesem Training? */
  readonly active = computed(
    () =>
      this.enabled() &&
      !this.locked() &&
      this.trainer.state() === 'on' &&
      this.trainer.controllable(),
  );

  /** Wir haben eine Vorgabe geschickt und müssen sie auch wieder aufheben. */
  private holding = false;
  private easeStart: number | null = null;
  private sentAt = 0;
  private failTicks = 0;

  constructor() {
    inject(Ticker).onTick((now) => this.tick(now));
  }

  setEnabled(on: boolean): void {
    this.enabled.set(on);
    store.set(KEY, on);
  }

  private tick(now: number): void {
    if (this.trainer.state() !== 'on' || !this.trainer.controllable()) {
      this.easeStart = null; // nach einem Abriss wieder sanft einsteigen
      return;
    }
    const target = this.target();
    if (target == null) {
      this.easeStart = null;
      if (this.holding) {
        this.trainer.setLoad({ mode: 'free' });
        // Erst loslassen, wenn die Rolle es bestätigt hat.
        if (this.trainer.applied()?.mode === 'free') this.holding = false;
      }
      this.failTicks = 0;
      return;
    }
    this.easeStart ??= now;
    const ease = clamp(
      EASE_FROM + ((1 - EASE_FROM) * (now - this.easeStart)) / EASE_MS,
      EASE_FROM,
      1,
    );
    this.holding = true;
    const repeat = now - this.sentAt >= REPEAT_MS;
    if (repeat) this.sentAt = now;
    this.trainer.setLoad({ mode: 'erg', watts: target * ease }, repeat);
    this.reportFailure();
  }

  private target(): number | null {
    const riding =
      this.active() &&
      this.player.status() === 'running' &&
      this.ride.displayState() === 'running' &&
      this.sensors.pedalling() !== false;
    return riding ? this.player.targetW() : null;
  }

  private reportFailure(): void {
    this.failTicks = this.trainer.failing() ? this.failTicks + 1 : 0;
    if (this.failTicks === FAIL_TICKS)
      this.toasts.show(
        $localize`Die Rolle nimmt die Vorgabe nicht an. Fahr nach der Anzeige weiter.`,
        6000,
      );
  }
}
