import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { environment } from '../../../../../environments/environment';
import { StravaCallback } from './strava-callback';

const api = environment.apiUrl;

describe('StravaCallback', () => {
  function open(queryParams: Record<string, string>) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { queryParams: of(queryParams) } },
      ],
    });
    const fixture = TestBed.createComponent(StravaCallback);
    fixture.detectChanges();
    return { page: fixture.componentInstance, http: TestBed.inject(HttpTestingController) };
  }

  it('meldet mit dem Code an, ohne eine Wetter-Einwilligung mitzuschicken', () => {
    const { http } = open({ code: 'abc', scope: 'read' });
    http.expectOne(`${api}/strava/me/`).flush(null, { status: 401, statusText: 'Unauthorized' });
    const request = http.expectOne(`${api}/strava/auth/`);
    expect(request.request.body).toEqual({ code: 'abc', scope: 'read' });
  });

  it('sagt, wenn der Zugriff bei Strava abgelehnt wurde', () => {
    const { page } = open({ error: 'access_denied' });
    expect(page.status()).toBe('error');
    expect(page.errorMessage).toContain('abgelehnt');
  });
});
