import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { SettingsStore } from '../../core/settings-store';
import { NavRoute } from '../nav-models';
import { MapPacks, megabytes, routeBytes } from './map-packs';
import { FakeSource, MemoryTiles } from './testing';
import { TileSource } from './tile-source';
import { TileStore } from './tile-store';

const route = (name: string, lat: number, lon = 8.5): NavRoute => ({
  name,
  points: [
    { lat, lon, dist: 0 },
    { lat: lat + 0.02, lon: lon + 0.02, dist: 2700 },
  ],
  cues: [],
  lengthM: 2700,
  destination: null,
});

describe('Karten auf dem Handy', () => {
  let store: MemoryTiles;
  let source: FakeSource;
  let packs: MapPacks;

  beforeEach(() => {
    localStorage.clear();
    store = new MemoryTiles();
    source = new FakeSource();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: TileStore, useValue: store },
        { provide: TileSource, useValue: source },
      ],
    });
    packs = TestBed.inject(MapPacks);
  });

  it('holt jede Kachel der Route einmal, höchstens vier zugleich', async () => {
    const see = route('Am See', 47.3);
    expect(packs.stateOf(see)).toBe('none');
    const saved = packs.keepRoute(see);
    await vi.waitFor(() => expect(packs.stateOf(see)).toBe('loading'), { interval: 1 });
    await saved;
    expect(packs.stateOf(see)).toBe('ready');
    expect(source.busiest).toBe(4);
    expect(new Set(source.asked).size).toBe(source.asked.length);
    expect(store.kept.size).toBe(source.asked.length);
    expect(packs.packs()[0]).toMatchObject({ name: 'Am See', bytes: store.kept.size * 8 });
  });

  it('lädt dieselbe Route kein zweites Mal', async () => {
    await packs.keepRoute(route('Am See', 47.3));
    const before = source.asked.length;
    await packs.keepRoute(route('Am See', 47.3));
    expect(source.asked.length).toBe(before);
    expect(packs.packs()).toHaveLength(1);
  });

  it('macht nach dem Funkloch da weiter, wo es abbrach', async () => {
    const see = route('Am See', 47.3);
    source.budget = 6;
    await packs.keepRoute(see);
    expect(packs.stateOf(see)).toBe('waiting');
    expect(store.kept.size).toBe(6);

    source.budget = Infinity;
    window.dispatchEvent(new Event('online'));
    await vi.waitFor(() => expect(packs.stateOf(see)).toBe('ready'));
    expect(new Set(source.asked).size).toBe(source.asked.length);
  });

  it('behält beim Löschen, was eine andere Karte noch braucht', async () => {
    const see = route('Am See', 47.3);
    await packs.keepRoute(see);
    const own = new Set(store.kept.keys());
    await packs.keepRoute(route('Weiter am See', 47.31));
    await packs.remove(packs.packs().find((p) => p.name === 'Weiter am See')!.id);
    expect(new Set(store.kept.keys())).toEqual(own);
    await packs.remove(packs.packs()[0].id);
    expect(store.kept.size).toBe(0);
  });

  it('ersetzt die Umgebung, statt eine zweite anzulegen, auch mitten im Laden', async () => {
    const first = packs.keepArea(47.3, 8.5);
    await vi.waitFor(() => expect(store.kept.size).toBeGreaterThan(5), { interval: 1 });
    await Promise.all([first, packs.keepArea(52.5, 13.4)]);
    await vi.waitFor(() => expect(packs.loading()).toBeNull());
    expect(packs.packs()).toHaveLength(1);
    expect(packs.packs()[0].complete).toBe(true);
    expect(new Set(store.kept.keys())).toEqual(new Set(packs.packs()[0].tiles));
  });

  it('bricht ab, wenn man sie beim Laden löscht', async () => {
    const see = route('Am See', 47.3);
    const saved = packs.keepRoute(see);
    await vi.waitFor(() => expect(store.kept.size).toBeGreaterThan(2), { interval: 1 });
    await packs.remove(packs.packs()[0].id);
    await saved;
    expect(packs.packs()).toEqual([]);
    expect(store.kept.size).toBe(0);
  });

  it('behält sechs Routen und wirft die älteste weg', async () => {
    for (let i = 0; i < 7; i++) {
      vi.spyOn(Date, 'now').mockReturnValue(1_000_000 + i);
      await packs.keepRoute(route(`Route ${i}`, 47 + i / 10));
    }
    vi.restoreAllMocks();
    expect(packs.packs().map((p) => p.name)).toEqual([6, 5, 4, 3, 2, 1].map((i) => `Route ${i}`));
  });

  it('sagt es, wenn der Browser keinen Speicher hergibt', async () => {
    store.refuses = true;
    await packs.keepRoute(route('Am See', 47.3));
    expect(packs.problem()).toBe('blocked');
    expect(source.asked).toEqual([]);
  });

  it('nimmt beim Start nichts mit, wenn das Kartenbild abgestellt ist', async () => {
    TestBed.inject(SettingsStore).patch({ mapTiles: false });
    packs.takeAlong(route('Am See', 47.3));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(source.asked).toEqual([]);
  });

  it('nennt die Größe vorher nur grob', () => {
    expect(megabytes(3_600_000)).toBe('4\u00a0MB');
    expect(megabytes(200_000)).toBe('1\u00a0MB');
    expect(megabytes(23_100_000, true)).toBe('25\u00a0MB');
    expect(routeBytes(route('Am See', 47.3))).toBeGreaterThan(500_000);
  });
});
