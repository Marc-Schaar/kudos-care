import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { NextRideForecast } from '../../../app-maintenance/models/maintenance.models';
import { DueItem } from '../../../app-maintenance/shared/utils/utils';
import { buildForecast } from './forecast';
import { buildWeather } from './weather';

/**
 * Die Prognose als eine Zeile: wann du wohl wieder fährst, bei welchem Wetter, und was danach
 * fällig ist. Anders als die Vorhersage-Mail erscheint sie bei jedem Abstand; die Mail ist der
 * Alarm, das hier die Vorschau. Was zu tun ist, steht auf dem Zettel, hier gibt es keine Liste.
 */
@Component({
  selector: 'app-next-ride',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let v = view();
    @if (v.kind === 'pending') {
      <p class="g-empty">{{ v.sentence }}</p>
    } @else {
      <div class="g-card box">
        <p class="g-row-title">{{ v.sentence }}</p>
        @if (facts(); as text) {
          <p class="g-row-sub">{{ text }}</p>
        }
        @if (v.effect) {
          <p class="g-row-sub">{{ v.effect }}</p>
        }
        @if (wear(); as text) {
          <p class="g-row-sub">{{ text }}</p>
        }
        @if (explain()) {
          @if (weather().kind === 'consent') {
            <p class="g-row-sub">
              Das Wetter am Fahrtag steht hier, sobald du im Konto die Wetterdaten erlaubst.
            </p>
          }
          <p class="g-row-sub">{{ v.basis }}</p>
        }
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
    }

    .box {
      display: flex;
      flex-direction: column;
      gap: 0.2rem;
      padding: 0.9rem;
    }
  `,
})
export class NextRide {
  forecast = input.required<NextRideForecast>();
  /** Alle Posten des Rads (ungefiltert), aus denen die Namen kommen. */
  due = input.required<DueItem[]>();
  /** Auf der Startseite: welches Rad gemeint ist. */
  bikeName = input<string | null>(null);
  /** Im Showroom steht dabei, woher die Schätzung kommt. */
  explain = input(false);

  view = computed(() => buildForecast(this.forecast(), this.due()));
  weather = computed(() => buildWeather(this.forecast().weather));

  /** "Canyon Grizl · bedeckt, 0 bis 3 °C, 70 % Regenrisiko" */
  facts = computed(() => {
    const w = this.weather();
    const report =
      w.kind === 'ready'
        ? [w.condition, w.temperature, w.rain, `${w.windLabel} ${w.wind}`]
            .filter(Boolean)
            .join(', ')
        : '';
    return [this.bikeName(), report].filter(Boolean).join(' · ');
  });

  /** Nur wenn das Wetter etwas kostet: "Bei Nässe verschleißt der Antrieb 45 % schneller." */
  wear = computed(() => {
    const w = this.weather();
    return w.kind === 'ready' && w.tone === 'warn' ? w.wear : null;
  });
}
