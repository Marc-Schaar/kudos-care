import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { NavigationService } from '../../../shared/services/navigation-service/navigation-service';
import { AfterRide, AfterRideApi, needLines, rideCost } from '../core/after-ride';

/** Lampen im Bild, dieselbe Anzahl wie im Verschleiß-Lineal der App am Telefon. */
const LAMPS = 24;

/**
 * Nach dem Speichern: was die Fahrt das Rad gekostet hat und was jetzt ansteht. Dafür fährt jemand
 * mit Kudos Care statt mit einer beliebigen anderen App, also steht es sofort da, nicht erst auf
 * der Seite der Fahrt.
 *
 * Das Bild darunter zeigt dieselben zwei Zahlen wie der Satz: volle Lampen sind gefahren, die
 * schraffierten hat das Wetter draufgelegt. Ohne Farbe, denn Farbe ist am Lenker ein Zustand.
 */
@Component({
  selector: 'rc-ride-result',
  imports: [RouterLink],
  template: `
    <h3 class="section-title" i18n>Fürs Rad</h3>

    @if (after(); as a) {
      @if (a.bike_id == null) {
        <p class="hint" i18n>
          Die Fahrt gehört zu keinem Rad, also zählt kein Teil mit. Auf der Seite der Fahrt kannst
          du eins wählen.
        </p>
      } @else {
        @if (!a.part_count) {
          <p class="cost" i18n>Noch keine Teile</p>
          <p class="why" i18n>Trag sie in der Werkstatt ein, dann steht hier, was ansteht.</p>
        } @else if (cost(); as c) {
          <p class="cost">{{ c.headline }}</p>
          @if (c.ridden != null) {
            <div class="lamps" aria-hidden="true">
              @for (lit of lamps(); track $index) {
                <i [class.extra]="!lit" [style.--i]="$index"></i>
              }
            </div>
          }
          <p class="why">{{ c.detail }}</p>

          @if (needs().lines.length) {
            <ul class="needs">
              @for (need of needs().lines; track need.key) {
                <li>
                  <span class="mark" [attr.data-tone]="need.tone" aria-hidden="true"></span>
                  <span
                    ><b>{{ need.title }}</b> {{ need.state }}</span
                  >
                </li>
              }
            </ul>
            @if (needs().more; as more) {
              <p class="hint">
                @if (more === 1) {
                  <ng-container i18n>und noch eine Sache</ng-container>
                } @else {
                  <ng-container i18n>und {{ more }} weitere</ng-container>
                }
              </p>
            }
          } @else {
            <p class="clear">
              <span class="mark" data-tone="ok" aria-hidden="true"></span>
              <ng-container i18n>Am Rad ist nichts fällig.</ng-container>
            </p>
          }
        }
        <a class="btn" [routerLink]="nav.to.workshop(a.bike_id)" i18n>In die Werkstatt</a>
      }
    } @else if (failed()) {
      <p class="hint" i18n>Der Verschleiß steht in der nächsten Minute bei der Fahrt.</p>
    } @else {
      <p class="cost wait" role="status" i18n>Rechnet den Verschleiß …</p>
    }
  `,
  styleUrl: './ride-result.css',
})
export class RideResult {
  readonly rideId = input.required<number>();
  /** Auf der Rolle gibt es kein Wetter, es fehlt also auch keins. */
  readonly indoor = input(false);

  protected readonly nav = inject(NavigationService);
  private readonly api = inject(AfterRideApi);

  protected readonly after = signal<AfterRide | null>(null);
  protected readonly failed = signal(false);

  protected readonly cost = computed(() => {
    const after = this.after();
    return after ? rideCost(after, this.indoor()) : null;
  });
  protected readonly lamps = computed(() => {
    const ridden = this.cost()?.ridden ?? 1;
    // Mindestens eine Lampe für den Aufschlag, sonst widerspräche das Bild dem Satz.
    const lit = Math.min(LAMPS - 1, Math.round(ridden * LAMPS));
    return Array.from({ length: LAMPS }, (_, i) => i < lit);
  });
  protected readonly needs = computed(() => needLines(this.after()?.due ?? []));

  constructor() {
    effect((onCleanup) => {
      const load = this.api.load(this.rideId()).subscribe({
        next: (after) => this.after.set(after),
        error: () => this.failed.set(true),
      });
      onCleanup(() => load.unsubscribe());
    });
  }
}
