import { TestBed } from '@angular/core/testing';
import { Stage } from './stage';
import { StageState } from './stage-state';

describe('Stage', () => {
  function render(scene: 'room' | 'road' | null) {
    const fixture = TestBed.createComponent(Stage);
    fixture.componentRef.setInput('scene', scene);
    fixture.detectChanges();
    return fixture;
  }

  it('meldet sich an und beim Verlassen wieder ab, auch wenn kurz zwei da sind', () => {
    const state = TestBed.inject(StageState);
    expect(state.present()).toBe(false);
    const old = render('room');
    const next = render('road');
    old.destroy();
    expect(state.present()).toBe(true);
    next.destroy();
    expect(state.present()).toBe(false);
  });

  it('ist immer dunkel und zeigt ohne Szene kein Bild', () => {
    const el = render(null).nativeElement as HTMLElement;
    expect(el.classList).toContain('g-dark');
    expect(el.querySelector('img, app-landscape')).toBeNull();
    expect(el.querySelector('.scene')!.getAttribute('aria-hidden')).toBe('true');
  });
});
