import { Component, computed, inject } from '@angular/core';

import { AeroLive } from '../core/aero';
import { clamp } from '../core/format';

/** Ab dieser Abweichung ist der Balken voll. */
const FULL_PCT = 20;

/**
 * Aero-Balken neben dem Windbalken, sichtbar nach dem Umsitzen, sobald es in der aktuellen
 * Richtung einen Bezug zur Grundposition gibt. Die Mitte ist die Grundposition; nach unten
 * grün = aerodynamischer, nach oben rot = schlechter. Ausgegraut, solange die Fahrt nicht
 * gleichmäßig ist (gerade umgesessen, Kurve, Bremsen) — dann springt keine Zahl.
 */
@Component({
  selector: 'rc-aero-bar',
  template: `
    <div class="track">
      <span class="mid"></span>
      @if (fill(); as f) {
        <div class="fill" [class.down]="f.down" [style.height.%]="f.height"></div>
      }
    </div>
  `,
  host: {
    role: 'img',
    '[attr.aria-label]': 'label()',
    '[class.waiting]': 'aero.state() === "settling"',
  },
  styles: `
    :host {
      display: block;
      width: 16px;
      height: 100%;
      padding: 4px 3px;
      border-left: 1px solid var(--line);
      background: var(--bg);
    }
    .track {
      position: relative;
      height: 100%;
      background: var(--panel);
      border-radius: 2px;
    }
    .mid {
      position: absolute;
      left: -2px;
      right: -2px;
      top: 50%;
      height: 2px;
      background: var(--fg);
    }
    .fill {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 50%;
      border-radius: 2px;
      background: var(--head);
      transition: height 0.6s ease-out;
    }
    .fill.down {
      bottom: auto;
      top: 50%;
      background: var(--tail);
    }
    :host(.waiting) .fill {
      background: var(--edge);
    }
    @media (prefers-reduced-motion: reduce) {
      .fill {
        transition: none;
      }
    }
  `,
})
export class AeroBar {
  protected readonly aero = inject(AeroLive);

  protected readonly fill = computed(() => {
    const pct = this.aero.pct();
    if (pct == null) return null;
    return { down: pct < 0, height: clamp((Math.abs(pct) / FULL_PCT) * 50, 2, 50) };
  });
  protected readonly label = computed(() => {
    const pct = this.aero.pct();
    const name = this.aero.current().name;
    if (pct == null) return `${name}: wartet auf gleichmäßige Fahrt`;
    const r = Math.round(pct);
    return `${name}: ${Math.abs(r)} Prozent ${r <= 0 ? 'aerodynamischer' : 'mehr Luftwiderstand'} als ${this.aero.base().name}`;
  });
}
