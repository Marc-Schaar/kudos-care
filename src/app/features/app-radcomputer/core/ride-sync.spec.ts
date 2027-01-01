import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RideOutbox } from '../../../shared/services/ride-outbox/ride-outbox';
import { KeptRide } from '../../../shared/services/ride-outbox/ride-store';
import { StravaService } from '../../../shared/services/strava-service/strava-service';
import { Gps } from './gps';
import { RideRecorder } from './ride-recorder';
import { RideSync, emptyDraft } from './ride-sync';

describe('Fahrt als Datei', () => {
  let gps: Gps;
  let ride: RideRecorder;
  let lat = 50;

  beforeEach(() => {
    localStorage.clear();
    lat = 50;
    vi.useFakeTimers({ now: new Date(2027, 0, 1, 22, 0) });
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    gps = TestBed.inject(Gps);
    gps.simulated = true;
    ride = TestBed.inject(RideRecorder);
    TestBed.inject(StravaService).signedOut.set(true);
  });

  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  function roll(seconds: number, speed: number): void {
    for (let s = 0; s < seconds; s++) {
      lat += speed / 111_195;
      const t = Date.now();
      gps.feed({ lat, lon: 8, alt: null, acc: 5, altAcc: null, speed, heading: 0, t });
      vi.advanceTimersByTime(1000);
    }
  }

  async function saved(): Promise<KeptRide> {
    const keep = vi.spyOn(TestBed.inject(RideOutbox), 'keep').mockResolvedValue();
    await TestBed.inject(RideSync).save('Test', emptyDraft());
    return keep.mock.calls[0][0];
  }

  const times = (tcx: string): number[] =>
    [...tcx.matchAll(/<Time>([^<]+)<\/Time>/g)].map((m) => Date.parse(m[1]));

  it('ist so lang wie die Fahrt, nicht wie das Stehen danach', async () => {
    ride.start();
    roll(8, 5);
    roll(3, 0);
    vi.advanceTimersByTime(4 * 60_000);
    roll(1, 2); // Zappeln im Stand
    roll(2, 0);
    vi.advanceTimersByTime(3 * 60_000);
    roll(1, 2);
    ride.toggle();

    const t = times((await saved()).tcx);

    expect((t[t.length - 1] - t[0]) / 1000).toBeLessThan(15);
  });

  it('zählt die Sitzpositionen ab dem ersten Punkt der Datei', async () => {
    ride.setPosition({ key: 'hoods', name: 'Bremsgriffe' });
    ride.start();
    roll(3, 0);
    vi.advanceTimersByTime(60_000);
    ride.setPosition({ key: 'drops', name: 'Unterlenker' });
    roll(60, 6);
    ride.setPosition({ key: 'hoods', name: 'Bremsgriffe' });
    roll(60, 6);
    ride.toggle();

    const fields = new Map((await saved()).fields);
    const marks = JSON.parse(fields.get('aero_positions')!) as { t: number; key: string }[];

    expect(marks.map((m) => m.key)).toEqual(['drops', 'hoods']);
    expect(marks[0].t).toBe(0);
    expect(marks[1].t).toBeGreaterThan(50);
    expect(marks[1].t).toBeLessThan(70);
  });
});
