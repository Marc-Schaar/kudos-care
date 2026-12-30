import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { rainPath } from './rain';

/**
 * Die Straße der Landing-Page bei Dämmerung, stehend wie auf einem Foto. Füllt seinen Rahmen und ist
 * nur Bild. `--ground` ist der Abstand der Fahrbahnkante vom unteren Rand, `--land` die Größe eines
 * Bildpunkts.
 */
@Component({
  selector: 'app-landscape',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="sky"></div>
    <div class="land far"></div>
    <div class="land wood"></div>
    <div class="land trees"></div>
    <div class="land road"></div>
    @if (wet()) {
      <svg class="rain" viewBox="0 0 1600 600" preserveAspectRatio="xMidYMid slice">
        <path [attr.d]="rain" />
      </svg>
    }
  `,
  styleUrl: './landscape.css',
  host: { 'aria-hidden': 'true' },
})
export class Landscape {
  wet = input(false);

  readonly rain = rainPath(1600, 600);
}
