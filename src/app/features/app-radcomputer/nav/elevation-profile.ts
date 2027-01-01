import { Component, computed, input } from '@angular/core';

const W = 1000;
const H = 100;
/** Flaches Land soll flach aussehen: darunter wird die Höhe nicht weiter gestreckt. */
const MIN_SPAN_M = 60;
/** Auch der tiefste Punkt steht auf einem Sockel, sonst verschwindet der Fuß des Bergs. */
const PLINTH = 0.14;

/**
 * Höhenprofil als Fläche. Hell ist, worum es gerade geht (Anstiege der Route, der Rest des
 * laufenden Anstiegs), der Rest tritt zurück. Farben gibt es keine: am Lenker stehen sie für
 * Zustände, die Steilheit sagen die Prozentzahlen daneben.
 */
@Component({
  selector: 'rc-elevation-profile',
  template: `
    <svg [attr.viewBox]="viewBox" preserveAspectRatio="none" role="img" [attr.aria-label]="label()">
      <path class="ground" [attr.d]="area()" />
      @for (d of litAreas(); track $index) {
        <path class="lit" [attr.d]="d" />
      }
    </svg>
    @if (position(); as at) {
      <i class="here" [style.left.%]="at * 100"></i>
    }
  `,
  styles: `
    :host {
      position: relative;
      display: block;
      min-height: 0;
    }
    svg {
      display: block;
      width: 100%;
      height: 100%;
    }
    .ground {
      fill: var(--edge);
      opacity: 0.55;
    }
    .lit {
      fill: var(--fg);
    }
    .here {
      position: absolute;
      top: 0;
      bottom: 0;
      width: 4px;
      margin-left: -2px;
      background: var(--fg);
      box-shadow: 0 0 0 2px var(--bg);
    }
  `,
})
export class ElevationProfile {
  /** Höhen in gleichen Abständen. */
  readonly samples = input.required<readonly number[]>();
  /** Helle Abschnitte als Anteile der Strecke, 0 bis 1. */
  readonly lit = input<readonly (readonly [number, number])[]>([]);
  /** Eigene Stelle als Anteil der Strecke. */
  readonly position = input<number | null>(null);
  readonly label = input.required<string>();

  protected readonly viewBox = `0 0 ${W} ${H}`;

  private readonly scale = computed(() => {
    const samples = this.samples();
    let min = Infinity;
    let max = -Infinity;
    for (const v of samples) {
      min = Math.min(min, v);
      max = Math.max(max, v);
    }
    const span = Math.max(MIN_SPAN_M, max - min);
    return (v: number): number => H - H * (PLINTH + (1 - PLINTH) * ((v - min) / span));
  });

  protected readonly area = computed(() => this.path(0, 1));
  protected readonly litAreas = computed(() => this.lit().map(([a, b]) => this.path(a, b)));

  /** Fläche unter der Linie zwischen zwei Anteilen der Strecke. */
  private path(from: number, to: number): string {
    const samples = this.samples();
    const last = samples.length - 1;
    const y = this.scale();
    const at = (x: number): number => {
      const i = Math.min(Math.floor(x), last - 1);
      return samples[i] + (samples[i + 1] - samples[i]) * (x - i);
    };
    const a = Math.max(0, from) * last;
    const b = Math.min(1, to) * last;
    if (last < 1 || b <= a) return '';
    const px = (x: number): string => ((x / last) * W).toFixed(1);
    const points = [`${px(a)} ${y(at(a)).toFixed(1)}`];
    for (let i = Math.floor(a) + 1; i < b; i++) points.push(`${px(i)} ${y(samples[i]).toFixed(1)}`);
    points.push(`${px(b)} ${y(at(b)).toFixed(1)}`);
    return `M${px(a)} ${H}L${points.join('L')}L${px(b)} ${H}Z`;
  }
}
