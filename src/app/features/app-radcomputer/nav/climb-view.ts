import { measure, unitOf } from '../../../shared/units/units';
import { Component, computed, inject } from '@angular/core';

import { DASH, num, shown, splitDistance } from '../core/format';
import { DataField } from '../ride/data-field';
import { RideFields } from '../ride/fields';
import { ClimbGuide } from './climb-guide';
import { thinOut } from './climbs';
import { ElevationProfile } from './elevation-profile';

/** So viele Stellen zeichnet das Profil, egal wie lang der Anstieg ist. */
const DRAWN = 60;

/**
 * Anstiegsseite der Fahrt: wie weit noch, wie hoch noch, wie steil jetzt, und was oben noch kommt.
 * Erscheint mit dem Anstieg und verschwindet mit ihm (`climb-guide.ts`).
 */
@Component({
  selector: 'rc-climb-view',
  imports: [DataField, ElevationProfile],
  template: `
    @if (climb(); as c) {
      <h2 class="title">
        <span i18n>Anstieg {{ c.number }} von {{ total() }}</span>
        <span class="sum">{{ sum() }}</span>
      </h2>
      <div class="pair">
        <rc-data-field label="Noch" i18n-label [unit]="dist().unit" [value]="dist().value" />
        <rc-data-field label="Bis oben" i18n-label unit="m" [value]="up()" />
      </div>
      <div class="hill">
        <rc-elevation-profile
          [samples]="samples()"
          [lit]="[[done(), 1]]"
          [position]="done()"
          [label]="profileLabel()"
        />
        <ol class="grades" aria-label="Steigung je Abschnitt" i18n-aria-label>
          @for (s of segments(); track s.fromM) {
            <li
              class="digits"
              [style.flex-grow]="s.toM - s.fromM"
              [class.past]="s.past"
              [attr.aria-current]="s.here ? 'step' : null"
            >
              {{ s.text }}
            </li>
          }
        </ol>
      </div>
      <div class="pair">
        <rc-data-field label="Steigung jetzt" i18n-label unit="%" [value]="grade()" />
        <rc-data-field
          [label]="effort().label"
          [unit]="effort().unit"
          [value]="effort().value"
          [zone]="effort().zone"
        />
      </div>
    }
  `,
  styles: `
    :host {
      height: 100%;
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: auto minmax(0, 1fr) minmax(0, 1.5fr) minmax(0, 1fr);
      gap: 1px;
      background: var(--line);
    }
    .title,
    .hill {
      background: var(--bg);
      padding: 8px var(--gutter);
    }
    .title {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      justify-content: space-between;
      gap: 0 12px;
      font-family: var(--digits);
      font-size: var(--d-xl);
      line-height: 1.15;
      text-transform: uppercase;
    }
    .sum {
      font-size: var(--d-m);
      color: var(--muted);
      text-transform: none;
    }
    .pair {
      min-height: 0;
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 1px;
    }
    .pair > * {
      background: var(--bg);
    }
    .hill {
      min-height: 0;
      display: grid;
      grid-template-rows: minmax(0, 1fr) auto;
      gap: 4px;
    }
    .grades {
      margin: 0;
      padding: 0;
      list-style: none;
      display: flex;
    }
    .grades li {
      flex: 1 1 0;
      min-width: 0;
      padding-top: 2px;
      border-top: 4px solid var(--edge);
      border-right: 2px solid var(--bg);
      font-size: var(--d-l);
      line-height: 1.2;
      text-align: center;
      white-space: nowrap;
    }
    .grades li.past {
      color: var(--muted);
    }
    .grades li[aria-current] {
      border-top-color: var(--fg);
    }
    /* Telefon quer: alles in einer Reihe, das Profil in der Mitte. Übereinander bliebe für die
       Ziffern keine Höhe. */
    @media (orientation: landscape) and (max-height: 500px) {
      :host {
        grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr) minmax(0, 1fr);
        grid-template-rows: auto minmax(0, 1fr);
      }
      .title {
        grid-column: 1 / -1;
      }
    }
  `,
})
export class ClimbView {
  private readonly guide = inject(ClimbGuide);
  private readonly fields = inject(RideFields);

  protected readonly climb = this.guide.active;
  protected readonly total = computed(() => this.guide.terrain()?.climbs.length ?? 0);
  protected readonly sum = computed(() => {
    const c = this.climb();
    return c
      ? $localize`${measure((c.endM - c.startM) / 1000, 'distance', 1, 1)}:endM:, ${measure(c.gainM, 'height')}:gainM: hoch, Ø ${num(c.grade)}:grade: %`
      : '';
  });

  /** Unter einem Kilometer in Metern: oben zählt man die Kurven. */
  protected readonly dist = computed(() => {
    const m = this.guide.rest()?.distM;
    return m == null ? { value: DASH, unit: '' } : splitDistance(m);
  });
  protected readonly up = computed(() => shown(this.guide.rest()?.upM, 'height'));
  protected readonly grade = computed(() => num(this.guide.rest()?.grade));
  protected readonly done = computed(() => Math.max(0.001, this.guide.rest()?.done ?? 0));

  protected readonly samples = computed(() => {
    const c = this.climb();
    const e = this.guide.terrain()?.elevation;
    if (!c || !e) return [];
    const first = Math.round(c.startM / e.stepM);
    const last = Math.round(c.endM / e.stepM);
    return thinOut(e.samples.slice(first, last + 1), DRAWN);
  });

  protected readonly segments = computed(() => {
    const c = this.climb();
    const at = c ? this.done() * (c.endM - c.startM) : 0;
    return this.guide.segments().map((s) => ({
      ...s,
      text: num(s.grade),
      past: s.toM <= at,
      here: s.fromM <= at && at < s.toM,
    }));
  });

  /** Womit man sich den Berg einteilt: Watt, sonst Puls, sonst Tempo. */
  protected readonly effort = computed(() => {
    const r = this.fields.readings();
    const pick = (key: string, label: string, unit: string) => ({
      label,
      unit,
      value: r[key]?.value ?? DASH,
      zone: r[key]?.zone ?? null,
    });
    const power = pick('power3s', $localize`Leistung 3 s`, 'W');
    if (power.value !== DASH) return power;
    const hr = pick('hr', $localize`Puls`, 'bpm');
    return hr.value !== DASH ? hr : pick('speed', $localize`Geschwindigkeit`, unitOf('speed'));
  });

  protected readonly profileLabel = computed(
    () =>
      $localize`Profil des Anstiegs, ${Math.round(this.done() * 100)}:done: % geschafft. Noch ${this.dist().value}:value: ${this.dist().unit}:unit:.`,
  );
}
