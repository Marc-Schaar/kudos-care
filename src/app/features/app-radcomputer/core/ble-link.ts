import { BleClient } from '@capacitor-community/bluetooth-le';

import { isNativeApp } from '../../../core/native/native';

/**
 * Eine Bluetooth-Verbindung, im Browser (Web Bluetooth) und in der Store-App (natives
 * Plugin) gleich zu bedienen. Für Geräte, mit denen man auch redet; Pulsgurt und
 * Powermeter lesen nur und bleiben in `sensors.ts`.
 */
export interface BleLink {
  has(service: string, characteristic: string): boolean;
  read(service: string, characteristic: string): Promise<DataView>;
  subscribe(
    service: string,
    characteristic: string,
    listener: (value: DataView) => void,
  ): Promise<void>;
  write(service: string, characteristic: string, value: DataView): Promise<void>;
  close(): Promise<void>;
}

/** Ein ausgewähltes Gerät; `open` geht auch nach einem Abriss noch einmal. */
export interface BleDeviceRef {
  id: string;
  name: string;
  open(onLost: () => void): Promise<BleLink>;
}

export interface BlePick {
  /** Eines davon muss das Gerät ankündigen. */
  services: string[];
  /** Nur im Browser: Geräte, die ihren Dienst nicht ankündigen, am Namen erkennen. */
  namePrefixes?: string[];
}

const key = (service: string, characteristic: string): string => `${service}/${characteristic}`;

/** Öffnet die Geräteauswahl. Wirft bei Abbruch; `isCancelled` erkennt das. */
export async function pickDevice(pick: BlePick): Promise<BleDeviceRef> {
  return isNativeApp() ? pickNative(pick) : pickWeb(pick);
}

/**
 * Holt ein früher gewähltes Gerät ohne Auswahl zurück. `null`, wenn der Browser das nicht erlaubt
 * (siehe `sensor-link.ts`).
 */
export async function recallDevice(
  id: string,
  name: string,
  pick: BlePick,
): Promise<BleDeviceRef | null> {
  if (isNativeApp()) {
    await initNative();
    const [device] = await BleClient.getDevices([id]);
    return device ? nativeRef(id, name) : null;
  }
  if (!navigator.bluetooth || !('getDevices' in navigator.bluetooth)) return null;
  const device = (await navigator.bluetooth.getDevices()).find((d) => d.id === id);
  return device ? webRef(device, pick) : null;
}

export function isCancelled(err: unknown): boolean {
  return err instanceof Error && (err.name === 'NotFoundError' || /cancel/i.test(err.message));
}

async function pickWeb(pick: BlePick): Promise<BleDeviceRef> {
  if (!navigator.bluetooth) {
    throw new Error(
      $localize`Dieser Browser kann kein Web Bluetooth. Auf dem iPhone die Seite in Bluefy öffnen.`,
    );
  }
  const device = await navigator.bluetooth.requestDevice({
    filters: [
      ...pick.services.map((service) => ({ services: [service] })),
      ...(pick.namePrefixes ?? []).map((namePrefix) => ({ namePrefix })),
    ],
    optionalServices: pick.services,
  });
  return webRef(device, pick);
}

const webRef = (device: BluetoothDevice, pick: BlePick): BleDeviceRef => ({
  id: device.id,
  name: device.name ?? '',
  open: (onLost) => openWeb(device, pick.services, onLost),
});

async function openWeb(
  device: BluetoothDevice,
  services: string[],
  onLost: () => void,
): Promise<BleLink> {
  const gatt = device.gatt!;
  const server = await gatt.connect();
  const found = new Map<string, BluetoothRemoteGATTCharacteristic>();
  try {
    for (const id of services) {
      try {
        const service = await server.getPrimaryService(id);
        for (const c of await service.getCharacteristics()) found.set(key(id, c.uuid), c);
      } catch (err) {
        if (!gatt.connected) throw err; // sonst: diesen Dienst hat das Gerät nicht
      }
    }
  } catch (err) {
    gatt.disconnect();
    throw err;
  }
  const lost = (): void => onLost();
  device.addEventListener('gattserverdisconnected', lost, { once: true });
  const get = (s: string, c: string): BluetoothRemoteGATTCharacteristic => {
    const characteristic = found.get(key(s, c));
    if (!characteristic) throw new Error($localize`Das Gerät hat diese Funktion nicht.`);
    return characteristic;
  };
  return {
    has: (s, c) => found.has(key(s, c)),
    read: (s, c) => get(s, c).readValue(),
    async subscribe(s, c, listener) {
      const characteristic = get(s, c);
      characteristic.addEventListener('characteristicvaluechanged', () => {
        if (characteristic.value) listener(characteristic.value);
      });
      await characteristic.startNotifications();
    },
    async write(s, c, value) {
      const characteristic = get(s, c);
      const data = value.buffer as ArrayBuffer;
      // Ältere Umsetzungen (Bluefy) kennen nur writeValue.
      if (characteristic.properties.write && characteristic.writeValueWithResponse)
        await characteristic.writeValueWithResponse(data);
      else if (!characteristic.properties.write && characteristic.writeValueWithoutResponse)
        await characteristic.writeValueWithoutResponse(data);
      else await characteristic.writeValue(data);
    },
    async close() {
      device.removeEventListener('gattserverdisconnected', lost);
      gatt.disconnect();
    },
  };
}

let nativeReady: Promise<void> | undefined;

async function initNative(): Promise<void> {
  nativeReady ??= BleClient.initialize({ androidNeverForLocation: true }).catch((err: unknown) => {
    nativeReady = undefined; // Bluetooth aus: beim nächsten Tippen neu versuchen
    throw err;
  });
  await nativeReady;
}

const nativeRef = (id: string, name: string): BleDeviceRef => ({
  id,
  name,
  open: (onLost) => openNative(id, onLost),
});

async function pickNative(pick: BlePick): Promise<BleDeviceRef> {
  await initNative();
  const device = await BleClient.requestDevice({ services: pick.services });
  return nativeRef(device.deviceId, device.name ?? '');
}

async function openNative(deviceId: string, onLost: () => void): Promise<BleLink> {
  let closed = false;
  await BleClient.connect(deviceId, () => {
    if (!closed) onLost();
  });
  const props = new Map<string, boolean>(); // Wert: mit Bestätigung beschreibbar
  for (const service of await BleClient.getServices(deviceId))
    for (const c of service.characteristics)
      props.set(key(service.uuid.toLowerCase(), c.uuid.toLowerCase()), c.properties.write);
  return {
    has: (s, c) => props.has(key(s, c)),
    read: (s, c) => BleClient.read(deviceId, s, c),
    subscribe: (s, c, listener) => BleClient.startNotifications(deviceId, s, c, listener),
    write: (s, c, value) =>
      props.get(key(s, c))
        ? BleClient.write(deviceId, s, c, value)
        : BleClient.writeWithoutResponse(deviceId, s, c, value),
    async close() {
      closed = true;
      await BleClient.disconnect(deviceId);
    },
  };
}
