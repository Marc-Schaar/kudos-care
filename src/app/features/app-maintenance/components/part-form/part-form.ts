import { UnitPipe } from '../../../../shared/units/measure-pipe';
import { fromField, toField } from '../../../../shared/units/units';
import { Component, computed, inject, input, OnInit, output, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { catchError, map, Observable, of, switchMap } from 'rxjs';
import {
  BikeComponent,
  ComponentSlot,
  CreateComponentPayload,
} from '../../models/maintenance.models';
import { BikeService } from '../../services/bike-service/bike-service';
import { dayParam, todayIso } from '../../shared/utils/utils';

/**
 * Teil anlegen oder bearbeiten — dasselbe Formular an beiden Stellen. Liegt ohne eigenes
 * Blatt vor, weil es einmal für sich steht (neuer Reifen) und einmal im Teile-Blatt.
 * Mit `replaces` kommt das neue Teil an die Stelle eines montierten.
 */
@Component({
  selector: 'app-part-form',
  imports: [FormsModule, NgTemplateOutlet, UnitPipe],
  templateUrl: './part-form.html',
})
export class PartForm implements OnInit {
  slot = input.required<ComponentSlot>();
  /** Gesetzt = bearbeiten, null = neu anlegen. */
  component = input<BikeComponent | null>(null);
  /** Neu anlegen: gleich aufziehen oder in den Keller? */
  defaultMount = input(true);
  /** Neu anlegen anstelle dieses Teils: es geht runter, das neue sofort drauf. */
  replaces = input<BikeComponent | null>(null);

  saved = output<void>();
  /** Ersetzt. Mit der Id des neuen Teils lässt es sich zurücknehmen. */
  replaced = output<{ newId: number }>();
  cancelled = output<void>();

  private readonly bikeService = inject(BikeService);

  readonly today = todayIso();
  brand = signal('');
  modelName = signal('');
  notes = signal('');
  mount = signal(true);
  retireOld = signal(true);
  installedAt = signal<string>(this.today);
  protected readonly toField = toField;
  priorKm = signal<number | null>(null);
  customWarnKm = signal<number | null>(null);
  customWarnDays = signal<number | null>(null);
  saving = signal(false);

  isEdit = computed(() => this.component() !== null);
  /** Wer noch nie drauf war, hat kein Einbaudatum, das man korrigieren könnte. */
  showDate = computed(() => {
    const component = this.component();
    return component ? component.installed_at !== null : this.mount();
  });

  ngOnInit() {
    const component = this.component();
    this.mount.set(this.replaces() ? true : this.defaultMount());
    const old = this.replaces();
    if (old) {
      // Meist kommt dasselbe Teil wieder drauf; ändern geht schneller als neu tippen.
      this.brand.set(old.brand);
      this.modelName.set(old.model_name);
      this.customWarnKm.set(toField(old.custom_warn_km));
      this.customWarnDays.set(old.custom_warn_days);
    }
    if (component) {
      this.brand.set(component.brand);
      this.modelName.set(component.model_name);
      this.notes.set(component.notes);
      this.installedAt.set(component.installed_at ?? this.today);
      this.priorKm.set(toField(component.prior_km));
      this.customWarnKm.set(toField(component.custom_warn_km));
      this.customWarnDays.set(component.custom_warn_days);
    }
  }

  save() {
    this.saving.set(true);
    const common = {
      brand: this.brand().trim(),
      model_name: this.modelName().trim(),
      notes: this.notes().trim(),
      prior_km: fromField(this.priorKm()),
      custom_warn_km: fromField(this.customWarnKm()),
      custom_warn_days: this.customWarnDays(),
    };
    const component = this.component();
    const old = this.replaces();
    if (!component && old) {
      this.finishReplacing(this.add(common), old);
      return;
    }
    const request = component
      ? this.bikeService.updateComponent(component.id, {
          ...common,
          ...(component.installed_at ? { installed_at: this.installedAt() } : {}),
        })
      : this.add(common);
    request.subscribe({
      next: () => {
        this.saving.set(false);
        this.saved.emit();
      },
      error: () => this.saving.set(false),
    });
  }

  private add(fields: Omit<CreateComponentPayload, 'mount'>) {
    return this.bikeService.addComponent(this.slot().id, {
      ...fields,
      mount: this.mount(),
      ...(this.mount() && dayParam(this.installedAt()) ? { installed_at: this.installedAt() } : {}),
    });
  }

  /**
   * Erst das neue Teil drauf (das legt das alte in den Keller), dann das alte ausmustern: scheitert
   * der erste Schritt, sitzt das alte noch. Scheitert nur der zweite, liegt es im Keller; den
   * Fehler hat der Dienst dann schon gemeldet.
   */
  private finishReplacing(added: Observable<BikeComponent>, old: BikeComponent) {
    added
      .pipe(
        switchMap(({ id }) =>
          this.retireOld()
            ? this.bikeService.retireComponent(old.id, dayParam(this.installedAt())).pipe(
                map(() => id),
                catchError(() => of(id)),
              )
            : of(id),
        ),
      )
      .subscribe({
        next: (newId) => {
          this.saving.set(false);
          this.replaced.emit({ newId });
        },
        error: () => this.saving.set(false),
      });
  }
}
