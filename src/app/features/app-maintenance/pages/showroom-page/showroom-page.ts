import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../../../../shared/components/icon/icon';
import { Skeleton } from '../../../../shared/components/skeleton/skeleton';
import { NavigationService } from '../../../../shared/services/navigation-service/navigation-service';
import { NextRide } from '../../../app-dashboard/components/next-ride/next-ride';
import { BikeBlueprint } from '../../components/bike-blueprint/bike-blueprint';
import { BikeHeader } from '../../components/bike-header/bike-header';
import { DueRow } from '../../components/due-row/due-row';
import { GarageSheets } from '../../components/garage-sheets/garage-sheets';
import { NextRideForecast } from '../../models/maintenance.models';
import { BikeGarage } from '../../services/bike-garage/bike-garage';
import { BikeService } from '../../services/bike-service/bike-service';
import { bikeVerdict } from '../../shared/utils/showroom';
import { DueItem } from '../../shared/utils/utils';

/** Mehr steht im Showroom nicht: die vollständige Liste ist der Zettel in der Werkstatt. */
const ATTENTION_LIMIT = 3;

/**
 * Der Showroom eines Rads beantwortet "kann ich losfahren?" und verändert nichts: die Zeichnung,
 * ein Satz zum Zustand, die nächste Fahrt mit Wetter, höchstens drei Dinge, die Aufmerksamkeit
 * brauchen, und der Zustandsbericht von Kudo. Jede Zeile führt dorthin, wo man etwas tut.
 */
@Component({
  selector: 'app-showroom-page',
  imports: [
    BikeBlueprint,
    BikeHeader,
    DatePipe,
    DueRow,
    GarageSheets,
    Icon,
    NextRide,
    RouterLink,
    Skeleton,
  ],
  providers: [BikeGarage],
  templateUrl: './showroom-page.html',
  styleUrl: './showroom-page.css',
})
export class ShowroomPage {
  readonly nav = inject(NavigationService);
  readonly g = inject(BikeGarage);
  private readonly bikeService = inject(BikeService);

  /** Zugabe, getrennt geladen: sie darf die Zeichnung nicht aufhalten. */
  forecast = signal<NextRideForecast | null>(null);
  private forecastFor = 0;

  verdict = computed(() => bikeVerdict(this.g.allDue()));
  attention = computed(() => this.g.due().slice(0, ATTENTION_LIMIT));

  /** Was gerade am Rad läuft, für die Zeile unten: "Am Rad: Sommer-Satz". */
  onBike = computed(() =>
    this.g
      .board()
      .rad.filter((entry) => entry.kind === 'wheelset')
      .map((entry) => entry.name),
  );

  hasDrawing = computed(() => (this.g.garage()?.assemblies.length ?? 0) > 0);

  constructor() {
    // Einmal je Rad, nicht nach jeder Aktion: die Prognose hängt an den Fahrten, nicht an den Teilen.
    effect(() => {
      const bikeId = this.g.bikeId();
      untracked(() => this.loadForecast(bikeId));
    });
  }

  rowLink(item: DueItem) {
    return this.nav.to.assembly(this.g.bikeId(), item.assembly.id);
  }

  private loadForecast(bikeId: number) {
    if (!bikeId || bikeId === this.forecastFor) return;
    this.forecastFor = bikeId;
    this.forecast.set(null);
    this.bikeService.fetchNextRide(bikeId).subscribe({
      // Kam inzwischen ein anderes Rad, gehört die Antwort nicht mehr hierher.
      next: (forecast) => {
        if (this.forecastFor === bikeId) this.forecast.set(forecast);
      },
      error: () => {
        if (this.forecastFor === bikeId) this.forecast.set(null);
      },
    });
  }
}
