import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../../../../shared/components/icon/icon';
import { LoadError } from '../../../../shared/components/load-error/load-error';
import { Skeleton } from '../../../../shared/components/skeleton/skeleton';
import { NavigationService } from '../../../../shared/services/navigation-service/navigation-service';
import { GarageSheets } from '../../components/garage-sheets/garage-sheets';
import { RadKeller } from '../../components/rad-keller/rad-keller';
import { BikeGarage } from '../../services/bike-garage/bike-garage';

/**
 * Laufräder wechseln, unverändert in der Bedienung: Rad | Keller mit der Achse dazwischen, ein
 * Knopf je Satz. Hier stehen auch die Bereiche, von denen es eine zweite Instanz gibt (zwei
 * Sätze Bremsbeläge), weil sie über dieselbe Linie wechseln.
 */
@Component({
  selector: 'app-wheels-page',
  imports: [GarageSheets, Icon, LoadError, RadKeller, RouterLink, Skeleton],
  providers: [BikeGarage],
  template: `
    <div class="g-page">
      <a class="g-back" [routerLink]="nav.to.workshop(g.bikeId())">
        <app-icon name="chevron-left" [size]="16" />
        Werkstatt
      </a>
      <header class="head">
        <h1 class="g-title">Laufräder</h1>
        <p class="g-lead">Ein Satz ist am Rad. Was im Keller liegt, sammelt keine Kilometer.</p>
      </header>

      @if (g.garage()) {
        <app-rad-keller
          class="board"
          [board]="g.board()"
          [bikeId]="g.bikeId()"
          [partLabels]="g.partLabels()"
          (switch)="g.switching.set($event)"
          (link)="g.linkingWheels.set($event.members)"
          (addSet)="g.addingSet.set(true)"
        />
      } @else if (g.failed(); as reason) {
        <app-load-error
          class="board"
          [title]="g.failedTitle()"
          [failure]="reason"
          [busy]="g.loading()"
          (retry)="g.reload()"
        />
      } @else if (g.loading()) {
        <app-skeleton class="board" [count]="2" height="140px" />
      }
    </div>

    <app-garage-sheets />
  `,
  styles: `
    .head .g-lead {
      margin-top: 0.4rem;
    }

    .board {
      display: block;
      margin-top: 1.75rem;
    }
  `,
})
export class WheelsPage {
  readonly nav = inject(NavigationService);
  readonly g = inject(BikeGarage);
}
