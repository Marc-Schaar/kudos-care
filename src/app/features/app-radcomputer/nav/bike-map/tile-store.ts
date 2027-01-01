import { Injectable } from '@angular/core';

/** Ein Kartenausschnitt auf dem Gerät: eine Route oder die Umgebung. */
export interface MapPack {
  id: string;
  kind: 'route' | 'area';
  name: string;
  /** Kacheln, die dazugehören (`z/x/y`). Mehrere Ausschnitte teilen sich welche. */
  tiles: string[];
  /** Größe aller Kacheln darin, auch der mit anderen geteilten. */
  bytes: number;
  savedAt: number;
  /** Erst vollständig, wenn jede Kachel da ist; ein abgebrochener wird fortgesetzt. */
  complete: boolean;
}

const DB_NAME = 'kudos-map';
const TILES = 'tiles';
const PACKS = 'packs';

/** Kartenkacheln und Ausschnitte in der IndexedDB, neben den Fahrten, aber in eigener Datenbank. */
@Injectable({ providedIn: 'root' })
export class TileStore {
  private db: Promise<IDBDatabase> | null = null;

  tile(key: string): Promise<ArrayBuffer | undefined> {
    return this.run<ArrayBuffer | undefined>(TILES, 'readonly', (s) => s.get(key));
  }

  async tileKeys(): Promise<string[]> {
    return (await this.run(TILES, 'readonly', (s) => s.getAllKeys())).map(String);
  }

  async putTile(key: string, bytes: ArrayBuffer): Promise<void> {
    await this.run(TILES, 'readwrite', (s) => s.put(bytes, key));
  }

  packs(): Promise<MapPack[]> {
    return this.run<MapPack[]>(PACKS, 'readonly', (s) => s.getAll());
  }

  async putPack(pack: MapPack): Promise<void> {
    await this.run(PACKS, 'readwrite', (s) => s.put(pack));
  }

  async removePack(id: string): Promise<void> {
    await this.run(PACKS, 'readwrite', (s) => s.delete(id));
  }

  /** Löscht alle genannten Kacheln in einem Zug. */
  async removeTiles(keys: readonly string[]): Promise<void> {
    if (!keys.length) return;
    const db = await this.open();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(TILES, 'readwrite');
      const store = tx.objectStore(TILES);
      for (const key of keys) store.delete(key);
      tx.oncomplete = () => resolve();
      tx.onabort = tx.onerror = () => reject(tx.error ?? new Error('Speicher nicht verfügbar'));
    });
  }

  private async run<T>(
    store: string,
    mode: IDBTransactionMode,
    action: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> {
    const db = await this.open();
    return new Promise<T>((resolve, reject) => {
      const tx = db.transaction(store, mode);
      const request = action(tx.objectStore(store));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = tx.onerror = () => reject(tx.error ?? new Error('Speicher nicht verfügbar'));
    });
  }

  private open(): Promise<IDBDatabase> {
    this.db ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore(TILES);
        request.result.createObjectStore(PACKS, { keyPath: 'id' });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('Speicher nicht verfügbar'));
    }).catch((err: unknown) => {
      this.db = null;
      throw err;
    });
    return this.db;
  }
}
