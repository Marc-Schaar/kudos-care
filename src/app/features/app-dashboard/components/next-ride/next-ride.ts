import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Landscape } from '../../../../shared/components/landscape/landscape';
import { NextRideForecast } from '../../../app-maintenance/models/maintenance.models';
import { DueItem } from '../../../app-maintenance/shared/utils/utils';
import { buildForecast } from './forecast';
import { buildWeather } from './weather';

/**
 * Die Prognose als Blick auf die Straße: wann du wohl wieder fährst, bei welchem Wetter, und was
 * danach fällig ist. Anders als die Vorhersage-Mail erscheint sie bei jedem Abstand; die Mail ist
 * der Alarm, das hier die Vorschau. Was zu tun ist, steht auf der Tafel, hier gibt es keine Liste.
 */
@Component({
  selector: 'app-next-ride',
  imports: [Landscape],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let v = view();
    @let w = weather();
    @if (v.kind === 'pending') {
      <p class="g-empty">{{ v.sentence }}</p>
    } @else {
      <div class="road g-dark g-photo">
        <app-landscape class="view" [wet]="w.kind === 'ready' && w.wet" />
        <div class="text">
          <p class="g-verdict sentence">{{ v.sentence }}</p>
          @if (place(); as text) {
            <p class="g-sub">{{ text }}</p>
          }
        </div>
        @if (w.kind === 'ready') {
          <dl class="g-stats">
            @for (figure of w.figures; track figure.label) {
              <div class="g-stat">
                <dt>{{ figure.label }}</dt>
                <dd>
                  {{ figure.value }} <small>{{ figure.unit }}</small>
                </dd>
                @if (figure.note) {
                  <dd class="g-sub note">{{ figure.note }}</dd>
                }
              </div>
            }
          </dl>
        }
        @if (v.effect || wear() || explain()) {
          <div class="text g-sub">
            @if (v.effect) {
              <p class="effect">{{ v.effect }}</p>
            }
            @if (wear(); as text) {
              <p>{{ text }}</p>
            }
            @if (explain()) {
              @if (w.kind === 'consent') {
                <p i18n>
                  Das Wetter am Fahrtag steht hier, sobald du im Konto die Wetterdaten erlaubst.
                </p>
              }
              <p>{{ v.basis }}</p>
            }
          </div>
        }
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
      container-type: inline-size;
    }

    .road {
      position: relative;
      isolation: isolate;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      gap: 1.25rem;
      padding: 1.25rem 1.1rem;
      border-radius: var(--r-m);
    }

    .view {
      --ground: 2.5rem;
      --land: 0.3px;
      z-index: -1;
    }

    /* Die Landschaft tritt hinter die Schrift zurück. */
    .view::after {
      content: '';
      position: absolute;
      inset: 0;
      background: linear-gradient(90deg, rgb(12 13 15 / 0.78) 40%, rgb(12 13 15 / 0.3));
    }

    .sentence {
      font-size: var(--t-2xl);
    }

    .text {
      display: flex;
      flex-direction: column;
      gap: 0.35rem;
      max-width: 44rem;
    }

    .g-stats {
      grid-template-columns: repeat(auto-fit, minmax(7rem, max-content));
      gap: 1rem 2.25rem;
    }

    dd small {
      font-size: 0.55em;
      font-weight: 600;
    }

    .note {
      font: 400 var(--t-sm) / 1.4 var(--font-text);
    }

    .effect {
      font-weight: 500;
      color: var(--text);
    }

    @container (min-width: 32rem) {
      .road {
        padding: 1.75rem;
      }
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

  /** "Canyon Grizl · Bedeckt" */
  place = computed(() => {
    const w = this.weather();
    return [this.bikeName(), w.kind === 'ready' ? w.condition : null].filter(Boolean).join(' · ');
  });

  /** Nur wenn das Wetter etwas kostet: "Bei Nässe verschleißt der Antrieb 45 % schneller." */
  wear = computed(() => {
    const w = this.weather();
    return w.kind === 'ready' && w.tone === 'warn' ? w.wear : null;
  });
}
