import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

import { Icon } from '../../../../shared/components/icon/icon';
import { GpsFix, Theme } from '../../../app-radcomputer/core/models';
import { MapCamera, cameraAt, clampZoom } from '../../../app-radcomputer/nav/map-camera';
import { MapCanvas } from '../../../app-radcomputer/nav/map-canvas';
import { buildRoute } from '../../../app-radcomputer/nav/route-builder';
import { LatLon, LiveRide } from '../../models/live.models';
import { along, between, easeOut } from './follow';

/** Nah genug für Straßennamen, weit genug für den nächsten Ort. */
const CLOSE_ZOOM = 14.5;
/** So lange gleitet der Pfeil zur neuen Stelle (ms). */
const GLIDE_MS = 1400;
/** Die erste Zeichnung der Spur, und der Schwenk zwischen Übersicht und Fahrer (ms). */
const DRAW_MS = 1700;
const FLY_MS = 600;

type View = 'all' | 'close' | 'free';

/**
 * Die Karte der Zuschauer. Zeigt erst die ganze Fahrt, auf Wunsch den Fahrer aus der Nähe und folgt
 * ihm dann. Was neu dazukommt, fährt der Pfeil ab, statt zu springen.
 */
@Component({
  selector: 'app-live-map',
  imports: [MapCanvas, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <rc-map
      #map
      tileStyle="kudos"
      [theme]="theme()"
      [route]="route()"
      [trail]="trail()"
      [position]="position()"
      [heading]="heading()"
      [padding]="48"
      [foot]="56"
      [camera]="camera()"
      (cameraChange)="onGesture($event)"
      [label]="label()"
    />
    <div class="tools">
      <button type="button" class="tool" (click)="zoom(1)" aria-label="Näher heran" i18n-aria-label>
        <app-icon name="plus" [size]="20" />
      </button>
      <button type="button" class="tool" (click)="zoom(-1)" aria-label="Weiter weg" i18n-aria-label>
        <app-icon name="minus" [size]="20" />
      </button>
    </div>
    @if (shown()) {
      <button type="button" class="tool wide" (click)="toggle()">
        @if (view() === 'all') {
          <ng-container i18n>Nah heran</ng-container>
        } @else {
          <ng-container i18n>Ganze Strecke</ng-container>
        }
      </button>
    }
    <small class="credit">{{ map.attribution() }}</small>
  `,
  styleUrl: './live-map.css',
})
export class LiveMap {
  readonly ride = input.required<LiveRide>();
  /** Was die Karte zeigt, als Satz für den Screenreader. */
  readonly label = input.required<string>();

  private readonly map = viewChild.required(MapCanvas);
  private readonly still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly light = matchMedia('(prefers-color-scheme: light)');

  protected readonly theme = signal<Theme>(this.light.matches ? 'day' : 'night');
  protected readonly view = signal<View>('all');

  /** Die Stelle, an der der Pfeil gerade steht, und wie viel der Spur er schon gezogen hat. */
  protected readonly shown = signal<LatLon | null>(null);
  private readonly drawn = signal(0);

  private readonly routePoints = linkedSignal<LatLon[]>(() => this.ride().route);
  protected readonly route = computed(() => {
    const points = this.routePoints();
    return points.length > 1 ? buildRoute('', points, { cues: [] }) : null;
  });
  protected readonly trail = computed<LatLon[]>(() => {
    const line = this.ride().track.slice(0, this.drawn());
    const at = this.shown();
    return at ? [...line, at] : line;
  });
  protected readonly position = computed<GpsFix | null>(() => {
    const at = this.shown();
    return at && this.ride().here
      ? {
          lat: at[0],
          lon: at[1],
          alt: null,
          acc: null,
          altAcc: null,
          speed: null,
          heading: null,
          t: 0,
        }
      : null;
  });
  protected readonly heading = computed(() => this.ride().heading);

  private readonly closeZoom = signal(CLOSE_ZOOM);
  private readonly free = signal<MapCamera | null>(null);
  private readonly flight = signal<{ from: MapCamera; t: number } | null>(null);
  private readonly goal = computed<MapCamera | null>(() => {
    const at = this.shown();
    if (this.view() === 'free') return this.free();
    if (this.view() === 'close' && at) return cameraAt(at[0], at[1], this.closeZoom());
    return this.map().overview();
  });
  protected readonly camera = computed(() => {
    const goal = this.goal();
    const flight = this.flight();
    return goal && flight ? between(flight.from, goal, easeOut(flight.t)) : goal;
  });

  private glideFrame = 0;
  private flightFrame = 0;
  private rideId: string | null = null;

  constructor() {
    const onScheme = (): void => this.theme.set(this.light.matches ? 'day' : 'night');
    this.light.addEventListener('change', onScheme);
    inject(DestroyRef).onDestroy(() => {
      this.light.removeEventListener('change', onScheme);
      cancelAnimationFrame(this.glideFrame);
      cancelAnimationFrame(this.flightFrame);
    });
    effect(() => {
      const ride = this.ride();
      untracked(() => this.glide(ride));
    });
  }

  /** Vom Pfeil aus über die neuen Punkte der Spur bis zur neuen Stelle. */
  private glide(ride: LiveRide): void {
    const fresh = ride.ride_id !== this.rideId;
    this.rideId = ride.ride_id;
    if (fresh) {
      this.drawn.set(0);
      this.shown.set(null);
      this.view.set('all');
    }
    const from = Math.min(this.drawn(), ride.track.length);
    const at = this.shown();
    const path = [...(at ? [at] : []), ...ride.track.slice(from)];
    if (ride.here) path.push(ride.here);
    cancelAnimationFrame(this.glideFrame);
    if (!path.length) return;
    const offset = at ? 1 : 0;
    const settle = (t: number): void => {
      const step = along(path, t);
      this.shown.set(step.at);
      this.drawn.set(Math.min(ride.track.length, from + Math.max(0, step.passed + 1 - offset)));
    };
    this.run(
      at ? GLIDE_MS : DRAW_MS,
      (t) => settle(easeOut(t)),
      (frame) => (this.glideFrame = frame),
    );
  }

  /** Ruft `step` je Bild mit dem Anteil der Zeit auf. Ohne Bewegung gleich mit dem Ende. */
  private run(ms: number, step: (t: number) => void, keep: (frame: number) => void): void {
    if (this.still) {
      step(1);
      return;
    }
    const start = performance.now();
    const frame = (now: number): void => {
      const t = Math.min(1, Math.max(0, (now - start) / ms));
      step(t);
      if (t < 1) keep(requestAnimationFrame(frame));
    };
    frame(start);
  }

  protected toggle(): void {
    if (this.view() === 'all') this.closeZoom.set(CLOSE_ZOOM);
    this.go(this.view() === 'all' ? 'close' : 'all');
  }

  /** Aus der Übersicht führt jeder Schritt zum Fahrer, sonst läge er beim Zoomen gleich daneben. */
  protected zoom(by: number): void {
    const now = this.camera();
    if (!now) return;
    if (this.view() === 'free') {
      this.fly(() => this.free.set({ ...now, zoom: clampZoom(now.zoom + by) }));
      return;
    }
    this.fly(() => {
      this.closeZoom.set(clampZoom(now.zoom + by));
      this.view.set('close');
    });
  }

  private go(view: View): void {
    this.fly(() => this.view.set(view));
  }

  private fly(change: () => void): void {
    const from = this.camera();
    change();
    cancelAnimationFrame(this.flightFrame);
    if (!from) return;
    this.run(
      FLY_MS,
      (t) => this.flight.set(t < 1 ? { from, t } : null),
      (frame) => (this.flightFrame = frame),
    );
  }

  protected onGesture(camera: MapCamera | null): void {
    if (!camera) return;
    cancelAnimationFrame(this.flightFrame);
    this.flight.set(null);
    this.free.set(camera);
    this.view.set('free');
  }
}
