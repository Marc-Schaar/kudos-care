import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { StravaService } from '../../../shared/services/strava-service/strava-service';
import { Wind } from '../core/wind';
import { SaveAccount } from './save-account';

describe('Fahrt behalten', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(StravaService).signedOut.set(true);
  });
  afterEach(() => localStorage.clear());

  function open() {
    const fixture = TestBed.createComponent(SaveAccount);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const settle = async () => {
      await fixture.whenStable();
      fixture.detectChanges();
    };
    const type = (selector: string, value: string) => {
      const field = el.querySelector<HTMLInputElement>(selector)!;
      field.value = value;
      field.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    const submit = () =>
      el.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    return { el, settle, type, submit, text: () => el.textContent!.replace(/\s+/g, ' ') };
  }

  it('meldet mit dem Code an, ohne die Seite zu verlassen', async () => {
    TestBed.inject(Wind).agreeAsGuest();
    const page = open();
    page.type('#acc-email', 'rad@example.com');
    page.submit();
    const mail = http.expectOne((r) => r.url.endsWith('/auth/email-link/'));
    expect(mail.request.body).toEqual({
      email: 'rad@example.com',
      purpose: 'login',
      weather_consent: true,
    });
    mail.flush({ status: 'sent', request: 'req-1' });
    await page.settle();

    // Mit Leerzeichen abgetippt wie in der Mail; die sechste Ziffer schickt ab.
    page.type('#acc-code', '482 91');
    http.expectNone((r) => r.url.endsWith('/auth/email-code/'));
    page.type('#acc-code', '482 913');
    const code = http.expectOne((r) => r.url.endsWith('/auth/email-code/'));
    expect(code.request.body).toEqual({ request: 'req-1', code: '482913' });
    code.flush({ status: 'success', purpose: 'verify', new_account: true, has_password: false });
    http.expectOne((r) => r.url.endsWith('/strava/me/')).flush({ email: 'rad@example.com' });
    await page.settle();
    expect(TestBed.inject(StravaService).signedOut()).toBe(false);
  });

  it('sagt, wenn der Code nicht stimmt, und leert das Feld', async () => {
    const page = open();
    page.type('#acc-email', 'rad@example.com');
    page.submit();
    http
      .expectOne((r) => r.url.endsWith('/auth/email-link/'))
      .flush({ status: 'sent', request: 'req-1' });
    await page.settle();
    page.type('#acc-code', '000000');
    http
      .expectOne((r) => r.url.endsWith('/auth/email-code/'))
      .flush(
        { error: 'Der Code stimmt nicht oder ist abgelaufen.', code: 'code_invalid' },
        { status: 400, statusText: 'Bad Request' },
      );
    await page.settle();
    expect(page.text()).toContain('Der Code stimmt nicht');
    expect(page.el.querySelector<HTMLInputElement>('#acc-code')!.value).toBe('');
  });

  it('schickt ohne gültige Adresse nichts', async () => {
    const page = open();
    page.type('#acc-email', 'rad@');
    page.submit();
    await page.settle();
    http.expectNone((r) => r.url.endsWith('/auth/email-link/'));
    expect(page.text()).toContain('Bitte gib deine E-Mail-Adresse ein');
  });
});
