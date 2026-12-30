import { TestBed } from '@angular/core/testing';
import { formatTimes, litLamps, WearMeter } from './wear-meter';

describe('formatTimes', () => {
  it('rundet ab, damit knapp unter 2 nicht als 2× erscheint', () => {
    expect(formatTimes(1.96)).toBe('1,9×');
  });

  it('zeigt unter zehn eine Nachkommastelle, ganze Werte ohne', () => {
    expect(formatTimes(3.54)).toBe('3,5×');
    expect(formatTimes(7.08)).toBe('7×');
  });

  it('wird ab zehn ganzzahlig und deckelt bei 99+', () => {
    expect(formatTimes(10.24)).toBe('10×');
    expect(formatTimes(250)).toBe('99+×');
  });
});

describe('litLamps', () => {
  it('schaltet die Lampe an der Marke erst an, wenn auch die Ampel umspringt', () => {
    expect(litLamps(0.79)).toBe(15);
    expect(litLamps(0.8)).toBe(16);
    expect(litLamps(0.999)).toBe(19);
    expect(litLamps(1)).toBe(20);
  });

  it('gibt jedem gelaufenen Teil eine Lampe und füllt weit darüber nur die Skala', () => {
    expect(litLamps(0)).toBe(0);
    expect(litLamps(0.001)).toBe(1);
    expect(litLamps(8.6)).toBe(25);
  });
});

describe('WearMeter', () => {
  it('färbt jede Lampe nach ihrer Zone: grün bis 80 %, orange bis zur Grenze, dann rot', () => {
    const fixture = TestBed.createComponent(WearMeter);
    fixture.componentRef.setInput('ratio', 8.6);
    fixture.detectChanges();
    const count = (zone: string) => fixture.nativeElement.querySelectorAll('i.' + zone).length;
    expect([count('ok'), count('warn'), count('critical')]).toEqual([16, 4, 5]);
  });
});

describe('WearMeter mit weatherRatio', () => {
  function render(ratio: number, weatherRatio: number | null) {
    TestBed.configureTestingModule({ imports: [WearMeter] });
    const fixture = TestBed.createComponent(WearMeter);
    fixture.componentRef.setInput('ratio', ratio);
    fixture.componentRef.setInput('weatherRatio', weatherRatio);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('schraffiert den Wetteraufschlag hinter dem Tacho-Stand', () => {
    const el = render(0.4, 0.6);
    expect(el.querySelectorAll('i.ok').length).toBe(8);
    expect(el.querySelectorAll('i.surcharge').length).toBe(4);
    expect(el.querySelectorAll('i').length).toBe(25);
    expect(el.querySelector('.rule')?.getAttribute('aria-label')).toBe(
      '60 % der Lebensdauer verbraucht, davon 40 % laut Tacho',
    );
  });

  it('zeichnet ohne Wetterwert nur den Tacho-Stand', () => {
    const el = render(0.4, null);
    expect(el.querySelector('.surcharge')).toBeNull();
    expect(el.querySelector('.rule')?.getAttribute('aria-label')).toBe(
      '40 % der Lebensdauer verbraucht',
    );
  });
});
