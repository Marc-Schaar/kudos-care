import { UnitPipe } from '../../../shared/units/measure-pipe';
import { measure } from '../../../shared/units/units';
import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { fmtDistance, fmtTime, num, shown } from '../core/format';
import { RideOutbox } from '../../../shared/services/ride-outbox/ride-outbox';
import { Gps } from '../core/gps';
import { LiveShare } from '../core/live-share';
import { AudioMode, RideDisplayState, Settings, SensorState } from '../core/models';
import { RideRecorder } from '../core/ride-recorder';
import { Sensors } from '../core/sensors';
import { SettingsStore } from '../core/settings-store';
import { Strava } from '../core/strava';
import { Toasts } from '../core/toasts';
import { TouchLock } from '../core/touch-lock';
import { Trainer } from '../core/trainer';
import { WatchLink } from '../core/watch-link';
import { RouteGuide } from '../nav/route-guide';
import { effectivePages } from '../ride/fields';
import { WorkoutPlayer } from '../workout/workout-player';
import { RC } from '../core/paths';
import { NavigationService } from '../../../shared/services/navigation-service/navigation-service';

const SENSOR_TEXT: Record<SensorState, string> = {
  off: $localize`Tippen zum Verbinden`,
  busy: $localize`sucht …`,
  on: $localize`verbunden`,
  err: $localize`Fehler, erneut tippen`,
};

const AUDIO_TEXT: Record<AudioMode, string> = {
  speech: $localize`Ansagen`,
  beep: $localize`nur Töne`,
  off: $localize`Ton aus`,
};

const RIDE_STATE_TEXT: Record<RideDisplayState, string> = {
  idle: $localize`Bereit`,
  running: $localize`Aufnahme läuft`,
  auto: $localize`Auto-Pause`,
  paused: $localize`Pausiert`,
};

type DisplayToggle = keyof Pick<Settings, 'showStatusBar' | 'showControls'>;

/** Menü wie am Edge: eine Liste, jeder Eintrag führt auf eine eigene Seite. */
@Component({
  selector: 'rc-menu-page',
  imports: [RouterLink, UnitPipe],
  templateUrl: './menu-page.html',
  styleUrl: './menu-page.css',
})
export class MenuPage {
  protected readonly rc = RC;
  protected readonly kudos = inject(NavigationService);
  protected readonly settings = inject(SettingsStore);
  protected readonly sensors = inject(Sensors);
  protected readonly gps = inject(Gps);
  protected readonly strava = inject(Strava);
  protected readonly ride = inject(RideRecorder);
  protected readonly guide = inject(RouteGuide);
  protected readonly player = inject(WorkoutPlayer);
  private readonly toasts = inject(Toasts);
  private readonly router = inject(Router);
  protected readonly lock = inject(TouchLock);
  protected readonly outbox = inject(RideOutbox);
  protected readonly live = inject(LiveShare);
  protected readonly watch = inject(WatchLink);

  protected readonly pwrState = this.sensors.state('pwr');
  protected readonly hrState = this.sensors.state('hr');
  protected readonly hrText = computed(() =>
    this.sensors.hrFromWatch() ? $localize`von der Apple Watch` : SENSOR_TEXT[this.hrState()],
  );
  protected readonly sensorText = SENSOR_TEXT;

  protected readonly rideState = this.ride.displayState;
  protected readonly rideStateText = computed(() => RIDE_STATE_TEXT[this.ride.displayState()]);
  protected readonly rideTime = computed(() => fmtTime(this.ride.stats().movingMs));
  protected readonly rideKm = computed(() =>
    shown(this.ride.stats().distanceM / 1000, 'distance', 1),
  );

  protected readonly gpsText = computed(() => {
    const acc = this.gps.accuracy();
    if (this.gps.simulated) return $localize`Demo`;
    return this.gps.state() === 'on' && acc != null
      ? $localize`verbunden, ±${measure(acc, 'height')}:accuracy:`
      : SENSOR_TEXT[this.gps.state()];
  });
  protected readonly routeText = computed(() => {
    const route = this.guide.route();
    return route
      ? `${route.name}, ${fmtDistance(route.lengthM)}`
      : $localize`GPX laden, Ziel suchen, Strava-Routen`;
  });
  protected readonly liveText = computed(() => {
    if (!this.live.share()) return $localize`Ein Link für die, die auf dich warten`;
    return this.live.active()
      ? $localize`Wer den Link hat, sieht dich gerade`
      : $localize`Ab dem Start, für alle mit dem Link`;
  });
  protected readonly watchText = computed(() => {
    if (!this.watch.installed()) return $localize`Noch nicht auf deiner Uhr`;
    return this.watch.connected()
      ? $localize`verbunden`
      : $localize`Puls, Abbiegen und Tasten am Handgelenk`;
  });
  protected readonly workoutText = computed(() => {
    const workout = this.player.workout();
    if (!workout) return $localize`Trainingsdatei laden`;
    return this.player.status() === 'running'
      ? $localize`${workout.name}:name: läuft`
      : workout.name;
  });
  protected readonly trainer = inject(Trainer);
  protected readonly trainerOn = computed(() => this.trainer.state() === 'on');
  protected readonly trainerText = computed(() => {
    if (this.trainerOn())
      return $localize`${this.trainer.name() || $localize`Rolle`}:name: verbunden`;
    return this.trainer.state() === 'busy'
      ? $localize`verbindet …`
      : $localize`Verbinden, Watt vorgeben lassen`;
  });
  protected readonly saveText = computed(() => {
    const kept = this.outbox.count();
    if (!this.ride.hasData()) {
      if (!kept) return $localize`Noch nichts aufgezeichnet`;
      return kept === 1
        ? $localize`1 Fahrt nur auf diesem Handy`
        : $localize`${kept}:kept: Fahrten nur auf diesem Handy`;
    }
    const stats = this.ride.stats();
    return `${fmtTime(stats.movingMs)}, ${measure(stats.distanceM / 1000, 'distance', 1, 1)}`;
  });
  /** Wie die anderen Einträge: der aktuelle Stand statt einer Inhaltsangabe. */
  protected readonly settingsText = computed(() => {
    const s = this.settings.value();
    const pages = effectivePages(s.dataPages).length;
    const parts = [
      s.theme === 'night' ? $localize`Nacht` : $localize`Tag`,
      `${pages} ${pages === 1 ? $localize`Datenseite` : $localize`Datenseiten`}`,
      AUDIO_TEXT[s.audio],
    ];
    if (!this.strava.guest() && !this.strava.canUpload())
      parts.unshift($localize`Strava-Upload fehlt`);
    return parts.join(', ');
  });

  protected toggle(key: DisplayToggle, event: Event): void {
    this.settings.patch({ [key]: (event.target as HTMLInputElement).checked });
  }

  /** Sperren und gleich zurück zur Fahrt: dort will man im Regen hinschauen. */
  protected lockScreen(): void {
    this.lock.lock();
    void this.router.navigateByUrl(RC.ride);
  }

  protected onGps(): void {
    if (this.gps.simulated) this.toasts.show($localize`Demo-Modus: GPS ist simuliert.`);
    else this.gps.start();
  }
}
