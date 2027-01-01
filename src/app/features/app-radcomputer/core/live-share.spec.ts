import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { StravaService } from '../../../shared/services/strava-service/strava-service';
import { NavRoute } from '../nav/nav-models';
import { buildRoute } from '../nav/route-builder';
import { RouteGuide } from '../nav/route-guide';
import { Gps } from './gps';
import { Heading } from './heading';
import { LiveShare, SharedLink } from './live-share';
import { GpsFix, RideStats, TrackPoint } from './models';
import { RideBike } from './ride-bike';
import { RideRecorder } from './ride-recorder';
import { RideSync } from './ride-sync';

const START = new Date('2027-05-10T16:00:00Z').getTime();
/** Ein Punkt je 10 m nach Norden. */
const track = (meters: number): TrackPoint[] =>
  Array.from({ length: meters / 10 + 1 }, (_, i) => [
    START + i * 2000,
    51.047 + (i * 10) / 111_195,
    7.012,
    null,
    i * 10,
    null,
    null,
    null,
  ]);

const LINK: SharedLink = { token: 'abc', name: 'Jo', every_ride: false, watched_at: null };

describe('LiveShare', () => {
  let http: HttpTestingController;
  let live: LiveShare;

  const status = signal<'idle' | 'running' | 'paused'>('idle');
  const stats = signal({} as RideStats);
  const indoor = signal(false);
  const fix = signal<GpsFix | null>(null);
  const route = signal<NavRoute | null>(null);
  const progress = signal<{ remainingM: number } | null>(null);
  let points: TrackPoint[] = [];

  /** So weit gefahren, und dort steht man gerade. */
  function rideTo(meters: number): void {
    points = track(meters);
    const [t, lat, lon] = points.at(-1)!;
    fix.set({ lat: lat!, lon: lon!, t } as GpsFix);
    stats.set({ startedAt: START, distanceM: meters, movingMs: meters * 200 } as RideStats);
    status.set('running');
  }

  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ now: START });
    status.set('idle');
    indoor.set(false);
    route.set(null);
    progress.set(null);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: RideRecorder,
          useValue: {
            status,
            stats,
            indoor,
            speed: signal(5),
            displayState: computed(() => status()),
            snapshot: () => ({ track: points }),
          },
        },
        { provide: RideSync, useValue: { rideId: () => 'fahrt-1' } },
        { provide: Gps, useValue: { fix } },
        { provide: Heading, useValue: { value: signal(12) } },
        { provide: RouteGuide, useValue: { route, progress } },
        { provide: RideBike, useValue: { current: signal({ id: 4 }) } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => {
    http.verify();
    vi.useRealTimers();
    localStorage.clear();
  });

  const settle = (ms = 0) => vi.advanceTimersByTimeAsync(ms);
  const share = (r: { url: string }) => r.url.endsWith('/radcomputer/live/');
  const position = (r: { url: string }) => r.url.endsWith('/radcomputer/live/position/');

  async function open(link: SharedLink | null): Promise<void> {
    live = TestBed.inject(LiveShare);
    await settle();
    http.expectOne((r) => share(r) && r.method === 'GET').flush({ share: link });
    await settle();
  }

  async function answer(have: number, route_id = ''): Promise<Record<string, unknown>> {
    const request = http.expectOne(position);
    request.flush({ have, route_id, watched_at: null });
    await settle();
    return request.request.body;
  }

  it('schickt ohne Link nichts, auch nicht während der Fahrt', async () => {
    await open(null);
    rideTo(2000);
    await settle(60_000);
    expect(live.active()).toBe(false);
    http.expectNone(position);
  });

  it('fragt als Gast gar nicht erst nach', async () => {
    TestBed.inject(StravaService).signedOut.set(true);
    live = TestBed.inject(LiveShare);
    await settle(60_000);
    http.expectNone(share);
  });

  it('teilt auf der Rolle nichts', async () => {
    await open(LINK);
    indoor.set(true);
    rideTo(2000);
    await settle(60_000);
    http.expectNone(position);
  });

  it('verschweigt die Stelle, solange man nah am Start ist', async () => {
    await open(LINK);
    rideTo(200);
    await settle(1000);
    const body = await answer(0);
    expect(body).toMatchObject({ near_start: true, here: null, heading: null, points: [] });
    expect(JSON.stringify(body)).not.toContain('51.04');
  });

  it('erzählt ab dem Punkt, den der Server schon hat', async () => {
    await open(LINK);
    rideTo(2000);
    await settle(1000);
    const first = await answer(20);
    const sent = (first['points'] as unknown[]).length;
    expect(first).toMatchObject({ near_start: false, from_index: 0, bike_id: 4, state: 'riding' });
    expect(sent).toBeGreaterThan(25);

    // Der Server kennt erst 20 davon: der Rest kommt gleich, nicht erst nach 15 s.
    await settle(3000);
    const second = await answer(sent);
    expect(second['from_index']).toBe(20);
    expect((second['points'] as unknown[]).length).toBe(sent - 20);

    await settle(10_000);
    http.expectNone(position);
    await settle(5000);
    expect((await answer(sent))['points']).toEqual([]);
  });

  it('schickt die Route einmal und daraus die Ankunft', async () => {
    await open(LINK);
    rideTo(2000);
    const line = track(8000).map(([, lat, lon]) => [lat, lon] as [number, number]);
    route.set(buildRoute('Runde', line, { cues: [] }));
    progress.set({ remainingM: 6000 });
    await settle(1000);
    const first = await answer(99, '');
    expect((first['route'] as unknown[]).length).toBeGreaterThan(50);
    expect(first['remaining_m']).toBe(6000);
    // 2 km in 400 s, für 6 km also noch 20 min.
    expect(Date.parse(first['eta'] as string) - Date.now()).toBeCloseTo(1_200_000, -4);

    await settle(3000);
    const second = await answer(99, first['route_id'] as string);
    await settle(15_000);
    const third = await answer(99, first['route_id'] as string);
    expect(second['route']).toBeDefined();
    expect(third).not.toHaveProperty('route');
  });

  it('behält eine Route aus Strava für sich, samt Rest und Ankunft', async () => {
    await open(LINK);
    rideTo(2000);
    const line = track(8000).map(([, lat, lon]) => [lat, lon] as [number, number]);
    route.set({ ...buildRoute('Runde', line, { cues: [] }), fromStrava: true });
    progress.set({ remainingM: 6000 });
    await settle(1000);
    const body = await answer(99);
    expect(body).toMatchObject({ route_id: '', remaining_m: null, eta: null });
    expect(body).not.toHaveProperty('route');
  });

  it('nennt es erst nach einer Minute eine Pause', async () => {
    await open(LINK);
    rideTo(2000);
    status.set('paused');
    await settle(1000);
    expect((await answer(99))['state']).toBe('riding');
    await settle(60_000);
    const bodies = http.match(position).map((r) => {
      r.flush({ have: 99, route_id: '', watched_at: null });
      return r.request.body as Record<string, unknown>;
    });
    await settle(60_000);
    expect(bodies.at(-1)!['state']).toBe('riding');
    expect((await answer(99))['state']).toBe('paused');
  });

  it('sagt es, wenn das Netz fehlt, und macht danach weiter', async () => {
    await open(LINK);
    rideTo(2000);
    await settle(1000);
    http.expectOne(position).error(new ProgressEvent('error'));
    await settle();
    expect(live.offline()).toBe(true);
    await settle(15_000);
    await answer(99);
    expect(live.offline()).toBe(false);
  });

  it('hört auf, wenn das Teilen woanders beendet wurde', async () => {
    await open(LINK);
    rideTo(2000);
    await settle(1000);
    http.expectOne(position).flush({}, { status: 410, statusText: 'Gone' });
    await settle(30_000);
    expect(live.share()).toBeNull();
    http.expectNone(position);
  });

  it('meldet das Ende auch dann, wenn beim Speichern kein Netz da ist', async () => {
    await open(LINK);
    rideTo(2000);
    TestBed.tick();
    live.finish('finished');
    status.set('idle');
    http.expectOne(position).error(new ProgressEvent('error'));
    await settle();
    // Der Link galt für diese Fahrt.
    expect(live.share()).toBeNull();

    await settle(61_000);
    const body = await answer(0);
    expect(body).toMatchObject({ state: 'finished', ride_id: 'fahrt-1', distance_m: 2000 });
    expect(body).not.toHaveProperty('here');
    await settle(120_000);
    http.expectNone(position);
  });

  it('behält den Link für jede Fahrt, und nach dem Verwerfen auch den für eine', async () => {
    await open(LINK);
    rideTo(2000);
    live.finish('discarded');
    await answer(0);
    expect(live.share()?.token).toBe('abc');
    live.share.set({ ...LINK, every_ride: true });
    live.finish('finished');
    await answer(0);
    expect(live.share()?.token).toBe('abc');
  });

  it('beginnt mit einem neuen Link von vorn', async () => {
    await open(LINK);
    rideTo(2000);
    await settle(1000);
    const sent = ((await answer(99))['points'] as unknown[]).length;
    const saving = live.save('Jo', true);
    await settle();
    http
      .expectOne((r) => share(r) && r.method === 'PUT')
      .flush({ share: { ...LINK, token: 'neu', every_ride: true } });
    await saving;
    await settle(1000);
    const body = await answer(99);
    expect(body['from_index']).toBe(0);
    expect((body['points'] as unknown[]).length).toBe(sent);
  });

  it('räumt auf, wenn sich jemand abmeldet', async () => {
    await open(LINK);
    TestBed.inject(StravaService).signedOut.set(true);
    TestBed.tick();
    expect(live.share()).toBeNull();
    expect(localStorage.getItem('radcomputer.live.v1')).toBeNull();
  });
});
