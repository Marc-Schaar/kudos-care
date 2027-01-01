import { blur } from './ridge';

/** So weit links und rechts zählt beim Ausgleichen der eigenen Hügel des Bilds, in Bildpunkten. */
const LEVEL_RADIUS = 70;
/** So breit ist eine Spalte, in der der Wald auf- und abgeschoben wird. */
const COLUMN = 2;

/**
 * Ein Waldrand aus einem Foto der Landing-Page, den man auf jede Linie legen kann: Spalte für Spalte
 * wird er dorthin geschoben, wo der Berg gerade ist. Die Bäume bleiben dabei stehen.
 */
export class Forest {
  /** Abstand der geglätteten Baumkante vom oberen Bildrand, je Spalte. */
  private readonly edge: number[];

  private constructor(private readonly image: HTMLCanvasElement) {
    this.edge = treeEdge(image);
  }

  static from(source: HTMLImageElement): Forest | null {
    const canvas = document.createElement('canvas');
    canvas.width = source.naturalWidth;
    canvas.height = source.naturalHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx || !canvas.width) return null;
    ctx.drawImage(source, 0, 0);
    return new Forest(canvas);
  }

  /**
   * Zeichnet den Wald mit der Baumkante auf `line` (Höhe je Bildspalte) bis `bottom`.
   * `scale` ist die Größe der Bäume, `from` die Stelle im Foto, an der es losgeht.
   */
  draw(
    ctx: CanvasRenderingContext2D,
    line: (x: number) => number,
    box: { width: number; bottom: number; scale: number; from?: number },
  ): void {
    const { width, height } = this.image;
    for (let x = 0; x < box.width; x += COLUMN) {
      const sx = Math.floor(((box.from ?? 0) + x / box.scale) % (width - COLUMN));
      const top = Math.round(line(x) - this.edge[sx] * box.scale);
      const tall = Math.round(height * box.scale);
      ctx.drawImage(this.image, sx, 0, COLUMN / box.scale, height, x, top, COLUMN, tall);
      // Unter dem Foto geht der Hang weiter, in der Farbe seiner letzten Zeile.
      const below = top + tall - 1;
      if (below < box.bottom) {
        ctx.drawImage(
          this.image,
          sx,
          height - 2,
          COLUMN / box.scale,
          1,
          x,
          below,
          COLUMN,
          box.bottom - below,
        );
      }
    }
  }
}

function treeEdge(image: HTMLCanvasElement): number[] {
  const ctx = image.getContext('2d', { willReadFrequently: true });
  if (!ctx) return new Array<number>(image.width).fill(0);
  const { data } = ctx.getImageData(0, 0, image.width, image.height);
  const tops: number[] = [];
  for (let x = 0; x < image.width; x++) {
    let y = 0;
    while (y < image.height - 1 && data[(y * image.width + x) * 4 + 3] < 128) y++;
    tops.push(y);
  }
  return blur(tops, LEVEL_RADIUS);
}
