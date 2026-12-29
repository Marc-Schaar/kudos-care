import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../../../../shared/components/icon/icon';
import { NavigationService } from '../../../../shared/services/navigation-service/navigation-service';
import { Activity } from '../../../../shared/services/strava-service/strava-service';
import { formatDuration, rideKm, rideWeather } from '../../models/ride-insights';
import { RouteGlyph } from '../route-glyph/route-glyph';

/** Kurzname der Herkunft; Strava-Fahrten tragen keine Marke. */
export const SOURCE_LABELS: Record<string, string | null> = {
  strava: null,
  recorder: 'Radcomputer',
  file: 'Datei',
  manual: 'Von Hand',
};

/** Eine Fahrt als Zeile: auf der Startseite und in der Fahrtenliste dieselbe. */
@Component({
  selector: 'app-ride-row',
  imports: [DatePipe, DecimalPipe, Icon, RouterLink, RouteGlyph],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="g-row ride" [routerLink]="nav.to.activity(ride().id)">
      <app-route-glyph [track]="ride().track" />
      <span class="g-row-main">
        <span class="g-row-title name">{{ ride().name }}</span>
        <span class="g-row-sub">
          @if (ride().start_date) {
            {{ ride().start_date | date: 'EEE, d. MMM' : 'UTC' }}
          }
          @if (ride().elapsed_time) {
            · {{ duration() }}
          }
          @if (ride().indoor) {
            <span class="src">Rolle</span>
          }
          @if (sourceLabel(); as label) {
            <span class="src">{{ label }}</span>
          }
          @switch (ride().strava_upload_status) {
            @case ('pending') {
              <span class="up"><app-icon name="loader-circle" [size]="13" /> lädt zu Strava</span>
            }
            @case ('processing') {
              <span class="up"><app-icon name="loader-circle" [size]="13" /> lädt zu Strava</span>
            }
            @case ('failed') {
              <span class="up">Upload fehlgeschlagen</span>
            }
          }
        </span>
      </span>
      @if (weather(); as w) {
        <span class="weather">
          @if (w.wet) {
            <span class="wet">
              <app-icon name="droplets" [size]="15" />
              <span class="sr">nass</span>
            </span>
          }
          @if (w.avgTemperature !== null) {
            <span class="g-num temp">{{ w.avgTemperature | number: '1.0-0' }} °C</span>
          }
        </span>
      }
      <span class="g-num km">{{ km() | number: '1.0-1' }} km</span>
    </a>
  `,
  styles: `
    :host {
      display: block;
      /* Lange Listen: Zeilen außerhalb des Bilds werden gar nicht erst gezeichnet. */
      content-visibility: auto;
      contain-intrinsic-size: auto 3.75rem;
    }

    .name {
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }

    .weather {
      flex: none;
      display: flex;
      align-items: center;
      gap: 0.5rem;
      font-size: var(--t-sm);
      color: var(--muted);
    }

    .temp {
      display: none;
    }

    .wet {
      display: inline-flex;
      color: var(--rain);
    }

    .sr {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }

    /* Herkunft klein dabei: sie zählt beim Trennen von Strava (von dort Geholtes wird
       gelöscht, alles andere bleibt). Strava-Fahrten bleiben ohne Marke, sie sind der
       Normalfall der meisten Listen. */
    .src {
      display: inline-block;
      padding: 0 0.3rem;
      border: 1px solid var(--border);
      border-radius: var(--r-s);
      font-family: var(--font-data);
      font-size: var(--t-xs);
      text-transform: uppercase;
      letter-spacing: 0.02em;
    }

    .up {
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
      font-family: var(--font-data);
      font-size: var(--t-xs);
    }

    .km {
      flex: none;
      min-width: 4.5rem;
      font-size: var(--t-sm);
      font-weight: 500;
      text-align: right;
    }

    @media (min-width: 640px) {
      .temp {
        display: inline;
        min-width: 3rem;
        text-align: right;
      }
    }
  `,
})
export class RideRow {
  readonly nav = inject(NavigationService);

  ride = input.required<Activity>();

  km = computed(() => rideKm(this.ride()));
  duration = computed(() => formatDuration(this.ride().elapsed_time));
  weather = computed(() => rideWeather(this.ride()));
  sourceLabel = computed(() => SOURCE_LABELS[this.ride().source ?? 'strava'] ?? null);
}
