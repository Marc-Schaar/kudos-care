import { DayPipe } from '../../../../core/i18n/day-pipe';
import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { pageTitle } from '../../../../core/page-title/page-title';
import { Icon } from '../../../../shared/components/icon/icon';
import { IconName } from '../../../../shared/components/icon/icons';
import { LoadError } from '../../../../shared/components/load-error/load-error';
import { Skeleton } from '../../../../shared/components/skeleton/skeleton';
import { Stage } from '../../../../shared/components/stage/stage';
import { NavigationService } from '../../../../shared/services/navigation-service/navigation-service';
import { HistoryEvent, HistoryEventKind } from '../../models/maintenance.models';
import { BikeService } from '../../services/bike-service/bike-service';
import {
  collapseSwitches,
  describeEvent,
  eventDetail,
  eventLifetime,
  filterHistory,
  groupByMonth,
  HistoryFilter,
} from '../../shared/utils/history';

const ICONS: Record<HistoryEventKind, IconName> = {
  installed: 'wrench',
  retired: 'x',
  assembly_retired: 'x',
  handed_over: 'user',
  checked: 'gauge',
  done: 'check',
  mounted: 'arrow-left-right',
  parked: 'archive',
};

/**
 * Was am Rad wann passiert ist, neueste zuerst und nach Monat gruppiert. Der Filter trennt die
 * drei Fragen, mit denen man sucht: wann wurde etwas getauscht, wann geprüft, wann gepflegt?
 * Liest nur, verändert nichts; jede Zeile führt zur Baugruppe, an der es passiert ist.
 */
@Component({
  selector: 'app-history-page',
  imports: [DayPipe, Icon, LoadError, NgTemplateOutlet, RouterLink, Skeleton, Stage],
  templateUrl: './history-page.html',
  styleUrl: './history-page.css',
})
export class HistoryPage {
  readonly nav = inject(NavigationService);
  private readonly route = inject(ActivatedRoute);
  private readonly bikeService = inject(BikeService);

  readonly filters: { value: HistoryFilter; label: string }[] = [
    { value: 'all', label: $localize`Alle` },
    { value: 'swap', label: $localize`:Filter|Filter:Tausch` },
    { value: 'check', label: $localize`:Filter|Filter:Prüfung` },
    { value: 'care', label: $localize`:Filter|Filter:Pflege` },
  ];

  bikeId = signal(0);
  events = signal<HistoryEvent[] | null>(null);
  failed = signal(false);
  filter = signal<HistoryFilter>('all');

  months = computed(() =>
    groupByMonth(collapseSwitches(filterHistory(this.events() ?? [], this.filter()))),
  );

  bikeName = computed(() => {
    // Direkt aufgerufen ist noch kein Rad gewählt, die Navigation lädt aber die Liste.
    const known = [this.bikeService.selectedBike(), ...this.bikeService.bikes()];
    return known.find((bike) => bike?.id === this.bikeId())?.name ?? null;
  });

  readonly describe = describeEvent;
  readonly detail = eventDetail;
  readonly lifetime = eventLifetime;

  constructor() {
    pageTitle(this.bikeName, $localize`Verlauf`);
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      this.bikeId.set(Number(params.get('id')));
      this.load();
    });
  }

  icon(kind: HistoryEventKind): IconName {
    return ICONS[kind];
  }

  load() {
    this.events.set(null);
    this.failed.set(false);
    const bikeId = this.bikeId();
    this.bikeService.fetchHistory(bikeId).subscribe({
      next: (events) => {
        if (bikeId === this.bikeId()) this.events.set(events);
      },
      error: () => this.failed.set(true),
    });
  }
}
