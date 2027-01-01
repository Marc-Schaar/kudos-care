import { TileId, tileKey } from './tile-grid';
import { MapPack } from './tile-store';

/** Der Kartenspeicher ohne IndexedDB, das kennt jsdom nicht. Nur für Tests. */
export class MemoryTiles {
  readonly kept = new Map<string, ArrayBuffer>();
  readonly packed = new Map<string, MapPack>();
  refuses = false;

  tile = async (key: string) => this.kept.get(key);
  tileKeys = async () => [...this.kept.keys()];
  putTile = async (key: string, bytes: ArrayBuffer) => void this.kept.set(key, bytes);
  packs = async () => [...this.packed.values()];
  putPack = async (pack: MapPack) => {
    if (this.refuses) throw new Error('voll');
    this.packed.set(pack.id, pack);
  };
  removePack = async (id: string) => void this.packed.delete(id);
  removeTiles = async (keys: readonly string[]) => keys.forEach((k) => this.kept.delete(k));
}

/** Ein Kartendienst, dem man das Netz abdrehen kann. */
export class FakeSource {
  readonly asked: string[] = [];
  online = true;
  /** So viele Kacheln kommen noch, dann ist das Netz weg. */
  budget = Infinity;
  busiest = 0;
  private running = 0;

  load = async (id: TileId): Promise<ArrayBuffer> => {
    this.running += 1;
    this.busiest = Math.max(this.busiest, this.running);
    await new Promise((resolve) => setTimeout(resolve));
    this.running -= 1;
    if (!this.online || this.budget <= 0) throw new Error('kein Netz');
    this.budget -= 1;
    this.asked.push(tileKey(id));
    return new ArrayBuffer(8);
  };
}
