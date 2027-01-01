import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { PublicPass } from '../../models/pass.models';
import { Takeover } from '../../services/takeover';
import { part, place, sheetOf } from '../../utils/sheet.fixture';
import { PassPage } from './pass-page';

describe('PassPage', () => {
  let fixture: ComponentFixture<PassPage>;
  const begin = vi.fn();

  function open(fragment: string | null): void {
    begin.mockClear();
    TestBed.configureTestingModule({
      imports: [PassPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Takeover, useValue: { begin } },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: convertToParamMap({ token: 'abc' }) },
            fragment: of(fragment),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(PassPage);
    fixture.detectChanges();
  }

  function answer(pass: PublicPass | null): void {
    const request = TestBed.inject(HttpTestingController).expectOne((r) =>
      r.url.endsWith('/pass/abc/'),
    );
    if (pass) request.flush(pass);
    else request.flush({}, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();
  }

  const text = (): string => fixture.nativeElement.textContent;
  const button = (): HTMLButtonElement | null =>
    fixture.nativeElement.querySelector('.takeover button');
  const sheet = sheetOf({ places: [place('antrieb', { parts: [part('Kette')] })] });

  it('zeigt jedem mit dem Link das Blatt und lädt zu Kudos Care ein', () => {
    open(null);
    answer({ state: 'open', handover_open: true, sheet });
    expect(text()).toContain('Canyon Grizl CF');
    expect(text()).toContain('Kostenlos starten');
    expect(button()).toBeNull();
  });

  it('bietet das Übernehmen nur mit dem Schlüssel hinter # an', () => {
    open('geheim');
    answer({ state: 'open', handover_open: true, sheet });
    button()?.click();
    expect(begin).toHaveBeenCalledWith(
      expect.objectContaining({ token: 'abc', secret: 'geheim', title: 'Canyon Grizl CF' }),
    );
    expect(text()).not.toContain('Kostenlos starten');
  });

  it('sagt es, wenn die Übergabe nicht mehr offen ist', () => {
    open('geheim');
    answer({ state: 'open', handover_open: false, sheet });
    expect(button()).toBeNull();
    expect(text()).toContain('Übernehmen geht mit diesem Link nicht mehr');
  });

  it('zeigt nach der Übergabe nur noch, dass es sie gab', () => {
    open(null);
    answer({ state: 'handed_over', handed_over_on: '2027-01-01', sheet: null });
    expect(text()).toContain('Dieses Rad hat einen neuen Besitzer');
    expect(text()).not.toContain('Grizl');
  });

  it('erklärt einen Link, den es nicht gibt, ohne „Nochmal versuchen“', () => {
    open(null);
    answer(null);
    expect(text()).toContain('Diesen Pass gibt es nicht mehr');
    expect(fixture.nativeElement.querySelector('app-load-error')).toBeNull();
  });
});
