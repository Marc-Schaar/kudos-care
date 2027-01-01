import { Component, computed, input } from '@angular/core';
import { hourLabel } from '../../../../core/i18n/hours';
import { StripHour } from './today';

/** Alle drei Stunden eine Zahl, sonst stoßen sie am Handy aneinander. */
const LABEL_EVERY = 3;

/**
 * Der Tag als Lampenreihe, eine je Stunde: das gute Fenster leuchtet, darüber steht der Regen. Nur
 * Bild, dieselben Angaben stehen als Sätze daneben.
 */
@Component({
  selector: 'app-hour-strip',
  template: `
    @for (hour of hours(); track hour.hour) {
      <span
        class="hour"
        [class.lit]="hour.lit"
        [class.past]="hour.past"
        [class.now]="hour.now"
        [class.blocked]="hour.blocked"
      >
        @if (anyRain()) {
          <span class="rain"><i [style.height.%]="hour.rain * 100"></i></span>
        }
        <i class="lamp"></i>
        <span class="label">{{ hour.hour % every === 0 ? label(hour.hour) : '' }}</span>
      </span>
    }
  `,
  styles: `
    :host {
      display: flex;
      gap: 3px;
    }

    .hour {
      display: flex;
      flex: 1;
      flex-direction: column;
      gap: 0.35rem;
      min-width: 0;
    }

    .rain {
      display: flex;
      align-items: flex-end;
      height: 2.25rem;
    }

    .rain i {
      width: 100%;
      background: linear-gradient(
        to top,
        var(--rain),
        color-mix(in srgb, var(--rain) 45%, transparent)
      );
      border-radius: 2px 2px 0 0;
    }

    .lamp {
      height: 0.8rem;
      background: color-mix(in srgb, var(--text) 20%, transparent);
      border-radius: var(--r-lamp);
    }

    .lit .lamp {
      background: var(--text);
      box-shadow: 0 0 16px -2px color-mix(in srgb, var(--text) 75%, transparent);
    }

    /* Was vorbei ist, verschwindet fast, und mit ihm sein Regen. */
    .past {
      opacity: 0.4;
    }

    /* Glätte, Gewitter, Sturm: durchgestrichen statt nur dunkel. */
    .blocked .lamp {
      background: repeating-linear-gradient(
        135deg,
        color-mix(in srgb, var(--text) 45%, transparent) 0 1.5px,
        transparent 1.5px 5px
      );
    }

    .label {
      min-height: 1rem;
      font: 400 var(--t-xs) / 1 var(--font-data);
      white-space: nowrap;
      color: var(--muted);
    }

    /* „Hier bist du“: die laufende Stunde. */
    .now .label::before {
      content: '';
      display: block;
      width: 0;
      height: 0;
      margin-bottom: 0.2rem;
      border: 0.3rem solid transparent;
      border-top: 0;
      border-bottom-color: var(--accent);
    }
  `,
  host: { 'aria-hidden': 'true' },
})
export class HourStrip {
  hours = input.required<StripHour[]>();

  readonly every = LABEL_EVERY;
  readonly label = hourLabel;
  anyRain = computed(() => this.hours().some((hour) => hour.rain > 0));
}
