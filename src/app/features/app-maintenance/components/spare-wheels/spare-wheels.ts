import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * Zwei Laufräder an der Kellerwand unter der Lampe: das Bild für alles, was gerade nicht am Rad ist.
 * Füllt seinen Rahmen wie `app-bike-closeup`. Mit der Klasse `bare` ohne Wand, wenn dahinter schon
 * eine Bühne steht.
 *
 * `--size` = Durchmesser, `--x`/`--y` = linke obere Ecke des vorderen Laufrads.
 */
@Component({
  selector: 'app-spare-wheels',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="wall"></span>
    <img class="wheel behind" alt="" loading="lazy" src="workshop/wheel.webp" />
    <img class="wheel" alt="" loading="lazy" src="workshop/wheel.webp" />
  `,
  styles: `
    :host {
      --size: 14.5rem;
      --x: 52%;
      --y: 12%;
      position: absolute;
      inset: 0;
      display: block;
      overflow: hidden;
    }

    /* Der Lichtfleck der Lampe (Bildpunkt 1180/560 in workshop/wall.webp) liegt hinter den Rädern. */
    .wall {
      --px: 0.6px;
      position: absolute;
      left: calc(var(--x) + var(--size) * 0.6 - 1180 * var(--px));
      top: calc(30% - 560 * var(--px));
      width: calc(2048 * var(--px));
      height: calc(1152 * var(--px));
      background: url('/workshop/wall.webp') 0 0 / 100% 100%;
    }

    :host(.bare) .wall {
      display: none;
    }

    .wheel {
      position: absolute;
      left: var(--x);
      top: var(--y);
      width: var(--size);
      max-width: none;
      height: auto;
      filter: brightness(0.9);
    }

    .wheel.behind {
      left: calc(var(--x) + var(--size) * 0.55);
      top: calc(var(--y) - var(--size) * 0.06);
      filter: brightness(0.6);
    }
  `,
  host: { 'aria-hidden': 'true' },
})
export class SpareWheels {}
