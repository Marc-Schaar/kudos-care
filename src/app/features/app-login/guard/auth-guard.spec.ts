import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { UrlTree, provideRouter } from '@angular/router';
import { Observable, firstValueFrom } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';

import { StravaService } from '../../../shared/services/strava-service/strava-service';
import { authGuard, sessionGuard } from './auth-guard';

describe('Wer darf wohin', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  const run = (guard: () => true | Observable<true | UrlTree>) => {
    const result = TestBed.runInInjectionContext(guard);
    return result === true ? Promise.resolve(true) : firstValueFrom(result);
  };
  const me = () => TestBed.inject(HttpTestingController).expectOne((r) => r.url.endsWith('/me/'));
  const unauthorized = { status: 401, statusText: 'Unauthorized' };

  it('schickt ohne Anmeldung zum Login', async () => {
    const result = run(() => authGuard() as true | Observable<true | UrlTree>);
    me().flush({}, unauthorized);
    expect(String(await result)).toBe('/app/login');
  });

  it('lässt ohne Konto in den Radcomputer und weiß dann, dass ein Gast fährt', async () => {
    const result = run(() => sessionGuard() as true | Observable<true>);
    me().flush({}, unauthorized);
    expect(await result).toBe(true);
    expect(TestBed.inject(StravaService).signedOut()).toBe(true);
  });

  it('hält ohne Netz niemanden für einen Gast', async () => {
    const result = run(() => sessionGuard() as true | Observable<true>);
    me().error(new ProgressEvent('error'));
    expect(await result).toBe(true);
    expect(TestBed.inject(StravaService).signedOut()).toBe(false);
  });
});
