import { DecimalPipe } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../../../../shared/components/icon/icon';
import { LoadError } from '../../../../shared/components/load-error/load-error';
import { Skeleton } from '../../../../shared/components/skeleton/skeleton';
import { NavigationService } from '../../../../shared/services/navigation-service/navigation-service';
import { BikeHeader } from '../../components/bike-header/bike-header';
import { BikeSetupStepperComponent } from '../../components/bike-setup-stepper-component/bike-setup-stepper-component';
import { GarageSheets } from '../../components/garage-sheets/garage-sheets';
import { buildTodo, TodoEntry } from '../../components/todo-list/todo';
import { TodoList } from '../../components/todo-list/todo-list';
import { BikeAssembly, BRAKE_LABELS, NextRideForecast } from '../../models/maintenance.models';
import { WarnClassPipe } from '../../pipes/warn-class/warn-class-pipe';
import { WarnLabelPipe } from '../../pipes/warn-label/warn-label-pipe';
import { BikeGarage } from '../../services/bike-garage/bike-garage';
import { BikeService } from '../../services/bike-service/bike-service';
import { partsLabel, worstStatus } from '../../shared/utils/utils';

/**
 * Die Werkstatt eines Rads beantwortet "was muss ich tun?". Oben der Zettel mit allem, was dran
 * ist, jede Zeile mit ihrer Aktion daneben. Darunter die Orte am Rad (Laufräder und die
 * Bereiche), dann was nicht am Rad ist. Jede Aktion geht als Blatt auf oder führt eine Ebene tiefer.
 */
@Component({
  selector: 'app-workshop-page',
  imports: [
    BikeHeader,
    BikeSetupStepperComponent,
    DecimalPipe,
    GarageSheets,
    Icon,
    LoadError,
    RouterLink,
    Skeleton,
    TodoList,
    WarnClassPipe,
    WarnLabelPipe,
  ],
  providers: [BikeGarage],
  templateUrl: './workshop-page.html',
  styleUrl: './workshop-page.css',
})
export class WorkshopPage {
  readonly nav = inject(NavigationService);
  readonly g = inject(BikeGarage);
  readonly partsLabel = partsLabel;
  private readonly bikeService = inject(BikeService);

  /** Zugabe: ohne Pro oder ohne genug Fahrten fehlt nur, was die nächste Fahrt fällig macht. */
  forecast = signal<NextRideForecast | null>(null);

  todo = computed(() =>
    buildTodo([
      {
        bike: { id: this.g.bikeId(), name: this.g.bike()?.name ?? '' },
        due: this.g.allDue(),
        forecast: this.forecast(),
        kmPerDay: this.g.kmPerDay(),
      },
    ]),
  );

  /** Der Knopf der Zeile: Pflege ist mit einem Tipp erledigt, ein Teil will geprüft werden. */
  act({ item }: TodoEntry) {
    if (item.interval) this.g.markDone(item.interval);
    else this.g.openDue(item, 'check');
  }

  /** Auf der Kachel einer Bremse steht, welche es ist. */
  brakeLabel(assembly: BikeAssembly): string | null {
    const { category, position } = assembly.group_detail;
    const brakes = this.g.bike()?.brakes;
    return category === 'brakes' && position && brakes ? BRAKE_LABELS[brakes[position]] : null;
  }

  constructor() {
    // Nach jeder Aktion neu: ein getauschtes Teil hält die nächste Fahrt wieder.
    effect((onCleanup) => {
      if (!this.g.garage()) {
        this.forecast.set(null);
        return;
      }
      const bikeId = untracked(() => this.g.bikeId());
      const request = this.bikeService.fetchNextRide(bikeId).subscribe({
        next: (forecast) => this.forecast.set(forecast),
        error: () => this.forecast.set(null),
      });
      onCleanup(() => request.unsubscribe());
    });
  }

  /**
   * Die Kachel "Laufräder" fasst alles zusammen, was sich an der Linie Rad | Keller wechseln
   * lässt. Ihre Ampel ist die schlechteste der Sätze, die gerade am Rad sind: was im Keller
   * liegt, fährt nicht mit.
   */
  wheels = computed(() => {
    const board = this.g.board();
    const entries = [...board.rad, ...board.keller];
    if (entries.length === 0) return null;
    const mounted = new Set(
      board.rad.flatMap((entry) => entry.members.filter((m) => m.is_active).map((m) => m.id)),
    );
    const top = this.g.due().find((item) => item.assembly && mounted.has(item.assembly.id));
    const onBike = board.rad.filter((entry) => entry.kind === 'wheelset');
    return {
      label: onBike.length > 0 ? `${onBike.map((e) => e.name).join(', ')} am Rad` : 'Nichts am Rad',
      inCellar: board.keller.length,
      top: top?.title ?? null,
      status: worstStatus(board.rad.map((entry) => entry.status)),
    };
  });

  /**
   * Je Bereich das Dringendste vom Zettel, für die Kachel: "Kette, 150 km drüber"
   * sagt mehr als eine Ampel allein. Die Liste ist schon nach Dringlichkeit sortiert.
   */
  topByAssembly = computed(() => {
    const top = new Map<number, string>();
    for (const item of this.g.due()) {
      const id = item.assembly?.id;
      if (id != null && !top.has(id)) top.set(id, item.title);
    }
    return top;
  });

  /** Was die Zeile "Keller" verspricht, in Zahlen. */
  cellarSummary = computed(() => {
    const parts: string[] = [];
    const sets = this.g.board().keller.length;
    const spares = this.g.spares().length;
    const retired = this.g.retired().length + this.g.retiredParts().length;
    if (sets > 0) parts.push(sets === 1 ? '1 Satz wartet' : `${sets} Sätze warten`);
    if (spares > 0) parts.push(spares === 1 ? '1 Teil' : `${spares} Teile`);
    if (retired > 0) parts.push(`${retired} ausgemustert`);
    return parts.length > 0 ? parts.join(', ') : 'Leer';
  });
}
