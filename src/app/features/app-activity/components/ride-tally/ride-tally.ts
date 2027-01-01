import { DayPipe } from '../../../../core/i18n/day-pipe';
import { MeasurePipe, FigurePipe, UnitPipe } from '../../../../shared/units/measure-pipe';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NavigationService } from '../../../../shared/services/navigation-service/navigation-service';
import { Activity } from '../../../../shared/services/strava-service/strava-service';
import { buildTally, TallyMark } from '../../models/ride-insights';

/**
 * Die Strichliste der letzten Monate: jede Fahrt ein Strich, Höhe nach Distanz, nasse in Blau.
 * Zeigt auf einen Blick, woher der Wetter-Aufschlag am Verschleiß-Lineal kommt.
 *
 * Für Screenreader und die Tastatur ist die Grafik ausgeblendet: dieselben Fahrten stehen als
 * Links in der Liste daneben, und hundert zusätzliche Tab-Stopps hülfen niemandem.
 */
@Component({
  selector: 'app-ride-tally',
  imports: [DayPipe, RouterLink, MeasurePipe, FigurePipe, UnitPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="tally">
      <figcaption>
        <dl class="g-stats">
          <div class="g-stat">
            <dt>
              @if (tally().since) {
                <ng-container i18n>seit {{ tally().since }}</ng-container>
              } @else {
                <ng-container i18n>gefahren</ng-container>
              }
            </dt>
            <dd>
              {{ tally().totalKm | figure: 'distance' }} <small>{{ 'distance' | unit }}</small>
            </dd>
          </div>
          <div class="g-stat">
            <dt>
              @if (tally().marks.length === 1) {
                <ng-container i18n="Anzahl|Anzahl">Fahrt</ng-container>
              } @else {
                <ng-container i18n="Anzahl|Anzahl">Fahrten</ng-container>
              }
            </dt>
            <dd>{{ tally().marks.length }}</dd>
          </div>
          @if (tally().wetCount !== null) {
            <div class="g-stat">
              <dt i18n>davon nass</dt>
              <dd class="wet-count">{{ tally().wetCount }}</dd>
            </div>
          }
        </dl>
      </figcaption>

      <div class="plot" aria-hidden="true" (mouseleave)="hover.set(null)">
        <div class="baseline"></div>
        @for (mark of tally().marks; track mark.id) {
          <a
            class="mark"
            tabindex="-1"
            [class.wet]="mark.wet"
            [class.on]="hover()?.id === mark.id"
            [style.left.%]="mark.x"
            [routerLink]="nav.to.activity(mark.id)"
            (mouseenter)="hover.set(mark)"
          >
            <span class="bar" [style.height.%]="mark.height"></span>
          </a>
        }
        @if (hover(); as mark) {
          <div class="tip" [style.left.%]="clamp(mark.x)">
            <span class="tip-name">{{ mark.name }}</span>
            <span class="tip-meta g-num">
              {{ mark.date | day: 'short' : 'UTC' }} · {{ mark.km | measure: 'distance' : 1 }}
              @if (mark.wet) {
                <ng-container i18n>· nass</ng-container>
              }
            </span>
          </div>
        }
      </div>

      <div class="axis" aria-hidden="true">
        @for (tick of tally().ticks; track tick.label + tick.x) {
          <span class="tick" [style.left.%]="tick.x">{{ tick.label }}</span>
        }
      </div>
    </figure>
  `,
  styles: `
    :host {
      display: block;
    }

    .g-stats {
      grid-template-columns: repeat(auto-fit, minmax(4.5rem, max-content));
      gap: 0.75rem 2.5rem;
    }

    dd small {
      font-size: 0.5em;
      font-weight: 600;
    }

    .wet-count {
      color: var(--rain);
    }

    .plot {
      position: relative;
      height: 5.5rem;
      margin-top: 1.25rem;
    }

    .baseline {
      position: absolute;
      inset: auto 0 0;
      height: 1px;
      background: var(--border);
    }

    /* Die Trefferfläche ist breiter als der Strich: drei Pixel trifft niemand. */
    .mark {
      position: absolute;
      top: 0;
      bottom: 0;
      display: flex;
      align-items: flex-end;
      justify-content: center;
      width: 0.75rem;
      transform: translateX(-50%);
    }

    /* Lampen übereinander, wie im Verschleiß-Lineal nebeneinander. */
    .bar {
      width: 7px;
      background: color-mix(in srgb, var(--text) 62%, transparent);
      mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'%3E%3Crect y='33%25' width='100%25' height='67%25' rx='1.5'/%3E%3C/svg%3E")
        0 100% / 100% 6px round;
      transition: background-color 0.1s var(--ease-out);
    }

    .mark.wet .bar {
      background: var(--rain);
    }

    .mark.on .bar {
      background: var(--text);
    }

    .tip {
      position: absolute;
      bottom: calc(100% - 0.75rem);
      z-index: 2;
      display: flex;
      flex-direction: column;
      max-width: 14rem;
      padding: 0.35rem 0.6rem;
      background: var(--surface2);
      border: 1px solid var(--border);
      border-radius: var(--r-s);
      box-shadow: var(--e-float);
      transform: translateX(-50%);
      pointer-events: none;
      white-space: nowrap;
    }

    .tip-name {
      overflow: hidden;
      font-size: var(--t-sm);
      font-weight: 500;
      text-overflow: ellipsis;
    }

    .tip-meta {
      font-size: var(--t-xs);
      color: var(--muted);
    }

    .axis {
      position: relative;
      height: 1.25rem;
      margin-top: 0.25rem;
    }

    .tick {
      position: absolute;
      font-family: var(--font-data);
      font-size: var(--t-xs);
      color: var(--muted);
      transform: translateX(-50%);
    }
  `,
})
export class RideTally {
  readonly nav = inject(NavigationService);

  activities = input.required<Activity[]>();
  months = input(6);

  hover = signal<TallyMark | null>(null);

  tally = computed(() => buildTally(this.activities(), new Date(), this.months()));

  /** Hält den Hinweis innerhalb der Grafik, auch über dem ersten und letzten Strich. */
  clamp(x: number): number {
    return Math.min(Math.max(x, 22), 78);
  }
}
