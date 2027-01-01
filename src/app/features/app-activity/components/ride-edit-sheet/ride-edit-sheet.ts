import { Component, computed, inject, input, OnInit, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { BottomSheet } from '../../../../shared/components/bottom-sheet/bottom-sheet';
import { ConfirmAction } from '../../../../shared/components/confirm-action/confirm-action';
import { NavigationService } from '../../../../shared/services/navigation-service/navigation-service';
import { NotificationService } from '../../../../shared/services/notification-service/notification-service';
import { StravaService } from '../../../../shared/services/strava-service/strava-service';
import { BikeService } from '../../../app-maintenance/services/bike-service/bike-service';
import {
  ActivityDetailModel,
  IndoorMount,
  RideEdit,
  StravaUpdate,
} from '../../models/activity-detail-model';
import { ActivityService } from '../../services/activity-service/activity-service';

/**
 * Fahrt bearbeiten: Name, Rad, draußen oder Rolle, löschen. Geschickt wird nur, was sich geändert
 * hat; liegt die Fahrt auf Strava, überträgt der Server es dorthin.
 */
@Component({
  selector: 'app-ride-edit-sheet',
  imports: [BottomSheet, ConfirmAction, FormsModule, RouterLink],
  templateUrl: './ride-edit-sheet.html',
})
export class RideEditSheet implements OnInit {
  rideId = input.required<number>();
  ride = input.required<ActivityDetailModel>();

  closed = output<void>();
  saved = output<void>();
  deleted = output<void>();

  protected readonly nav = inject(NavigationService);
  private readonly activities = inject(ActivityService);
  private readonly bikeService = inject(BikeService);
  private readonly kudos = inject(StravaService);
  private readonly notifications = inject(NotificationService);

  name = signal('');
  bike = signal<number | null>(null);
  indoor = signal<IndoorMount>('');
  busy = signal(false);
  bikesFailed = signal(false);

  /** Räder im Ruhestand nur, wenn die Fahrt schon an einem hängt. */
  bikes = computed(() => {
    const { bike, bike_name } = this.ride();
    const list = this.bikeService
      .bikes()
      .filter((b) => !b.retired || b.id === bike)
      .map(({ id, name }) => ({ id, name }));
    // Bis die Räder da sind (oder wenn sie nicht laden), bleibt das jetzige wählbar.
    if (bike && !list.some((b) => b.id === bike)) list.unshift({ id: bike, name: bike_name ?? '' });
    return list;
  });

  onStrava = computed(() => !!this.ride().strava_id);
  canChangeStrava = computed(() => !!this.kudos.user()?.can_upload);
  /** Aus Strava importierte Fahrten kämen beim nächsten Abgleich zurück. */
  deletable = computed(() => !!this.ride().source && this.ride().source !== 'strava');

  ngOnInit() {
    const ride = this.ride();
    this.name.set(ride.name);
    this.bike.set(ride.bike ?? null);
    this.indoor.set(ride.indoor ?? '');
    this.loadBikes();
  }

  loadBikes() {
    this.bikesFailed.set(false);
    this.bikeService.fetchBikes().subscribe({ error: () => this.bikesFailed.set(true) });
  }

  save() {
    const name = this.name().trim();
    if (!name || this.busy()) return;
    const ride = this.ride();
    const changes: RideEdit = {};
    if (name !== ride.name) changes.name = name;
    if (this.bike() !== (ride.bike ?? null)) changes.bike = this.bike();
    if (this.indoor() !== (ride.indoor ?? '')) changes.indoor = this.indoor();
    if (!Object.keys(changes).length) {
      this.closed.emit();
      return;
    }

    this.busy.set(true);
    const id = this.rideId();
    this.activities.updateRide(id, changes).subscribe({
      next: (res) => {
        this.busy.set(false);
        this.report(id, changes, res.strava_update ?? null);
        this.saved.emit();
      },
      error: () => this.busy.set(false),
    });
  }

  /** Hier ist die Änderung schon gespeichert; gemeldet wird, ob Strava sie auch hat. */
  private report(id: number, changes: RideEdit, strava: StravaUpdate) {
    switch (strava) {
      case 'done':
        this.notifications.show($localize`Gespeichert, auch auf Strava.`, 'success');
        break;
      case 'bike_unknown':
        this.notifications.show(
          $localize`Gespeichert. Das Rad gibt es auf Strava nicht, dort bleibt das alte stehen.`,
          'info',
        );
        break;
      case 'failed':
        this.notifications.show($localize`Hier gespeichert, auf Strava nicht.`, 'warning', {
          label: $localize`Nochmal versuchen`,
          // Derselbe Request noch einmal: der Server überträgt, was er bekommt.
          run: () =>
            this.activities.updateRide(id, changes).subscribe({
              next: (res) => this.report(id, changes, res.strava_update ?? null),
              error: () => undefined,
            }),
        });
        break;
      default:
        this.notifications.show($localize`Gespeichert.`, 'success');
    }
  }

  remove() {
    this.busy.set(true);
    this.kudos.deleteRide(this.rideId()).subscribe({
      next: (res) => {
        this.busy.set(false);
        this.notifications.show(
          res.still_on_strava
            ? $localize`Fahrt gelöscht. Auf Strava liegt sie noch und käme beim nächsten Abgleich zurück.`
            : $localize`Fahrt gelöscht.`,
          'success',
        );
        this.deleted.emit();
      },
      error: () => this.busy.set(false),
    });
  }
}
