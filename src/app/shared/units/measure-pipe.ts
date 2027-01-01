import { Pipe, PipeTransform } from '@angular/core';

import { Quantity, figure, formatNumber, markAt, measure, percent, unitOf } from './units';

/**
 * Metrischer Wert in der Einheit, die man eingestellt hat: `{{ km | measure: 'distance' }}` ergibt
 * „1.234 km“ oder „767 mi“. Unrein, damit ein Wechsel der Einheit sofort wirkt.
 */
@Pipe({ name: 'measure', pure: false })
export class MeasurePipe implements PipeTransform {
  transform(value: number | null | undefined, quantity: Quantity, max = 0, min = 0): string {
    return value == null ? '' : measure(value, quantity, max, min);
  }
}

/** Nur die Zahl dazu, wenn die Einheit klein daneben steht. */
@Pipe({ name: 'figure', pure: false })
export class FigurePipe implements PipeTransform {
  transform(value: number | null | undefined, quantity: Quantity, max = 0, min = 0): string {
    return value == null ? '' : figure(value, quantity, max, min);
  }
}

/** Eine Anzahl, wie man sie hier schreibt: „1.234“ oder „1,234“. */
@Pipe({ name: 'count' })
export class CountPipe implements PipeTransform {
  transform(value: number): string {
    return formatNumber(value);
  }
}

/** Stelle auf einer erfundenen Strecke, ohne Umrechnung: „km 20“ oder „Meile 20“. */
@Pipe({ name: 'mark', pure: false })
export class MarkPipe implements PipeTransform {
  transform(shown: number): string {
    return markAt(shown);
  }
}

/** „8 %“ oder „8%“, je nach Sprache. */
@Pipe({ name: 'pct' })
export class PctPipe implements PipeTransform {
  transform(value: string | number | null): string {
    return value == null ? '' : percent(value);
  }
}

/** Die Einheit dazu: `{{ 'distance' | unit }}` ergibt „km“ oder „mi“. */
@Pipe({ name: 'unit', pure: false })
export class UnitPipe implements PipeTransform {
  transform(quantity: Quantity): string {
    return unitOf(quantity);
  }
}
