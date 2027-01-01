import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { environment } from '../../../../environments/environment';
import { ActivityDetailModel } from '../../app-activity/models/activity-detail-model';
import { PictureRide } from '../models/ride-picture';
import { PictureData, RidePictures } from './ride-pictures';

const DATA: PictureData = {
  profile: [
    [0, 60],
    [1, 320],
  ],
  highest_m: 318,
  route: [
    [7.1, 50.7],
    [7.2, 50.8],
  ],
  started_at: '2027-05-10T16:00:00Z',
  ended_at: '2027-05-10T17:30:00Z',
  bike: { bike_type: 'city', brakes: { front: 'rim', rear: 'rim' } as never },
};

const RIDE = {
  id: 9,
  name: 'Zur Eisdiele',
  start_date: '2027-05-10T18:00:00Z',
  distance_km: 21.4,
  elapsed_time: 5400,
  moving_time: 4200,
  ascent_m: 180,
  avg_watts: null,
  indoor: '',
  ride_precipitation: 1.2,
} as unknown as ActivityDetailModel;

describe('Bild einer Fahrt aus dem Konto', () => {
  function load(ride: Partial<ActivityDetailModel> = {}): PictureRide {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    let result!: PictureRide;
    TestBed.inject(RidePictures)
      .load(9)
      .subscribe((r) => (result = r));
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(`${environment.apiUrl}/activities/9/`).flush({ ...RIDE, ...ride });
    http.expectOne(`${environment.apiUrl}/activities/9/picture/`).flush(DATA);
    return result;
  }

  it('nimmt die Zahlen der Fahrt-Seite und den Rest vom Bild-Endpoint', () => {
    expect(load()).toMatchObject({
      title: 'Zur Eisdiele',
      day: '2027-05-10',
      distanceKm: 21.4,
      movingS: 4200,
      ascentM: 180,
      indoor: false,
      startedAt: Date.UTC(2027, 4, 10, 16),
      endedAt: Date.UTC(2027, 4, 10, 17, 30),
      highestM: 318,
      wet: true,
      bike: { type: 'city' },
    });
  });

  it('lässt es auf der Rolle nicht regnen', () => {
    expect(load({ indoor: 'direct' } as Partial<ActivityDetailModel>)).toMatchObject({
      indoor: true,
      wet: false,
      weather: '',
    });
  });
});
