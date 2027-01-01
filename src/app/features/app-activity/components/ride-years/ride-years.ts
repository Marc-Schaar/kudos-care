import { Component, computed, input } from '@angular/core';
import { MeasurePipe } from '../../../../shared/units/measure-pipe';
import { buildYears, LAMPS, WEEKS, YearRide, YearWeek } from '../../models/ride-years';

const COLUMN = 10;
const LAMP_WIDTH = 7.4;
const ROW = 6;
const LAMP_HEIGHT = 4.6;

/**
 * Alle Jahre, Woche für Woche, als Lampen (Rechnung in `ride-years.ts`). Was schon da ist, brennt.
 * Nur Bild: die Zahlen stehen daneben im Text.
 */
@Component({
  selector: 'app-ride-years',
  imports: [MeasurePipe],
  template: `
    @for (year of years(); track year.year) {
      <div class="year">
        <span class="label g-num">{{ year.year }}</span>
        <svg [attr.viewBox]="viewBox" preserveAspectRatio="none">
          <path class="found" [attr.d]="path(year.weeks, 'lamps')" />
          <path class="lit" [attr.d]="path(year.weeks, 'lit')" />
        </svg>
        <span class="km g-num">{{ year.km | measure: 'distance' }}</span>
      </div>
    }
  `,
  styleUrl: './ride-years.css',
  host: { 'aria-hidden': 'true', '[class.many]': 'years().length > 6' },
})
export class RideYears {
  rides = input.required<YearRide[]>();
  readonly years = computed(() => buildYears(this.rides()));
  readonly viewBox = `0 0 ${WEEKS * COLUMN} ${LAMPS * ROW}`;

  path(weeks: YearWeek[], part: 'lamps' | 'lit'): string {
    return weeks
      .flatMap((week, column) =>
        Array.from(
          { length: week[part] },
          (_, lamp) =>
            `M${column * COLUMN} ${(LAMPS - lamp) * ROW - LAMP_HEIGHT}h${LAMP_WIDTH}v${LAMP_HEIGHT}h-${LAMP_WIDTH}z`,
        ),
      )
      .join('');
  }
}
