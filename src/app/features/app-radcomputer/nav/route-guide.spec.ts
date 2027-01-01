import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AudioFeedback } from '../core/audio-feedback';
import { Gps } from '../core/gps';
import { GpsFix } from '../core/models';
import { NavRoute } from './nav-models';
import { GuideCall, RouteGuide } from './route-guide';
import { RoutePlanner } from './route-planner';

/** Meter je Breitengrad, die Route geht geradewegs nach Norden. */
const M_PER_DEG = 111_195;
const north = (m: number) => 47 + m / M_PER_DEG;

const ROUTE: NavRoute = {
  name: 'Nach Norden',
  points: Array.from({ length: 21 }, (_, i) => ({ lat: north(i * 100), lon: 8, dist: i * 100 })),
  cues: [
    { index: 10, dist: 1000, kind: 'left', text: 'Links in die Gasse' },
    { index: 20, dist: 2000, kind: 'arrive', text: 'Ziel' },
  ],
  lengthM: 2000,
  destination: null,
};

describe('RouteGuide: Rufe für die Uhr', () => {
  let ride: (alongM: number, asideM?: number) => void;
  let calls: string[];

  beforeEach(() => {
    let onFix: (fix: GpsFix) => void = () => undefined;
    TestBed.configureTestingModule({
      providers: [
        {
          provide: Gps,
          useValue: { position: signal(null), onFix: (l: typeof onFix) => (onFix = l) },
        },
        // Der Ton ist aus: Die Rufe kommen trotzdem.
        { provide: AudioFeedback, useValue: { say: vi.fn() } },
        { provide: RoutePlanner, useValue: {} },
      ],
    });
    const guide = TestBed.inject(RouteGuide);
    calls = [];
    guide.onCall((call: GuideCall) =>
      calls.push('cue' in call ? `${call.kind} ${call.cue.kind}` : call.kind),
    );
    guide.setRoute(ROUTE);
    ride = (alongM, asideM = 0) =>
      onFix({
        lat: north(alongM),
        lon: 8 + asideM / (M_PER_DEG * Math.cos((47 * Math.PI) / 180)),
        alt: null,
        acc: 5,
        altAcc: null,
        speed: 8,
        heading: 0,
        t: 0,
      });
  });

  it('ruft einmal vorher und einmal an der Abzweigung', () => {
    for (let m = 500; m <= 1100; m += 8) ride(m);
    expect(calls).toEqual(['soon left', 'now left']);
  });

  it('ruft beim Verlassen und wenn man wieder drauf ist', () => {
    ride(200);
    for (let i = 0; i < 8; i++) ride(200 + i * 8, 90);
    expect(calls).toEqual(['off']);
    ride(300);
    expect(calls).toEqual(['off', 'back']);
  });
});
