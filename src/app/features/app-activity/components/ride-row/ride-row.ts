import { DayPipe } from '../../../../core/i18n/day-pipe';
import { MeasurePipe, FigurePipe, UnitPipe } from '../../../../shared/units/measure-pipe';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../../../../shared/components/icon/icon';
import { NavigationService } from '../../../../shared/services/navigation-service/navigation-service';
import { Activity } from '../../../../shared/services/strava-service/strava-service';
import { formatDuration, rideBike, rideKm, rideWeather } from '../../models/ride-insights';
import { RouteGlyph } from '../route-glyph/route-glyph';

/** Eine Fahrt als Zeile: auf der Startseite und in der Fahrtenliste dieselbe. */
@Component({
  selector: 'app-ride-row',
  imports: [DayPipe, Icon, RouterLink, RouteGlyph, MeasurePipe, FigurePipe, UnitPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="g-row ride" [routerLink]="nav.to.activity(ride().id)">
      <app-route-glyph [track]="ride().track" />
      <span class="g-row-main">
        <span class="g-row-title name">{{ ride().name }}</span>
        <span class="g-row-sub">
          @if (ride().start_date) {
            {{ ride().start_date | day: 'weekdayShort' : 'UTC' }}
          }
          @if (ride().elapsed_time) {
            · <span class="nb">{{ duration() }}</span>
          }
          @if (ride().indoor) {
            <ng-container i18n>· Rolle</ng-container>
          }
          @switch (ride().strava_upload_status) {
            @case ('pending') {
              <span class="up"
                ><app-icon name="loader-circle" [size]="13" />
                <ng-container i18n>lädt zu Strava</ng-container></span
              >
            }
            @case ('processing') {
              <span class="up"
                ><app-icon name="loader-circle" [size]="13" />
                <ng-container i18n>lädt zu Strava</ng-container></span
              >
            }
            @case ('failed') {
              <span class="up" i18n>Upload fehlgeschlagen</span>
            }
          }
        </span>
        @if (bike(); as b) {
          <span class="g-row-sub bike" [class.missing]="b.missing">{{ b.text }}</span>
        }
      </span>
      @if (weather(); as w) {
        <span class="weather">
          @if (w.wet) {
            <span class="wet">
              <app-icon name="droplets" [size]="15" />
              <span class="sr" i18n>nass</span>
            </span>
          }
          @if (w.avgTemperature !== null) {
            <span class="g-num temp">{{ w.avgTemperature | measure: 'temperature' }}</span>
          }
        </span>
      }
      <span class="g-figure km"
        >{{ km() | figure: 'distance' : 1 }} <small>{{ 'distance' | unit }}</small></span
      >
    </a>
  `,
  styles: `
    :host {
      display: block;
      /* Lange Listen: Zeilen außerhalb des Bilds werden gar nicht erst gezeichnet. */
      content-visibility: auto;
      contain-intrinsic-size: auto 5.25rem;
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

    .bike {
      display: block;
    }

    /* Ohne Rad zählt die Fahrt nirgends als Verschleiß: das soll auffallen. */
    .bike.missing {
      color: var(--warn);
    }

    .nb {
      white-space: nowrap;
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
      min-width: 5rem;
      font-size: 1.625rem;
      font-weight: 600;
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
  /** Alle Räder. Leer, wenn die Liste nur eins zeigt: dann steht das Rad nicht an jeder Zeile. */
  bikes = input<readonly { id: number; name: string }[]>([]);

  km = computed(() => rideKm(this.ride()));
  duration = computed(() => formatDuration(this.ride().elapsed_time));
  weather = computed(() => rideWeather(this.ride()));
  bike = computed(() => rideBike(this.ride(), this.bikes()));
}
