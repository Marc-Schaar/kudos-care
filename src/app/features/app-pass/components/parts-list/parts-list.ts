import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { DayPipe, formatDay } from '../../../../core/i18n/day-pipe';
import { MeasurePipe } from '../../../../shared/units/measure-pipe';
import { WarnClassPipe } from '../../../app-maintenance/pipes/warn-class/warn-class-pipe';
import { PassReading, PassSheet } from '../../models/pass.models';
import { careText, predecessors, readingText, stateText } from '../../utils/pass-text';
import { numberPlaces, shortCare } from '../../utils/timeline';

/** Jede Stelle am Rad mit ihrer Nummer aus der Zeichnung: was dran ist, wie es steht, was davor war. */
@Component({
  selector: 'app-parts-list',
  imports: [DayPipe, MeasurePipe, WarnClassPipe],
  templateUrl: './parts-list.html',
  styleUrl: './parts-list.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PartsList {
  readonly sheet = input.required<PassSheet>();
  /** In der Vorschau des Verkäufers liegen die Überschriften zwei Stufen tiefer. */
  readonly embedded = input(false);

  private readonly places = computed(() => numberPlaces(this.sheet()));
  protected readonly groups = computed(() => {
    const places = this.places();
    return [
      { cellar: false, places: places.filter((place) => !place.in_cellar) },
      { cellar: true, places: places.filter((place) => place.in_cellar) },
    ].filter((group) => group.places.length > 0);
  });

  protected readonly restTitle = $localize`Weitere Teile`;
  protected readonly stateText = stateText;
  protected readonly careText = careText;
  protected readonly careName = shortCare;
  protected readonly predecessors = predecessors;

  /** „Geprüft am 5. Dezember 2026, 1,6 mm Belag“ */
  protected checkText(check: PassReading): string {
    const date = formatDay(check.date, 'medium');
    const reading = readingText(check);
    return reading
      ? $localize`Geprüft am ${date}:date:, ${reading}:reading:`
      : $localize`Geprüft am ${date}:date:`;
  }
}
