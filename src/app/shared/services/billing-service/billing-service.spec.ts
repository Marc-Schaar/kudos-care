import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { errorInterceptor } from '../../../core/interceptors/error-interceptor/error-interceptor';
import { NotificationService } from '../notification-service/notification-service';
import { BillingService, BillingStatus } from './billing-service';

const STATUS: BillingStatus = {
  pro: false,
  enforced: true,
  entitlement: null,
  checkout: {
    environment: 'sandbox',
    client_token: '',
    prices: { monthly: '', yearly: '' },
    available: false,
  },
  profile_id: 7,
};

describe('BillingService', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  it('keeps the loaded status', () => {
    const billing = TestBed.inject(BillingService);
    billing.load().subscribe();
    http.expectOne((r) => r.url.endsWith('/billing/status/')).flush(STATUS);
    expect(billing.status()?.profile_id).toBe(7);
  });

  it('refuses to open a checkout that is not configured', async () => {
    const billing = TestBed.inject(BillingService);
    billing.status.set(STATUS);
    await expect(billing.openCheckout('yearly')).rejects.toThrow('checkout_unavailable');
  });

  it('turns pro_required into a hint instead of an error', () => {
    const notifications = TestBed.inject(NotificationService);
    TestBed.inject(HttpClient)
      .get('/api/x')
      .subscribe({ error: () => undefined });
    http
      .expectOne('/api/x')
      .flush(
        { error: 'Das gehört zu Kudos Pro.', code: 'pro_required' },
        { status: 403, statusText: 'Forbidden' },
      );
    expect(notifications.notification()?.type).toBe('info');
    expect(notifications.notification()?.message).toContain('Kudos Pro');
  });
});
