import { Injectable, inject, signal } from '@angular/core';

import { BikeTile, decodeTile } from './tile-decode';
import { MIN_TILE_ZOOM, TileId, parentOf, tileKey } from './tile-grid';
import { TileSource } from './tile-source';
import { TileStore } from './tile-store';

/** So viele gelesene Kacheln bleiben im Speicher, am Telefon sind das einige Bildschirme. */
const KEEP = 32;
/** Nach einem Fehler so lange warten, bis dieselbe Kachel noch einmal versucht wird. */
const RETRY_MS = 15_000;

type Entry = { tile: BikeTile } | { loading: true } | { failedAt: number };

/**
 * Kacheln für die Karte am Lenker: erst aus dem Speicher des Geräts, dann aus dem Netz. `best()`
 * fragt nicht, ob es Netz gibt, sondern nimmt, was da ist, zur Not eine gröbere Stufe.
 */
@Injectable({ providedIn: 'root' })
export class BikeTiles {
  private readonly source = inject(TileSource);
  private readonly store = inject(TileStore);
  private readonly entries = new Map<string, Entry>();
  /** Gelesen wird eine Kachel nach der anderen, sonst ruckelt die Anzeige beim Laden. */
  private reading: Promise<unknown> = Promise.resolve();
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private keep = KEEP;

  /** Zählt hoch, sobald es etwas Neues zu zeichnen gibt. */
  readonly version = signal(0);

  constructor() {
    window.addEventListener('online', () => this.retry());
  }

  /** Was von diesen Kacheln da ist, jede nur einmal. */
  take(ids: readonly TileId[]): (TileId & { tile: BikeTile })[] {
    // Nie weniger behalten, als gerade zu sehen ist: sonst verdrängt am großen Bildschirm eine
    // Kachel die andere, und beide laden endlos neu.
    this.keep = Math.max(KEEP, 2 * ids.length);
    const found = new Map<string, TileId & { tile: BikeTile }>();
    for (const id of ids) {
      const best = this.best(id);
      if (best) found.set(tileKey(best), best);
    }
    return [...found.values()];
  }

  /** Die beste vorhandene Kachel für diese Stelle. Was fehlt, wird angefordert. */
  best(id: TileId): (TileId & { tile: BikeTile }) | null {
    let at = id;
    let asked = false;
    for (;;) {
      const key = tileKey(at);
      const entry = this.entries.get(key);
      if (entry && 'tile' in entry) {
        // Zuletzt benutzt steht hinten, weggeworfen wird vorn.
        this.entries.delete(key);
        this.entries.set(key, entry);
        return { ...at, tile: entry.tile };
      }
      // Die gröbere Stufe nur holen, wenn die feinere gescheitert ist.
      if (!asked && !entry) {
        this.request(at, key);
        asked = true;
      } else if (entry && 'loading' in entry) {
        asked = true;
      }
      if (at.z <= MIN_TILE_ZOOM) return null;
      at = parentOf(at);
    }
  }

  private request(id: TileId, key: string): void {
    this.entries.set(key, { loading: true });
    void this.bytes(id, key)
      .then((bytes) => this.read(bytes))
      .then(
        (tile) => {
          this.entries.set(key, { tile });
          this.trim();
        },
        () => {
          this.entries.set(key, { failedAt: Date.now() });
          this.retryTimer ??= setTimeout(() => this.retry(), RETRY_MS);
        },
      )
      .finally(() => this.version.update((n) => n + 1));
  }

  private async bytes(id: TileId, key: string): Promise<ArrayBuffer> {
    const kept = await this.store.tile(key).catch(() => undefined);
    return kept ?? this.source.load(id);
  }

  private read(bytes: ArrayBuffer): Promise<BikeTile> {
    const next = this.reading.then(async () => {
      await new Promise((resolve) => setTimeout(resolve));
      return decodeTile(bytes);
    });
    this.reading = next.catch(() => undefined);
    return next;
  }

  /** Was gescheitert ist, darf es noch einmal versuchen. */
  private retry(): void {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    let any = false;
    for (const [key, entry] of this.entries) {
      if (!('failedAt' in entry)) continue;
      this.entries.delete(key);
      any = true;
    }
    if (any) this.version.update((n) => n + 1);
  }

  private trim(): void {
    for (const [key, entry] of this.entries) {
      if (this.entries.size <= this.keep) return;
      if ('tile' in entry) this.entries.delete(key);
    }
  }
}
