import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SENSOR_LINK, SensorDevice, SensorLink } from './sensor-link';
import { Sensors } from './sensors';
import { Toasts } from './toasts';

const KNOWN = 'radcomputer.sensors.v1';
const MINUTE = 60_000;

/** Ein Sensor zum Wecken und Einschläfern. */
class FakeSensor implements SensorDevice {
  awake = true;
  attempts = 0;
  closed = 0;
  private listen: ((value: DataView) => void) | null = null;
  private lost: (() => void) | null = null;

  constructor(
    readonly id: string,
    readonly name: string,
  ) {}

  async open(listen: (value: DataView) => void, onLost: () => void): Promise<void> {
    this.attempts += 1;
    if (!this.awake) throw new Error('asleep');
    this.listen = listen;
    this.lost = onLost;
  }

  async close(): Promise<void> {
    this.closed += 1;
  }

  fallAsleep(): void {
    this.awake = false;
    this.lost?.();
  }

  sendPower(watts: number): void {
    const value = new DataView(new ArrayBuffer(4));
    value.setInt16(2, watts, true);
    this.listen?.(value);
  }
}

describe('Sensoren', () => {
  const vector = () => new FakeSensor('v', 'Vector 3');
  let pick: ReturnType<typeof vi.fn<SensorLink['pick']>>;
  let found: FakeSensor[];

  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.removeItem(KNOWN);
    found = [];
    pick = vi.fn<SensorLink['pick']>();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: SENSOR_LINK,
          useValue: {
            supported: true,
            pick,
            recall: async (id) => found.find((sensor) => sensor.id === id) ?? null,
          } satisfies SensorLink,
        },
      ],
    });
  });

  afterEach(() => vi.useRealTimers());

  const remember = (...sensors: FakeSensor[]) => {
    found = sensors;
    const pwr = sensors.map(({ id, name }) => ({ id, name }));
    localStorage.setItem(KNOWN, JSON.stringify({ pwr }));
  };
  const wait = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

  it('merkt sich den gewählten Sensor', async () => {
    const sensors = TestBed.inject(Sensors);
    pick.mockResolvedValue(vector());
    await sensors.connect('pwr');
    expect(sensors.state('pwr')()).toBe('on');
    expect(JSON.parse(localStorage.getItem(KNOWN) ?? '')).toEqual({
      pwr: [{ id: 'v', name: 'Vector 3' }],
    });
  });

  it('verbindet beim nächsten Mal von selbst, sobald er aufwacht', async () => {
    const sensor = vector();
    sensor.awake = false;
    remember(sensor);
    const sensors = TestBed.inject(Sensors);
    sensors.resume();
    await wait(10_000);
    expect(sensors.state('pwr')()).toBe('busy');
    sensor.awake = true;
    await wait(3000);
    expect(sensors.state('pwr')()).toBe('on');
    sensor.sendPower(210);
    expect(sensors.power()).toBe(210);
    expect(pick).not.toHaveBeenCalled();
  });

  it('sucht nichts, was noch nie verbunden war', async () => {
    const sensors = TestBed.inject(Sensors);
    sensors.resume();
    await wait(MINUTE);
    expect(sensors.state('pwr')()).toBe('off');
    expect(sensors.state('hr')()).toBe('off');
  });

  it('nimmt von zwei Rädern den Sensor, der gerade wach ist', async () => {
    const other = new FakeSensor('s', 'Stages');
    const first = vector();
    first.awake = false;
    remember(first, other);
    const sensors = TestBed.inject(Sensors);
    sensors.resume();
    await wait();
    expect(sensors.state('pwr')()).toBe('on');
    expect(other.attempts).toBe(1);
  });

  it('findet ihn nach der Kaffeepause wieder', async () => {
    const sensor = vector();
    const sensors = TestBed.inject(Sensors);
    pick.mockResolvedValue(sensor);
    await sensors.connect('pwr');
    sensor.fallAsleep();
    await wait(25 * MINUTE);
    expect(sensors.state('pwr')()).toBe('busy');
    sensor.awake = true;
    await wait(20_000);
    expect(sensors.state('pwr')()).toBe('on');
  });

  it('gibt nach einer Stunde auf und sucht auf Zuruf wieder, auch ohne Hilfe des Browsers', async () => {
    const sensor = vector();
    const sensors = TestBed.inject(Sensors);
    pick.mockResolvedValue(sensor);
    await sensors.connect('pwr');
    sensor.fallAsleep();
    await wait(61 * MINUTE);
    expect(sensors.state('pwr')()).toBe('off');
    sensor.awake = true;
    sensors.resume();
    await wait();
    expect(sensors.state('pwr')()).toBe('on');
  });

  it('hört auf zu suchen, wenn niemand hinsieht', async () => {
    const sensor = vector();
    sensor.awake = false;
    remember(sensor);
    const sensors = TestBed.inject(Sensors);
    sensors.resume();
    await wait(5000);
    sensors.rest();
    const before = sensor.attempts;
    await wait(MINUTE);
    expect(sensor.attempts).toBe(before);
    expect(sensors.state('pwr')()).toBe('off');
  });

  it('öffnet beim Antippen während der Suche die Auswahl', async () => {
    const sleeping = vector();
    sleeping.awake = false;
    remember(sleeping);
    const sensors = TestBed.inject(Sensors);
    sensors.resume();
    await wait();
    pick.mockResolvedValue(new FakeSensor('s', 'Stages'));
    await sensors.connect('pwr');
    expect(sensors.state('pwr')()).toBe('on');
    const before = sleeping.attempts;
    await wait(MINUTE);
    expect(sleeping.attempts).toBe(before);
  });

  it('sucht weiter, wenn die Auswahl abgebrochen wird', async () => {
    const sensor = vector();
    sensor.awake = false;
    remember(sensor);
    const sensors = TestBed.inject(Sensors);
    sensors.resume();
    await wait();
    pick.mockRejectedValue(Object.assign(new Error('weg'), { name: 'NotFoundError' }));
    await sensors.connect('pwr');
    expect(TestBed.inject(Toasts).message()).toBe('');
    sensor.awake = true;
    await wait(3000);
    expect(sensors.state('pwr')()).toBe('on');
  });

  it('wechselt erst beim zweiten Tipp, und trennt dann den alten', async () => {
    const first = vector();
    const second = new FakeSensor('s', 'Stages');
    const sensors = TestBed.inject(Sensors);
    pick.mockResolvedValueOnce(first).mockResolvedValueOnce(second);
    await sensors.connect('pwr');
    await sensors.connect('pwr');
    expect(pick).toHaveBeenCalledOnce();
    expect(TestBed.inject(Toasts).message()).toContain('Vector 3');
    await sensors.connect('pwr');
    expect(first.closed).toBe(1);
    first.sendPower(100);
    expect(sensors.power()).toBeNull();
    second.sendPower(200);
    expect(sensors.power()).toBe(200);
    expect(
      JSON.parse(localStorage.getItem(KNOWN) ?? '').pwr.map((s: SensorDevice) => s.id),
    ).toEqual(['s', 'v']);
  });

  describe('Puls von der Uhr', () => {
    const strap = (bpm: number) => new DataView(new Uint8Array([0, bpm]).buffer);

    it('zählt, solange kein Gurt misst', async () => {
      const sensors = TestBed.inject(Sensors);
      const state = sensors.state('hr');
      expect(state()).toBe('off');
      sensors.feedWatch(138, Date.now());
      expect([sensors.hr(), sensors.hrFromWatch(), state()]).toEqual([138, true, 'on']);

      sensors.handleHeartRate(strap(141));
      expect([sensors.hr(), sensors.hrFromWatch()]).toEqual([141, false]);
      // Der Gurt fällt aus, die Uhr übernimmt.
      await wait(5000);
      expect([sensors.hr(), sensors.hrFromWatch()]).toEqual([138, true]);
    });

    it('überbrückt ihre Abstände, zeigt aber nichts Altes', async () => {
      const sensors = TestBed.inject(Sensors);
      sensors.feedWatch(138, Date.now());
      await wait(10_000);
      expect(sensors.hr()).toBe(138);
      await wait(6000);
      expect(sensors.hr()).toBeNull();
      expect(sensors.state('hr')()).toBe('off');
    });

    it('gilt auch, wenn die Uhr vorgeht, nicht länger als sonst', async () => {
      const sensors = TestBed.inject(Sensors);
      sensors.feedWatch(138, Date.now() + 10 * MINUTE);
      await wait(16_000);
      expect(sensors.hr()).toBeNull();
    });
  });
});
