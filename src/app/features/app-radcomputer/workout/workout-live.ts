import { percent } from '../../../shared/units/units';
import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { fmtTime, num } from '../core/format';
import { RideRecorder } from '../core/ride-recorder';
import { Sensors } from '../core/sensors';
import { SettingsStore } from '../core/settings-store';
import { Trainer } from '../core/trainer';
import { WorkoutChart } from './workout-chart';
import { Compliance } from './workout-models';
import { TrainerControl } from './trainer-control';
import { WorkoutPlayer, describeTarget } from './workout-player';
import { WorkoutStart } from './workout-start';
import { RC } from '../core/paths';

const VERDICT: Record<Compliance, string> = {
  none: '',
  low: $localize`zu niedrig`,
  ok: $localize`im Ziel`,
  high: $localize`zu hoch`,
};

/** Trainingsseite der Fahrt. Laden und Auswählen geschieht im Menü unter „Training“. */
@Component({
  selector: 'rc-workout-live',
  imports: [WorkoutChart, WorkoutStart, RouterLink],
  templateUrl: './workout-live.html',
  styleUrl: './workout-live.css',
})
export class WorkoutLive {
  protected readonly rc = RC;
  protected readonly player = inject(WorkoutPlayer);
  protected readonly settings = inject(SettingsStore);
  private readonly ride = inject(RideRecorder);
  private readonly sensors = inject(Sensors);
  protected readonly trainer = inject(Trainer);
  private readonly control = inject(TrainerControl);

  protected readonly intensity = computed(() => percent(Math.round(this.player.intensity() * 100)));
  /** Was die Rolle gerade tut; `null`, wenn keine im Spiel ist. */
  protected readonly trainerText = computed(() => {
    const state = this.trainer.state();
    if (state === 'busy') return $localize`Rolle: Verbindung weg, verbindet neu …`;
    if (state !== 'on' || !this.trainer.controllable()) return null;
    if (this.control.locked()) return $localize`Rolle steuern gehört zu Kudos Pro`;
    if (!this.control.enabled()) return $localize`Rolle: Steuerung aus`;
    if (this.trainer.failing()) return $localize`Rolle nimmt die Vorgabe nicht an`;
    const load = this.trainer.applied();
    return load?.mode === 'erg'
      ? $localize`Rolle hält ${load.watts}:watts: W`
      : $localize`Rolle läuft frei`;
  });

  /** Sonst steht oben schon der große Knopf „Rolle verbinden“. */
  protected readonly noTrainer = computed(
    () => this.ride.indoor() && this.trainer.state() === 'off' && !this.ride.trainerMissing(),
  );

  protected readonly fmtTime = fmtTime;
  protected readonly describeTarget = describeTarget;

  protected readonly remaining = computed(() => fmtTime(this.player.stepRemainingS() * 1000));
  protected readonly targetText = computed(() => {
    const range = this.player.range();
    return range ? `${range.low}–${range.high}` : $localize`frei`;
  });
  protected readonly targetNote = computed(() => {
    const target = this.player.targetW();
    return target == null ? $localize`ohne Vorgabe` : $localize`Mitte ${target}:target: W`;
  });
  protected readonly power = computed(() => num(this.sensors.power3s()));
  protected readonly verdict = computed(() => {
    const compliance = this.player.compliance();
    const range = this.player.range();
    const power = this.sensors.power3s();
    if (compliance === 'low' && range && power != null)
      return $localize`${VERDICT.low}:low:, ${Math.round(range.low - power)}:low2: W fehlen`;
    if (compliance === 'high' && range && power != null)
      return $localize`${VERDICT.high}:high:, ${Math.round(power - range.high)}:power: W drüber`;
    return VERDICT[compliance];
  });
  protected readonly stepCount = computed(
    () => `${this.player.stepIndex() + 1}/${this.player.workout()?.steps.length ?? 0}`,
  );
  protected readonly clockStopped = computed(
    () => this.player.status() === 'running' && this.ride.displayState() !== 'running',
  );
}
