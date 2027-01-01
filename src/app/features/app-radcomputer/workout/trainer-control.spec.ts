import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BleLink } from '../core/ble-link';
import { Gps } from '../core/gps';
import { RideRecorder } from '../core/ride-recorder';
import { SENSOR_LINK } from '../core/sensor-link';
import { TRAINER_PICKER, TRAINER_RECALL, Trainer } from '../core/trainer';
import { FTMS } from '../core/trainer-protocols';
import { TrainerControl } from './trainer-control';
import { makeWorkout } from './workout-models';
import { WorkoutPlayer } from './workout-player';
import { WorkoutStart } from './workout-start';

const dv = (...b: number[]): DataView => new DataView(Uint8Array.from(b).buffer);

/** Eine FTMS-Rolle, die jeden Befehl mitschreibt und beantwortet. */
class FakeTrainer {
  written: number[][] = [];
  answers: number[] = [];
  opened = 0;
  reachable = true;
  lose: () => void = () => undefined;
  private listeners = new Map<string, (v: DataView) => void>();

  readonly device = {
    id: 'testrolle',
    name: 'Testrolle',
    open: async (onLost: () => void): Promise<BleLink> => {
      if (!this.reachable) throw new Error('außer Reichweite');
      this.opened += 1;
      this.lose = onLost;
      return this.link;
    },
  };

  private readonly link: BleLink = {
    has: (service) => service === FTMS.service,
    read: async (_s, c) =>
      c === FTMS.feature ? dv(0, 0, 0, 0, 0x08, 0x20, 0, 0) : dv(0, 0, 0xe8, 0x03, 1, 0),
    subscribe: async (_s, c, listener) => void this.listeners.set(c, listener),
    write: async (_s, _c, value) => {
      const message = [...new Uint8Array(value.buffer)];
      this.written.push(message);
      const result = this.answers.shift() ?? 1;
      this.listeners.get(FTMS.control)!(dv(0x80, message[0], result));
    },
    close: async () => undefined,
  };

  /** Messwerte einer Sekunde: 36 km/h. */
  ride(power: number, cadence: number): void {
    this.listeners.get(FTMS.bikeData)!(
      dv(0x44, 0, 0x10, 0x0e, cadence * 2, 0, power & 0xff, power >> 8),
    );
  }

  get watts(): number[] {
    return this.written.filter((m) => m[0] === 0x05).map((m) => m[1] | (m[2] << 8));
  }
  get last(): number[] {
    return this.written.at(-1)!;
  }
}

const FREE = 0x11;

function openTab(fake: FakeTrainer, recalls = false): void {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: TRAINER_PICKER, useValue: async () => fake.device },
      { provide: TRAINER_RECALL, useValue: async () => fake.device },
      { provide: SENSOR_LINK, useValue: { supported: recalls } },
    ],
  });
}

describe('Rolle und Training', () => {
  let fake: FakeTrainer;

  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    fake = new FakeTrainer();
    openTab(fake);
  });
  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  async function seconds(n: number, power = 200, cadence = 90): Promise<void> {
    for (let i = 0; i < n; i++) {
      if (TestBed.inject(Trainer).state() === 'on') fake.ride(power, cadence);
      await vi.advanceTimersByTimeAsync(1000);
      TestBed.tick();
    }
  }

  async function startWorkout(): Promise<WorkoutPlayer> {
    TestBed.inject(RideRecorder);
    TestBed.inject(TrainerControl);
    await TestBed.inject(Trainer).connect();
    TestBed.tick();
    const player = TestBed.inject(WorkoutPlayer);
    player.load(
      makeWorkout('Test', [
        { label: 'Belastung', durationS: 60, fromW: 200, toW: 200 },
        { label: 'Frei', durationS: 30, fromW: null, toW: null },
        { label: 'Zu viel', durationS: 30, fromW: 1400, toW: 1400 },
      ]),
    );
    await seconds(2);
    player.start();
    return player;
  }

  it('findet die Rolle vom letzten Mal, sobald es drinnen losgeht', async () => {
    await TestBed.inject(Trainer).connect();
    openTab(fake, true);
    const trainer = TestBed.inject(Trainer);
    TestBed.inject(RideRecorder).setIndoor(true);
    await seconds(1);
    expect(trainer.state()).toBe('on');
    expect(fake.opened).toBe(2);
  });

  it('gibt still auf, wenn sie nicht am Strom ist', async () => {
    await TestBed.inject(Trainer).connect();
    openTab(fake, true);
    fake.reachable = false;
    const trainer = TestBed.inject(Trainer);
    void trainer.resume();
    await seconds(1);
    expect(trainer.state()).toBe('busy');
    await seconds(10);
    expect(trainer.state()).toBe('off');
    expect(trainer.lost()).toBe(false);
  });

  it('übernimmt die Kontrolle und fährt das Ziel sanft an', async () => {
    await startWorkout();
    expect(fake.written.slice(0, 2)).toEqual([[0x00], [0x07]]);
    await seconds(12);
    expect(fake.watts[0]).toBeLessThan(120);
    expect(fake.watts).toEqual([...fake.watts].sort((a, b) => a - b));
    expect(fake.watts.at(-1)).toBe(200);
  });

  it('lässt beim Aufhören los und kommt beim Antreten sanft zurück', async () => {
    await startWorkout();
    await seconds(12);
    await seconds(4, 0, 0);
    expect(fake.last[0]).toBe(FREE);
    expect(TestBed.inject(RideRecorder).autoPaused()).toBe(true);

    await seconds(1);
    expect(TestBed.inject(RideRecorder).autoPaused()).toBe(false);
    expect(fake.last[0]).toBe(0x05);
    expect(fake.watts.at(-1)).toBeLessThan(130);
  });

  it('lässt bei Pause, freiem Schritt und Ende los', async () => {
    const player = await startWorkout();
    const ride = TestBed.inject(RideRecorder);
    await seconds(12);
    ride.toggle();
    await seconds(2);
    expect(fake.last[0]).toBe(FREE);

    ride.toggle();
    await seconds(12);
    expect(fake.last[0]).toBe(0x05);
    player.skip();
    await seconds(2);
    expect(fake.last[0]).toBe(FREE);

    player.skip();
    await seconds(12);
    expect(fake.watts.at(-1)).toBe(1000); // Obergrenze der Rolle
    player.stop();
    await seconds(2);
    expect(fake.last[0]).toBe(FREE);
  });

  it('±5 % verschiebt die Vorgabe', async () => {
    const player = await startWorkout();
    await seconds(12);
    player.adjust(-1);
    await seconds(2);
    expect(fake.watts.at(-1)).toBe(190);
  });

  it('holt sich die Kontrolle zurück, wenn die Rolle ablehnt', async () => {
    const player = await startWorkout();
    await seconds(12);
    fake.answers = [5];
    player.adjust(1);
    await seconds(1);
    expect(fake.written.slice(-4).map((m) => m[0])).toEqual([0x05, 0x00, 0x07, 0x05]);
    expect(fake.watts.at(-1)).toBe(210);
  });

  it('verbindet nach einem Abriss neu und setzt das Ziel wieder', async () => {
    await startWorkout();
    await seconds(12);
    fake.written = [];
    fake.lose();
    expect(TestBed.inject(Trainer).state()).toBe('busy');
    await seconds(16);
    expect(fake.opened).toBe(2);
    expect(fake.written[0]).toEqual([0x00]);
    expect(fake.watts.at(-1)).toBe(200);
  });

  it('pausiert, wenn die Rolle wegbleibt, und bietet das Verbinden an', async () => {
    const player = await startWorkout();
    const ride = TestBed.inject(RideRecorder);
    await seconds(12);
    fake.reachable = false;
    fake.lose();
    await seconds(120);
    expect(TestBed.inject(Trainer).state()).toBe('off');
    expect(ride.status()).toBe('paused');
    expect(ride.trainerMissing()).toBe(true);
    const at = player.stepMs();
    await seconds(5);
    expect(player.stepMs()).toBe(at);

    fake.reachable = true;
    await TestBed.inject(Trainer).connect();
    TestBed.tick();
    expect(ride.trainerMissing()).toBe(false);
    ride.toggle();
    await seconds(12);
    expect(fake.last[0]).toBe(0x05);
  });

  it('steuert nicht, wenn es ausgeschaltet ist', async () => {
    TestBed.inject(TrainerControl).setEnabled(false);
    await startWorkout();
    await seconds(12);
    expect(fake.watts).toEqual([]);
  });

  it('zeichnet drinnen Strecke von der Rolle auf, ohne Ort', async () => {
    await startWorkout();
    const ride = TestBed.inject(RideRecorder);
    TestBed.inject(Gps).feed({
      lat: 51,
      lon: 7,
      alt: 100,
      acc: 5,
      altAcc: 5,
      speed: 8,
      heading: 0,
      t: Date.now(),
    });
    await seconds(20);
    expect(ride.indoor()).toBe(true);
    expect(ride.stats().distanceM).toBeCloseTo(200, -1.5);
    const { track } = ride.snapshot();
    expect(track.every((p) => p[1] == null && p[2] == null)).toBe(true);
    expect(track.at(-1)![7]).toBe(200);
  });

  describe('Standort', () => {
    const watchPosition = vi.fn(() => 1);
    beforeEach(() => {
      watchPosition.mockClear();
      vi.stubGlobal('navigator', {
        geolocation: { watchPosition, clearWatch: vi.fn() },
      });
    });
    afterEach(() => vi.unstubAllGlobals());

    function clickStart(label: string): void {
      TestBed.inject(WorkoutPlayer).load(
        makeWorkout('Test', [{ label: 'Belastung', durationS: 60, fromW: 200, toW: 200 }]),
      );
      const fixture = TestBed.createComponent(WorkoutStart);
      fixture.detectChanges();
      const buttons = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')];
      buttons.find((b) => b.textContent?.includes(label))!.click();
    }

    it('wird auf der Rolle nie angefragt, auch ohne verbundene Rolle', () => {
      clickStart('Auf der Rolle');
      expect(TestBed.inject(RideRecorder).status()).toBe('running');
      TestBed.inject(Gps).start(); // etwa von der Karte
      TestBed.inject(RideRecorder).toggle();
      TestBed.inject(RideRecorder).toggle();
      expect(watchPosition).not.toHaveBeenCalled();
    });

    it('bleibt nach dem Neuladen einer Rollenfahrt aus', () => {
      clickStart('Auf der Rolle');
      TestBed.inject(RideRecorder).persist();
      openTab(fake);
      TestBed.inject(RideRecorder).toggle();
      expect(watchPosition).not.toHaveBeenCalled();
    });

    it('läuft draußen und bei der nächsten Fahrt nach der Rolle wieder', () => {
      clickStart('Auf der Rolle');
      const ride = TestBed.inject(RideRecorder);
      ride.reset();
      expect(ride.indoor()).toBe(false);
      clickStart('Draußen');
      expect(watchPosition).toHaveBeenCalledTimes(1);
    });
  });

  it('eine draußen begonnene Fahrt bleibt draußen', async () => {
    const ride = TestBed.inject(RideRecorder);
    ride.stats.update((s) => ({ ...s, distanceM: 5000 }));
    ride.status.set('running');
    await TestBed.inject(Trainer).connect();
    TestBed.tick();
    expect(ride.indoor()).toBe(false);
  });

  it('macht nach dem Neuladen im selben Schritt weiter', async () => {
    const player = await startWorkout();
    player.adjust(1);
    await seconds(20);
    openTab(fake);
    const restored = TestBed.inject(WorkoutPlayer);
    expect(restored.status()).toBe('running');
    expect(restored.stepMs()).toBeGreaterThanOrEqual(15_000);
    expect(restored.intensity()).toBe(1.05);
    expect(TestBed.inject(RideRecorder).indoor()).toBe(true);
  });
});
