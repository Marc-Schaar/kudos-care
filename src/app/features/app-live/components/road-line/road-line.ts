import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { BikeArt } from '../../../app-maintenance/components/bike-art/bike-art';
import { BikeBrakes, BikeType } from '../../../app-maintenance/models/maintenance.models';

/** Ohne Ziel steht das Rad hier: viel Straße dahinter, und davor ist alles offen. */
const OPEN_AT = 0.62;

/**
 * Die Fahrt als Straße: das Rad des Fahrers rollt von links nach rechts, hinter ihm die Linie dessen,
 * was er geschafft hat, vor ihm gestrichelt der Rest bis zum Ziel. Steht auf der Fahrbahn einer
 * Bühne (`scene="road"`). Die Seite setzt `--bike`, die Breite des Rads.
 */
@Component({
  selector: 'app-road-line',
  imports: [BikeArt],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="lane">
      <app-bike-art class="bike" [type]="type()" [brakes]="bike()?.brakes" [grounded]="true" />
      <div class="done"></div>
      <div class="ahead"></div>
      @if (left()) {
        <div class="goal"></div>
      }
    </div>
    <p class="figures">
      <span class="figure" i18n
        ><strong>{{ done() }}</strong> gefahren</span
      >
      @if (left(); as rest) {
        <span class="figure" i18n
          >noch <strong>{{ rest }}</strong></span
        >
      }
    </p>
  `,
  styleUrl: './road-line.css',
  host: {
    '[style.--at]': 'at() ?? openAt',
    '[class.open]': 'at() === null',
  },
})
export class RoadLine {
  readonly bike = input.required<{ type: BikeType; brakes: BikeBrakes } | null>();
  readonly done = input.required<string>();
  /** Rest bis zum Ziel, `null` ohne Route. */
  readonly left = input.required<string | null>();
  /** Anteil der Strecke, der geschafft ist. */
  readonly at = input.required<number | null>();

  protected readonly openAt = OPEN_AT;
  /** Wer kein Rad gewählt hat, fährt das schlichteste Bild. */
  protected readonly type = computed(() => this.bike()?.type ?? 'road');
}
