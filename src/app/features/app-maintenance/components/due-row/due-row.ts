import { figure, formatNumber, measure, unitOf } from '../../../../shared/units/units';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { DueItem, tachoKm } from '../../shared/utils/utils';
import { WearMeter } from '../wear-meter/wear-meter';

/**
 * Ein Posten auf der Tafel "Zu tun": wie weit noch, was, woraus sich das ergibt, und der eine
 * passende Knopf. Ein Tipp daneben öffnet das Teil selbst, dort lässt es sich auch ersetzen.
 *
 * Mit `[lead]` groß, als Anzeige: das Dringendste. Nur sein Knopf ist die Hauptaktion.
 */
@Component({
  selector: 'app-due-row',
  imports: [WearMeter],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" class="open" (click)="opened.emit()">
      <span class="name">{{ item().title }}</span>
      @if (figure(); as f) {
        <span class="figure g-figure" [class]="item().status">
          @if (f.over) {
            {{ f.value }} <small>{{ f.unit }}&ngsp;</small><small class="word" i18n>drüber</small>
          } @else {
            <small class="word" i18n>noch&ngsp;</small>{{ f.value }} <small>{{ f.unit }}</small>
          }
        </span>
      } @else if (item().remaining) {
        <span class="figure g-figure" [class]="item().status">
          <small class="word">{{ item().remaining }}</small>
        </span>
      }
      <span class="meta">
        @if (note(); as text) {
          <span class="note">{{ text }}</span>
        }
        {{ where() }} · {{ detail() }}
      </span>
      @if (item().ratio === null) {
        <!-- Ohne Stand gibt es nichts zu zeichnen. -->
      } @else if (item().component; as part) {
        <app-wear-meter class="meter" [part]="part" [limitLabel]="lead()" />
      } @else {
        <app-wear-meter class="meter" [ratio]="item().ratio" [limitLabel]="lead()" />
      }
    </button>

    <button
      type="button"
      class="g-btn act"
      [class.primary]="lead()"
      [attr.aria-label]="action() + ': ' + item().title"
      (click)="acted.emit()"
    >
      {{ action() }}
    </button>
  `,
  styles: `
    /* Am Handy steht die Zahl oben neben dem Knopf und der Name hat darunter die ganze Breite. */
    :host {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: start;
      padding-block: 0.9rem;
    }

    .open {
      grid-area: 1 / 1 / 2 / 3;
      display: grid;
      grid-template-areas: 'figure' 'name' 'meta' 'meter';
      grid-template-columns: minmax(0, 1fr);
      padding: 0;
      background: none;
      border: 0;
      color: var(--text);
      font: inherit;
      text-align: left;
      cursor: pointer;
    }

    .act {
      grid-area: 1 / 2;
      min-width: 6.25rem;
    }

    .name {
      grid-area: name;
      font: 600 1.25rem / 1.12 var(--font-display);
      letter-spacing: 0.005em;
      overflow-wrap: break-word;
      hyphens: auto;
      transition: color 0.12s var(--ease-out);
    }

    .figure {
      grid-area: figure;
      align-self: center;
      min-height: 2.75rem;
      font-size: 2.125rem;
      line-height: 1.3;
      font-weight: 600;
    }

    .word {
      color: var(--muted);
    }

    .warn .word {
      color: var(--warn);
    }

    .critical .word {
      color: var(--critical);
    }

    .meta {
      grid-area: meta;
      margin-top: 0.15rem;
      font-size: var(--t-sm);
      line-height: 1.4;
      color: var(--muted);
    }

    .note {
      display: block;
      color: var(--warn);
    }

    .meter {
      grid-area: meter;
      margin-top: 0.65rem;
    }

    @media (hover: hover) and (pointer: fine) {
      .open:hover .name {
        color: var(--accent);
      }
    }

    .open:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 4px;
      border-radius: var(--r-s);
    }

    @media (min-width: 640px) {
      :host(:not(.lead)) {
        column-gap: 1.25rem;
        align-items: center;
      }

      :host(:not(.lead)) .open {
        grid-column: 1;
        grid-template-areas: 'name figure' 'meta figure' 'meter meter';
        grid-template-columns: minmax(0, 1fr) auto;
        column-gap: 1.25rem;
      }
    }

    /* ── Das Dringendste ───────────────────────────────────────────────────── */

    :host(.lead) {
      display: flex;
      flex-direction: column;
      align-items: stretch;
      gap: 1.1rem;
    }

    :host(.lead) .open {
      grid-template-areas: 'name' 'figure' 'meter' 'meta';
    }

    :host(.lead) .name {
      font-size: var(--t-xl);
      text-wrap: balance;
    }

    :host(.lead) .figure {
      margin-top: 0.35rem;
      min-height: 0;
      font-size: clamp(3.75rem, 2.6rem + 4.4vw, 6rem);
      font-weight: 700;
      line-height: 1;
    }

    :host(.lead) .figure small {
      font-size: 0.32em;
    }

    :host(.lead) .meter {
      --lamp: 0.8rem;
      margin-top: 0.85rem;
    }

    :host(.lead) .meta {
      margin-top: 0.25rem;
    }

    :host(.lead) .act {
      min-height: 3rem;
      font-size: 1.1875rem;
    }

    @media (min-width: 640px) {
      :host(.lead) .act {
        align-self: flex-start;
        min-width: 11rem;
      }
    }
  `,
  host: { '[class.lead]': 'lead()' },
})
export class DueRow {
  item = input.required<DueItem>();
  /** Warum ein noch gutes Teil schon in der Liste steht. */
  note = input<string | null>(null);
  /** Gesetzt, sobald die Liste mehrere Räder mischt. */
  bikeName = input<string | null>(null);
  /** Das Dringendste, groß. */
  lead = input(false);
  opened = output<void>();
  acted = output<void>();

  action = computed(() => (this.item().interval ? $localize`Erledigt` : $localize`Prüfen`));

  /** Die Zahl, nach der man handelt, zerlegt für die Anzeige. Genau an der Grenze steht ein Wort. */
  figure = computed(() => {
    const left = this.item().left;
    const value = left ? Math.round(Math.abs(left.value)) : 0;
    if (!left || value === 0) return null;
    return {
      value: left.unit === 'km' ? figure(value, 'distance') : formatNumber(value),
      unit:
        left.unit === 'km'
          ? unitOf('distance')
          : value === 1
            ? $localize`:Einheit|Einheit:Tag`
            : $localize`:Einheit|Einheit:Tage`,
      over: left.value < 0,
    };
  });

  where = computed(() => [this.bikeName(), this.item().where].filter(Boolean).join(', '));

  /** Mit Wetteraufschlag beide Zahlen in Worten: "2.398 km" allein passt zu keinem Tacho. */
  detail = computed(() => {
    const { component, detail } = this.item();
    const basis = component?.wear_basis;
    const tacho = component ? tachoKm(component) : null;
    if (!basis || tacho === null) return detail;
    const ridden = measure(tacho, 'distance');
    const like = figure(basis.used, 'distance');
    const lasts = measure(basis.limit, 'distance');
    return basis.since_check
      ? $localize`${ridden}:ridden: gefahren seit der Prüfung, mit Wetter wie ${like}:like: · hält ${lasts}:lasts:`
      : $localize`${ridden}:ridden: gefahren, mit Wetter wie ${like}:like: · hält ${lasts}:lasts:`;
  });
}
