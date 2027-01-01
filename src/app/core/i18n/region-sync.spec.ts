import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { CurrentUser, StravaService } from '../../shared/services/strava-service/strava-service';
import { setUnitChoice } from '../../shared/units/units';
import { RegionSync } from './region-sync';

describe('RegionSync', () => {
  let http: HttpTestingController;
  let strava: StravaService;
  const user = (region: Partial<CurrentUser>) => ({ ...region }) as CurrentUser;
  const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const patches = () => http.match((req) => req.method === 'PATCH');

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    setUnitChoice('metric');
    http = TestBed.inject(HttpTestingController);
    strava = TestBed.inject(StravaService);
    TestBed.inject(RegionSync);
  });

  it('meldet dem Konto Sprache und Einheiten, wenn sie anders sind', () => {
    strava.user.set(user({ language: 'en', units: 'us', timezone: here }));
    TestBed.tick();
    const sent = patches();
    expect(sent.map((request) => request.request.body)).toEqual([
      { language: 'de', units: 'metric' },
    ]);
    sent[0].flush({ language: 'de', units: 'metric' });
    TestBed.tick();
    expect(patches()).toEqual([]);
  });

  it('schweigt, wenn es stimmt, und bei einem älteren Server', () => {
    strava.user.set(user({ language: 'de', units: 'metric' }));
    TestBed.tick();
    strava.user.set(user({}));
    TestBed.tick();
    expect(patches()).toEqual([]);
  });

  it('merkt sich, in welcher Zeitzone der Morgen liegt', () => {
    strava.user.set(user({ language: 'de', units: 'metric', timezone: 'Mars/Olympus' }));
    TestBed.tick();
    expect(patches().map((request) => request.request.body)).toEqual([{ timezone: here }]);
  });

  it('versucht es nach einem Fehler nicht in einer Schleife', () => {
    strava.user.set(user({ language: 'it', units: 'metric' }));
    TestBed.tick();
    patches()[0].flush(null, { status: 500, statusText: 'x' });
    strava.user.set(user({ language: 'it', units: 'metric' }));
    TestBed.tick();
    expect(patches()).toEqual([]);
  });
});
