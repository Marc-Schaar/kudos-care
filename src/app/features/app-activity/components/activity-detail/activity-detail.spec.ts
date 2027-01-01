import { registerLocaleData } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import localeDe from '@angular/common/locales/de';
import { Component, input, LOCALE_ID, model } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../../environments/environment';
import { ActivityDetailModel } from '../../models/activity-detail-model';
import { WearImpactResponse } from '../../models/wear-impact';
import { AeroCard } from '../aero-card/aero-card';
import { Map } from '../map/map';
import { RideEditSheet } from '../ride-edit-sheet/ride-edit-sheet';
import { WearTrace } from '../wear-trace/wear-trace';
import { WindProfile } from '../wind-profile/wind-profile';
import { ActivityDetail } from './activity-detail';

registerLocaleData(localeDe);

// Karte (WebGL), Diagramme und Blatt haben eigene Tests, hier geht es um die Seite.
@Component({ selector: 'app-map', template: '' })
class MapStub {
  segments = input();
  mode = input();
  maxAbsHeadwind = input();
  maxPrecipitation = input();
  active = model();
}
@Component({ selector: 'app-wind-profile', template: '' })
class ProfileStub {
  segments = input();
  mode = input();
  rideKm = input();
  active = model();
}
@Component({ selector: 'app-wear-trace', template: '' })
class TraceStub {
  breakdown = input();
  segments = input();
  rideKm = input();
  active = model();
}
@Component({ selector: 'app-aero-card', template: '' })
class AeroStub {
  rideId = input();
  bikeId = input();
}
@Component({ selector: 'app-ride-edit-sheet', template: 'Blatt offen' })
class SheetStub {
  rideId = input();
  ride = input();
}

const ride: ActivityDetailModel = {
  name: 'Feierabendrunde',
  distance_km: 30,
  elapsed_time: 5400,
  moving_time: 3600,
  ascent_m: 412,
  avg_watts: 187,
  start_date: '2026-11-29T10:27:00Z',
  bike: 1,
  bike_name: 'Grizl',
  source: 'recorder',
  strava_id: null,
  geo_json_full: { type: 'FeatureCollection', features: [] },
  weather_timeline: {},
  wind_segments: { type: 'FeatureCollection', features: [], wind_source: 'none' },
} as unknown as ActivityDetailModel;

const wear: WearImpactResponse = {
  breakdown: {
    distance_km: 30,
    conditions: { precipitation: null, temperature: null, wind_speed: null },
    component_count: 1,
    categories: [
      {
        category: 'drivetrain',
        category_display: 'Antrieb',
        multiplier: 1,
        extra_pct: 0,
        extra_km: 0,
        dominant_driver: null,
        dominant_driver_display: null,
        components: [
          {
            id: 1,
            name: 'Kette',
            brand: '',
            model_name: '',
            effective_km: 30,
            extra_km: 0,
            warn_km: 2000,
            share_of_life_pct: 1.5,
          },
        ],
      },
    ],
  },
  summary: '',
  generated_at: null,
  cached: false,
};

describe('ActivityDetail', () => {
  const base = `${environment.apiUrl}/activities/7/`;
  const numbers = `${base}wear-impact/?numbers_only=true`;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ActivityDetail],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: LOCALE_ID, useValue: 'de' },
        { provide: ActivatedRoute, useValue: { params: of({ id: '7' }) } },
      ],
    });
    TestBed.overrideComponent(ActivityDetail, {
      remove: { imports: [Map, WindProfile, WearTrace, AeroCard, RideEditSheet] },
      add: { imports: [MapStub, ProfileStub, TraceStub, AeroStub, SheetStub] },
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function start(
    changes: Partial<ActivityDetailModel> = {},
    answer: WearImpactResponse | string = wear,
  ) {
    const fixture = TestBed.createComponent(ActivityDetail);
    fixture.detectChanges();
    http.expectOne(base).flush({ ...ride, ...changes });
    answerWear(answer);
    const el = fixture.nativeElement as HTMLElement;
    return {
      page: fixture.componentInstance,
      text: () => {
        fixture.detectChanges();
        return el.textContent!.replace(/\s+/g, ' ');
      },
      click: (label: string) => {
        fixture.detectChanges();
        const button = [...el.querySelectorAll('button')].find((b) =>
          b.textContent!.includes(label),
        );
        button!.click();
      },
    };
  }

  function answerWear(answer: WearImpactResponse | string) {
    const req = http.expectOne(numbers);
    if (typeof answer === 'string') {
      req.flush({ code: answer }, { status: 404, statusText: 'x' });
    } else req.flush(answer);
  }

  it('zeigt die Kennzahlen, die Fahrzeit neben der Dauer mit Pausen', () => {
    const text = start().text();
    expect(text).toContain('Fahrzeit1 h 00 minmit Pausen 1 h 30 min');
    expect(text).toContain('Schnitt30,0 km/h');
    expect(text).toContain('Höhenmeter412 m');
    expect(text).toContain('Ø Leistung187 W');
  });

  it('lässt fehlende Kennzahlen weg und benennt den Schnitt mit Pausen', () => {
    const text = start({ moving_time: null, ascent_m: null, avg_watts: null }).text();
    expect(text).toContain('Dauer1 h 30 min');
    expect(text).toContain('Schnitt mit Pausen20,0 km/h');
    expect(text).not.toContain('Höhenmeter');
    expect(text).not.toContain('Leistung');
  });

  it('sagt ohne Wetter nur einmal, dass es fehlt, und lässt die leere Strecke weg', () => {
    const text = start().text();
    expect(text.match(/fehlt das Wetter/g)).toHaveLength(1);
    expect(text).not.toContain('Strecke');
    expect(text).not.toContain('Temperatur');
  });

  it('bietet ohne Rad an, eins zuzuordnen', () => {
    const t = start({ bike: null, bike_name: null }, 'no_data');
    expect(t.text()).toContain('Kein Rad');
    t.click('Rad zuordnen');
    expect(t.text()).toContain('Blatt offen');
  });

  it('unterscheidet ein Rad ohne Teile von einer Fahrt ohne Rad', () => {
    const text = start({}, 'no_data').text();
    expect(text).toContain('war kein Teil an diesem Rad erfasst');
    expect(text).not.toContain('Rad zuordnen');
  });

  it('verweist ohne Pro auf Pro und lädt nach einem Ausfall neu', () => {
    expect(start({}, 'pro_required').text()).toContain('Kudos Pro ansehen');
    const t = start({}, 'kaputt');
    expect(t.text()).toContain('ließ sich nicht laden');
    t.click('Nochmal versuchen');
    answerWear(wear);
    expect(t.text()).toContain('Kette');
  });

  it('hat bei Strava-Fahrten keinen KI-Knopf, aber den Link dorthin', () => {
    const text = start({ source: 'strava', strava_id: 5 }, { ...wear, strava_data: true }).text();
    expect(text).toContain('schreibt Kudo keine Texte');
    expect(text).not.toContain('Von Kudo erklären lassen');
    expect(text).toContain('View on Strava');
  });

  it('bietet das Bild nur für Fahrten an, die nicht von Strava kommen', () => {
    expect(start({ source: 'strava', strava_id: 5 }).text()).not.toContain('Teilen');
    expect(start({ source: 'recorder' }).text()).toContain('Teilen');
  });

  it('behält die Zahlen, wenn Kudo nicht antwortet', () => {
    const t = start();
    t.click('Von Kudo erklären lassen');
    http.expectOne(`${base}wear-impact/`).flush({}, { status: 500, statusText: 'x' });
    expect(t.text()).toContain('Kudo antwortet gerade nicht');
    expect(t.text()).toContain('Kette');
  });

  it('lädt nach dem Bearbeiten Fahrt und Verschleiß neu', () => {
    const t = start();
    t.page.onEdited();
    http.expectOne(base).flush({ ...ride, bike_name: 'Stadtrad' });
    answerWear(wear);
    expect(t.text()).toContain('Stadtrad');
  });
});
