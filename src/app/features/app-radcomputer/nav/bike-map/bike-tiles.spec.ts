import { TestBed } from '@angular/core/testing';

import { BikeTiles } from './bike-tiles';
import { FakeSource, MemoryTiles } from './testing';
import { parentOf, tileKey } from './tile-grid';
import { TileSource } from './tile-source';
import { TileStore } from './tile-store';

describe('Kacheln für die Karte am Lenker', () => {
  const here = { z: 14, x: 8580, y: 5737 };
  let store: MemoryTiles;
  let source: FakeSource;
  let tiles: BikeTiles;

  beforeEach(() => {
    store = new MemoryTiles();
    source = new FakeSource();
    TestBed.configureTestingModule({
      providers: [
        { provide: TileStore, useValue: store },
        { provide: TileSource, useValue: source },
      ],
    });
    tiles = TestBed.inject(BikeTiles);
  });

  it('nimmt, was auf dem Handy liegt, und fragt dafür nicht das Netz', async () => {
    store.kept.set(tileKey(here), new ArrayBuffer(0));
    expect(tiles.best(here)).toBeNull();
    await vi.waitFor(() => expect(tiles.best(here)).toMatchObject(here));
    expect(source.asked).toEqual([]);
  });

  it('meldet jede neue Kachel, damit die Karte neu zeichnet', async () => {
    tiles.best(here);
    const before = tiles.version();
    await vi.waitFor(() => expect(tiles.version()).toBeGreaterThan(before));
    // Ein leerer Puffer ist gültig, acht Nullbytes sind keine Kachel: dann eben keine.
    expect(source.asked).toEqual([tileKey(here)]);
  });

  it('zeigt ohne Netz die gröbere Kachel, wenn die feine fehlt', async () => {
    const coarse = parentOf(parentOf(here));
    store.kept.set(tileKey(coarse), new ArrayBuffer(0));
    source.online = false;
    await vi.waitFor(() => expect(tiles.best(here)).toMatchObject(coarse));
  });

  it('hält alles, was ein großer Bildschirm zeigt, statt endlos nachzuladen', async () => {
    const wall = Array.from({ length: 60 }, (_, i) => ({ z: 14, x: 8500 + i, y: 5700 }));
    for (const id of wall) store.kept.set(tileKey(id), new ArrayBuffer(0));
    await vi.waitFor(() => expect(tiles.take(wall)).toHaveLength(60));
    const before = tiles.version();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(tiles.take(wall)).toHaveLength(60);
    expect(tiles.version()).toBe(before);
  });

  it('versucht es mit Netz noch einmal', async () => {
    source.online = false;
    tiles.best(here);
    const before = tiles.version();
    await vi.waitFor(() => expect(tiles.version()).toBeGreaterThan(before));
    store.kept.set(tileKey(here), new ArrayBuffer(0));
    expect(tiles.best(here)).toBeNull();
    window.dispatchEvent(new Event('online'));
    await vi.waitFor(() => expect(tiles.best(here)).toMatchObject(here));
  });
});
