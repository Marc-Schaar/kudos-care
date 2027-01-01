import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';

import { environment } from '../../../../environments/environment';
import { WahooCallback } from './wahoo-callback';

describe('WahooCallback', () => {
  const open = (params: Record<string, string>) => {
    TestBed.configureTestingModule({
      imports: [WahooCallback],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(params) } },
        },
      ],
    });
    const go = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(WahooCallback);
    fixture.detectChanges();
    return {
      go,
      http: TestBed.inject(HttpTestingController),
      text: () => {
        fixture.detectChanges();
        return (fixture.nativeElement as HTMLElement).textContent ?? '';
      },
    };
  };

  it('löst den Code einmal ein und lässt ihn nicht im Verlauf stehen', () => {
    const { go, http } = open({ code: 'abc', state: 'xyz' });
    const request = http.expectOne(`${environment.apiUrl}/wahoo/connect/`);
    expect(request.request.body).toEqual({ code: 'abc', state: 'xyz' });
    request.flush({ connected: true });
    expect(go).toHaveBeenCalledWith(['/app/konto', 'wahoo'], { replaceUrl: true });
  });

  it('gibt weiter, was der Server dazu sagt', () => {
    const { http, text, go } = open({ code: 'abc' });
    http
      .expectOne(`${environment.apiUrl}/wahoo/connect/`)
      .flush(
        { error: 'Dieses Wahoo-Konto gehört schon jemandem.', code: 'wahoo_account_in_use' },
        { status: 409, statusText: 'x' },
      );
    expect(text()).toContain('gehört schon jemandem');
    expect(go).not.toHaveBeenCalled();
  });

  it('fragt den Server nicht, wenn die Freigabe abgelehnt wurde', () => {
    const { http, text } = open({ error: 'access_denied' });
    http.expectNone(() => true);
    expect(text()).toContain('abgelehnt');
  });
});
