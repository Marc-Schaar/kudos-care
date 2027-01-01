import { Injectable } from '@angular/core';

/** Eine fertige Fahrt, die noch nicht im Konto ist. */
export interface KeptRide {
  /** UUID der Fahrt, geht als `external_id` mit: zweimal Hochladen legt nichts doppelt an. */
  id: string;
  name: string;
  /** Beginn der Fahrt (ms), 0 wenn unbekannt. */
  startedAt: number;
  distanceKm: number;
  movingMs: number;
  /** Die Formularfelder für `activities/import/`, ohne die Datei. */
  fields: [string, string][];
  fileName: string;
  tcx: string;
  /** Warum der Server sie nicht angenommen hat. Leer, solange es nur am Netz oder Konto lag. */
  problem: string;
}

const DB_NAME = 'kudos-care';
const STORE = 'kept-rides';

/**
 * Ablage für fertige Fahrten auf dem Gerät. IndexedDB statt `localStorage`: eine lange Fahrt sind
 * mehrere Megabyte, dort wäre nach ein, zwei Fahrten kein Platz mehr für die laufende.
 */
@Injectable({ providedIn: 'root' })
export class RideStore {
  private db: Promise<IDBDatabase> | null = null;

  all(): Promise<KeptRide[]> {
    return this.run<KeptRide[]>('readonly', (s) => s.getAll());
  }

  async put(ride: KeptRide): Promise<void> {
    await this.run('readwrite', (s) => s.put(ride));
  }

  async remove(id: string): Promise<void> {
    await this.run('readwrite', (s) => s.delete(id));
  }

  private async run<T>(
    mode: IDBTransactionMode,
    action: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> {
    const db = await this.open();
    return new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = action(tx.objectStore(STORE));
      // Erst mit dem Abschluss der Transaktion liegt es wirklich auf dem Gerät.
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = tx.onerror = () => reject(tx.error ?? new Error('Speicher nicht verfügbar'));
    });
  }

  private open(): Promise<IDBDatabase> {
    this.db ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('Speicher nicht verfügbar'));
    }).catch((err: unknown) => {
      // Beim nächsten Mal neu versuchen statt den Fehler zu behalten.
      this.db = null;
      throw err;
    });
    return this.db;
  }
}
