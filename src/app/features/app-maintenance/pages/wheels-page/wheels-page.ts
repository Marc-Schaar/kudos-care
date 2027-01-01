import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../../../../shared/components/icon/icon';
import { LoadError } from '../../../../shared/components/load-error/load-error';
import { Skeleton } from '../../../../shared/components/skeleton/skeleton';
import { Stage } from '../../../../shared/components/stage/stage';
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
  imports: [GarageSheets, Icon, LoadError, RadKeller, RouterLink, Skeleton, Stage],
  providers: [BikeGarage],
  template: `
    <app-stage class="stage" scene="wall">
      <div class="g-page on-stage">
        <a class="g-back" [routerLink]="nav.to.workshop(g.bikeId())">
          <app-icon name="chevron-left" [size]="16" />
          <ng-container i18n>Werkstatt</ng-container>
        </a>
        <header class="head">
          <h1 class="g-stage-title" i18n>Laufräder</h1>
          <p class="g-lead" i18n>
            Ein Satz ist am Rad. Was im Keller liegt, sammelt keine Kilometer.
          </p>
        </header>

        @if (g.garage()) {
          <app-rad-keller
            class="board"
            [board]="g.board()"
            [bikeId]="g.bikeId()"
            [bikeType]="g.bike()?.bike_type ?? 'other'"
            [brakes]="g.bike()?.brakes"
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
    </app-stage>

    <app-garage-sheets />
  `,
  styles: `
    /* Der ganze Wechsel spielt im Raum: die Bühne reicht bis unter die beiden Seiten. */
    .stage {
      --u: 0.5px;
      --lamp: 88%;
      --lamp-top: 5.5rem;
      --shade: 0.9;
      padding-bottom: 3.5rem;
    }

    @media (min-width: 960px) {
      .stage {
        --u: 0.78px;
        --lamp: 72%;
        --lamp-top: 5rem;
        padding-bottom: 4.5rem;
      }
    }

    /* Der Satz bleibt links von der Lampe. */
    .head .g-lead {
      max-width: 16.5rem;
      margin-top: 0.4rem;
    }

    @media (min-width: 640px) {
      .head .g-lead {
        max-width: 24rem;
      }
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
