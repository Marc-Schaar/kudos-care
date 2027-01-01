import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { environment } from '../../../../../environments/environment';
import { OwnPass } from '../../models/pass.models';
import { sheetOf } from '../../utils/sheet.fixture';
import { SellerPage } from './seller-page';

const PASS: OwnPass = {
  title: 'Canyon Grizl CF',
  declared_km: null,
  frame_number: '',
  with_cellar: false,
  has_cellar: false,
  token: null,
  published_at: null,
  handover: null,
  handed_over_at: null,
  sheet: sheetOf(),
};

describe('SellerPage', () => {
  let fixture: ComponentFixture<SellerPage>;
  let http: HttpTestingController;

  async function open(pass: OwnPass): Promise<void> {
    TestBed.configureTestingModule({
      imports: [SellerPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ id: '4' }) } },
        },
      ],
    });
    fixture = TestBed.createComponent(SellerPage);
    http = TestBed.inject(HttpTestingController);
    http.expectOne((r) => r.url.endsWith('/bikes/4/pass/')).flush(pass);
    fixture.detectChanges();
    await fixture.whenStable();
  }

  const element = (): HTMLElement => fixture.nativeElement;
  const press = (label: string): void => {
    const button = [...element().querySelectorAll('button')].find(
      (entry) => entry.textContent?.trim() === label,
    );
    expect(button, label).toBeDefined();
    button!.click();
  };

  it('fragt erst nach Marke und Modell, bevor es einen Link gibt', async () => {
    await open({ ...PASS, title: '' });
    press('Link erstellen');
    fixture.detectChanges();
    http.expectNone((r) => r.url.endsWith('/pass/link/'));
    expect(element().textContent).toContain('Trag das zuerst ein');
  });

  it('speichert offene Angaben, bevor der Link entsteht', async () => {
    await open(PASS);
    const title = element().querySelector<HTMLInputElement>('input[name=title]')!;
    title.value = 'Canyon Grizl CF 7';
    title.dispatchEvent(new Event('input'));
    press('Link erstellen');
    const saved = { ...PASS, title: 'Canyon Grizl CF 7' };
    const patch = http.expectOne((r) => r.method === 'PATCH');
    expect(patch.request.body).toEqual({ title: 'Canyon Grizl CF 7' });
    patch.flush(saved);
    http.expectOne((r) => r.url.endsWith('/pass/link/')).flush({ ...saved, token: 'abc' });
    fixture.detectChanges();
    const link = element().querySelector<HTMLInputElement>('input[readonly]')!;
    expect(link.value).toBe(`${environment.redirectUrl}/pass/abc`);
  });

  it('hängt den Schlüssel nur an den Code für den Käufer, nicht an den Link zum Herzeigen', async () => {
    await open({
      ...PASS,
      token: 'abc',
      handover: { secret: 'geheim', until: '2027-01-08T10:00:00Z' },
    });
    expect(element().querySelector<HTMLInputElement>('input[readonly]')!.value).not.toContain('#');
    expect(element().querySelector('app-qr-code')).not.toBeNull();
    expect(element().textContent).toContain('bis 8. Januar 2027');
  });

  it('lässt nach der Übergabe nichts mehr ändern', async () => {
    await open({ ...PASS, handed_over_at: '2027-01-01T10:00:00Z' });
    expect(element().textContent).toContain('Übergeben am 1. Januar 2027');
    expect(element().querySelector('form')).toBeNull();
  });
});
