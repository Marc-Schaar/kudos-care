import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../../environments/environment';
import { NotificationService } from '../../../../shared/services/notification-service/notification-service';
import { Dashboard } from './dashboard';

const api = environment.apiUrl;
const bikes = [
  { id: 1, name: 'Grizl', bike_type: 'gravel', warn_status: 'ok', retired: false },
  { id: 2, name: 'Reveal', bike_type: 'road', warn_status: 'ok', retired: false },
];
const kaputt = { status: 500, statusText: 'Server Error' };

/** Ein Rad mit einer fast neuen Pflege: genug, damit es als eingerichtet und in Ordnung gilt. */
const inOrdnung = {
  assemblies: [
    {
      id: 7,
      display_name: 'Antrieb',
      group_detail: { kind: 'area', category: 'drivetrain' },
      slots: [],
      intervals: [
        {
          id: 3,
          label: 'Kette ölen',
          status: 'ok',
          usage_ratio: 0.1,
          interval_km: 300,
          km_since: 30,
        },
      ],
    },
  ],
  parked_assemblies: [],
  retired_assemblies: [],
  ungrouped_slots: [],
  spare_components: [],
  available_groups: [],
};

describe('Dashboard: wenn etwas nicht lädt', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.match(() => true));

  function start() {
    const fixture = TestBed.createComponent(Dashboard);
    fixture.detectChanges();
    const text = () => {
      fixture.detectChanges();
      return (fixture.nativeElement as HTMLElement).textContent!.replace(/\s+/g, ' ');
    };
    return { fixture, text };
  }

  it('behauptet ohne Server weder „kein Rad“ noch „keine Fahrten“', () => {
    const { text } = start();
    http.expectOne(`${api}/maintenance/bikes/`).flush(null, kaputt);
    http.expectOne(`${api}/activities/`).flush(null, kaputt);
    expect(text()).toContain('Deine Räder ließen sich nicht laden.');
    expect(text()).toContain('Deine Fahrten ließen sich nicht laden.');
    expect(text()).not.toContain('Noch kein Rad');
    expect(text()).not.toContain('Noch keine Fahrten');
    expect(text()).not.toContain('Rad anlegen');
  });

  it('holt mit einem Klick auf „Nochmal versuchen“ alles nach, was fehlt', () => {
    const { fixture, text } = start();
    http.expectOne(`${api}/maintenance/bikes/`).flush(null, kaputt);
    http.expectOne(`${api}/activities/`).flush(null, kaputt);
    text();
    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('app-load-error button')!
      .click();
    http.expectOne(`${api}/maintenance/bikes/`).flush({ bikes: [] });
    http.expectOne(`${api}/activities/`).flush([]);
    expect(text()).toContain('Noch kein Rad in der Garage.');
  });

  it('nennt bei einem fehlenden Rad nur das geladene und zeigt das andere als fehlend', () => {
    const { fixture, text } = start();
    http.expectOne(`${api}/maintenance/bikes/`).flush({ bikes });
    http.expectOne(`${api}/maintenance/bikes/1/assemblies/`).flush(inOrdnung);
    http.expectOne(`${api}/maintenance/bikes/2/assemblies/`).flush(null, kaputt);
    const page = fixture.componentInstance;
    expect(page.verdict().headline).toBe('Am Grizl ist alles in Ordnung.');
    expect(page.missingBikes().map((bike) => bike.name)).toEqual(['Reveal']);
    expect(text()).toContain('Reveal ließ sich nicht laden');
  });

  it('sagt „Noch keine Fahrten“, wenn der Server das geantwortet hat', () => {
    const { text } = start();
    http.expectOne(`${api}/activities/`).flush([]);
    expect(text()).toContain('Noch keine Fahrten.');
  });

  /** Dasselbe Rad, dessen Pflege schon überfällig ist. */
  function ueberfaellig(id: number, label: string, kmSince: number) {
    const [antrieb] = inOrdnung.assemblies;
    const interval = {
      id,
      label,
      status: 'critical',
      usage_ratio: kmSince / 300,
      interval_km: 300,
      km_since: kmSince,
    };
    return { ...inOrdnung, assemblies: [{ ...antrieb, id, intervals: [interval] }] };
  }

  it('sammelt die Aufgaben beider Räder auf einem Zettel und zählt wie der Satz darüber', () => {
    const { fixture, text } = start();
    http.expectOne(`${api}/maintenance/bikes/`).flush({ bikes });
    http
      .expectOne(`${api}/maintenance/bikes/1/assemblies/`)
      .flush(ueberfaellig(11, 'Kette ölen', 330));
    http
      .expectOne(`${api}/maintenance/bikes/2/assemblies/`)
      .flush(ueberfaellig(12, 'Kette wachsen', 400));
    expect(text()).toContain('2 Dinge sind überfällig.');
    const rows = [...(fixture.nativeElement as HTMLElement).querySelectorAll('app-due-row')];
    expect(rows.map((row) => row.querySelector('.g-row-title')!.textContent)).toEqual([
      'Kette wachsen',
      'Kette ölen',
    ]);
    expect(rows[0].textContent).toContain('Reveal, Antrieb');
  });

  it('nimmt „Erledigt“ über den Toast zurück und lädt danach neu', () => {
    const { fixture, text } = start();
    http.expectOne(`${api}/maintenance/bikes/`).flush({ bikes: bikes.slice(0, 1) });
    http
      .expectOne(`${api}/maintenance/bikes/1/assemblies/`)
      .flush(ueberfaellig(11, 'Kette ölen', 330));
    text();
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.act')!.click();
    http.expectOne({ method: 'POST', url: `${api}/maintenance/intervals/11/log/` }).flush({});
    http.expectOne(`${api}/maintenance/bikes/`).flush({ bikes: [] });

    TestBed.inject(NotificationService).runAction();
    http.expectOne({ method: 'DELETE', url: `${api}/maintenance/intervals/11/log/` }).flush({});
    http.expectOne(`${api}/maintenance/bikes/`).flush({ bikes: [] });
  });

  it('führt ein Rad ohne Teile zum Einrichten', () => {
    const { fixture, text } = start();
    http.expectOne(`${api}/maintenance/bikes/`).flush({ bikes: bikes.slice(0, 1) });
    http
      .expectOne(`${api}/maintenance/bikes/1/assemblies/`)
      .flush({ ...inOrdnung, assemblies: [] });
    expect(text()).toContain('Noch keine Teile eingetragen');
    expect((fixture.nativeElement as HTMLElement).querySelector('app-todo-list')).toBeNull();
  });
});
