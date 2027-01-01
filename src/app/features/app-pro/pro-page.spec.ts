import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { IS_NATIVE_APP } from '../../core/native/native';
import { BillingService } from '../../shared/services/billing-service/billing-service';
import { StravaService } from '../../shared/services/strava-service/strava-service';
import { ProPage } from './pro-page';

function render(options: { available?: boolean; source?: string; native?: boolean } = {}) {
  const status = {
    entitlement: options.source ? { source: options.source, status: 'active' } : null,
    checkout: { available: options.available ?? false },
  };
  TestBed.configureTestingModule({
    imports: [ProPage],
    providers: [
      provideRouter([]),
      { provide: IS_NATIVE_APP, useValue: options.native ?? false },
      { provide: BillingService, useValue: { status: signal(status), load: () => of(status) } },
      { provide: StravaService, useValue: { user: signal(null) } },
    ],
  });
  const fixture = TestBed.createComponent(ProPage);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('ProPage', () => {
  it('shows prices but no buy button before sales open', () => {
    const el = render();
    expect(el.querySelector('.offer')?.textContent).toContain('24,99\u00a0€');
    expect(el.querySelector('.offer')?.textContent).toContain('Bis dahin ist alles frei');
    expect(el.querySelector('.plan button')).toBeNull();
  });

  it('offers both plans once checkout is available', () => {
    expect(render({ available: true }).querySelectorAll('.plan button').length).toBe(2);
  });

  it('hides web prices in the store app before sales open', () => {
    expect(render({ native: true }).textContent).not.toContain('24,99\u00a0€');
  });

  it('does not sell to someone who already subscribes', () => {
    const el = render({ available: true, source: 'web' });
    expect(el.querySelector('.offer')).toBeNull();
    expect(el.textContent).not.toContain('24,99\u00a0€');
  });
});
