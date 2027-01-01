import { Injectable, Signal, computed, inject, signal } from '@angular/core';

import { BleClient } from '@capacitor-community/bluetooth-le';

import { isNativeApp } from '../../../core/native/native';
import { CrankData, cadenceFrom, parseHeartRate, parsePower, uuid16 } from './ble-parsers';
import { SensorState } from './models';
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
/** Unter dieser Leistung und ohne Kadenz tritt niemand (Schwungmasse läuft nach). */
const PEDALLING_W = 30;
/** So viele Sekunden ohne Tritt gelten erst als Aufhören: einzelne Aussetzer nicht. */
const STILL_TICKS = 2;

interface Sample {
  value: number;
  at: number;
}

/**
 * Powermeter und Pulsgurt: im Browser über Web Bluetooth (auf dem iPhone nur im
 * Bluefy-Browser), in der Store-App über das native Bluetooth-Plugin (`connectNative`).
 */
@Injectable({ providedIn: 'root' })
export class Sensors {
  private readonly ticker = inject(Ticker);
  private readonly toasts = inject(Toasts);

  readonly supported = isNativeApp() || (typeof navigator !== 'undefined' && !!navigator.bluetooth);
  /** Store-App: verbundene Geräte-Ids des nativen Plugins. */
  private readonly nativeDevices: Record<SensorKey, { id: string; name: string } | null> = {
    pwr: null,
    hr: null,
  };
  private bleReady?: Promise<void>;
  /** Im Demo-Modus kommen die Werte aus der Simulation. */
  simulated = false;

  private readonly stateSignals: Record<SensorKey, ReturnType<typeof signal<SensorState>>> = {
    pwr: signal<SensorState>('off'),
    hr: signal<SensorState>('off'),
  };
  private readonly devices: Record<SensorKey, BluetoothDevice | null> = { pwr: null, hr: null };
  private readonly retries: Record<SensorKey, number> = { pwr: 0, hr: 0 };

  private readonly powerSample = signal<Sample | null>(null);
  private readonly hrSample = signal<Sample | null>(null);
  private readonly cadenceValue = signal<number | null>(null);
  private readonly power3sValue = signal<number | null>(null);
  private window: Sample[] = [];
  private crank: CrankData | null = null;
  private crankAt = 0;

  readonly power = computed(() => this.fresh(this.powerSample()));
  readonly hr = computed(() => this.fresh(this.hrSample()));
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

  state(key: SensorKey): Signal<SensorState> {
    return this.stateSignals[key].asReadonly();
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

  async connect(key: SensorKey): Promise<void> {
    const def = SENSOR_DEFS[key];
    const state = this.stateSignals[key];
    if (this.simulated) {
      this.toasts.show($localize`Demo-Modus: Sensoren sind simuliert.`);
      return;
    }
    if (state() === 'on') {
      const name = this.devices[key]?.name || this.nativeDevices[key]?.name;
      this.toasts.show(
        $localize`${def.name}:name: verbunden: ${name || $localize`ohne Namen`}:name2:`,
      );
      return;
    }
    if (state() === 'busy') return;
    if (isNativeApp()) {
      await this.connectNative(key);
      return;
    }
    if (!navigator.bluetooth) {
      this.toasts.show(
        $localize`Dieser Browser kann kein Web Bluetooth. Auf dem iPhone die Seite in Bluefy öffnen.`,
      );
      return;
    }
    try {
      state.set('busy');
      const device = await navigator.bluetooth.requestDevice({
        filters: [{ services: [def.service] }],
      });
      this.devices[key] = device;
      this.retries[key] = 0;
      device.addEventListener('gattserverdisconnected', () => this.onLost(key, device));
      await this.open(key, device);
      this.toasts.show(
        $localize`${def.name}:name: verbunden: ${device.name || $localize`ohne Namen`}:name2:`,
      );
    } catch (err) {
      state.set('off');
      // NotFoundError: Auswahl abgebrochen. Das ist kein Fehler.
      if (!(err instanceof Error) || err.name !== 'NotFoundError') {
        this.toasts.show(
          $localize`${def.name}:name: nicht verbunden: ${err instanceof Error ? err.message : $localize`unbekannter Fehler`}:message:`,
        );
      }
    }
  }

  private async open(key: SensorKey, device: BluetoothDevice): Promise<void> {
    const def = SENSOR_DEFS[key];
    const server = await device.gatt!.connect();
    const service = await server.getPrimaryService(def.service);
    const characteristic = await service.getCharacteristic(def.characteristic);
    characteristic.addEventListener('characteristicvaluechanged', () => {
      const value = characteristic.value;
      if (!value) return;
      if (key === 'pwr') this.handlePower(value);
      else this.handleHeartRate(value);
    });
    await characteristic.startNotifications();
    this.retries[key] = 0;
    this.stateSignals[key].set('on');
  }

  // ── Store-App: natives Bluetooth ────────────────────────────────────────────

  private async connectNative(key: SensorKey): Promise<void> {
    const def = SENSOR_DEFS[key];
    const state = this.stateSignals[key];
    try {
      state.set('busy');
      this.bleReady ??= BleClient.initialize({ androidNeverForLocation: true });
      await this.bleReady;
      const device = await BleClient.requestDevice({ services: [def.service] });
      this.nativeDevices[key] = { id: device.deviceId, name: device.name ?? '' };
      this.retries[key] = 0;
      await this.openNative(key, device.deviceId);
      this.toasts.show(
        $localize`${def.name}:name: verbunden: ${device.name || $localize`ohne Namen`}:name2:`,
      );
    } catch (err) {
      state.set('off');
      const message = err instanceof Error ? err.message : '';
      // Auswahl abgebrochen ist kein Fehler.
      if (!/cancel/i.test(message)) {
        this.toasts.show(
          $localize`${def.name}:name: nicht verbunden: ${message || $localize`unbekannter Fehler`}:message:`,
        );
      }
    }
  }

  private async openNative(key: SensorKey, deviceId: string): Promise<void> {
    const def = SENSOR_DEFS[key];
    await BleClient.connect(deviceId, () => this.onLostNative(key, deviceId));
    await BleClient.startNotifications(deviceId, def.service, def.characteristic, (value) => {
      if (key === 'pwr') this.handlePower(value);
      else this.handleHeartRate(value);
    });
    this.retries[key] = 0;
    this.stateSignals[key].set('on');
  }

  private onLostNative(key: SensorKey, deviceId: string): void {
    if (this.nativeDevices[key]?.id !== deviceId) return;
    const def = SENSOR_DEFS[key];
    if (this.retries[key] >= 8) {
      this.stateSignals[key].set('off');
      this.toasts.show(
        $localize`${def.name}:name: getrennt. Zum Verbinden ${def.short}:short: antippen.`,
      );
      return;
    }
    this.stateSignals[key].set('busy');
    this.retries[key] += 1;
    setTimeout(
      () => {
        this.openNative(key, deviceId).catch(() => this.onLostNative(key, deviceId));
      },
      Math.min(1000 * 2 ** this.retries[key], 15000),
    );
  }

  private onLost(key: SensorKey, device: BluetoothDevice): void {
    if (this.devices[key] !== device) return; // inzwischen ein anderes Gerät gewählt
    const def = SENSOR_DEFS[key];
    if (this.retries[key] >= 8) {
      this.stateSignals[key].set('off');
      this.toasts.show(
        $localize`${def.name}:name: getrennt. Zum Verbinden ${def.short}:short: antippen.`,
      );
      return;
    }
    this.stateSignals[key].set('busy');
    this.retries[key] += 1;
    setTimeout(
      () => {
        this.open(key, device).catch(() => this.onLost(key, device));
      },
      Math.min(1000 * 2 ** this.retries[key], 15000),
    );
  }

  private fresh(sample: Sample | null): number | null {
    return sample && this.ticker.now() - sample.at < STALE_MS ? sample.value : null;
  }

  private updateWindow(now: number): void {
    this.window = this.window.filter((s) => now - s.at <= 3000);
    const n = this.window.length;
    this.power3sValue.set(n ? this.window.reduce((sum, s) => sum + s.value, 0) / n : null);
  }
}
