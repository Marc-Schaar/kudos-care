import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { BikeBrakes, BikeType } from '../../models/maintenance.models';
import { Point } from '../../shared/utils/blueprint';
import { BikeArt } from '../bike-art/bike-art';

/** Die Mitte des Bilds, für alles ohne festen Platz am Rad. */
const WHOLE: Point = { x: 200, y: 100 };

/**
 * Eine Stelle am eigenen Rad, nah herangeholt vor der Werkstattwand: das Foto einer Kachel. Ohne
 * `[at]` steht das ganze Rad da. Füllt seinen Rahmen (`.g-tile-photo`).
 *
 * Über Variablen einstellbar: `--zoom` = Größe einer Einheit des 400 × 200-Bilds, `--x`/`--y` = wo
 * die Stelle im Rahmen liegt, `--wall` = Größe eines Bildpunkts der Wand.
 */
@Component({
  selector: 'app-bike-closeup',
  imports: [BikeArt],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="wall"></span>
    <app-bike-art class="bike" [type]="type()" [brakes]="brakes()" />
  `,
  styles: `
    :host {
      position: absolute;
      inset: 0;
      display: block;
      overflow: hidden;
      --zoom: 1.75px;
      --x: 64%;
      --y: 36%;
    }

    :host(.whole) {
      --zoom: 0.72px;
      --x: 60%;
      --y: 36%;
    }

    /* Die Stelle an der Wand, auf die die Lampe fällt (Bildpunkt 1250/600 in workshop/wall.webp),
       liegt hinter dem Teil. Die Lampe selbst bleibt über dem Rahmen. */
    .wall {
      --px: var(--wall, 0.42px);
      position: absolute;
      left: calc(var(--x) - 1250 * var(--px));
      top: calc(var(--y) - 640 * var(--px));
      width: calc(2048 * var(--px));
      height: calc(1152 * var(--px));
      background: url('/workshop/wall.webp') 0 0 / 100% 100%;
    }

    .bike {
      position: absolute;
      left: calc(var(--x) - var(--at-x) * var(--zoom));
      top: calc(var(--y) - var(--at-y) * var(--zoom));
      width: calc(400 * var(--zoom));
    }
  `,
  host: {
    'aria-hidden': 'true',
    '[class.whole]': '!at()',
    '[style.--at-x]': 'point().x',
    '[style.--at-y]': 'point().y',
  },
})
export class BikeCloseup {
  type = input.required<BikeType>();
  brakes = input<BikeBrakes | undefined>();
  at = input<Point | null>(null);

  point = computed(() => this.at() ?? WHOLE);
}
