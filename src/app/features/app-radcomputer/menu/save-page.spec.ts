import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RideOutbox } from '../../../shared/services/ride-outbox/ride-outbox';
import {
  CurrentUser,
  RideCreated,
  StravaService,
} from '../../../shared/services/strava-service/strava-service';
import { LiveShare } from '../core/live-share';
import { RideRecorder } from '../core/ride-recorder';
import { RideSync, SaveResult } from '../core/ride-sync';
import { KudosBike, Strava } from '../core/strava';
import { SavePage } from './save-page';

const bike = (id: number, name: string, bike_type = 'road') =>
  ({ id, name, bike_type, retired: false }) as KudosBike;

describe('Fahrt speichern', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ now: new Date(2027, 4, 10, 18, 0) });
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  const created = {
    id: 5,
    name: 'Abendfahrt',
    created: true,
    strava_id: null,
    strava_upload: { status: 'off' },
  } as RideCreated;

  async function open(bikes: KudosBike[], result: SaveResult = { kind: 'saved', ride: created }) {
    vi.spyOn(TestBed.inject(Strava), 'bikes').mockResolvedValue(bikes);
    const save = vi.spyOn(TestBed.inject(RideSync), 'save').mockResolvedValue(result);
    const ride = TestBed.inject(RideRecorder);
    ride.start();
    await vi.advanceTimersByTimeAsync(5000);
    ride.toggle();
    const fixture = TestBed.createComponent(SavePage);
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const submit = async () => {
      el.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
      await vi.advanceTimersByTimeAsync(0);
      fixture.detectChanges();
    };
    return { fixture, el, save, submit, text: () => el.textContent!.replace(/\s+/g, ' ') };
  }

  it('braucht im Normalfall keine Eingabe', async () => {
    const page = await open([bike(7, 'Grizl', 'gravel')]);
    expect(page.el.querySelector('.sum-line')!.textContent).toBe('Grizl · Gravel');
    expect(page.el.querySelectorAll('input, select, textarea').length).toBe(0);

    await vi.advanceTimersByTimeAsync(1000);
    await page.submit();

    expect(page.save).toHaveBeenCalledOnce();
    expect(page.save.mock.calls[0][1]).toMatchObject({ bikeId: 7, sportType: 'GravelRide' });
    expect(page.text()).toContain('In Kudos Care gespeichert');
  });

  it('klappt den Rest hinter „Ändern“ auf und übernimmt ihn in die Zusammenfassung', async () => {
    const page = await open([bike(7, 'Grizl')]);
    const button = page.el.querySelector<HTMLButtonElement>('.summary button')!;
    expect(button.getAttribute('aria-expanded')).toBe('false');
    button.click();
    page.fixture.detectChanges();

    const name = page.el.querySelector<HTMLInputElement>('#up-name')!;
    name.value = 'Zur Eisdiele';
    name.dispatchEvent(new Event('input'));
    page.fixture.detectChanges();
    expect(page.el.querySelector('.sum-title')!.textContent).toBe('Zur Eisdiele');

    // „Fertig“ auf der Tastatur schließt nur die Tastatur.
    const enter = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });
    name.dispatchEvent(enter);
    expect(enter.defaultPrevented).toBe(true);
    expect(page.save).not.toHaveBeenCalled();
  });

  it('fragt von selbst nach dem Rad, wenn es keins kennt', async () => {
    const page = await open([bike(7, 'Grizl'), bike(8, 'Stadtrad')]);
    expect(page.text()).toContain('Mit welchem Rad?');
    const radios = [...page.el.querySelectorAll<HTMLInputElement>('input[type=radio]')];
    expect(radios.some((r) => r.checked)).toBe(false);

    radios[2].dispatchEvent(new Event('change'));
    page.fixture.detectChanges();

    // Die Frage bleibt stehen, damit man sich korrigieren kann.
    expect(page.text()).toContain('Mit welchem Rad?');
    expect(page.el.querySelector('.sum-line')!.textContent).toBe('Stadtrad');
  });

  it('nimmt das Rad von der Startseite', async () => {
    localStorage.setItem('radcomputer.lastBikeId', '8');
    const page = await open([bike(7, 'Grizl'), bike(8, 'Stadtrad')]);
    expect(page.text()).not.toContain('Mit welchem Rad?');
    expect(page.el.querySelector('.sum-line')!.textContent).toBe('Stadtrad');
  });

  it('speichert ohne Konto auf dem Handy und fragt erst danach nach einem', async () => {
    TestBed.inject(StravaService).signedOut.set(true);
    const page = await open([], { kind: 'kept', id: 'r1', why: 'guest' });
    expect(page.text()).not.toContain('E-Mail');
    await vi.advanceTimersByTimeAsync(1000);
    await page.submit();

    expect(page.text()).toContain('Auf diesem Handy gespeichert');
    expect(page.text()).toContain('Fahrt behalten');
    expect(page.el.querySelector('#acc-email')).not.toBeNull();

    // Angemeldet: die Ablage hat sie hochgeladen, die Seite zieht nach.
    TestBed.inject(RideOutbox).sent.set([{ id: 'r1', name: 'Abendfahrt', ride: created }]);
    page.fixture.detectChanges();
    expect(page.text()).toContain('In Kudos Care gespeichert');
    expect(page.el.querySelector('a[href$="/app/activity/5"]')).not.toBeNull();
  });

  it('sagt im Funkloch, dass die Fahrt von selbst nachkommt', async () => {
    const page = await open([bike(7, 'Grizl')], { kind: 'kept', id: 'r1', why: 'offline' });
    await vi.advanceTimersByTimeAsync(1000);
    await page.submit();
    expect(page.text()).toContain('Gerade kein Netz');
    expect(page.text()).not.toContain('Fahrt behalten');
  });

  /** Ein Konto, das sonst jede Fahrt von selbst zu Strava schickt. */
  function uploadsToStrava() {
    TestBed.inject(StravaService).user.set({
      strava_connected: true,
      auto_upload_to_strava: true,
      can_upload: true,
    } as CurrentUser);
  }

  it('schickt einen kurzen Versuch nicht von selbst zu Strava, nur auf Wunsch', async () => {
    uploadsToStrava();
    const page = await open([bike(7, 'Grizl')]);
    expect(page.text()).toContain('geht sie nicht von selbst zu Strava');
    expect(page.el.querySelector('.sum-line')!.textContent).not.toContain('Strava');

    page.el.querySelector<HTMLButtonElement>('.summary button')!.click();
    page.fixture.detectChanges();
    page.el.querySelector<HTMLButtonElement>('.toggle-row button')!.click();
    page.fixture.detectChanges();
    expect(page.text()).not.toContain('geht sie nicht von selbst zu Strava');

    await vi.advanceTimersByTimeAsync(1000);
    await page.submit();
    expect(page.save.mock.calls[0][1]).toMatchObject({ uploadToStrava: true });
  });

  it('schickt eine richtige Fahrt weiter von selbst zu Strava', async () => {
    uploadsToStrava();
    const page = await open([bike(7, 'Grizl')]);
    const stats = TestBed.inject(RideRecorder).stats;
    stats.update((s) => ({ ...s, movingMs: 1_800_000, distanceM: 12_000 }));
    page.fixture.detectChanges();
    expect(page.el.querySelector('.sum-line')!.textContent).toContain('auch zu Strava');

    await vi.advanceTimersByTimeAsync(1000);
    await page.submit();
    expect(page.save.mock.calls[0][1]).toMatchObject({ uploadToStrava: true });
  });

  it('lässt ohne Konto einen kurzen Versuch auch nach dem Anmelden nicht zu Strava', async () => {
    TestBed.inject(StravaService).signedOut.set(true);
    const page = await open([], { kind: 'kept', id: 'r1', why: 'guest' });
    await vi.advanceTimersByTimeAsync(1000);
    await page.submit();
    expect(page.save.mock.calls[0][1]).toMatchObject({ uploadToStrava: false });
  });

  it('schließt bei einem Doppeltipp auf „Stop“ nicht gleich ab', async () => {
    const page = await open([bike(7, 'Grizl')]);
    await page.submit();
    expect(page.save).not.toHaveBeenCalled();
  });

  it('hält nach dem Speichern das Bild der Fahrt bereit, auch wenn die Aufnahme schon leer ist', async () => {
    HTMLDialogElement.prototype.showModal = vi.fn();
    const page = await open([bike(7, 'Grizl', 'gravel')], {
      kind: 'kept',
      why: 'offline',
    } as never);
    await vi.advanceTimersByTimeAsync(1000);
    await page.submit();
    expect(TestBed.inject(RideRecorder).hasData()).toBe(false);
    expect(page.el.querySelector('.done-head app-picture-canvas')).not.toBeNull();

    page.el.querySelector<HTMLButtonElement>('.done-head .btn')!.click();
    page.fixture.detectChanges();

    expect(page.el.querySelector('rc-ride-picture dialog')).not.toBeNull();
    expect(page.text()).toContain('Bild der Fahrt');
  });

  it('beendet mit dem Speichern auch das Teilen des Standorts', async () => {
    const page = await open([bike(7, 'Grizl')]);
    const status: string[] = [];
    const ride = TestBed.inject(RideRecorder);
    // Erst das Ende melden, dann die Fahrt vergessen: danach wüsste niemand mehr, welche es war.
    const finish = vi
      .spyOn(TestBed.inject(LiveShare), 'finish')
      .mockImplementation(() => void status.push(ride.status()));
    await vi.advanceTimersByTimeAsync(1000);
    await page.submit();
    expect(finish).toHaveBeenCalledExactlyOnceWith('finished');
    expect(status).toEqual(['paused']);
  });
});
