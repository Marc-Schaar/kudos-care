import { Component, computed, inject, output } from '@angular/core';

import { RideRecorder } from '../core/ride-recorder';
import { WorkoutPlayer } from './workout-player';

/**
 * Startknöpfe eines geladenen Trainings. Steht noch nicht fest, wo gefahren wird, fragt der
 * Start danach: auf der Rolle braucht es keinen Standort, und die Abfrage des Handys käme sonst,
 * bevor eine Rolle verbunden ist.
 */
@Component({
  selector: 'rc-workout-start',
  template: `
    @if (choose()) {
      <button type="button" class="btn primary" (click)="start(true)">Auf der Rolle starten</button>
      <button type="button" class="btn" (click)="start(false)">Draußen starten</button>
    } @else {
      <button type="button" class="btn primary" (click)="start(ride.indoor())">
        {{ player.status() === 'done' ? 'Noch einmal starten' : 'Training starten' }}
      </button>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 8px;
    }
  `,
})
export class WorkoutStart {
  protected readonly player = inject(WorkoutPlayer);
  protected readonly ride = inject(RideRecorder);
  readonly started = output<void>();

  /** Mit verbundener Rolle oder schon gefahrener Strecke ist es entschieden. */
  protected readonly choose = computed(() => !this.ride.indoor() && this.ride.canSwitchIndoor());

  protected start(indoor: boolean): void {
    this.ride.setIndoor(indoor);
    this.player.start();
    this.started.emit();
  }
}
