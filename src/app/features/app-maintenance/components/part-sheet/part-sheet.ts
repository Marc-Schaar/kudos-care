import { DayPipe } from '../../../../core/i18n/day-pipe';
import { MeasurePipe, UnitPipe } from '../../../../shared/units/measure-pipe';
import { formatNumber, fromField, percent } from '../../../../shared/units/units';
import { Component, computed, inject, input, OnInit, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Observable } from 'rxjs';
import { NotificationService } from '../../../../shared/services/notification-service/notification-service';
import {
  AssembliesResponse,
  BikeAssembly,
  BikeComponent,
  ComponentCheckPayload,
  ComponentSlot,
  LifeEstimate,
} from '../../models/maintenance.models';
import { WarnClassPipe } from '../../pipes/warn-class/warn-class-pipe';
import { WarnLabelPipe } from '../../pipes/warn-label/warn-label-pipe';
import { BikeService } from '../../services/bike-service/bike-service';
import { CareActions } from '../../services/care-actions/care-actions';
import {
  dayParam,
  liveAssemblies,
  moveTargets,
  needsFirstCheck,
  partDetail,
  partMileage,
  tachoKm,
  partRemaining,
  todayIso,
} from '../../shared/utils/utils';
import { BottomSheet } from '../../../../shared/components/bottom-sheet/bottom-sheet';
import { PartForm } from '../part-form/part-form';
import { WearMeter } from '../wear-meter/wear-meter';

/**
 * Beschriebene Stufen statt eines freien Prozentfelds: „60 %“ meint jeder anders, und aus den
 * Angaben lernt die Verschleiß-Rechnung.
 */
const CONDITION_STAGES = [
  { pct: 95, label: $localize`Wie neu` },
  { pct: 70, label: $localize`Leicht benutzt` },
  { pct: 40, label: $localize`Deutlich abgenutzt` },
  { pct: 15, label: $localize`Fast am Ende` },
  { pct: 0, label: $localize`Verschlissen` },
] as const;

const CHAIN_READINGS = [
  { value: 0, label: $localize`Unter 0,5 %` },
  { value: 0.5, label: percent(formatNumber(0.5, 2)) },
  { value: 0.75, label: percent(formatNumber(0.75, 2)) },
  { value: 1, label: $localize`1,0 % oder mehr` },
] as const;

type DayStep = 'mount' | 'unmount' | 'retire';
type View = 'main' | 'edit' | 'replace' | 'check' | 'move' | 'delete' | DayStep;

/**
 * Wo das Blatt aufgeht: beim Teil, gleich beim Prüfen ("Prüfen" auf der Tafel) oder beim Umziehen
 * ("Platz wählen" im Keller).
 */
export type PartSheetStart = 'main' | 'check' | 'move';

/** Schritte, die nur den Tag wissen müssen. */
const DAY_STEPS: Record<DayStep, { verb: string; date: string; text: string }> = {
  mount: {
    verb: $localize`Aufziehen`,
    date: $localize`Aufgezogen am`,
    text: $localize`Fahrten ab diesem Tag zählen für dieses Teil.`,
  },
  unmount: {
    verb: $localize`Abnehmen`,
    date: $localize`Abgenommen am`,
    text: $localize`Kommt in den Keller und behält seine Kilometer.`,
  },
  retire: {
    verb: $localize`Ausmustern`,
    date: $localize`Ausgemustert am`,
    text: $localize`Verschlissen oder verkauft. Der Verlauf bleibt.`,
  },
};

/**
 * Alles zu einem einzelnen Teil: wie es steht, wo es war, und was man damit tun kann.
 * Die Hauptaktion folgt dem Zustand (überfällig: ersetzen, bald fällig: prüfen, sonst keine),
 * Seltenes liegt unter "Mehr". Den Tag fragt der jeweilige Schritt. Nach jeder Aktion lädt die
 * Seite neu, deshalb schließt sich das Blatt dann.
 */
@Component({
  selector: 'app-part-sheet',
  imports: [
    DayPipe,
    BottomSheet,
    FormsModule,
    PartForm,
    WarnClassPipe,
    WarnLabelPipe,
    WearMeter,
    MeasurePipe,
    UnitPipe,
  ],
  templateUrl: './part-sheet.html',
  styleUrl: './part-sheet.css',
})
export class PartSheet implements OnInit {
  component = input.required<BikeComponent>();
  slot = input.required<ComponentSlot>();
  /** Die Baugruppe des Platzes. Null bei Alt-Plätzen ohne Baugruppe. */
  assembly = input<BikeAssembly | null>(null);
  garage = input.required<AssembliesResponse>();
  start = input<PartSheetStart>('main');

  closed = output<void>();
  changed = output<void>();

  private readonly bikeService = inject(BikeService);
  private readonly notifications = inject(NotificationService);
  private readonly careActions = inject(CareActions);

  readonly today = todayIso();
  view = signal<View>('main');
  busy = signal(false);
  actionDate = signal(this.today);

  // Prüfen
  readonly stages = CONDITION_STAGES;
  readonly chainReadings = CHAIN_READINGS;
  conditionPct = signal<number | null>(null);
  measureValue = signal<number | null>(null);
  snoozeKm = signal<number | null>(null);
  snoozeDays = signal<number | null>(null);
  checkNote = signal('');

  // Lebensdauer aus den eigenen Prüfungen
  lifeEstimate = signal<LifeEstimate | null>(null);

  // Umziehen
  moveSlotId = signal<number | null>(null);
  moveMount = signal(true);

  // KI-Texte, erst auf Klick geladen: die Generierung kostet einen AI-Call.
  instructions = signal<string | null>(null);
  instructionsLoading = signal(false);
  weatherText = signal<string | null>(null);
  weatherLoading = signal(false);

  /** Wie das Teil heißt: "Kette". Marke und Modell stehen in der Zeile darunter. */
  readonly name = computed(() => this.slot().display_name);

  title = computed(() => {
    const view = this.view();
    switch (view) {
      case 'replace':
        return $localize`${this.name()}:name: ersetzen`;
      case 'check':
        return $localize`${this.name()}:name: prüfen`;
      case 'edit':
        return $localize`${this.name()}:name: bearbeiten`;
      case 'move':
        return $localize`${this.name()}:name: umziehen`;
      case 'delete':
        return $localize`${this.name()}:name: löschen`;
      case 'main':
        return this.name();
      default:
        return `${this.name()} ${DAY_STEPS[view].verb.toLowerCase()}`;
    }
  });

  /** Der offene Schritt, der nur nach dem Tag fragt. */
  dayStep = computed(() => {
    const view = this.view();
    return view === 'mount' || view === 'unmount' || view === 'retire' ? DAY_STEPS[view] : null;
  });

  readonly daySteps = DAY_STEPS;

  /** "Shimano CN-HG701, montiert". Ohne Marke heißt das Teil wie sein Platz, das steht schon oben. */
  subtitle = computed(() => {
    const { label } = this.component();
    const status = this.statusLabel();
    return label && label !== this.name()
      ? `${label}, ${status}`
      : status.charAt(0).toUpperCase() + status.slice(1);
  });

  private statusLabel = computed(() => {
    switch (this.component().status) {
      case 'mounted':
        return this.assembly()?.is_active === false
          ? $localize`auf dem Laufrad im Keller`
          : $localize`montiert`;
      case 'spare':
        return $localize`im Keller`;
      case 'retired':
        return $localize`ausgemustert`;
    }
  });

  /** Sitzt das Teil auf einem ausgemusterten Laufrad, braucht es erst einen neuen Platz. */
  canMountHere = computed(() => !this.assembly()?.is_retired);

  targets = computed(() =>
    moveTargets(this.garage(), this.slot().template, this.slot().id).filter(
      ({ assembly }) => !assembly.is_retired,
    ),
  );

  /**
   * Die Zahl, nach der man handelt, von der Achse, die auch die Ampel bestimmt. Vorher standen hier
   * die Tacho-km gegen die Lebensdauer: „1.303 km von 2.000 km“ neben „Überfällig“.
   */
  headline = computed(() => {
    const component = this.component();
    return component.wear_basis
      ? { detail: partDetail(component), remaining: partRemaining(component) }
      : null;
  });

  /** Kam ohne km vom Vorbesitzer und ist seitdem nicht geprüft. */
  firstCheck = computed(() =>
    needsFirstCheck({ status: this.component().warn_status_overall, component: this.component() }),
  );
  readonly mileage = partMileage;

  sinceCheck = computed(() => !!this.component().wear_basis?.since_check);

  /** Was `headline` schon sagt, steht darunter nicht noch einmal. */
  showKm = computed(() => this.sinceCheck() || this.component().wear_basis?.unit !== 'km');
  showDays = computed(
    () =>
      this.component().wear_days != null &&
      (this.sinceCheck() || this.component().wear_basis?.unit !== 'days'),
  );

  /**
   * Tacho und Wetter hinter der Zahl oben. Der Aufschlag ist die Differenz der gerundeten Zahlen,
   * damit er sich mit den km daneben aufaddiert.
   */
  weatherShare = computed(() => {
    const component = this.component();
    const basis = component.wear_basis;
    const tacho = tachoKm(component);
    if (!basis || tacho === null) return null;
    return { tacho, extra: Math.round(basis.used) - Math.round(tacho) };
  });

  /** Der Aufschlag über das ganze Leben des Teils, auch vor der letzten Prüfung. */
  weatherExtra = computed(() => {
    const component = this.component();
    if (component.weather_wear_km == null) return 0;
    return Math.round(component.weather_wear_km - component.wear_km);
  });

  ngOnInit() {
    if (this.start() !== 'move') this.view.set(this.start());
    // Ohne passenden Platz bliebe die Auswahl leer; das Teil selbst sagt dann, was geht.
    else if (this.targets().length > 0) this.startMove();
    // Ohne Prüfung gibt es nichts zu schätzen; bei einem neuen Teil zählt die Vorgeschichte des
    // Platzes, deshalb hier nicht auf `last_check` schauen.
    if (this.component().status === 'retired') return;
    this.bikeService.fetchLifeEstimate(this.component().id).subscribe({
      next: (estimate) => this.lifeEstimate.set(estimate),
      error: () => undefined,
    });
  }

  adoptLife(km: number) {
    this.act(
      this.bikeService.updateComponent(this.component().id, { custom_warn_km: km }),
      $localize`Lebensdauer übernommen.`,
    );
  }

  private act(request: Observable<unknown>, message: string) {
    this.busy.set(true);
    request.subscribe({
      next: () => {
        this.busy.set(false);
        this.notifications.show(message, 'success');
        this.changed.emit();
      },
      error: () => this.busy.set(false),
    });
  }

  private on(): string | null {
    return dayParam(this.actionDate());
  }

  /** Wer mit "Prüfen" direkt im Schritt gelandet ist, will mit "Abbrechen" wieder hinaus. */
  cancelCheck() {
    if (this.start() === 'check') this.closed.emit();
    else this.view.set('main');
  }

  submitDay() {
    switch (this.view()) {
      case 'mount':
        return this.mount();
      case 'unmount':
        return this.unmount();
      case 'retire':
        return this.retire();
    }
  }

  private mount() {
    this.act(
      this.bikeService.mountComponent(this.component().id, this.on()),
      $localize`${this.name()}:name: aufgezogen.`,
    );
  }

  private unmount() {
    this.act(
      this.bikeService.unmountComponent(this.component().id, this.on()),
      $localize`${this.name()}:name: abgenommen.`,
    );
  }

  private retire() {
    this.act(
      this.bikeService.retireComponent(this.component().id, this.on()),
      $localize`${this.name()}:name: ausgemustert.`,
    );
  }

  restore() {
    this.act(
      this.bikeService.restoreComponent(this.component().id),
      $localize`${this.name()}:name: wiederhergestellt.`,
    );
  }

  delete() {
    this.act(
      this.bikeService.deleteComponent(this.component().id),
      $localize`${this.name()}:name: gelöscht.`,
    );
  }

  startMove() {
    this.moveSlotId.set(this.targets()[0]?.slot.id ?? null);
    this.view.set('move');
  }

  move() {
    const slotId = this.moveSlotId();
    if (slotId == null) return;
    this.act(
      this.bikeService.moveComponent(this.component().id, slotId, this.moveMount(), this.on()),
      $localize`${this.name()}:name: umgezogen.`,
    );
  }

  /** Der Zustand in der Form, in der er angegeben wurde. */
  private measured(): ComponentCheckPayload {
    const kind = this.slot().template_detail.measure_kind ?? 'estimate';
    if (kind === 'estimate') {
      const pct = this.conditionPct();
      return pct === null ? {} : { measure_kind: kind, condition_pct: pct };
    }
    const value = this.measureValue();
    return value === null ? {} : { measure_kind: kind, measure_value: value };
  }

  check() {
    this.act(
      this.bikeService.checkComponent(this.component().id, {
        ...this.measured(),
        snooze_km: fromField(this.snoozeKm()),
        snooze_days: this.snoozeDays(),
        note: this.checkNote().trim(),
      }),
      $localize`${this.name()}:name: geprüft.`,
    );
  }

  undoCheck() {
    this.act(this.bikeService.undoCheck(this.component().id), $localize`Prüfung zurückgenommen.`);
  }

  loadInstructions() {
    this.instructionsLoading.set(true);
    this.bikeService.fetchCheckInstructions(this.component().id).subscribe({
      next: (res) => {
        this.instructions.set(res.instructions);
        this.instructionsLoading.set(false);
      },
      error: () => this.instructionsLoading.set(false),
    });
  }

  loadWeatherText() {
    this.weatherLoading.set(true);
    this.bikeService.fetchWeatherExplanation(this.component().id).subscribe({
      next: (res) => {
        this.weatherText.set(res.explanation);
        this.weatherLoading.set(false);
      },
      error: () => this.weatherLoading.set(false),
    });
  }

  onReplaced(newId: number) {
    const oldId = this.component().id;
    this.careActions.announceReplaced({
      title: this.name(),
      newId,
      oldId,
      linkedAssemblyIds: liveAssemblies(this.garage())
        .filter((assembly) => assembly.linked_component_ids.includes(oldId))
        .map((assembly) => assembly.id),
    });
    this.changed.emit();
  }

  onEdited() {
    this.notifications.show($localize`Gespeichert.`, 'success');
    this.changed.emit();
  }
}
