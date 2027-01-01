import { clockTime } from '../../core/i18n/day-pipe';
import { measure } from '../../shared/units/units';
import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';

import { RideOutbox } from '../../shared/services/ride-outbox/ride-outbox';
import { AudioFeedback } from './core/audio-feedback';
import { DemoDriver } from './core/demo-driver';
import { fmtDistance, fmtTime } from './core/format';
import { Gps } from './core/gps';
import { Heading } from './core/heading';
import { LiveShare } from './core/live-share';
import { RC } from './core/paths';
import { SensorState } from './core/models';
import { RideRecorder } from './core/ride-recorder';
import { RideSync } from './core/ride-sync';
import { RidePageKey, RideView } from './core/ride-view';
import { Sensors } from './core/sensors';
import { SettingsStore } from './core/settings-store';
import { Strava } from './core/strava';
import { Ticker } from './core/ticker';
import { Toasts } from './core/toasts';
import { TouchLock } from './core/touch-lock';
import { Trainer } from './core/trainer';
import { WatchLink } from './core/watch-link';
import { Wind } from './core/wind';
import { MapPacks } from './nav/bike-map/map-packs';
import { ClimbGuide } from './nav/climb-guide';
import { CueSign } from './nav/cue-sign';
import { CueKind } from './nav/nav-models';
import { RouteGuide, TURN_SOON_M } from './nav/route-guide';
import { BellButton } from './ride/bell-button';
import { LockOverlay } from './ride/lock-overlay';
import { WindBar } from './wind/wind-bar';
import { AeroBar } from './wind/aero-bar';
import { AeroLive } from './core/aero';
import { AeroTest } from './core/aero-test';
import { RideBike } from './core/ride-bike';
import { TrainerControl } from './workout/trainer-control';
import { WorkoutPlayer, describeTarget } from './workout/workout-player';

const SENSOR_TEXT: Record<SensorState, string> = {
  off: $localize`aus`,
  busy: $localize`sucht`,
  on: 'ok',
  err: $localize`Fehler`,
};

interface NavStrip {
  kind: CueKind;
  distance: string;
  text: string;
  off: boolean;
}

/**
 * Rahmen des Radcomputers, aufgebaut wie ein Edge: Sensorleiste oben (ausblendbar), die
 * Fahrtseiten oder das Menü in der Mitte, unten nur Menü, Runde und Start/Pause.
 *
 * Liegt als Vollbild über Kudos Care (Leiste und Fußzeile blendet die Shell von Kudos Care
 * auf diesen Routen aus). Farben und Grundstile gelten nur innerhalb von `.rc`, siehe
 * radcomputer.css.
 */
@Component({
  selector: 'rc-shell',
  imports: [RouterOutlet, RouterLink, CueSign, WindBar, AeroBar, BellButton, LockOverlay],
  templateUrl: './radcomputer-shell.html',
  styleUrl: './radcomputer-shell.css',
  host: {
    class: 'rc',
    '[attr.data-s]': 'ride.displayState()',
    '[attr.data-theme]': 'settings.value().theme',
    '[style.--word-on]': 'wordOn',
    '[style.--word-off]': 'wordOff',
    // Nasse Finger und Regentropfen: kein Zoomen per Zwei-Finger-Geste (iOS), kein
    // Kontextmenü, kein Doppeltipp-Zoom. Textfelder behalten ihr Menü zum Einfügen.
    '(gesturestart)': '$event.preventDefault()',
    '(gesturechange)': '$event.preventDefault()',
    '(dblclick)': '$event.preventDefault()',
    '(contextmenu)': 'onContextMenu($event)',
    '(document:visibilitychange)': 'onVisibility()',
  },
})
export class RadcomputerShell {
  protected readonly rc = RC;
  /** Beschriftung der Schalter, radcomputer.css setzt sie als `content` ein. */
  protected readonly wordOn = JSON.stringify($localize`AN`);
  protected readonly wordOff = JSON.stringify($localize`AUS`);
  protected readonly ride = inject(RideRecorder);
  protected readonly sync = inject(RideSync);
  protected readonly gps = inject(Gps);
  protected readonly sensors = inject(Sensors);
  protected readonly toasts = inject(Toasts);
  protected readonly settings = inject(SettingsStore);
  protected readonly lock = inject(TouchLock);
  private readonly outbox = inject(RideOutbox);
  private readonly heading = inject(Heading);
  private readonly rideBike = inject(RideBike);
  private readonly view = inject(RideView);
  private readonly strava = inject(Strava);
  private readonly guide = inject(RouteGuide);
  // Im Rahmen erzeugt, damit die Anstiegsseite auch aus dem Menü heraus rechtzeitig aufschlägt.
  protected readonly climbs = inject(ClimbGuide);
  private readonly player = inject(WorkoutPlayer);
  private readonly ticker = inject(Ticker);
  private readonly router = inject(Router);
  private readonly demo = inject(DemoDriver);
  // Im Rahmen erzeugt, damit die Zuschauer auch dann etwas sehen, wenn gerade die Karte offen ist.
  protected readonly live = inject(LiveShare);
  // Im Rahmen erzeugt, damit ein Kartendownload weiterläuft, den ein Funkloch unterbrochen hat.
  private readonly mapPacks = inject(MapPacks);
  // Im Rahmen erzeugt, damit die Uhr den Stand kennt und ihre Tasten wirken.
  private readonly watch = inject(WatchLink);
  private readonly audio = inject(AudioFeedback);
  private readonly wind = inject(Wind);
  // Im Rahmen erzeugt, damit die Live-Rechnung läuft, solange der Radcomputer offen ist.
  protected readonly aero = inject(AeroLive);
  protected readonly aeroTest = inject(AeroTest);
  protected readonly trainer = inject(Trainer);
  // Ebenso: die Rolle folgt dem Training auch, während man eine andere Seite ansieht.
  private readonly trainerControl = inject(TrainerControl);

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  protected readonly pwrState = this.sensors.state('pwr');
  protected readonly hrState = this.sensors.state('hr');
  protected readonly pwrText = computed(() => SENSOR_TEXT[this.pwrState()]);
  protected readonly hrText = computed(() =>
    this.sensors.hrFromWatch() ? $localize`:Gerät|:Uhr` : SENSOR_TEXT[this.hrState()],
  );
  protected readonly trainerText = computed(() => SENSOR_TEXT[this.trainer.state()]);
  protected readonly gpsText = computed(() => {
    const acc = this.gps.accuracy();
    return this.gps.state() === 'on' && acc != null
      ? `±${measure(acc, 'height')}`
      : SENSOR_TEXT[this.gps.state()];
  });
  protected readonly clock = computed(() => clockTime(this.ticker.now()));
  protected readonly mainLabel = computed(() => {
    const status = this.ride.status();
    return status === 'running' ? $localize`Pause` : $localize`:Taste|Taste:Start`;
  });

  protected readonly onRide = computed(() => this.url().startsWith(RC.ride));
  protected readonly onSave = computed(() => this.url().startsWith(RC.save));
  /**
   * Ausgeblendete Leiste: nur während der Fahrt, und nach einem Tipp kurz eingeklappt darunter. Vor
   * dem Start bleibt sie stehen, sonst müsste man „Start“ erst suchen.
   */
  protected readonly controlsFloating = computed(
    () => this.onRide() && !this.settings.value().showControls && this.ride.status() !== 'idle',
  );
  protected readonly controlsVisible = computed(
    () => !this.controlsFloating() || this.view.revealed(),
  );

  /**
   * Neben einem bereiten Training fragt erst dessen Knopf „Rolle oder draußen“. Ein Start hier
   * unten liefe daran vorbei und fragte auf der Rolle nach dem Standort.
   */
  protected readonly mainBlocked = computed(
    () =>
      this.ride.status() === 'idle' &&
      !this.ride.indoor() &&
      this.player.workout() != null &&
      (this.onRide() ? this.view.page() === 'workout' : this.url().startsWith(RC.training)),
  );

  /** Die Seite vor dem Start: sie sagt Wind und Route selbst, Balken und Streifen kämen doppelt. */
  private readonly beforeRide = computed(
    () =>
      this.onRide() &&
      this.ride.status() === 'idle' &&
      !this.ride.indoor() &&
      this.view.page() === 'start',
  );

  /** Windbalken am Rand: auf allen Fahrtseiten, sobald Winddaten vorliegen. */
  protected readonly showWindBar = computed(
    () => this.onRide() && !this.beforeRide() && !this.ride.indoor() && this.wind.current() != null,
  );
  /**
   * Aero-Balken nur mit Bezug zur Grundposition in der aktuellen Richtung (`ok`) oder kurz
   * danach (`settling`, ausgegraut). Ohne Bezug bleibt er weg, statt falsch zu zeigen.
   */
  protected readonly showAeroBar = computed(() => {
    const state = this.aero.state();
    return this.onRide() && !this.ride.indoor() && (state === 'ok' || state === 'settling');
  });
  protected readonly aeroTestStrip = computed(() => {
    const block = this.aeroTest.block();
    if (!this.aeroTest.active() || !block) return null;
    return {
      remaining: fmtTime(this.aeroTest.remainingS() * 1000),
      text: $localize`Positionstest ${this.aeroTest.index() + 1}:index:/${this.aeroTest.total()}:total:: ${block.name}:name:`,
    };
  });

  /**
   * Abbiegen und Anstieg teilen sich einen Platz, zwei Streifen nähmen den Ziffern die Höhe. Wer
   * bald abbiegt oder falsch ist, muss das wissen; sonst ist der Anstieg die Nachricht.
   */
  private readonly turnSoon = computed(() => {
    const p = this.guide.progress();
    return !!p && (p.offRoute || (p.cueDistM != null && p.cueDistM <= TURN_SOON_M));
  });

  /** Nächster Abbiegehinweis, sichtbar überall außer auf der Karte, vor dem Start und beim Abschließen. */
  protected readonly navStrip = computed<NavStrip | null>(() => {
    const p = this.guide.progress();
    if (!p || this.ride.indoor() || this.beforeRide()) return null;
    if (this.onSave() && this.ride.status() === 'paused') return null;
    if (this.onRide() && this.view.page() === 'map') return null;
    if (!this.turnSoon() && this.climbStrip()) return null;
    if (p.offRoute)
      return {
        kind: 'uturn',
        distance: fmtDistance(p.offM),
        text: $localize`Route verlassen`,
        off: true,
      };
    if (!p.nextCue || p.cueDistM == null) return null;
    return {
      kind: p.nextCue.kind,
      distance: fmtDistance(p.cueDistM),
      text: p.arrived ? $localize`Ziel erreicht` : p.nextCue.text,
      off: false,
    };
  });

  /** Anstieg voraus oder unter den Rädern, sichtbar überall außer auf seiner eigenen Seite. */
  protected readonly climbStrip = computed(() => {
    if (this.beforeRide() || this.ride.status() === 'paused') return null;
    // Die Karte zeigt den Hinweis in ihrem eigenen Kopf, dort ist Platz für beides.
    if (this.turnSoon() && !(this.onRide() && this.view.page() === 'map')) return null;
    const ahead = this.climbs.ahead();
    if (ahead) {
      const { climb, distM } = ahead;
      const length = fmtDistance(climb.endM - climb.startM);
      return {
        value: $localize`in ${fmtDistance(distM)}:distance:`,
        text: $localize`Anstieg: ${length}:length:, ${measure(climb.gainM, 'height').replace(' ', '\u00a0')}:replace:\u00a0hoch`,
        active: false,
      };
    }
    const rest = this.climbs.rest();
    if (!rest || (this.onRide() && this.view.page() === 'climb')) return null;
    return {
      value: measure(rest.upM, 'height'),
      text: $localize`bis oben, noch ${fmtDistance(rest.distM)}:distM:`,
      active: true,
    };
  });

  /** Laufender Trainingsschritt, sichtbar überall außer auf der Trainingsseite. */
  protected readonly workoutStrip = computed(() => {
    const step = this.player.step();
    if (
      !step ||
      this.player.status() !== 'running' ||
      (this.onRide() && this.view.page() === 'workout')
    )
      return null;
    return {
      remaining: fmtTime(this.player.stepRemainingS() * 1000),
      text: `${step.label}, ${describeTarget(step)}`,
    };
  });

  constructor() {
    this.demo.start();
    this.sensors.resume();
    this.strava.check();
    // Wieder Empfang: dann klärt sich, ob jemand angemeldet ist, und das Wetter kommt nach.
    const online = (): void => this.strava.check();
    window.addEventListener('online', online);
    // Im Funkloch gespeichert, jetzt hochgeladen: das soll man auch am Lenker erfahren.
    effect(() => {
      const last = this.outbox.sent()[0];
      if (last && !this.onSave())
        this.toasts.show($localize`„${last.name}:name:“ ist jetzt im Konto.`);
    });
    // Am Laptop geändert, während die App hier offen blieb: vor der Fahrt den Stand holen.
    void this.settings.refresh();
    this.audio.onBike.set(true);
    void this.rideBike.load();
    this.wind.setActive(true);
    this.watch.attend(true);
    // Solange der Radcomputer offen ist, soll die Seite darunter nicht mitscrollen oder federn.
    const body = inject(DOCUMENT).body;
    body.classList.add('rc-active');
    inject(DestroyRef).onDestroy(() => {
      body.classList.remove('rc-active');
      window.removeEventListener('online', online);
      this.sensors.rest();
      this.wind.setActive(false);
      this.watch.attend(false);
    });
  }

  /** Bedienleiste mit Klingel: nur auf der Fahrt, und nur wenn eingeschaltet. */
  protected readonly bellKey = computed(
    () => this.onRide() && !this.ride.indoor() && this.settings.value().bellButton,
  );

  /**
   * Start/Pause/Weiter. Zugleich der verlässlichste Tipp, um auf dem iPhone die Erlaubnis
   * für den Kompass zu holen: Er dreht die Karte im Stand.
   */
  protected onMain(): void {
    this.sensors.resume();
    if (this.settings.value().headingUp && !this.ride.indoor()) this.heading.enable();
    this.ride.toggle();
  }

  /** Sensoren suchen kostet Akku: nur, solange jemand hinsieht oder eine Fahrt läuft. */
  protected onVisibility(): void {
    if (!document.hidden) this.sensors.resume();
    else if (this.ride.status() === 'idle') this.sensors.rest();
  }

  /** Vor dem Fuß gibt es die Anstiegsseite noch nicht, dann führt der Streifen zur Karte. */
  protected openClimb(active: boolean): void {
    if (active) this.climbs.open();
    else this.view.show('map');
    void this.router.navigateByUrl(RC.ride);
  }

  protected onContextMenu(event: Event): void {
    if (!(event.target as Element | null)?.closest('input, textarea')) event.preventDefault();
  }

  protected openRidePage(page: RidePageKey): void {
    this.view.show(page);
    void this.router.navigateByUrl(RC.ride);
  }

  /**
   * Stop beendet nicht sofort: Die Fahrt bleibt pausiert, bis sie hochgeladen oder exportiert
   * ist. Wer sich vertippt hat, fährt mit „Weiter“ einfach fort, es geht nichts verloren.
   */
  protected stop(): void {
    this.ride.persist();
    void this.router.navigateByUrl(RC.save);
  }

  /** Solange man die Leiste benutzt, bleibt sie stehen. */
  protected onControlsClick(): void {
    if (this.controlsFloating()) this.view.reveal();
  }

  protected onGps(): void {
    if (this.gps.simulated) this.toasts.show($localize`Demo-Modus: GPS ist simuliert.`);
    else if (this.gps.state() === 'on')
      this.toasts.show($localize`GPS-Genauigkeit: ${this.gpsText()}:gpsText:`);
    else this.gps.start();
  }
}
