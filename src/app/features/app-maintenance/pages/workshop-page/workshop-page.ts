import { MeasurePipe } from '../../../../shared/units/measure-pipe';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../../../../shared/components/icon/icon';
import { LoadError } from '../../../../shared/components/load-error/load-error';
import { Skeleton } from '../../../../shared/components/skeleton/skeleton';
import { Stage } from '../../../../shared/components/stage/stage';
import {
  NavigationService,
  RouteCommands,
} from '../../../../shared/services/navigation-service/navigation-service';
import { BikeCloseup } from '../../components/bike-closeup/bike-closeup';
import { BikeHeader } from '../../components/bike-header/bike-header';
import { BikeSetupStepperComponent } from '../../components/bike-setup-stepper-component/bike-setup-stepper-component';
import { GarageSheets } from '../../components/garage-sheets/garage-sheets';
import { SpareWheels } from '../../components/spare-wheels/spare-wheels';
import { StatusLamps } from '../../components/status-lamps/status-lamps';
import { buildTodo, TodoEntry } from '../../components/todo-list/todo';
import { TodoList } from '../../components/todo-list/todo-list';
import {
  BikeAssembly,
  BRAKE_LABELS,
  NextRideForecast,
  WarnStatus,
} from '../../models/maintenance.models';
import { WarnClassPipe } from '../../pipes/warn-class/warn-class-pipe';
import { WarnLabelPipe } from '../../pipes/warn-label/warn-label-pipe';
import { BikeGarage } from '../../services/bike-garage/bike-garage';
import { BikeService } from '../../services/bike-service/bike-service';
import { closeupFor, Point } from '../../shared/utils/blueprint';
import { DueItem, needsAttention, worstStatus } from '../../shared/utils/utils';

/** Ein Ort am Rad als Kachel. */
interface PlaceTile {
  id: string;
  title: string;
  sub: string | null;
  /** Die Stelle am Rad für das Foto; null zeigt das ganze Rad. */
  at: Point | null;
  /** Eine Lampe je Teil und Pflege. */
  statuses: WarnStatus[];
  status: WarnStatus;
  /** Das Dringendste, sonst steht die Ampel in Worten da. */
  top: string | null;
  link: RouteCommands;
  wide: boolean;
}

/**
 * Die Werkstatt eines Rads beantwortet "was muss ich tun?". Oben die Tafel mit allem, was dran
 * ist, jede Zeile mit ihrer Aktion daneben. Darunter die Orte am Rad (Laufräder und die
 * Bereiche), dann was nicht am Rad ist. Jede Aktion geht als Blatt auf oder führt eine Ebene tiefer.
 */
@Component({
  selector: 'app-workshop-page',
  imports: [
    BikeCloseup,
    BikeHeader,
    BikeSetupStepperComponent,
    GarageSheets,
    Icon,
    LoadError,
    RouterLink,
    Skeleton,
    SpareWheels,
    Stage,
    StatusLamps,
    TodoList,
    WarnClassPipe,
    WarnLabelPipe,
    MeasurePipe,
  ],
  providers: [BikeGarage],
  templateUrl: './workshop-page.html',
  styleUrl: './workshop-page.css',
})
export class WorkshopPage {
  readonly nav = inject(NavigationService);
  readonly g = inject(BikeGarage);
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
  private brakeLabel(assembly: BikeAssembly): string | null {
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
      if (!untracked(this.forecast)) this.forecast.set(this.bikeService.knownNextRide(bikeId));
      const request = this.bikeService.fetchNextRide(bikeId).subscribe({
        next: (forecast) => this.forecast.set(forecast),
        error: () => this.forecast.set(null),
      });
      onCleanup(() => request.unsubscribe());
    });
  }

  /** Alles am Rad je Baugruppe, das Dringendste zuerst. */
  private itemsByAssembly = computed(() => {
    const items = new Map<number, DueItem[]>();
    for (const item of this.g.allDue()) {
      const id = item.assembly?.id;
      if (id == null) continue;
      items.set(id, [...(items.get(id) ?? []), item]);
    }
    return items;
  });

  tiles = computed<PlaceTile[]>(() => {
    const wheels = this.wheelTile();
    const areas = this.g.areas().map((assembly) => this.areaTile(assembly));
    return wheels ? [wheels, ...areas] : areas;
  });

  private areaTile(assembly: BikeAssembly): PlaceTile {
    const { category, position } = assembly.group_detail;
    const bike = this.g.bike();
    const items = this.itemsByAssembly().get(assembly.id) ?? [];
    return {
      id: `assembly-${assembly.id}`,
      title: assembly.display_name,
      sub: this.brakeLabel(assembly),
      at: closeupFor(category, position, bike?.bike_type ?? 'other', bike?.brakes),
      statuses: items.map((item) => item.status),
      status: assembly.worst_status,
      top: items.find(needsAttention)?.title ?? null,
      link: this.nav.to.assembly(this.g.bikeId(), assembly.id),
      wide: false,
    };
  }

  /**
   * Die Kachel "Laufräder" fasst alles zusammen, was sich an der Linie Rad | Keller wechseln
   * lässt. Ihre Ampel ist die schlechteste der Sätze, die gerade am Rad sind: was im Keller
   * liegt, fährt nicht mit.
   */
  private wheelTile(): PlaceTile | null {
    const board = this.g.board();
    if (board.rad.length + board.keller.length === 0) return null;
    const mounted = new Set(
      board.rad.flatMap((entry) => entry.members.filter((m) => m.is_active).map((m) => m.id)),
    );
    const items = this.g.allDue().filter((item) => item.assembly && mounted.has(item.assembly.id));
    const onBike = board.rad.filter((entry) => entry.kind === 'wheelset');
    const label =
      onBike.length > 0
        ? $localize`${onBike.map((e) => e.name).join(', ')}:x: am Rad`
        : $localize`Nichts am Rad`;
    return {
      id: 'wheels',
      title: $localize`Laufräder`,
      sub:
        board.keller.length > 0
          ? $localize`${label}:label:, ${board.keller.length}:kellerCount: im Keller`
          : label,
      at: closeupFor('wheels', 'rear', this.g.bike()?.bike_type ?? 'other'),
      statuses: items.map((item) => item.status),
      status: worstStatus(board.rad.map((entry) => entry.status)),
      top: items.find(needsAttention)?.title ?? null,
      link: this.nav.to.wheels(this.g.bikeId()),
      wide: true,
    };
  }

  /** Was die Kachel "Keller" verspricht, in Zahlen. */
  cellarSummary = computed(() => {
    const parts: string[] = [];
    const sets = this.g.board().keller.length;
    const spares = this.g.spares().length;
    const retired = this.g.retired().length + this.g.retiredParts().length;
    if (sets > 0)
      parts.push(sets === 1 ? $localize`1 Satz wartet` : $localize`${sets}:sets: Sätze warten`);
    if (spares > 0)
      parts.push(spares === 1 ? $localize`1 Teil` : $localize`${spares}:spares: Teile`);
    if (retired > 0) parts.push($localize`${retired}:retired: ausgemustert`);
    return parts.length > 0 ? parts.join(', ') : $localize`Leer`;
  });
}
