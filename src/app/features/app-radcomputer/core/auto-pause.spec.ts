import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Gps } from './gps';
import { RideRecorder } from './ride-recorder';

/** Sekunde für Sekunde: das Rad rollt mit `speed` m/s nach Norden, das GPS meldet jede Sekunde. */
function roll(gps: Gps, seconds: number, speed: number, from = 50): number {
  let lat = from;
  for (let s = 0; s < seconds; s++) {
    lat += speed / 111_195;
    gps.feed({
      lat,
      lon: 8,
      alt: null,
      acc: 5,
      altAcc: null,
      speed,
      heading: 0,
      t: Date.now(),
    });
    vi.advanceTimersByTime(1000);
  }
  return lat;
}

describe('Auto-Pause', () => {
  let gps: Gps;
  let ride: RideRecorder;

  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    gps = TestBed.inject(Gps);
    gps.simulated = true;
    ride = TestBed.inject(RideRecorder);
  });

  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  it('bleibt, wenn das GPS im Stand verstummt', () => {
    ride.start();
    const lat = roll(gps, 10, 5);
    roll(gps, 3, 0, lat);
    expect(ride.autoPaused()).toBe(true);
    const before = ride.stats().movingMs;

    // Ein stehendes Telefon meldet keine neuen Orte mehr.
    vi.advanceTimersByTime(7 * 60_000);

    expect(ride.autoPaused()).toBe(true);
    expect(ride.stats().movingMs).toBe(before);
  });

  it('endet, sobald das Rad wieder rollt', () => {
    ride.start();
    let lat = roll(gps, 10, 5);
    lat = roll(gps, 3, 0, lat);
    vi.advanceTimersByTime(60_000);

    roll(gps, 2, 5, lat);

    expect(ride.autoPaused()).toBe(false);
  });
});
