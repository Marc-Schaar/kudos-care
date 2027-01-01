import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { AssembliesResponse } from '../../app-maintenance/models/maintenance.models';
import { RideRecorder } from '../core/ride-recorder';
import { RideView } from '../core/ride-view';
import { RideBike } from '../core/ride-bike';
import { Gps } from '../core/gps';
import { KudosBike } from '../core/strava';
import { RidePage } from './ride-page';

const bike = (id: number, name: string) =>
  ({ id, name, bike_type: 'gravel', retired: false }) as KudosBike;

/** Ein Teil ohne Baugruppe reicht: die Ampel zählt es genauso mit. */
function garage(title: string, status: 'ok' | 'critical', left: number): AssembliesResponse {
  return {
    assemblies: [],
    ungrouped_slots: [
      {
        id: 1,
        display_name: title,
        mounted_component: {
          id: 1,
          warn_status_overall: status,
          wear_ratio: 1.2,
          wear_basis: { unit: 'km', value: 2000 - left, limit: 2000 },
        },
      },
    ],
  } as unknown as AssembliesResponse;
}

describe('Seite vor der Fahrt', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => localStorage.clear());

  function open(bikes: KudosBike[]) {
    const rideBike = TestBed.inject(RideBike);
    rideBike.bikes.set(bikes);
    rideBike.state.set('ok');
    const fixture = TestBed.createComponent(RidePage);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return {
      fixture,
      el,
      text: () => el.textContent!.replace(/\s+/g, ' '),
      settle: async () => {
        await fixture.whenStable();
        fixture.detectChanges();
      },
    };
  }
  const answer = (id: number, body: AssembliesResponse) =>
    http.expectOne((r) => r.url.endsWith(`/bikes/${id}/assemblies/`)).flush(body);

  it('steht vor dem Start vorn und macht danach den Datenfeldern Platz', () => {
    const page = open([]);
    expect(page.el.querySelector('rc-start-check')).not.toBeNull();
    expect(page.text()).toContain('Noch kein Rad');

    TestBed.inject(RideRecorder).start();
    page.fixture.detectChanges();

    expect(page.el.querySelector('rc-start-check')).toBeNull();
    expect(page.el.querySelector('rc-data-field')).not.toBeNull();
  });

  it('gibt es auf der Rolle nicht', () => {
    TestBed.inject(RideRecorder).setIndoor(true);
    expect(open([]).el.querySelector('rc-start-check')).toBeNull();
  });

  it('nennt, was am Rad überfällig ist', async () => {
    const page = open([bike(7, 'Grizl')]);
    answer(7, garage('Kette', 'critical', -398));
    await page.settle();
    expect(page.text()).toContain('Grizl');
    expect(page.text()).toContain('Eine Sache überfällig');
    expect(page.text()).toContain('Kette');
  });

  it('fragt bei mehreren Rädern und lädt nach der Wahl das richtige', async () => {
    const page = open([bike(7, 'Grizl'), bike(8, 'Stadtrad')]);
    const select = page.el.querySelector('select')!;
    expect(select.selectedOptions[0].textContent).toContain('Welches Rad?');

    select.value = '8';
    select.dispatchEvent(new Event('change'));
    page.fixture.detectChanges();
    answer(8, garage('Kette', 'ok', 900));
    await page.settle();

    expect(TestBed.inject(RideBike).current()?.name).toBe('Stadtrad');
    expect(page.text()).toContain('Nichts fällig');
  });

  it('zeigt ohne Netz den letzten Stand mit Datum, ohne Stand keine Behauptung', async () => {
    localStorage.setItem(
      'radcomputer.bikeCheck.v1',
      JSON.stringify({
        bikeId: 7,
        at: new Date(2026, 11, 31).getTime(),
        needs: [],
        tracked: 4,
        total: 4,
      }),
    );
    const page = open([bike(7, 'Grizl'), bike(8, 'Stadtrad')]);
    const offline = (id: number) =>
      http
        .expectOne((r) => r.url.endsWith(`/bikes/${id}/assemblies/`))
        .error(new ProgressEvent('error'));

    TestBed.inject(RideBike).use(7);
    page.fixture.detectChanges();
    offline(7);
    await page.settle();
    expect(page.text()).toContain('Nichts fällig');
    expect(page.text()).toContain('Stand vom 31. Dezember');

    TestBed.inject(RideBike).use(8);
    page.fixture.detectChanges();
    offline(8);
    await page.settle();
    expect(page.text()).not.toContain('Nichts fällig');
    expect(page.text()).toContain('lässt sich gerade nicht laden');
  });

  it('bietet den Standort an, statt ihn ungefragt abzurufen', () => {
    const page = open([]);
    expect(TestBed.inject(Gps).state()).toBe('off');
    expect(page.text()).toContain('Standort an');
  });

  it('bleibt beim Blättern eine Seite wie jede andere', () => {
    const page = open([]);
    TestBed.inject(RideView).show('data');
    page.fixture.detectChanges();
    expect(page.el.querySelector('rc-data-field')).not.toBeNull();
  });
});
