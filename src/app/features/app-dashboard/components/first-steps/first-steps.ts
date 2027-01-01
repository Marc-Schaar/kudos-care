import { Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../../../../shared/components/icon/icon';
import {
  NavigationService,
  RouteCommands,
} from '../../../../shared/services/navigation-service/navigation-service';

interface Step {
  title: string;
  hint: string;
  action: string;
  link: RouteCommands;
  done: boolean;
  /** Dieser Schritt lässt sich auch mit einem Abgleich erledigen. */
  viaStrava: boolean;
  /** Ein zweiter Weg zum selben Ziel. */
  or?: { action: string; link: RouteCommands };
}

/**
 * Die Liste eines neuen Kontos: Rad, Teile, erste Fahrt. Nur der erste offene Schritt hat einen
 * Knopf, der Rest sagt, was danach kommt. Verschwindet, sobald alle drei erledigt sind.
 */
@Component({
  selector: 'app-first-steps',
  imports: [Icon, RouterLink],
  templateUrl: './first-steps.html',
  styleUrl: './first-steps.css',
})
export class FirstSteps {
  private readonly nav = inject(NavigationService);

  /** Das Rad, an dem es weitergeht; `null`, solange es keins gibt. */
  bikeId = input.required<number | null>();
  hasParts = input.required<boolean>();
  hasRides = input.required<boolean>();
  strava = input(false);
  syncing = input(false);
  readonly sync = output<void>();

  readonly steps = computed<Step[]>(() => {
    const bikeId = this.bikeId();
    return [
      {
        title: $localize`Rad anlegen`,
        hint: $localize`Name, Typ und Bremsen reichen.`,
        action: $localize`Rad anlegen`,
        link: this.nav.to.bikes(),
        done: bikeId !== null,
        viaStrava: true,
      },
      {
        title: $localize`Teile eintragen`,
        hint: $localize`Kudo schlägt vor, was an deinem Modell verbaut ist.`,
        action: $localize`Teile eintragen`,
        link: bikeId === null ? this.nav.to.bikes() : this.nav.to.workshop(bikeId),
        done: this.hasParts(),
        viaStrava: false,
      },
      {
        title: $localize`Erste Fahrt`,
        hint: $localize`Als Datei hochladen, von Hand eintragen oder mit dem Radcomputer aufzeichnen.`,
        action: $localize`Fahrt hinzufügen`,
        link: this.nav.to.addRide(),
        done: this.hasRides(),
        viaStrava: true,
        or: { action: $localize`Alte Fahrten mitbringen`, link: this.nav.to.bringRides() },
      },
    ];
  });

  readonly current = computed(() => this.steps().findIndex((step) => !step.done));
}
