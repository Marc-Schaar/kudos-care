import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { LAND_LAYERS, LAND_ROAD, LAND_W } from './landscape-lines';
import { LandingScene } from './landing-scene';

/** Anfang und Ende eines Umrisses aus einem `M` und relativen `l`-Schritten. */
function ends(line: string): { start: [number, number]; end: [number, number] } {
  const numbers = (line.match(/-?\d*\.?\d+/g) ?? []).map(Number);
  const start: [number, number] = [numbers[0], numbers[1]];
  const end: [number, number] = [0, 0];
  numbers.forEach((n, i) => (end[i % 2] += n));
  return { start, end };
}

describe('Landschaft', () => {
  // Die Ebenen laufen endlos durch: am Kachelstoß darf keine Stufe stehen.
  it('schließt jeden Umriss an die nächste Kachel an', () => {
    const lines = [...LAND_LAYERS.map((layer) => layer.line), LAND_ROAD.line];
    for (const line of lines) {
      const { start, end } = ends(line);
      expect(start[0]).toBe(0);
      expect(end).toEqual([LAND_W, start[1]]);
    }
  });
});

describe('LandingScene', () => {
  const render = (skin: 'dark' | 'paper'): HTMLElement => {
    const fixture: ComponentFixture<LandingScene> = TestBed.createComponent(LandingScene);
    fixture.componentRef.setInput('skin', skin);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  beforeEach(() => TestBed.configureTestingModule({ imports: [LandingScene] }));

  it('zeichnet beide Hälften gleich, das Foto liegt nur in der dunklen', () => {
    const dark = render('dark');
    const paper = render('paper');
    const paths = (half: HTMLElement) =>
      Array.from(half.querySelectorAll('[data-drawn] path'), (path) => path.getAttribute('d'));
    expect(paths(paper).length).toBeGreaterThan(20);
    expect(paths(dark)).toEqual(paths(paper));
    expect(dark.querySelectorAll('[data-photo-layer]')).toHaveLength(2);
    expect(dark.querySelectorAll('canvas[data-photo]')).toHaveLength(1);
    expect(paper.querySelectorAll('[data-photo-layer], canvas')).toHaveLength(0);
  });

  it('legt jede Fotoebene genau auf ihre Zeichnung', () => {
    const dark = render('dark');
    const place = (el: Element | null) => {
      const { style } = el as HTMLElement;
      return [style.getPropertyValue('--top'), style.getPropertyValue('--bottom')];
    };
    for (const { name } of LAND_LAYERS) {
      const drawn = place(dark.querySelector(`[data-drawn] [data-land="${name}"]`));
      const photo = place(dark.querySelector(`[data-photo-layer] [data-land="${name}"]`));
      expect(drawn[0]).not.toBe('');
      expect(photo).toEqual(drawn);
    }
  });
});
