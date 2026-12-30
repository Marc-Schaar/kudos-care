import { bikeTop, DRIP_POINTS } from '../landing-scene/bike-geometry';

/**
 * Der Regen. Ein Canvas über der ganzen Bühne, aber sichtbar nur in der dunklen Hälfte: das
 * Papier liegt darüber, deshalb endet der Regen hart an der Trennlinie, ohne dass hier jemand
 * rechnen müsste. Gezeichnet wird trotzdem nur links davon, der Rest wäre verschenkt.
 *
 * Drei Tiefen: ferner Schleier, Regen auf Höhe des Rads und ein paar unscharfe Tropfen direkt vor
 * der Kamera. Was auf Höhe des Rads fällt, schlägt auf: auf Sattel, Rohren und Reifen spritzt es,
 * auf der Straße laufen Ringe.
 */

export interface RainScene {
  /** mm/h, bestimmt die Anzahl der Tropfen. */
  rain: number;
  /** km/h, kippt die Fallrichtung. */
  wind: number;
  /** Trennlinie in px, Tropfen rechts davon werden nicht gezeichnet. */
  edgeX: number;
  /** Trennlinie in px, von oben gesehen (nur Telefon). */
  edgeY: number;
  /** Höhe der Fahrbahn in px. */
  groundY: number;
  /** Lage des Rads: Ursprung in px und px je Zeichnungseinheit. */
  camera: { x: number; y: number; scale: number };
}

interface Depth {
  /** Anteil an allen Tropfen. */
  share: number;
  speed: [number, number];
  length: [number, number];
  width: number;
  alpha: [number, number];
  soft: boolean;
}

const DEPTHS = {
  far: {
    share: 0.56,
    speed: [620, 900],
    length: [20, 44],
    width: 2.2,
    alpha: [0.2, 0.46],
    soft: true,
  },
  bike: {
    share: 0.4,
    speed: [1250, 1700],
    length: [48, 104],
    width: 2.6,
    alpha: [0.45, 1],
    soft: false,
  },
  lens: {
    share: 0.04,
    speed: [2300, 2900],
    length: [200, 320],
    width: 9,
    alpha: [0.1, 0.22],
    soft: true,
  },
} satisfies Record<string, Depth>;

interface Drop {
  depth: keyof typeof DEPTHS;
  x: number;
  y: number;
  speed: number;
  length: number;
  alpha: number;
  /** 0 = Fahrbahnkante, 1 = unterer Bildrand: wo auf der Straße der Tropfen landet. */
  lane: number;
  /** Trifft das Rad, wenn es im Weg steht, statt davor vorbeizufallen. */
  hits: boolean;
}

/** Ring auf der nassen Straße. */
interface Ripple {
  x: number;
  y: number;
  size: number;
  age: number;
}

/** Spritzer oder ein Tropfen, der sich vom Rad löst. */
interface Bead {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  drips: boolean;
}

/** Wasser, das an der Trennlinie hinabläuft. */
interface Runner {
  y: number;
  speed: number;
}

const MAX_DPR = 1.5;
const MAX_DROPS = 1100;
const MAX_RIPPLES = 110;
const MAX_BEADS = 220;
const RIPPLE_MS = 520;
const GRAVITY = 1100;
/** Ab hier ist der Regen voll: passt zur Kappe der Formel bei 7,5 mm/h. */
const FULL_RAIN_MM_H = 7.5;
const WATER = '206, 226, 243';

const between = ([low, high]: readonly number[]): number => low + Math.random() * (high - low);

export class RainLayer {
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly sharp: HTMLCanvasElement;
  private readonly soft: HTMLCanvasElement;
  private drops: Drop[] = [];
  private ripples: Ripple[] = [];
  private beads: Bead[] = [];
  private runners: Runner[] = [];
  private nextDrip = DRIP_POINTS.map(() => Math.random() * 900);
  private width = 0;
  private height = 0;
  private dpr = 1;
  private clock = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d');
    this.sharp = this.streak(0.9);
    this.soft = this.streak(2.2);
  }

  /** Ein Tropfen als Bild: oben verliert er sich, unten sitzt der helle Kopf. */
  private streak(spread: number): HTMLCanvasElement {
    const sprite = document.createElement('canvas');
    sprite.width = 8;
    sprite.height = 128;
    const ctx = sprite.getContext('2d');
    if (!ctx) return sprite;
    for (let x = 0; x < 8; x++) {
      const across = Math.exp(-((x - 3.5) ** 2) / (2 * spread ** 2));
      const along = ctx.createLinearGradient(0, 0, 0, 128);
      along.addColorStop(0, `rgba(${WATER}, 0)`);
      along.addColorStop(0.55, `rgba(${WATER}, ${0.35 * across})`);
      along.addColorStop(0.93, `rgba(${WATER}, ${across})`);
      along.addColorStop(1, `rgba(${WATER}, 0)`);
      ctx.fillStyle = along;
      ctx.fillRect(x, 0, 1, 128);
    }
    return sprite;
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    this.canvas.width = Math.round(width * this.dpr);
    this.canvas.height = Math.round(height * this.dpr);

    // Dichte an die Fläche koppeln, sonst wirkt ein Telefon wie ein Wolkenbruch.
    const count = Math.round(Math.min(MAX_DROPS, (width * height) / 1050));
    this.drops = Array.from({ length: count }, () => this.spawn(true));
    this.runners = Array.from({ length: 9 }, () => ({
      y: Math.random() * height,
      speed: 40 + Math.random() * 150,
    }));
  }

  private spawn(anywhere: boolean): Drop {
    const pick = Math.random();
    const depth = pick < DEPTHS.lens.share ? 'lens' : pick < 1 - DEPTHS.far.share ? 'bike' : 'far';
    const { speed, length, alpha } = DEPTHS[depth];
    return {
      depth,
      x: Math.random() * this.width * 1.3,
      y: anywhere ? Math.random() * this.height : -Math.random() * this.height * 0.35,
      speed: between(speed),
      length: between(length),
      alpha: between(alpha),
      lane: Math.random() ** 1.4,
      hits: Math.random() < 0.38,
    };
  }

  /** Ein Bild. `dt` in Millisekunden seit dem letzten, 0 friert den Regen ein. */
  draw(dt: number, scene: RainScene): void {
    const ctx = this.ctx;
    if (!ctx) return;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);

    const amount = Math.min(1, scene.rain / FULL_RAIN_MM_H);
    if (amount <= 0.001) {
      this.ripples = [];
      this.beads = [];
      return;
    }
    if (dt === 0) this.freeze(scene, amount);

    this.clock += dt / 1000;
    this.paintDrops(ctx, dt, scene, amount);
    this.dripFromBike(dt, scene, amount);
    this.paintRipples(ctx, dt, scene);
    this.paintBeads(ctx, dt, scene);
    if (scene.edgeX < this.width) this.paintRunners(ctx, dt, scene, amount);
  }

  // ── Fallen ────────────────────────────────────────────────────────────────

  private paintDrops(
    ctx: CanvasRenderingContext2D,
    dt: number,
    { wind, edgeX, edgeY, groundY, camera }: RainScene,
    amount: number,
  ): void {
    const seconds = dt / 1000;
    const { clock, dpr } = this;
    // Böen: die Richtung schwankt, und dichtere Schwaden ziehen durchs Bild.
    const gust = 1 + 0.16 * Math.sin(clock * 0.9) + 0.09 * Math.sin(clock * 2.3 + 1);
    const slant = Math.min(0.55, wind / 110) * gust;
    const angle = Math.atan(slant);
    const cos = Math.cos(angle) * dpr;
    const sin = Math.sin(angle) * dpr;
    const active = Math.ceil(this.drops.length * Math.pow(amount, 0.8));
    const roadDepth = Math.max(0, Math.min(edgeY, this.height) - groundY);

    for (let i = 0; i < active; i++) {
      const drop = this.drops[i];
      const look = DEPTHS[drop.depth];
      const before = drop.y;
      drop.y += drop.speed * seconds;
      drop.x -= drop.speed * slant * seconds;

      if (drop.depth === 'bike') {
        if (drop.hits && drop.x < edgeX && dt > 0) {
          const top = camera.y + bikeTop((drop.x - camera.x) / camera.scale) * camera.scale;
          // Nur beim Durchgang: ein Tropfen, der unter dem Oberrohr entstand, fällt weiter.
          if (before < top && drop.y >= top) {
            this.splash(drop.x, top, 1);
            Object.assign(drop, this.spawn(false));
            continue;
          }
        }
        const floor = groundY + drop.lane * roadDepth;
        if (drop.y > floor) {
          if (dt > 0 && drop.x < edgeX) this.land(drop.x, floor, drop.lane);
          Object.assign(drop, this.spawn(false));
          continue;
        }
      } else if (drop.y - drop.length > (drop.depth === 'far' ? groundY : this.height)) {
        Object.assign(drop, this.spawn(false));
        continue;
      }
      if (drop.x < -80) drop.x += this.width * 1.3;
      if (drop.x > edgeX + 40 || drop.y - drop.length > edgeY || drop.y < 0) continue;
      // Der ferne Schleier endet am Gras, nicht auf der Straße davor.
      if (drop.depth === 'far' && drop.y > groundY) continue;

      const swell = 0.72 + 0.28 * Math.sin(drop.x * 0.006 + clock * 1.5);
      ctx.globalAlpha = drop.alpha * swell;
      ctx.setTransform(cos, sin, -sin, cos, drop.x * dpr, drop.y * dpr);
      ctx.drawImage(
        look.soft ? this.soft : this.sharp,
        -look.width / 2,
        -drop.length,
        look.width,
        drop.length,
      );
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
  }

  // ── Aufschlagen ───────────────────────────────────────────────────────────

  /** Auf der Straße: ein Ring, und wer nah genug ist, spritzt. */
  private land(x: number, y: number, lane: number): void {
    if (this.ripples.length < MAX_RIPPLES) {
      this.ripples.push({ x, y, size: 7 + lane * 17, age: 0 });
    }
    if (Math.random() < 0.6) this.splash(x, y, 0.7 + lane * 0.6);
  }

  private splash(x: number, y: number, strength: number): void {
    const count = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < count && this.beads.length < MAX_BEADS; i++) {
      this.beads.push({
        x,
        y: y - 1,
        vx: (Math.random() - 0.5) * 150 * strength,
        vy: -(60 + Math.random() * 130) * strength,
        age: 0,
        life: 130 + Math.random() * 170,
        drips: false,
      });
    }
  }

  /** Von Sattel, Lenker und Tretlager löst sich ab und zu ein Tropfen. */
  private dripFromBike(dt: number, { camera }: RainScene, amount: number): void {
    DRIP_POINTS.forEach((point, i) => {
      this.nextDrip[i] -= dt;
      if (this.nextDrip[i] > 0) return;
      this.nextDrip[i] = (280 + Math.random() * 900) / Math.max(amount, 0.25);
      this.beads.push({
        x: camera.x + point.x * camera.scale,
        y: camera.y + point.y * camera.scale,
        vx: 0,
        vy: 10,
        age: 0,
        life: 2000,
        drips: true,
      });
    });
  }

  private paintRipples(ctx: CanvasRenderingContext2D, dt: number, { edgeY }: RainScene): void {
    ctx.lineWidth = 1;
    this.ripples = this.ripples.filter((ripple) => {
      ripple.age += dt;
      const grown = ripple.age / RIPPLE_MS;
      if (grown >= 1 || ripple.y > edgeY) return false;
      const radius = 1.5 + ripple.size * Math.sqrt(grown);
      ctx.strokeStyle = `rgba(${WATER}, ${(0.55 * (1 - grown) ** 1.5).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(ripple.x, ripple.y, radius, radius * 0.27, 0, 0, 2 * Math.PI);
      if (grown > 0.3) {
        ctx.moveTo(ripple.x + radius * 0.5, ripple.y);
        ctx.ellipse(ripple.x, ripple.y, radius * 0.5, radius * 0.13, 0, 0, 2 * Math.PI);
      }
      ctx.stroke();
      return true;
    });
  }

  private paintBeads(ctx: CanvasRenderingContext2D, dt: number, scene: RainScene): void {
    const seconds = dt / 1000;
    ctx.lineCap = 'round';
    this.beads = this.beads.filter((bead) => {
      bead.age += dt;
      bead.vy += GRAVITY * seconds;
      bead.x += bead.vx * seconds;
      bead.y += bead.vy * seconds;
      if (bead.age >= bead.life || bead.x > scene.edgeX + 10) return false;
      if (bead.drips && bead.y > scene.groundY) {
        this.land(bead.x, scene.groundY + 2, 0.1);
        return false;
      }
      const fade = bead.drips ? 0.85 : 1 - bead.age / bead.life;
      ctx.strokeStyle = `rgba(${WATER}, ${(0.9 * fade).toFixed(3)})`;
      ctx.lineWidth = bead.drips ? 1.8 : 1.3;
      ctx.beginPath();
      ctx.moveTo(bead.x, bead.y);
      ctx.lineTo(bead.x - bead.vx * 0.012, bead.y - bead.vy * 0.018);
      ctx.stroke();
      return true;
    });
  }

  /** Der Regen endet an der Trennlinie, also läuft dort Wasser hinab. */
  private paintRunners(
    ctx: CanvasRenderingContext2D,
    dt: number,
    { edgeX }: RainScene,
    amount: number,
  ): void {
    const count = Math.ceil(this.runners.length * amount);
    for (const runner of this.runners.slice(0, count)) {
      // Ein Tropfen an der Scheibe: er stockt, sammelt sich und schießt weiter.
      const pull = 0.25 + Math.max(0, Math.sin(runner.y * 0.03 + runner.speed)) * 2.2;
      runner.y += (runner.speed * pull * dt) / 1000;
      if (runner.y > this.height + 60) runner.y = -20;
      const tail = 14 + pull * 26;
      const water = ctx.createLinearGradient(0, runner.y - tail, 0, runner.y);
      water.addColorStop(0, `rgba(${WATER}, 0)`);
      water.addColorStop(1, `rgba(${WATER}, 0.75)`);
      ctx.fillStyle = water;
      ctx.fillRect(edgeX - 2.5, runner.y - tail, 1.6, tail);
      ctx.fillStyle = `rgba(${WATER}, 0.95)`;
      ctx.beginPath();
      ctx.ellipse(edgeX - 2, runner.y, 1.9, 2.8, 0, 0, 2 * Math.PI);
      ctx.fill();
    }
  }

  /** Standbild: Ringe und Spritzer gleich mitten im Aufschlag. */
  private freeze({ edgeX, edgeY, groundY, camera }: RainScene, amount: number): void {
    if (this.ripples.length > 0) return;
    const roadDepth = Math.max(0, Math.min(edgeY, this.height) - groundY);
    for (let i = 0; i < 34 * amount; i++) {
      const lane = Math.random();
      const age = Math.random() * RIPPLE_MS * 0.8;
      this.ripples.push({
        x: Math.random() * edgeX,
        y: groundY + lane * roadDepth,
        size: 7 + lane * 17,
        age,
      });
      const u = Math.random() * 1730;
      this.splash(camera.x + u * camera.scale, camera.y + bikeTop(u) * camera.scale, 1);
    }
    for (const bead of this.beads) {
      bead.age = 40;
      bead.x += bead.vx * 0.05;
      bead.y += bead.vy * 0.05;
    }
  }
}
