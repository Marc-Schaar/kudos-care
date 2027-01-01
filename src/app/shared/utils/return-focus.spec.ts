import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { returnFocus } from './return-focus';

@Component({ selector: 'app-layer', template: '<input />' })
class Layer {
  constructor() {
    returnFocus();
  }
}

@Component({
  imports: [Layer],
  template: `
    <button type="button">Öffnen</button>
    @if (open()) {
      <app-layer />
    }
    <input class="next" />
  `,
})
class Page {
  readonly open = signal(false);
}

describe('Fokus nach dem Schließen', () => {
  function start() {
    const fixture = TestBed.createComponent(Page);
    document.body.append(fixture.nativeElement);
    const el = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    el.querySelector('button')!.focus();
    fixture.componentInstance.open.set(true);
    fixture.detectChanges();
    const input = el.querySelector<HTMLInputElement>('app-layer input')!;
    input.focus();
    return {
      el,
      close: () => {
        fixture.componentInstance.open.set(false);
        fixture.detectChanges();
      },
    };
  }

  afterEach(() => document.body.replaceChildren());

  it('geht zurück an den Knopf, der geöffnet hat', () => {
    const { el, close } = start();
    close();
    expect(document.activeElement).toBe(el.querySelector('button'));
  });

  it('bleibt, wo er ist, wenn schon etwas anderes dran ist', () => {
    const { el, close } = start();
    el.querySelector<HTMLInputElement>('.next')!.focus();
    close();
    expect(document.activeElement).toBe(el.querySelector('.next'));
  });
});
