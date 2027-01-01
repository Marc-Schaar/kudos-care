import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
} from '@angular/core';
import { DayPipe } from '../../../../core/i18n/day-pipe';
import { MeasurePipe } from '../../../../shared/units/measure-pipe';
import { WarnClassPipe } from '../../../app-maintenance/pipes/warn-class/warn-class-pipe';
import { PassSheet } from '../../models/pass.models';
import { buildMonths, passVerdict, trustNotes } from '../../utils/pass-text';
import { NumberedPlace, numberPlaces } from '../../utils/timeline';
import { LifeDrawing } from '../life-drawing/life-drawing';
import { PartsList } from '../parts-list/parts-list';

/**
 * Der Rad-Pass als Zeichnungsblatt: das Rad auf seiner Geschichte, die Stückliste, der Verlauf und
 * unten rechts das Schriftfeld. Derselbe für den Käufer und in der Vorschau des Verkäufers.
 */
@Component({
  selector: 'app-pass-sheet',
  imports: [LifeDrawing, PartsList, DayPipe, MeasurePipe, WarnClassPipe],
  templateUrl: './pass-sheet.html',
  styleUrl: './pass-sheet.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PassSheetView {
  readonly sheet = input.required<PassSheet>();
  /** In der Vorschau steht das Blatt unter einer Überschrift, seine eigenen rücken zwei Stufen ein. */
  readonly embedded = input(false);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly verdict = computed(() => passVerdict(this.sheet()));
  protected readonly months = computed(() => buildMonths(this.sheet()));
  protected readonly notes = computed(() => trustNotes(this.sheet()));
  protected readonly numbers = computed(
    () => new Map(numberPlaces(this.sheet()).map((place) => [place.key, place.number])),
  );

  /** Von der Nummer in der Zeichnung zu ihrer Zeile in der Stückliste. */
  protected show(place: NumberedPlace): void {
    const row = this.host.nativeElement.querySelector<HTMLElement>(`#pos-${place.key}`);
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    row?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
    row?.focus({ preventScroll: true });
  }
}
