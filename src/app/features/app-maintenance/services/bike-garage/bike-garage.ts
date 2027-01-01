import { ApplicationRef, computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin } from 'rxjs';
import { pageTitle } from '../../../../core/page-title/page-title';
import { LoadFailure, loadFailure } from '../../../../shared/components/load-error/load-error';
import { NavigationService } from '../../../../shared/services/navigation-service/navigation-service';
import { NotificationService } from '../../../../shared/services/notification-service/notification-service';
import type { PartSheetStart } from '../../components/part-sheet/part-sheet';
import {
  AssembliesResponse,
  BikeAssembly,
  BikeComponent,
  ComponentSlot,
  MaintenanceInterval,
} from '../../models/maintenance.models';
import {
  BoardEntry,
  buildBoard,
  DueItem,
  garageDue,
  kmPerDay,
  needsAttention,
  sortByUrgency,
} from '../../shared/utils/utils';
import { CellarPart, retiredParts, spareParts } from '../../shared/utils/cellar';
import { StravaService } from '../../../../shared/services/strava-service/strava-service';
import { BikeService } from '../bike-service/bike-service';
import { CareActions } from '../care-actions/care-actions';

export interface OpenPart {
  component: BikeComponent;
  slot: ComponentSlot;
  assembly: BikeAssembly | null;
  /** "Prüfen" in der Liste führt direkt in den Schritt. */
  start?: PartSheetStart;
}

/**
 * Ein Rad mit allem, was daran hängt: geladener Stand, was daraus folgt, welches Blatt offen ist
 * und was man damit tun kann. Showroom, Werkstatt, Laufräder und Keller zeigen davon jeweils einen
 * Ausschnitt; die Rechnung und die Aktionen gibt es nur hier.
 *
 * Bewusst **nicht** `providedIn: 'root'`: jede Seite stellt sich eine eigene Instanz bereit
 * (`providers: [BikeGarage]`) und lädt beim Öffnen frisch. Bis die Antwort da ist, steht der zuletzt
 * bekannte Stand (`BikeService.knownAssemblies`), damit beim Umschalten nichts springt.
 */
@Injectable()
export class BikeGarage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly bikeService = inject(BikeService);
  private readonly notifications = inject(NotificationService);
  private readonly nav = inject(NavigationService);
  private readonly strava = inject(StravaService);
  private readonly actions = inject(CareActions);

  /** Die Seite kam über den Umschalter: der Kopf bleibt stehen, nur der Schieber bewegt sich. */
  readonly switched = this.cameFromOtherSide();

  bikeId = signal(0);
  garage = signal<AssembliesResponse | null>(null);
  loading = signal(true);
  /** Warum das Rad fehlt. Ein leeres Rad ist etwas anderes als eins, das nicht lädt. */
  failed = signal<LoadFailure | null>(null);
  failedTitle = computed(() =>
    this.failed() === 'missing'
      ? $localize`Dieses Rad gibt es nicht.`
      : $localize`Das Rad ließ sich nicht laden.`,
  );
  setupDismissed = signal(false);

  // Offene Blätter
  editingBike = signal(false);
  addingSet = signal(false);
  addingAssembly = signal(false);
  openPart = signal<OpenPart | null>(null);
  switching = signal<BoardEntry | null>(null);
  linkingWheels = signal<BikeAssembly[] | null>(null);
  editingInterval = signal<MaintenanceInterval | null>(null);

  // KI-Zustandsbericht, erst auf Klick: die Generierung kostet einen AI-Call.
  report = signal<{ text: string; generatedAt: string } | null>(null);
  reportLoading = signal(false);

  /** `selectedBike` überlebt Seitenwechsel: das vorige Rad darf hier nicht aufblitzen. */
  bike = computed(() => {
    const bike = this.bikeService.selectedBike();
    return bike?.id === this.bikeId() ? bike : null;
  });

  private live = computed(() => {
    const garage = this.garage();
    return garage ? [...garage.assemblies, ...garage.parked_assemblies] : [];
  });

  needsSetup = computed(
    () =>
      !this.setupDismissed() &&
      this.garage() !== null &&
      this.live().length === 0 &&
      this.garage()!.ungrouped_slots.length === 0,
  );

  board = computed(() =>
    buildBoard(this.garage()?.assemblies ?? [], this.garage()?.parked_assemblies ?? []),
  );

  /** Was gerade am Rad läuft: "Am Rad: Sommer-Satz". */
  mountedSets = computed(() =>
    this.board()
      .rad.filter((entry) => entry.kind === 'wheelset')
      .map((entry) => entry.name),
  );

  /** Bereiche am Rad (Antrieb, Bremse, Cockpit ...). Laufradsätze stehen unter "Laufräder". */
  areas = computed(() =>
    (this.garage()?.assemblies ?? []).filter((assembly) => assembly.group_detail.kind === 'area'),
  );

  /** Der Fahrrhythmus, nur zum Sortieren: 4 Tage gegen 60 km. */
  kmPerDay = computed(() => kmPerDay(this.strava.activities(), this.bikeId()));

  /** Alles am Rad, Dringendstes zuerst. Die Prognose sucht auch darin. */
  allDue = computed(() => sortByUrgency(garageDue(this.garage()), this.kmPerDay()));

  /** Was wirklich Aufmerksamkeit braucht, Dringendstes zuerst. */
  due = computed(() => this.allDue().filter(needsAttention));

  criticalCount = computed(() => this.allDue().filter((i) => i.status === 'critical').length);
  warnCount = computed(() => this.allDue().filter((i) => i.status === 'warn').length);
  /**
   * Die Zahl am Reiter: Überfälliges, sonst bald Fälliges, nie die Summe. "3" neben dem Satz
   * "2 Dinge sind überfällig" sähe aus wie ein Fehler.
   */
  openCount = computed(() => this.criticalCount() || this.warnCount());

  /** Gute Einzelteile im Keller. */
  spares = computed(() => {
    const garage = this.garage();
    return garage ? spareParts(garage) : [];
  });

  /** Bereiche, die sich noch anlegen lassen. Laufräder haben ihren eigenen Weg. */
  canAddAssembly = computed(() =>
    (this.garage()?.available_groups ?? []).some((group) => group.kind === 'area'),
  );

  retired = computed(() => this.garage()?.retired_assemblies ?? []);
  retiredParts = computed(() => {
    const garage = this.garage();
    return garage ? retiredParts(garage) : [];
  });
  ungrouped = computed(() => this.garage()?.ungrouped_slots ?? []);

  /** Die Namen der gekoppelten Teile — die Sätze zeigen, was mitwechselt. */
  partLabels = computed(() => {
    const labels = new Map<number, string>();
    for (const assembly of this.live()) {
      for (const slot of assembly.slots) {
        for (const part of [
          ...(slot.mounted_component ? [slot.mounted_component] : []),
          ...slot.spare_components,
        ]) {
          labels.set(part.id, part.label);
        }
      }
    }
    return labels;
  });

  constructor() {
    pageTitle(() => this.bike()?.name, this.route.snapshot?.title);
    this.route.paramMap.pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe((params) => {
      const bikeId = Number(params.get('id'));
      this.bikeId.set(bikeId);
      this.garage.set(this.bikeService.knownAssemblies(bikeId));
      this.report.set(null);
      this.failed.set(null);
      this.reload();
    });
    // Angular füllt eine neue Seite erst im nächsten Takt. Beim Umschalten wäre der Kopf so lange leer.
    if (this.switched) {
      const app = inject(ApplicationRef);
      queueMicrotask(() => app.tick());
    }
    this.actions.undone$.pipe(takeUntilDestroyed()).subscribe(() => this.reload());
    // Ohne die Fahrten sortiert die Liste nach verbrauchtem Anteil weiter, es fehlt also nichts.
    if (this.strava.activities().length === 0) {
      this.strava.fetchActivities().subscribe({ error: () => undefined });
    }
  }

  private cameFromOtherSide(): boolean {
    const navigation = this.router.getCurrentNavigation();
    const from = navigation?.previousNavigation?.finalUrl?.toString();
    const to = navigation?.finalUrl?.toString();
    if (!from || !to) return false;
    return from === `${to}/werkstatt` || to === `${from}/werkstatt`;
  }

  reload() {
    const bikeId = this.bikeId();
    this.loading.set(true);
    forkJoin([
      this.bikeService.fetchBikeDetails(bikeId),
      this.bikeService.fetchAssemblies(bikeId),
    ]).subscribe({
      next: ([, garage]) => {
        if (bikeId !== this.bikeId()) return;
        this.garage.set(garage);
        this.failed.set(null);
        this.loading.set(false);
      },
      error: (err) => {
        if (bikeId !== this.bikeId()) return;
        this.loading.set(false);
        const reason = loadFailure(err);
        // Steht ein alter Stand noch da, nur sagen, dass er alt ist. Ein gelöschtes Rad geht ganz.
        if (this.garage() && reason !== 'missing') {
          this.notifications.show($localize`Der neue Stand ließ sich nicht laden.`, 'error');
        } else {
          this.garage.set(null);
          this.failed.set(reason);
        }
      },
    });
  }

  /** Nach jeder Aktion: Blätter zu, Zahlen neu. */
  afterChange() {
    this.openPart.set(null);
    this.switching.set(null);
    this.linkingWheels.set(null);
    this.editingInterval.set(null);
    this.addingAssembly.set(false);
    this.editingBike.set(false);
    this.report.set(null);
    this.reload();
  }

  openDue(item: DueItem, start: PartSheetStart = 'main') {
    if (item.component && item.slot) {
      this.openPart.set({
        component: item.component,
        slot: item.slot,
        assembly: item.assembly,
        start,
      });
    } else if (item.interval) {
      this.editingInterval.set(item.interval);
    }
  }

  markDone(interval: MaintenanceInterval) {
    this.actions.markDone(interval, () => this.reload());
  }

  openCellarPart({ component, slot, assembly }: CellarPart, start: PartSheetStart = 'main') {
    this.openPart.set({ component, slot, assembly, start });
  }

  /** Dieses Teil drauf; was dort saß, geht in den Keller. */
  mountPart(part: CellarPart) {
    const before = part.slot.mounted_component;
    this.bikeService.mountComponent(part.component.id).subscribe(() => {
      const old = before && before.label !== part.slot.display_name ? before.label : null;
      this.notifications.show(
        before
          ? $localize`${part.name}:name: getauscht. ${old ?? $localize`Das bisherige Teil`}:old: liegt jetzt im Keller.`
          : $localize`${part.name}:name: aufgezogen.`,
        'success',
      );
      this.reload();
    });
  }

  restorePart(part: CellarPart) {
    this.bikeService.restoreComponent(part.component.id).subscribe(() => {
      this.notifications.show(
        $localize`${part.name}:name: liegt wieder bei den Teilen im Keller.`,
        'success',
      );
      this.reload();
    });
  }

  openUngrouped(slot: ComponentSlot) {
    if (slot.mounted_component) {
      this.openPart.set({ component: slot.mounted_component, slot, assembly: null });
    }
  }

  restore(assembly: BikeAssembly) {
    this.bikeService.restoreAssembly(assembly.id).subscribe(() => {
      this.notifications.show(
        $localize`${assembly.display_name}:display_name: ist zurück.`,
        'success',
      );
      this.reload();
    });
  }

  onSetCreated(wheels: BikeAssembly[]) {
    this.addingSet.set(false);
    // Frisch geladen fragen, was mitwechselt: die neuen Laufräder stehen erst danach im Stand.
    this.bikeService.fetchAssemblies(this.bikeId()).subscribe({
      next: (garage) => {
        this.garage.set(garage);
        const ids = new Set(wheels.map((wheel) => wheel.id));
        const fresh = [...garage.assemblies, ...garage.parked_assemblies].filter((assembly) =>
          ids.has(assembly.id),
        );
        const hasPads = garage.assemblies.some((assembly) =>
          assembly.slots.some((slot) => slot.template_detail.follows_wheel),
        );
        if (hasPads && fresh.length > 0) this.linkingWheels.set(fresh);
      },
      error: () =>
        this.notifications.show($localize`Der neue Stand ließ sich nicht laden.`, 'error'),
    });
  }

  onSwitchWantsLinks(entry: BoardEntry) {
    this.switching.set(null);
    this.linkingWheels.set(entry.members);
  }

  onBikeDeleted() {
    this.editingBike.set(false);
    this.nav.goTo(this.nav.to.bikes());
  }

  loadReport(refresh = false) {
    this.reportLoading.set(true);
    this.bikeService.fetchConditionReport(this.bikeId(), refresh).subscribe({
      next: (res) => {
        this.report.set({ text: res.report, generatedAt: res.generated_at });
        this.reportLoading.set(false);
      },
      error: () => this.reportLoading.set(false),
    });
  }
}
