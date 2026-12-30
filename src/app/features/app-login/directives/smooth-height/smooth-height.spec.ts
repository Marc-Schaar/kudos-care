import { Component, signal, Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SmoothHeight } from './smooth-height';

const template = `<div [appSmoothHeight]="place">
    <b>Kudos Care</b>
    @if (long()) {
      <form></form>
    } @else {
      <p></p>
    }
  </div>`;

@Component({
  imports: [SmoothHeight],
  template,
})
class Card {
  readonly long = signal(true);
  readonly place: number | '' = '';
}

@Component({ imports: [SmoothHeight], template })
class LeftCard extends Card {
  override readonly place = 0;
}
@Component({ imports: [SmoothHeight], template })
class RightCard extends Card {
  override readonly place = 1;
}

describe('SmoothHeight', () => {
  const animate = vi.fn();
  let still = false;
  let resized: () => void;
  const heights = (): unknown[] =>
    animate.mock.calls.map(([frames]) => frames.height).filter((height) => height);

  beforeEach(() => {
    still = false;
    // jsdom misst nichts: die Karte ist mit Formular 700 px hoch, ohne 400.
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.querySelector('form') ? 700 : 400;
    });
    Object.assign(HTMLElement.prototype, {
      animate: animate.mockImplementation(() => ({ cancel: () => undefined })),
    });
    vi.stubGlobal('matchMedia', () => ({ matches: still }));
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resized = callback;
        }
        observe = () => undefined;
        disconnect = () => undefined;
      },
    );
  });

  afterEach(() => {
    animate.mockReset();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    delete (HTMLElement.prototype as Partial<HTMLElement>).animate;
  });

  async function open(card: Type<Card> = Card) {
    const fixture = TestBed.createComponent(card);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture;
  }

  async function toShort(fixture: Awaited<ReturnType<typeof open>>) {
    fixture.componentInstance.long.set(false);
    fixture.detectChanges();
    await fixture.whenStable();
    resized();
  }

  it('bewegt sich beim ersten Erscheinen nicht, beim Wechsel des Inhalts schon', async () => {
    const fixture = await open();
    expect(animate).not.toHaveBeenCalled();
    await toShort(fixture);
    expect(heights()).toEqual([['700px', '400px']]);
  });

  it('übernimmt auf der nächsten Anmeldeseite die Höhe der vorigen Karte', async () => {
    const first = await open();
    await toShort(first);
    animate.mockClear();
    first.destroy();
    await open();
    expect(heights()).toEqual([['400px', '700px']]);
  });

  it('schiebt die alte Karte nach links, wenn die neue rechts daneben liegt, und umgekehrt', async () => {
    const old = await open(LeftCard);
    animate.mockClear();
    old.destroy();
    const next = await open(RightCard);
    const cards = (next.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(':scope > div');
    expect(cards).toHaveLength(2);
    expect(cards[0].inert).toBe(true);
    expect(animate.mock.calls.map(([frames]) => frames.translate)).toEqual([
      ['48px', '0px'],
      ['0px', '-48px'],
    ]);
    expect(heights()).toEqual([]);

    animate.mockClear();
    next.destroy();
    await open(LeftCard);
    expect(animate.mock.calls[0][0].translate).toEqual(['-48px', '0px']);
  });

  it('springt bei reduzierter Bewegung direkt', async () => {
    still = true;
    await toShort(await open());
    expect(animate).not.toHaveBeenCalled();
  });
});
