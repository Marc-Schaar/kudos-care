import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { NOW, answerOf } from '../models/live.fixture';
import { LiveWatch } from './live-watch';

describe('LiveWatch', () => {
  let http: HttpTestingController;
  let watch: LiveWatch;
  let hidden = false;
  const ask = (r: { url: string }) => r.url.endsWith('/live/abc/');
  const look = (away: boolean): void => {
    hidden = away;
    document.dispatchEvent(new Event('visibilitychange'));
  };

  beforeEach(() => {
    // Die Uhr dieses Geräts geht eine Stunde nach.
    vi.useFakeTimers({ now: NOW - 3_600_000 });
    hidden = false;
    vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden);
    TestBed.configureTestingModule({
      providers: [LiveWatch, provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    watch = TestBed.inject(LiveWatch);
    watch.follow('abc');
  });
  afterEach(() => {
    http.verify();
    TestBed.resetTestingModule();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('fragt in Fahrt alle 15 s, und nur nach dem, was fehlt', () => {
    http.expectOne(ask).flush(answerOf());
    vi.advanceTimersByTime(14_000);
    http.expectNone(ask);
    vi.advanceTimersByTime(1_000);
    const params = http.expectOne(ask).request.params;
    expect([params.get('ride'), params.get('since'), params.get('route')]).toEqual([
      'fahrt-1',
      '2',
      'r1',
    ]);
  });

  it('fragt seltener, solange niemand fährt', () => {
    http.expectOne(ask).flush(answerOf({ state: 'waiting' }));
    vi.advanceTimersByTime(44_000);
    http.expectNone(ask);
    vi.advanceTimersByTime(1_000);
    http.expectOne(ask);
  });

  it('fragt nichts, solange niemand hinsieht, und danach sofort', () => {
    http.expectOne(ask).flush(answerOf());
    look(true);
    vi.advanceTimersByTime(300_000);
    http.expectNone(ask);
    look(false);
    http.expectOne(ask);
  });

  it('rechnet mit der Uhr des Servers', () => {
    http.expectOne(ask).flush(answerOf());
    expect(watch.now()).toBe(NOW);
  });

  it('zeigt ohne Netz den letzten Stand und versucht es weiter', () => {
    http.expectOne(ask).flush(answerOf());
    vi.advanceTimersByTime(15_000);
    http.expectOne(ask).error(new ProgressEvent('error'));
    expect(watch.failed()).toBe(true);
    expect(watch.ride()?.name).toBe('Jo');
    expect(watch.askedAt()).toBe(NOW);
    vi.advanceTimersByTime(15_000);
    http.expectOne(ask).flush(answerOf());
    expect(watch.failed()).toBe(false);
  });

  it('hört auf, wenn es den Link nicht mehr gibt', () => {
    http.expectOne(ask).flush({}, { status: 404, statusText: 'Not Found' });
    expect(watch.missing()).toBe(true);
    vi.advanceTimersByTime(300_000);
    look(false);
    http.expectNone(ask);
  });
});
