import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PictureRide } from '../models/ride-picture';
import { PictureDesk } from './picture-desk';

const RIDE: PictureRide = {
  title: 'Morgenfahrt',
  day: '2027-05-10',
  distanceKm: 40,
  movingS: 5400,
  ascentM: 700,
  avgWatts: null,
  indoor: false,
  startedAt: null,
  endedAt: null,
  profile: Array.from({ length: 20 }, (_, i) => [i / 19, 100 + i * 10] as const),
  highestM: 290,
  route: null,
  wet: false,
  weather: '',
  bike: null,
};

describe('Bild aussuchen', () => {
  let desk: PictureDesk;

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({ providers: [PictureDesk] });
    desk = TestBed.inject(PictureDesk);
    desk.ride.set(RIDE);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('behält Titel und Motiv, wenn die Fahrt mit Wetter noch einmal ankommt', () => {
    expect(desk.picture()!.title).toBe('Morgenfahrt');
    desk.title.set('Drei Pässe');
    desk.motif.set('photo');

    desk.ride.set({ ...RIDE, title: 'Morgenfahrt', weather: 'Trocken bei 12 °C' });

    expect(desk.picture()).toMatchObject({ title: 'Drei Pässe', weather: 'Trocken bei 12 °C' });
    expect(desk.motif()).toBe('photo');
  });

  it('nennt ohne Höhen die Straße statt der Berge', () => {
    expect(desk.label('horizon')).toBe('Berge');
    desk.ride.set({ ...RIDE, profile: null });
    expect(desk.label('horizon')).toBe('Straße');
  });

  const canvas = (toBlob: (done: (blob: Blob | null) => void) => void) =>
    ({ toBlob: vi.fn(toBlob) }) as unknown as HTMLCanvasElement;

  it('hat die Datei schon fertig, wenn jemand auf Teilen tippt', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { share, canShare: () => true });
    const drawn = canvas((done) => done(new Blob(['x'])));
    desk.drawn(drawn);
    expect(drawn.toBlob).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(300);
    expect(drawn.toBlob).toHaveBeenCalledOnce();

    await desk.share();

    expect(drawn.toBlob).toHaveBeenCalledOnce();
    expect(share.mock.calls[0][0].files[0].name).toBe('kudos-care-2027-05-10.jpg');
    expect(desk.result()).toBeNull();
  });

  it('sagt, wenn aus dem Bild keine Datei wurde', async () => {
    desk.drawn(canvas((done) => done(null)));
    await desk.share();
    expect(desk.result()).toBe('failed');
    expect(desk.busy()).toBe(false);
  });
});
