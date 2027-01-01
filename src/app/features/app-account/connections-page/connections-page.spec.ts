import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { HEALTH } from '../../../core/native/health';
import { CurrentUser, StravaService } from '../../../shared/services/strava-service/strava-service';
import { HealthRides } from '../../app-activity/services/health-rides/health-rides';
import { BikeService } from '../../app-maintenance/services/bike-service/bike-service';
import { Wahoo, WahooState } from '../wahoo';
import { ConnectionsPage } from './connections-page';

const STATE = { available: 'yes', allowed: true, history: true };

describe('ConnectionsPage', () => {
  const plugin = { status: vi.fn(), connect: vi.fn(), rides: vi.fn(), route: vi.fn() };
  const bikes = signal([
    { id: 1, name: 'Grail', retired: false },
    { id: 2, name: 'Stadtrad', retired: false },
  ]);

  beforeEach(() => {
    localStorage.clear();
    plugin.status.mockResolvedValue(STATE);
    plugin.connect.mockResolvedValue(STATE);
    plugin.rides.mockResolvedValue({ rides: [] });
  });

  const open = async (phone: boolean) => {
    TestBed.configureTestingModule({
      imports: [ConnectionsPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: HEALTH, useValue: phone ? { kind: 'health_connect', plugin } : null },
        { provide: BikeService, useValue: { bikes, fetchBikes: () => of([]) } },
      ],
    });
    TestBed.inject(StravaService).user.set({
      profile_id: 1,
      strava_connected: false,
    } as CurrentUser);
    const fixture = TestBed.createComponent(ConnectionsPage);
    const el = fixture.nativeElement as HTMLElement;
    const settle = async () => {
      await fixture.whenStable();
      fixture.detectChanges();
    };
    const click = async (selector: string) => {
      el.querySelector<HTMLElement>(selector)!.click();
      await settle();
    };
    await settle();
    await settle();
    const answer = async (state: WahooState) => {
      TestBed.inject(Wahoo).load().subscribe();
      const requests = TestBed.inject(HttpTestingController).match((r) =>
        r.url.endsWith('/wahoo/'),
      );
      requests.forEach((request) => request.flush(state));
      await settle();
    };
    return { el, click, answer };
  };

  it('zeigt im Browser nur, was es dort gibt', async () => {
    const { el } = await open(false);
    expect([...el.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual([
      '/app/konto/strava',
      '/app/activities/mitbringen',
    ]);
    expect(el.querySelector('[role=switch]')).toBeNull();
  });

  it('nennt Wahoo nur, wenn der Server Zugang hat oder noch Fahrten von dort da sind', async () => {
    const { el, answer } = await open(false);
    const wahoo = { connected: false, needs_reconnect: false, bike: null, last_ride_at: null };
    await answer({ ...wahoo, available: false, rides: 0, history: null });
    expect(el.textContent).not.toContain('Wahoo');
    await answer({ ...wahoo, available: false, rides: 4, history: null });
    expect(el.querySelector('a[href="/app/konto/wahoo"]')?.textContent).toContain(
      'Nicht verbunden',
    );
  });

  it('schaltet Health Connect ein und fragt nach dem Rad, statt zu raten', async () => {
    const { el, click } = await open(true);
    expect(el.querySelector('select')).toBeNull();
    await click('[role=switch]');
    expect(plugin.connect).toHaveBeenCalled();
    expect(TestBed.inject(HealthRides).on()).toBe(true);
    expect(el.querySelector('select')!.selectedOptions[0].textContent).toContain('Kein Rad');
    await click('.g-btn');
    expect(el.textContent).toContain('nichts Neues');
  });

  it('bleibt aus, wenn das Telefon die Erlaubnis nicht gibt', async () => {
    plugin.connect.mockResolvedValue({ ...STATE, allowed: false });
    const { el, click } = await open(true);
    await click('[role=switch]');
    expect(TestBed.inject(HealthRides).on()).toBe(false);
    expect(el.querySelector('[role=alert]')!.textContent).toContain('Health Connect');
  });
});
