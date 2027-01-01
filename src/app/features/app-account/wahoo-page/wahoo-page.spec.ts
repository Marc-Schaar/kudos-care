import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { environment } from '../../../../environments/environment';
import { NotificationService } from '../../../shared/services/notification-service/notification-service';
import { BikeService } from '../../app-maintenance/services/bike-service/bike-service';
import { WahooHistory, WahooState } from '../wahoo';
import { WahooPage } from './wahoo-page';

const URL = `${environment.apiUrl}/wahoo/`;
const NEVER: WahooHistory = { status: '', total: 0, seen: 0, added: 0, resume_at: null };

const state = (change: Partial<WahooState> = {}): WahooState => ({
  available: true,
  connected: true,
  needs_reconnect: false,
  bike: 1,
  last_ride_at: null,
  rides: 0,
  history: NEVER,
  ...change,
});

class Page extends WahooPage {
  static left: string[] = [];
  protected override leaveTo(url: string) {
    Page.left.push(url);
  }
}

describe('WahooPage', () => {
  let http: HttpTestingController;
  const bikes = signal([
    { id: 1, name: 'Grail', retired: false },
    { id: 2, name: 'Altes', retired: true },
  ]);

  beforeEach(() => {
    vi.useFakeTimers();
    Page.left = [];
    TestBed.configureTestingModule({
      imports: [Page],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: BikeService, useValue: { bikes, fetchBikes: () => of([]) } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => vi.useRealTimers());

  const open = (first: WahooState) => {
    const fixture = TestBed.createComponent(Page);
    const el = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http.expectOne(URL).flush(first);
    fixture.detectChanges();
    const button = (label: string) =>
      [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === label);
    const click = (label: string) => {
      button(label)!.click();
      fixture.detectChanges();
    };
    return { fixture, el, button, click };
  };

  it('holt die Adresse zum Verbinden vom Server', () => {
    const { click, el, fixture } = open(state({ connected: false, history: null }));
    expect(el.textContent).toContain('bis du sie löschst');
    click('Mit Wahoo verbinden');
    http.expectOne(`${URL}authorize/`).flush({ url: 'https://api.wahooligan.com/oauth/x' });
    expect(Page.left).toEqual(['https://api.wahooligan.com/oauth/x']);
    fixture.detectChanges();

    click('Mit Wahoo verbinden');
    http.expectOne(`${URL}authorize/`).flush(null, { status: 502, statusText: 'x' });
    fixture.detectChanges();
    expect(el.querySelector('[role=alert]')?.textContent).toContain('antwortet gerade nicht');
  });

  it('warnt, bevor alle alten Fahrten auf keinem Rad landen', () => {
    const { el, button } = open(state({ bike: null }));
    expect(el.textContent).toContain('Wähl erst oben das Rad');
    expect(button('Ohne Rad holen')!.classList).not.toContain('primary');
    expect([...el.querySelectorAll('option')].map((o) => o.textContent?.trim())).toEqual([
      'Grail',
      'Kein Rad',
    ]);
  });

  it('zeigt, wie weit die alten Fahrten sind, und sieht nur solange nach', () => {
    const { el, click, fixture } = open(state());
    click('Alte Fahrten holen');
    http
      .expectOne(`${URL}history/`)
      .flush(state({ history: { ...NEVER, status: 'running', total: 90, seen: 30, added: 12 } }));
    fixture.detectChanges();
    expect(el.textContent).toContain('30 von 90 Trainings durchgesehen, 12 davon neu hier');
    expect(el.querySelector('progress')!.value).toBe(30);

    vi.advanceTimersByTime(4000);
    http
      .expectOne(URL)
      .flush(state({ rides: 1, history: { ...NEVER, status: 'done', total: 90, added: 1 } }));
    fixture.detectChanges();
    expect(el.textContent).toContain('1 Fahrt übernommen');
    vi.advanceTimersByTime(60_000);
    http.expectNone(URL);
  });

  it('nennt die Uhrzeit, wenn Wahoo eine Pause verlangt, und fragt dann seltener', () => {
    const history: WahooHistory = {
      ...NEVER,
      status: 'running',
      total: 90,
      seen: 30,
      resume_at: '2027-01-01T14:30:00Z',
    };
    const { el } = open(state({ history }));
    expect(el.textContent).toMatch(/um \d{1,2}:30.* geht es von selbst weiter/);
    vi.advanceTimersByTime(20_000);
    http.expectNone(URL);
    vi.advanceTimersByTime(10_000);
    http.expectOne(URL).flush(state({ history }));
  });

  it('fragt beim Trennen, was mit den Fahrten passiert', () => {
    const { click, button, fixture, el } = open(state({ rides: 12 }));
    const show = vi.spyOn(TestBed.inject(NotificationService), 'show');
    click('Trennen');
    vi.runOnlyPendingTimers();
    expect(el.querySelector('[role=alertdialog]')?.textContent).toContain('12 Fahrten von dort');
    expect(button('Trennen und behalten')).toBeDefined();
    click('Trennen und löschen');
    const request = http.expectOne((r) => r.method === 'DELETE');
    expect(request.request.params.get('rides')).toBe('delete');
    request.flush({ ...state({ connected: false, history: null }), deleted_rides: 12 });
    fixture.detectChanges();
    expect(show).toHaveBeenCalledWith(expect.stringContaining('12'), 'success');
    expect(button('Mit Wahoo verbinden')).toBeDefined();
  });

  it('trennt ohne Fahrten, ohne nach ihnen zu fragen', () => {
    const { click, el } = open(state());
    click('Trennen');
    expect(el.textContent).not.toContain('Trennen und löschen');
    click('Trennen');
    expect(http.expectOne((r) => r.method === 'DELETE').request.params.get('rides')).toBe('keep');
  });

  it('räumt behaltene Fahrten später weg, auch wenn es Wahoo hier nicht mehr gibt', () => {
    const { el, button, click } = open(
      state({ available: false, connected: false, rides: 3, history: null }),
    );
    expect(button('Mit Wahoo verbinden')).toBeUndefined();
    expect(el.textContent).toContain('3 Fahrten von Wahoo sind noch hier');
    click('Fahrten von Wahoo löschen');
    click('Endgültig löschen');
    http.expectOne((r) => r.method === 'DELETE' && r.params.get('rides') === 'delete');
  });

  it('sagt, dass die Verbindung abgelaufen ist, statt alte Fahrten anzubieten', () => {
    const { el, button } = open(state({ needs_reconnect: true, rides: 5 }));
    expect(el.textContent).toContain('Die Verbindung ist abgelaufen');
    expect(button('Neu verbinden')!.classList).toContain('primary');
    expect(button('Alte Fahrten holen')).toBeUndefined();
  });

  it('zeigt einen Ausfall nicht als „nicht verbunden“', () => {
    const fixture = TestBed.createComponent(Page);
    fixture.detectChanges();
    http.expectOne(URL).flush(null, { status: 500, statusText: 'x' });
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('ließ sich nicht laden');
    expect(el.textContent).not.toContain('Mit Wahoo verbinden');
  });
});
