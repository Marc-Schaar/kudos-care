import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Landscape } from '../../../../shared/components/landscape/landscape';
import { NavigationService } from '../../../../shared/services/navigation-service/navigation-service';
import { HourStrip } from './hour-strip';
import { NoticePrompt } from './notice-prompt';
import { RideOutlook } from './ride-window';
import { buildToday } from './today';

/**
 * „Heute fahren?“, mit der Antwort darunter: wann, bei welchem Wetter, in welche Richtung zuerst.
 * Die Überschrift setzt die Seite (`view().title`), hier steht die Karte. Was an Teilen fällig ist,
 * sagt die Tafel; `effect` nennt nur, was die Fahrt neu über eine Grenze schiebt.
 */
@Component({
  selector: 'app-ride-today',
  imports: [HourStrip, Landscape, NoticePrompt, RouterLink],
  template: `
    @let v = view();
    <div class="road g-dark g-photo">
      <app-landscape class="view" [wet]="v.wet" />
      <div class="text">
        <p class="g-verdict answer">{{ v.answer }}</p>
        <p class="conditions">{{ v.conditions }}</p>
      </div>
      <app-hour-strip [hours]="v.strip" />
      @if (v.advice.length || v.better || effect()) {
        <div class="text advice g-sub">
          @if (v.better) {
            <p class="strong">{{ v.better }}</p>
          }
          @if (v.advice.length) {
            <p>{{ v.advice.join(' ') }}</p>
          }
          @if (effect(); as text) {
            <p>{{ text }}</p>
          }
        </div>
      }
      @if (v.open) {
        <a class="g-btn go" [routerLink]="nav.to.radcomputer()" i18n>Radcomputer öffnen</a>
      }
      <app-notice-prompt />
      <p class="source" i18n>Wetter am Start deiner letzten Fahrt, von Open-Meteo</p>
    </div>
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
      --land: 0.34px;
      z-index: -1;
    }

    /* Die Landschaft tritt hinter die Schrift zurück. */
    .view::after {
      content: '';
      position: absolute;
      inset: 0;
      background: linear-gradient(90deg, rgb(12 13 15 / 0.8) 35%, rgb(12 13 15 / 0.45));
    }

    .text {
      display: flex;
      flex-direction: column;
      gap: 0.35rem;
      max-width: 44rem;
      text-wrap: pretty;
    }

    .answer {
      font-size: var(--t-2xl);
    }

    .conditions {
      font-size: var(--t-lg);
      color: var(--text);
    }

    .strong {
      font-weight: 500;
      color: var(--text);
    }

    .go {
      align-self: flex-start;
    }

    .source {
      font: 400 var(--t-xs) / 1.3 var(--font-data);
      color: var(--muted);
    }

    @container (min-width: 32rem) {
      .road {
        padding: 1.75rem;
      }
    }

    /* Quer über die Seite: links die Antwort, rechts der Tag. */
    @container (min-width: 52rem) {
      .road {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr);
        gap: 1.25rem 3rem;
      }

      .road > :where(:not(.view)) {
        grid-column: 1;
        justify-self: start;
      }

      .road > app-hour-strip {
        grid-column: 2;
        grid-row: 1 / span 2;
        place-self: center stretch;
      }

      .road > app-notice-prompt {
        grid-column: 1 / -1;
        justify-self: stretch;
      }
    }
  `,
})
export class RideToday {
  outlook = input.required<RideOutlook>();
  /** „Danach überfällig: Kette.“, aus der Prognose des Rads. */
  effect = input<string | null>(null);

  readonly nav = inject(NavigationService);
  view = computed(() => buildToday(this.outlook()));
}
