import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../../environments/environment';
import { ActivityList } from './activity-list';

describe('ActivityList: leer oder nicht geladen', () => {
  const url = `${environment.apiUrl}/activities/`;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  function start() {
    const fixture = TestBed.createComponent(ActivityList);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return {
      el,
      text: () => {
        fixture.detectChanges();
        return el.textContent!;
      },
    };
  }

  it('sagt nach einem Fehler nicht, es gäbe keine Fahrten', () => {
    const { el, text } = start();
    http.expectOne(url).flush(null, { status: 500, statusText: 'Server Error' });
    expect(text()).toContain('Deine Fahrten ließen sich nicht laden.');
    expect(text()).not.toContain('Noch keine Fahrten');

    el.querySelector<HTMLButtonElement>('app-load-error button')!.click();
    http.expectOne(url).flush([]);
    expect(text()).toContain('Noch keine Fahrten.');
    expect(text()).not.toContain('nicht laden');
  });
});

describe('ActivityList: Auswahl des Rads', () => {
  const ride = (id: number, bike: number | null, wet = false) => ({
    id,
    name: `Fahrt ${id}`,
    distance: 20_000,
    start_date: '2026-12-01T08:00:00Z',
    elapsed_time: 3600,
    source: 'recorder',
    weather_data: { precipitation: [wet ? 3 : 0], temperature_2m: [8] },
    bike,
  });
  const bikes = [
    { id: 1, name: 'Grizl', retired: false },
    { id: 2, name: 'Reveal', retired: false },
  ];

  async function open(url: string, rides: object[], ownBikes: object[] = bikes) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'fahrten', component: ActivityList }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    const harness = await RouterTestingHarness.create(url);
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(`${environment.apiUrl}/activities/`).flush(rides);
    http.expectOne(`${environment.apiUrl}/maintenance/bikes/`).flush({ bikes: ownBikes });
    harness.detectChanges();
    const el = harness.routeNativeElement!;
    return {
      el,
      harness,
      rows: () => [...el.querySelectorAll('app-ride-row')].map((row) => row.textContent!),
    };
  }

  it('zeigt Rad und fehlendes Rad an der Zeile, die Herkunft nicht mehr', async () => {
    const { rows } = await open('/fahrten', [ride(3, 1), ride(2, null)]);
    expect(rows()[0]).toContain('Grizl');
    expect(rows()[1]).toContain('ohne Rad');
    expect(rows()[0]).not.toContain('Radcomputer');
  });

  it('zeigt Regentropfen nur an der nassen Fahrt', async () => {
    const { el, rows } = await open('/fahrten', [ride(3, 1, true), ride(2, 1)]);
    expect(rows()[0]).toContain('nass');
    expect(rows()[1]).not.toContain('nass');
    expect(el.querySelectorAll('app-ride-row .wet')).toHaveLength(1);
  });

  it('filtert über die Adresse, auch die Strichliste', async () => {
    const { el, rows } = await open('/fahrten?rad=2', [ride(3, 1), ride(2, 2), ride(1, null)]);
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toContain('Fahrt 2');
    expect(rows()[0]).not.toContain('Reveal');
    const count = [...el.querySelectorAll('app-ride-tally .g-stat')].map((stat) =>
      stat.textContent!.replace(/\s+/g, ' ').trim(),
    );
    expect(count).toContain('Fahrt1');
  });

  it('schreibt die Auswahl in die Adresse', async () => {
    const { el, harness, rows } = await open('/fahrten', [ride(3, 1), ride(1, null)]);
    const select = el.querySelector('select')!;
    select.selectedIndex = select.options.length - 1;
    select.dispatchEvent(new Event('change'));
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(TestBed.inject(Router).url).toBe('/fahrten?rad=ohne');
    expect(rows()).toHaveLength(1);
  });

  it('bietet bei einem Rad ohne lose Fahrten nichts zur Auswahl', async () => {
    const { el } = await open('/fahrten?rad=99', [ride(3, 1)], [bikes[0]]);
    expect(el.querySelector('select')).toBeNull();
    expect(el.querySelectorAll('app-ride-row')).toHaveLength(1);
  });
});
