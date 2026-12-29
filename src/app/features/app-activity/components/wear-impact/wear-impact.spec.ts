import { LOCALE_ID } from '@angular/core';
import { registerLocaleData } from '@angular/common';
import localeDe from '@angular/common/locales/de';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { lifeInRides, WearImpact } from './wear-impact';
import { WearImpactBreakdown } from '../../models/wear-impact';

const breakdown: WearImpactBreakdown = {
  distance_km: 48.2,
  conditions: { precipitation: 1.2, temperature: 9, wind_speed: 14 },
  component_count: 3,
  categories: [
    {
      category: 'brakes',
      category_display: 'Bremsen',
      multiplier: 1.31,
      extra_pct: 31,
      extra_km: 14.9,
      dominant_driver: 'rain',
      dominant_driver_display: 'Regen',
      components: [
        {
          id: 1,
          name: 'Bremsbeläge vorne',
          brand: '',
          model_name: '',
          effective_km: 63.1,
          extra_km: 14.9,
          warn_km: 3000,
          share_of_life_pct: 2.1,
        },
      ],
    },
    {
      category: 'frame',
      category_display: 'Rahmen & Lager',
      multiplier: 1,
      extra_pct: 0,
      extra_km: 0,
      dominant_driver: null,
      dominant_driver_display: null,
      components: [
        {
          id: 2,
          name: 'Steuersatz',
          brand: '',
          model_name: '',
          effective_km: 48.2,
          extra_km: 0,
          warn_km: null,
          share_of_life_pct: null,
        },
      ],
    },
  ],
};

// Wie in app.config.ts: ohne deutsches Locale schriebe DecimalPipe „63.1".
registerLocaleData(localeDe);

describe('WearImpact', () => {
  let fixture: ComponentFixture<WearImpact>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [WearImpact],
      providers: [{ provide: LOCALE_ID, useValue: 'de' }],
    }).compileComponents();
    fixture = TestBed.createComponent(WearImpact);
    fixture.componentRef.setInput('breakdown', breakdown);
    await fixture.whenStable();
  });

  const shown = () => (fixture.nativeElement.textContent as string).replace(/\s+/g, ' ');

  it('nennt im Satz den teuersten Bereich, nicht die Summe über alle Teile', () => {
    expect(shown()).toContain('Durch Regen zählt diese Fahrt für den Bereich Bremsen wie 63,1 km.');
  });

  it('spricht von nasser Straße, wenn es während der Fahrt kaum geregnet hat', async () => {
    fixture.componentRef.setInput('breakdown', {
      ...breakdown,
      conditions: { precipitation: 0.05, temperature: 9, wind_speed: 14 },
    });
    await fixture.whenStable();
    expect(shown()).toContain('Durch die nasse Straße zählt');
  });

  it('zeigt die drei Teile mit dem größten Anteil, ohne die ohne Lebensdauer', async () => {
    const part = breakdown.categories[0].components[0];
    fixture.componentRef.setInput('breakdown', {
      ...breakdown,
      categories: [
        {
          ...breakdown.categories[0],
          components: [1, 4, 2, 3].map((pct) => ({
            ...part,
            id: pct,
            name: `Teil ${pct}`,
            share_of_life_pct: pct,
          })),
        },
        breakdown.categories[1],
      ],
    });
    await fixture.whenStable();
    expect(fixture.componentInstance.topParts().map((p) => p.name)).toEqual([
      'Teil 4',
      'Teil 3',
      'Teil 2',
    ]);
    expect(shown()).not.toContain('Steuersatz');
  });

  it('zeigt mit „areas“ jeden Bereich', async () => {
    fixture.componentRef.setInput('view', 'areas');
    await fixture.whenStable();
    expect(shown()).toContain('Steuersatz');
    expect(shown()).toContain('+31 % Regen');
  });

  it('setzt „gefahren" für alle Bereiche an dieselbe Stelle', () => {
    expect(fixture.componentInstance.baseWidth()).toBeCloseTo(100 / 1.31);
  });

  it('zeichnet ohne Aufschlag keinen Überstand', () => {
    const row = fixture.componentInstance.rows().find((r) => r.key === 'frame')!;
    expect(row.extraWidth).toBe(0);
  });
});

describe('lifeInRides', () => {
  it('dreht den Anteil an der Lebensdauer in Fahrten um', () => {
    expect(lifeInRides(2.5)).toBe('hält etwa 40 Fahrten wie diese');
  });

  it('rundet große Zahlen auf Fünfer, kleine nicht', () => {
    expect(lifeInRides(2.1)).toBe('hält etwa 50 Fahrten wie diese');
    expect(lifeInRides(12)).toBe('hält etwa 8 Fahrten wie diese');
  });

  it('deckelt sehr kleine und sehr große Anteile', () => {
    expect(lifeInRides(0.05)).toBe('hält über 1.000 Fahrten wie diese');
    expect(lifeInRides(120)).toBe('diese Fahrt allein war länger als seine Lebensdauer');
  });
});

describe('WearImpact ohne Aufschlag', () => {
  function text(conditions: WearImpactBreakdown['conditions'], indoor = false): string {
    TestBed.configureTestingModule({
      imports: [WearImpact],
      providers: [{ provide: LOCALE_ID, useValue: 'de' }],
    });
    const fixture = TestBed.createComponent(WearImpact);
    fixture.componentRef.setInput('breakdown', {
      ...breakdown,
      conditions,
      categories: [breakdown.categories[1]],
    });
    fixture.componentRef.setInput('indoor', indoor);
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).textContent!;
  }
  const none = { precipitation: null, temperature: null, wind_speed: null };

  it('verneint den Aufschlag nur, wenn das Wetter bekannt ist', () => {
    expect(text({ precipitation: 0, temperature: 18, wind_speed: 5 })).toContain(
      'nichts zusätzlich gekostet',
    );
  });

  it('sagt ohne Wetterdaten, dass sie fehlen', () => {
    const shown = text(none);
    expect(shown).toContain('fehlt das Wetter');
    expect(shown).not.toContain('kein Aufschlag');
    expect(shown).not.toContain('nichts zusätzlich');
  });

  it('vermisst auf der Rolle kein Wetter', () => {
    expect(text(none, true)).toContain('Auf der Rolle');
  });
});
