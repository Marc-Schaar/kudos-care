import { DayPipe } from '../../../../core/i18n/day-pipe';
import { NgTemplateOutlet } from '@angular/common';
import { Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, map, Observable, of, switchMap } from 'rxjs';
import { Icon } from '../../../../shared/components/icon/icon';
import { LoadError } from '../../../../shared/components/load-error/load-error';
import { Skeleton } from '../../../../shared/components/skeleton/skeleton';
import { Stage } from '../../../../shared/components/stage/stage';
import { NavigationService } from '../../../../shared/services/navigation-service/navigation-service';
import { NotificationService } from '../../../../shared/services/notification-service/notification-service';
import { StravaService } from '../../../../shared/services/strava-service/strava-service';
import { RideRow } from '../../../app-activity/components/ride-row/ride-row';
import { RideTally } from '../../../app-activity/components/ride-tally/ride-tally';
import { BikeArt } from '../../../app-maintenance/components/bike-art/bike-art';
import { BikeTile } from '../../../app-maintenance/components/bike-tile/bike-tile';
import { IntervalSheet } from '../../../app-maintenance/components/interval-sheet/interval-sheet';
import {
  PartSheet,
  PartSheetStart,
} from '../../../app-maintenance/components/part-sheet/part-sheet';
import { buildTodo, TodoEntry } from '../../../app-maintenance/components/todo-list/todo';
import { TodoList } from '../../../app-maintenance/components/todo-list/todo-list';
import {
  AssembliesResponse,
  BikeList,
  NextRideForecast,
  WarnStatus,
} from '../../../app-maintenance/models/maintenance.models';
import { BikeService } from '../../../app-maintenance/services/bike-service/bike-service';
import { CareActions } from '../../../app-maintenance/services/care-actions/care-actions';
import { garageDue, kmPerDay, needsFirstCheck } from '../../../app-maintenance/shared/utils/utils';
import { FirstSteps } from '../first-steps/first-steps';
import { buildForecast } from '../next-ride/forecast';
import { NextRide } from '../next-ride/next-ride';
import { RideToday } from '../ride-today/ride-today';
import { RideOutlook, RideWindowApi } from '../ride-today/ride-window';
import { buildToday } from '../ride-today/today';
import { WeatherQuestion } from '../weather-question/weather-question';
import { buildVerdict, BikeDue } from './verdict';

const RECENT_RIDES = 3;
const OUTLOOK_MAX_AGE_MS = 30 * 60_000;

/** Eine Zeile unter "Räder". `open` null heißt: es sind noch keine Teile eingetragen. */
interface BikeRow {
  bike: BikeList;
  open: string | null;
  status: WarnStatus;
  /** Eine Lampe je Teil und Pflege. */
  statuses: WarnStatus[];
}

/**
 * Die Seite nach dem Login. Beantwortet zuerst die Frage, wegen der man die App öffnet, in einem
 * Satz: muss ich mich um etwas kümmern? Darunter die Tafel "Zu tun" über alle Räder, jede Zeile
 * mit ihrem Knopf. Das Rad auf der Bühne ist nur Bild; die Zeichnung mit den Hinweislinien steht im
 * Showroom, sie beantwortet eine andere Frage.
 *
 * Lädt dafür je aktivem Rad den Stand der Baugruppen. Die Bike-Liste allein kennt nur eine Ampel
 * je Rad, und daraus lässt sich kein Satz bilden. Ein Rad, dessen Stand nicht lädt, hält die
 * übrigen nicht auf, steht aber als solches da: der Satz oben spricht nur über geladene.
 */
@Component({
  selector: 'app-dashboard',
  imports: [
    DayPipe,
    BikeArt,
    BikeTile,
    FirstSteps,
    Icon,
    IntervalSheet,
    LoadError,
    NextRide,
    NgTemplateOutlet,
    PartSheet,
    RideRow,
    RideTally,
    RideToday,
    RouterLink,
    Skeleton,
    Stage,
    TodoList,
    WeatherQuestion,
  ],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css',
  host: { '(document:visibilitychange)': 'refreshOutlook()' },
})
export class Dashboard implements OnInit {
  readonly nav = inject(NavigationService);
  private stravaService = inject(StravaService);
  private bikeService = inject(BikeService);
  private notifications = inject(NotificationService);
  private careActions = inject(CareActions);
  private rideWindow = inject(RideWindowApi);

  public user = this.stravaService.user;
  public activities = this.stravaService.activities;
  public syncing = this.stravaService.syncing;
  public syncProgress = this.stravaService.syncProgress;

  readonly today = new Date();

  /** Null, solange die Räder noch laden: dann gibt es noch keinen Befund, auch keinen leeren. */
  private garages = signal<Map<number, AssembliesResponse> | null>(null);
  /** Prognose je Rad. Fehlt ein Eintrag, fehlt nur die Prognose, nicht das Rad. */
  private forecasts = signal<Map<number, NextRideForecast>>(new Map());
  public ridesLoading = signal(true);
  public ridesFailed = signal(false);
  /** Die Räder selbst ließen sich nicht laden, es gibt also gar keinen Stand. */
  public bikesFailed = signal(false);
  /** Es läuft gerade ein Abruf, auch wenn schon etwas dasteht. */
  public reloading = signal(false);
  public loading = computed(() => this.garages() === null && !this.bikesFailed());

  /** Das offene Blatt: ein Teil oder eine Pflege, samt dem Rad, zu dem es gehört. */
  public opened = signal<{ entry: TodoEntry; start: PartSheetStart } | null>(null);
  public openedGarage = computed(() => {
    const opened = this.opened();
    return opened ? this.garages()?.get(opened.entry.bike.id) : undefined;
  });

  private wasSyncing = false;

  public allBikes = this.bikeService.bikes;
  public activeBikes = computed(() => this.bikeService.bikes().filter((bike) => !bike.retired));

  public loadedBikes = computed(() =>
    this.activeBikes().filter((bike) => this.garages()?.has(bike.id)),
  );
  /** Räder, deren Stand fehlt: sie zählen in keinem Satz mit, auch nicht als "in Ordnung". */
  public missingBikes = computed(() =>
    this.garages() ? this.activeBikes().filter((bike) => !this.garages()!.has(bike.id)) : [],
  );

  private entries = computed<BikeDue[]>(() =>
    this.loadedBikes().map((bike) => ({ bike, due: garageDue(this.garages()?.get(bike.id)) })),
  );

  public verdict = computed(() =>
    buildVerdict(
      this.entries(),
      this.missingBikes().length,
      this.allBikes().length - this.activeBikes().length,
    ),
  );

  /** Mindestens ein Rad hat Teile: erst dann gibt es Aufgaben oder eben keine. */
  public hasParts = computed(() => this.entries().some((entry) => entry.due.length > 0));

  /**
   * Die drei Schritte eines neuen Kontos. Erst wenn feststeht, was da ist: ein Rad, das nicht
   * geladen hat, und Fahrten, die noch laden, sind kein offener Schritt.
   */
  public showSteps = computed(() => {
    if (this.loading() || this.bikesFailed() || this.missingBikes().length > 0) return false;
    if (this.ridesLoading()) return false;
    if (!this.hasParts()) return true;
    return !this.ridesFailed() && this.activities().length === 0;
  });

  /** Das Rad für "Teile eintragen": das erste ohne Teile. */
  public stepBikeId = computed(() => {
    const entries = this.entries();
    return (entries.find((entry) => entry.due.length === 0) ?? entries[0])?.bike.id ?? null;
  });

  /** Ein einzelnes Rad ohne Teile sagt nichts, was die Schritte nicht schon sagen. */
  public showBikes = computed(() => this.hasParts() || this.loadedBikes().length > 1);

  /** Ohne Fahrten steht der Weg zur ersten im dritten Schritt, eine leere Bilanz braucht es nicht. */
  public showRides = computed(
    () => !this.showSteps() || this.syncing() || this.ridesFailed() || this.activities().length > 0,
  );

  public askForWeather = computed(
    () => this.user()?.ask_for_weather === true && this.activities().length > 0,
  );

  public todo = computed(() =>
    buildTodo(
      this.entries()
        .filter((entry) => entry.due.length > 0)
        .map(({ bike, due }) => ({
          bike,
          due,
          forecast: this.forecasts().get(bike.id) ?? null,
          kmPerDay: kmPerDay(this.activities(), bike.id),
        })),
    ),
  );

  /** Unter der Lampe steht das Rad mit der dringendsten Aufgabe, sonst das erste. */
  public stageBike = computed(() => {
    const urgent = this.todo().entries[0]?.bike.id;
    const bikes = this.activeBikes();
    return bikes.find((bike) => bike.id === urgent) ?? bikes[0] ?? null;
  });

  public bikeRows = computed<BikeRow[]>(() =>
    this.entries().map(({ bike, due }) => {
      const statuses = due.map((item) => item.status);
      const critical = statuses.filter((status) => status === 'critical').length;
      const warn = statuses.filter((status) => status === 'warn').length;
      if (due.length === 0) return { bike, open: null, status: 'unknown', statuses };
      if (critical)
        return {
          bike,
          open: $localize`${critical}:critical: überfällig`,
          status: 'critical',
          statuses,
        };
      if (warn)
        return { bike, open: $localize`${warn}:warn: bald fällig`, status: 'warn', statuses };
      if (due.some(needsFirstCheck)) {
        return { bike, open: $localize`einmal prüfen`, status: 'unknown', statuses };
      }
      return { bike, open: $localize`in Ordnung`, status: 'ok', statuses };
    }),
  );

  /** Die Prognose des Rads, das als Nächstes dran ist. */
  public nextRide = computed(() => {
    const dated = this.entries().flatMap(({ bike, due }) => {
      const forecast = this.forecasts().get(bike.id);
      return forecast?.predicted_date && due.length > 0 ? [{ bike, due, forecast }] : [];
    });
    // Ein Rad in der Pause meldet immer "heute": es steht hinter einem mit echtem Termin.
    dated.sort(
      (a, b) =>
        Number(!!a.forecast.is_overdue) - Number(!!b.forecast.is_overdue) ||
        a.forecast.predicted_date!.localeCompare(b.forecast.predicted_date!),
    );
    return dated[0] ?? null;
  });

  /** „Heute fahren?“ Null, solange nichts da ist oder es nichts zu sagen gibt. */
  public outlook = signal<RideOutlook | null>(null);
  public todayTitle = computed(() => {
    const outlook = this.outlook();
    return outlook ? buildToday(outlook).title : '';
  });
  /** „Danach überfällig: Kette.“, bei mehreren Rädern mit dem Namen davor. */
  public rideEffect = computed(() => {
    const next = this.nextRide();
    const view = next ? buildForecast(next.forecast, next.due) : null;
    if (!next || view?.kind !== 'ready' || !view.effect) return null;
    return this.activeBikes().length > 1 ? `${next.bike.name}: ${view.effect}` : view.effect;
  });
  private outlookAt = 0;

  public recentRides = computed(() =>
    [...this.activities()]
      .sort((a, b) => Date.parse(b.start_date ?? '') - Date.parse(a.start_date ?? ''))
      .slice(0, RECENT_RIDES),
  );

  constructor() {
    effect(() => {
      const syncing = this.syncing();
      if (this.wasSyncing && !syncing) this.reload();
      this.wasSyncing = syncing;
    });
    this.careActions.undone$.pipe(takeUntilDestroyed()).subscribe(() => this.reload());
  }

  /** Die App lag über Nacht offen: dann ist „heute“ ein anderer Tag. */
  refreshOutlook() {
    if (document.visibilityState === 'visible' && Date.now() - this.outlookAt > OUTLOOK_MAX_AGE_MS)
      this.loadOutlook();
  }

  private loadOutlook() {
    this.outlookAt = Date.now();
    this.rideWindow.fetch().subscribe({
      next: ({ outlook }) => this.outlook.set(outlook),
      error: () => undefined,
    });
  }

  ngOnInit() {
    this.reload();
    this.loadRides();
    this.loadOutlook();
    // Ohne Strava gibt es keinen Abgleich; die Abfrage endete sonst in einem 403.
    if (this.user()?.strava_connected) {
      this.stravaService.checkOngoingSync().subscribe();
    }
  }

  /** "Nochmal versuchen" holt alles nach, was fehlt, nicht nur den Abschnitt am Knopf. */
  public retry() {
    if (this.bikesFailed() || this.missingBikes().length > 0) this.reload();
    if (this.ridesFailed()) this.loadRides();
  }

  public loadRides() {
    this.ridesLoading.set(true);
    this.stravaService.fetchActivities().subscribe({
      next: () => {
        this.ridesFailed.set(false);
        this.ridesLoading.set(false);
      },
      error: () => {
        this.ridesFailed.set(true);
        this.ridesLoading.set(false);
      },
    });
  }

  public reload() {
    this.reloading.set(true);
    this.bikeService
      .fetchBikes()
      .pipe(
        switchMap((bikes) => {
          const active = bikes.filter((bike) => !bike.retired);
          this.loadForecasts(active);
          return active.length ? forkJoin(active.map((bike) => this.loadGarage(bike))) : of([]);
        }),
        map(
          (pairs) =>
            new Map(pairs.filter((pair): pair is [number, AssembliesResponse] => !!pair[1])),
        ),
      )
      .subscribe({
        next: (garages) => {
          this.garages.set(garages);
          this.bikesFailed.set(false);
          this.reloading.set(false);
        },
        error: () => {
          this.reloading.set(false);
          // Nach einer Aktion steht der alte Stand noch da: dann nur sagen, dass er alt ist.
          if (this.garages()) {
            this.notifications.show($localize`Der neue Stand ließ sich nicht laden.`, 'error');
          } else {
            this.bikesFailed.set(true);
          }
        },
      });
  }

  private loadGarage(bike: BikeList): Observable<[number, AssembliesResponse | null]> {
    return this.bikeService.fetchAssemblies(bike.id).pipe(
      map((garage): [number, AssembliesResponse | null] => [bike.id, garage]),
      catchError(() => of<[number, null]>([bike.id, null])),
    );
  }

  /** Getrennt von den Baugruppen: die Prognose ist Zugabe und darf die Zeichnung nicht aufhalten. */
  private loadForecasts(bikes: BikeList[]) {
    if (!bikes.length) return;
    forkJoin(
      bikes.map((bike) =>
        this.bikeService.fetchNextRide(bike.id).pipe(
          map((forecast): [number, NextRideForecast | null] => [bike.id, forecast]),
          catchError(() => of<[number, null]>([bike.id, null])),
        ),
      ),
    ).subscribe((pairs) =>
      this.forecasts.set(
        new Map(pairs.filter((pair): pair is [number, NextRideForecast] => !!pair[1])),
      ),
    );
  }

  public openEntry(entry: TodoEntry, start: PartSheetStart = 'main') {
    this.opened.set({ entry, start });
  }

  /** Der Knopf der Zeile: Pflege ist mit einem Tipp erledigt, ein Teil will geprüft werden. */
  public act(entry: TodoEntry) {
    if (entry.item.interval) {
      this.careActions.markDone(entry.item.interval, () => this.reload());
    } else {
      this.openEntry(entry, 'check');
    }
  }

  public afterChange() {
    this.opened.set(null);
    this.reload();
  }

  public syncNow() {
    this.stravaService.triggerSync().subscribe();
  }

  public cancelSync() {
    this.stravaService.cancelSync().subscribe();
  }
}
