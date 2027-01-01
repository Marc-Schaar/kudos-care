import { InjectionToken } from '@angular/core';
import { BleClient, BluetoothLe } from '@capacitor-community/bluetooth-le';

import { isNativeApp } from '../../../core/native/native';

/** Was gemessen wird und wo der Sensor es liefert. */
export interface SensorSource {
  service: string;
  characteristic: string;
}

/** Ein Sensor, den das Gerät kennt. `open` geht auch nach einem Abriss noch einmal. */
export interface SensorDevice {
  id: string;
  name: string;
  /** Verbindet und abonniert die Messwerte; wirft, wenn der Sensor schläft oder weg ist. */
  open(listen: (value: DataView) => void, onLost: () => void): Promise<void>;
  close(): Promise<void>;
}

export interface SensorLink {
  readonly supported: boolean;
  /** Öffnet die Geräteauswahl des Systems. */
  pick(source: SensorSource): Promise<SensorDevice>;
  /**
   * Holt einen früher gewählten Sensor ohne Auswahl zurück. `null`, wenn der Browser das nicht
   * erlaubt: die Store-App kann es, Chrome nur mit eingeschaltetem Versuchsschalter.
   */
  recall(id: string, name: string, source: SensorSource): Promise<SensorDevice | null>;
}

/** So lange horcht ein Versuch, ob der Sensor wach ist. */
const AWAKE_WITHIN_MS = 10_000;

// ── Browser ────────────────────────────────────────────────────────────────────

/** Chrome verbindet einen zurückgeholten Sensor erst, wenn er sich eben gemeldet hat. */
async function heard(device: BluetoothDevice): Promise<void> {
  if (!('watchAdvertisements' in device)) return;
  const stop = new AbortController();
  const { signal } = stop;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await new Promise<void>((resolve, reject) => {
      timer = setTimeout(() => reject(new Error('asleep')), AWAKE_WITHIN_MS);
      device.addEventListener('advertisementreceived', () => resolve(), { once: true });
      device.watchAdvertisements({ signal }).catch(reject);
    });
  } finally {
    clearTimeout(timer);
    stop.abort();
  }
}

function webDevice(device: BluetoothDevice, source: SensorSource, recalled: boolean): SensorDevice {
  let known = !recalled;
  return {
    id: device.id,
    name: device.name ?? '',
    async open(listen, onLost) {
      if (!known) await heard(device);
      const gatt = device.gatt!;
      const server = await gatt.connect();
      try {
        const service = await server.getPrimaryService(source.service);
        const characteristic = await service.getCharacteristic(source.characteristic);
        characteristic.addEventListener('characteristicvaluechanged', () => {
          if (characteristic.value) listen(characteristic.value);
        });
        await characteristic.startNotifications();
      } catch (err) {
        gatt.disconnect();
        throw err;
      }
      known = true;
      device.addEventListener('gattserverdisconnected', onLost, { once: true });
    },
    async close() {
      device.gatt?.disconnect();
    },
  };
}

const web: SensorLink = {
  supported: typeof navigator !== 'undefined' && !!navigator.bluetooth,
  async pick(source) {
    const device = await navigator.bluetooth.requestDevice({
      filters: [{ services: [source.service] }],
    });
    return webDevice(device, source, false);
  },
  async recall(id, _name, source) {
    if (!('getDevices' in navigator.bluetooth)) return null;
    const device = (await navigator.bluetooth.getDevices()).find((d) => d.id === id);
    return device ? webDevice(device, source, true) : null;
  },
};

// ── Store-App: natives Bluetooth ───────────────────────────────────────────────

let ready: Promise<void> | undefined;

function bluetooth(): Promise<void> {
  ready ??= BleClient.initialize({ androidNeverForLocation: true }).catch((err: unknown) => {
    ready = undefined; // Bluetooth aus: beim nächsten Mal neu versuchen
    throw err;
  });
  return ready;
}

function nativeDevice(id: string, name: string, source: SensorSource): SensorDevice {
  return {
    id,
    name,
    async open(listen, onLost) {
      // `BleClient` macht alles nacheinander. Das Warten auf einen schlafenden Sensor läuft daran
      // vorbei, sonst bekäme eine Rolle ihre Vorgaben so lange nicht. Danach geht es sofort.
      await BluetoothLe.connect({ deviceId: id, timeout: AWAKE_WITHIN_MS });
      await BleClient.connect(id, () => onLost());
      await BleClient.startNotifications(id, source.service, source.characteristic, listen);
    },
    close: () => BleClient.disconnect(id),
  };
}

const native: SensorLink = {
  supported: true,
  async pick(source) {
    await bluetooth();
    const device = await BleClient.requestDevice({ services: [source.service] });
    return nativeDevice(device.deviceId, device.name ?? '', source);
  },
  async recall(id, name, source) {
    await bluetooth();
    // iOS verbindet nur mit Geräten, die man vorher so abgeholt hat.
    const [device] = await BleClient.getDevices([id]);
    return device ? nativeDevice(id, name, source) : null;
  },
};

/** Als Token, damit Tests einen nachgebauten Sensor liefern können. */
export const SENSOR_LINK = new InjectionToken<SensorLink>('SENSOR_LINK', {
  providedIn: 'root',
  factory: () => (isNativeApp() ? native : web),
});
