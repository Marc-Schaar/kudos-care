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
      attr.aria-label="Position: {{ aero.current().name }}. Tippen zum Umsitzen"
      i18n-attr.aria-label
      (click)="tap()"
    >
      <span class="label" i18n>Position</span>
      <span class="name">{{ aero.current().name }}</span>
      <span class="hint">
        @if (aero.positions().length > 2) {
          <ng-container i18n>Tippen: wählen</ng-container>
        } @else {
          <ng-container i18n>Tippen: wechseln</ng-container>
        }
      </span>
    </button>
    @if (choosing()) {
      <div class="chooser" role="dialog" aria-label="Position wählen" i18n-aria-label>
        @for (position of aero.positions(); track position.key) {
          <button
            type="button"
            [attr.aria-pressed]="position.key === aero.current().key"
            (click)="pick(position)"
          >
            {{ position.name }}
            @if ($first) {
              <small i18n>Grundposition</small>
            }
          </button>
        }
        <button type="button" class="cancel" (click)="choosing.set(false)" i18n>Abbrechen</button>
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
      font-size: var(--d-m);
      font-weight: 700;
      color: var(--muted);
    }
    .hint {
      font-size: var(--d-s);
      font-weight: 400;
    }
    .name {
      font-family: var(--digits);
      font-weight: 700;
      font-size: min(21cqw, 40cqh, 3.5rem);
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
      border: 1.5px solid var(--edge);
      border-radius: var(--r);
      background: var(--bg);
      color: var(--fg);
      font-family: var(--digits);
      font-size: var(--d-2xl);
      font-weight: 700;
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
