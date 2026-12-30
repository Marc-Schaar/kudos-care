import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Breite des Bilds und wo darin der Ausschnitt fürs Hochformat beginnt (tools/landing-bike/workshop.py). */
const PHOTO_WIDTH = 2048;
const PHONE_LEFT = 840;

/** Lage des Fotos im Fenster: seine linke obere Ecke und die Größe eines Bildpunkts. */
export interface PhotoPlace {
  x: number;
  y: number;
  scale: number;
}

/** Wo das ganze Foto läge, von dem das Bild hinter der Anmeldung nur einen Ausschnitt zeigt. */
export function workshopPlace(img: HTMLImageElement): PhotoPlace {
  const box = img.getBoundingClientRect();
  const { naturalWidth: width, naturalHeight: height } = img;
  const phone = width < PHOTO_WIDTH;
  // `object-fit: cover` von Hand, mit den Ankern aus den Stilen unten.
  const scale = Math.max(box.width / width, box.height / height);
  const x = box.left + (phone ? (box.width - width * scale) / 2 - PHONE_LEFT * scale : 0);
  return { x, y: box.top + (box.height - height * scale) / 2, scale };
}

/** Dasselbe für ein Bild der Bühne (`app-stage`), das immer ganz da ist. */
export function stagePlace(img: HTMLImageElement): PhotoPlace {
  const box = img.getBoundingClientRect();
  return { x: box.left, y: box.top, scale: box.width / PHOTO_WIDTH };
}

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
