import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { BikeBrakes, BikeType, BrakeType, defaultBrakes } from '../../models/maintenance.models';

/** Mit Zug oder hydraulisch sieht man von der Seite nicht, beide zeigen dasselbe Bild. */
const imageKey = (brake: BrakeType): string => (brake === 'disc_cable' ? 'disc' : brake);

/**
 * Das Rad als Bild, passend zu Art und Bremsen. Es besteht aus zwei Hälften, die im selben Rahmen
 * übereinanderliegen: so ergeben fünf Bilder je Radart alle Kombinationen aus vorne und hinten.
 * Rein schmückend, was das Rad ist, steht immer daneben.
 */
@Component({
  selector: 'app-bike-art',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (grounded()) {
      <span class="shadow rear"></span>
      <span class="shadow front"></span>
    }
    @for (half of halves(); track $index) {
      <img alt="" loading="lazy" width="400" height="200" [src]="half" />
    }
  `,
  styles: `
    :host {
      position: relative;
      display: grid;
      /* Nie so breit wie die Bilddatei. */
      grid-template-columns: minmax(0, 1fr);
      aspect-ratio: 2;
      filter: var(--bike-art-filter);
      user-select: none;
    }

    /* Aufstandsschatten unter den Reifen: die Naben liegen bei jeder Radart auf denselben Punkten. */
    .shadow {
      position: absolute;
      z-index: -1;
      top: 92.5%;
      width: 40%;
      height: 9%;
      background: radial-gradient(
        closest-side,
        rgb(0 0 0 / 0.9),
        rgb(0 0 0 / 0.5) 45%,
        transparent
      );
    }

    .rear {
      left: 6.25%;
    }

    .front {
      left: 53.75%;
    }

    img {
      grid-area: 1 / 1;
      width: 100%;
      height: auto;
      -webkit-user-drag: none;
    }
  `,
})
export class BikeArt {
  type = input.required<BikeType>();
  brakes = input<BikeBrakes | undefined>();
  /** Steht auf dem Boden einer Bühne statt frei auf einer Karte. */
  grounded = input(false);

  /** Hinten zuerst: die vordere Hälfte überdeckt die Naht. */
  halves = computed(() => {
    const brakes = this.brakes() ?? defaultBrakes(this.type());
    const base = `bike-illustrations/${this.type()}`;
    return [
      `${base}-rear-${imageKey(brakes.rear)}.webp`,
      `${base}-front-${imageKey(brakes.front)}.webp`,
    ];
  });
}
