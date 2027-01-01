import { Injectable, InjectionToken, computed, inject, signal } from '@angular/core';

import { BleDeviceRef, BleLink, BlePick, isCancelled, pickDevice, recallDevice } from './ble-link';
import { SensorState } from './models';
import { Sensors } from './sensors';
import { store } from './storage';
import { Ticker } from './ticker';
import { Toasts } from './toasts';
import {
  FTMS,
  FTMS_NOT_PERMITTED,
  FTMS_OK,
  POWER,
  PowerRange,
  PowerServiceReader,
  TACX,
  TrainerKind,
  TrainerLoad,
  TrainerReading,
  ftmsFlatRoad,
  ftmsRequestControl,
  ftmsStart,
  ftmsTargetPower,
  parseFtmsFeatures,
  parseFtmsResponse,
  parseIndoorBikeData,
  parsePowerRange,
  parseTacx,
  tacxFlatRoad,
  tacxTargetPower,
  wahooFlatRoad,
  wahooTargetPower,
  wahooUnlock,
} from './trainer-protocols';

/** Geräteauswahl, als Token, damit Tests eine nachgebaute Rolle liefern können. */
export const TRAINER_PICKER = new InjectionToken<typeof pickDevice>('TRAINER_PICKER', {
  providedIn: 'root',
  factory: () => pickDevice,
});

export const TRAINER_RECALL = new InjectionToken<typeof recallDevice>('TRAINER_RECALL', {
  providedIn: 'root',
  factory: () => recallDevice,
});

const PICK: BlePick = {
  services: [FTMS.service, TACX.service, POWER.service],
  namePrefixes: ['Tacx', 'KICKR'],
};
const KNOWN_KEY = 'radcomputer.trainer.v1';
/** Die Rolle steht am Strom oder eben nicht: länger zu suchen lohnt sich nicht. */
const RESUME_ATTEMPTS = 3;
const RESUME_PAUSE_MS = 2000;

const STALE_MS = 4000;
const RESPONSE_MS = 2000;
const MAX_RETRIES = 8;
/** Obergrenze, wenn die Rolle keinen eigenen Bereich nennt. */
const DEFAULT_RANGE: PowerRange = { min: 0, max: 1500 };

/** Schreibt eine Last in der Sprache der Rolle; wirft, wenn die Rolle ablehnt. */
type LoadWriter = (load: TrainerLoad) => Promise<void>;

const sameLoad = (a: TrainerLoad | null, b: TrainerLoad | null): boolean =>
  a?.mode === b?.mode && (a?.mode !== 'erg' || b?.mode !== 'erg' || a.watts === b.watts);

/**
 * Der Rollentrainer: Verbindung, Messwerte und Last. *Was* er halten soll, entscheidet
 * `workout/trainer-control.ts`; hier steht nur, wie man es ihm sagt.
 *
 * Bluetooth verträgt immer nur einen Vorgang gleichzeitig. `setLoad` merkt sich deshalb
 * nur den neuesten Wunsch und schickt ihn, sobald der vorige Befehl beantwortet ist:
 * veraltete Zwischenwerte einer Rampe stauen sich nicht auf.
 */
@Injectable({ providedIn: 'root' })
export class Trainer {
  private readonly sensors = inject(Sensors);
  private readonly ticker = inject(Ticker);
  private readonly toasts = inject(Toasts);
  private readonly pick = inject(TRAINER_PICKER);
  private readonly recall = inject(TRAINER_RECALL);

  readonly state = signal<SensorState>('off');
  readonly name = signal('');
  readonly kind = signal<TrainerKind | null>(null);
  readonly range = signal<PowerRange>(DEFAULT_RANGE);
  /** Lässt sich die Leistung vorgeben? Falsch bei Rollen, die nur messen. */
  readonly controllable = signal(false);
  /** Zuletzt von der Rolle angenommene Last. */
  readonly applied = signal<TrainerLoad | null>(null);
  /** Der letzte Befehl ist gescheitert; beim nächsten Erfolg wieder falsch. */
  readonly failing = signal(false);
  /** Die Verbindung ist weg, und alle Versuche sind gescheitert. Bis zum nächsten Verbinden. */
  readonly lost = signal(false);

  private readonly speedSample = signal<{ value: number; at: number } | null>(null);
  /** m/s laut Rolle, solange frisch. */
  readonly speed = computed(() => {
    const s = this.speedSample();
    return s && this.ticker.now() - s.at < STALE_MS ? s.value : null;
  });

  private device: BleDeviceRef | null = null;
  private link: BleLink | null = null;
  private writer: LoadWriter | null = null;
  private wanted: TrainerLoad | null = null;
  private sending = false;
  private repeat = false;
  private retries = 0;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private onResponse: ((r: { op: number; result: number }) => void) | null = null;

  async connect(): Promise<void> {
    if (this.sensors.simulated) {
      this.simulate();
      return;
    }
    if (this.state() === 'on' || this.state() === 'busy') return;
    this.state.set('busy');
    this.lost.set(false);
    try {
      const device = await this.pick(PICK);
      this.device = device;
      this.retries = 0;
      await this.open(device);
      this.toasts.show(
        this.controllable()
          ? $localize`Rolle verbunden: ${device.name || $localize`ohne Namen`}:name:`
          : $localize`Rolle verbunden. Sie sendet nur Messwerte, steuern lässt sie sich nicht.`,
      );
    } catch (err) {
      await this.disconnect();
      if (!isCancelled(err)) {
        this.toasts.show(
          $localize`Rolle nicht verbunden: ${err instanceof Error ? err.message : $localize`unbekannter Fehler`}:message:`,
        );
      }
    }
  }

  /** Die Rolle vom letzten Mal, ohne Auswahl und ohne Meldung, falls sie gerade nicht da ist. */
  async resume(): Promise<void> {
    if (this.sensors.simulated || !this.sensors.supported || this.state() !== 'off') return;
    const known = store.get<{ id: string; name: string }>(KNOWN_KEY);
    if (!known) return;
    this.state.set('busy');
    const device = await this.recall(known.id, known.name, PICK).catch(() => null);
    // Inzwischen abgebrochen oder von Hand gewählt.
    if (this.state() !== 'busy' || this.device) return;
    if (!device) {
      this.state.set('off');
      return;
    }
    this.device = device;
    for (let attempt = 0; attempt < RESUME_ATTEMPTS && this.device === device; attempt++) {
      try {
        await this.open(device);
        return;
      } catch {
        await new Promise((resolve) => setTimeout(resolve, RESUME_PAUSE_MS));
      }
    }
    if (this.device === device) await this.disconnect();
  }

  async disconnect(): Promise<void> {
    clearTimeout(this.retryTimer);
    const link = this.link;
    const release = this.applied()?.mode === 'erg' ? this.writer : null;
    this.device = null;
    this.drop();
    this.state.set('off');
    this.kind.set(null);
    this.controllable.set(false);
    this.name.set('');
    this.wanted = null;
    if (link && release) {
      // Manche Rollen halten die letzte Vorgabe auch ohne Verbindung: vorher loslassen.
      const timeout = new Promise<void>((resolve) => setTimeout(resolve, 1000));
      await Promise.race([release({ mode: 'free' }), timeout]).catch(() => undefined);
    }
    await link?.close().catch(() => undefined);
  }

  /** Neueste Last vormerken. `repeat` schickt sie auch, wenn sie schon gilt. */
  setLoad(load: TrainerLoad, repeat = false): void {
    const { min, max } = this.range();
    const next: TrainerLoad =
      load.mode === 'erg'
        ? { mode: 'erg', watts: Math.round(Math.min(max, Math.max(min, load.watts))) }
        : load;
    this.wanted = next;
    this.repeat ||= repeat;
    void this.flush();
  }

  /** Demo-Modus: eine Rolle, die alles annimmt. */
  private simulate(): void {
    this.name.set('Demo-Rolle');
    this.kind.set('ftms');
    this.controllable.set(true);
    this.writer = async () => undefined;
    this.state.set('on');
  }

  /** Messwerte, von der Rolle oder aus der Simulation. */
  feed(reading: TrainerReading): void {
    if (reading.speed != null) this.speedSample.set({ value: reading.speed, at: Date.now() });
    this.sensors.feedTrainer(reading);
  }

  private async open(device: BleDeviceRef): Promise<void> {
    const link = await device.open(() => this.onLost(device));
    if (this.device !== device) {
      await link.close().catch(() => undefined);
      return;
    }
    this.link = link;
    try {
      await this.start(link);
    } catch (err) {
      this.link = null;
      await link.close().catch(() => undefined);
      throw err;
    }
    this.retries = 0;
    this.name.set(device.name);
    this.state.set('on');
    this.lost.set(false);
    store.set(KNOWN_KEY, { id: device.id, name: device.name });
    // Nach einem Abriss weiß die Rolle nichts mehr: den letzten Wunsch neu schicken.
    this.applied.set(null);
    void this.flush();
  }

  /** Beste Sprache wählen, Messwerte abonnieren, Steuerung übernehmen. */
  private async start(link: BleLink): Promise<void> {
    this.range.set(DEFAULT_RANGE);
    this.writer = null;
    let kind: TrainerKind | null = null;

    if (link.has(FTMS.service, FTMS.control) && (await this.startFtms(link))) kind = 'ftms';
    else if (link.has(TACX.service, TACX.write)) {
      this.writer = (load) =>
        link.write(
          TACX.service,
          TACX.write,
          load.mode === 'erg' ? tacxTargetPower(load.watts) : tacxFlatRoad(),
        );
      kind = 'tacx';
    } else if (link.has(POWER.service, POWER.wahooControl)) {
      const write = (value: DataView): Promise<void> =>
        link.write(POWER.service, POWER.wahooControl, value);
      await write(wahooUnlock());
      this.writer = (load) =>
        write(load.mode === 'erg' ? wahooTargetPower(load.watts) : wahooFlatRoad());
      kind = 'wahoo';
    }

    // Messwerte unabhängig von der Steuerung: aus der besten Quelle, die es gibt.
    if (link.has(FTMS.service, FTMS.bikeData)) {
      await link.subscribe(FTMS.service, FTMS.bikeData, (v) => this.feed(parseIndoorBikeData(v)));
    } else if (link.has(TACX.service, TACX.notify)) {
      await link.subscribe(TACX.service, TACX.notify, (v) => this.feed(parseTacx(v)));
    } else if (link.has(POWER.service, POWER.measurement)) {
      const reader = new PowerServiceReader();
      await link.subscribe(POWER.service, POWER.measurement, (v) => this.feed(reader.read(v)));
    } else {
      throw new Error($localize`Das Gerät sendet keine Trainingsdaten.`);
    }
    this.kind.set(kind ?? 'power');
    this.controllable.set(this.writer != null);
  }

  /** `false`, wenn die Rolle sich über FTMS nicht auf Watt steuern lässt. */
  private async startFtms(link: BleLink): Promise<boolean> {
    let simulation = true;
    if (link.has(FTMS.service, FTMS.feature)) {
      const features = parseFtmsFeatures(await link.read(FTMS.service, FTMS.feature));
      if (!features.power) return false;
      simulation = features.simulation;
    }
    if (link.has(FTMS.service, FTMS.powerRange)) {
      const range = await link
        .read(FTMS.service, FTMS.powerRange)
        .then(parsePowerRange, () => null);
      if (range) this.range.set(range);
    }
    await link.subscribe(FTMS.service, FTMS.control, (value) => {
      const response = parseFtmsResponse(value);
      if (response) this.onResponse?.(response);
    });
    const command = (value: DataView): Promise<number> => this.ftmsCommand(link, value);
    const takeControl = async (): Promise<void> => {
      const result = await command(ftmsRequestControl());
      if (result !== FTMS_OK) throw new Error($localize`Eine andere App steuert die Rolle gerade.`);
      await command(ftmsStart()); // manche Rollen kennen den Befehl nicht, das ist egal
    };
    await takeControl();
    this.writer = async (load) => {
      // Ohne Simulation bleibt fürs freie Fahren nur der kleinste Widerstand in Watt.
      const value =
        load.mode === 'erg'
          ? ftmsTargetPower(load.watts)
          : simulation
            ? ftmsFlatRoad()
            : ftmsTargetPower(this.range().min);
      let result = await command(value);
      if (result === FTMS_NOT_PERMITTED) {
        await takeControl();
        result = await command(value);
      }
      if (result !== FTMS_OK) throw new Error(`FTMS-Ergebnis ${result}`);
    };
    return true;
  }

  /** Schickt einen Befehl und wartet auf die Antwort der Rolle. */
  private async ftmsCommand(link: BleLink, value: DataView): Promise<number> {
    const op = value.getUint8(0);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const answer = new Promise<number>((resolve, reject) => {
      this.onResponse = (r) => {
        if (r.op === op) resolve(r.result);
      };
      timer = setTimeout(
        () => reject(new Error($localize`Die Rolle antwortet nicht.`)),
        RESPONSE_MS,
      );
    });
    // Scheitert schon das Schreiben, wartet niemand mehr auf die Antwort.
    answer.catch(() => undefined);
    try {
      await link.write(FTMS.service, FTMS.control, value);
      return await answer;
    } finally {
      clearTimeout(timer);
      this.onResponse = null;
    }
  }

  private async flush(): Promise<void> {
    if (this.sending) return;
    this.sending = true;
    try {
      while (
        this.writer &&
        this.wanted &&
        (this.repeat || !sameLoad(this.wanted, this.applied()))
      ) {
        this.repeat = false;
        const load = this.wanted;
        const writer = this.writer;
        try {
          await writer(load);
          if (writer !== this.writer) continue; // inzwischen neu verbunden
          this.applied.set(load);
          this.failing.set(false);
        } catch {
          if (writer !== this.writer) continue;
          // Nicht in einer Schleife wiederholen: die Steuerung fragt jede Sekunde neu.
          this.failing.set(true);
          return;
        }
      }
    } finally {
      this.sending = false;
    }
  }

  /** Verbindung vergessen, Gerät und Wunsch behalten. */
  private drop(): void {
    this.link = null;
    this.writer = null;
    this.applied.set(null);
    this.failing.set(false);
    this.speedSample.set(null);
  }

  private onLost(device: BleDeviceRef): void {
    if (this.device !== device) return;
    this.drop();
    if (this.retries >= MAX_RETRIES) {
      void this.disconnect();
      this.lost.set(true);
      this.toasts.show($localize`Rolle getrennt. Im Menü unter „Rollentrainer“ neu verbinden.`);
      return;
    }
    if (this.retries === 0)
      this.toasts.show($localize`Verbindung zur Rolle verloren, verbinde neu …`);
    this.state.set('busy');
    this.retries += 1;
    clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(
      () => {
        this.open(device).catch(() => this.onLost(device));
      },
      Math.min(1000 * 2 ** this.retries, 15000),
    );
  }
}
