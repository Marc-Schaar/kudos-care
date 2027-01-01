import { measure } from '../../../shared/units/units';
import { Component, computed, inject } from '@angular/core';

import { clamp } from '../core/format';
import { Wind, WindKind } from '../core/wind';

/** Eine Lampe je 2 km/h: ab 40 km/h brennen alle. Je 10 km/h trennt eine breitere Lücke. */
const LAMPS = 20;
const KMH_PER_LAMP = 2;

/** So viele Lampen brennen. Eine immer, damit „windstill“ nicht wie „keine Daten“ aussieht. */
export function windLamps(kmh: number): number {
  return clamp(Math.round(kmh / KMH_PER_LAMP), 1, LAMPS);
}

/**
 * Windbalken am rechten Rand der Fahrtseiten, sichtbar, sobald Winddaten vorliegen. Die Zahl der
 * Lampen ist die Windstärke, die Farbe die Wirkung: rot Gegenwind, grün Rückenwind, grau
 * Seitenwind oder noch kein Kurs. Zusätzlich zur Farbe zeigt eine Spitze am Fuß die Richtung
 * (nach unten = bremst, nach oben = schiebt), lesbar auch ohne Farbsehen.
 */
@Component({
  selector: 'rc-wind-bar',
  template: `
    @for (n of lamps; track n) {
      <i [class.lit]="n <= lit()"></i>
    }
    <svg viewBox="0 0 12 10" aria-hidden="true">
      @if (kind() === 'head') {
        <path d="M1.5 2h9L6 8.5z" />
      } @else if (kind() === 'tail') {
        <path d="M1.5 8h9L6 1.5z" />
      }
    </svg>
  `,
  host: {
    role: 'img',
    '[attr.aria-label]': 'label()',
    '[attr.data-kind]': 'kind() ?? "none"',
  },
  styleUrl: './lamp-bar.css',
  styles: `
    :host {
      --wind: var(--edge);
      border-left: 1px solid var(--line);
    }
    :host([data-kind='head']) {
      --wind: var(--head);
    }
    :host([data-kind='tail']) {
      --wind: var(--tail);
    }
    .lit {
      background: var(--wind);
    }
    i:nth-child(5n + 1):not(:first-child) {
      margin-top: 4px;
    }
    /* Der Platz bleibt auch bei Seitenwind frei, sonst rücken die Lampen beim Abbiegen. */
    svg {
      flex: none;
      width: 12px;
      height: 10px;
      margin-top: 2px;
      fill: var(--wind);
      stroke: var(--wind);
      stroke-width: 1.5;
      stroke-linejoin: round;
    }
  `,
})
export class WindBar {
  private readonly wind = inject(Wind);

  protected readonly kind = computed<WindKind | null>(() => this.wind.relative()?.kind ?? null);
  /** Von oben nach unten im Bild, gezählt wird vom Fuß. */
  protected readonly lamps = Array.from({ length: LAMPS }, (_, i) => LAMPS - i);
  protected readonly lit = computed(() => windLamps(this.wind.current()?.speed_kmh ?? 0));
  protected readonly label = computed(() => {
    const speed = measure(this.wind.current()?.speed_kmh ?? 0, 'speed');
    const kind = this.kind();
    const word =
      kind === 'head'
        ? $localize`Gegenwind`
        : kind === 'tail'
          ? $localize`Rückenwind`
          : kind === 'cross'
            ? $localize`Seitenwind`
            : $localize`Wind`;
    return `${word}, ${speed}`;
  });
}
