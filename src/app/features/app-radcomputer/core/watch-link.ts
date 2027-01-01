import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';

import { WATCH, WatchState } from '../../../core/native/watch';
import { unitOf } from '../../../shared/units/units';
import { RouteGuide, TURN_SOON_M } from '../nav/route-guide';
import { WorkoutPlayer } from '../workout/workout-player';
import { fmtDistance, fmtTime, shown } from './format';
import { RideRecorder } from './ride-recorder';
import { Sensors } from './sensors';
import { store } from './storage';
import { Ticker } from './ticker';
import {
  Buzz,
  WatchCommand,
  WatchFace,
  WatchSign,
  buzzFor,
  readWatch,
  watchKey,
  watchRide,
} from './watch-face';

const STORAGE_KEY = 'radcomputer.watch.v1';

/** Liegt auf dem Gerät: die Uhr gehört zu diesem iPhone, nicht zum Konto. */
interface WatchChoice {
  /**
   * Uhr beim Losfahren öffnen. `null`, bis jemand die App auf der Uhr zum ersten Mal selbst öffnet:
   * eine Uhr zeichnet immer nur ein Training auf, und wer ihre Trainings-App benutzt, verlöre seins.
   */
  wake: boolean | null;
  keep: boolean;
}

/** Hängt der Arm, reicht der Uhr ein Lebenszeichen. Nach 25 s ohne meldet sie den Abriss. */
const CALM_MS = 10_000;
/** Sieht jemand hin, kommt jede Sekunde der neue Stand; etwas Luft, weil der Takt schwankt. */
const LOOKING_MS = 900;

/**
 * Kudos Care auf der Apple Watch: schickt ihr, was sie zeigen und wann sie tippen soll, und nimmt von
 * ihr Puls und Tasten an. Aufgezeichnet wird nur hier, die Uhr ist Anzeige, Sensor und Bedienung.
 *
 * Ohne Uhr (Browser, Android, keine gekoppelt) tut der Dienst nichts.
 */
@Injectable({ providedIn: 'root' })
export class WatchLink {
  private readonly plugin = inject(WATCH);
  private readonly ticker = inject(Ticker);
  private readonly ride = inject(RideRecorder);
  private readonly sensors = inject(Sensors);
  private readonly guide = inject(RouteGuide);
  private readonly player = inject(WorkoutPlayer);

  private readonly choice = signal<WatchChoice>({
    wake: null,
    keep: true,
    ...store.get<Partial<WatchChoice>>(STORAGE_KEY),
  });
  private readonly state = signal<WatchState>({
    paired: false,
    installed: false,
    reachable: false,
  });

  /** Mit dem iPhone ist eine Apple Watch gekoppelt. */
  readonly paired = computed(() => this.state().paired);
  readonly installed = computed(() => this.state().installed);
  readonly wakes = computed(() => this.choice().wake === true);
  /** Die Fahrt danach auch als Training in Apple Health sichern. */
  readonly keep = computed(() => this.choice().keep);
  /** Die Uhr hört zu und zeigt die Fahrt. */
  readonly connected = computed(() => this.state().reachable);

  /** Der Radcomputer ist offen. */
  private readonly attended = signal(false);
  private looking = false;
  private sentKey = '';
  private sentRide = '';
  private sentAt = 0;

  constructor() {
    const plugin = this.plugin;
    if (!plugin) return;
    void plugin.addListener('state', (state) => this.onState(state));
    void plugin.addListener('message', ({ json }) => this.onMessage(json));
    plugin.status().then(
      (state) => this.onState(state),
      () => undefined,
    );
    this.guide.onCall((call) => this.tell(buzzFor(call)));
    this.ticker.onTick(() => this.tell());
    // Losgefahren, die Uhr schläft noch. Liegt sie zu Hause, scheitert das, und es fehlt nichts.
    effect(() => {
      if (this.ride.status() === 'running' && this.installed())
        untracked(() => {
          if (this.wakes() && !this.connected()) void this.open().catch(() => undefined);
        });
    });
  }

  /** Solange der Radcomputer offen ist, lässt er sich von der Uhr aus starten. */
  attend(open: boolean): void {
    this.attended.set(open);
    this.tell();
  }

  setWake(wake: boolean): void {
    this.save({ wake });
  }

  setKeep(keep: boolean): void {
    this.save({ keep });
  }

  /** Öffnet Kudos Care auf der Uhr. Wirft, wenn sie nicht antwortet. */
  async open(): Promise<void> {
    await this.plugin?.open({ indoor: this.ride.indoor() });
  }

  /** Zum Ausprobieren, damit man die Zeichen vor der Fahrt kennt. */
  preview(buzz: Buzz): void {
    this.tell(buzz);
  }

  private save(change: Partial<WatchChoice>): void {
    this.choice.update((choice) => ({ ...choice, ...change }));
    store.set(STORAGE_KEY, this.choice());
    this.tell();
  }

  private onState(state: WatchState): void {
    const woke = state.reachable && !this.state().reachable;
    this.state.set(state);
    if (!state.reachable) this.looking = false;
    if (woke) this.tellAgain();
  }

  private onMessage(json: string): void {
    const word = readWatch(json);
    if (!word) return;
    switch (word.kind) {
      case 'hello':
        if (this.choice().wake == null) this.save({ wake: true });
        this.tellAgain();
        break;
      case 'look':
        this.looking = word.on;
        if (word.on) this.tellAgain();
        break;
      case 'heart':
        this.sensors.feedWatch(word.bpm, word.at);
        break;
      case 'do':
        this.obey(word.command);
        // Auch wenn nichts geschah: die Uhr wartet auf eine Antwort.
        this.tellAgain();
    }
  }

  private obey(command: WatchCommand): void {
    const status = this.ride.status();
    if (command === 'start' && status === 'idle' && this.canStart()) {
      this.sensors.resume();
      this.ride.start();
    } else if (command === 'pause' && status === 'running') {
      this.ride.toggle();
    } else if (command === 'resume' && status === 'paused') {
      this.ride.start();
    } else if (command === 'lap') {
      this.ride.lap();
    }
  }

  /** Liegt ein Training bereit, fragt das iPhone zuerst, ob es auf die Rolle geht. */
  private canStart(): boolean {
    return this.attended() && (this.ride.indoor() || !this.player.workout());
  }

  private tellAgain(): void {
    this.sentKey = '';
    this.tell();
  }

  private tell(buzz?: Buzz): void {
    if (!this.plugin || !this.installed()) return;
    const face = this.face(buzz);
    const ride = watchRide(face);
    const lasting = ride !== this.sentRide;
    if (!lasting) {
      if (!this.state().reachable) return;
      const due = face.at - this.sentAt >= (this.looking ? LOOKING_MS : CALM_MS);
      if (!buzz && !due && watchKey(face) === this.sentKey) return;
    }
    this.sentRide = ride;
    this.sentKey = watchKey(face);
    this.sentAt = face.at;
    this.plugin.send({ json: JSON.stringify(face), lasting }).catch(() => {
      // Kam nicht an. Beim nächsten Takt noch einmal, den Impuls aber nicht: er käme zu spät.
      this.sentKey = '';
      if (lasting) this.sentRide = '';
    });
  }

  private face(buzz?: Buzz): WatchFace {
    const status = this.ride.displayState();
    const stats = this.ride.stats();
    const speed = this.ride.autoPaused() ? 0 : this.ride.speed();
    return {
      at: Date.now(),
      phase: this.attended() || status !== 'idle' ? status : 'off',
      ride: status === 'idle' ? undefined : (stats.startedAt ?? undefined),
      canStart: this.canStart(),
      indoor: this.ride.indoor(),
      keep: this.keep(),
      time: fmtTime(stats.movingMs),
      speed: shown(speed == null ? null : speed * 3.6, 'speed'),
      speedUnit: unitOf('speed'),
      distance: shown(stats.distanceM / 1000, 'distance', 1),
      distanceUnit: unitOf('distance'),
      lap: this.ride.laps().length,
      heart: this.sensors.hrFromWatch() ? undefined : (this.sensors.hr() ?? undefined),
      sign: this.sign(),
      buzz,
    };
  }

  private sign(): WatchSign | undefined {
    const p = this.guide.progress();
    if (!p || this.ride.indoor() || this.ride.status() === 'idle') return undefined;
    if (p.offRoute)
      return {
        kind: 'uturn',
        off: true,
        near: true,
        distance: fmtDistance(p.offM),
        text: $localize`Route verlassen`,
      };
    if (!p.nextCue || p.cueDistM == null) return undefined;
    return {
      kind: p.nextCue.kind,
      off: false,
      near: p.cueDistM <= TURN_SOON_M,
      distance: fmtDistance(p.cueDistM),
      text: p.arrived ? $localize`Ziel erreicht` : p.nextCue.text,
    };
  }
}
