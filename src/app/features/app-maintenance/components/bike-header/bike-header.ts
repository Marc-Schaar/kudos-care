import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { Icon } from '../../../../shared/components/icon/icon';
import { Skeleton } from '../../../../shared/components/skeleton/skeleton';
import { NavigationService } from '../../../../shared/services/navigation-service/navigation-service';
import { BikeGarage } from '../../services/bike-garage/bike-garage';

/**
 * Kopf eines Rads, gleich auf Showroom und Werkstatt, damit beim Umschalten nichts springt:
 * Name, Bearbeiten, Laufleistung und darunter der Umschalter zwischen den beiden Seiten. Die Zahl
 * an "Werkstatt" zählt Überfälliges, sonst bald Fälliges.
 */
@Component({
  selector: 'app-bike-header',
  imports: [DecimalPipe, Icon, RouterLink, RouterLinkActive, Skeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="g-back" [routerLink]="nav.to.bikes()">
      <app-icon name="chevron-left" [size]="16" />
      Räder
    </a>

    @if (g.bike(); as current) {
      <header class="head">
        <div class="title-row">
          <h1 class="g-title">{{ current.name }}</h1>
          <button
            type="button"
            class="g-btn small edit"
            aria-label="Rad bearbeiten"
            (click)="g.editingBike.set(true)"
          >
            <app-icon name="pencil" [size]="16" />
            Bearbeiten
          </button>
        </div>
        <p class="g-sub">
          {{ current.bike_type_display }}
          @if (current.total_distance_km != null) {
            · <span class="g-num">{{ current.total_distance_km | number: '1.0-0' }} km</span>
            @if ((current.indoor_distance_km ?? 0) >= 1) {
              , davon
              <span class="g-num">{{ current.indoor_distance_km | number: '1.0-0' }}</span>
              auf der Rolle
            }
          }
          @if (current.retired) {
            · im Ruhestand
          }
          @if (onBike().length > 0) {
            · <span class="on-bike">Am Rad: {{ onBike().join(', ') }}</span>
          }
        </p>
      </header>
    } @else if (!g.failed()) {
      <app-skeleton height="3rem" width="min(20rem, 100%)" />
    }

    <nav class="g-seg seg" aria-label="Ansicht des Rads">
      <a
        [routerLink]="nav.to.bike(g.bikeId())"
        routerLinkActive="active"
        ariaCurrentWhenActive="page"
        [routerLinkActiveOptions]="{ exact: true }"
        >Showroom</a
      >
      <a
        [routerLink]="nav.to.workshop(g.bikeId())"
        routerLinkActive="active"
        ariaCurrentWhenActive="page"
      >
        Werkstatt
        @if (openCount() > 0) {
          <span class="g-count" [class.critical]="g.criticalCount() > 0">
            <span class="g-num">{{ openCount() }}</span>
            <span class="g-visually-hidden">{{
              g.criticalCount() > 0 ? 'überfällig' : 'bald fällig'
            }}</span>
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
      gap: 0.1rem;
    }

    .title-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.25rem;
    }

    .title-row .g-title {
      min-width: 0;
      overflow-wrap: anywhere;
    }

    .edit {
      flex: none;
    }

    .on-bike {
      color: var(--text);
    }

    .seg {
      margin-top: 1rem;
      max-width: 28rem;
    }
  `,
})
export class BikeHeader {
  readonly nav = inject(NavigationService);
  readonly g = inject(BikeGarage);

  /**
   * Die Laufradsätze, die gerade am Rad sind. Nur der Showroom gibt sie mit: in der Werkstatt
   * steht dasselbe schon auf der Kachel "Laufräder".
   */
  onBike = input<string[]>([]);

  openCount = computed(() => this.g.openCount());
}
