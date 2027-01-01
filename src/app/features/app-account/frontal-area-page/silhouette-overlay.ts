import { Component, ElementRef, effect, input, viewChild } from '@angular/core';

import { GRID } from './frontal-area';

type Rgb = readonly [number, number, number];

/**
 * Zwei Silhouetten übereinander, am Vorderrad ausgerichtet: was die neue Position wegnimmt
 * (schraffiert), was sie hinzufügt (voll) und was bleibt. Schraffur und Fläche unterscheiden sich
 * auch ohne Farbe.
 */
@Component({
  selector: 'app-silhouette-overlay',
  template: `
    <canvas
      #canvas
      role="img"
      [attr.width]="grid.width * 2"
      [attr.height]="grid.height * 2"
      [attr.aria-label]="label()"
    ></canvas>
    <p class="legend">
      <span i18n><i class="gone"></i>fällt weg</span>
      <span i18n><i class="added"></i>kommt dazu</span>
      <span i18n><i class="same"></i>bleibt</span>
    </p>
  `,
  styles: `
    canvas {
      display: block;
      width: auto;
      max-width: 100%;
      max-height: min(26rem, 55svh);
      margin: 0 auto;
    }
    .legend {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 0.25rem 1rem;
      margin: 0.75rem 0 0;
      font-size: var(--t-sm);
      color: var(--muted);
    }
    i {
      display: inline-block;
      width: 0.9rem;
      height: 0.9rem;
      margin-right: 0.4rem;
      vertical-align: -0.1rem;
    }
    .gone {
      background: repeating-linear-gradient(135deg, var(--ok) 0 2px, transparent 2px 4px);
      outline: 1px solid var(--ok);
      outline-offset: -1px;
    }
    .added {
      background: var(--critical);
    }
    .same {
      background: var(--border-strong);
    }
  `,
})
export class SilhouetteOverlay {
  readonly base = input.required<string>();
  readonly other = input.required<string>();
  readonly label = input.required<string>();

  protected readonly grid = GRID;
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private run = 0;

  constructor() {
    effect((onCleanup) => {
      const [base, other] = [this.base(), this.other()];
      const canvas = this.canvas().nativeElement;
      const redraw = () => void this.draw(canvas, base, other);
      redraw();
      // Die Farben kommen aus den Tokens und wechseln mit dem Farbmodus des Systems.
      const scheme = globalThis.matchMedia?.('(prefers-color-scheme: light)');
      scheme?.addEventListener('change', redraw);
      onCleanup(() => scheme?.removeEventListener('change', redraw));
    });
  }

  private async draw(target: HTMLCanvasElement, base: string, other: string): Promise<void> {
    const run = ++this.run;
    const ctx = target.getContext('2d');
    if (!ctx) return;
    try {
      const [a, b] = await Promise.all([this.pixels(base), this.pixels(other)]);
      if (run !== this.run) return;
      const [gone, added, same] = ['--ok', '--critical', '--border-strong'].map((token) =>
        this.color(target, token),
      );
      const image = ctx.createImageData(target.width, target.height);
      for (let y = 0; y < target.height; y++) {
        for (let x = 0; x < target.width; x++) {
          const i = ((y >> 1) * GRID.width + (x >> 1)) * 4 + 3;
          const inBase = a[i] > 127;
          const inOther = b[i] > 127;
          if (!inBase && !inOther) continue;
          const stripe = (x + y) % 6 < 3;
          const color = inBase && inOther ? same : inOther ? added : gone;
          const alpha = inBase && !inOther && !stripe ? 70 : 255;
          image.data.set([...color, alpha], (y * target.width + x) * 4);
        }
      }
      ctx.putImageData(image, 0, 0);
    } catch {
      // Ein beschädigter Umriss: ohne Bild stehen die Zahlen trotzdem da.
      if (run === this.run) ctx.clearRect(0, 0, target.width, target.height);
    }
  }

  private async pixels(url: string): Promise<Uint8ClampedArray> {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = GRID.width;
    canvas.height = GRID.height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(image, 0, 0);
    return ctx.getImageData(0, 0, GRID.width, GRID.height).data;
  }

  /** Token als RGB; über einen Bildpunkt, weil Tokens auch `color-mix()` sein können. */
  private color(host: HTMLElement, token: string): Rgb {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = getComputedStyle(host).getPropertyValue(token).trim();
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    return [r, g, b];
  }
}
