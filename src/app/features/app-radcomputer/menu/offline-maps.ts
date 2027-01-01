import { Component, computed, effect, inject, signal, untracked } from '@angular/core';

import { DayPipe } from '../../../core/i18n/day-pipe';
import { Gps } from '../core/gps';
import { AREA_ID, MapPacks, areaBytes, megabytes } from '../nav/bike-map/map-packs';
import { MapPack } from '../nav/bike-map/tile-store';

/** Einstellungen → „Karten auf dem Handy“: was da liegt, wie viel Platz es braucht, was weg kann. */
@Component({
  selector: 'rc-offline-maps',
  imports: [DayPipe],
  templateUrl: './offline-maps.html',
  styleUrl: './offline-maps.css',
})
export class OfflineMaps {
  protected readonly packs = inject(MapPacks);
  private readonly gps = inject(Gps);

  protected readonly megabytes = megabytes;
  protected readonly hasArea = computed(() => this.packs.packs().some((p) => p.id === AREA_ID));
  /** „Umgebung laden“ getippt, aber noch kein Standort. */
  protected readonly locating = signal(false);
  protected readonly areaSize = computed(() =>
    megabytes(areaBytes(this.gps.fix()?.lat ?? 50), true),
  );
  protected readonly areaBusy = computed(
    () => this.locating() || this.packs.loading()?.id === AREA_ID,
  );

  constructor() {
    effect(() => {
      const fix = this.gps.fix();
      const state = this.gps.state();
      if (!this.locating() || (!fix && state === 'busy')) return;
      untracked(() => {
        // Ohne Standort (abgelehnt, auf der Rolle) gibt es keine Umgebung; der Grund steht im Toast.
        this.locating.set(false);
        if (fix) void this.packs.keepArea(fix.lat, fix.lon);
      });
    });
  }

  protected loadArea(): void {
    this.locating.set(true);
    this.gps.start();
  }

  protected nameOf(pack: MapPack): string {
    return pack.kind === 'area' ? $localize`Umgebung` : pack.name;
  }

  protected percent(pack: MapPack): number | null {
    const loading = this.packs.loading();
    return loading?.id === pack.id ? loading.percent : null;
  }
}
