import { DayPipe } from '../../../../core/i18n/day-pipe';
import { MeasurePipe } from '../../../../shared/units/measure-pipe';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../../../../shared/components/icon/icon';
import { LoadError } from '../../../../shared/components/load-error/load-error';
import { Skeleton } from '../../../../shared/components/skeleton/skeleton';
import { Stage } from '../../../../shared/components/stage/stage';
import { partMileage } from '../../shared/utils/utils';
import { NavigationService } from '../../../../shared/services/navigation-service/navigation-service';
import { GarageSheets } from '../../components/garage-sheets/garage-sheets';
import { SpareWheels } from '../../components/spare-wheels/spare-wheels';
import { WarnClassPipe } from '../../pipes/warn-class/warn-class-pipe';
import { BikeGarage } from '../../services/bike-garage/bike-garage';

/**
 * Was gerade nicht am Rad ist: Sätze, die im Keller warten, gute Einzelteile und Ausgemustertes. Hier sammelt nichts Kilometer.
 */
@Component({
  selector: 'app-cellar-page',
  imports: [
    DayPipe,
    GarageSheets,
    Icon,
    LoadError,
    RouterLink,
    Skeleton,
    SpareWheels,
    Stage,
    WarnClassPipe,
    MeasurePipe,
  ],
  providers: [BikeGarage],
  templateUrl: './cellar-page.html',
  styleUrl: './cellar-page.css',
})
export class CellarPage {
  readonly nav = inject(NavigationService);
  readonly mileage = partMileage;
  readonly g = inject(BikeGarage);

  showRetired = signal(false);

  retiredCount = computed(() => this.g.retired().length + this.g.retiredParts().length);

  isEmpty = computed(
    () =>
      this.g.board().keller.length === 0 &&
      this.g.spares().length === 0 &&
      this.retiredCount() === 0,
  );
}
