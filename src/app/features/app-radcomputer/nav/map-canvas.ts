import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  model,
  signal,
  viewChild,
} from '@angular/core';

import { mercX, mercY } from '../core/geo';
import { GpsFix, MapStyle, Theme } from '../core/models';
import { WindReading } from '../core/wind';
import { BikeTiles } from './bike-map/bike-tiles';
import { PlacedTile, drawBikeMap } from './bike-map/draw-bike-map';
import { MAX_TILE_ZOOM, TileId } from './bike-map/tile-grid';
import { BIKE_MAP_ATTRIBUTION } from './bike-map/tile-source';
import {
  MapCamera,
  MercBounds,
  ScreenPoint,
  TILE,
  Viewport,
  fitCamera,
  panCamera,
  pinchCamera,
  twist,
  worldToScreen,
  zoomAt,
} from './map-camera';
import { NavRoute } from './nav-models';
import { routeWindRuns } from './route-wind';

const MAX_TILES = 160;
/** So weit darf ein Finger wandern, bevor aus dem Tipp ein Verschieben wird (px). */
const TAP_SLOP = 8;
/** Erst ab dieser Verdrehung dreht die Karte (Grad), sonst kippt sie beim Zoomen mit. */
const ROTATE_START_DEG = 12;
/** Unterhalb dieser Stufe nur noch Start und Ziel, sonst wird die Übersicht zur Perlenkette. */
const CUE_MIN_ZOOM = 13;

interface Gesture {
  /** Kamera und Fingerpositionen zu Beginn bzw. seit dem letzten Fingerwechsel */
  cam: MapCamera;
  pts: ScreenPoint[];
  rotating: boolean;
}

interface TileSource {
  url: (z: number, x: number, y: number) => string;
  /** Darüber werden die Kacheln dieser Stufe vergrößert statt neu geladen. */
  maxZoom: number;
  attribution: string;
}

/** So viele Kacheln hintereinander müssen scheitern, bis die eigene Karte einspringt. */
const RASTER_GIVES_UP = 3;
/** Danach fragt sie den Bilddienst wieder, falls der Browser das Netz nicht von selbst meldet. */
const RASTER_RETRY_MS = 60_000;

/** Lastverteilung über die Unterdomains a/b/c, gleichmäßig je Kachel. */
const sub = (x: number, y: number): string => 'abc'[(x + y) % 3];

/**
 * Kartenbilder ohne API-Schlüssel. CyclOSM zeigt Radwege, Radstreifen, Belag und
 * Radinfrastruktur; OpenTopoMap Höhenlinien und Schummerung für Gravel und Gelände.
 */
const TILE_SOURCES: Record<Exclude<MapStyle, 'kudos'>, TileSource> = {
  osm: {
    url: (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`,
    maxZoom: 19,
    attribution: '© OpenStreetMap',
  },
  cyclosm: {
    url: (z, x, y) =>
      `https://${sub(x, y)}.tile-cyclosm.openstreetmap.fr/cyclosm/${z}/${x}/${y}.png`,
    maxZoom: 20,
    attribution: '© OpenStreetMap · CyclOSM',
  },
  topo: {
    url: (z, x, y) => `https://${sub(x, y)}.tile.opentopomap.org/${z}/${x}/${y}.png`,
    maxZoom: 17,
    attribution: '© OpenStreetMap · SRTM · OpenTopoMap',
  },
};

/**
 * Karte auf zwei Canvas-Ebenen: unten das Kartenbild, oben Route und Standort. Das Bild ist die
 * eigene Karte (`bike-map`) oder kommt als Bildkacheln von einem Dienst (nachts per CSS-Filter
 * abgedunkelt). Ohne Netz springt immer die eigene Karte ein, und fehlt auch die, bleibt die
 * Routenlinie.
 *
 * Was sie zeigt, bestimmt `camera`; ohne Kamera zeigt sie die ganze Route. Ein Finger
 * verschiebt, zwei zoomen und drehen, das Mausrad zoomt. Jede Geste setzt `camera` und
 * meldet sie über `cameraChange`, die Seite entscheidet, was daraus folgt.
 */
@Component({
  selector: 'rc-map',
  template: `
    <canvas #tiles class="tiles" [class.night]="rasterNight()" aria-hidden="true"></canvas>
    <canvas #overlay role="img" [attr.aria-label]="label()"></canvas>
  `,
  styles: `
    :host {
      position: relative;
      display: block;
      overflow: hidden;
      background: var(--panel);
    }
    :host(.interactive) {
      touch-action: none;
      cursor: grab;
    }
    canvas {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
    }
    .tiles.night {
      filter: invert(1) hue-rotate(180deg) brightness(0.8) contrast(0.9);
    }
  `,
  host: {
    '[class.interactive]': 'interactive()',
    '(pointerdown)': 'onPointerDown($event)',
    '(pointermove)': 'onPointerMove($event)',
    '(pointerup)': 'onPointerUp($event)',
    '(pointercancel)': 'onPointerUp($event)',
    '(wheel)': 'onWheel($event)',
    '(click)': 'onClick($event)',
  },
})
export class MapCanvas {
  readonly route = input<NavRoute | null>(null);
  /**
   * Die gefahrene Spur, für alle, die zusehen: sie ist dann die kräftige Linie, und die geplante
   * Strecke läuft gestrichelt voraus.
   */
  readonly trail = input<readonly (readonly [lat: number, lon: number])[] | null>(null);
  /** Bis zu diesem Routenpunkt ist die Strecke schon gefahren. */
  readonly passedIndex = input(0);
  readonly position = input<GpsFix | null>(null);
  /** Kurs des Standortpfeils in Grad; die Drehung der Karte steckt in `camera`. */
  readonly heading = input<number | null>(null);
  /** Färbt die restliche Strecke: rot Gegenwind, grün Rückenwind. `null` = einfarbig. */
  readonly wind = input<WindReading | null>(null);
  /** `null` = die ganze Route, Norden oben. */
  readonly camera = model<MapCamera | null>(null);
  readonly interactive = input(true);
  readonly showTiles = input(true);
  readonly tileStyle = input<MapStyle>('cyclosm');
  readonly theme = input<Theme>('night');
  readonly label = input($localize`Karte`);
  /** Rand um die Übersicht (px). */
  readonly padding = input(32);
  /** So viel verdecken Knöpfe am unteren Rand: die Übersicht rückt darüber (px). */
  readonly foot = input(0);

  private readonly bikeTiles = inject(BikeTiles);
  /** Der Bilddienst antwortet nicht, die eigene Karte springt ein. */
  private readonly rasterDown = signal(false);
  private rasterErrors = 0;
  private rasterRetry: ReturnType<typeof setTimeout> | null = null;
  private readonly raster = computed<TileSource | null>(() => {
    const style = this.tileStyle();
    return style === 'kudos' || this.rasterDown() ? null : TILE_SOURCES[style];
  });
  protected readonly rasterNight = computed(() => !!this.raster() && this.theme() === 'night');
  /** Wem die gezeigte Karte zu verdanken ist; die Seite stellt es an den Rand. */
  readonly attribution = computed(() => this.raster()?.attribution ?? BIKE_MAP_ATTRIBUTION);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly tilesRef = viewChild.required<ElementRef<HTMLCanvasElement>>('tiles');
  private readonly overlayRef = viewChild.required<ElementRef<HTMLCanvasElement>>('overlay');
  private readonly size = signal({ w: 0, h: 0, dpr: 1 });
  private readonly tilesLoaded = signal(0);
  private readonly tileCache = new Map<string, HTMLImageElement>();
  private frame = 0;
  /** Die zuletzt gezeichnete Kamera: davon geht jede Geste aus, auch in der Übersicht. */
  private lastCamera: MapCamera | null = null;
  private readonly pointers = new Map<number, ScreenPoint>();
  private gesture: Gesture | null = null;
  private downAt: ScreenPoint | null = null;
  /** Nach einem Verschieben ist das folgende `click` kein Tipp auf die Karte. */
  private moved = false;

  /** Routenpunkte einmal in Mercator umrechnen, nicht bei jedem Bild. */
  private readonly projected = computed(() => {
    const route = this.route();
    if (!route) return null;
    const out = new Float64Array(route.points.length * 2);
    route.points.forEach((p, i) => {
      out[2 * i] = mercX(p.lon);
      out[2 * i + 1] = mercY(p.lat);
    });
    return out;
  });

  private readonly projectedTrail = computed(() => {
    const trail = this.trail();
    if (!trail) return null;
    const out = new Float64Array(trail.length * 2);
    trail.forEach(([lat, lon], i) => {
      out[2 * i] = mercX(lon);
      out[2 * i + 1] = mercY(lat);
    });
    return out;
  });

  private readonly windRuns = computed(() => {
    const route = this.route();
    const wind = this.wind();
    return route && wind ? routeWindRuns(route.points, wind.direction_deg, wind.speed_kmh) : [];
  });

  private readonly bounds = computed<MercBounds | null>(() => {
    const b = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    for (const m of [this.projected(), this.projectedTrail()]) {
      for (let i = 0; m && i < m.length; i += 2) {
        b.minX = Math.min(b.minX, m[i]);
        b.maxX = Math.max(b.maxX, m[i]);
        b.minY = Math.min(b.minY, m[i + 1]);
        b.maxY = Math.max(b.maxY, m[i + 1]);
      }
    }
    return b.minX <= b.maxX ? b : null;
  });

  /** Route und Spur ganz im Bild, `null`, solange es keine gibt. */
  readonly overview = computed<MapCamera | null>(() => {
    const bounds = this.bounds();
    const { w, h } = this.size();
    if (!bounds || !w || !h) return null;
    const free = Math.max(1, h - this.foot());
    return { ...fitCamera(bounds, { w, h: free }, this.padding()), anchorY: free / 2 / h };
  });

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const el = this.host.nativeElement;
      const measure = (): void =>
        this.size.set({
          w: el.clientWidth,
          h: el.clientHeight,
          dpr: Math.min(3, window.devicePixelRatio || 1),
        });
      const observer = new ResizeObserver(measure);
      observer.observe(el);
      measure();
      const online = (): void => this.tryRaster();
      window.addEventListener('online', online);
      destroyRef.onDestroy(() => {
        observer.disconnect();
        window.removeEventListener('online', online);
        if (this.rasterRetry) clearTimeout(this.rasterRetry);
        cancelAnimationFrame(this.frame);
      });
    });

    effect(() => {
      // Alles lesen, was das Bild bestimmt: jede Änderung zeichnet neu.
      this.projected();
      this.projectedTrail();
      this.padding();
      this.foot();
      this.windRuns();
      this.passedIndex();
      this.position();
      this.heading();
      this.camera();
      this.showTiles();
      this.raster();
      this.theme();
      this.size();
      this.tilesLoaded();
      this.bikeTiles.version();
      if (!this.frame) this.frame = requestAnimationFrame(() => this.draw());
    });
  }

  private tile(source: TileSource, z: number, x: number, y: number): HTMLImageElement {
    const src = source.url(z, x, y);
    let img = this.tileCache.get(src);
    if (!img) {
      img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        this.rasterErrors = 0;
        this.tilesLoaded.update((n) => n + 1);
      };
      img.onerror = () => this.rasterFailed(src);
      img.src = src;
      this.tileCache.set(src, img);
      if (this.tileCache.size > MAX_TILES) {
        const oldest = this.tileCache.keys().next().value;
        if (oldest !== undefined) this.tileCache.delete(oldest);
      }
    }
    return img;
  }

  private rasterFailed(src: string): void {
    this.tileCache.delete(src);
    this.rasterErrors += 1;
    if (this.rasterErrors < RASTER_GIVES_UP || this.rasterDown()) return;
    this.rasterDown.set(true);
    this.rasterRetry = setTimeout(() => this.tryRaster(), RASTER_RETRY_MS);
  }

  private tryRaster(): void {
    if (this.rasterRetry) clearTimeout(this.rasterRetry);
    this.rasterRetry = null;
    this.rasterErrors = 0;
    this.rasterDown.set(false);
  }

  /** Die Kacheln der eigenen Karte für diesen Ausschnitt, zur Not in gröberer Stufe. */
  private bikeTilesFor(cam: MapCamera, view: Viewport): PlacedTile[] {
    // Eine Kachel ist für 512 Pixel gezeichnet, also eine Stufe gröber als die der Bilddienste.
    const z = Math.max(0, Math.min(Math.round(cam.zoom) - 1, MAX_TILE_ZOOM));
    const n = 2 ** z;
    const size = (TILE * 2 ** cam.zoom) / n;
    const reach = Math.hypot(view.w, view.h) / size;
    const ids: TileId[] = [];
    for (let x = Math.floor(cam.x * n - reach); x <= Math.floor(cam.x * n + reach); x++) {
      for (let y = Math.floor(cam.y * n - reach); y <= Math.floor(cam.y * n + reach); y++) {
        if (x < 0 || y < 0 || x >= n || y >= n) continue;
        // Umkreis der Kachel gegen das Bild, das stimmt auch gedreht.
        const mid = worldToScreen(cam, view, (x + 0.5) / n, (y + 0.5) / n);
        const r = size * Math.SQRT1_2;
        if (mid.x > -r && mid.y > -r && mid.x < view.w + r && mid.y < view.h + r) {
          ids.push({ z, x, y });
        }
      }
    }
    return this.bikeTiles.take(ids);
  }

  private draw(): void {
    this.frame = 0;
    const { w, h, dpr } = this.size();
    if (!w || !h) return;
    const tilesEl = this.tilesRef().nativeElement;
    const overlayEl = this.overlayRef().nativeElement;
    for (const el of [tilesEl, overlayEl]) {
      if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
        el.width = Math.round(w * dpr);
        el.height = Math.round(h * dpr);
      }
    }
    const tctx = tilesEl.getContext('2d');
    const ctx = overlayEl.getContext('2d');
    if (!tctx || !ctx) return;
    tctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    tctx.clearRect(0, 0, w, h);
    ctx.clearRect(0, 0, w, h);

    const route = this.route();
    const pos = this.position();
    const cam = this.effectiveCamera();
    this.lastCamera = cam;
    if (!cam) return;

    const z = cam.zoom;
    const scale = TILE * 2 ** z;
    const cx = cam.x * scale;
    const cy = cam.y * scale;
    const rot = (-cam.bearing * Math.PI) / 180;
    const ox = w / 2;
    const oy = h * cam.anchorY;
    const radius = Math.hypot(Math.max(ox, w - ox), Math.max(oy, h - oy));
    const css = getComputedStyle(this.host.nativeElement);
    const fg = css.getPropertyValue('--fg').trim() || '#fff';
    const bg = css.getPropertyValue('--bg').trim() || '#000';
    const muted = css.getPropertyValue('--muted').trim() || '#999';
    const head = css.getPropertyValue('--head').trim() || '#ff5a4e';
    const tail = css.getPropertyValue('--tail').trim() || '#3ddc84';

    const source = this.raster();
    if (this.showTiles() && !source) {
      drawBikeMap(tctx, { w, h }, dpr, cam, this.bikeTilesFor(cam, { w, h }), this.theme(), {
        line: route ? this.projected() : this.projectedTrail(),
        dot: pos && { x: mercX(pos.lon), y: mercY(pos.lat) },
      });
    } else if (this.showTiles() && source) {
      // Kachelstufe gerundet (Pinch liefert Bruchteile); über der höchsten Stufe des
      // Dienstes die Kacheln darunter vergrößern.
      const tz = Math.max(0, Math.min(Math.round(z), source.maxZoom));
      const size = TILE * 2 ** (z - tz);
      tctx.translate(ox, oy);
      tctx.rotate(rot);
      const n = 2 ** tz;
      for (
        let tx = Math.floor((cx - radius) / size);
        tx <= Math.floor((cx + radius) / size);
        tx++
      ) {
        for (
          let ty = Math.floor((cy - radius) / size);
          ty <= Math.floor((cy + radius) / size);
          ty++
        ) {
          if (ty < 0 || ty >= n) continue;
          const img = this.tile(source, tz, ((tx % n) + n) % n, ty);
          // Ein Pixel Überlappung verdeckt die Nähte beim Drehen.
          if (img.complete && img.naturalWidth)
            tctx.drawImage(img, tx * size - cx, ty * size - cy, size + 1, size + 1);
        }
      }
    }

    ctx.translate(ox, oy);
    ctx.rotate(rot);
    const lim = radius + 40;
    const strokeLine =
      (m: Float64Array) =>
      (from: number, to: number, color: string, width: number, dash: number[]): void => {
        ctx.beginPath();
        let pen = false;
        for (let i = from; i < to; i++) {
          const ax = m[2 * i] * scale - cx;
          const ay = m[2 * i + 1] * scale - cy;
          const bx = m[2 * i + 2] * scale - cx;
          const by = m[2 * i + 3] * scale - cy;
          if (
            (ax < -lim && bx < -lim) ||
            (ax > lim && bx > lim) ||
            (ay < -lim && by < -lim) ||
            (ay > lim && by > lim)
          ) {
            pen = false;
            continue;
          }
          if (!pen) ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
          pen = true;
        }
        ctx.setLineDash(dash);
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.stroke();
      };
    const m = this.projected();
    const trail = this.projectedTrail();
    if (route && m) {
      const last = route.points.length - 1;
      const passed = Math.min(this.passedIndex(), last);
      const stroke = strokeLine(m);
      if (trail) {
        stroke(0, last, bg, 7, []);
        stroke(0, last, fg, 3, [1, 8]);
      } else {
        // Gefahrener Teil gestrichelt und blasser, der Rest kräftig mit Rand in Hintergrundfarbe.
        stroke(0, passed, bg, 8, []);
        stroke(0, passed, muted, 4, [2, 9]);
        stroke(passed, last, bg, 10, []);
        stroke(passed, last, fg, 5, []);
      }
      // Seitenwind bleibt in der Grundfarbe der Linie.
      for (const run of this.windRuns()) {
        const from = Math.max(run.from, passed);
        if (run.kind === 'cross' || from >= run.to) continue;
        stroke(from, run.to, run.kind === 'head' ? head : tail, 5, []);
      }

      ctx.setLineDash([]);
      if (passed === 0 && !trail) {
        // Start als Ring: in der Übersicht sieht man, wo die Route beginnt.
        const x = m[0] * scale - cx;
        const y = m[1] * scale - cy;
        ctx.beginPath();
        ctx.arc(x, y, 9, 0, Math.PI * 2);
        ctx.fillStyle = bg;
        ctx.fill();
        ctx.strokeStyle = fg;
        ctx.lineWidth = 4;
        ctx.stroke();
      }
      const showCues = z >= CUE_MIN_ZOOM;
      for (const cue of route.cues) {
        if (cue.index <= passed) continue;
        if (!showCues && cue.kind !== 'arrive') continue;
        const x = m[2 * cue.index] * scale - cx;
        const y = m[2 * cue.index + 1] * scale - cy;
        if (Math.abs(x) > lim || Math.abs(y) > lim) continue;
        const end = cue.kind === 'arrive';
        ctx.beginPath();
        ctx.arc(x, y, end ? 10 : 6, 0, Math.PI * 2);
        ctx.fillStyle = end ? fg : bg;
        ctx.fill();
        ctx.strokeStyle = end ? bg : fg;
        ctx.lineWidth = 3;
        ctx.stroke();
      }
    }

    if (trail) {
      const stroke = strokeLine(trail);
      stroke(0, trail.length / 2 - 1, bg, 10, []);
      stroke(0, trail.length / 2 - 1, fg, 5, []);
      ctx.setLineDash([]);
    }

    if (pos) {
      // Standortpfeil in Kursrichtung, relativ zur Drehung der Karte: bei Fahrtrichtung
      // oben zeigt er also nach oben.
      const at = worldToScreen(cam, { w, h }, mercX(pos.lon), mercY(pos.lat));
      const heading = this.heading();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.translate(at.x, at.y);
      if (heading != null) ctx.rotate(((heading - cam.bearing) * Math.PI) / 180);
      ctx.beginPath();
      ctx.moveTo(0, -17);
      ctx.lineTo(12, 13);
      ctx.lineTo(0, 6);
      ctx.lineTo(-12, 13);
      ctx.closePath();
      ctx.lineJoin = 'round';
      if (trail) {
        // Zuschauer suchen ihn aus der Übersicht heraus: ein Schild statt nur einer Spitze.
        ctx.strokeStyle = bg;
        ctx.lineWidth = 11;
        ctx.stroke();
        ctx.strokeStyle = fg;
        ctx.lineWidth = 6;
        ctx.stroke();
      }
      ctx.fillStyle = css.getPropertyValue('--here').trim() || fg;
      ctx.fill();
      if (trail) return;
      ctx.strokeStyle = bg;
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }

  /** Gesetzte Kamera, sonst die ganze Route, sonst der Standort. */
  private effectiveCamera(): MapCamera | null {
    const cam = this.camera() ?? this.overview();
    if (cam) return cam;
    const pos = this.position();
    return pos
      ? { x: mercX(pos.lon), y: mercY(pos.lat), zoom: 16, bearing: 0, anchorY: 0.5 }
      : null;
  }

  private local(event: PointerEvent | WheelEvent): ScreenPoint {
    const rect = this.host.nativeElement.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  /** Neuer Ausgangspunkt, sobald ein Finger dazukommt oder geht: sonst springt die Karte. */
  private rebase(rotating = false): void {
    const cam = this.lastCamera;
    this.gesture =
      cam && this.pointers.size ? { cam, pts: [...this.pointers.values()], rotating } : null;
  }

  private emit(cam: MapCamera): void {
    this.lastCamera = cam;
    this.camera.set(cam);
  }

  protected onPointerDown(event: PointerEvent): void {
    if (!this.interactive() || (event.pointerType === 'mouse' && event.button !== 0)) return;
    this.host.nativeElement.setPointerCapture?.(event.pointerId);
    const p = this.local(event);
    this.pointers.set(event.pointerId, p);
    if (this.pointers.size === 1) {
      this.downAt = p;
      this.moved = false;
    } else {
      this.moved = true;
    }
    this.rebase();
  }

  protected onPointerMove(event: PointerEvent): void {
    if (!this.pointers.has(event.pointerId)) return;
    const p = this.local(event);
    this.pointers.set(event.pointerId, p);
    if (!this.moved) {
      const start = this.downAt ?? p;
      if (Math.hypot(p.x - start.x, p.y - start.y) < TAP_SLOP) return;
      this.moved = true;
      // Von der aktuellen Kamera aus: Sie kann seit dem Aufsetzen nachgeführt worden sein.
      if (this.gesture && this.lastCamera) this.gesture.cam = this.lastCamera;
    }
    const g = this.gesture;
    if (!g) return;
    const { w, h } = this.size();
    const view = { w, h };
    const pts = [...this.pointers.values()];
    if (pts.length < 2 || g.pts.length < 2) {
      this.emit(panCamera(g.cam, view, g.pts[0], pts[0]));
      return;
    }
    const from: [ScreenPoint, ScreenPoint] = [g.pts[0], g.pts[1]];
    const to: [ScreenPoint, ScreenPoint] = [pts[0], pts[1]];
    this.emit(pinchCamera(g.cam, view, from, to, g.rotating));
    // Ab der Schwelle dreht die Karte mit, von hier an ohne Sprung.
    if (!g.rotating && Math.abs(twist(from, to)) > (ROTATE_START_DEG * Math.PI) / 180) {
      this.rebase(true);
    }
  }

  protected onPointerUp(event: PointerEvent): void {
    if (!this.pointers.delete(event.pointerId)) return;
    this.rebase(this.gesture?.rotating ?? false);
  }

  protected onWheel(event: WheelEvent): void {
    const cam = this.lastCamera;
    if (!this.interactive() || !cam) return;
    event.preventDefault();
    const { w, h } = this.size();
    // Eine Raste des Mausrads (100) ist eine halbe Zoomstufe.
    this.emit(zoomAt(cam, { w, h }, this.local(event), -event.deltaY / 200));
  }

  /** Ein Verschieben endet nicht als Tipp: die Fahrtseite blendete sonst die Leiste ein. */
  protected onClick(event: MouseEvent): void {
    if (!this.moved) return;
    this.moved = false;
    event.stopPropagation();
  }
}
