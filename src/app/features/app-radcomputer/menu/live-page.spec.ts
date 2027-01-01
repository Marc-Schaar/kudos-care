import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { StravaService } from '../../../shared/services/strava-service/strava-service';
import { SharedLink } from '../core/live-share';
import { LivePage } from './live-page';

const LINK: SharedLink = { token: 'abc', name: 'Jo', every_ride: false, watched_at: null };

describe('Standort teilen', () => {
  let fixture: ComponentFixture<LivePage>;
  let http: HttpTestingController;
  const sheet = vi.fn();
  const isLive = (r: { url: string }) => r.url.endsWith('/radcomputer/live/');

  beforeEach(() => {
    localStorage.clear();
    sheet.mockReset().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', { value: sheet, configurable: true });
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'share');
    localStorage.clear();
  });

  const el = (): HTMLElement => fixture.nativeElement;
  const text = (): string => el().textContent!.replace(/\s+/g, ' ');
  const button = (label: string): HTMLButtonElement =>
    [...el().querySelectorAll('button')].find((b) => b.textContent!.trim() === label)!;
  async function settle(): Promise<void> {
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function open(share: SharedLink | null | 'guest'): Promise<void> {
    TestBed.inject(StravaService).signedOut.set(share === 'guest');
    fixture = TestBed.createComponent(LivePage);
    fixture.detectChanges();
    if (share !== 'guest') {
      await Promise.resolve();
      http.expectOne((r) => isLive(r) && r.method === 'GET').flush({ share });
    }
    await settle();
  }

  it('erstellt den Link und öffnet gleich das Teilen-Blatt', async () => {
    await open(null);
    const name = el().querySelector<HTMLInputElement>('#live-name')!;
    name.value = 'Jo';
    name.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    button('Link verschicken').click();
    await Promise.resolve();

    const put = http.expectOne((r) => isLive(r) && r.method === 'PUT');
    expect(put.request.body).toEqual({ name: 'Jo', every_ride: false });
    put.flush({ share: LINK });
    await settle();

    expect(sheet.mock.calls[0][0].url).toMatch(/\/live\/abc$/);
    expect(text()).toContain('Bereit zum Teilen');
    expect(text()).toContain('Noch hat niemand den Link geöffnet.');
  });

  it('fragt nach dem Namen, bevor etwas geteilt wird', async () => {
    await open(null);
    button('Link verschicken').click();
    await settle();
    http.expectNone((r) => r.method === 'PUT');
    expect(el().querySelector('[role=alert]')!.textContent).toContain('Ohne Namen');
    expect(el().querySelector('#live-name')!.getAttribute('aria-describedby')).toBe(
      'live-name-error',
    );
  });

  it('beendet das Teilen mit einem Tipp', async () => {
    await open(LINK);
    button('Teilen beenden').click();
    await Promise.resolve();
    http.expectOne((r) => isLive(r) && r.method === 'DELETE').flush(null);
    await settle();
    expect(button('Link verschicken')).toBeDefined();
    expect(button('Teilen beenden')).toBeUndefined();
  });

  it('stellt den Schalter zurück, wenn der Server es nicht übernimmt', async () => {
    await open(LINK);
    const box = el().querySelector<HTMLInputElement>('input[type=checkbox]')!;
    box.checked = true;
    box.dispatchEvent(new Event('change'));
    await Promise.resolve();
    http.expectOne((r) => r.method === 'PUT').error(new ProgressEvent('error'));
    await settle();
    expect(box.checked).toBe(false);
    expect(text()).toContain('Der Link gilt für eine Fahrt');
  });

  it('erklärt Gästen, wozu das Konto gut ist, statt ein Formular zu zeigen', async () => {
    await open('guest');
    expect(text()).toContain('Ohne App und ohne Konto.');
    expect(button('Konto anlegen')).toBeDefined();
    expect(el().querySelector('form')).toBeNull();
  });
});
