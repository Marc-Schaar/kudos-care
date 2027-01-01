import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PendingTakeover, Takeover } from '../../services/takeover';
import { TakeoverPage } from './takeover-page';

const BIKE: PendingTakeover = {
  token: 'abc',
  secret: 'geheim',
  title: 'Canyon Grizl CF',
  bike_type: 'gravel',
  brakes: { front: 'disc', rear: 'disc' },
  incomplete: false,
};

describe('TakeoverPage', () => {
  let fixture: ComponentFixture<TakeoverPage>;
  const forget = vi.fn();

  function open(pending: PendingTakeover | null): void {
    forget.mockClear();
    TestBed.configureTestingModule({
      imports: [TakeoverPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Takeover, useValue: { pending: () => pending, forget } },
      ],
    });
    fixture = TestBed.createComponent(TakeoverPage);
    fixture.detectChanges();
  }

  const claim = () =>
    TestBed.inject(HttpTestingController).expectOne((r) => r.url.endsWith('/pass/abc/claim/'));
  const text = (): string => fixture.nativeElement.textContent;

  it('übernimmt das Rad beim Öffnen und rollt es erst danach herein', () => {
    open(BIKE);
    expect(fixture.nativeElement.querySelector('app-bike-art')).toBeNull();
    const request = claim();
    expect(request.request.body).toEqual({ secret: 'geheim' });
    request.flush({ bike_id: 7, name: 'Canyon Grizl CF' });
    fixture.detectChanges();
    expect(text()).toContain('Canyon Grizl CF gehört jetzt dir');
    expect(fixture.nativeElement.querySelector('app-bike-art')).not.toBeNull();
    expect(forget).toHaveBeenCalled();
  });

  it('schickt in die Werkstatt, wenn km vom Vorbesitzer fehlen', () => {
    open({ ...BIKE, incomplete: true });
    claim().flush({ bike_id: 7, name: 'Canyon Grizl CF' });
    fixture.detectChanges();
    const link: HTMLAnchorElement = fixture.nativeElement.querySelector('a.primary');
    expect(link.getAttribute('href')).toContain('/bikes/7/werkstatt');
  });

  it('zeigt das Nein des Servers und vergisst das Rad', () => {
    open(BIKE);
    claim().flush(
      { error: 'Dieses Rad wurde schon übernommen.', code: 'already_handed_over' },
      { status: 409, statusText: 'Conflict' },
    );
    fixture.detectChanges();
    expect(text()).toContain('Dieses Rad wurde schon übernommen.');
    expect(text()).not.toContain('Nochmal versuchen');
    expect(forget).toHaveBeenCalled();
  });

  it('behält das Rad, wenn nur die Verbindung fehlt', () => {
    open(BIKE);
    claim().error(new ProgressEvent('error'));
    fixture.detectChanges();
    expect(text()).toContain('Nochmal versuchen');
    expect(forget).not.toHaveBeenCalled();
  });

  it('sagt ohne vorgemerktes Rad, was zu tun ist', () => {
    open(null);
    expect(text()).toContain('Hier ist gerade nichts zu übernehmen');
  });
});
