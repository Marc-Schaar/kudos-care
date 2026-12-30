import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../../environments/environment';
import { BikeListPage } from './bike-list';

describe('BikeListPage: der leere Platz', () => {
  const url = `${environment.apiUrl}/maintenance/bikes/`;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  function start() {
    const fixture = TestBed.createComponent(BikeListPage);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return {
      text: () => {
        fixture.detectChanges();
        return el.textContent!;
      },
      addButtons: () =>
        [...el.querySelectorAll('button')].filter((b) => b.textContent!.includes('Rad anlegen')),
    };
  }

  it('sagt es erst, wenn der Server das geantwortet hat, und bietet einen Knopf an', () => {
    const page = start();
    expect(page.text()).not.toContain('noch kein Rad');

    http.expectOne(url).flush({ bikes: [] });
    expect(page.text()).toContain('Hier steht noch kein Rad.');
    expect(page.addButtons()).toHaveLength(1);
  });

  it('behauptet es nach einem Fehler nicht', () => {
    const page = start();
    http.expectOne(url).flush(null, { status: 500, statusText: 'Server Error' });
    expect(page.text()).toContain('Deine Räder ließen sich nicht laden.');
    expect(page.text()).not.toContain('noch kein Rad');
    expect(page.addButtons()).toHaveLength(1);
  });
});
