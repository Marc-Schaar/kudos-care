import { measure } from '../../../shared/units/units';
import { DOCUMENT } from '@angular/common';
import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';

import { AudioFeedback } from './audio-feedback';
import { num, speakDuration } from './format';
import { haversine } from './geo';
import { Gps } from './gps';
import {
  AeroPosition,
  AeroPositionKey,
  GpsFix,
  Lap,
  RideDisplayState,
  RideStats,
  RideStatus,
  TrackPoint,
} from './models';
import { ScreenWake } from './screen-wake';
import { Sensors } from './sensors';
import { SettingsStore } from './settings-store';
import { store } from './storage';
import { Ticker } from './ticker';
import { Toasts } from './toasts';
import { Trainer } from './trainer';
import { RIDE_KEY } from './unsaved-ride';

/**
 * Die laufende Fahrt liegt in Stücken im localStorage: ein kleiner Kopf (Zustand, Zahlen,
 * Runden) und der Track in Stücken zu je `CHUNK` Punkten. Gesichert wird alle
 * `PERSIST_EVERY` Sekunden, und dabei nur das Stück, das gerade wächst — vorher wurde alle
 * 20 s die ganze Fahrt neu geschrieben, nach drei Stunden fast ein Megabyte je Sicherung.
 * Beendet der Browser den Tab, fehlen so höchstens ein paar Sekunden.
 */
const chunkKey = (i: number): string => `${RIDE_KEY}.${i}`;
/** Früheres Format: alles in einem Schlüssel. Wird beim Start übernommen. */
const LEGACY_KEY = 'radcomputer.ride.v2';
/** Punkte je Stück: fünf Minuten Aufzeichnung, rund 20 kB. */
const CHUNK = 300;
/** Sekunden zwischen zwei Sicherungen. */
const PERSIST_EVERY = 5;
/** Unterhalb davon zählt GPS-Zappeln im Stand nicht als Strecke (m/s). */
const MOVING = 0.8;
/** Die Auto-Pause endet erst etwas über der Schwelle, damit sie nicht flattert (m/s). */
const RESUME_MARGIN = 0.3;

/** Umsitzen: ab `t` (Epoch-ms) fährt man in dieser Position. Keine Runde, siehe `setPosition`. */
export interface PositionMark {
  t: number;
  key: AeroPositionKey;
  name: string;
}

interface SavedRide {
  status: RideStatus;
  stats: RideStats;
  laps: Lap[];
  track: TrackPoint[];
  positions?: PositionMark[];
  indoor?: boolean;
}

interface SavedMeta {
  status: RideStatus;
  stats: RideStats;
  laps: Lap[];
  positions?: PositionMark[];
  indoor?: boolean;
  /** So viele Trackpunkte gehören dazu, verteilt auf `chunks` Stücke. */
  points: number;
  chunks: number;
}

type RideTickListener = (dtMs: number, counting: boolean) => void;

const emptyStats = (): RideStats => ({
  startedAt: null,
  movingMs: 0,
  distanceM: 0,
  ascentM: 0,
  pwrSum: 0,
  pwrN: 0,
  pwrMax: 0,
});
const newLap = (trackIdx: number, stats: RideStats, label: string | null): Lap => ({
  trackIdx,
  t0: stats.movingMs,
  d0: stats.distanceM,
  pwrSum: 0,
  pwrN: 0,
  label,
});

/** Zeichnet die Fahrt auf: Zeit, Strecke, Leistung, Runden, Auto-Pause. */
@Injectable({ providedIn: 'root' })
export class RideRecorder {
  private readonly doc = inject(DOCUMENT);
  private readonly ticker = inject(Ticker);
  private readonly gps = inject(Gps);
  private readonly sensors = inject(Sensors);
  private readonly trainer = inject(Trainer);
  private readonly settings = inject(SettingsStore);
  private readonly wake = inject(ScreenWake);
  private readonly audio = inject(AudioFeedback);
  private readonly toasts = inject(Toasts);

  private readonly tickListeners: RideTickListener[] = [];
  /** Wächst jede Sekunde und ist deshalb bewusst kein Signal; `trackLength` meldet Änderungen. */
  private track: TrackPoint[] = [];
  private prevFix: GpsFix | null = null;
  private refAlt: number | null = null;
  private ticks = 0;
  /** So viele volle Stücke liegen schon im Speicher und ändern sich nicht mehr. */
  private flushedChunks = 0;
  /** Höchste Stückzahl, die im Speicher liegen kann: so weit räumt `reset()` auf. */
  private storedChunks = 0;

  readonly status = signal<RideStatus>('idle');
  readonly stats = signal<RideStats>(emptyStats());
  readonly laps = signal<Lap[]>([newLap(0, emptyStats(), null)]);
  readonly autoPaused = signal(false);
  readonly trackLength = signal(0);
  /** Vom Trainingsmodus gesetzt: entscheidet mit, ob die Auto-Pause greifen darf. */
  readonly workoutActive = signal(false);
  /** Positionsmarken der Positionstaste, älteste zuerst. */
  readonly positions = signal<PositionMark[]>([]);
  readonly currentPosition = computed(() => this.positions().at(-1) ?? null);

  /**
   * Fahrt auf der Rolle: kein GPS (es zeichnete die Wohnadresse auf und brächte das Wetter
   * von draußen an die Kette), Tempo und Strecke von der Rolle, Auto-Pause nach dem Treten.
   */
  readonly indoor = signal(false);
  /** Tempo in m/s, drinnen von der Rolle, draußen vom GPS. */
  readonly speed = computed(() => (this.indoor() ? this.trainer.speed() : this.gps.speed()));

  readonly displayState = computed<RideDisplayState>(() =>
    this.status() === 'running' && this.autoPaused() ? 'auto' : this.status(),
  );
  readonly currentLap = computed(() => this.laps()[this.laps().length - 1]);
  readonly hasData = computed(() => this.trackLength() > 0);

  constructor() {
    this.restore();
    this.gps.onFix((fix) => this.onFix(fix));
    this.ticker.onTick((now, dt) => this.advance(now, dt));
    // Rolle verbunden: die Fahrt findet drinnen statt, außer sie hat draußen schon begonnen.
    effect(() => {
      if (this.trainer.state() === 'on' && untracked(() => this.canSwitchIndoor()))
        untracked(() => this.setIndoor(true));
    });
    // Ohne Rolle zählt drinnen keine Strecke mehr, das Training liefe aber weiter: anhalten.
    effect(() => {
      if (this.trainer.lost() && untracked(() => this.indoor() && this.status() === 'running'))
        untracked(() => this.toggle());
    });
    // Safari meldet das Schließen über pagehide, Chrome friert Tabs mit freeze ein.
    const win = this.doc.defaultView;
    win?.addEventListener('pagehide', () => this.persist());
    win?.addEventListener('beforeunload', () => this.persist());
    this.doc.addEventListener('freeze', () => this.persist());
    this.doc.addEventListener('visibilitychange', () => {
      if (this.doc.visibilityState === 'hidden') this.persist();
    });
  }

  /** Diese Fahrt lief mit einer Rolle, die jetzt fehlt (Abriss oder neu geladene Seite). */
  readonly trainerMissing = computed(
    () =>
      this.indoor() &&
      this.status() !== 'idle' &&
      this.stats().distanceM > 0 &&
      this.trainer.state() === 'off',
  );

  /** Drinnen oder draußen steht fest, sobald Strecke aufgezeichnet ist. */
  canSwitchIndoor(): boolean {
    return this.status() === 'idle' || this.stats().distanceM === 0;
  }

  setIndoor(on: boolean): void {
    if (on === this.indoor() || !this.canSwitchIndoor()) return;
    this.applyIndoor(on);
    if (this.status() === 'running') this.gps.start();
    this.persist();
  }

  private applyIndoor(on: boolean): void {
    this.indoor.set(on);
    this.gps.setBlocked(on);
    if (on) void this.trainer.resume();
  }

  /** Läuft nach jedem Sekundentakt der Aufzeichnung. `counting` ist falsch, solange pausiert ist. */
  onRideTick(listener: RideTickListener): void {
    this.tickListeners.push(listener);
  }

  /** Start, Pause, Weiter: je nach Zustand. */
  toggle(): void {
    this.audio.unlock();
    const status = this.status();
    if (status === 'idle') {
      this.stats.update((s) => ({ ...s, startedAt: Date.now() }));
      this.status.set('running');
      this.audio.say($localize`Aufnahme gestartet`, { tone: 'go' });
    } else if (status === 'running') {
      this.status.set('paused');
      this.autoPaused.set(false);
      this.persist();
      this.audio.say($localize`Pausiert`);
    } else {
      this.status.set('running');
      this.audio.say($localize`Weiter`, { tone: 'go' });
    }
    const running = this.status() === 'running';
    this.wake.keepAwake(running);
    if (running) this.gps.start();
  }

  start(): void {
    if (this.status() !== 'running') this.toggle();
  }

  /** Neue Runde. `label` nutzt der Trainingsmodus für die Intervallnamen. */
  lap(label: string | null = null, announce = true): void {
    if (this.status() !== 'running') return;
    const prev = this.currentLap();
    const stats = this.stats();
    this.laps.update((laps) => [...laps, newLap(this.track.length, stats, label)]);
    this.persist();
    if (announce && this.settings.value().lapAnnouncements) {
      const avg = prev.pwrN ? $localize`, ${Math.round(prev.pwrSum / prev.pwrN)}:watts: Watt` : '';
      this.audio.say(
        $localize`Runde ${this.laps().length}:lapsCount:. Letzte Runde ${speakDuration((stats.movingMs - prev.t0) / 1000)}:movingMs:${avg}:avg:`,
      );
    }
  }

  /**
   * Umsitzen markieren. Bewusst keine Runde: Runden gehen mit der TCX-Datei zu Strava,
   * dort stünde sonst für jedes Umsitzen eine. Die Marken gehen nur an Kudos Care
   * (`aero_positions` beim Speichern, siehe `ride-sync.ts`).
   */
  setPosition(position: AeroPosition): void {
    if (this.currentPosition()?.key === position.key) return;
    this.positions.update((marks) => [
      ...marks,
      { t: Date.now(), key: position.key, name: position.name },
    ]);
    this.persist();
  }

  /** Die Punkte der letzten `seconds` Sekunden, ohne den Track zu kopieren. */
  recent(seconds: number): TrackPoint[] {
    const track = this.track;
    if (!track.length) return [];
    const from = track[track.length - 1][0] - seconds * 1000;
    let i = track.length - 1;
    while (i > 0 && track[i - 1][0] >= from) i--;
    return track.slice(i);
  }

  labelCurrentLap(label: string): void {
    this.laps.update((laps) =>
      laps.map((lap, i) => (i === laps.length - 1 ? { ...lap, label } : lap)),
    );
  }

  reset(): void {
    this.status.set('idle');
    this.stats.set(emptyStats());
    this.laps.set([newLap(0, emptyStats(), null)]);
    this.positions.set([]);
    this.autoPaused.set(false);
    this.applyIndoor(this.trainer.state() === 'on');
    this.track = [];
    this.trackLength.set(0);
    this.refAlt = null;
    this.wake.keepAwake(false);
    this.clearStored();
  }

  /** Momentaufnahme für Export und Upload. */
  snapshot(): SavedRide {
    return {
      status: this.status(),
      stats: this.stats(),
      laps: this.laps(),
      track: this.track,
      positions: this.positions(),
      indoor: this.indoor(),
    };
  }

  /**
   * Sichert die Fahrt. Erst die Stücke, dann der Kopf: Scheitert ein Stück (Speicher voll),
   * bleibt der alte Kopf stehen und verweist nur auf Stücke, die es vollständig gibt.
   */
  persist(): void {
    if (this.status() === 'idle') return;
    const points = this.track.length;
    const chunks = Math.ceil(points / CHUNK);
    for (let i = this.flushedChunks; i < chunks; i++) {
      if (!store.set(chunkKey(i), this.track.slice(i * CHUNK, (i + 1) * CHUNK))) return;
    }
    this.flushedChunks = Math.floor(points / CHUNK);
    this.storedChunks = Math.max(this.storedChunks, chunks);
    const meta: SavedMeta = {
      status: this.status(),
      stats: this.stats(),
      laps: this.laps(),
      positions: this.positions(),
      indoor: this.indoor(),
      points,
      chunks,
    };
    store.set(RIDE_KEY, meta);
  }

  private clearStored(): void {
    const meta = store.get<SavedMeta>(RIDE_KEY);
    const chunks = Math.max(this.storedChunks, meta?.chunks ?? 0);
    for (let i = 0; i < chunks; i++) store.del(chunkKey(i));
    store.del(RIDE_KEY);
    store.del(LEGACY_KEY);
    this.flushedChunks = 0;
    this.storedChunks = 0;
  }

  private restore(): void {
    const saved = this.readStored();
    if (
      !saved ||
      saved.status === 'idle' ||
      !Array.isArray(saved.track) ||
      !Array.isArray(saved.laps) ||
      !saved.laps.length
    )
      return;
    this.stats.set({ ...emptyStats(), ...saved.stats });
    this.laps.set(saved.laps.map((lap) => ({ ...lap, label: lap.label ?? null })));
    this.positions.set(Array.isArray(saved.positions) ? saved.positions : []);
    this.applyIndoor(saved.indoor === true);
    this.track = saved.track;
    this.trackLength.set(saved.track.length);
    this.status.set('paused');
    // Altes Format gleich in Stücke umschreiben, dann ist es nur noch an einer Stelle.
    if (store.get(LEGACY_KEY)) {
      this.persist();
      store.del(LEGACY_KEY);
    }
    const ridden = measure(this.stats().distanceM / 1000, 'distance', 1, 1);
    this.toasts.show(
      $localize`Fahrt wiederhergestellt: ${ridden}:ridden:. Pausiert, weiter mit „Weiter“.`,
      6000,
    );
  }

  private readStored(): SavedRide | null {
    const meta = store.get<SavedMeta>(RIDE_KEY);
    if (!meta) return store.get<SavedRide>(LEGACY_KEY);
    const track: TrackPoint[] = [];
    for (let i = 0; i < meta.chunks; i++) {
      const chunk = store.get<TrackPoint[]>(chunkKey(i));
      // Fehlt ein Stück, endet der Track davor: lieber kürzer als mit einem Loch.
      if (!Array.isArray(chunk)) break;
      track.push(...chunk);
    }
    track.length = Math.min(track.length, meta.points);
    this.flushedChunks = Math.floor(track.length / CHUNK);
    this.storedChunks = meta.chunks;
    // Runden, die hinter einem fehlenden Stück begannen, zeigen sonst ins Leere.
    const laps = meta.laps.filter((lap, i) => i === 0 || lap.trackIdx <= track.length);
    return {
      status: meta.status,
      stats: meta.stats,
      laps,
      track,
      positions: meta.positions,
      indoor: meta.indoor,
    };
  }

  private counting(): boolean {
    return this.status() === 'running' && !this.autoPaused();
  }

  private onFix(fix: GpsFix): void {
    // Im Demo-Modus kommen auch auf der Rolle Positionen; die Fahrt nutzt sie nicht.
    if (this.indoor()) {
      this.prevFix = null;
      return;
    }
    const prev = this.prevFix;
    this.prevFix = fix;
    const counting = this.counting();
    let dDist = 0;
    let dAscent = 0;

    if (prev && counting) {
      const d = haversine(prev.lat, prev.lon, fix.lat, fix.lon);
      const dt = (fix.t - prev.t) / 1000;
      // Sprünge (über 126 km/h) und Zappeln im Stand zählen nicht.
      if (dt > 0 && d / dt < 35 && (fix.speed ?? d / dt) >= MOVING) dDist = d;
    }
    if (fix.alt != null && (fix.altAcc == null || fix.altAcc <= 15)) {
      if (this.refAlt == null) this.refAlt = fix.alt;
      const dAlt = fix.alt - this.refAlt; // 2 m Hysterese gegen GPS-Rauschen
      if (dAlt >= 2) {
        if (counting) dAscent = dAlt;
        this.refAlt = fix.alt;
      } else if (dAlt <= -2) {
        this.refAlt = fix.alt;
      }
    }
    if (dDist || dAscent) {
      this.stats.update((s) => ({
        ...s,
        distanceM: s.distanceM + dDist,
        ascentM: s.ascentM + dAscent,
      }));
    }
  }

  private advance(now: number, dtMs: number): void {
    if (this.status() !== 'running') {
      for (const listener of this.tickListeners) listener(dtMs, false);
      return;
    }
    this.updateAutoPause();
    const counting = !this.autoPaused();
    if (counting) {
      const power = this.sensors.power();
      const rolled = this.indoor() ? ((this.trainer.speed() ?? 0) * dtMs) / 1000 : 0;
      this.stats.update((s) => ({
        ...s,
        movingMs: s.movingMs + dtMs,
        distanceM: s.distanceM + rolled,
        pwrSum: power != null ? s.pwrSum + power : s.pwrSum,
        pwrN: power != null ? s.pwrN + 1 : s.pwrN,
        pwrMax: power != null && power > s.pwrMax ? power : s.pwrMax,
      }));
      if (power != null) {
        this.laps.update((laps) =>
          laps.map((lap, i) =>
            i === laps.length - 1
              ? { ...lap, pwrSum: lap.pwrSum + power, pwrN: lap.pwrN + 1 }
              : lap,
          ),
        );
      }
      const pos = this.indoor() ? null : this.gps.position();
      const cadence = this.sensors.cadence();
      this.track.push([
        now,
        pos?.lat ?? null,
        pos?.lon ?? null,
        pos?.alt ?? null,
        Math.round(this.stats().distanceM * 10) / 10,
        this.sensors.hr(),
        cadence == null ? null : Math.round(cadence),
        power,
      ]);
      this.trackLength.set(this.track.length);
    }
    this.ticks += 1;
    if (this.ticks % PERSIST_EVERY === 0) this.persist();
    for (const listener of this.tickListeners) listener(dtMs, counting);
  }

  private updateAutoPause(): void {
    const s = this.settings.value();
    const enabled = s.autoPause && (!this.workoutActive() || s.autoPauseInWorkout);
    const speed = this.gps.speed();
    const threshold = this.settings.autoPauseSpeed();
    const was = this.autoPaused();
    // Draußen zählt das GPS-Tempo, auf der Rolle, ob getreten wird (die Schwungmasse läuft noch
    // lange nach). Ohne Tempo beginnt keine Auto-Pause, und eine laufende endet nicht: ein Telefon,
    // das steht, meldet oft minutenlang keinen Ort, und diese Minuten sind keine Fahrzeit.
    const still = this.indoor()
      ? this.sensors.pedalling() === false
      : speed != null
        ? speed < (was ? threshold + RESUME_MARGIN : threshold)
        : was && this.gps.state() !== 'err' && this.sensors.pedalling() !== true;
    const now = enabled && still;
    if (now === was) return;
    this.autoPaused.set(now);
    if (now) this.audio.say($localize`Auto-Pause`);
    else this.audio.say($localize`Weiter`, { tone: 'go' });
  }
}
