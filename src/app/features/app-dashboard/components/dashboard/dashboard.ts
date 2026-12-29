import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, map, Observable, of, switchMap } from 'rxjs';
import { Icon } from '../../../../shared/components/icon/icon';
import { LoadError } from '../../../../shared/components/load-error/load-error';
import { Skeleton } from '../../../../shared/components/skeleton/skeleton';
import { NavigationService } from '../../../../shared/services/navigation-service/navigation-service';
import { NotificationService } from '../../../../shared/services/notification-service/notification-service';
import { StravaService } from '../../../../shared/services/strava-service/strava-service';
import { RideRow } from '../../../app-activity/components/ride-row/ride-row';
import { RideTally } from '../../../app-activity/components/ride-tally/ride-tally';
import { BikeArt } from '../../../app-maintenance/components/bike-art/bike-art';
import { BikeBlueprint } from '../../../app-maintenance/components/bike-blueprint/bike-blueprint';
import { DueRow } from '../../../app-maintenance/components/due-row/due-row';
import { WearLegend } from '../../../app-maintenance/components/wear-meter/wear-meter';
import {
  AssembliesResponse,
  BikeList,
  MaintenanceInterval,
  NextRideForecast,
} from '../../../app-maintenance/models/maintenance.models';
import { WarnClassPipe } from '../../../app-maintenance/pipes/warn-class/warn-class-pipe';
import { BikeService } from '../../../app-maintenance/services/bike-service/bike-service';
import { DueItem, garageDue, relevantDue } from '../../../app-maintenance/shared/utils/utils';
import { buildForecast } from '../next-ride/forecast';
import { NextRide } from '../next-ride/next-ride';
import { buildVerdict, BikeDue } from './verdict';

/** Wie viele Posten die Startseite zeigt. Alles Weitere liegt auf der Rad-Seite. */
const DUE_LIMIT = 4;
const RECENT_RIDES = 5;

/**
 * Die Seite nach dem Login. Beantwortet zuerst die Frage, wegen der man die App öffnet, in einem
 * Satz: muss ich mich um etwas kümmern? Darunter das Rad als Zeichnung, dann die Reihenfolge.
 *
 * Lädt dafür je aktivem Rad den Stand der Baugruppen. Die Bike-Liste allein kennt nur eine Ampel
 * je Rad, und daraus lässt sich kein Satz bilden. Ein Rad, dessen Stand nicht lädt, hält die
 * übrigen nicht auf, steht aber als solches da: der Satz oben spricht nur über geladene.
 */
@Component({
  selector: 'app-dashboard',
  imports: [
    BikeArt,
    BikeBlueprint,
    DatePipe,
    DecimalPipe,
    DueRow,
    Icon,
    LoadError,
    NextRide,
    RideRow,
    RideTally,
    RouterLink,
    Skeleton,
    WarnClassPipe,
    WearLegend,
  ],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css',
})
export class Dashboard implements OnInit {
  readonly nav = inject(NavigationService);
  private stravaService = inject(StravaService);
  private bikeService = inject(BikeService);
  private notifications = inject(NotificationService);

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

  /** Das vom Nutzer gewählte Rad. Ohne Wahl steht das dringendste in der Zeichnung. */
  private chosenBikeId = signal<number | null>(null);

  private wasSyncing = false;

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

  public verdict = computed(() => buildVerdict(this.entries(), this.missingBikes().length));

  public focusBike = computed<BikeList | null>(() => {
    const bikes = this.loadedBikes();
    const chosen = bikes.find((bike) => bike.id === this.chosenBikeId());
    if (chosen) return chosen;
    const ranked = [...this.entries()].sort(
      (a, b) => (b.due[0]?.ratio ?? -1) - (a.due[0]?.ratio ?? -1),
    );
    return ranked[0]?.bike ?? null;
  });

  private focusGarage = computed(() => {
    const bike = this.focusBike();
    return bike ? this.garages()?.get(bike.id) : undefined;
  });
  public focusAssemblies = computed(() => this.focusGarage()?.assemblies ?? []);
  /** Auch ein Rad, das nur Teile ohne Baugruppe hat, ist eingerichtet. */
  public hasParts = computed(
    () => this.focusAssemblies().length > 0 || this.focusAllDue().length > 0,
  );

  /** Alles am Rad, ungefiltert: die Prognose sucht darin auch Posten, die heute noch weit weg sind. */
  public focusAllDue = computed(() => garageDue(this.focusGarage()));
  private focusDue = computed(() => relevantDue(this.focusAllDue()));

  public focusForecast = computed(() => {
    const bike = this.focusBike();
    return (bike && this.forecasts().get(bike.id)) || null;
  });
  /**
   * Die eine Liste "Zu tun": was heute fällig ist, und davor einsortiert, was die nächste Fahrt
   * über eine Grenze schiebt. Vorher standen beide als eigene Listen untereinander, oft mit
   * denselben Teilen, und der Satz oben nannte das erste davon ein drittes Mal.
   */
  private todo = computed<{ item: DueItem; note: string | null }[]>(() => {
    const forecast = this.focusForecast();
    const view = forecast ? buildForecast(forecast, this.focusAllDue()) : null;
    const notes = new Map<string, string>();
    if (view?.kind === 'ready') {
      const day = new Date(view.date).toLocaleDateString('de-DE', { weekday: 'short' });
      for (const check of view.checks) {
        notes.set(check.item.key, `nach der Fahrt am ${day} ${check.change.replace('dann ', '')}`);
      }
    }
    const today = this.focusDue();
    const keys = new Set(today.map((item) => item.key));
    const upcoming = this.focusAllDue().filter(
      (item) => notes.has(item.key) && !keys.has(item.key),
    );
    return [...today, ...upcoming]
      .sort((a, b) => (b.ratio ?? -1) - (a.ratio ?? -1))
      .map((item) => ({ item, note: notes.get(item.key) ?? null }));
  });
  public due = computed(() => this.todo().slice(0, DUE_LIMIT));
  public moreDue = computed(() => this.todo().length - this.due().length);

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
  }

  ngOnInit() {
    this.reload();
    this.loadRides();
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
            this.notifications.show('Der neue Stand ließ sich nicht laden.', 'error');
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

  public chooseBike(bike: BikeList) {
    this.chosenBikeId.set(bike.id);
  }

  public dueLink(item: DueItem) {
    const bike = this.focusBike();
    if (!bike) return null;
    // Teile ohne Baugruppe stehen in der Werkstatt.
    return item.assembly
      ? this.nav.to.assembly(bike.id, item.assembly.id)
      : this.nav.to.workshop(bike.id);
  }

  public markDone(interval: MaintenanceInterval) {
    this.bikeService.logInterval(interval.id).subscribe(() => {
      this.notifications.show(`${interval.label}: erledigt.`, 'success', {
        label: 'Rückgängig',
        run: () => this.undoDone(interval),
      });
      this.reload();
    });
  }

  /** Aus Versehen auf "Erledigt" getippt: der Toast bietet das Zurücknehmen an. */
  private undoDone(interval: MaintenanceInterval) {
    this.bikeService.undoIntervalLog(interval.id).subscribe(() => {
      this.notifications.show(`${interval.label}: zurückgenommen.`, 'success');
      this.reload();
    });
  }

  public syncNow() {
    this.stravaService.triggerSync().subscribe();
  }

  public cancelSync() {
    this.stravaService.cancelSync().subscribe();
  }
}
