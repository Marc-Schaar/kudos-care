import { Component, computed, inject } from '@angular/core';

import { AeroLive } from '../core/aero';
import { clamp } from '../core/format';

/** Eine Lampe je 2 %, zehn je Richtung: ab 20 % brennt alles. */
const LAMPS = 10;
const PCT_PER_LAMP = 2;

/** So viele Lampen brennen je Richtung. Schon die kleinste Abweichung zündet eine. */
export function aeroLamps(pct: number | null): { worse: number; better: number } {
  if (pct == null) return { worse: 0, better: 0 };
  const lit = clamp(Math.round(Math.abs(pct) / PCT_PER_LAMP), 1, LAMPS);
  return pct < 0 ? { worse: 0, better: lit } : { worse: lit, better: 0 };
}

/**
 * Aero-Balken am linken Rand der Fahrtseiten, sichtbar nach dem Umsitzen, sobald es in der
 * aktuellen Richtung einen Bezug zur Grundposition gibt. Der Strich in der Mitte ist die
 * Grundposition; nach unten grün = aerodynamischer, nach oben rot = schlechter. Ausgegraut,
 * solange die Fahrt nicht gleichmäßig ist (gerade umgesessen, Kurve, Bremsen) — dann springt
 * keine Zahl.
 */
@Component({
  selector: 'rc-aero-bar',
  template: `
    @for (n of up; track n) {
      <i class="worse" [class.lit]="n <= lit().worse"></i>
    }
    <span class="mid"></span>
    @for (n of down; track n) {
      <i class="better" [class.lit]="n <= lit().better"></i>
    }
  `,
  host: {
    role: 'img',
    '[attr.aria-label]': 'label()',
    '[class.waiting]': 'aero.state() === "settling"',
  },
  styleUrl: './lamp-bar.css',
  styles: `
    :host {
      border-right: 1px solid var(--line);
    }
    .mid {
      flex: none;
      width: 100%;
      height: 3px;
      border-radius: 1.5px;
      background: var(--fg);
    }
    .worse.lit {
      background: var(--head);
    }
    .better.lit {
      background: var(--tail);
    }
    :host(.waiting) .lit {
      background: var(--edge);
    }
  `,
})
export class AeroBar {
  protected readonly aero = inject(AeroLive);

  /** Von der Mitte weg gezählt, oben also rückwärts. */
  protected readonly down = Array.from({ length: LAMPS }, (_, i) => i + 1);
  protected readonly up = [...this.down].reverse();
  protected readonly lit = computed(() => aeroLamps(this.aero.pct()));
  protected readonly label = computed(() => {
    const pct = this.aero.pct();
    const name = this.aero.current().name;
    if (pct == null) return $localize`${name}:name:: wartet auf gleichmäßige Fahrt`;
    const r = Math.round(pct);
    const base = this.aero.base().name;
    const percent = Math.abs(r);
    return r <= 0
      ? $localize`${name}:position:: ${percent}:percent: Prozent aerodynamischer als ${base}:base:`
      : $localize`${name}:position:: ${percent}:percent: Prozent mehr Luftwiderstand als ${base}:base:`;
  });
}
