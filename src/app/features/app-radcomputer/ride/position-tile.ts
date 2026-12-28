import { Component, inject, signal } from '@angular/core';

import { AeroLive } from '../core/aero';
import { AeroPosition } from '../core/models';

/**
 * Positionstaste als Datenfeld. Zeigt die aktuelle Sitzposition; bei zwei Positionen
 * wechselt ein Tipp, bei mehr öffnen sich alle als große Flächen — am Lenker trifft man
 * keine kleinen Knöpfe. Die Marke setzt `RideRecorder.setPosition()`.
 */
@Component({
  selector: 'rc-position-tile',
  template: `
    <button
      type="button"
      class="tile"
      [class.base]="aero.current().key === aero.base().key"
      [attr.aria-label]="'Position: ' + aero.current().name + '. Tippen zum Umsitzen'"
      (click)="tap()"
    >
      <span class="label">Position</span>
      <span class="name">{{ aero.current().name }}</span>
      <span class="hint">{{
        aero.positions().length > 2 ? 'Tippen: wählen' : 'Tippen: wechseln'
      }}</span>
    </button>
    @if (choosing()) {
      <div class="chooser" role="dialog" aria-label="Position wählen">
        @for (position of aero.positions(); track position.key) {
          <button
            type="button"
            [attr.aria-pressed]="position.key === aero.current().key"
            (click)="pick(position)"
          >
            {{ position.name }}
            @if ($first) {
              <small>Grundposition</small>
            }
          </button>
        }
        <button type="button" class="cancel" (click)="choosing.set(false)">Abbrechen</button>
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
      min-height: 0;
    }
    .tile {
      width: 100%;
      height: 100%;
      display: grid;
      align-content: center;
      justify-items: center;
      gap: 2px;
      background: var(--bg);
      color: var(--fg);
      container-type: size;
    }
    .tile:active {
      background: var(--fg);
      color: var(--bg);
    }
    .label,
    .hint {
      font-family: var(--digits);
      font-size: var(--t-m);
      font-weight: 700;
      color: var(--muted);
    }
    .hint {
      font-size: var(--t-s, 0.8rem);
      font-weight: 400;
    }
    .name {
      font-family: var(--digits);
      font-weight: 800;
      font-size: min(18cqw, 40cqh, 3rem);
      line-height: 1.05;
      text-align: center;
      overflow-wrap: anywhere;
    }
    .chooser {
      position: fixed;
      inset: 0;
      z-index: 40;
      display: grid;
      grid-auto-rows: 1fr;
      gap: 8px;
      padding: max(12px, env(safe-area-inset-top, 0px)) max(12px, env(safe-area-inset-right, 0px))
        max(12px, env(safe-area-inset-bottom, 0px)) max(12px, env(safe-area-inset-left, 0px));
      background: var(--bg);
    }
    .chooser button {
      display: grid;
      place-content: center;
      gap: 4px;
      border: 2px solid var(--edge);
      border-radius: 4px;
      background: var(--bg);
      color: var(--fg);
      font-family: var(--digits);
      font-size: var(--t-xl, 2rem);
      font-weight: 800;
    }
    .chooser button[aria-pressed='true'] {
      border-color: var(--fg);
      background: var(--fg);
      color: var(--bg);
    }
    .chooser small {
      font-size: var(--t-m);
      font-weight: 400;
      opacity: 0.8;
    }
    .chooser .cancel {
      font-size: var(--t-l);
      color: var(--muted);
    }
  `,
})
export class PositionTile {
  protected readonly aero = inject(AeroLive);
  protected readonly choosing = signal(false);

  protected tap(): void {
    if (this.aero.positions().length > 2) this.choosing.set(true);
    else this.aero.next();
  }

  protected pick(position: AeroPosition): void {
    this.aero.choose(position);
    this.choosing.set(false);
  }
}
