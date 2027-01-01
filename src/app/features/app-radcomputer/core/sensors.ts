import { Injectable, Signal, computed, inject, signal } from '@angular/core';

import { isCancelled } from './ble-link';
import { CrankData, cadenceFrom, parseHeartRate, parsePower, uuid16 } from './ble-parsers';
import { SensorState } from './models';
import { SENSOR_LINK, SensorDevice } from './sensor-link';
import { store } from './storage';
import { Ticker } from './ticker';
import { Toasts } from './toasts';
import { TrainerReading } from './trainer-protocols';

export type SensorKey = 'pwr' | 'hr';

interface SensorDef {
  name: string;
  short: string;
  service: string;
  characteristic: string;
}

export const SENSOR_DEFS: Record<SensorKey, SensorDef> = {
  pwr: {
    name: $localize`Powermeter`,
    short: 'PWR',
    service: uuid16(0x1818),
    characteristic: uuid16(0x2a63),
  },
  hr: {
    name: $localize`Pulsgurt`,
    short: $localize`HF`,
    service: uuid16(0x180d),
    characteristic: uuid16(0x2a37),
  },
};

/** Ein Sensorwert gilt nach dieser Zeit ohne neue Daten als veraltet. */
const STALE_MS = 4000;
/** Die Uhr misst in größeren Abständen, und der Wert braucht einen Umweg über Funk. */
const WATCH_STALE_MS = 15_000;
/** Unter dieser Leistung und ohne Kadenz tritt niemand (Schwungmasse läuft nach). */
const PEDALLING_W = 30;
/** So viele Sekunden ohne Tritt gelten erst als Aufhören: einzelne Aussetzer nicht. */
const STILL_TICKS = 2;

const SENSOR_KEYS: SensorKey[] = ['pwr', 'hr'];

const KNOWN_KEY = 'radcomputer.sensors.v1';
/** Genug für jedes Rad im Keller, und die Runde bleibt kurz. */
const MAX_KNOWN = 4;
type KnownSensors = Partial<Record<SensorKey, { id: string; name: string }[]>>;

/** Erst oft, weil man gerade losfährt, dann seltener, um den Akku zu schonen. */
const EAGER_FOR_MS = 2 * 60_000;
const EAGER_PAUSE_MS = 2000;
const CALM_PAUSE_MS = 15_000;
/** Länger dauert keine Pause, nach der man noch mit demselben Sensor weiterfährt. */
const SEARCH_FOR_MS = 60 * 60_000;
/** Ein zweiter Tipp in dieser Zeit meint: einen anderen Sensor. */
const ANOTHER_WITHIN_MS = 6000;

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

interface Sample {
  value: number;
  at: number;
}

/**
 * Powermeter und Pulsgurt. Einmal gewählt, verbinden sie sich beim nächsten Mal von selbst, sobald
 * sie aufwachen (`resume`). Wie man mit ihnen redet, steht in `sensor-link.ts`: im Browser über Web
 * Bluetooth (auf dem iPhone nur in Bluefy), in der Store-App über das native Plugin.
 */
@Injectable({ providedIn: 'root' })
export class Sensors {
  private readonly ticker = inject(Ticker);
  private readonly toasts = inject(Toasts);

  private readonly link = inject(SENSOR_LINK);

  readonly supported = this.link.supported;
  /** Im Demo-Modus kommen die Werte aus der Simulation. */
  simulated = false;

  private readonly stateSignals: Record<SensorKey, ReturnType<typeof signal<SensorState>>> = {
    pwr: signal<SensorState>('off'),
    hr: signal<SensorState>('off'),
  };
  private readonly devices: Record<SensorKey, SensorDevice | null> = { pwr: null, hr: null };
  /** Zählt Suchen und Verbindungen: eine alte erkennt daran, dass sie nicht mehr gefragt ist. */
  private readonly turns: Record<SensorKey, number> = { pwr: 0, hr: 0 };
  private readonly toldAt: Record<SensorKey, number> = { pwr: 0, hr: 0 };
  private readonly picking = new Set<SensorKey>();
  /** Was in dieser Sitzung verbunden war, findet auch ein Browser ohne `recall` wieder. */
  private readonly met = new Map<string, SensorDevice>();

  private readonly powerSample = signal<Sample | null>(null);
  private readonly hrSample = signal<Sample | null>(null);
  private readonly watchSample = signal<Sample | null>(null);
  private readonly cadenceValue = signal<number | null>(null);
  private readonly power3sValue = signal<number | null>(null);
  private window: Sample[] = [];
  private crank: CrankData | null = null;
  private crankAt = 0;

  readonly power = computed(() => this.fresh(this.powerSample()));
  private readonly strapHr = computed(() => this.fresh(this.hrSample()));
  private readonly watchHr = computed(() => this.fresh(this.watchSample(), WATCH_STALE_MS));
  /** Ein Gurt hat Vorrang vor der Uhr: er misst am Herzen, und beide zeigen dann dieselbe Zahl. */
  readonly hr = computed(() => this.strapHr() ?? this.watchHr());
  readonly hrFromWatch = computed(() => this.strapHr() == null && this.watchHr() != null);
  readonly cadence = this.cadenceValue.asReadonly();
  /** Mittel der letzten drei Sekunden */
  readonly power3s = this.power3sValue.asReadonly();
  private stillTicks = 0;
  /** Wird getreten? `null` ohne Leistung und Kadenz. Grundlage der Auto-Pause auf der Rolle. */
  readonly pedalling = signal<boolean | null>(null);

  constructor() {
    this.ticker.onTick((now) => {
      this.updateWindow(now);
      // Keine neue Kurbelumdrehung mehr: 0 anzeigen, solange das Powermeter noch sendet.
      if (this.cadenceValue() != null && now - this.crankAt > 3000) {
        const sample = this.powerSample();
        this.cadenceValue.set(sample && now - sample.at < STALE_MS ? 0 : null);
      }
      this.updatePedalling();
    });
  }

  /** Mit der Uhr am Arm ist der Puls da, auch wenn der Gurt zu Hause liegt. */
  state(key: SensorKey): Signal<SensorState> {
    const state = this.stateSignals[key];
    if (key !== 'hr') return state.asReadonly();
    return computed(() => (this.hrFromWatch() ? 'on' : state()));
  }

  setState(key: SensorKey, state: SensorState): void {
    this.stateSignals[key].set(state);
  }

  handlePower(dv: DataView): void {
    const now = Date.now();
    const m = parsePower(dv);
    this.setPower(Math.max(0, m.power), now);
    if (m.crank) {
      if (this.crank) {
        const rpm = cadenceFrom(this.crank, m.crank);
        if (rpm != null) {
          this.cadenceValue.set(rpm);
          this.crankAt = now;
        }
      } else {
        this.crankAt = now;
      }
      this.crank = m.crank;
    }
  }

  /**
   * Messwerte der Rolle (`trainer.ts`). Ein eigenes Powermeter hat Vorrang: es misst auch
   * draußen, und nur mit derselben Quelle sind Fahrten vergleichbar.
   */
  feedTrainer(reading: TrainerReading): void {
    const now = Date.now();
    const own = this.stateSignals.pwr() === 'on' && !this.simulated;
    if (reading.power != null && !own) this.setPower(reading.power, now);
    // Nicht jedes Powermeter misst die Kadenz.
    if (reading.cadence != null && !(own && this.crank)) {
      this.cadenceValue.set(reading.cadence);
      this.crankAt = now;
    }
  }

  private setPower(watts: number, now: number): void {
    this.powerSample.set({ value: watts, at: now });
    this.window.push({ value: watts, at: now });
    this.updateWindow(now);
  }

  private updatePedalling(): void {
    const power = this.power();
    const cadence = this.cadenceValue();
    if (power == null && cadence == null) {
      this.stillTicks = 0;
      this.pedalling.set(null);
    } else if ((cadence ?? 0) > 0 || (power ?? 0) >= PEDALLING_W) {
      this.stillTicks = 0;
      this.pedalling.set(true);
    } else {
      this.stillTicks += 1;
      if (this.stillTicks >= STILL_TICKS || this.pedalling() == null) this.pedalling.set(false);
    }
  }

  handleHeartRate(dv: DataView): void {
    this.hrSample.set({ value: parseHeartRate(dv), at: Date.now() });
  }

  /** Puls von der Apple Watch (`watch-link.ts`), gemessen um `at`. */
  feedWatch(bpm: number, at: number): void {
    this.watchSample.set({ value: bpm, at: Math.min(at, Date.now()) });
  }

  /**
   * Sucht die Sensoren, die schon einmal verbunden waren, bis sie aufwachen. Der Rahmen ruft das beim
   * Öffnen, bei der Rückkehr in die App und beim Start auf; was schon läuft, läuft weiter.
   */
  resume(): void {
    if (this.simulated || !this.supported) return;
    for (const key of SENSOR_KEYS) {
      if (this.stateSignals[key]() === 'off') void this.recall(key);
    }
  }

  /** Niemand sieht mehr hin: nicht weiter suchen. Was verbunden ist, bleibt es. */
  rest(): void {
    for (const key of SENSOR_KEYS) {
      if (this.stateSignals[key]() === 'busy' && !this.picking.has(key)) this.stop(key);
    }
  }

  /** Antippen: verbinden. Während der Suche öffnet es die Auswahl, falls es ein anderer sein soll. */
  async connect(key: SensorKey): Promise<void> {
    const def = SENSOR_DEFS[key];
    const state = this.stateSignals[key];
    if (this.simulated) {
      this.toasts.show($localize`Demo-Modus: Sensoren sind simuliert.`);
      return;
    }
    if (this.picking.has(key)) return;
    if (!this.supported) {
      this.toasts.show(
        $localize`Dieser Browser kann kein Web Bluetooth. Auf dem iPhone die Seite in Bluefy öffnen.`,
      );
      return;
    }
    if (state() === 'on' && Date.now() - this.toldAt[key] > ANOTHER_WITHIN_MS) {
      this.toldAt[key] = Date.now();
      this.toasts.show(
        $localize`${def.name}:name: verbunden: ${this.nameOf(key)}:name2:. Für einen anderen nochmal antippen.`,
      );
      return;
    }
    this.picking.add(key);
    let turn = -1;
    try {
      const device = await this.link.pick(def);
      const before = this.devices[key];
      turn = this.stop(key);
      if (before && before.id !== device.id) await before.close().catch(() => undefined);
      this.devices[key] = device;
      state.set('busy');
      await this.open(key, device, turn);
      this.toasts.show($localize`${def.name}:name: verbunden: ${this.nameOf(key)}:name2:`);
    } catch (err) {
      if (this.turns[key] === turn) this.stop(key);
      // Auswahl abgebrochen: das ist kein Fehler, und eine Suche läuft weiter.
      if (!isCancelled(err)) {
        this.toasts.show(
          $localize`${def.name}:name: nicht verbunden: ${err instanceof Error ? err.message : $localize`unbekannter Fehler`}:message:`,
        );
      }
    } finally {
      this.picking.delete(key);
    }
  }

  private nameOf(key: SensorKey): string {
    return this.devices[key]?.name || $localize`ohne Namen`;
  }

  /** Beendet Suche und Verbindung auf dem Papier; was davon noch ankommt, gilt nicht mehr. */
  private stop(key: SensorKey): number {
    this.devices[key] = null;
    this.stateSignals[key].set('off');
    return (this.turns[key] += 1);
  }

  private async open(key: SensorKey, device: SensorDevice, turn: number): Promise<void> {
    await device.open(
      (value) => {
        if (this.turns[key] === turn) this.listen(key, value);
      },
      () => this.onLost(key, device, turn),
    );
    if (this.turns[key] !== turn) {
      // Inzwischen anders gewählt. Ist es derselbe Sensor, gehört die Verbindung der neuen Wahl.
      if (this.devices[key]?.id !== device.id) await device.close().catch(() => undefined);
      return;
    }
    this.devices[key] = device;
    this.stateSignals[key].set('on');
    this.remember(key, device);
  }

  private listen(key: SensorKey, value: DataView): void {
    if (key === 'pwr') this.handlePower(value);
    else this.handleHeartRate(value);
  }

  /** Eingeschlafen oder außer Reichweite, etwa beim Kaffee: genau diesen wieder suchen. */
  private onLost(key: SensorKey, device: SensorDevice, turn: number): void {
    // Auch ein gescheiterter Versuch meldet sich als Abriss, dann war nichts verbunden.
    if (this.turns[key] !== turn || this.stateSignals[key]() !== 'on') return;
    void this.search(key, [device]);
  }

  private async recall(key: SensorKey): Promise<void> {
    const turn = this.stop(key);
    const known = this.known()[key] ?? [];
    const found = await Promise.all(
      known.map(
        ({ id, name }) =>
          this.met.get(id) ?? this.link.recall(id, name, SENSOR_DEFS[key]).catch(() => null),
      ),
    );
    const devices = found.filter((device) => device !== null);
    if (this.turns[key] === turn && devices.length) await this.search(key, devices);
  }

  /** Reihum probieren: wer zwei Räder hat, fährt mit dem Sensor, der gerade wach ist. */
  private async search(key: SensorKey, devices: SensorDevice[]): Promise<void> {
    const turn = this.stop(key);
    this.stateSignals[key].set('busy');
    const began = Date.now();
    while (this.turns[key] === turn) {
      for (const device of devices) {
        if (this.turns[key] !== turn) return;
        const connected = await this.open(key, device, turn).then(
          () => true,
          () => false,
        );
        if (connected) return;
      }
      const elapsed = Date.now() - began;
      if (elapsed > SEARCH_FOR_MS) {
        if (this.turns[key] === turn) this.stop(key);
        return;
      }
      await pause(elapsed < EAGER_FOR_MS ? EAGER_PAUSE_MS : CALM_PAUSE_MS);
    }
  }

  private known(): KnownSensors {
    return store.get<KnownSensors>(KNOWN_KEY) ?? {};
  }

  private remember(key: SensorKey, device: SensorDevice): void {
    const { id, name } = device;
    this.met.set(id, device);
    const known = this.known();
    const others = (known[key] ?? []).filter((sensor) => sensor.id !== id);
    store.set(KNOWN_KEY, { ...known, [key]: [{ id, name }, ...others].slice(0, MAX_KNOWN) });
  }

  private fresh(sample: Sample | null, staleMs = STALE_MS): number | null {
    return sample && this.ticker.now() - sample.at < staleMs ? sample.value : null;
  }

  private updateWindow(now: number): void {
    this.window = this.window.filter((s) => now - s.at <= 3000);
    const n = this.window.length;
    this.power3sValue.set(n ? this.window.reduce((sum, s) => sum + s.value, 0) / n : null);
  }
}
