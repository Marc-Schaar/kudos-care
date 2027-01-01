import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { NavigationService } from '../../../shared/services/navigation-service/navigation-service';
import { PendingTakeover, Takeover } from './takeover';

const BIKE: PendingTakeover = {
  token: 'abc',
  secret: 'geheim',
  title: 'Canyon Grizl CF',
  bike_type: 'gravel',
  brakes: { front: 'disc', rear: 'disc' },
  incomplete: false,
};

describe('Takeover', () => {
  let goTo: ReturnType<typeof vi.fn>;
  let remember: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const nav = TestBed.inject(NavigationService);
    goTo = vi.spyOn(nav, 'goTo').mockResolvedValue(true) as never;
    remember = vi.spyOn(nav, 'rememberReturnUrl') as never;
  });

  afterEach(() => vi.useRealTimers());

  it('schickt ohne Konto zum Anlegen und merkt sich den Rückweg', () => {
    TestBed.inject(Takeover).begin(BIKE);
    TestBed.inject(HttpTestingController)
      .expectOne((request) => request.url.endsWith('/strava/me/'))
      .flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(remember).toHaveBeenCalledWith('/app/rad-uebernehmen');
    expect(goTo).toHaveBeenCalledWith(['/app/login', 'neu']);
  });

  it('übersteht ein neues Fenster, denn der Link in der Mail öffnet eins', () => {
    TestBed.inject(Takeover).begin(BIKE);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    expect(TestBed.inject(Takeover).pending()).toMatchObject(BIKE);
  });

  it('vergisst ein Rad, das vor mehr als einem Tag übernommen werden sollte', () => {
    vi.useFakeTimers({ now: new Date('2027-01-01T10:00:00Z') });
    TestBed.inject(Takeover).begin(BIKE);
    vi.setSystemTime(new Date('2027-01-02T11:00:00Z'));
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    expect(TestBed.inject(Takeover).pending()).toBeNull();
  });
});
