import { Component, input, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { clockTime } from '../../../../core/i18n/day-pipe';
import { LiveMap } from '../../components/live-map/live-map';
import { NOW, rideOf } from '../../models/live.fixture';
import { LiveRide } from '../../models/live.models';
import { LiveWatch } from '../../services/live-watch';
import { LivePage } from './live-page';

/** Die Karte zeichnet auf ein Canvas, das es hier nicht gibt. */
@Component({ selector: 'app-live-map', template: '' })
class MapStub {
  readonly ride = input.required<LiveRide>();
  readonly label = input.required<string>();
}

describe('LivePage', () => {
  let fixture: ComponentFixture<LivePage>;
  const watch = {
    ride: signal<LiveRide | null>(null),
    missing: signal(false),
    failed: signal(false),
    askedAt: signal(NOW),
    now: signal(NOW),
    follow: vi.fn(),
    ask: vi.fn(),
  };

  beforeEach(() => {
    watch.ride.set(null);
    watch.missing.set(false);
    watch.failed.set(false);
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      imports: [LivePage],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ token: 'abc' }) } },
        },
      ],
    }).overrideComponent(LivePage, {
      remove: { imports: [LiveMap], providers: [LiveWatch] },
      add: { imports: [MapStub], providers: [{ provide: LiveWatch, useValue: watch }] },
    });
    fixture = TestBed.createComponent(LivePage);
    fixture.detectChanges();
  });

  const el = (): HTMLElement => fixture.nativeElement;
  const text = (): string => el().textContent!.replace(/\s+/g, ' ').trim();
  function show(ride: LiveRide | null): void {
    watch.ride.set(ride);
    TestBed.tick();
    fixture.detectChanges();
  }

  it('folgt dem Link aus der Adresse', () => {
    expect(watch.follow).toHaveBeenCalledWith('abc');
    expect(text()).toContain('Die Fahrt wird gesucht');
  });

  it('zeigt unterwegs den Satz, das Rad auf der Straße und die Karte', () => {
    show(rideOf());
    expect(el().querySelector('h1')!.textContent).toBe('Jo ist unterwegs');
    expect(el().querySelector('.state')!.textContent).toContain('Live');
    expect(el().querySelector('app-live-map')).not.toBeNull();
    expect(el().querySelector('app-road-line')!.textContent).toContain('18,2 km');
    expect(text()).not.toContain('Kostenlos starten');
    expect(TestBed.inject(Title).getTitle()).toContain('Jo ist unterwegs');
  });

  it('behauptet offline nicht, live zu sein', () => {
    watch.failed.set(true);
    show(rideOf());
    expect(el().querySelector('.state')!.textContent).toContain(`Stand ${clockTime(NOW)}`);
    expect(text()).toContain('Du bist gerade offline.');
  });

  it('zeigt nach dem Ende keine Karte mehr und lädt erst dann ein', () => {
    show(rideOf({ state: 'finished', here: null, track: [], route: [] }));
    expect(el().querySelector('app-live-map')).toBeNull();
    expect(text()).toContain('Der Standort ist gelöscht, der Link hat ausgedient.');
    expect(text()).toContain('Kostenlos starten');
  });

  it('wartet vor dem Start, ohne zu werben', () => {
    show(rideOf({ state: 'waiting', here: null, track: [] }));
    expect(text()).toContain('Jo ist noch nicht losgefahren');
    expect(text()).not.toContain('Kostenlos starten');
  });

  it('sagt bei einem alten Link, was los ist', () => {
    watch.missing.set(true);
    fixture.detectChanges();
    expect(el().querySelector('h1')!.textContent).toBe('Hier fährt niemand mehr');
    expect(el().querySelector('app-live-map')).toBeNull();
  });

  it('bietet einen neuen Versuch an, wenn schon die erste Anfrage scheitert', () => {
    watch.failed.set(true);
    fixture.detectChanges();
    el().querySelector<HTMLButtonElement>('app-load-error button')!.click();
    expect(watch.ask).toHaveBeenCalled();
  });
});
