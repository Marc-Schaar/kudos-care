import { MeasurePipe } from '../../../../shared/units/measure-pipe';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { ActivatedRoute, RouterLink, RouterLinkActive } from '@angular/router';
import { Icon } from '../../../../shared/components/icon/icon';
import { Skeleton } from '../../../../shared/components/skeleton/skeleton';
import { NavigationService } from '../../../../shared/services/navigation-service/navigation-service';
import { BikeGarage } from '../../services/bike-garage/bike-garage';

/**
 * Kopf eines Rads auf der Bühne, gleich in Showroom und Werkstatt, damit beim Umschalten nichts springt:
 * Name, Bearbeiten, Laufleistung und darunter der Umschalter zwischen den beiden Seiten. Die Zahl
 * an "Werkstatt" zählt Überfälliges, sonst bald Fälliges.
 *
 * Jede Seite hat ihren eigenen Kopf. Damit sich der Umschalter trotzdem wie ein Schieber bewegt,
 * startet der Leuchtstreifen des neuen Kopfs dort, wo er im alten stand (`BikeGarage.switched`).
 */
@Component({
  selector: 'app-bike-header',
  imports: [Icon, RouterLink, RouterLinkActive, Skeleton, MeasurePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="g-top">
      <a class="g-back" [routerLink]="nav.to.bikes()">
        <app-icon name="chevron-left" [size]="16" />
        <ng-container i18n>Räder</ng-container>
      </a>
      @if (g.bike()) {
        <button
          type="button"
          class="g-btn small edit"
          aria-label="Rad bearbeiten"
          i18n-aria-label
          (click)="g.editingBike.set(true)"
        >
          <app-icon name="pencil" [size]="16" />
          <ng-container i18n>Bearbeiten</ng-container>
        </button>
      }
    </div>

    @if (g.bike(); as current) {
      <header class="head">
        <h1 class="g-stage-title">{{ current.name }}</h1>
        <p class="g-sub">
          {{ current.bike_type_display }}
          @if (current.total_distance_km != null) {
            · <span class="g-num">{{ current.total_distance_km | measure: 'distance' }}</span>
            @if ((current.indoor_distance_km ?? 0) >= 1) {
              <ng-container i18n
                >, davon
                <span class="g-num">{{ current.indoor_distance_km | measure: 'distance' }}</span>
                auf der Rolle</ng-container
              >
            }
          }
          @if (current.retired) {
            <ng-container i18n>· im Ruhestand</ng-container>
          }
          @if (g.mountedSets().length > 0) {
            · <span class="on-bike" i18n>Am Rad: {{ g.mountedSets().join(', ') }}</span>
          }
        </p>
      </header>
    } @else if (!g.failed()) {
      <app-skeleton height="calc(var(--t-stage) + 1.4rem)" width="min(20rem, 100%)" />
    }

    <nav
      class="g-seg seg"
      [class.slid]="g.switched"
      [style.--i]="side"
      [style.--from]="1 - side"
      aria-label="Ansicht des Rads"
      i18n-aria-label
    >
      <a
        [routerLink]="nav.to.bike(g.bikeId())"
        routerLinkActive="active"
        ariaCurrentWhenActive="page"
        [routerLinkActiveOptions]="{ exact: true }"
        i18n
        >Showroom</a
      >
      <a
        [routerLink]="nav.to.workshop(g.bikeId())"
        routerLinkActive="active"
        ariaCurrentWhenActive="page"
      >
        <ng-container i18n>Werkstatt</ng-container>
        @if (openCount() > 0) {
          <span class="g-count" [class.critical]="g.criticalCount() > 0">
            <span class="g-num">{{ openCount() }}</span>
            <span class="g-visually-hidden">
              @if (g.criticalCount() > 0) {
                <ng-container i18n>überfällig</ng-container>
              } @else {
                <ng-container i18n>bald fällig</ng-container>
              }
            </span>
          </span>
        }
      </a>
    </nav>
  `,
  styles: `
    :host {
      display: block;
    }

    .head {
      display: flex;
      flex-direction: column;
      gap: 0.35rem;
    }

    /* Ein langer Name bricht um, bevor er vor der Lampe steht. */
    .g-stage-title {
      max-width: 9em;
    }

    .on-bike {
      color: var(--text);
    }

    .seg {
      margin-top: 1rem;
      max-width: 28rem;
    }

    @media (prefers-reduced-motion: no-preference) {
      .slid::before {
        animation: slide 0.32s var(--ease-out);
      }
    }

    @keyframes slide {
      from {
        transform: translateX(calc(var(--from) * 100%));
      }
    }
  `,
})
export class BikeHeader {
  readonly nav = inject(NavigationService);
  readonly g = inject(BikeGarage);

  /** 0 = Showroom, 1 = Werkstatt. */
  readonly side = inject(ActivatedRoute).snapshot.routeConfig?.path?.endsWith('/werkstatt') ? 1 : 0;

  openCount = computed(() => this.g.openCount());

  constructor() {
    // Die andere Seite schon holen: sonst wartet der Schieber beim ersten Mal auf Code und Bild.
    afterNextRender(() => {
      if (this.side === 1) void import('../../pages/showroom-page/showroom-page');
      else void import('../../pages/workshop-page/workshop-page');
      new Image().src = `workshop/${this.side === 1 ? 'wall' : 'room'}.webp`;
    });
  }
}
