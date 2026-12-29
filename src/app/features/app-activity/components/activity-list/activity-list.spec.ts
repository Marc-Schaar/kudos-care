import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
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
