import { Component, computed, inject, input } from '@angular/core';

import { NavRoute } from '../nav-models';
import { MapPacks, PackState, megabytes, routeBytes } from './map-packs';

/** Dieselben Formen wie bei den Sensoren: gefüllt = da, gestrichelt = unterwegs, Ring = nicht da. */
const DOTS: Record<PackState, string> = {
  ready: 'on',
  loading: 'busy',
  waiting: 'busy',
  none: 'off',
  skipped: 'off',
};

/**
 * Eine Zeile in der Routenvorschau: liegt die Karte für diese Strecke schon auf dem Handy?
 * „Route starten“ nimmt sie ohnehin mit, die Taste ist für alle, die am Vorabend planen.
 */
@Component({
  selector: 'rc-map-pack-line',
  template: `
    <span class="sense" [attr.data-state]="dot()"></span>
    @switch (state()) {
      @case ('ready') {
        <p i18n>Karte liegt auf dem Handy</p>
      }
      @case ('loading') {
        <p i18n>Karte wird geladen: {{ packs.loading()?.percent }} %</p>
      }
      @case ('waiting') {
        <p i18n>Karte noch nicht ganz da, lädt mit Netz weiter</p>
      }
      @default {
        @if (packs.problem()) {
          <p i18n>Kein Platz auf dem Handy, die Karte braucht Netz</p>
        } @else {
          @if (state() === 'none') {
            <p i18n>Karte kommt mit, rund {{ size() }}</p>
          } @else {
            <p i18n>Karte nicht auf dem Handy, rund {{ size() }}</p>
          }
          <button type="button" (click)="packs.keepRoute(route())" i18n>Jetzt laden</button>
        }
      }
    }
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      gap: 8px;
      min-height: 32px;
      font-family: var(--digits);
      font-size: var(--d-m);
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    p {
      flex: 1;
      min-width: 0;
    }
    button {
      flex: none;
      min-height: 44px;
      margin: -6px 0;
      padding: 0 4px;
      font-weight: 700;
      text-decoration: underline;
      text-underline-offset: 4px;
      text-decoration-thickness: 1.5px;
    }
  `,
})
export class MapPackLine {
  protected readonly packs = inject(MapPacks);
  readonly route = input.required<NavRoute>();

  protected readonly state = computed(() => this.packs.stateOf(this.route()));
  protected readonly size = computed(() => megabytes(routeBytes(this.route()), true));
  protected readonly dot = computed(() => DOTS[this.state()]);
}
