import { ChangeDetectionStrategy, Component, DestroyRef, inject, input } from '@angular/core';
import { Landscape } from '../landscape/landscape';
import { StageState } from './stage-state';

/** `room` = Werkstatt mit Werkbank, `wall` = nur Wand und Lampe, `road` = die Straße der Landing-Page. */
export type StageScene = 'room' | 'wall' | 'road';

/**
 * Die Bühne: der dunkle Raum der Landing-Page als Kopf einer Seite. Sie läuft über die ganze
 * Fensterbreite, auch unter der Navigation durch, und endet mit einer harten Kante; darunter
 * beginnt die Seite in ihrem Farbmodus. Auf der Bühne ist es immer dunkel.
 *
 * Wo Bild und Boden liegen, bestimmt die Seite über Variablen, denn nur sie kennt ihren Inhalt:
 * - `--u`: Größe eines Bildpunkts der Werkstatt. Ein Rad im Maßstab des Raums ist 804 `--u` breit.
 * - `--lamp`: Abstand der Lampe vom linken Rand der Bühne.
 * - `--floor`: Abstand der Bodenkante vom unteren Rand. Oder `--lamp-top`: Abstand der Lampe von oben.
 * - `--ground` (nur `road`): Abstand der Fahrbahnkante vom unteren Rand.
 * - `--shade`: wie dunkel die Werkstatt links wird (0 bis 1), damit Text vor der Lampe lesbar bleibt.
 *
 * Steht ohne `@if` ganz oben im Template, damit beim Laden nichts springt.
 */
@Component({
  selector: 'app-stage',
  imports: [Landscape],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="scene" aria-hidden="true">
      @if (scene() === 'road') {
        <app-landscape class="road" [wet]="wet()" />
      } @else if (scene()) {
        <div class="floor"></div>
        <!-- Zweimal dasselbe Bild: links das offene Tor, fest unter der Navigation, rechts Lampe und
             Werkbank dort, wo die Seite sie braucht. Dazwischen ist Wand. -->
        <img class="room gate" alt="" [src]="image()" />
        <img class="room light" alt="" fetchpriority="high" [src]="image()" />
      }
    </div>
    <ng-content />
  `,
  styleUrl: './stage.css',
  host: {
    class: 'g-dark g-photo',
    '[class]': '"scene-" + scene()',
  },
})
export class Stage {
  /** `null`: noch nicht bekannt, die Bühne ist dunkel. */
  scene = input.required<StageScene | null>();
  /** Nur `road`: Regen, stehend wie auf einem Foto. */
  wet = input(false);

  image(): string {
    return `workshop/${this.scene()}.webp`;
  }

  constructor() {
    inject(DestroyRef).onDestroy(inject(StageState).enter());
  }
}
