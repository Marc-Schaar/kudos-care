import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { HEALTH, HEALTH_BUSY, HealthRide, HealthRoute } from '../../../../core/native/health';
import { NotificationService } from '../../../../shared/services/notification-service/notification-service';
import {
  CurrentUser,
  StravaService,
} from '../../../../shared/services/strava-service/strava-service';
import { RIDE_KEY } from '../../../app-radcomputer/core/unsaved-ride';
import { RideArchive } from '../ride-archive/ride-archive';
import { HealthRides } from './health-rides';

@Component({ template: '' })
class Page {}

const HOUR = 3_600_000;
const NOW = Date.UTC(2027, 0, 1, 18);
const UUID = 'A1B2C3D4-0000-4000-8000-00000000000A';

const ride = (id: string, hoursAgo: number, more: Partial<HealthRide> = {}): HealthRide => ({
  id,
  start: NOW - (hoursAgo + 1) * HOUR,
  end: NOW - hoursAgo * HOUR,
  active: 3000,
  meters: 20_000,
  title: '',
  app: 'Apple Watch',
  indoor: false,
  route: false,
  ...more,
});

describe('HealthRides', () => {
  const plugin = {
    status: vi.fn(),
    connect: vi.fn(),
    rides: vi.fn(),
    route: vi.fn(),
    allowRoutes: vi.fn(),
  };
  let http: HttpTestingController;
  let health: HealthRides;

  const setUp = (kind: 'apple_health' | 'health_connect' = 'apple_health') => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: '**', component: Page }]),
        { provide: HEALTH, useValue: { kind, plugin } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    signIn(7);
    health = TestBed.inject(HealthRides);
  };
  const signIn = (profile: number) =>
    TestBed.inject(StravaService).user.set({ profile_id: profile } as CurrentUser);
  const has = (...rides: HealthRide[]) => plugin.rides.mockResolvedValue({ rides });

  const nextUpload = async () => {
    let found = http.match((req) => req.url.endsWith('/activities/import/'));
    await vi.waitFor(() => {
      if (!found.length) found = http.match((req) => req.url.endsWith('/activities/import/'));
      expect(found).toHaveLength(1);
    });
    return { request: found[0], form: found[0].request.body as FormData };
  };
  const noUpload = () => http.expectNone((req) => req.url.endsWith('/activities/import/'));

  beforeEach(() => {
    localStorage.clear();
    vi.spyOn(Date, 'now').mockReturnValue(NOW);
    for (const method of Object.values(plugin)) method.mockReset();
    plugin.route.mockResolvedValue({ state: 'none', points: [] } satisfies HealthRoute);
    setUp();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  /** Eingeschaltet vor fünf Stunden. */
  const turnOnEarlier = (bike: number | null = 3) => {
    vi.mocked(Date.now).mockReturnValue(NOW - 5 * HOUR);
    health.turnOn(bike);
    vi.mocked(Date.now).mockReturnValue(NOW);
  };

  it('bringt neue Fahrten aufs gewählte Rad und sagt es einmal', async () => {
    const show = vi.spyOn(TestBed.inject(NotificationService), 'show');
    has(ride('alt', 8), ride(UUID, 2));
    turnOnEarlier();

    const looked = health.look();
    const { request, form } = await nextUpload();
    expect(form.get('external_id')).toBe(UUID.toLowerCase());
    expect(form.get('source')).toBe('apple_health');
    expect(form.get('device_name')).toBe('Apple Watch');
    expect(form.get('bike')).toBe('3');
    expect(form.get('upload_to_strava')).toBe('false');
    request.flush({ id: 12, created: true });
    expect(await looked).toBe('looked');

    expect(health.lastLook()?.brought).toBe(1);
    expect(show).toHaveBeenCalledOnce();
    expect(show.mock.calls[0][0]).toContain('Apple Health');

    // Später noch einmal: die Fahrt war schon dran, auch wenn sie hier inzwischen gelöscht ist.
    await health.look(true);
    noUpload();
  });

  it('merkt sich, was schon da war, und versucht es ohne Netz später wieder', async () => {
    has(ride('a', 3), ride('b', 1));
    turnOnEarlier();
    const first = health.look();
    (await nextUpload()).request.flush(
      { code: 'duplicate_ride' },
      { status: 409, statusText: 'Conflict' },
    );
    (await nextUpload()).request.error(new ProgressEvent('offline'));
    await first;
    expect(health.lastLook()?.brought).toBe(0);

    const second = health.look(true);
    const { request } = await nextUpload();
    request.flush({ id: 1, created: true });
    await second;
    noUpload();
    expect(health.lastLook()?.brought).toBe(1);
  });

  it('verliert keine Fahrt, wenn es das Rad nicht mehr gibt', async () => {
    has(ride('a', 1));
    turnOnEarlier();
    const first = health.look();
    (await nextUpload()).request.flush(
      { bike: ['Unbekanntes Rad.'] },
      { status: 400, statusText: 'Bad Request' },
    );
    await first;
    expect(health.bike()).toBeNull();

    const second = health.look(true);
    const { request, form } = await nextUpload();
    expect(form.has('bike')).toBe(false);
    request.flush({ id: 1, created: true });
    await second;
  });

  it('wartet, solange im Radcomputer eine Fahrt liegt', async () => {
    has(ride('a', 1));
    turnOnEarlier();
    localStorage.setItem(RIDE_KEY, '{}');
    expect(await health.look(true)).toBe('waiting');
    expect(plugin.rides).not.toHaveBeenCalled();
  });

  it('stört nicht im Radcomputer', async () => {
    has(ride('a', 1));
    turnOnEarlier();
    await TestBed.inject(Router).navigateByUrl('/app/radcomputer/fahrt');
    expect(await health.look()).toBe('waiting');
  });

  it('sieht von selbst höchstens alle zehn Minuten nach', async () => {
    has();
    turnOnEarlier();
    expect(await health.look()).toBe('looked');
    expect(await health.look()).toBe('waiting');
    expect(await health.look(true)).toBe('looked');
  });

  it('gehört zu einem Konto: für ein anderes ist es aus', async () => {
    has(ride('a', 1));
    turnOnEarlier();
    signIn(8);
    expect(health.on()).toBe(false);
    expect(await health.look(true)).toBe('waiting');
  });

  it('meldet eine gesperrte Strecke nur auf Android', async () => {
    plugin.route.mockResolvedValue({ state: 'ask', points: [] });
    has(ride('a', 1, { route: true }));
    await health.all();
    expect(health.lockedRoute()).toBeNull();

    TestBed.resetTestingModule();
    setUp('health_connect');
    has(ride('a', 30, { route: true }), ride('b', 1, { route: true }));
    await health.all();
    expect(health.lockedRoute()).toBe('b');

    plugin.allowRoutes.mockResolvedValue({ available: 'yes', allowed: true, history: true });
    plugin.route.mockResolvedValue({ state: 'ok', points: [] });
    await health.allowRoutes();
    expect(plugin.allowRoutes).toHaveBeenCalledWith({ id: 'b' });
    expect(health.lockedRoute()).toBeNull();
  });

  it('hält das Mitbringen an, wenn Health Connect gerade nichts hergibt', async () => {
    const archive = TestBed.inject(RideArchive);
    has(ride('a', 1, { route: true }));
    const opened = archive.openHealth('apple_health', () => health.all());
    await vi.waitFor(() => {
      const [check] = http.match((req) => req.url.endsWith('/import/check/'));
      expect(check.request.body.rides[0].elapsed_s).toBe(3600);
      check.flush({ known: [] });
    });
    await opened;
    expect(archive.phase()).toBe('ready');

    plugin.route.mockRejectedValue({ code: HEALTH_BUSY });
    await archive.bring(() => null);
    expect(archive.phase()).toBe('paused');
    expect(archive.pause()).toBe('health');
    expect(archive.missing()).toHaveLength(1);
    archive.reset();
  });

  it('räumt auf, wenn sich nichts lesen lässt', async () => {
    const archive = TestBed.inject(RideArchive);
    plugin.rides.mockRejectedValue(new Error('gesperrt'));
    await expect(archive.openHealth('apple_health', () => health.all())).rejects.toThrow();
    expect(archive.phase()).toBe('empty');
    expect(archive.source()).toBeNull();
  });
});
