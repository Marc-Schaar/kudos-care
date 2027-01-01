import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';

import { AfterRide } from '../core/after-ride';
import { RideResult } from './ride-result';

const answer: AfterRide = {
  bike_id: 7,
  distance_km: 42,
  precipitation: 2,
  weather_known: true,
  part_count: 9,
  hardest_hit: { name: 'Kette', counted_km: 61, extra_pct: 45, driver: 'rain' },
  due: [{ key: 'part-1', title: 'Kette', status: 'critical', new: true }],
};

describe('Ergebnis fürs Rad', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  function open() {
    const fixture = TestBed.createComponent(RideResult);
    fixture.componentRef.setInput('rideId', 5);
    fixture.detectChanges();
    const request = TestBed.inject(HttpTestingController).expectOne((r) =>
      r.url.endsWith('/activities/5/after-ride/'),
    );
    const el = fixture.nativeElement as HTMLElement;
    const show = (body: Partial<AfterRide>) => {
      request.flush({ ...answer, ...body });
      fixture.detectChanges();
      return el.textContent!.replace(/\s+/g, ' ');
    };
    return { fixture, el, request, show };
  }

  it('zeigt Satz, Bild und was ansteht', () => {
    const page = open();
    expect(page.el.textContent).toContain('Rechnet den Verschleiß');
    const text = page.show({});
    expect(text).toContain('Kette: 61 km statt 42');
    expect(text).toContain('Kette seit dieser Fahrt überfällig');
    const lamps = [...page.el.querySelectorAll('.lamps i')];
    expect(lamps).toHaveLength(24);
    expect(lamps.filter((l) => l.classList.contains('extra'))).toHaveLength(7);
    expect(page.el.querySelector('a')!.getAttribute('href')).toBe(
      '/app/maintenance/bikes/7/werkstatt',
    );
  });

  it('sagt, wenn nichts ansteht', () => {
    expect(open().show({ due: [] })).toContain('Am Rad ist nichts fällig.');
  });

  it('schickt bei einem leeren Rad in die Werkstatt, statt Verschleiß zu behaupten', () => {
    const text = open().show({ part_count: 0, hardest_hit: null, due: [] });
    expect(text).toContain('Noch keine Teile');
    expect(text).not.toContain('nichts fällig');
  });

  it('erklärt, warum ohne Rad nichts zählt', () => {
    const page = open();
    expect(page.show({ bike_id: null, part_count: 0, due: [] })).toContain('keinem Rad');
    expect(page.el.querySelector('a')).toBeNull();
  });

  it('bleibt ruhig, wenn die Antwort ausfällt', () => {
    const page = open();
    page.request.error(new ProgressEvent('error'));
    page.fixture.detectChanges();
    expect(page.el.textContent).toContain('in der nächsten Minute');
  });
});
