import { MeasurePipe } from '../../../../shared/units/measure-pipe';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../../../../shared/components/icon/icon';
import { LoadError } from '../../../../shared/components/load-error/load-error';
import { Skeleton } from '../../../../shared/components/skeleton/skeleton';
import { NavigationService } from '../../../../shared/services/navigation-service/navigation-service';
import { BikeFormSheet } from '../../components/bike-form-sheet/bike-form-sheet';
import { BikeTile } from '../../components/bike-tile/bike-tile';
import { WarnLabelPipe } from '../../pipes/warn-label/warn-label-pipe';
import { BikeService } from '../../services/bike-service/bike-service';

/** Die Garage: jedes Rad unter seiner Lampe, das dringendste sichtbar an der Ampel. */
@Component({
  selector: 'app-bike-list',
  imports: [
    BikeFormSheet,
    BikeTile,
    Icon,
    LoadError,
    RouterLink,
    Skeleton,
    WarnLabelPipe,
    MeasurePipe,
  ],
  templateUrl: './bike-list.html',
  styleUrl: './bike-list.css',
})
export class BikeListPage implements OnInit {
  readonly nav = inject(NavigationService);
  private readonly bikeService = inject(BikeService);

  loading = signal(true);
  failed = signal(false);
  creating = signal(false);

  private bikes = this.bikeService.bikes;
  activeBikes = computed(() => this.bikes().filter((bike) => !bike.retired));
  retiredBikes = computed(() => this.bikes().filter((bike) => bike.retired));
  isEmpty = computed(() => !this.loading() && !this.failed() && this.activeBikes().length === 0);

  ngOnInit() {
    this.load();
  }

  load() {
    this.loading.set(true);
    this.bikeService.fetchBikes().subscribe({
      next: () => {
        this.failed.set(false);
        this.loading.set(false);
      },
      error: () => {
        this.failed.set(true);
        this.loading.set(false);
      },
    });
  }

  onCreated(bikeId: number | null) {
    this.creating.set(false);
    // Ein neues Rad hat noch keine Teile: eingerichtet wird in der Werkstatt.
    if (bikeId != null) this.nav.goTo(this.nav.to.workshop(bikeId));
  }
}
