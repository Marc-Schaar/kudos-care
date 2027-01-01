import { formatNumber } from '../../../shared/units/units';
import {
  Component,
  ElementRef,
  computed,
  effect,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import {
  DEFAULT_WHEEL_MM,
  GRID,
  MaskSource,
  PLAUSIBLE_AREA_M2,
  Point,
  countOpaque,
  extractMask,
  maskBounds,
  metresPerPixel,
  parseNumber,
} from './frontal-area';

export interface Measurement {
  position: string;
  areaM2: number;
  outline: string;
}

type Tool = 'scale' | 'lasso' | 'add' | 'erase';

const TOOLS: { key: Tool; name: string; help: string }[] = [
  {
    key: 'scale',
    name: $localize`Maßstab`,
    help: $localize`Zieh die zwei Marken genau an die Ober- und die Unterkante des Vorderrads. Die Lupe zeigt die Stelle vergrößert.`,
  },
  {
    key: 'lasso',
    name: $localize`Umfahren`,
    help: $localize`Fahr einmal um dich und das Rad. Was innen liegt, zählt zur Fläche.`,
  },
  {
    key: 'add',
    name: $localize`Dazu`,
    help: $localize`Male dazu, was fehlt, etwa einen Arm oder das Rad.`,
  },
  {
    key: 'erase',
    name: $localize`Weg`,
    help: $localize`Radiere, was nicht dazugehört, etwa Rolle, Schatten oder Stativ.`,
  },
];

const FOUND: Record<MaskSource, string> = {
  alpha: $localize`Ausschnitt erkannt. Setz jetzt den Maßstab.`,
  background: $localize`Einfarbigen Hintergrund entfernt. Prüf, ob am Rand etwas fehlt.`,
  none: $localize`Kein Ausschnitt im Bild. Umfahre dich mit dem Finger.`,
};

/** Längste Seite, mit der gerechnet wird: darüber geht dem iPhone der Speicher aus. */
const MAX_SIDE = 2400;
const MAX_UNDO = 8;
const MARK_COLOR = '#f43f5e';
const MASK_COLOR = '#c8f060';

interface Snapshot {
  mask: HTMLCanvasElement;
  marks: Point[];
}

function newCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return [canvas, canvas.getContext('2d', { willReadFrequently: true })!];
}

/**
 * Ein Foto ausmessen: Silhouette übernehmen oder von Hand umfahren, das Vorderrad als Maßstab
 * markieren. Alles läuft im Browser, das Foto verlässt das Gerät nicht und wird nicht gespeichert.
 */
@Component({
  selector: 'app-photo-measure',
  templateUrl: './photo-measure.html',
  styleUrl: './photo-measure.css',
})
export class PhotoMeasure {
  readonly file = input.required<File>();
  /** Vorschläge für den Namen der Position. */
  readonly names = input<string[]>([]);
  readonly measured = output<Measurement>();
  readonly cancelled = output<void>();

  protected readonly tools = TOOLS;
  protected readonly defaultWheel = DEFAULT_WHEEL_MM;
  protected readonly state = signal<'loading' | 'ready' | 'failed'>('loading');
  protected readonly found = signal('');
  protected readonly tool = signal<Tool>('scale');
  protected readonly help = computed(() => TOOLS.find((t) => t.key === this.tool())!.help);
  protected readonly brush = signal(24);
  protected readonly position = signal('');
  protected readonly wheelText = signal(String(DEFAULT_WHEEL_MM));
  protected readonly undoSteps = signal(0);

  private readonly marks = signal<Point[]>([]);
  private readonly pixelCount = signal(0);
  private readonly wheelMm = computed(() => parseNumber(this.wheelText(), 400, 760));

  protected readonly areaM2 = computed(() => {
    const [a, b] = this.marks();
    const wheel = this.wheelMm();
    if (!a || !b || wheel == null || Math.hypot(a[0] - b[0], a[1] - b[1]) < 1) return 0;
    return this.pixelCount() * metresPerPixel(a, b, wheel) ** 2;
  });
  protected readonly plausible = computed(
    () => this.areaM2() > PLAUSIBLE_AREA_M2.min && this.areaM2() < PLAUSIBLE_AREA_M2.max,
  );
  protected readonly areaText = computed(() => formatNumber(this.areaM2(), 3, 3));

  private readonly view = viewChild.required<ElementRef<HTMLCanvasElement>>('view');
  private photo: HTMLCanvasElement | null = null;
  private mask: HTMLCanvasElement | null = null;
  private history: Snapshot[] = [];
  private activeMark = 0;
  private pointer: number | null = null;
  private path: Point[] = [];
  private grab: Point = [0, 0];
  private run = 0;

  constructor() {
    effect(() => void this.load(this.file()));
  }

  // ── Laden ──────────────────────────────────────────────────────────────────

  private async load(file: File): Promise<void> {
    const run = ++this.run;
    this.state.set('loading');
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      if (run !== this.run) return;
      this.adopt(image);
      this.state.set('ready');
      // Erst wenn die Fläche sichtbar ist, stimmt ihre Breite für Marken und Lupe.
      requestAnimationFrame(() => this.draw());
    } catch {
      if (run === this.run) this.state.set('failed');
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  private adopt(image: HTMLImageElement): void {
    const scale = Math.min(1, MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
    const width = Math.round(image.naturalWidth * scale);
    const height = Math.round(image.naturalHeight * scale);
    const [full, fullCtx] = newCanvas(width, height);
    fullCtx.drawImage(image, 0, 0, width, height);

    const { mask, source } = extractMask(fullCtx.getImageData(0, 0, width, height));
    const [maskFull, maskCtx] = newCanvas(width, height);
    const maskImage = maskCtx.createImageData(width, height);
    for (let i = 0; i < mask.length; i++) maskImage.data[i * 4 + 3] = mask[i] * 255;
    maskCtx.putImageData(maskImage, 0, 0);

    const box = maskBounds(mask, width, height) ?? { x: 0, y: 0, width, height };
    const crop = (from: HTMLCanvasElement) => {
      const [canvas, ctx] = newCanvas(box.width, box.height);
      ctx.drawImage(from, -box.x, -box.y);
      return canvas;
    };
    this.photo = crop(full);
    this.mask = crop(maskFull);
    const view = this.view().nativeElement;
    view.width = box.width;
    view.height = box.height;

    this.history = [];
    this.undoSteps.set(0);
    this.activeMark = 0;
    this.marks.set([
      [box.width / 2, box.height * 0.6],
      [box.width / 2, box.height * 0.96],
    ]);
    this.found.set(FOUND[source]);
    this.tool.set(source === 'none' ? 'lasso' : 'scale');
    this.recount();
  }

  // ── Werkzeuge ──────────────────────────────────────────────────────────────

  protected choose(tool: Tool): void {
    this.tool.set(tool);
    this.draw();
  }

  protected undo(): void {
    const last = this.history.pop();
    if (!last) return;
    this.mask = last.mask;
    this.marks.set(last.marks);
    this.undoSteps.set(this.history.length);
    this.recount();
    this.draw();
  }

  protected clearMask(): void {
    if (!this.mask) return;
    this.remember();
    this.mask.getContext('2d')!.clearRect(0, 0, this.mask.width, this.mask.height);
    this.recount();
    this.choose('lasso');
  }

  private remember(): void {
    const [copy, ctx] = newCanvas(this.mask!.width, this.mask!.height);
    ctx.drawImage(this.mask!, 0, 0);
    this.history.push({ mask: copy, marks: this.marks() });
    if (this.history.length > MAX_UNDO) this.history.shift();
    this.undoSteps.set(this.history.length);
  }

  private recount(): void {
    const { width, height } = this.mask!;
    const { data } = this.mask!.getContext('2d')!.getImageData(0, 0, width, height);
    this.pixelCount.set(countOpaque(data));
  }

  // ── Finger, Maus, Tastatur ─────────────────────────────────────────────────

  protected down(event: PointerEvent): void {
    if (this.pointer != null || !this.mask) return;
    const view = this.view().nativeElement;
    this.pointer = event.pointerId;
    view.setPointerCapture(event.pointerId);
    this.remember();
    const p = this.toImage(event);
    this.path = [p];
    if (this.tool() === 'scale') {
      const distance = this.marks().map((m) => Math.hypot(m[0] - p[0], m[1] - p[1]));
      this.activeMark = distance[0] < distance[1] ? 0 : 1;
      const mark = this.marks()[this.activeMark];
      // Nah gegriffen bleibt die Marke unter dem Finger versetzt, sonst springt sie dorthin.
      const near = distance[this.activeMark] < 50 * this.pixelRatio();
      this.grab = near ? [mark[0] - p[0], mark[1] - p[1]] : [0, 0];
      this.moveMark([p[0] + this.grab[0], p[1] + this.grab[1]]);
    } else if (this.tool() !== 'lasso') {
      this.paint(p, p);
    }
    this.draw();
  }

  protected move(event: PointerEvent): void {
    if (event.pointerId !== this.pointer) return;
    const p = this.toImage(event);
    if (this.tool() === 'scale') this.moveMark([p[0] + this.grab[0], p[1] + this.grab[1]]);
    else if (this.tool() !== 'lasso') this.paint(this.path[this.path.length - 1], p);
    this.path.push(p);
    this.draw();
  }

  protected up(event: PointerEvent): void {
    if (event.pointerId !== this.pointer) return;
    this.pointer = null;
    if (this.tool() === 'lasso' && this.path.length > 8) {
      const ctx = this.mask!.getContext('2d')!;
      ctx.beginPath();
      for (const [x, y] of this.path) ctx.lineTo(x, y);
      ctx.fill();
    }
    this.path = [];
    if (this.tool() !== 'scale') this.recount();
    this.draw();
  }

  /** Marken mit Pfeiltasten schieben (mit Umschalt schneller), Eingabe wechselt die Marke. */
  protected key(event: KeyboardEvent): void {
    if (this.tool() !== 'scale' || !this.mask) return;
    const step = event.shiftKey ? 10 : 1;
    const by: Record<string, Point> = {
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
    };
    const delta = by[event.key];
    if (event.key === 'Enter') this.activeMark = 1 - this.activeMark;
    else if (delta) {
      const mark = this.marks()[this.activeMark];
      this.moveMark([mark[0] + delta[0], mark[1] + delta[1]]);
    } else return;
    event.preventDefault();
    this.draw();
  }

  private moveMark([x, y]: Point): void {
    const { width, height } = this.mask!;
    const to: Point = [Math.max(0, Math.min(width, x)), Math.max(0, Math.min(height, y))];
    this.marks.update((marks) => marks.map((m, i) => (i === this.activeMark ? to : m)));
  }

  private paint(from: Point, to: Point): void {
    const ctx = this.mask!.getContext('2d')!;
    ctx.save();
    ctx.globalCompositeOperation = this.tool() === 'erase' ? 'destination-out' : 'source-over';
    ctx.lineCap = 'round';
    ctx.lineWidth = this.brush() * this.pixelRatio();
    ctx.beginPath();
    ctx.moveTo(from[0], from[1]);
    ctx.lineTo(to[0] + 0.01, to[1]);
    ctx.stroke();
    ctx.restore();
  }

  /** Bildpunkte je CSS-Pixel. */
  private pixelRatio(): number {
    const view = this.view().nativeElement;
    return view.width / (view.clientWidth || view.width);
  }

  private toImage(event: PointerEvent): Point {
    const view = this.view().nativeElement;
    const rect = view.getBoundingClientRect();
    return [
      ((event.clientX - rect.left) * view.width) / rect.width,
      ((event.clientY - rect.top) * view.height) / rect.height,
    ];
  }

  // ── Zeichnen ───────────────────────────────────────────────────────────────

  protected draw(): void {
    const view = this.view().nativeElement;
    const ctx = view.getContext('2d');
    if (!ctx || !this.photo || !this.mask) return;
    const { width, height } = view;
    const unit = this.pixelRatio();
    ctx.clearRect(0, 0, width, height);
    ctx.globalAlpha = 0.6;
    ctx.drawImage(this.photo, 0, 0);
    const [tint, tintCtx] = newCanvas(width, height);
    tintCtx.drawImage(this.mask, 0, 0);
    tintCtx.globalCompositeOperation = 'source-in';
    tintCtx.fillStyle = MASK_COLOR;
    tintCtx.fillRect(0, 0, width, height);
    ctx.globalAlpha = 0.5;
    ctx.drawImage(tint, 0, 0);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = MARK_COLOR;

    if (this.tool() === 'lasso' && this.path.length) {
      ctx.lineWidth = 3 * unit;
      ctx.beginPath();
      for (const [x, y] of this.path) ctx.lineTo(x, y);
      ctx.stroke();
    }
    if (this.tool() === 'scale') this.drawScale(ctx, unit);
  }

  private drawScale(ctx: CanvasRenderingContext2D, unit: number): void {
    const [a, b] = this.marks();
    ctx.lineWidth = 2 * unit;
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    [a, b].forEach(([x, y], i) => {
      ctx.moveTo(x - 26 * unit, y);
      ctx.lineTo(x + 26 * unit, y);
      const radius = (i === this.activeMark ? 13 : 9) * unit;
      ctx.moveTo(x + radius, y);
      ctx.arc(x, y, radius, 0, 2 * Math.PI);
    });
    ctx.stroke();

    // Lupe in der Ecke gegenüber der Marke: unter dem Finger sieht man die Kante nicht.
    const [x, y] = this.marks()[this.activeMark];
    const radius = 56 * unit;
    const half = radius / 4;
    const cx = x < ctx.canvas.width / 2 ? ctx.canvas.width - radius - 8 * unit : radius + 8 * unit;
    const cy =
      y < ctx.canvas.height / 2 ? ctx.canvas.height - radius - 8 * unit : radius + 8 * unit;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, 2 * Math.PI);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.clip();
    ctx.drawImage(
      this.photo!,
      x - half,
      y - half,
      2 * half,
      2 * half,
      cx - radius,
      cy - radius,
      2 * radius,
      2 * radius,
    );
    ctx.lineWidth = 1.5 * unit;
    ctx.beginPath();
    ctx.moveTo(cx - radius, cy);
    ctx.lineTo(cx + radius, cy);
    ctx.stroke();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, 2 * Math.PI);
    ctx.stroke();
  }

  // ── Speichern ──────────────────────────────────────────────────────────────

  protected save(): void {
    const position = this.position().trim();
    const wheel = this.wheelMm();
    if (!position || !this.plausible() || wheel == null) return;
    const [a, b] = this.marks();
    const scale = metresPerPixel(a, b, wheel) / GRID.cellM;
    const ground = a[1] > b[1] ? a : b;
    const [outline, ctx] = newCanvas(GRID.width, GRID.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(
      this.mask!,
      GRID.groundX - ground[0] * scale,
      GRID.groundY - ground[1] * scale,
      this.mask!.width * scale,
      this.mask!.height * scale,
    );
    this.measured.emit({ position, areaM2: this.areaM2(), outline: outline.toDataURL() });
  }

  protected valueOf(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }
}
