import { Component } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { RegionSettings } from '../../../core/i18n/region-settings';
import { CurrentUser, StravaService } from '../../services/strava-service/strava-service';
import { UserMenu } from './user-menu';

@Component({ template: '' })
class Page {}

const USER = {
  firstname: 'Kim',
  email: 'kim@example.de',
  email_verified: true,
  needs_email: false,
  strava_connected: false,
  pro: true,
} as CurrentUser;

describe('UserMenu', () => {
  beforeAll(() => {
    HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
      this.open = false;
    };
  });

  async function menu(user: Partial<CurrentUser> = {}, url = '/app/dashboard') {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', component: Page }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    TestBed.inject(StravaService).user.set({ ...USER, ...user });
    await TestBed.inject(Router).navigateByUrl(url);
    const fixture = TestBed.createComponent(UserMenu);
    fixture.detectChanges();
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    return {
      el,
      fixture,
      button: el.querySelector<HTMLButtonElement>('.avatar-btn')!,
      dialog: el.querySelector('dialog')!,
      item: (label: string) =>
        [...el.querySelectorAll<HTMLElement>('.item')].find((i) => i.textContent!.includes(label))!,
    };
  }

  it('öffnet das Menü, statt zur Konto-Seite zu springen', async () => {
    const m = await menu();
    m.button.click();
    m.fixture.detectChanges();
    expect(m.dialog.open).toBe(true);
    expect(m.button.getAttribute('aria-expanded')).toBe('true');
    expect(TestBed.inject(Router).url).toBe('/app/dashboard');
  });

  it('führt zu jedem Thema und schließt dabei', async () => {
    const m = await menu();
    expect([...m.el.querySelectorAll('nav a')].map((a) => a.getAttribute('href'))).toEqual([
      '/app/konto',
      '/app/konto/fahrer',
      '/app/konto/radcomputer',
      '/app/konto/verbindungen',
      '/app/konto/daten',
      '/app/pro',
    ]);
    m.button.click();
    m.item('Verbindungen').click();
    await m.fixture.whenStable();
    expect(m.dialog.open).toBe(false);
    expect(document.documentElement.style.overflow).toBe('');
    expect(TestBed.inject(Router).url).toBe('/app/konto/verbindungen');
  });

  it('stellt die Sprache um, aber nicht auf die, die schon gilt', async () => {
    const m = await menu();
    const set = vi
      .spyOn(TestBed.inject(RegionSettings), 'setLanguage')
      .mockImplementation(() => undefined);
    const buttons = [...m.el.querySelectorAll<HTMLButtonElement>('.languages button')];
    expect(buttons.map((b) => [b.textContent!.trim(), b.getAttribute('aria-pressed')])).toEqual([
      ['Deutsch', 'true'],
      ['English', 'false'],
      ['Italiano', 'false'],
    ]);
    buttons[0].click();
    expect(set).not.toHaveBeenCalled();
    buttons[2].click();
    expect(set).toHaveBeenCalledWith('it');
  });

  it('markiert nur die offene Seite, nicht auch „Konto“ darüber', async () => {
    const m = await menu({}, '/app/konto/fahrer');
    m.fixture.detectChanges();
    expect([...m.el.querySelectorAll('[aria-current]')].map((a) => a.getAttribute('href'))).toEqual(
      ['/app/konto/fahrer'],
    );
  });

  it('sagt, was fehlt, am Avatar und an der Zeile', async () => {
    const m = await menu({ email_verified: false });
    expect(m.button.getAttribute('aria-label')).toContain('etwas ist zu erledigen');
    expect(m.item('Konto').textContent).toContain('bestätigen');
  });

  it('meldet ab', async () => {
    const m = await menu();
    m.button.click();
    m.item('Abmelden').click();
    // Erst das Gerät, dann das Konto: danach kommt hier keine Nachricht mehr an.
    await Promise.resolve();
    TestBed.inject(HttpTestingController).expectOne((r) => r.url.endsWith('/strava/logout/'));
  });
});
