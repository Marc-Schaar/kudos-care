import { DayPipe } from '../../../../core/i18n/day-pipe';
import { MeasurePipe } from '../../../../shared/units/measure-pipe';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { pageTitle } from '../../../../core/page-title/page-title';
import { Icon } from '../../../../shared/components/icon/icon';
import {
  LoadError,
  LoadFailure,
  loadFailure,
} from '../../../../shared/components/load-error/load-error';
import { Skeleton } from '../../../../shared/components/skeleton/skeleton';
import { Stage } from '../../../../shared/components/stage/stage';
import { NavigationService } from '../../../../shared/services/navigation-service/navigation-service';
import { NotificationService } from '../../../../shared/services/notification-service/notification-service';
import { AddItemSheet } from '../../components/add-item-sheet/add-item-sheet';
import { AssemblySettingsSheet } from '../../components/assembly-settings-sheet/assembly-settings-sheet';
import { BottomSheet } from '../../../../shared/components/bottom-sheet/bottom-sheet';
import { BikeCloseup } from '../../components/bike-closeup/bike-closeup';
import { BrakeRow } from '../../components/brake-row/brake-row';
import { IntervalSheet } from '../../components/interval-sheet/interval-sheet';
import { LinksSheet } from '../../components/links-sheet/links-sheet';
import { PartForm } from '../../components/part-form/part-form';
import { PartSheet } from '../../components/part-sheet/part-sheet';
import { SlotSheet } from '../../components/slot-sheet/slot-sheet';
import { StatusLamps } from '../../components/status-lamps/status-lamps';
import { SwitchSheet } from '../../components/switch-sheet/switch-sheet';
import { WearLegend, WearMeter } from '../../components/wear-meter/wear-meter';
import {
  AssembliesResponse,
  BikeAssembly,
  BikeComponent,
  ComponentSlot,
  MaintenanceInterval,
  WarnStatus,
} from '../../models/maintenance.models';
import { WarnClassPipe } from '../../pipes/warn-class/warn-class-pipe';
import { BikeService } from '../../services/bike-service/bike-service';
import { CareActions } from '../../services/care-actions/care-actions';
import { closeupFor } from '../../shared/utils/blueprint';
import {
  intervalRemaining,
  kmOf,
  needsFirstCheck,
  partDetail,
  partMileage,
  partRemaining,
} from '../../shared/utils/utils';

/**
 * Eine Baugruppe: je Platz das montierte Teil und die Alternativen im Keller. Aufziehen ist
 * ein Tipp, denn das ist der häufigste Handgriff (Reifen A runter, Reifen B drauf).
 *
 * Lädt den Stand des ganzen Rads statt nur der Baugruppe: das Blatt zum Umziehen und die
 * Kopplungen brauchen die anderen Baugruppen sowieso.
 */
@Component({
  selector: 'app-assembly-page',
  imports: [
    DayPipe,
    AddItemSheet,
    AssemblySettingsSheet,
    BikeCloseup,
    BottomSheet,
    BrakeRow,
    Icon,
    IntervalSheet,
    LinksSheet,
    PartForm,
    PartSheet,
    LoadError,
    RouterLink,
    Skeleton,
    SlotSheet,
    Stage,
    StatusLamps,
    SwitchSheet,
    WarnClassPipe,
    WearLegend,
    WearMeter,
    MeasurePipe,
  ],
  templateUrl: './assembly-page.html',
  styleUrl: './assembly-page.css',
})
export class AssemblyPage {
  protected readonly failureTitle = {
    missing: $localize`Dieses Rad gibt es nicht.`,
    error: $localize`Die Baugruppe ließ sich nicht laden.`,
  };

  readonly nav = inject(NavigationService);
  private readonly route = inject(ActivatedRoute);
  private readonly bikeService = inject(BikeService);
  private readonly notifications = inject(NotificationService);

  bikeId = signal(0);
  assemblyId = signal(0);
  garage = signal<AssembliesResponse | null>(null);
  loading = signal(true);
  failed = signal<LoadFailure | null>(null);
  busy = signal(false);
  /** Plätze, deren ausgemusterte Teile aufgeklappt sind. */
  expanded = signal<ReadonlySet<number>>(new Set());
  /** Gerade auf "Erledigt" getippt: bietet das Zurücknehmen an Ort und Stelle an. */
  justDone = signal<number | null>(null);

  // Offene Blätter
  openPart = signal<{ component: BikeComponent; slot: ComponentSlot } | null>(null);
  addingPartTo = signal<{ slot: ComponentSlot; mount: boolean } | null>(null);
  editingSlot = signal<ComponentSlot | null>(null);
  editingInterval = signal<MaintenanceInterval | null>(null);
  addingInterval = signal(false);
  addingItem = signal(false);
  /** Worüber gerade gewechselt wird: diese Baugruppe oder eine Alternative im Keller. */
  switching = signal<BikeAssembly | null>(null);
  linking = signal(false);
  settingsOpen = signal(false);
  readonly remaining = partRemaining;
  readonly detail = partDetail;
  readonly mileage = partMileage;
  readonly intervalLeft = intervalRemaining;

  /** Aus dem Menü eines Platzes: dessen Blatt schließt, das Teile-Formular geht auf. */
  onAddPart(slot: ComponentSlot) {
    this.editingSlot.set(null);
    this.addingPartTo.set({ slot, mount: !slot.mounted_component });
  }

  assembly = computed<BikeAssembly | null>(() => {
    const garage = this.garage();
    if (!garage) return null;
    return (
      [...garage.assemblies, ...garage.parked_assemblies, ...garage.retired_assemblies].find(
        (assembly) => assembly.id === this.assemblyId(),
      ) ?? null
    );
  });

  /** Die anderen Instanzen derselben Gruppe — das, was auf der anderen Seite der Linie liegt. */
  siblings = computed(() => {
    const assembly = this.assembly();
    const garage = this.garage();
    if (!assembly || !garage) return [];
    return [...garage.assemblies, ...garage.parked_assemblies].filter(
      (other) => other.group === assembly.group && other.id !== assembly.id,
    );
  });

  onBikeAlt = computed(() => this.siblings().find((other) => other.is_active) ?? null);
  kellerAlts = computed(() => this.siblings().filter((other) => other.is_parked));

  /** `selectedBike` überlebt Seitenwechsel: ein anderes Rad darf hier nicht erscheinen. */
  bike = computed(() => {
    const bike = this.bikeService.selectedBike();
    return bike?.id === this.bikeId() ? bike : null;
  });

  /** Wo die Baugruppe am Rad sitzt, für das Foto auf der Bühne. */
  closeup = computed(() => {
    const group = this.assembly()?.group_detail;
    const bike = this.bike();
    return group && bike
      ? closeupFor(group.category, group.position, bike.bike_type, bike.brakes)
      : null;
  });

  /** Eine Lampe je Teil und Pflege. */
  statuses = computed<WarnStatus[]>(() => {
    const assembly = this.assembly();
    if (!assembly) return [];
    return [
      ...assembly.slots.flatMap((slot) => slot.mounted_component?.warn_status_overall ?? []),
      ...assembly.intervals.map((interval) => interval.status),
    ];
  });

  /** Vorne oder hinten, wenn das hier eine Bremse am Rad ist. */
  brakeSide = computed(() => {
    const assembly = this.assembly();
    if (!assembly || assembly.is_retired || assembly.group_detail.category !== 'brakes')
      return null;
    return assembly.group_detail.position || null;
  });

  isWheel = computed(() => this.assembly()?.group_detail.kind === 'assembly');

  /** Seit wann die Baugruppe am Rad ist: der Beginn des laufenden Zeitraums. */
  onBikeSince = computed(() => {
    const periods = this.assembly()?.periods ?? [];
    return periods.find((period) => period.ended_at === null)?.started_at ?? null;
  });

  linkedParts = computed(() => {
    const assembly = this.assembly();
    const garage = this.garage();
    if (!assembly || !garage) return [];
    const labels: string[] = [];
    for (const other of [...garage.assemblies, ...garage.parked_assemblies]) {
      if (assembly.linked_assembly_ids.includes(other.id)) labels.push(other.display_name);
      for (const slot of other.slots) {
        for (const part of [
          ...(slot.mounted_component ? [slot.mounted_component] : []),
          ...slot.spare_components,
        ]) {
          if (assembly.linked_component_ids.includes(part.id)) {
            labels.push(`${slot.display_name}: ${part.label}`);
          }
        }
      }
    }
    return labels;
  });

  constructor() {
    pageTitle(() => {
      const assembly = this.assembly();
      return (
        assembly &&
        [this.bikeService.selectedBike()?.name, assembly.display_name].filter(Boolean).join(', ')
      );
    });
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      this.bikeId.set(Number(params.get('id')));
      this.assemblyId.set(Number(params.get('assemblyId')));
      this.garage.set(null);
      this.failed.set(null);
      this.reload();
    });
    inject(CareActions)
      .undone$.pipe(takeUntilDestroyed())
      .subscribe(() => this.reload());
  }

  reload() {
    this.loading.set(true);
    forkJoin([
      this.bikeService.fetchBikeDetails(this.bikeId()),
      this.bikeService.fetchAssemblies(this.bikeId()),
    ]).subscribe({
      next: ([, garage]) => {
        this.garage.set(garage);
        this.failed.set(null);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        if (this.garage()) {
          this.notifications.show($localize`Der neue Stand ließ sich nicht laden.`, 'error');
        } else {
          this.failed.set(loadFailure(err));
        }
      },
    });
  }

  /** Nach jeder Aktion: Blätter zu, Zahlen neu. */
  afterChange() {
    this.openPart.set(null);
    this.addingPartTo.set(null);
    this.editingSlot.set(null);
    this.editingInterval.set(null);
    this.addingInterval.set(false);
    this.addingItem.set(false);
    this.switching.set(null);
    this.linking.set(false);
    this.settingsOpen.set(false);
    this.reload();
  }

  afterDelete() {
    this.nav.goTo(this.nav.to.workshop(this.bikeId()));
  }

  isExpanded(slotId: number): boolean {
    return this.expanded().has(slotId);
  }

  toggleRetired(slotId: number) {
    const next = new Set(this.expanded());
    if (!next.delete(slotId)) next.add(slotId);
    this.expanded.set(next);
  }

  /** Der häufigste Handgriff: ein Tipp, und ab jetzt zählen die km für dieses Teil. */
  mount(part: BikeComponent) {
    this.busy.set(true);
    this.bikeService.mountComponent(part.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.notifications.show(
          $localize`${part.label}:label: ist drauf. Ab jetzt zählen die Fahrten hierfür.`,
          'success',
        );
        this.reload();
      },
      error: () => this.busy.set(false),
    });
  }

  markDone(interval: MaintenanceInterval) {
    this.bikeService.logInterval(interval.id).subscribe(() => {
      this.notifications.show($localize`${interval.label}:label:: erledigt.`, 'success');
      this.justDone.set(interval.id);
      this.reload();
    });
  }

  undoDone(interval: MaintenanceInterval) {
    this.bikeService.undoIntervalLog(interval.id).subscribe(() => {
      this.notifications.show($localize`Zurückgenommen.`, 'success');
      this.justDone.set(null);
      this.reload();
    });
  }

  restore() {
    const assembly = this.assembly();
    if (!assembly) return;
    this.bikeService.restoreAssembly(assembly.id).subscribe(() => {
      this.notifications.show(
        $localize`${assembly.display_name}:display_name: ist zurück.`,
        'success',
      );
      this.reload();
    });
  }

  intervalDetail(interval: MaintenanceInterval): string {
    if (needsFirstCheck({ status: interval.status, interval })) {
      return $localize`Stand unbekannt. Einmal erledigen, dann zählt es ab da.`;
    }
    const parts: string[] = [];
    if (interval.interval_km) {
      parts.push(kmOf(interval.km_since, interval.interval_km));
    }
    if (interval.interval_days && interval.days_since != null) {
      parts.push(
        $localize`${interval.days_since}:days_since: von ${interval.interval_days}:interval_days: Tagen`,
      );
    }
    return parts.join(' · ') || $localize`Ohne Grenze`;
  }

  addPartTitle(slot: ComponentSlot): string {
    return $localize`Neu: ${slot.display_name}:display_name:`;
  }
}
