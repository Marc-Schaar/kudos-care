import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CurrentUser, StravaService } from '../../../shared/services/strava-service/strava-service';
import { SettingsStore } from '../../app-radcomputer/core/settings-store';
import { RiderPage } from './rider-page';

describe('RiderPage', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  async function open() {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    TestBed.inject(StravaService).user.set({ rider_weight_kg: 74.5 } as CurrentUser);
    const fixture = TestBed.createComponent(RiderPage);
    TestBed.inject(HttpTestingController)
      .expectOne((r) => r.url.endsWith('/radcomputer/settings/'))
      .flush({ stored: true, ftp: 250, aero_positions: [] });
    await fixture.whenStable();
    fixture.detectChanges();
    const store = TestBed.inject(SettingsStore);
    return { page: fixture.componentInstance, store, el: fixture.nativeElement as HTMLElement };
  }

  const change = (value: string) => {
    const target = document.createElement('input');
    target.type = 'number';
    target.value = value;
    return { target } as unknown as Event;
  };

  it('zeigt Gewicht und FTP und hält die FTP in ihren Grenzen', async () => {
    const { page, store, el } = await open();
    expect(el.textContent).toContain('74,5 kg');
    expect(el.querySelector<HTMLInputElement>('input[type=number]')!.value).toBe('250');
    page.setFtp(change('9000'));
    expect(store.value().ftp).toBe(600);
    page.setFtp(change(''));
    expect(store.value().ftp).toBe(600);
  });

  it('stellt die Grundposition nach vorn und lässt sie nicht abwählen', async () => {
    const { page, store, el } = await open();
    expect(el.querySelector<HTMLInputElement>('.use input')!.disabled).toBe(true);
    page.setBase('drops');
    page.togglePosition('aerobars');
    expect(store.value().aeroPositions.map((p) => p.key)).toEqual(['drops', 'hoods', 'aerobars']);
  });
});
