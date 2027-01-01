import { UnitPipe } from '../../../../shared/units/measure-pipe';
import { figure, measure } from '../../../../shared/units/units';
import { Component, computed, inject, input, OnInit, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { NavigationService } from '../../../../shared/services/navigation-service/navigation-service';
import { NotificationService } from '../../../../shared/services/notification-service/notification-service';
import {
  BIKE_TYPE_LABELS,
  BikeBrakes,
  BikeList,
  BikeType,
  defaultBrakes,
} from '../../models/maintenance.models';
import { BikeService } from '../../services/bike-service/bike-service';
import { todayIso } from '../../shared/utils/utils';
import { BrakeFields } from '../brake-fields/brake-fields';
import { BottomSheet } from '../../../../shared/components/bottom-sheet/bottom-sheet';
import { parseWeight } from '../../../../shared/utils/parse-weight';
import { ConfirmAction } from '../../../../shared/components/confirm-action/confirm-action';

/** Rad anlegen oder bearbeiten: Name, Art, Bremsen, Gewicht, Ruhestand, Einbaudatum für alles, löschen. */
@Component({
  selector: 'app-bike-form-sheet',
  imports: [ConfirmAction, BrakeFields, BottomSheet, FormsModule, RouterLink, UnitPipe],
  templateUrl: './bike-form-sheet.html',
})
export class BikeFormSheet implements OnInit {
  /** Gesetzt = bearbeiten, null = neu anlegen. */
  bike = input<BikeList | null>(null);

  closed = output<void>();
  /** Beim Anlegen mit der neuen Id, beim Bearbeiten ohne. */
  saved = output<number | null>();
  deleted = output<void>();

  readonly nav = inject(NavigationService);
  private readonly bikeService = inject(BikeService);
  private readonly notifications = inject(NotificationService);

  readonly today = todayIso();
  readonly types = Object.entries(BIKE_TYPE_LABELS) as [BikeType, string][];

  name = signal('');
  bikeType = signal<BikeType>('road');
  brakes = signal<BikeBrakes>(defaultBrakes('road'));
  /** Ab hier hat jemand die Bremsen festgelegt, dann ändert die Radart sie nicht mehr. */
  private brakesChosen = false;
  retired = signal(false);
  /** Als Text, damit ein leeres Feld „keine Angabe“ heißt und nicht 0 kg. */
  weight = signal('');
  installedAt = signal(this.today);
  busy = signal(false);

  title = computed(() => (this.bike() ? $localize`Rad bearbeiten` : $localize`Neues Rad`));
  /** Ein Strava-Rad taucht beim nächsten Sync wieder auf, nur leer. */
  fromStrava = computed(() => !!this.bike()?.strava_bike_id);

  ngOnInit() {
    const bike = this.bike();
    if (bike) {
      this.name.set(bike.name);
      this.bikeType.set(bike.bike_type);
      this.brakes.set(bike.brakes ?? defaultBrakes(bike.bike_type));
      this.brakesChosen = true;
      this.retired.set(bike.retired);
      this.weight.set(bike.weight_kg != null ? figure(bike.weight_kg, 'weight', 2) : '');
    }
  }

  setType(type: BikeType) {
    this.bikeType.set(type);
    if (!this.brakesChosen) this.brakes.set(defaultBrakes(type));
  }

  chooseBrakes(brakes: BikeBrakes) {
    this.brakesChosen = true;
    this.brakes.set(brakes);
  }

  private run(request: Observable<unknown>, message: string, done: () => void) {
    this.busy.set(true);
    request.subscribe({
      next: () => {
        this.busy.set(false);
        this.notifications.show(message, 'success');
        done();
      },
      error: () => this.busy.set(false),
    });
  }

  save() {
    const name = this.name().trim();
    if (!name) return;
    const bike = this.bike();
    const { front, rear } = this.brakes();
    const build = { bike_type: this.bikeType(), front_brake: front, rear_brake: rear };
    if (bike) {
      const weight = parseWeight(this.weight());
      if (weight === undefined) {
        this.notifications.show(
          $localize`Das Gewicht bitte als Zahl zwischen ${figure(3, 'weight')}:x: und ${measure(40, 'weight')}:x2:.`,
          'error',
        );
        return;
      }
      this.run(
        this.bikeService.updateBike(bike.id, {
          name,
          ...build,
          retired: this.retired(),
          weight_kg: weight,
        }),
        $localize`Gespeichert.`,
        () => this.saved.emit(null),
      );
      return;
    }
    this.busy.set(true);
    this.bikeService.createBike({ name, ...build }).subscribe({
      next: (created) => {
        this.busy.set(false);
        this.saved.emit(created.id);
      },
      error: () => this.busy.set(false),
    });
  }

  setInstalledAt() {
    this.run(
      this.bikeService.setInstalledAtForAll(this.bike()!.id, this.installedAt()),
      $localize`Einbaudatum gesetzt. Ab diesem Tag zählen die Fahrten.`,
      () => this.saved.emit(null),
    );
  }

  delete() {
    this.run(this.bikeService.deleteBike(this.bike()!.id), $localize`Rad gelöscht.`, () =>
      this.deleted.emit(),
    );
  }
}
