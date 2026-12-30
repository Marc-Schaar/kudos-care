import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * Die Werkstatt hinter den Anmeldeseiten. Füllt immer genau ein Fenster: der Schwenk von der
 * Landing-Page (`CameraPan`) legt dieselbe Komponente deckungsgleich darüber, sonst springt das
 * Bild beim Übergeben.
 */
@Component({
  selector: 'app-workshop',
  template: `
    <picture>
      <source media="(max-aspect-ratio: 4/5)" srcset="workshop/workshop-m.webp" />
      <img src="workshop/workshop.webp" alt="" decoding="sync" />
    </picture>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
      height: 100dvh;
      overflow: hidden;
      background: #0e0f11;
      pointer-events: none;
    }
    img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: cover;
      object-position: 0 50%;
    }
    @media (max-aspect-ratio: 4/5) {
      img {
        object-position: 50% 50%;
      }
    }
  `,
  host: { 'aria-hidden': 'true' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Workshop {}
