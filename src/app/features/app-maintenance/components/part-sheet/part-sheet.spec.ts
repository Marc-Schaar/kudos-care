import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { LOCALE_ID } from '@angular/core';
import { registerLocaleData } from '@angular/common';
import localeDe from '@angular/common/locales/de';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  AssembliesResponse,
  BikeComponent,
  ComponentSlot,
  WearBasis,
} from '../../models/maintenance.models';
import { PartSheet } from './part-sheet';

registerLocaleData(localeDe);

describe('PartSheet: Wetteraufschlag', () => {
  // jsdom kennt <dialog> nicht vollständig.
  beforeAll(() => {
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.open = true;
    };
  });

  function render(basis: Partial<WearBasis>) {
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
      warn_status_overall: 'ok',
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
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return { el, text: el.textContent!.replace(/\s+/g, ' ') };
  }

  // Regressionstest: neben „noch 397 km“ stand nur der Aufschlag seit Einbau (962 km), der
  // schraffierte Anteil fehlte. Es sah aus, als zählte das Wetter gar nicht mit.
  it('nennt nach einer Prüfung den Aufschlag seit der Prüfung und trennt ihn vom gesamten', () => {
    const { el, text } = render({});
    expect(text).toContain('noch 397 km');
    expect(text).toContain('603 von 1.000 km mit Wetter seit der Prüfung');
    expect(text).toContain('Tacho 395 km, Wetter +208 km');
    expect(text).toContain('Wetter zählt insgesamt wie 962 km zusätzlich.');
    expect(el.querySelector('.surcharge')).not.toBeNull();
  });

  it('kommt ohne Prüfung mit einer Wetterzahl aus', () => {
    const { text } = render({ used: 9052.2, limit: 10000, tacho: 8090.6, since_check: false });
    expect(text).toContain('Wetter zählt wie 962 km zusätzlich.');
    expect(text).not.toContain('Tacho');
  });
});
