import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { Icon } from '../../../../shared/components/icon/icon';
import {
  BikeList,
  BRAKE_LABELS,
  ComponentSlot,
  defaultBrakes,
} from '../../models/maintenance.models';
import { slotsNotFitting } from '../../shared/utils/utils';
import { BrakeSheet } from '../brake-sheet/brake-sheet';

/**
 * Die Bremsart als Zeile, dort wo man an sie denkt: bei der Baugruppe Bremse und beim Einrichten.
 * Bringt ihr Blatt selbst mit. Passen eingetragene Teile nicht dazu, sagt sie welche.
 */
@Component({
  selector: 'app-brake-row',
  imports: [BrakeSheet, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" class="g-card g-row" (click)="editing.set(true)">
      <span class="g-row-main">
        <span class="g-row-title" i18n>Bremsart: {{ label() }}</span>
        <span class="g-row-sub">
          @if (misfits().length > 0) {
            <ng-container i18n
              >Dazu passt nicht: {{ misfits().join(', ') }}. Unten austauschen oder die Bremsart
              ändern.</ng-container
            >
          } @else {
            <ng-container i18n>Bestimmt das Bild und welche Teile zur Auswahl stehen.</ng-container>
          }
        </span>
      </span>
      <span class="change" i18n>Ändern</span>
      <app-icon class="g-chevron" name="chevron-right" [size]="18" />
    </button>
    @if (editing()) {
      <app-brake-sheet
        [bike]="bike()"
        (closed)="editing.set(false)"
        (saved)="editing.set(false); changed.emit()"
      />
    }
  `,
  styles: `
    :host {
      display: block;
    }

    .change {
      font-size: var(--t-sm);
      color: var(--muted);
    }
  `,
})
export class BrakeRow {
  bike = input.required<BikeList>();
  /** Die Seite der Baugruppe. Ohne Angabe stehen beide da. */
  side = input<'front' | 'rear' | null>(null);
  slots = input<ComponentSlot[]>([]);
  changed = output<void>();

  protected readonly editing = signal(false);
  private readonly brakes = computed(
    () => this.bike().brakes ?? defaultBrakes(this.bike().bike_type),
  );

  protected readonly label = computed(() => {
    const { front, rear } = this.brakes();
    const side = this.side();
    if (side) return BRAKE_LABELS[this.brakes()[side]];
    if (front === rear) return BRAKE_LABELS[front];
    return $localize`hinten ${BRAKE_LABELS[rear]}:BRAKE_LABELS:, vorne ${BRAKE_LABELS[front]}:BRAKE_LABELS2:`;
  });

  protected readonly misfits = computed(() => {
    const side = this.side();
    if (!side) return [];
    return slotsNotFitting(this.slots(), this.brakes()[side]).map((slot) => slot.display_name);
  });
}
