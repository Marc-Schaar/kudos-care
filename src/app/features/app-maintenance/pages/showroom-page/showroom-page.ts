import { DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../../../../shared/components/icon/icon';
import { Skeleton } from '../../../../shared/components/skeleton/skeleton';
import { NavigationService } from '../../../../shared/services/navigation-service/navigation-service';
import { NextRide } from '../../../app-dashboard/components/next-ride/next-ride';
import { BikeBlueprint } from '../../components/bike-blueprint/bike-blueprint';
import { BikeHeader } from '../../components/bike-header/bike-header';
import { GarageSheets } from '../../components/garage-sheets/garage-sheets';
import { BikeYearStats, HistoryEvent, NextRideForecast } from '../../models/maintenance.models';
import { BikeGarage } from '../../services/bike-garage/bike-garage';
import { BikeService } from '../../services/bike-service/bike-service';
import { collapseSwitches, describeEvent } from '../../shared/utils/history';
import { bikeVerdict, weatherBalance } from '../../shared/utils/showroom';

/** Mehr Einträge zeigt der Showroom nicht: der ganze Verlauf hat seine eigene Seite. */
const RECENT_LIMIT = 3;

/**
 * Der Showroom eines Rads beantwortet "wie steht es da, und was hat es hinter sich?" und
 * verändert nichts: die Zeichnung, ein Satz zum Zustand mit dem Weg in die Werkstatt, die
 * nächste Fahrt mit Wetter, die Bilanz des Jahres, was zuletzt am Rad passiert ist, und der
 * Zustandsbericht von Kudo.
 *
 * Bewusst keine Liste fälliger Teile: die ist der Zettel in der Werkstatt. Vorher standen hier
 * deren erste drei Zeilen, und das dringendste Teil erschien auf beiden Seiten zusammen sechs Mal.
 */
@Component({
  selector: 'app-showroom-page',
  imports: [
    BikeBlueprint,
    BikeHeader,
    DatePipe,
    DecimalPipe,
    NgTemplateOutlet,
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

  /** Zugaben, getrennt geladen: sie dürfen die Zeichnung nicht aufhalten. */
  forecast = signal<NextRideForecast | null>(null);
  stats = signal<BikeYearStats | null>(null);
  recent = signal<HistoryEvent[] | null>(null);
  private loadedFor = 0;

  verdict = computed(() => bikeVerdict(this.g.allDue()));
  balance = computed(() => {
    const stats = this.stats();
    return stats ? weatherBalance(stats) : null;
  });

  readonly describe = describeEvent;

  /** Was gerade am Rad läuft, für die Zeile unten: "Am Rad: Sommer-Satz". */
  onBike = computed(() =>
    this.g
      .board()
      .rad.filter((entry) => entry.kind === 'wheelset')
      .map((entry) => entry.name),
  );

  hasDrawing = computed(() => (this.g.garage()?.assemblies.length ?? 0) > 0);

  constructor() {
    // Einmal je Rad, nicht nach jeder Aktion: Prognose und Bilanz hängen an den Fahrten, und
    // aus dem Showroom heraus ändert sich am Verlauf nichts.
    effect(() => {
      const bikeId = this.g.bikeId();
      untracked(() => this.loadExtras(bikeId));
    });
  }

  private loadExtras(bikeId: number) {
    if (!bikeId || bikeId === this.loadedFor) return;
    this.loadedFor = bikeId;
    this.forecast.set(null);
    this.stats.set(null);
    this.recent.set(null);

    // Kam inzwischen ein anderes Rad, gehört eine Antwort nicht mehr hierher. Fehler lassen den
    // Abschnitt einfach weg: alles hier ist Zugabe zum Befund darüber.
    const ours = () => this.loadedFor === bikeId;
    this.bikeService.fetchNextRide(bikeId).subscribe({
      next: (forecast) => ours() && this.forecast.set(forecast),
      error: () => ours() && this.forecast.set(null),
    });
    this.bikeService.fetchYearStats(bikeId).subscribe({
      next: (stats) => ours() && this.stats.set(stats),
      error: () => ours() && this.stats.set(null),
    });
    this.bikeService.fetchHistory(bikeId).subscribe({
      next: (events) => ours() && this.recent.set(collapseSwitches(events).slice(0, RECENT_LIMIT)),
      error: () => ours() && this.recent.set([]),
    });
  }
}
