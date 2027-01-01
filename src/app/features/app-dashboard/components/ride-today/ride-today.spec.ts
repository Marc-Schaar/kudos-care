import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DeviceNotices,
  NoticeStatus,
} from '../../../../shared/services/device-notices/device-notices';
import { RideOutlook } from './ride-window';
import { RideToday } from './ride-today';

const OUTLOOK: RideOutlook = {
  now: '2026-06-15T13:10',
  ride_hours: 2,
  ridden_today: false,
  last_chance: false,
  day: {
    date: '2026-06-15',
    level: 'good',
    window: {
      start: '2026-06-15T12:00',
      end: '2026-06-15T18:00',
      by_habit: false,
      reasons: [],
      temp_min: 12,
      temp_max: 18,
      rain_mm: 0,
      rain_probability: 0,
      wind_kmh: 5,
      gusts_kmh: 9,
      wind_deg: null,
      dark: false,
    },
    sunrise: null,
    sunset: null,
    hours: [],
  },
  better: null,
};

describe('RideToday', () => {
  const status = signal<NoticeStatus>('off');
  const enable = vi.fn(() => Promise.resolve(true));

  beforeEach(() => {
    status.set('off');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: DeviceNotices, useValue: { status, enable, busy: signal(false) } },
      ],
    });
  });

  afterEach(() => localStorage.removeItem('kudos.notices.declined'));

  const card = async (effect: string | null = null) => {
    const fixture = TestBed.createComponent(RideToday);
    fixture.componentRef.setInput('outlook', OUTLOOK);
    fixture.componentRef.setInput('effect', effect);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const press = async (label: string) => {
      const button = [...element.querySelectorAll('button')].find((b) =>
        b.textContent?.includes(label),
      );
      button?.click();
      await fixture.whenStable();
    };
    return { element, press };
  };

  it('zeigt Antwort, Folge fürs Rad und den Weg in den Radcomputer', async () => {
    const { element } = await card('Danach überfällig: Kette.');
    expect(element.textContent).toContain('Ja, jetzt bis 18');
    expect(element.textContent).toContain('Danach überfällig: Kette.');
    expect(element.querySelector('a')?.getAttribute('href')).toBe('/app/radcomputer');
  });

  it('bietet die Nachricht am Morgen an und nimmt ein Nein für immer', async () => {
    const first = await card();
    expect(first.element.textContent).toContain('Ja, morgens melden');
    await first.press('Nein danke');
    expect(first.element.textContent).not.toContain('Ja, morgens melden');
    const second = await card();
    expect(second.element.textContent).not.toContain('Ja, morgens melden');
  });

  it('schaltet sie mit einem Tipp ein', async () => {
    const { press } = await card();
    await press('Ja, morgens melden');
    expect(enable).toHaveBeenCalledOnce();
  });

  it('fragt nicht, wo es nicht geht oder schon an ist', async () => {
    for (const other of ['on', 'blocked', 'unsupported', 'needs-install'] as const) {
      status.set(other);
      expect((await card()).element.textContent).not.toContain('Ja, morgens melden');
    }
  });
});
