import {
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { PicturePhoto, drawPicture } from '../../drawing/draw-picture';
import { PictureImages, loadPictureImages } from '../../drawing/images';
import { loadFaces } from '../../drawing/type';
import { FORMATS, Format, Motif, RidePicture } from '../../models/ride-picture';

/**
 * Das Bild der Fahrt in voller Größe, angezeigt so breit, wie Platz ist. Was hier zu sehen ist, ist
 * genau das, was geteilt wird.
 */
@Component({
  selector: 'app-picture-canvas',
  template: `
    <canvas
      #canvas
      role="img"
      [class.ready]="ready()"
      [style.aspect-ratio]="ratio()"
      [attr.aria-label]="label()"
    ></canvas>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }

    canvas {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: contain;
      background: #0b0d10;
      border-radius: inherit;
    }
  `,
})
export class PictureCanvas {
  readonly picture = input.required<RidePicture>();
  readonly motif = input.required<Motif>();
  readonly format = input<Format>('post');
  readonly photo = input<PicturePhoto | null>(null);
  readonly drawn = output<HTMLCanvasElement>();

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly images = signal<PictureImages | null>(null);
  protected readonly ready = signal(false);

  protected readonly ratio = computed(() => {
    const { width, height } = FORMATS[this.format()];
    return `${width} / ${height}`;
  });

  protected readonly label = computed(() => {
    const { title, date, weather, figures } = this.picture();
    const numbers = figures.map(({ value, unit }) => `${value} ${unit}`).join(', ');
    return [$localize`Bild der Fahrt`, title, date, numbers, weather].filter(Boolean).join('. ');
  });

  /** Welche Fotos das Bild braucht. Als Text, damit ein neuer Titel nicht alles neu lädt. */
  private readonly needs = computed(() => {
    const { type, brakes } = this.picture().bike;
    return JSON.stringify({ bike: { type, brakes }, indoor: this.motif() === 'room' });
  });

  private frame = 0;

  constructor() {
    effect((onCleanup) => {
      const { bike, indoor } = JSON.parse(this.needs());
      let current = true;
      onCleanup(() => (current = false));
      void Promise.all([loadPictureImages(bike, indoor), loadFaces()]).then(([images]) => {
        if (current) this.images.set(images);
      });
    });

    effect(() => {
      const images = this.images();
      const args = [this.picture(), this.motif(), this.format()] as const;
      const photo = this.photo();
      if (!images) return;
      cancelAnimationFrame(this.frame);
      this.frame = requestAnimationFrame(() => {
        const canvas = this.canvas().nativeElement;
        drawPicture(canvas, ...args, images, photo);
        this.ready.set(true);
        this.drawn.emit(canvas);
      });
    });
    inject(DestroyRef).onDestroy(() => cancelAnimationFrame(this.frame));
  }
}
