import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { HEALTH } from '../../../../core/native/health';
import {
  CurrentUser,
  StravaService,
} from '../../../../shared/services/strava-service/strava-service';
import { BikeService } from '../../../app-maintenance/services/bike-service/bike-service';
import { HealthRides } from '../../services/health-rides/health-rides';
import { FoundRide, RideArchive } from '../../services/ride-archive/ride-archive';
import { BringRides } from './bring-rides';

interface TestBike {
  id: number;
  name: string;
  retired: boolean;
}

const ride = (id: string, gear: string, km = 30): FoundRide => ({
  id,
  gear,
  km,
  file: `${id}.fit`,
  start: new Date(Date.UTC(2023, 4, 2, 8)),
  name: '',
  read: async () => new Blob(),
});

const plugin = {
  status: vi.fn(),
  connect: vi.fn(),
  rides: vi.fn(),
  route: vi.fn(),
  allowRoutes: vi.fn(),
};
/** `null`: im Browser. */
let phone: { kind: string; plugin: typeof plugin } | null = null;

describe('BringRides', () => {
  let fixture: ComponentFixture<BringRides>;
  let page: BringRides;
  let archive: RideArchive;
  const bikes = signal<TestBike[]>([]);
  const createBike = vi.fn();

  beforeEach(() => {
    bikes.set([]);
    createBike.mockReset().mockReturnValue(of({ id: 77 }));
    TestBed.configureTestingModule({
      imports: [BringRides],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: HEALTH, useFactory: () => phone },
        { provide: BikeService, useValue: { bikes, createBike, fetchBikes: () => of([]) } },
      ],
    });
    archive = TestBed.inject(RideArchive);
    fixture = TestBed.createComponent(BringRides);
    page = fixture.componentInstance;
  });

  const show = async (rides: FoundRide[]) => {
    archive.rides.set(rides);
    archive.phase.set('ready');
    fixture.detectChanges();
    await fixture.whenStable();
  };
  const choices = () => page.groups().map((group) => page.choice(group).bike);
  /** Startet und gibt zurück, welches Rad die Fahrten bekommen. */
  const startWith = async () => {
    const bring = vi.spyOn(archive, 'bring').mockResolvedValue();
    await page.start();
    return bring.mock.calls.at(-1)?.[0];
  };

  it('schlägt das Rad mit demselben Namen vor, das meistgefahrene zuerst', async () => {
    bikes.set([
      { id: 1, name: 'Grail', retired: false },
      { id: 2, name: 'Altes Stahlrad', retired: true },
    ]);
    await show([ride('a', 'altes stahlrad', 10), ride('b', 'Canyon Grail', 90)]);
    expect(page.groups().map((group) => group.gear)).toEqual(['Canyon Grail', 'altes stahlrad']);
    expect(choices()).toEqual([1, 2]);
  });

  it('rät nicht, wenn mehrere Räder infrage kommen', async () => {
    bikes.set([
      { id: 1, name: 'Grail', retired: false },
      { id: 2, name: 'Aeroad', retired: false },
    ]);
    await show([ride('a', '')]);
    expect(choices()).toEqual(['']);
    expect(await startWith()).toBeUndefined();
    expect(page.error()).toContain('Kein Rad');

    page.choose(page.groups()[0], { bike: 'none' });
    expect((await startWith())?.(ride('a', ''))).toBeNull();
  });

  it('nimmt ohne Angabe das einzige aktive Rad', async () => {
    bikes.set([
      { id: 1, name: 'Grail', retired: false },
      { id: 2, name: 'Verkauft', retired: true },
    ]);
    await show([ride('a', '')]);
    expect(choices()).toEqual([1]);
  });

  it('legt ein neues Rad einmal an und bringt dann die Fahrten', async () => {
    await show([ride('a', 'Mein Gravel')]);
    expect(page.choice(page.groups()[0])).toEqual({
      bike: 'new',
      name: 'Mein Gravel',
      type: 'gravel',
    });
    const bikeOf = await startWith();
    expect(createBike).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Mein Gravel', bike_type: 'gravel' }),
    );
    expect(bikeOf?.(ride('a', 'Mein Gravel'))).toBe(77);
    // Nach einer Pause noch einmal: das Rad gibt es schon.
    await startWith();
    expect(createBike).toHaveBeenCalledTimes(1);
  });

  it('fragt nach dem Namen, bevor es ein Rad anlegt', async () => {
    await show([ride('a', '')]);
    expect(await startWith()).toBeUndefined();
    expect(page.error()).toContain('Namen');
    expect(createBike).not.toHaveBeenCalled();
  });

  it('hat in jedem Zustand höchstens eine Hauptaktion', async () => {
    await show([ride('a', '')]);
    for (const phase of ['empty', 'reading', 'ready', 'bringing', 'paused', 'done'] as const) {
      archive.phase.set(phase);
      await fixture.whenStable();
      const element = fixture.nativeElement as HTMLElement;
      expect(element.querySelectorAll('.g-btn.primary').length).toBeLessThanOrEqual(1);
      expect(element.querySelectorAll('h1')).toHaveLength(1);
    }
  });

  describe('aus Apple Health', () => {
    const state = { available: 'yes', allowed: true, history: true };
    const health = { kind: 'apple_health' as const, recorder: 'Uhr', seconds: 3600 };
    const text = () => (fixture.nativeElement as HTMLElement).textContent!;
    const button = (label: string) =>
      [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find((b) =>
        b.textContent!.includes(label),
      );

    beforeAll(() => (phone = { kind: 'apple_health', plugin }));
    afterAll(() => (phone = null));
    beforeEach(() => {
      localStorage.clear();
      plugin.status.mockResolvedValue(state);
      plugin.connect.mockResolvedValue(state);
      plugin.rides.mockResolvedValue({ rides: [] });
    });

    it('steht als erste Quelle da', async () => {
      await TestBed.inject(HealthRides).check();
      fixture.detectChanges();
      expect(button('Aus Apple Health')).toBeDefined();
    });

    it('sagt, woran es liegt, wenn nichts zu lesen ist', async () => {
      plugin.connect.mockResolvedValueOnce({ ...state, allowed: false });
      await page.openHealth();
      fixture.detectChanges();
      expect(text()).toContain('Ohne deine Erlaubnis');

      archive.source.set('apple_health');
      await show([]);
      expect(text()).toContain('Profilbild, Apps, Kudos Care');
    });

    it('nennt Fahrten ohne Strecke vor dem Knopf', async () => {
      archive.source.set('apple_health');
      await show([
        { ...ride('a', ''), health: { ...health, unmapped: true } },
        { ...ride('b', ''), health: { ...health, unmapped: false } },
      ]);
      expect(text()).toContain('1 Fahrt liegt dort ohne Strecke');
    });

    it('übernimmt neue Fahrten von selbst, außer man schaltet es ab', async () => {
      bikes.set([{ id: 5, name: 'Grail', retired: false }]);
      TestBed.inject(StravaService).user.set({ profile_id: 1 } as CurrentUser);
      const rides = TestBed.inject(HealthRides);
      archive.source.set('apple_health');
      await show([{ ...ride('a', ''), health: { ...health, unmapped: false } }]);

      await startWith();
      expect(rides.on()).toBe(true);
      expect(rides.bike()).toBe(5);

      page.toggleNew();
      await startWith();
      expect(rides.on()).toBe(false);
    });

    it('schaltet bei Dateien nichts ein', async () => {
      bikes.set([{ id: 5, name: 'Grail', retired: false }]);
      await show([ride('a', '')]);
      await startWith();
      expect(TestBed.inject(HealthRides).on()).toBe(false);
    });
  });
});
