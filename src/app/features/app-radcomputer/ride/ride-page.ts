import { Component, computed, inject } from '@angular/core';

import { RideDisplayState } from '../core/models';
import { RideRecorder } from '../core/ride-recorder';
import { RidePageKey, RideView } from '../core/ride-view';
import { SettingsStore } from '../core/settings-store';
import { ClimbGuide } from '../nav/climb-guide';
import { ClimbView } from '../nav/climb-view';
import { MapView } from '../nav/map-view';
import { WorkoutLive } from '../workout/workout-live';
import { WorkoutPlayer } from '../workout/workout-player';
import { WindTile } from '../wind/wind-tile';
import { BellButton } from './bell-button';
import { DataField } from './data-field';
import { PositionTile } from './position-tile';
import { StartCheck } from './start-check';
import {
  effectivePages,
  FieldDef,
  fieldDef,
  FieldSize,
  fieldUnit,
  flatSpan,
  indoorPages,
  pageLayout,
  RideFields,
} from './fields';

interface PageField {
  def: FieldDef;
  size: FieldSize;
  flatSpan: number;
}

interface RidePageDef {
  key: RidePageKey;
  name: string;
  /** Nur Datenseiten haben Felder; Karte und Training sind eigene Ansichten. */
  fields?: PageField[];
  rows?: string;
}

const STATE_TEXT: Record<RideDisplayState, string> = {
  idle: $localize`Bereit`,
  running: $localize`Aufnahme läuft`,
  auto: $localize`Auto-Pause`,
  paused: $localize`Pausiert`,
};

@Component({
  selector: 'rc-ride-page',
  imports: [
    DataField,
    MapView,
    WorkoutLive,
    WindTile,
    BellButton,
    PositionTile,
    StartCheck,
    ClimbView,
  ],
  template: `
    @let current = page();
    <div class="body">
      @switch (current.key) {
        @case ('start') {
          <rc-start-check />
        }
        @case ('map') {
          <rc-map-view />
        }
        @case ('workout') {
          <rc-workout-live />
        }
        @case ('climb') {
          <rc-climb-view />
        }
        @default {
          <section
            class="grid"
            [style.--rows]="current.rows"
            attr.aria-label="Datenseite {{ current.name }}"
            i18n-attr.aria-label
          >
            @for (field of current.fields; track $index) {
              <div
                class="cell"
                [class.full]="field.size !== 'normal'"
                [style.--flat-span]="field.flatSpan"
              >
                @switch (field.def.kind) {
                  @case ('wind') {
                    <rc-wind-tile />
                  }
                  @case ('bell') {
                    <rc-bell variant="tile" />
                  }
                  @case ('position') {
                    <rc-position-tile />
                  }
                  @default {
                    @let r = readings()[field.def.key];
                    <rc-data-field
                      [label]="r?.label ?? field.def.label"
                      [unit]="r?.unit ?? fieldUnit(field.def)"
                      [value]="r?.value ?? '--'"
                      [size]="field.size"
                      [zone]="r?.zone ?? null"
                    />
                  }
                }
              </div>
            }
          </section>
        }
      }
    </div>
    <div class="meta">
      <span class="state">{{ stateText() }}</span>
      <nav class="dots" aria-label="Seiten" i18n-aria-label>
        @for (p of pages(); track p.key) {
          <button
            type="button"
            [attr.aria-label]="pageLabel($index + 1, p.name)"
            [attr.aria-current]="p.key === current.key ? 'true' : null"
            (click)="view.show(p.key)"
          ></button>
        }
      </nav>
      <span class="lapno">{{ current.name }}</span>
    </div>
  `,
  styleUrl: './ride-page.css',
  host: {
    '(click)': 'onTap($event)',
    '(touchstart)': 'onTouchStart($event)',
    '(touchend)': 'onTouchEnd($event)',
    '(document:keydown)': 'onKey($event)',
  },
})
export class RidePage {
  protected pageLabel(no: number, name: string): string {
    return $localize`Seite ${no}:no:: ${name}:name:`;
  }

  protected readonly fieldUnit = fieldUnit;
  protected readonly ride = inject(RideRecorder);
  protected readonly view = inject(RideView);
  private readonly settings = inject(SettingsStore);
  private readonly player = inject(WorkoutPlayer);
  private readonly fields = inject(RideFields);
  private readonly climbs = inject(ClimbGuide);
  private touch: { x: number; y: number } | null = null;

  protected readonly readings = this.fields.readings;

  /**
   * Eigene Datenseiten aus den Einstellungen, dahinter Karte und – solange ein Training
   * geladen ist – die Trainingsseite. Auf der Rolle ohne Karte und ohne Felder für draußen. Vor
   * einer Fahrt draußen steht die Startseite davor, im Anstieg hängt dessen Seite hinten an. Die Datenseiten heißen intern `data`, `data-1` …
   */
  protected readonly pages = computed<RidePageDef[]>(() => {
    const indoor = this.ride.indoor();
    const own = effectivePages(this.settings.value().dataPages);
    const data = (indoor ? indoorPages(own) : own).map((page, i) => {
      const defs = page.fields.map(fieldDef).filter((d): d is FieldDef => d != null);
      const layout = pageLayout(defs.length);
      return {
        key: (i === 0 ? 'data' : `data-${i}`) as RidePageKey,
        name: page.name,
        fields: defs.map((def, j) => ({
          def,
          size: layout.sizes[j],
          flatSpan: flatSpan(j, defs.length),
        })),
        rows: layout.rows,
      };
    });
    const before: RidePageDef[] =
      !indoor && this.ride.status() === 'idle'
        ? [{ key: 'start', name: $localize`Vor der Fahrt` }]
        : [];
    const extra: RidePageDef[] = indoor ? [] : [{ key: 'map', name: $localize`Karte` }];
    if (this.player.workout() != null) extra.push({ key: 'workout', name: $localize`Training` });
    if (this.climbs.active()) extra.push({ key: 'climb', name: $localize`Anstieg` });
    return [...before, ...data, ...extra];
  });
  protected readonly page = computed(
    () => this.pages().find((p) => p.key === this.view.page()) ?? this.pages()[0],
  );
  protected readonly stateText = computed(() => STATE_TEXT[this.ride.displayState()]);

  private step(delta: number): void {
    const pages = this.pages();
    const index = pages.findIndex((p) => p.key === this.page().key);
    this.view.show(pages[(index + delta + pages.length) % pages.length].key);
  }

  /**
   * Ist die Bedienleiste ausgeblendet, holt ein Tipp sie für ein paar Sekunden zurück, ein
   * zweiter blendet sie sofort wieder aus. Tasten auf der Seite (Seitenstriche, Kartenzoom)
   * schalten die Leiste nicht mit, sonst verschwände sie beim Blättern.
   */
  protected onTap(event: MouseEvent): void {
    if (this.settings.value().showControls || this.ride.status() === 'idle') return;
    if ((event.target as Element | null)?.closest('button, a, input, select')) return;
    this.view.toggle();
  }

  protected onTouchStart(event: TouchEvent): void {
    // Auf der Karte verschiebt der Finger die Karte, statt zu blättern.
    if ((event.target as Element | null)?.closest('rc-map')) {
      this.touch = null;
      return;
    }
    const t = event.touches[0];
    this.touch = { x: t.clientX, y: t.clientY };
  }

  /** Waagerecht wischen blättert. */
  protected onTouchEnd(event: TouchEvent): void {
    if (!this.touch) return;
    const t = event.changedTouches[0];
    const dx = t.clientX - this.touch.x;
    const dy = t.clientY - this.touch.y;
    this.touch = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) this.step(dx < 0 ? 1 : -1);
  }

  protected onKey(event: KeyboardEvent): void {
    if (event.key === 'ArrowRight') this.step(1);
    if (event.key === 'ArrowLeft') this.step(-1);
  }
}
