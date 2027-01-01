import { IncomingFiles } from '../../../shared/services/incoming-files/incoming-files';
import { MeasurePipe } from '../../../shared/units/measure-pipe';
import {
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormField, form } from '@angular/forms/signals';
import { Router } from '@angular/router';

import { DemoDriver } from '../core/demo-driver';
import { fmtDistance, num } from '../core/format';
import { haversine } from '../core/geo';
import { Gps } from '../core/gps';
import { Heading } from '../core/heading';
import { Place } from '../core/models';
import { RideView } from '../core/ride-view';
import { SettingsStore } from '../core/settings-store';
import { Strava, StravaRoute } from '../core/strava';
import { Toasts } from '../core/toasts';
import { SubHeader } from '../menu/sub-header';
import { Geocoder } from './geocoder';
import { routeTerrain, terrainWords, thinOut } from './climbs';
import { ElevationProfile } from './elevation-profile';
import { MapPackLine } from './bike-map/map-pack-line';
import { MapPacks } from './bike-map/map-packs';
import { MapCanvas } from './map-canvas';
import { MapCamera } from './map-camera';
import { NavRoute } from './nav-models';
import { RouteGuide } from './route-guide';
import { RouteOutline, routeOutline } from './route-outline';
import { SavedPlaces } from './saved-places';
import { RC } from '../core/paths';

/** Erst ab diesem Abstand zum Routenstart ist er eine Angabe wert (m). */
const START_HINT_M = 150;
/** Kasten für den Umriss einer Strava-Route in der Liste (px) */
const OUTLINE_W = 56;
const OUTLINE_H = 44;

/** So viele Stützstellen zeichnet das Höhenprofil der Vorschau. */
const PROFILE_POINTS = 240;

interface PendingRoute {
  route: NavRoute;
  /** `new` wird gestartet, `demo` startet die Simulation mit, `current` läuft schon. */
  source: 'new' | 'demo' | 'current';
}

/**
 * Routen laden und Ziele wählen. Oben die Suche („Wohin?“), darunter die festen Ziele als
 * Schilder an einem Wegweiser-Mast (Luftlinie ab hier), dann die Strava-Routen mit ihrem
 * Umriss. Jede neue Route erscheint erst als Vorschau mit der ganzen Strecke; „Route
 * starten“ übernimmt sie und wechselt auf die Kartenseite.
 */
@Component({
  selector: 'rc-route-plan-page',
  imports: [FormField, SubHeader, MapCanvas, MapPackLine, ElevationProfile, MeasurePipe],
  templateUrl: './route-plan-page.html',
  styleUrl: './route-plan-page.css',
})
export class RoutePlanPage {
  protected signLabel(sign: { place: Place; distance: string | null }): string {
    const { name } = sign.place;
    return sign.distance ? $localize`${name}:name:, ${sign.distance}:distance: Luftlinie` : name;
  }

  protected readonly guide = inject(RouteGuide);
  protected readonly gps = inject(Gps);
  protected readonly places = inject(SavedPlaces);
  protected readonly demo = inject(DemoDriver);
  protected readonly strava = inject(Strava);
  private readonly geocoder = inject(Geocoder);
  private readonly toasts = inject(Toasts);
  private readonly router = inject(Router);
  private readonly view = inject(RideView);
  protected readonly settings = inject(SettingsStore);
  private readonly packs = inject(MapPacks);
  private readonly incoming = inject(IncomingFiles);
  protected readonly heading = inject(Heading);

  protected readonly fmtDistance = fmtDistance;
  protected readonly num = num;
  protected readonly searchModel = signal({ query: '', placeName: '' });
  protected readonly searchForm = form(this.searchModel);
  protected readonly results = signal<Place[] | null>(null);
  protected readonly searching = signal(false);

  protected readonly stravaRoutes = signal<StravaRoute[] | null>(null);
  protected readonly stravaMore = signal(false);
  protected readonly stravaLoading = signal<string | null>(null);
  /** Liste nicht geladen (offline, Strava down): steht in der Liste statt als Toast. */
  protected readonly stravaFailed = signal(false);
  private stravaPage = 1;

  /** „Bearbeiten“ am Mast: Schilder führen dann nicht, daneben steht „Löschen“. */
  protected readonly editing = signal(false);
  /** Das leere Schild am Mast ist zum Namensfeld aufgeklappt. */
  protected readonly adding = signal(false);
  private readonly placeInput = viewChild<ElementRef<HTMLInputElement>>('placeInput');

  /** Feste Ziele mit Luftlinie ab dem Standort, wie die km-Angabe auf einem Wegweiser. */
  protected readonly signs = computed(() => {
    const fix = this.gps.fix();
    return this.places.list().map((place) => ({
      place,
      distance: fix ? fmtDistance(haversine(fix.lat, fix.lon, place.lat, place.lon)) : null,
    }));
  });

  protected readonly outlines = computed(() => {
    const map = new Map<string, RouteOutline | null>();
    for (const r of this.stravaRoutes() ?? []) {
      map.set(r.id, r.polyline ? routeOutline(r.polyline, OUTLINE_W, OUTLINE_H) : null);
    }
    return map;
  });

  /** Route in der Vorschau; die laufende Führung bleibt bis zum Start unberührt. */
  protected readonly pending = signal<PendingRoute | null>(null);
  /** Von Hand verschobene Vorschau; `null` = die ganze Route. */
  protected readonly previewCamera = signal<MapCamera | null>(null);
  /** Zählt Ladevorgänge: eine späte Antwort verdrängt keine neuere Wahl. */
  private ticket = 0;

  private readonly terrain = computed(() => {
    const p = this.pending();
    return p ? routeTerrain(p.route.points) : null;
  });
  protected readonly terrainText = computed(() => terrainWords(this.terrain()));
  /** Höhenprofil der Vorschau, die Anstiege hell. Ohne Höhen in der Quelle bleibt es weg. */
  protected readonly previewTerrain = computed(() => {
    const t = this.terrain();
    if (!t) return null;
    const { lengthM, samples } = t.elevation;
    const top = t.climbs.reduce<(typeof t.climbs)[number] | null>(
      (max, c) => (max && max.gainM >= c.gainM ? max : c),
      null,
    );
    return {
      samples: thinOut(samples, PROFILE_POINTS),
      lit: t.climbs.map((c) => [c.startM / lengthM, c.endM / lengthM] as const),
      label: $localize`Höhenprofil: ${terrainWords(t).join(', ')}:x:.`,
      hardest: top
        ? $localize`${t.climbs.length > 1 ? $localize`Größter Anstieg` : $localize`Anstieg`}:x: nach ${fmtDistance(top.startM)}:startM:: ` +
          $localize`${fmtDistance(top.endM - top.startM)}:endM: mit ${num(top.grade)}:grade: %`
        : null,
    };
  });
  /** Liegt der Start einer geladenen Route woanders, steht in der Vorschau, wie weit. */
  protected readonly startDistance = computed(() => {
    const p = this.pending();
    const fix = this.gps.fix();
    if (!p || p.source === 'current' || !fix) return null;
    const start = p.route.points[0];
    const d = haversine(fix.lat, fix.lon, start.lat, start.lon);
    return d > START_HINT_M ? fmtDistance(d) : null;
  });

  constructor() {
    this.gps.start();
    if (!this.strava.guest()) void this.loadStravaList();
    effect(() => this.placeInput()?.nativeElement.focus());
    // Strecke aus einer anderen App oder von „Fahrt hinzufügen“: gleich in die Vorschau.
    effect(() => {
      if (!this.incoming.route()) return;
      untracked(() => {
        const file = this.incoming.takeRoute();
        if (file) void this.offer(() => this.guide.routeFromFile(file));
      });
    });
  }

  /** Auf die Kartenseite der Fahrt, mit der Karte wieder am Standort. */
  private showOnMap(): void {
    this.view.recenterMap();
    this.view.show('map');
    void this.router.navigateByUrl(RC.ride);
  }

  private openPreview(route: NavRoute, source: PendingRoute['source']): void {
    this.ticket += 1;
    this.previewCamera.set(null);
    this.pending.set({ route, source });
  }

  /** Lädt eine Route und zeigt sie zur Vorschau, sofern inzwischen nichts anderes gewählt wurde. */
  private async offer(load: () => Promise<NavRoute | null>): Promise<void> {
    const ticket = ++this.ticket;
    const route = await load();
    if (route && ticket === this.ticket) this.openPreview(route, 'new');
  }

  protected viewCurrent(): void {
    const route = this.guide.route();
    if (route) this.openPreview(route, 'current');
  }

  protected closePreview(): void {
    this.ticket += 1;
    this.pending.set(null);
  }

  protected startPending(): void {
    const p = this.pending();
    if (!p) return;
    this.packs.takeAlong(p.route);
    if (p.source === 'new') this.guide.start(p.route);
    else if (p.source === 'demo') this.demo.loadSampleRoute(p.route);
    this.pending.set(null);
    this.showOnMap();
  }

  protected async onGpxSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // dieselbe Datei später erneut wählbar
    if (file) await this.offer(() => this.guide.routeFromFile(file));
  }

  protected async loadStravaList(more = false): Promise<void> {
    this.stravaPage = more ? this.stravaPage + 1 : 1;
    this.stravaLoading.set('list');
    this.stravaFailed.set(false);
    try {
      const res = await this.strava.routes(this.stravaPage);
      this.stravaRoutes.update((list) => (more && list ? [...list, ...res.routes] : res.routes));
      this.stravaMore.set(res.more);
    } catch (err) {
      // Beim ersten Laden ist das ein Zustand der Liste; „Weitere laden“ meldet sich laut.
      if (more) {
        this.stravaPage -= 1;
        this.toasts.show(
          err instanceof Error ? err.message : $localize`Strava-Routen nicht geladen.`,
          6000,
        );
      } else {
        this.stravaFailed.set(true);
      }
    } finally {
      this.stravaLoading.set(null);
    }
  }

  protected async loadStravaRoute(route: StravaRoute): Promise<void> {
    this.stravaLoading.set(route.id);
    try {
      await this.offer(async () => {
        const loaded = this.guide.routeFromGpx(await this.strava.routeGpx(route.id), route.name);
        return loaded && { ...loaded, fromStrava: true };
      });
    } catch (err) {
      this.toasts.show(err instanceof Error ? err.message : $localize`Route nicht geladen.`, 6000);
    } finally {
      this.stravaLoading.set(null);
    }
  }

  protected async search(event: Event): Promise<void> {
    event.preventDefault();
    const query = this.searchModel().query.trim();
    if (query.length < 3) {
      this.toasts.show($localize`Bitte mindestens drei Zeichen eingeben.`);
      return;
    }
    this.searching.set(true);
    try {
      this.results.set(await this.geocoder.search(query, this.gps.fix()));
    } catch {
      this.results.set(null);
      this.toasts.show(
        navigator.onLine === false
          ? $localize`Keine Verbindung. Die Suche braucht Internet.`
          : $localize`Die Suche ist fehlgeschlagen.`,
      );
    } finally {
      this.searching.set(false);
    }
  }

  protected async goTo(place: Place): Promise<void> {
    await this.offer(() => this.guide.plan(place));
  }

  protected async save(place: Place): Promise<void> {
    this.toasts.show(
      (await this.places.add(place))
        ? $localize`Gespeichert: ${place.name}:name:`
        : $localize`Speichern fehlgeschlagen. Die Ziele brauchen Internet.`,
    );
  }

  protected async removePlace(place: Place): Promise<void> {
    if (!(await this.places.remove(place))) {
      this.toasts.show($localize`Löschen fehlgeschlagen. Die Ziele brauchen Internet.`);
    } else if (!this.places.list().length) {
      this.editing.set(false);
    }
  }

  /** Legt den aktuellen Standort als festes Ziel ab, z. B. „Zuhause“. */
  protected async saveCurrent(event: Event): Promise<void> {
    event.preventDefault();
    const fix = this.gps.fix();
    const name = this.searchModel().placeName.trim();
    if (!fix) {
      this.toasts.show($localize`Noch kein Standort. Warte auf GPS.`);
      return;
    }
    if (!name) {
      this.toasts.show($localize`Bitte einen Namen eingeben, z. B. Zuhause.`);
      return;
    }
    if (!(await this.places.add({ name, lat: fix.lat, lon: fix.lon }))) {
      this.toasts.show($localize`Speichern fehlgeschlagen. Die Ziele brauchen Internet.`);
      return;
    }
    this.searchModel.update((m) => ({ ...m, placeName: '' }));
    this.adding.set(false);
    this.toasts.show($localize`Gespeichert: ${name}:name:`);
  }

  protected openAdd(): void {
    this.editing.set(false);
    this.adding.set(true);
  }

  protected cancelAdd(): void {
    this.adding.set(false);
    this.searchModel.update((m) => ({ ...m, placeName: '' }));
  }

  protected toggleEditing(): void {
    this.adding.set(false);
    this.editing.update((v) => !v);
  }

  protected loadDemoRoute(): void {
    this.openPreview(this.demo.sampleRoute(), 'demo');
  }
}
