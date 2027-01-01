import { formatNumber } from '../../../../shared/units/units';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { BikeComponent, WarnStatus } from '../../models/maintenance.models';
import { tachoRatio } from '../../shared/utils/utils';

/** Das Lineal reicht bis 125 %: so bleibt rechts der Grenze Platz, um sie zu überschreiten. */
const SCALE_MAX = 1.25;
/** Eine Lampe je 5 % Lebensdauer: die Zonen wechseln dadurch genau zwischen zwei Lampen. */
const LAMPS_TO_LIMIT = 20;

type LampState = WarnStatus | 'surcharge' | '';

/** Die Zonen des Lineals, Lampe für Lampe. */
const LAMPS: WarnStatus[] = Array.from({ length: LAMPS_TO_LIMIT * SCALE_MAX }, (_, i) =>
  i < 16 ? 'ok' : i < LAMPS_TO_LIMIT ? 'warn' : 'critical',
);

/**
 * So viele Lampen brennen. Abgerundet: die an der Marke geht erst an, wenn auch die Ampel
 * umspringt. Wer überhaupt gelaufen ist, bekommt eine.
 */
export function litLamps(ratio: number): number {
  if (ratio <= 0) return 0;
  return Math.max(1, Math.floor(Math.min(ratio, SCALE_MAX) * LAMPS_TO_LIMIT + 1e-6));
}

/**
 * Das Vielfache der Lebensdauer hinter der Lampenreihe: "1,3×", "7,1×", ab zehn ganzzahlig.
 * Abgerundet, damit 1,96 nicht als "2×" erscheint.
 */
export function formatTimes(ratio: number): string {
  if (ratio >= 99) return '99+×';
  const value = ratio >= 10 ? Math.floor(ratio) : Math.floor(ratio * 10) / 10;
  return `${formatNumber(value, 1)}×`;
}

/**
 * Das Verschleiß-Lineal: wie viel von der Lebensdauer verbraucht ist, als Reihe von Lampen wie auf
 * der Landing-Page. Jede Lampe hat die Farbe ihrer Zone: grün bis 80 %, dann orange ("bald fällig"),
 * ab der Grenze rot. Weit darüber brennt alles, und das Vielfache steht dahinter.
 *
 * Mit `[part]` zeigt es zusätzlich, was das Wetter auf die gefahrenen Kilometer aufschlägt, als
 * schraffiertes Stück hinter dem Tacho-Stand. Genau dieser Abstand ist das, was der Tacho nicht
 * weiß.
 */
@Component({
  selector: 'app-wear-meter',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="rule" role="img" [attr.aria-label]="label()">
      @for (lamp of lamps(); track $index) {
        <i [class]="lamp"></i>
      }
      <span class="limit"></span>
      @if (limitLabel()) {
        <span class="limit-label" aria-hidden="true" i18n>Grenze</span>
      }
    </div>
    @if (past()) {
      <span class="times" aria-hidden="true">{{ times() }}</span>
    }
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      gap: 0.6rem;
      --lamp: 0.45rem;
    }

    .rule {
      --gap: 2px;
      position: relative;
      flex: 1;
      min-width: 0;
      height: var(--lamp);
      display: flex;
      gap: var(--gap);
    }

    i {
      flex: 1;
      min-width: 0;
      border-radius: var(--r-lamp);
      background: color-mix(in srgb, var(--text) 18%, transparent);
    }

    .ok {
      background: var(--ok);
    }

    .warn {
      background: var(--warn);
    }

    .critical {
      background: var(--critical);
    }

    .surcharge {
      /* Schraffiert statt nur blau: bleibt auch ohne Farbsehen vom Tacho-Stand unterscheidbar. */
      background: repeating-linear-gradient(
        -45deg,
        var(--rain) 0 2px,
        color-mix(in srgb, var(--rain) 25%, transparent) 2px 4px
      );
    }

    /* In der Lücke zwischen zwei Lampen: ohne Farbe sagt nur dieser Strich, wo die Grenze ist. */
    .limit {
      position: absolute;
      inset-block: -3px;
      /* Mitte der Lücke: 25 Lampen haben 24 Lücken, bei 80 % ist man schon 0,3 Lücken weiter. */
      left: calc(80% + 0.3 * var(--gap) - 0.5px);
      width: 1px;
      background: var(--text);
    }

    .limit-label {
      position: absolute;
      top: calc(100% + 0.3rem);
      left: 80%;
      transform: translateX(-50%);
      font-family: var(--font-data);
      font-size: var(--t-xs);
      line-height: 1.2;
      color: var(--muted);
    }

    /* Platz für das Wort unter der Reihe. */
    :host:has(.limit-label) {
      margin-bottom: 1.35rem;
    }

    .times {
      flex: none;
      font: 700 1.0625rem / 1 var(--font-display);
      font-variant-numeric: tabular-nums;
      color: var(--critical);
      /* Zeile und Lampen auf einer Höhe, ohne die Reihe höher zu machen. */
      margin-block: -0.5rem;
    }
  `,
})
export class WearMeter {
  /** Verbrauchter Anteil auf der schlechtesten Achse. Ohne `part` zählt nur dieser Wert. */
  ratio = input<number | null | undefined>(null);
  /** Das Teil selbst, dann kann das Lineal Tacho und Wetter getrennt zeichnen. */
  part = input<BikeComponent | null>(null);
  /**
   * Ohne `part`: der Anteil samt Wetteraufschlag. `ratio` ist dann der Tacho-Stand, das Stück
   * dazwischen wird schraffiert, wie beim Teil in der Übersicht. Für die km-Zeile im Teil-Blatt,
   * die nur diese Achse zeigt und daher nicht davon abhängen darf, welche Achse die Ampel treibt.
   */
  weatherRatio = input<number | null | undefined>(null);

  /** Das Wort "Grenze" unter dem Strich. Einmal je Liste genügt. */
  limitLabel = input(false);

  private overall = computed(
    () => this.part()?.wear_ratio ?? Math.max(this.ratio() ?? 0, this.weatherRatio() ?? 0),
  );

  /**
   * Der Wetter-Anteil gilt nur, wenn das Wetter auch die Achse ist, die zählt. Treibt die Tage-Achse
   * die Ampel (etwa Dichtmilch nach 120 Tagen), wäre ein km-Aufschlag daneben irreführend.
   */
  private kmRatio = computed(() => {
    const part = this.part();
    if (!part) {
      const tacho = this.ratio();
      const weather = this.weatherRatio();
      return tacho != null && weather != null && weather - tacho >= 0.005 ? tacho : null;
    }
    return tachoRatio(part);
  });

  past = computed(() => this.overall() > SCALE_MAX);

  /** Je Lampe, wie sie brennt: in der Farbe ihrer Zone, schraffiert oder gar nicht. */
  lamps = computed<LampState[]>(() => {
    const lit = litLamps(this.overall());
    const kmRatio = this.kmRatio();
    const tacho = kmRatio === null ? lit : litLamps(kmRatio);
    return LAMPS.map((zone, i) => (i < tacho ? zone : i < lit ? 'surcharge' : ''));
  });

  times = computed(() => formatTimes(this.overall()));

  label = computed(() => {
    const percent = Math.round(this.overall() * 100);
    if (this.past())
      return $localize`${percent}:percent: % der Lebensdauer verbraucht, das ${this.times()}:times:-Fache`;
    const kmRatio = this.kmRatio();
    return kmRatio === null
      ? $localize`${percent}:percent: % der Lebensdauer verbraucht`
      : $localize`${percent}:percent: % der Lebensdauer verbraucht, davon ${Math.round(kmRatio * 100)}:kmRatio: % laut Tacho`;
  });
}

/** Die Legende zum Lineal. Einmal je Liste, nicht an jeder Zeile. */
@Component({
  selector: 'app-wear-legend',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="key" i18n><i class="swatch"></i>Tacho</span>
    <span class="key" i18n><i class="swatch weather"></i>Aufschlag durch Wetter</span>
    <span class="key" i18n><i class="swatch limit"></i>Grenze</span>
    <span class="key" i18n><b>2×</b>doppelte Lebensdauer</span>
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem 1rem;
      font-size: var(--t-xs);
      color: var(--muted);
    }

    .key {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
    }

    .key b {
      font: 700 1rem / 1 var(--font-display);
      color: var(--critical);
    }

    .swatch {
      display: inline-block;
      width: 1.25rem;
      height: 0.4rem;
      background: linear-gradient(90deg, var(--ok) 0 33%, var(--warn) 0 66%, var(--critical) 0);
    }

    /* Zwei Lampen, eine Lücke: zwei runde Ecken genügen, um sie als Lampen zu erkennen. */
    .swatch:not(.limit) {
      width: 22px;
      mask: var(--lamp-row);
    }

    .swatch.weather {
      background: repeating-linear-gradient(
        -45deg,
        var(--rain) 0 2px,
        color-mix(in srgb, var(--rain) 25%, transparent) 2px 4px
      );
    }

    .swatch.limit {
      width: 1px;
      height: 0.75rem;
      background: var(--text);
    }
  `,
})
export class WearLegend {}
