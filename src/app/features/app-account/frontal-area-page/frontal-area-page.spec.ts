import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NotificationService } from '../../../shared/services/notification-service/notification-service';
import { FrontalAreaPage } from './frontal-area-page';
import { Shot } from './frontal-area';
import { FrontalAreaStore } from './frontal-area-store';

const KEY = 'kudos.frontal-area.v1';
let next = 0;
const shot = (position: string, areaM2: number): Shot => ({
  id: String(++next),
  position,
  areaM2,
  outline: 'data:,',
  takenAt: next,
});

describe('FrontalAreaPage', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  async function open(shots: Shot[]) {
    localStorage.setItem(KEY, JSON.stringify(shots));
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    const fixture = TestBed.createComponent(FrontalAreaPage);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return { fixture, el, text: () => el.textContent!.replace(/\s+/g, ' ') };
  }

  it('lädt ohne Messung zum ersten Foto ein und vergleicht nichts', async () => {
    const { el, text } = await open([]);
    expect(text()).toContain('Noch nichts gemessen');
    expect(el.querySelector('app-silhouette-overlay')).toBeNull();
  });

  it('vergleicht die erste mit der letzten Position und nennt die Watt', async () => {
    const { text } = await open([
      ...[0.4, 0.4, 0.4].map((a) => shot('Bremsgriffe', a)),
      ...[0.36, 0.36, 0.36].map((a) => shot('Aufleger', a)),
    ]);
    expect(text()).toContain('−10,0 %');
    expect(text()).toContain('Aufleger ist kleiner als Bremsgriffe');
    expect(text()).toContain('Etwa 26 W weniger bei 40 km/h');
  });

  it('nennt einen kleinen Unterschied zu knapp', async () => {
    const { text } = await open([shot('Bremsgriffe', 0.4), shot('Aufleger', 0.39)]);
    expect(text()).toContain('Zu knapp');
    expect(text()).not.toContain('ist kleiner als');
  });

  it('tauscht die Seiten, wenn man dieselbe Position wählt', async () => {
    const { fixture, el, text } = await open([shot('A', 0.4), shot('B', 0.3)]);
    const base = el.querySelector('select')!;
    base.value = 'B';
    base.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(text()).toContain('A ist größer als B');
  });

  it('löscht eine Messung und holt sie mit „Rückgängig“ zurück', async () => {
    const { fixture, el } = await open([shot('A', 0.4)]);
    const store = TestBed.inject(FrontalAreaStore);
    el.querySelector<HTMLButtonElement>('.group-row button')!.click();
    fixture.detectChanges();
    expect(store.shots()).toEqual([]);
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual([]);
    TestBed.inject(NotificationService).notification()!.action!.run();
    expect(store.shots().length).toBe(1);
  });
});
