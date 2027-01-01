import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { BottomSheet } from '../../../../shared/components/bottom-sheet/bottom-sheet';
import { NotificationService } from '../../../../shared/services/notification-service/notification-service';
import { BikeList, defaultBrakes } from '../../models/maintenance.models';
import { BikeService } from '../../services/bike-service/bike-service';
import { BrakeFields } from '../brake-fields/brake-fields';

/** Nur die Bremsen eines Rads, ohne den Umweg über „Rad bearbeiten“. */
@Component({
  selector: 'app-brake-sheet',
  imports: [BottomSheet, BrakeFields],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-bottom-sheet title="Welche Bremsen hat das Rad?" i18n-title (closed)="closed.emit()">
      <div class="g-form">
        <app-brake-fields [type]="bike().bike_type" [(brakes)]="brakes" />
        <p class="g-hint" i18n>
          Danach richten sich das Bild und die Bremsteile, die du eintragen kannst. Schon
          eingetragene Teile bleiben, wie sie sind.
        </p>
        <button type="button" class="g-btn primary" [disabled]="busy()" (click)="save()" i18n>
          Speichern
        </button>
      </div>
    </app-bottom-sheet>
  `,
})
export class BrakeSheet {
  bike = input.required<BikeList>();
  closed = output<void>();
  saved = output<void>();

  private readonly bikeService = inject(BikeService);
  private readonly notifications = inject(NotificationService);

  protected readonly brakes = linkedSignal(
    () => this.bike().brakes ?? defaultBrakes(this.bike().bike_type),
  );
  protected readonly busy = signal(false);

  save() {
    const { front, rear } = this.brakes();
    this.busy.set(true);
    this.bikeService
      .updateBike(this.bike().id, { front_brake: front, rear_brake: rear })
      .subscribe({
        next: () => {
          this.notifications.show($localize`Bremsen gespeichert.`, 'success');
          this.saved.emit();
        },
        error: () => this.busy.set(false),
      });
  }
}
