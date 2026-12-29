import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { LOCALE_ID } from '@angular/core';
import { registerLocaleData } from '@angular/common';
import localeDe from '@angular/common/locales/de';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  AssembliesResponse,
  BikeAssembly,
  BikeComponent,
  ComponentSlot,
  MeasureKind,
  WarnStatus,
  WearBasis,
} from '../../models/maintenance.models';
import { NotificationService } from '../../../../shared/services/notification-service/notification-service';
import { CareActions } from '../../services/care-actions/care-actions';
import { PartSheet } from './part-sheet';

registerLocaleData(localeDe);

describe('PartSheet: Wetteraufschlag', () => {
  // jsdom kennt <dialog> nicht vollständig.
  beforeAll(() => {
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.open = true;
    };
  });

  function render(
    basis: Partial<WearBasis>,
    status: WarnStatus = 'ok',
    measureKind: MeasureKind = 'estimate',
    start: 'main' | 'check' = 'main',
  ) {
    TestBed.configureTestingModule({
      imports: [PartSheet],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: LOCALE_ID, useValue: 'de' },
      ],
    });
    const component = {
      id: 1,
      label: 'SwissStop Die Blauen',
      status: 'mounted',
      periods: [],
      wear_km: 8090.6,
      weather_wear_km: 9052.2,
      wear_days: 252,
      wear_ratio: 0.603,
      effective_warn_km: 10000,
      warn_status_overall: status,
      warn_status_km: 'ok',
      warn_status_weather_km: 'ok',
      wear_basis: {
        unit: 'km',
        used: 603.1,
        limit: 1000,
        weather: true,
        tacho: 394.5,
        since_check: true,
        ...basis,
      },
    } as unknown as BikeComponent;
    const slot = {
      id: 1,
      template: 13,
      display_name: 'Bremsbeläge Felge hinten',
      mounted_component: component,
      template_detail: { supports_condition_estimate: true, measure_kind: measureKind },
    } as unknown as ComponentSlot;
    const garage = {
      assemblies: [],
      parked_assemblies: [],
      retired_assemblies: [],
      ungrouped_slots: [slot],
      spare_components: [],
      available_groups: [],
    } as unknown as AssembliesResponse;
    const fixture = TestBed.createComponent(PartSheet);
    fixture.componentRef.setInput('component', component);
    fixture.componentRef.setInput('slot', slot);
    fixture.componentRef.setInput('garage', garage);
    fixture.componentRef.setInput('start', start);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return { fixture, el, text: el.textContent!.replace(/\s+/g, ' ') };
  }

  // Regressionstest: neben „noch 397 km“ stand nur der Aufschlag seit Einbau (962 km), der
  // schraffierte Anteil fehlte. Es sah aus, als zählte das Wetter gar nicht mit.
  it('nennt nach einer Prüfung den Aufschlag seit der Prüfung und trennt ihn vom gesamten', () => {
    const { el, text } = render({});
    expect(text).toContain('noch 397 km');
    expect(text).toContain('603 von 1.000 km mit Wetter seit der Prüfung');
    expect(text).toContain('395 km gefahren + 208 km Wetter');
    expect(text).toContain('Insgesamt durch Wetter dazu962 km');
    expect(el.querySelector('.surcharge')).not.toBeNull();
  });

  it('kommt ohne Prüfung mit einer Wetterzahl aus', () => {
    const { text } = render({ used: 9052.2, limit: 10000, tacho: 8090.6, since_check: false });
    expect(text).toContain('8.091 km gefahren + 961 km Wetter');
    expect(text).not.toContain('durch Wetter dazu');
  });

  // Vorher stand „1.303 km von 2.000 km“ neben „Überfällig“: der Tacho gegen die Lebensdauer.
  it('nennt zuerst die Zahl, die die Ampel bestimmt', () => {
    const { text } = render({ used: 2510, limit: 2000, tacho: 1303, since_check: false });
    expect(text).toContain('510 km drüber');
    expect(text).toContain('2.510 von 2.000 km mit Wetter');
    expect(text).toContain('1.303 km gefahren + 1.207 km Wetter');
    expect(text).not.toContain('von 10.000 km');
  });

  it('richtet die Hauptaktion nach dem Zustand; ist nichts zu tun, gibt es keine', () => {
    const primary = (status: WarnStatus) => {
      TestBed.resetTestingModule();
      return render({}, status).el.querySelector('.g-btn.primary')?.textContent!.trim();
    };
    expect(primary('critical')).toBe('Ersetzen');
    expect(primary('warn')).toBe('Prüfen');
    expect(primary('ok')).toBeUndefined();
  });

  it('heißt nach dem Teil, Marke und Zustand stehen darunter', () => {
    const { el } = render({});
    expect(el.querySelector('h2')!.textContent).toContain('Bremsbeläge Felge hinten');
    expect(el.querySelector('.head-row .g-sub')!.textContent).toBe(
      'SwissStop Die Blauen, montiert',
    );
  });

  it('öffnet mit start="check" gleich den Schritt, Abbrechen schließt das Blatt', () => {
    const { fixture, el } = render({}, 'warn', 'estimate', 'check');
    expect(el.textContent).toContain('Bremsbeläge Felge hinten prüfen');
    let closed = false;
    fixture.componentInstance.closed.subscribe(() => (closed = true));
    fixture.componentInstance.cancelCheck();
    expect(closed).toBe(true);
  });

  it('fragt beim Abnehmen nach dem Tag und schickt ihn mit', () => {
    const { fixture, el } = render({});
    const sheet = fixture.componentInstance;
    sheet.view.set('unmount');
    fixture.detectChanges();
    expect(el.textContent).toContain('Abgenommen am');
    sheet.actionDate.set('2026-11-02');
    sheet.submitDay();
    const http = TestBed.inject(HttpTestingController);
    const request = http.expectOne((r) => r.url.endsWith('/unmount/')).request;
    expect(request.body).toEqual({ on: '2026-11-02' });
  });

  it('meldet das Ersetzen mit „Rückgängig“ und gibt die Kopplungen mit zurück', () => {
    const { fixture } = render({});
    const wheel = { id: 5, linked_component_ids: [1] } as BikeAssembly;
    const garage = fixture.componentInstance.garage();
    fixture.componentRef.setInput('garage', { ...garage, parked_assemblies: [wheel] });
    fixture.componentInstance.onReplaced(9);

    const toasts = TestBed.inject(NotificationService);
    expect(toasts.notification()).toMatchObject({
      message: 'Bremsbeläge Felge hinten ersetzt.',
      action: { label: 'Rückgängig' },
    });
    let reloaded = false;
    TestBed.inject(CareActions).undone$.subscribe(() => (reloaded = true));
    toasts.runAction();
    const undo = TestBed.inject(HttpTestingController).expectOne((r) =>
      r.url.endsWith('/components/9/undo-replace/'),
    );
    expect(undo.request.body).toEqual({ old_id: 1, linked_assembly_ids: [5] });
    undo.flush({});
    expect(reloaded).toBe(true);
  });

  function submitCheck(kind: MeasureKind, fill: (sheet: PartSheet) => void) {
    const { fixture } = render({}, 'ok', kind);
    const sheet = fixture.componentInstance;
    sheet.view.set('check');
    fixture.detectChanges();
    fill(sheet);
    sheet.check();
    const http = TestBed.inject(HttpTestingController);
    const el = fixture.nativeElement as HTMLElement;
    return { el, body: http.expectOne((r) => r.url.endsWith('/check/')).request.body };
  }

  it('schickt den Messwert der Kettenlehre, auch „unter 0,5“', () => {
    const { el, body } = submitCheck('chain_wear', (s) => s.measureValue.set(0));
    expect(el.textContent).toContain('Kettenlehre zeigt');
    expect(body).toMatchObject({ measure_kind: 'chain_wear', measure_value: 0 });
    expect(body.condition_pct).toBeUndefined();
  });

  it('schickt sonst die gewählte Stufe und ohne Angabe gar keinen Zustand', () => {
    expect(submitCheck('estimate', (s) => s.conditionPct.set(40)).body).toMatchObject({
      measure_kind: 'estimate',
      condition_pct: 40,
    });
    TestBed.resetTestingModule();
    expect(submitCheck('estimate', () => undefined).body.measure_kind).toBeUndefined();
  });

  it('schlägt die eigene Lebensdauer vor und übernimmt sie am Teil', () => {
    const { fixture, el } = render({});
    const http = TestBed.inject(HttpTestingController);
    http
      .expectOne((r) => r.url.endsWith('/life-estimate/'))
      .flush({ suggested_warn_km: 12600, current_warn_km: 10000, check_count: 3 });
    fixture.detectChanges();
    expect(el.textContent!.replace(/\s+/g, ' ')).toContain('eher 12.600 km statt 10.000 km');
    fixture.componentInstance.adoptLife(12600);
    const patch = http.expectOne((r) => r.method === 'PATCH');
    expect(patch.request.body).toEqual({ custom_warn_km: 12600 });
  });
});
