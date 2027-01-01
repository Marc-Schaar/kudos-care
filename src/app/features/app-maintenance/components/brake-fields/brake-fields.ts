import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BikeBrakes, BikeType, BRAKE_LABELS, BrakeType } from '../../models/maintenance.models';
import { BikeArt } from '../bike-art/bike-art';

/** Bremse hinten und vorne wählen, darüber das Rad, das sich dabei mitändert. */
@Component({
  selector: 'app-brake-fields',
  imports: [BikeArt, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-bike-art class="preview" [type]="type()" [brakes]="brakes()" />
    <div class="brakes">
      <label class="g-field">
        <span class="g-label" i18n>Bremse hinten</span>
        <select
          class="g-input"
          name="rearBrake"
          [ngModel]="brakes().rear"
          [ngModelOptions]="{ standalone: true }"
          (ngModelChange)="set('rear', $event)"
        >
          @for (brake of rear; track brake[0]) {
            <option [value]="brake[0]">{{ brake[1] }}</option>
          }
        </select>
      </label>
      <label class="g-field">
        <span class="g-label" i18n>Bremse vorne</span>
        <select
          class="g-input"
          name="frontBrake"
          [ngModel]="brakes().front"
          [ngModelOptions]="{ standalone: true }"
          (ngModelChange)="set('front', $event)"
        >
          @for (brake of front; track brake[0]) {
            <option [value]="brake[0]">{{ brake[1] }}</option>
          }
        </select>
      </label>
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 0.85rem;
    }

    .preview {
      width: min(100%, 20rem);
      margin: 0 auto;
    }

    /* Hinten links, vorne rechts: wie am Rad darüber. */
    .brakes {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 11rem), 1fr));
      gap: 0.75rem;
    }
  `,
})
export class BrakeFields {
  type = input.required<BikeType>();
  brakes = model.required<BikeBrakes>();

  protected readonly rear = Object.entries(BRAKE_LABELS) as [BrakeType, string][];
  /** Am Tretlager sitzt eine Bremse nur hinten. */
  protected readonly front = this.rear.filter(([brake]) => brake !== 'rim_bb');

  set(side: keyof BikeBrakes, brake: BrakeType) {
    this.brakes.update((brakes) => ({ ...brakes, [side]: brake }));
  }
}
