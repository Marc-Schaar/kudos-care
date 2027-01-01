import { Injectable, computed, inject, signal } from '@angular/core';

import { formatNumber } from '../../../../shared/units/units';
import { SettingsStore } from '../../core/settings-store';
import { NavRoute } from '../nav-models';
import { TileId, areaTiles, corridorTiles, tileKey } from './tile-grid';
import { TileSource } from './tile-source';
import { MapPack, TileStore } from './tile-store';

/** Grenzen des Kartendienstes je Ausschnitt, siehe `tile-source.ts`. */
const MAX_TILES = 3000;
const MAX_BYTES = 50 * 1024 * 1024;
const PARALLEL = 4;

/** So viele Routen bleiben liegen, die älteste macht der neuen Platz. */
const KEEP_ROUTES = 6;
/** Danach wird ein Ausschnitt beim nächsten Start neu geholt: Wege ändern sich. */
const FRESH_MS = 60 * 24 * 3_600_000;
/**
 * Wie groß Kacheln auf dem Gerät ungefähr sind, für die Angabe vor dem Laden: in der groben
 * Übersicht steckt je Kachel am meisten (gemessen rund um Zürich, mit Abschlag fürs Land).
 */
const typicalTileBytes = (z: number): number =>
  z <= 9 ? 300_000 : z === 10 ? 180_000 : z === 11 ? 110_000 : z === 12 ? 70_000 : 55_000;
/** Pause nach einem Abbruch, obwohl der Browser Netz meldet; verdoppelt sich bis zur Grenze. */
const RETRY_MS = 20_000;
const RETRY_MAX_MS = 600_000;

const AREA_RADIUS_M = 15_000;
export const AREA_ID = 'area';

interface PackProgress {
  id: string;
  done: number;
  total: number;
}

/**
 * `waiting` = angefangen, aber gerade kein Netz; geht von selbst weiter. `none` heißt: kommt beim
 * Start der Route mit, `skipped`: kommt nicht von selbst, weil das Gerät Daten sparen soll.
 */
export type PackState = 'none' | 'skipped' | 'loading' | 'waiting' | 'ready';

/** Erkennt dieselbe Route wieder, auch nach einem Neustart und egal, woher sie kam. */
export function routeId({ points, lengthM }: NavRoute): string {
  return [points[0], points[points.length >> 1], points[points.length - 1]]
    .flatMap((p) => [p.lat.toFixed(4), p.lon.toFixed(4)])
    .concat(String(Math.round(lengthM)))
    .join(',');
}

const typicalBytes = (tiles: readonly TileId[]): number =>
  tiles.slice(0, MAX_TILES).reduce((sum, t) => sum + typicalTileBytes(t.z), 0);

/** So viel Platz braucht die Karte einer Route ungefähr. */
export const routeBytes = (route: NavRoute): number => typicalBytes(corridorTiles(route.points));
/** Dasselbe für die Umgebung; weiter im Norden sind die Kacheln kleiner und es werden mehr. */
export const areaBytes = (lat: number): number => typicalBytes(areaTiles(lat, 0, AREA_RADIUS_M));

/** „4 MB“, als Schätzung (`rough`) ab 10 MB in Fünferschritten. */
export function megabytes(bytes: number, rough = false): string {
  const mb = bytes / 1_000_000;
  const shown = rough && mb >= 10 ? Math.round(mb / 5) * 5 : Math.max(1, Math.round(mb));
  return `${formatNumber(shown)}\u00a0MB`;
}

const savesData = (): boolean =>
  (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;

/**
 * Karten, die auf dem Gerät liegen. Wer eine Route startet, nimmt ihre Karte mit, ohne daran zu
 * denken: im Wald, im Tal und im Ausland fehlt das Netz genau dort, wo man die Karte braucht.
 */
@Injectable({ providedIn: 'root' })
export class MapPacks {
  private readonly source = inject(TileSource);
  private readonly store = inject(TileStore);
  private readonly settings = inject(SettingsStore);

  private readonly saved = signal<readonly MapPack[]>([]);
  private readonly progress = signal<PackProgress | null>(null);
  /** Warum sich nichts sichern lässt: der Browser erlaubt es nicht, oder das Gerät ist voll. */
  readonly problem = signal<'blocked' | 'full' | null>(null);
  /** Die Umgebung zuerst, dann das zuletzt Gesicherte. */
  readonly packs = computed(() =>
    [...this.saved()].sort(
      (a, b) => Number(b.kind === 'area') - Number(a.kind === 'area') || b.savedAt - a.savedAt,
    ),
  );
  /** Welcher Ausschnitt gerade lädt, und wie weit er ist. */
  readonly loading = computed(() => {
    const p = this.progress();
    return p && { id: p.id, percent: Math.floor((100 * p.done) / p.total) };
  });

  private readonly ready = this.refresh();
  /** Ein Ausschnitt nach dem anderen, mehr erlaubt der Kartendienst nicht. */
  private queue: Promise<void> = Promise.resolve();
  /** Die Kacheln, die für eine Id gelten. Wer andere lädt, ist gelöscht oder ersetzt und hört auf. */
  private readonly wanted = new Map<string, readonly string[]>();
  private retryMs = RETRY_MS;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    window.addEventListener('online', () => void this.resume());
    void this.resume();
  }

  stateOf(route: NavRoute): PackState {
    const id = routeId(route);
    if (this.progress()?.id === id) return 'loading';
    const pack = this.saved().find((p) => p.id === id);
    if (pack) return pack.complete ? 'ready' : 'waiting';
    return savesData() ? 'skipped' : 'none';
  }

  /** Beim Start einer Route, ohne zu fragen. */
  takeAlong(route: NavRoute): void {
    if (this.settings.value().mapTiles && !savesData()) void this.keepRoute(route);
  }

  keepRoute(route: NavRoute): Promise<void> {
    return this.keep(routeId(route), 'route', route.name, corridorTiles(route.points));
  }

  keepArea(lat: number, lon: number): Promise<void> {
    return this.keep(AREA_ID, 'area', '', areaTiles(lat, lon, AREA_RADIUS_M));
  }

  async remove(id: string): Promise<void> {
    this.wanted.delete(id);
    const pack = this.saved().find((p) => p.id === id);
    if (!pack) return;
    await this.store.removePack(id);
    await this.refresh();
    await this.dropUnused(pack.tiles);
    if (this.problem() === 'full') this.problem.set(null);
  }

  private async keep(
    id: string,
    kind: MapPack['kind'],
    name: string,
    ids: readonly TileId[],
  ): Promise<void> {
    await this.ready;
    const tiles = ids.slice(0, MAX_TILES).map(tileKey);
    const old = this.saved().find((p) => p.id === id);
    const same =
      !!old && old.tiles.length === tiles.length && old.tiles.every((k, i) => k === tiles[i]);
    if (old && same && old.complete) {
      // Liegt schon da. Ist es alt, kommt es neu, und bis dahin gilt das Vorhandene.
      if (Date.now() - old.savedAt > FRESH_MS) await this.fill(old, true);
      return;
    }
    const pack: MapPack = { id, kind, name, tiles, bytes: 0, savedAt: Date.now(), complete: false };
    try {
      await this.store.putPack(pack);
    } catch {
      this.problem.set('blocked');
      return;
    }
    // Sonst räumt der Browser nach ein paar Wochen ohne Besuch auf. Viele fragen dafür nicht.
    void navigator.storage?.persist?.().catch(() => false);
    await this.refresh();
    // Erst jetzt weg mit dem alten: gemeinsame Kacheln gehören schon zum neuen Ausschnitt.
    if (old && !same) await this.dropUnused(old.tiles);
    await this.makeRoom();
    await this.fill(pack, false);
  }

  /** Setzt fort, was ein Funkloch unterbrochen hat. */
  private async resume(): Promise<void> {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    await this.ready;
    if (!this.settings.value().mapTiles) return;
    for (const pack of this.saved()) {
      if (!pack.complete && this.progress()?.id !== pack.id) await this.fill(pack, false);
    }
  }

  private fill(pack: MapPack, anew: boolean): Promise<void> {
    this.wanted.set(pack.id, pack.tiles);
    const run = this.queue.then(() => this.download(pack, anew));
    this.queue = run.catch(() => this.progress.set(null));
    return this.queue;
  }

  private async download(pack: MapPack, anew: boolean): Promise<void> {
    const stale = (): boolean => this.wanted.get(pack.id) !== pack.tiles;
    if (stale() || navigator.onLine === false) return;
    const have = new Set(anew ? [] : await this.store.tileKeys());
    const todo = [...pack.tiles];
    const total = todo.length;
    let done = 0;
    let bytes = 0;
    let loaded = 0;
    let stopped = false;
    this.progress.set({ id: pack.id, done, total });

    const worker = async (): Promise<void> => {
      for (let key = todo.shift(); key && !stopped && !stale(); key = todo.shift()) {
        const kept = have.has(key) ? await this.store.tile(key) : undefined;
        const tile = kept ?? (await this.fetchTile(key));
        if (!tile) {
          stopped = true;
          return;
        }
        bytes += tile.byteLength;
        if (!kept) loaded += tile.byteLength;
        // Die groben Stufen kamen zuerst: an der Grenze fehlt höchstens Detail am Ende.
        if (loaded > MAX_BYTES) todo.length = 0;
        done += 1;
        this.progress.set({ id: pack.id, done, total });
      }
    };
    await Promise.all(Array.from({ length: PARALLEL }, worker));
    this.progress.set(null);

    if (stale()) {
      // Währenddessen gelöscht oder ersetzt: was seither dazukam, gehört niemandem mehr.
      await this.dropUnused(pack.tiles);
      return;
    }
    if (stopped) {
      this.retryLater();
      return;
    }
    this.retryMs = RETRY_MS;
    await this.store.putPack({ ...pack, bytes, savedAt: Date.now(), complete: true });
    await this.refresh();
  }

  /** Lädt und sichert eine Kachel. `null` = kein Netz oder kein Platz, hier hilft nur warten. */
  private async fetchTile(key: string): Promise<ArrayBuffer | null> {
    const [z, x, y] = key.split('/').map(Number);
    let bytes: ArrayBuffer;
    try {
      bytes = await this.source.load({ z, x, y });
    } catch {
      return null;
    }
    try {
      await this.store.putTile(key, bytes);
      return bytes;
    } catch {
      this.problem.set('full');
      return null;
    }
  }

  private retryLater(): void {
    if (this.retryTimer || this.problem() || navigator.onLine === false) return;
    this.retryTimer = setTimeout(() => void this.resume(), this.retryMs);
    this.retryMs = Math.min(this.retryMs * 2, RETRY_MAX_MS);
  }

  private async makeRoom(): Promise<void> {
    const routes = this.packs().filter((p) => p.kind === 'route');
    for (const pack of routes.slice(KEEP_ROUTES)) await this.remove(pack.id);
  }

  private async dropUnused(tiles: readonly string[]): Promise<void> {
    const used = new Set(this.saved().flatMap((p) => p.tiles));
    await this.store.removeTiles(tiles.filter((key) => !used.has(key)));
  }

  private async refresh(): Promise<void> {
    try {
      this.saved.set(await this.store.packs());
    } catch {
      this.problem.set('blocked');
    }
  }
}
