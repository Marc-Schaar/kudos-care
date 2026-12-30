import {
  BB,
  CHAIN_PATH,
  CHAIN_PITCH,
  CLAMP,
  CRANK_LENGTH,
  FRONT,
  GROUND_Y,
  PEDAL as PEDAL_OUTLINE,
  REAR,
  VIEW_H,
  WHEEL_R,
} from '../landing-scene/bike-geometry';

/**
 * Das fotografierte Rad der dunklen Hälfte. Aus zwei Atlanten (sauber, dreckig) setzt ein Canvas
 * die Einzelteile zusammen, in denselben Einheiten wie die Zeichnung (`bike-geometry.ts`), damit
 * an der Trennlinie jede Linie in das passende Bauteil läuft. Räder, Kurbel und Kette bewegen sich
 * wirklich; der Dreck kommt mit den nassen Kilometern, indem das dreckige über das saubere Teil
 * geblendet wird. Die Atlanten baut `tools/landing-bike/build.py`.
 *
 * Landschaft, Straße und Leitpfosten sind Ebenen im Markup (`landing-scene`). Hier werden sie nur
 * geladen und zusammen mit dem Rad eingeblendet: bis alle Bilder da sind, und falls eines
 * ausbleibt, steht überall die Zeichnung, nie ein halbes Foto.
 */

/** Pixel des Atlas je Zeichnungseinheit. */
const PX = 1.50929;
/** Die Kurbel ist auf dem Teileblatt kleiner abgebildet als der Rahmen. */
const CRANK_PX = PX / 1.1765;
const ATLAS_W = 2652;

interface Sprite {
  /** Ausschnitt im Atlas, in Pixeln der großen Fassung. */
  sx: number;
  sy: number;
  w: number;
  h: number;
  /** Punkt des Ausschnitts, der auf dem Ursprung landet. */
  ox: number;
  oy: number;
  /** Pixel je Zeichnungseinheit. */
  px: number;
}

const FRAME: Sprite = { sx: 0, sy: 0, w: 1674, h: 1192, ox: 108.8, oy: 928.8, px: PX };
const WHEEL: Sprite = { sx: 1682, sy: 0, w: 970, h: 970, ox: 485, oy: 485, px: PX };
const WHEEL_BLUR: Sprite = {
  sx: 1682,
  sy: 978,
  w: 485,
  h: 485,
  ox: 242.5,
  oy: 242.5,
  px: PX / 2,
};
const CRANK: Sprite = { sx: 0, sy: 1200, w: 376, h: 266, ox: 135, oy: 133, px: CRANK_PX };
const CASSETTE: Sprite = { sx: 384, sy: 1200, w: 212, h: 212, ox: 106, oy: 106, px: PX };
const PEDAL: Sprite = { sx: 604, sy: 1200, w: 200, h: 96, ox: 96, oy: 74, px: 2 };
const COMPUTER: Sprite = { sx: 812, sy: 1200, w: 280, h: 164, ox: 56, oy: 120, px: 2 };

/**
 * Licht und Schatten der drehenden Teile. Im Foto waren sie eingebrannt und drehten sich mit, das
 * sah aus wie eine Unwucht. Jetzt ist das Teil selbst gleichmäßig hell, und diese Ebenen liegen
 * unverdreht darüber (`tools/landing-bike/turning.py`).
 */
const WHEEL_SHADE: Sprite = {
  sx: 2174,
  sy: 978,
  w: 474,
  h: 474,
  ox: 237,
  oy: 237,
  px: (PX * 474) / 970,
};
const CASSETTE_SHADE: Sprite = { sx: 1100, sy: 1200, w: 212, h: 212, ox: 106, oy: 106, px: PX };
const RING_SHADE: Sprite = {
  sx: 1320,
  sy: 1200,
  w: 260,
  h: 260,
  ox: 130,
  oy: 130,
  px: CRANK_PX,
};

/** Die Bilder hinter und vor dem Rad, siehe `landing-scene.css`. Am Telefon gibt es keine Pfosten. */
function sceneryFiles(small: boolean): string[] {
  const layers = ['far', 'wood', 'trees', 'road', 'rush'].map(
    (name) => `landing/land-${name}${small ? '-m' : ''}.webp`,
  );
  return small ? layers : [...layers, 'landing/land-post.webp'];
}

/** Ganze Bühnenebenen: die Zeichnung, und was an ihrer Stelle als Foto erscheint. */
export interface SceneLayers {
  drawn: readonly HTMLElement[];
  photo: readonly HTMLElement[];
}

type Rgb = [number, number, number];

export interface BikePose {
  /** Ursprung der Zeichnung in Bühnen-Pixeln und Maßstab in Pixeln je Einheit. */
  x: number;
  y: number;
  scale: number;
  /** Rechts davon liegt das Papier, dort muss nichts gezeichnet werden. */
  edgeX: number;
  wheelDeg: number;
  crankDeg: number;
  /** Weg der Kette in Zeichnungseinheiten. */
  chainTravel: number;
  /** 0 = frisch geputzt, 1 = Ende der Regensaison. */
  dirt: number;
  /** Ampelfarbe als #rrggbb. */
  chainColor: string;
  /** 0 = trockene Straße, 1 = Wasser steht darauf. */
  wet: number;
}

interface Droplet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
}

/** Mehr Bildpunkte sieht man in Bewegung nicht, ältere Grafikkarten ruckeln aber daran. */
const MAX_PIXELS = 4.2e6;
const REVEAL_MS = 1300;
const MAX_DROPLETS = 170;
/** Ab hier springen die Speichen von Bild zu Bild um mehr als einen halben Abstand. */
const BLUR_FROM_DEG = 2.5;
const BLUR_FULL_DEG = 8;

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function smooth(value: number): number {
  const x = clamp01(value);
  return x * x * (3 - 2 * x);
}

function parseHex(hex: string): Rgb {
  const value = parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/** Farbe Richtung Schwarz (`light` < 1) oder Weiß (`light` > 1) verschieben. */
function shade([r, g, b]: Rgb, light: number): string {
  const mix = (c: number): number =>
    Math.round(light <= 1 ? c * light : c + (255 - c) * (light - 1));
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
}

export class PhotoBike {
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly mirror: HTMLCanvasElement;
  private readonly chain = typeof Path2D === 'undefined' ? null : new Path2D(CHAIN_PATH);
  private readonly pedal = typeof Path2D === 'undefined' ? null : new Path2D(PEDAL_OUTLINE);
  private clean: HTMLImageElement | null = null;
  private dirty: HTMLImageElement | null = null;

  private width = 0;
  private height = 0;
  private dpr = 1;

  private reveal = 0;
  private blur = 0;
  private wet = 0;
  private chainRgb: Rgb | null = null;
  private lastWheelDeg = 0;
  private droplets: Droplet[] = [];
  private painted = '';

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly layers: SceneLayers,
  ) {
    this.ctx = canvas.getContext('2d');
    this.mirror = document.createElement('canvas');
  }

  /** 0 = steht, 1 = so schnell, dass Speichen und Asphalt verwischen. */
  get rush(): number {
    return this.blur;
  }

  /** Wie nass die Straße gerade ist, 0 bis 1. Sie trocknet langsamer, als der Regen aufhört. */
  get wetness(): number {
    return this.wet;
  }

  /** Erst was der erste Blick braucht, dann das dreckige Rad. */
  async load(small: boolean, onReady: () => void): Promise<void> {
    if (!this.ctx) return;
    const suffix = small ? '-m' : '';
    try {
      const [clean] = await Promise.all(
        [`landing/bike-clean${suffix}.webp`, ...sceneryFiles(small)].map((src) =>
          this.fetchImage(src),
        ),
      );
      this.clean = clean;
      onReady();
      const dirty = await this.fetchImage(`landing/bike-dirty${suffix}.webp`);
      // Einmal unsichtbar zeichnen: der erste Gebrauch lädt das Bild in die Grafikkarte, und das
      // soll jetzt stocken und nicht mitten im Regen.
      this.mirror.getContext('2d')?.drawImage(dirty, 0, 0, 1, 1);
      this.dirty = dirty;
      onReady();
    } catch {
      // Ohne Bild bleibt die Zeichnung stehen, die Seite funktioniert damit genauso.
    }
  }

  private async fetchImage(src: string): Promise<HTMLImageElement> {
    const image = new Image();
    image.src = src;
    await image.decode();
    return image;
  }

  /** Das Foto steht beim nächsten Bild ganz da, statt über die Zeichnung zu wischen. */
  skipReveal(): void {
    this.reveal = 1;
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    const fits = Math.sqrt(MAX_PIXELS / Math.max(width * height, 1));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2, Math.max(fits, 1));
    this.canvas.width = Math.round(width * this.dpr);
    this.canvas.height = Math.round(height * this.dpr);
    this.painted = '';
  }

  /**
   * Ein Bild. `dt` in Millisekunden, `Infinity` überspringt alle Übergänge.
   * @returns ob sich noch etwas bewegt, das von der Zeit abhängt und nicht vom Scrollen.
   */
  draw(dt: number, pose: BikePose): boolean {
    const ctx = this.ctx;
    if (!ctx || !this.clean || !this.width) return false;

    const settling = this.advance(dt, pose);
    const key = `${JSON.stringify(pose)}|${this.reveal}|${this.blur}|${this.wet}|${this.chainRgb}|${!!this.dirty}`;
    if (key === this.painted && this.droplets.length === 0) return settling;
    this.painted = key;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);
    ctx.imageSmoothingQuality = 'high';

    const revealX = this.applyReveal(pose);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, Math.min(pose.edgeX + 2, revealX), this.height);
    ctx.clip();
    this.paintBike(ctx, pose);
    if (this.wet > 0.01) this.paintReflection(ctx, pose);
    this.paintSpray(ctx);
    ctx.restore();

    if (this.reveal < 1) this.paintRevealLine(ctx, pose, revealX);
    return settling;
  }

  // ── Zeit ──────────────────────────────────────────────────────────────────

  private advance(dt: number, pose: BikePose): boolean {
    const ease = (ms: number): number => 1 - Math.exp(-dt / ms);

    this.reveal = Math.min(1, this.reveal + dt / REVEAL_MS);

    const turned = Math.abs(pose.wheelDeg - this.lastWheelDeg);
    this.lastWheelDeg = pose.wheelDeg;
    const perFrame = dt > 0 && dt < Infinity ? (turned / dt) * 16.7 : 0;
    const blur = smooth((perFrame - BLUR_FROM_DEG) / (BLUR_FULL_DEG - BLUR_FROM_DEG));
    this.blur += (blur - this.blur) * ease(blur > this.blur ? 60 : 140);
    if (Math.abs(blur - this.blur) < 0.01) this.blur = blur;

    // Nass wird die Straße schnell, trocken langsam.
    this.wet += (pose.wet - this.wet) * ease(pose.wet > this.wet ? 350 : 1100);
    if (Math.abs(pose.wet - this.wet) < 0.01) this.wet = pose.wet;

    const target = parseHex(pose.chainColor);
    const current = this.chainRgb ?? target;
    const step = ease(140);
    const next = current.map((c, i) => c + (target[i] - c) * step) as Rgb;
    const chainDone = next.every((c, i) => Math.abs(c - target[i]) < 1);
    this.chainRgb = chainDone ? target : next;

    if (dt > 0 && dt < Infinity) this.moveSpray(dt, turned / dt, pose);

    return (
      this.reveal < 1 ||
      this.blur !== blur ||
      this.wet !== pose.wet ||
      !chainDone ||
      this.droplets.length > 0
    );
  }

  /** Das Foto wischt von links über die Zeichnung, bis zur Trennlinie. Liefert die Kante. */
  private applyReveal(pose: BikePose): number {
    const done = this.reveal >= 1;
    const x = done ? this.width : pose.edgeX * smooth(this.reveal);
    for (const { style } of this.layers.drawn) {
      style.visibility = done ? 'hidden' : '';
      style.clipPath = done ? '' : `inset(0 0 0 ${x.toFixed(1)}px)`;
    }
    for (const { style } of this.layers.photo) {
      style.visibility = 'visible';
      style.clipPath = done ? '' : `inset(0 ${(this.width - x).toFixed(1)}px 0 0)`;
    }
    return x;
  }

  private paintRevealLine(ctx: CanvasRenderingContext2D, pose: BikePose, x: number): void {
    if (x >= pose.edgeX) return;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = 'rgba(232, 233, 236, 0.7)';
    ctx.fillRect(x, 0, 1, pose.y + GROUND_Y * pose.scale);
  }

  // ── Das Rad ───────────────────────────────────────────────────────────────

  private paintBike(ctx: CanvasRenderingContext2D, pose: BikePose): void {
    const s = this.dpr * pose.scale;
    ctx.setTransform(s, 0, 0, s, this.dpr * pose.x, this.dpr * pose.y);
    const dirt = this.dirty ? pose.dirt : 0;

    // Gegenüberliegende Kurbel, im Schatten des Rahmens
    this.paintPedal(ctx, pose.crankDeg + 180, dirt, true);
    this.at(ctx, BB.x, BB.y, pose.crankDeg + 180, () => {
      this.clipToArm(ctx);
      this.sprite(ctx, CRANK, dirt);
    });
    this.at(ctx, BB.x, BB.y, pose.crankDeg + 180, () => {
      ctx.fillStyle = 'rgba(8, 9, 11, 0.62)';
      ctx.fill(this.armPath());
    });

    for (const axle of [REAR, FRONT]) {
      // Eine der beiden Fassungen ist immer deckend, sonst schiene der Hintergrund durch den Reifen:
      // erst kommt die unscharfe dazu, dann geht die scharfe.
      if (this.blur > 0) {
        this.at(ctx, axle.x, axle.y, 0, () =>
          this.sprite(ctx, WHEEL_BLUR, dirt, Math.min(1, this.blur * 2)),
        );
      }
      if (this.blur < 1) {
        this.at(ctx, axle.x, axle.y, pose.wheelDeg, () =>
          this.sprite(ctx, WHEEL, dirt, Math.min(1, 2 - this.blur * 2)),
        );
      }
      this.at(ctx, axle.x, axle.y, 0, () => this.sprite(ctx, WHEEL_SHADE, 0));
    }
    this.at(ctx, REAR.x, REAR.y, pose.wheelDeg, () => this.sprite(ctx, CASSETTE, dirt));
    this.at(ctx, REAR.x, REAR.y, 0, () => this.sprite(ctx, CASSETTE_SHADE, 0));

    // Der Radcomputer kommt vor den Rahmen: seine Schelle steckt unter dem Lenkerband.
    this.at(ctx, CLAMP.x, CLAMP.y, 0, () => this.sprite(ctx, COMPUTER, dirt));
    this.at(ctx, REAR.x, REAR.y, 0, () => this.sprite(ctx, FRAME, dirt));
    this.at(ctx, BB.x, BB.y, pose.crankDeg, () => this.sprite(ctx, CRANK, dirt));
    this.at(ctx, BB.x, BB.y, 0, () => this.sprite(ctx, RING_SHADE, 0));
    this.paintChain(ctx, pose, dirt);

    // Ausfallende und Schaltwerk liegen vor der Kette, der Kurbelarm ebenso.
    ctx.save();
    ctx.beginPath();
    ctx.rect(300, 520, 140, 290);
    ctx.clip();
    this.at(ctx, REAR.x, REAR.y, 0, () => this.sprite(ctx, FRAME, dirt));
    ctx.restore();
    this.at(ctx, BB.x, BB.y, pose.crankDeg, () => {
      this.clipToArm(ctx);
      this.sprite(ctx, CRANK, dirt);
    });
    this.paintPedal(ctx, pose.crankDeg, dirt, false);
  }

  /** `paint` in einem Koordinatensystem mit Ursprung (x, y), um `deg` gedreht. */
  private at(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    deg: number,
    paint: () => void,
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((deg * Math.PI) / 180);
    paint();
    ctx.restore();
  }

  private sprite(ctx: CanvasRenderingContext2D, part: Sprite, dirt: number, alpha = 1): void {
    const layers: [HTMLImageElement | null, number][] = [
      [this.clean, dirt < 1 ? 1 : 0],
      [this.dirty, dirt],
    ];
    for (const [image, opacity] of layers) {
      if (!image || opacity <= 0.003) continue;
      const k = image.naturalWidth / ATLAS_W;
      ctx.globalAlpha = opacity * alpha;
      ctx.drawImage(
        image,
        part.sx * k,
        part.sy * k,
        part.w * k,
        part.h * k,
        -part.ox / part.px,
        -part.oy / part.px,
        part.w / part.px,
        part.h / part.px,
      );
    }
    ctx.globalAlpha = 1;
  }

  /** Der Kurbelarm ohne Kettenblatt, um die Kurbelachse. */
  private armPath(): Path2D {
    const path = new Path2D();
    const outline = [
      [90, -31],
      [127, -30],
      [217, -25],
      [237, -3],
      [225, 24],
      [90, 25],
    ];
    outline.forEach(([x, y], i) =>
      i ? path.lineTo(x / CRANK_PX, y / CRANK_PX) : path.moveTo(x / CRANK_PX, y / CRANK_PX),
    );
    path.closePath();
    return path;
  }

  private clipToArm(ctx: CanvasRenderingContext2D): void {
    ctx.clip(this.armPath());
  }

  /** Das Pedal bleibt waagerecht, wie unter einem Fuß. */
  private paintPedal(
    ctx: CanvasRenderingContext2D,
    crankDeg: number,
    dirt: number,
    far: boolean,
  ): void {
    const angle = (crankDeg * Math.PI) / 180;
    const x = BB.x + CRANK_LENGTH * Math.cos(angle);
    const y = BB.y + CRANK_LENGTH * Math.sin(angle);
    this.at(ctx, x, y, 0, () => {
      if (!far || !this.pedal) {
        this.sprite(ctx, PEDAL, dirt);
        return;
      }
      // Das hintere liegt im Schatten: dunkle Fläche, das Foto nur noch schwach darauf.
      ctx.fillStyle = 'rgb(9, 10, 12)';
      ctx.fill(this.pedal, 'evenodd');
      this.sprite(ctx, PEDAL, 0, 0.35);
    });
  }

  /** Kette aus Innen- und Außenlaschen samt Bolzen, in der Farbe der Ampel. */
  private paintChain(ctx: CanvasRenderingContext2D, pose: BikePose, dirt: number): void {
    if (!this.chain || !this.chainRgb) return;
    const chain = this.chain;
    const color = this.chainRgb;
    const pitch = CHAIN_PITCH;
    // Nach zwei Gliedern wiederholt sich das Muster, der Versatz darf also umlaufen.
    const offset = -(pose.chainTravel % (2 * pitch));
    const stroke = (width: number, style: string, dash: number[]): void => {
      ctx.lineWidth = width;
      ctx.strokeStyle = style;
      ctx.setLineDash(dash);
      ctx.lineDashOffset = offset;
      ctx.stroke(chain);
    };

    const plate = [pitch, pitch];
    const everyPin = [0.01, pitch - 0.01];
    ctx.save();
    ctx.lineCap = 'butt';
    stroke(11.5, 'rgba(6, 7, 8, 0.7)', []);
    stroke(5.4, shade(color, 0.5 - dirt * 0.1), []);
    stroke(6.6, shade(color, 0.86 - dirt * 0.1), plate);
    // Runde Laschenenden um jeden Bolzen: das macht aus Strichen eine Kette.
    ctx.lineCap = 'round';
    stroke(8.8, shade(color, 0.9 - dirt * 0.1), everyPin);
    ctx.lineCap = 'butt';
    stroke(2, shade(color, 1.35 - dirt * 0.2), plate);
    ctx.lineCap = 'round';
    stroke(4.4, 'rgba(12, 13, 15, 0.8)', everyPin);
    stroke(2, shade(color, 1.1), everyPin);
    ctx.restore();
  }

  // ── Nässe ─────────────────────────────────────────────────────────────────

  /** Spiegelung auf der nassen Straße: das Bild über der Fahrbahn, gekippt und verwackelt. */
  private paintReflection(ctx: CanvasRenderingContext2D, pose: BikePose): void {
    const ground = pose.y + GROUND_Y * pose.scale;
    const depth = Math.min(this.height - ground, VIEW_H * 0.3 * pose.scale);
    if (depth < 4) return;

    // Halbe Auflösung: die Straße ist kein Spiegel, die Unschärfe ist gewollt.
    const w = Math.ceil(this.width / 2);
    const h = Math.ceil(depth / 2);
    if (this.mirror.width !== w || this.mirror.height !== h) {
      this.mirror.width = w;
      this.mirror.height = h;
    }
    const mirror = this.mirror.getContext('2d');
    if (!mirror) return;
    mirror.setTransform(1, 0, 0, 1, 0, 0);
    mirror.clearRect(0, 0, w, h);
    mirror.setTransform(1, 0, 0, -1, 0, h);
    mirror.drawImage(
      this.canvas,
      0,
      (ground - depth) * this.dpr,
      this.width * this.dpr,
      depth * this.dpr,
      0,
      0,
      w,
      h,
    );

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const strip = 4;
    for (let d = 0; d < depth; d += strip) {
      const far = d / depth;
      const sway = Math.sin(d * 0.55) * (1 + far * 5);
      ctx.globalAlpha = this.wet * 0.5 * (1 - far) ** 1.4;
      ctx.drawImage(this.mirror, 0, d / 2, w, strip / 2, sway, ground + d, this.width, strip);
    }
    ctx.restore();
  }

  /** Wasser, das die Reifen hochwerfen: nur bei Nässe und nur, solange die Räder drehen. */
  private moveSpray(dt: number, degPerMs: number, pose: BikePose): void {
    const seconds = dt / 1000;
    this.droplets = this.droplets.filter((drop) => {
      drop.age += dt;
      drop.vy += 1500 * seconds;
      drop.x += drop.vx * seconds;
      drop.y += drop.vy * seconds;
      return drop.age < drop.life;
    });

    const force = clamp01(degPerMs / 1.1) * this.wet;
    if (force < 0.05) return;
    const radius = WHEEL_R * pose.scale;
    const wanted = dt * 0.16 * force;
    for (const axle of [REAR, FRONT]) {
      const cx = pose.x + axle.x * pose.scale;
      if (cx - radius > pose.edgeX) continue;
      const cy = pose.y + axle.y * pose.scale;
      const count = Math.floor(wanted + Math.random());
      for (let i = 0; i < count && this.droplets.length < MAX_DROPLETS; i++) {
        // Der Tropfen verlässt den Reifen hinter dem Aufstandspunkt, in Richtung der Tangente.
        const angle = 0.12 + Math.random() ** 1.6 * 1.05;
        const speed = (420 + Math.random() * 520) * (0.55 + 0.45 * force);
        this.droplets.push({
          x: cx - Math.sin(angle) * radius,
          y: cy + Math.cos(angle) * radius,
          vx: -Math.cos(angle) * speed,
          vy: -Math.sin(angle) * speed,
          age: 0,
          life: 220 + Math.random() * 260,
          size: 0.7 + Math.random() * 1.1,
        });
      }
    }
  }

  private paintSpray(ctx: CanvasRenderingContext2D): void {
    if (!this.droplets.length) return;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.strokeStyle = 'rgb(205, 234, 255)';
    ctx.lineCap = 'round';
    for (const drop of this.droplets) {
      ctx.globalAlpha = 0.62 * (1 - drop.age / drop.life);
      ctx.lineWidth = drop.size;
      ctx.beginPath();
      ctx.moveTo(drop.x, drop.y);
      ctx.lineTo(drop.x - drop.vx * 0.014, drop.y - drop.vy * 0.014);
      ctx.stroke();
    }
    ctx.restore();
  }
}
