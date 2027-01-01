import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { WATCH, WatchPlugin, WatchState } from '../../../core/native/watch';
import { NavProgress } from '../nav/nav-models';
import { GuideCall, RouteGuide } from '../nav/route-guide';
import { WorkoutPlayer } from '../workout/workout-player';
import { RideStats, RideStatus } from './models';
import { RideRecorder } from './ride-recorder';
import { Sensors } from './sensors';
import { WatchFace } from './watch-face';
import { WatchLink } from './watch-link';

const START = new Date('2027-05-10T08:00:00Z').getTime();
const HERE: WatchState = { paired: true, installed: true, reachable: true };
const ASLEEP: WatchState = { ...HERE, reachable: false };

describe('WatchLink', () => {
  const status = signal<RideStatus>('idle');
  const autoPaused = signal(false);
  const laps = signal([{}]);
  const workout = signal<object | null>(null);
  const progress = signal<Partial<NavProgress> | null>(null);

  let send: ReturnType<typeof vi.fn<WatchPlugin['send']>>;
  let open: ReturnType<typeof vi.fn<WatchPlugin['open']>>;
  let initial: WatchState;
  let tellState: (state: WatchState) => void;
  let hear: (word: object) => void;
  let call: (call: GuideCall) => void;
  let ride: { toggle: () => void; start: () => void; lap: () => void };

  /** Alles, was seit dem letzten Mal an die Uhr ging. */
  function sent(): (WatchFace & { lasting: boolean })[] {
    const faces = send.mock.calls.map(([{ json, lasting }]) => ({ ...JSON.parse(json), lasting }));
    send.mockClear();
    return faces;
  }

  async function connect(): Promise<WatchLink> {
    const link = TestBed.inject(WatchLink);
    await vi.advanceTimersByTimeAsync(0);
    TestBed.tick();
    return link;
  }

  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ now: START });
    status.set('idle');
    autoPaused.set(false);
    laps.set([{}]);
    workout.set(null);
    progress.set(null);
    initial = HERE;
    send = vi.fn<WatchPlugin['send']>().mockResolvedValue(undefined);
    open = vi.fn<WatchPlugin['open']>().mockResolvedValue(undefined);
    ride = {
      toggle: vi.fn(() => status.update((s) => (s === 'running' ? 'paused' : 'running'))),
      start: vi.fn(() => status.set('running')),
      lap: vi.fn(() => laps.update((list) => [...list, {}])),
    };
    const plugin = {
      status: () => Promise.resolve(initial),
      open,
      send,
      addListener: (name: string, listener: (data: never) => void) => {
        if (name === 'state') tellState = listener as (state: WatchState) => void;
        else {
          const message = listener as (data: { json: string }) => void;
          hear = (word) => message({ json: JSON.stringify(word) });
        }
        return Promise.resolve({ remove: () => Promise.resolve() });
      },
    } as WatchPlugin;
    TestBed.configureTestingModule({
      providers: [
        { provide: WATCH, useValue: plugin },
        {
          provide: RideRecorder,
          useValue: {
            ...ride,
            status,
            autoPaused,
            laps,
            indoor: signal(false),
            speed: signal(8.6),
            stats: signal({ startedAt: START, movingMs: 65_000, distanceM: 1234 } as RideStats),
            displayState: computed(() =>
              status() === 'running' && autoPaused() ? 'auto' : status(),
            ),
          },
        },
        {
          provide: RouteGuide,
          useValue: { progress, onCall: (listener: typeof call) => (call = listener) },
        },
        { provide: WorkoutPlayer, useValue: { workout } },
      ],
    });
  });

  afterEach(() => vi.useRealTimers());

  it('zeigt der Uhr dieselben Zahlen wie der Radcomputer', async () => {
    const link = await connect();
    link.attend(true);
    expect(sent().at(-1)).toMatchObject({
      phase: 'idle',
      canStart: true,
      time: '1:05',
      speed: '31',
      speedUnit: 'km/h',
      distance: '1,2',
      distanceUnit: 'km',
      lap: 1,
    });
  });

  it('schickt jede Sekunde etwas, solange jemand hinsieht, sonst nur ein Lebenszeichen', async () => {
    await connect();
    status.set('running');
    hear({ kind: 'look', on: true });
    sent();
    await vi.advanceTimersByTimeAsync(5000);
    expect(sent()).toHaveLength(5);

    hear({ kind: 'look', on: false });
    await vi.advanceTimersByTimeAsync(20_000);
    expect(sent()).toHaveLength(2);
  });

  it('meldet eine neue Runde sofort, auch bei gesenktem Arm', async () => {
    await connect();
    status.set('running');
    await vi.advanceTimersByTimeAsync(1000);
    sent();
    ride.lap();
    await vi.advanceTimersByTimeAsync(1000);
    expect(sent()).toMatchObject([{ lap: 2, lasting: false }]);
  });

  it('tippt an, sobald abgebogen wird', async () => {
    await connect();
    status.set('running');
    progress.set({
      offRoute: false,
      nextCue: { index: 3, dist: 200, kind: 'left', text: 'Links in die Hauptstraße' },
      cueDistM: 42,
    });
    sent();
    call({ kind: 'now', cue: progress()!.nextCue! });
    expect(sent()).toMatchObject([
      {
        buzz: 'left',
        sign: { kind: 'left', near: true, off: false, distance: '40 m' },
      },
    ]);
  });

  it('nennt den Hinweis von weitem, ohne dass er alles verdrängt', async () => {
    await connect();
    status.set('running');
    progress.set({
      offRoute: false,
      nextCue: { index: 3, dist: 2000, kind: 'right', text: 'Rechts abbiegen' },
      cueDistM: 1200,
    });
    await vi.advanceTimersByTimeAsync(1000);
    expect(sent().at(-1)?.sign).toMatchObject({ near: false, distance: '1,2 km' });
  });

  it('nimmt Start, Pause, Weiter und Runde an, jede nur, wenn sie passt', async () => {
    const link = await connect();
    link.attend(true);
    hear({ kind: 'do', command: 'pause' });
    expect(ride.toggle).not.toHaveBeenCalled();
    hear({ kind: 'do', command: 'start' });
    expect(status()).toBe('running');
    hear({ kind: 'do', command: 'lap' });
    expect(laps()).toHaveLength(2);
    hear({ kind: 'do', command: 'pause' });
    expect(status()).toBe('paused');
    hear({ kind: 'do', command: 'start' });
    expect(status()).toBe('paused');
    hear({ kind: 'do', command: 'resume' });
    expect(status()).toBe('running');
    // Auf jede Taste folgt eine Antwort, die Uhr wartet darauf.
    expect(sent().filter((face) => face.phase === 'paused')).not.toHaveLength(0);
  });

  it('startet nicht, wenn der Radcomputer zu ist oder ein Training fragt', async () => {
    const link = await connect();
    hear({ kind: 'do', command: 'start' });
    link.attend(true);
    workout.set({});
    hear({ kind: 'do', command: 'start' });
    expect(status()).toBe('idle');
    expect(sent().at(-1)).toMatchObject({ phase: 'idle', canStart: false });
  });

  it('nimmt den Puls der Uhr, bis er veraltet ist', async () => {
    await connect();
    const sensors = TestBed.inject(Sensors);
    hear({ kind: 'heart', bpm: 142, at: START });
    expect(sensors.hr()).toBe(142);
    expect(sensors.hrFromWatch()).toBe(true);
    await vi.advanceTimersByTimeAsync(16_000);
    expect(sensors.hr()).toBeNull();
  });

  describe('Aufwecken', () => {
    it('erst, wenn jemand die App auf der Uhr schon einmal geöffnet hat', async () => {
      initial = ASLEEP;
      await connect();
      status.set('running');
      TestBed.tick();
      expect(open).not.toHaveBeenCalled();

      tellState(HERE);
      hear({ kind: 'hello' });
      tellState(ASLEEP);
      status.set('paused');
      TestBed.tick();
      status.set('running');
      TestBed.tick();
      expect(open).toHaveBeenCalledOnce();
    });

    it('nicht, wenn sie schon zuhört', async () => {
      const link = await connect();
      link.setWake(true);
      status.set('running');
      TestBed.tick();
      expect(open).not.toHaveBeenCalled();
    });

    it('bleibt aus, wenn es jemand ausgeschaltet hat', async () => {
      const link = await connect();
      link.setWake(false);
      hear({ kind: 'hello' });
      expect(link.wakes()).toBe(false);
    });
  });

  it('hinterlässt der Uhr das Ende der Fahrt, auch wenn sie gerade nicht zuhört', async () => {
    await connect();
    status.set('running');
    await vi.advanceTimersByTimeAsync(1000);
    tellState(ASLEEP);
    sent();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(sent()).toHaveLength(0);

    status.set('idle');
    await vi.advanceTimersByTimeAsync(1000);
    expect(sent()).toMatchObject([{ phase: 'off', lasting: true }]);
  });

  it('versucht es noch einmal, wenn nichts ankam', async () => {
    await connect();
    sent();
    status.set('running');
    send.mockRejectedValueOnce(new Error('weg'));
    await vi.advanceTimersByTimeAsync(2000);
    expect(sent()).toMatchObject([{ lasting: true }, { lasting: true }]);
  });

  it('schickt ohne installierte Uhr-App nichts', async () => {
    initial = { ...ASLEEP, installed: false };
    const link = await connect();
    link.attend(true);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(send).not.toHaveBeenCalled();
  });
});
