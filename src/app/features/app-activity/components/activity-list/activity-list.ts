import { MeasurePipe } from '../../../../shared/units/measure-pipe';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Icon } from '../../../../shared/components/icon/icon';
import { LoadError } from '../../../../shared/components/load-error/load-error';
import { Skeleton } from '../../../../shared/components/skeleton/skeleton';
import { Stage } from '../../../../shared/components/stage/stage';
import { NavigationService } from '../../../../shared/services/navigation-service/navigation-service';
import { StravaService } from '../../../../shared/services/strava-service/strava-service';
import { BikeService } from '../../../app-maintenance/services/bike-service/bike-service';
import { filterRides, groupByMonth, RideFilter } from '../../models/ride-insights';
import { RideRow } from '../ride-row/ride-row';
import { RideTally } from '../ride-tally/ride-tally';

/** `?rad=ohne`: Fahrten, die keinem Rad zugeordnet sind. */
const NO_BIKE = 'ohne';

/**
 * Alle Fahrten: oben die Strichliste der letzten Monate, darunter nach Monaten gegliedert. Die
 * Auswahl des Rads gilt für beides und steht in der Adresse, damit "Zurück" sie zurücknimmt.
 */
@Component({
  selector: 'app-activity-list',
  imports: [
    FormsModule,
    Icon,
    LoadError,
    RideRow,
    RideTally,
    RouterLink,
    Skeleton,
    Stage,
    MeasurePipe,
  ],
  templateUrl: './activity-list.html',
  styleUrl: './activity-list.css',
})
export class ActivityList implements OnInit {
  private stravaService = inject(StravaService);
  private bikeService = inject(BikeService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  readonly nav = inject(NavigationService);

  public loading = signal(true);
  public failed = signal(false);
  public activities = this.stravaService.activities;

  private query = toSignal(this.route.queryParamMap);
  public bikes = this.bikeService.bikes;

  /** Räder zur Auswahl: aktive, und stillgelegte nur, wenn sie Fahrten haben. */
  public choices = computed(() => {
    const ridden = new Set(this.activities().map((ride) => ride.bike));
    return this.bikes().filter((bike) => !bike.retired || ridden.has(bike.id));
  });
  public hasUnassigned = computed(() => this.activities().some((ride) => ride.bike == null));
  /** Bei einem Rad und lauter zugeordneten Fahrten gibt es nichts auszuwählen. */
  public canFilter = computed(
    () => this.choices().length + (this.choices().length > 0 && this.hasUnassigned() ? 1 : 0) > 1,
  );

  /** Ein unbekanntes Rad in der Adresse zeigt alle Fahrten statt einer leeren Seite. */
  public filter = computed<RideFilter>(() => {
    const value = this.query()?.get('rad');
    if (!value) return 'all';
    if (value === NO_BIKE) return 'none';
    const id = Number(value);
    return this.choices().some((bike) => bike.id === id) ? id : 'all';
  });

  public shown = computed(() => filterRides(this.activities(), this.filter()));
  public months = computed(() => groupByMonth(this.shown()));
  /** Ist ein Rad ausgewählt, steht es schon darüber und nicht noch an jeder Zeile. */
  public rowBikes = computed(() => (this.filter() === 'all' ? this.bikes() : []));

  ngOnInit() {
    this.load();
    // Ohne die Räder fehlen nur Auswahl und Radname, die Fahrten stehen trotzdem da.
    this.bikeService.fetchBikes().subscribe({ error: () => undefined });
  }

  select(filter: RideFilter) {
    const rad = filter === 'all' ? null : filter === 'none' ? NO_BIKE : filter;
    this.router.navigate([], { relativeTo: this.route, queryParams: { rad } });
  }

  load() {
    this.loading.set(true);
    this.stravaService.fetchActivities().subscribe({
      next: () => {
        this.failed.set(false);
        this.loading.set(false);
      },
      error: () => {
        this.failed.set(true);
        this.loading.set(false);
      },
    });
  }
}
