import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { NavigationService } from '../../../shared/services/navigation-service/navigation-service';
import { num } from '../core/format';
import { TrainerMount } from '../core/models';
import { RC } from '../core/paths';
import { RideRecorder } from '../core/ride-recorder';
import { Sensors } from '../core/sensors';
import { SettingsStore } from '../core/settings-store';
import { Trainer } from '../core/trainer';
import { SubHeader } from '../menu/sub-header';
import { TrainerControl } from './trainer-control';

/** Rolle verbinden und einstellen. Das Training selbst liegt auf der Trainingsseite. */
@Component({
  selector: 'rc-trainer-page',
  imports: [SubHeader, RouterLink],
  templateUrl: './trainer-page.html',
  styles: `
    :host {
      display: block;
      height: 100%;
    }
    .state {
      display: flex;
      align-items: center;
      gap: 10px;
      font-size: var(--t-l);
      line-height: 1.35;
    }
  `,
})
export class TrainerPage {
  protected readonly rc = RC;
  protected readonly nav = inject(NavigationService);
  protected readonly trainer = inject(Trainer);
  protected readonly control = inject(TrainerControl);
  protected readonly ride = inject(RideRecorder);
  protected readonly settings = inject(SettingsStore);
  private readonly sensors = inject(Sensors);
  protected readonly supported = this.sensors.supported;

  protected readonly stateText = computed(() => {
    const state = this.trainer.state();
    if (state === 'busy') return $localize`Verbindet …`;
    if (state !== 'on') return $localize`Nicht verbunden`;
    const power = this.sensors.power();
    const values = power == null ? '' : `, ${num(power)} W`;
    return $localize`${this.trainer.name() || $localize`Rolle`}:name: verbunden${values}:values:`;
  });
  constructor() {
    void this.trainer.resume();
  }

  /** Drinnen/draußen lässt sich nur wechseln, solange noch keine Strecke da ist. */
  protected readonly canSwitch = computed(() => this.ride.canSwitchIndoor());

  protected setIndoor(event: Event): void {
    this.ride.setIndoor((event.target as HTMLInputElement).checked);
  }

  protected setErg(event: Event): void {
    this.control.setEnabled((event.target as HTMLInputElement).checked);
  }

  protected setMount(event: Event): void {
    const trainerMount = (event.target as HTMLSelectElement).value as TrainerMount;
    this.settings.patch({ trainerMount });
  }
}
