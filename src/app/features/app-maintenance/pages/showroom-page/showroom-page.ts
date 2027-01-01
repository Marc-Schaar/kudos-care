import { DayPipe } from '../../../../core/i18n/day-pipe';
import { MeasurePipe, FigurePipe, UnitPipe } from '../../../../shared/units/measure-pipe';
import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../../../../shared/components/icon/icon';
import { LoadError } from '../../../../shared/components/load-error/load-error';
import { Skeleton } from '../../../../shared/components/skeleton/skeleton';
import { Stage } from '../../../../shared/components/stage/stage';
import { NavigationService } from '../../../../shared/services/navigation-service/navigation-service';
import { NextRide } from '../../../app-dashboard/components/next-ride/next-ride';
import { BikeBlueprint } from '../../components/bike-blueprint/bike-blueprint';
import { BlueprintLegend } from '../../components/blueprint-legend/blueprint-legend';
import { StravaService } from '../../../../shared/services/strava-service/strava-service';
import { BikeHeader } from '../../components/bike-header/bike-header';
import { GarageSheets } from '../../components/garage-sheets/garage-sheets';
import { StatusLamps } from '../../components/status-lamps/status-lamps';
import { BikeYearStats, HistoryEvent, NextRideForecast } from '../../models/maintenance.models';
import { BikeGarage } from '../../services/bike-garage/bike-garage';
import { BikeService } from '../../services/bike-service/bike-service';
import { collapseSwitches, describeEvent, eventDetail } from '../../shared/utils/history';
import { needsFirstCheck } from '../../shared/utils/utils';
import { bikeVerdict, weatherBalance } from '../../shared/utils/showroom';

/** Mehr Einträge zeigt der Showroom nicht: der ganze Verlauf hat seine eigene Seite. */
const RECENT_LIMIT = 3;

/**
 * Der Showroom eines Rads beantwortet "wie steht es da, und was hat es hinter sich?" und
 * verändert nichts: das Rad unter der Lampe, ein Satz zum Zustand mit dem Weg in die Werkstatt, die
 * nächste Fahrt mit Wetter, die Bilanz des Jahres, was zuletzt am Rad passiert ist, und der
 * Zustandsbericht von Kudo.
 *
 * Bewusst keine Liste fälliger Teile: die ist die Tafel in der Werkstatt. Vorher standen hier
 * deren erste drei Zeilen, und das dringendste Teil erschien auf beiden Seiten zusammen sechs Mal.
 */
@Component({
  selector: 'app-showroom-page',
  imports: [
    DayPipe,
    BikeBlueprint,
    BikeHeader,
    BlueprintLegend,
    NgTemplateOutlet,
    GarageSheets,
    Icon,
    NextRide,
    LoadError,
    RouterLink,
    Skeleton,
    Stage,
    StatusLamps,
    MeasurePipe,
    FigurePipe,
    UnitPipe,
  ],
  providers: [BikeGarage],
  templateUrl: './showroom-page.html',
  styleUrl: './showroom-page.css',
})
export class ShowroomPage {
  readonly nav = inject(NavigationService);
  readonly g = inject(BikeGarage);
  private readonly bikeService = inject(BikeService);
  private readonly kudos = inject(StravaService);

  /** Zugaben, getrennt geladen: sie dürfen die Zeichnung nicht aufhalten. */
  forecast = signal<NextRideForecast | null>(null);
  stats = signal<BikeYearStats | null>(null);
  recent = signal<HistoryEvent[] | null>(null);
  statsFailed = signal(false);
  /** Die Jahresbilanz gehört zu Pro: ohne Pro fehlt der Abschnitt. */
  statsHidden = signal(false);
  recentFailed = signal(false);
  /** Ohne Einwilligung kommt kein Wetter: dann kann die Bilanz keinen Aufschlag verneinen. */
  weatherOff = computed(() => this.kudos.user()?.weather_consent === false);
  private loadedFor = 0;

  verdict = computed(() => bikeVerdict(this.g.allDue(), this.g.kmPerDay()));
  /** Eine Lampe je Teil und Pflege am Rad. */
  statuses = computed(() => this.g.allDue().map((item) => item.status));
  unknownLabel = computed(() =>
    this.g.allDue().some(needsFirstCheck) ? $localize`Stand unbekannt` : $localize`ohne Grenze`,
  );
  balance = computed(() => {
    const stats = this.stats();
    return stats ? weatherBalance(stats) : null;
  });

  readonly describe = describeEvent;
  readonly detail = eventDetail;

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
    this.forecast.set(this.bikeService.knownNextRide(bikeId));

    // Kam inzwischen ein anderes Rad, gehört eine Antwort nicht mehr hierher. Ohne Prognose
    // fehlt nur deren Abschnitt.
    const ours = () => this.loadedFor === bikeId;
    this.bikeService.fetchNextRide(bikeId).subscribe({
      next: (forecast) => ours() && this.forecast.set(forecast),
      error: () => ours() && this.forecast.set(null),
    });
    this.loadStats();
    this.loadRecent();
  }

  /** "Nochmal versuchen" holt alles nach, was fehlt, nicht nur den Abschnitt am Knopf. */
  retry() {
    if (this.g.failed()) this.g.reload();
    if (this.statsFailed()) this.loadStats();
    if (this.recentFailed()) this.loadRecent();
  }

  loadStats() {
    const bikeId = this.loadedFor;
    this.stats.set(this.bikeService.knownYearStats(bikeId));
    this.statsFailed.set(false);
    this.statsHidden.set(false);
    this.bikeService.fetchYearStats(bikeId).subscribe({
      next: (stats) => this.loadedFor === bikeId && this.stats.set(stats),
      error: (err) => {
        if (this.loadedFor !== bikeId) return;
        const needsPro = err?.error?.code === 'pro_required';
        this.statsHidden.set(needsPro);
        this.statsFailed.set(!needsPro);
      },
    });
  }

  loadRecent() {
    const bikeId = this.loadedFor;
    const known = this.bikeService.knownHistory(bikeId);
    this.recent.set(known && collapseSwitches(known).slice(0, RECENT_LIMIT));
    this.recentFailed.set(false);
    this.bikeService.fetchHistory(bikeId).subscribe({
      next: (events) =>
        this.loadedFor === bikeId &&
        this.recent.set(collapseSwitches(events).slice(0, RECENT_LIMIT)),
      error: () => this.loadedFor === bikeId && this.recentFailed.set(true),
    });
  }
}
