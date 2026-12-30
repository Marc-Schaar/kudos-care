import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../../environments/environment';
import { Login } from './login';

const api = environment.apiUrl;

describe('Login', () => {
  let http: HttpTestingController;
  afterEach(() => http.match(() => true));

  function open(data: Record<string, unknown> = {}) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { snapshot: { data } } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(Login);
    fixture.detectChanges();
    http.expectOne(`${api}/strava/me/`).flush(null, { status: 401, statusText: 'Unauthorized' });
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    return {
      fixture,
      page,
      text: () => {
        fixture.detectChanges();
        return page.textContent!.replace(/\s+/g, ' ');
      },
    };
  }

  it('zeigt beim Anmelden das Passwort und führt Neue zu „Konto anlegen“', () => {
    const { page, text } = open();
    expect(text()).toContain('Passwort');
    const links = [...page.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(links).toContain('/app/login/neu');
  });

  it('führt mit einem echten Link zurück zur Landing-Page', () => {
    const { page } = open();
    const link = [...page.querySelectorAll('a')].find((a) => a.textContent!.includes('Was ist'))!;
    expect(link.getAttribute('href')).toBe('/');
    const click = new MouseEvent('click', { cancelable: true, ctrlKey: true });
    link.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(false);
  });

  it('fragt beim Konto anlegen nur nach der Adresse', () => {
    const { page, text } = open({ register: true });
    expect(page.querySelector('h1')!.textContent).toContain('Konto anlegen');
    expect(page.querySelectorAll('input')).toHaveLength(1);
    expect(text()).toContain('Link schicken');
    expect(text()).toContain('Ich habe schon ein Konto');
    expect(text()).not.toContain('Mit Passwort anmelden');
    expect(page.querySelector('.strava-btn img')).not.toBeNull();
  });

  it('fragt vor dem ersten Rad nicht nach dem Wetter', () => {
    const { fixture, page, text } = open({ register: true });
    expect(page.querySelector('input[type=checkbox]')).toBeNull();
    fixture.componentInstance.email = ' neu@example.org ';
    fixture.componentInstance.sendLink();
    const request = http.expectOne(`${api}/auth/email-link/`);
    expect(request.request.body).toEqual({ email: 'neu@example.org', purpose: 'login' });
    request.flush({ status: 'sent' });
    expect(text()).toContain('neu@example.org');
    clearInterval(fixture.componentInstance['cooldownTimer']!);
  });
});
