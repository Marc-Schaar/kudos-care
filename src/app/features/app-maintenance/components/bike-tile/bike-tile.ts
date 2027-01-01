import { FigurePipe, UnitPipe } from '../../../../shared/units/measure-pipe';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { RouteCommands } from '../../../../shared/services/navigation-service/navigation-service';
import { BikeList, WarnStatus } from '../../models/maintenance.models';
import { WarnClassPipe } from '../../pipes/warn-class/warn-class-pipe';
import { BikeArt } from '../bike-art/bike-art';
import { StatusLamps } from '../status-lamps/status-lamps';

/**
 * Ein Rad als Kachel: es steht im Maßstab des Raums unter der Lampe wie im Showroom. Auf der
 * Startseite und unter "Räder" dieselbe.
 */
@Component({
  selector: 'app-bike-tile',
  imports: [BikeArt, RouterLink, StatusLamps, WarnClassPipe, FigurePipe, UnitPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="g-tile g-dark g-photo tile" [routerLink]="link()">
      <span class="g-tile-photo">
        <span class="wall"></span>
        <app-bike-art
          class="bike"
          [grounded]="true"
          [type]="bike().bike_type"
          [brakes]="bike().brakes"
        />
      </span>
      <span class="g-tile-title name">{{ bike().name }}</span>
      <span class="g-sub">{{ bike().bike_type_display }}</span>
      @if (bike().total_distance_km; as km) {
        <span class="g-figure km"
          >{{ km | figure: 'distance' }} <small>{{ 'distance' | unit }}</small></span
        >
      }
      @if (statuses().length > 0) {
        <app-status-lamps [statuses]="statuses()" />
      }
      @if (label(); as text) {
        <span class="g-pill" [class]="status() | warnClass">{{ text }}</span>
      } @else {
        <span class="g-sub" i18n>Noch keine Teile eingetragen</span>
        <span class="g-btn small setup" i18n>Einrichten</span>
      }
    </a>
  `,
  styles: `
    :host {
      display: block;
      container-type: inline-size;
    }

    /* Schmal steht das Rad über dem Text, breit rechts daneben. */
    .tile {
      --bike: 84cqw;
      --x: 50%;
      /* Hier beginnt der Boden. */
      --line: calc(0.5 * var(--bike) + 1.25rem);
      height: 100%;
      min-height: 0;
      padding: calc(var(--line) + 1.25rem) 1.1rem 1.1rem;
    }

    /* Im Maßstab des Raums ist das Rad 804 Bildpunkte breit, die Lampe hängt 90 rechts der Mitte
       (workshop/wall.webp: Lampe 1316, Boden 911). */
    .wall {
      --px: calc(var(--bike) / 804);
      position: absolute;
      left: calc(var(--x) - 1226 * var(--px));
      top: calc(var(--line) - 911 * var(--px));
      width: calc(2048 * var(--px));
      height: calc(1152 * var(--px));
      background: url('/workshop/wall.webp') 0 0 / 100% 100%;
    }

    .bike {
      position: absolute;
      left: calc(var(--x) - 0.5 * var(--bike));
      top: calc(var(--line) - 0.485 * var(--bike));
      width: var(--bike);
      isolation: isolate;
    }

    .g-tile-photo::after {
      background: linear-gradient(to top, #0e0f11 20%, transparent 52%);
    }

    .name {
      font-size: var(--t-2xl);
    }

    .km {
      font-size: 1.75rem;
    }

    .setup {
      align-self: flex-start;
    }

    @container (min-width: 32rem) {
      .tile {
        --bike: min(58cqw, 36rem);
        --x: calc(100% - 0.5 * var(--bike) - 1rem);
        --line: calc(0.5 * var(--bike) + 2.75rem);
        min-height: calc(var(--line) + 2.25rem);
        padding: 1.5rem calc(var(--bike) + 1.5rem) 1.5rem 1.5rem;
      }

      .g-tile-photo::after {
        background:
          linear-gradient(to top, #0e0f11, transparent 30%),
          linear-gradient(90deg, rgb(14 15 17 / 0.8) 20%, transparent 60%);
      }

      .km {
        margin-block: auto 0.25rem;
        padding-top: 0.75rem;
        font-size: var(--t-3xl);
      }
    }
  `,
})
export class BikeTile {
  bike = input.required<BikeList>();
  link = input.required<RouteCommands>();
  status = input<WarnStatus>('unknown');
  /** Die Ampel in Worten. Null: es sind noch keine Teile eingetragen. */
  label = input<string | null>(null);
  /** Eine Lampe je Teil und Pflege, wo sie bekannt sind. */
  statuses = input<readonly WarnStatus[]>([]);
}
