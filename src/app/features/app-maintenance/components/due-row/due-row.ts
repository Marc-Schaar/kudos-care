import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { WarnClassPipe } from '../../pipes/warn-class/warn-class-pipe';
import { DueItem, tachoKm } from '../../shared/utils/utils';
import { WearMeter } from '../wear-meter/wear-meter';

const km = (value: number): string => Math.round(value).toLocaleString('de-DE');

/**
 * Eine Zeile auf dem Zettel "Zu tun": was, wie weit noch, woraus sich das ergibt, und der eine
 * passende Knopf. Ein Tipp auf die Zeile öffnet das Teil selbst, dort lässt es sich auch ersetzen.
 */
@Component({
  selector: 'app-due-row',
  imports: [WarnClassPipe, WearMeter],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" class="g-row row" (click)="opened.emit()">
      <span class="g-dot dot" [class]="item().status | warnClass"></span>
      <span class="g-row-main">
        <span class="head">
          <span class="g-row-title">{{ item().title }}</span>
          @if (item().remaining) {
            <span
              class="g-num remaining"
              [class.over]="item().status === 'critical'"
              [class.soon]="item().status === 'warn'"
              >{{ item().remaining }}</span
            >
          }
        </span>
        @if (note(); as text) {
          <span class="g-row-sub note">{{ text }}</span>
        }
        <span class="g-row-sub">{{ where() }} · {{ detail() }}</span>
        @if (item().component; as part) {
          <app-wear-meter class="meter" [part]="part" [limitLabel]="limitLabel()" />
        } @else {
          <app-wear-meter
            class="meter"
            [ratio]="item().ratio"
            [status]="item().status"
            [limitLabel]="limitLabel()"
          />
        }
      </span>
    </button>

    <button
      type="button"
      class="g-btn small act"
      [attr.aria-label]="action() + ': ' + item().title"
      (click)="acted.emit()"
    >
      {{ action() }}
    </button>
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
    }

    .row {
      flex: 1 1 auto;
      min-width: 0;
      align-items: flex-start;
      /* Der Zettel hat schon Rand: am Handy zählt hier jeder Millimeter für den Namen. */
      padding-inline: 0 0.75rem;
    }

    .dot {
      margin-top: 0.35rem;
    }

    .head {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      justify-content: space-between;
      gap: 0 0.75rem;
    }

    .remaining {
      flex: none;
      font-size: var(--t-sm);
      font-weight: 500;
      color: var(--text);
    }

    .remaining.soon {
      font-weight: 600;
      color: var(--warn);
      text-shadow: var(--text-glow-warn);
    }

    .remaining.over {
      font-weight: 600;
      color: var(--critical);
      text-shadow: var(--text-glow-critical);
    }

    .note {
      color: var(--warn);
      font-weight: 500;
    }

    .meter {
      margin-top: 0.4rem;
    }

    .act {
      flex: none;
      /* Gleich breit, damit die Lineale untereinander dieselbe Skala haben. */
      min-width: 5.5rem;
    }

    /* Sehr schmal bräche der Titel neben dem Knopf mitten im Wort. */
    @media (max-width: 359px) {
      :host {
        flex-wrap: wrap;
      }

      .row {
        flex: 1 1 100%;
      }

      .act {
        margin: -0.25rem 0 0.7rem 1.4rem;
      }
    }
  `,
})
export class DueRow {
  item = input.required<DueItem>();
  /** Warum ein noch gutes Teil schon in der Liste steht. */
  note = input<string | null>(null);
  /** Gesetzt, sobald die Liste mehrere Räder mischt. */
  bikeName = input<string | null>(null);
  /** Das Wort "Grenze" am Lineal, nur bei der ersten Zeile. */
  limitLabel = input(false);
  opened = output<void>();
  acted = output<void>();

  action = computed(() => (this.item().interval ? 'Erledigt' : 'Prüfen'));

  where = computed(() => [this.bikeName(), this.item().where].filter(Boolean).join(', '));

  /** Mit Wetteraufschlag beide Zahlen in Worten: "2.398 km" allein passt zu keinem Tacho. */
  detail = computed(() => {
    const { component, detail } = this.item();
    const basis = component?.wear_basis;
    const tacho = component ? tachoKm(component) : null;
    if (!basis || tacho === null) return detail;
    const since = basis.since_check ? ' seit der Prüfung' : '';
    return `${km(tacho)} km gefahren${since}, mit Wetter wie ${km(basis.used)} · hält ${km(basis.limit)} km`;
  });
}
