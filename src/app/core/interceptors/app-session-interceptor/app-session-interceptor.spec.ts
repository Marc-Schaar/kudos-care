import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '../../../../environments/environment';
import { readAppSession, storeAppSession } from '../../native/app-session';
import { routeFor } from '../../native/app-links';
import { appSessionInterceptor } from './app-session-interceptor';

import { IS_NATIVE_APP } from '../../native/native';

describe('appSessionInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  const api = `${environment.apiUrl}/strava/me/`;

  function setup(native: boolean) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([appSessionInterceptor])),
        provideHttpClientTesting(),
        { provide: IS_NATIVE_APP, useValue: native },
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
  }

  beforeEach(() => storeAppSession(''));

  afterEach(() => storeAppSession(''));

  it('sends the stored key and keeps the one from the answer', () => {
    setup(true);
    storeAppSession('alt');
    http.get(api).subscribe();
    const req = backend.expectOne(api);
    expect(req.request.headers.get('X-Kudos-Client')).toBe('app');
    expect(req.request.headers.get('X-Kudos-Session')).toBe('alt');
    expect(req.request.withCredentials).toBe(false);
    req.flush({}, { headers: { 'X-Kudos-Session': 'neu' } });
    expect(readAppSession()).toBe('neu');
  });

  it('forgets the key when the server says logged out', () => {
    setup(true);
    storeAppSession('alt');
    http.get(api).subscribe({ error: () => undefined });
    backend
      .expectOne(api)
      .flush({}, { status: 401, statusText: 'Unauthorized', headers: { 'X-Kudos-Session': '' } });
    expect(readAppSession()).toBe('');
  });

  it('does nothing in the browser', () => {
    setup(false);
    http.get(api).subscribe();
    expect(backend.expectOne(api).request.headers.has('X-Kudos-Client')).toBe(false);
  });

  it('leaves other hosts alone', () => {
    setup(true);
    http.get('https://brouter.de/x').subscribe();
    expect(backend.expectOne('https://brouter.de/x').request.headers.has('X-Kudos-Client')).toBe(
      false,
    );
  });
});

describe('routeFor', () => {
  it('maps our links to routes and ignores others', () => {
    const base = environment.redirectUrl;
    expect(routeFor(`${base}/app/strava-callback?code=abc&state=x`)).toBe(
      '/app/strava-callback?code=abc&state=x',
    );
    expect(routeFor('https://example.org/app/login/link?token=1')).toBeNull();
    expect(routeFor('kein link')).toBeNull();
  });
});
