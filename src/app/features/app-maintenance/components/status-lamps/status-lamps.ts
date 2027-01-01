import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { WarnStatus } from '../../models/maintenance.models';

/** Von links nach rechts wie das Verschleiß-Lineal: erst grün, am Ende rot. */
const ORDER: { status: WarnStatus; label: string }[] = [
  { status: 'unknown', label: $localize`ohne Grenze` },
  { status: 'ok', label: $localize`in Ordnung` },
  { status: 'warn', label: $localize`bald fällig` },
  { status: 'critical', label: $localize`überfällig` },
];

export interface LampGroup {
  status: WarnStatus;
  label: string;
  lamps: number[];
}

/** Dieselbe Menge, nach Ampel sortiert. Leere Gruppen fehlen. */
export function lampGroups(statuses: readonly WarnStatus[]): LampGroup[] {
  return ORDER.map(({ status, label }) => ({
    status,
    label,
    lamps: statuses.filter((entry) => entry === status).map((_, index) => index),
  })).filter((group) => group.lamps.length > 0);
}

/**
 * Eine Lampe je Teil und Pflege: wie viele es sind und wie viele davon brennen, ohne zu lesen. Mit
 * `[labels]` stehen die Zahlen darunter; ohne sind die Lampen Schmuck, und daneben steht der Text.
 */
@Component({
  selector: 'app-status-lamps',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (group of groups(); track group.status) {
      <span class="group" [class]="group.status" [style.flex-grow]="group.lamps.length">
        <span class="lamps" aria-hidden="true">
          @for (lamp of group.lamps; track lamp) {
            <i></i>
          }
        </span>
        @if (labels()) {
          <span class="label"
            ><b>{{ group.lamps.length }}</b>
            {{ group.status === 'unknown' ? unknownLabel() : group.label }}</span
          >
        }
      </span>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      gap: 3px;
    }

    .group,
    .lamps {
      display: contents;
    }

    .group {
      --c: var(--border-strong);
    }

    .ok {
      --c: var(--ok);
    }

    .warn {
      --c: var(--warn);
    }

    .critical {
      --c: var(--critical);
    }

    i {
      flex: none;
      width: 0.7rem;
      height: 0.35rem;
      border-radius: var(--r-lamp);
      background: var(--c);
      box-shadow: 0 0 8px -2px var(--c);
    }

    .unknown i {
      background: color-mix(in srgb, var(--text) 25%, transparent);
      box-shadow: none;
    }

    /* Als Skala über die ganze Breite: die Lampen teilen sich den Platz, jede Gruppe ist mindestens
       so breit wie ihr Wort. Passen nicht alle nebeneinander, rutscht die letzte darunter. */
    :host(.labelled) {
      container-type: inline-size;
      gap: 1.1rem 0.6rem;
    }

    :host(.labelled) .group {
      display: grid;
      flex-basis: 0;
      gap: 0.7rem;
    }

    :host(.labelled) .lamps {
      display: flex;
      gap: 3px;
    }

    :host(.labelled) i {
      flex: 1;
      width: auto;
      height: 0.8rem;
      box-shadow: 0 0 14px -3px var(--c);
    }

    .label {
      font-family: var(--font-data);
      font-size: var(--t-xs);
      line-height: 1;
      padding-right: 0.5rem;
      white-space: nowrap;
      color: var(--muted);
    }

    .label b {
      margin-right: 0.15rem;
      font: 700 1.5rem / 1 var(--font-display);
      color: var(--c);
    }

    .unknown b {
      color: var(--text);
    }

    /* Schmal: die Zahl über dem Wort. */
    @container (max-width: 24rem) {
      .label b {
        display: block;
        margin: 0 0 0.35rem;
      }
    }
  `,
  host: { '[class.labelled]': 'labels()' },
})
export class StatusLamps {
  statuses = input.required<readonly WarnStatus[]>();
  labels = input(false);
  /** Warum grau: meist fehlt die Grenze, nach einer Übernahme der Kilometerstand. */
  unknownLabel = input($localize`ohne Grenze`);

  groups = computed(() => lampGroups(this.statuses()));
}
