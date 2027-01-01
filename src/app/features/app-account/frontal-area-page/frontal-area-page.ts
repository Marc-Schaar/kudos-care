import { UnitPipe } from '../../../shared/units/measure-pipe';
import { convert, figure, formatNumber, measure, toMetric } from '../../../shared/units/units';
import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icon } from '../../../shared/components/icon/icon';
import { NavigationService } from '../../../shared/services/navigation-service/navigation-service';
import { NotificationService } from '../../../shared/services/notification-service/notification-service';
import { effectivePositions } from '../../app-radcomputer/core/positions';
import { SettingsStore } from '../../app-radcomputer/core/settings-store';
import {
  DEFAULT_CDA,
  PositionGroup,
  Shot,
  compareAreas,
  parseNumber,
  wattsForChange,
} from './frontal-area';
import { FrontalAreaStore } from './frontal-area-store';
import { Measurement, PhotoMeasure } from './photo-measure';
import { SilhouetteOverlay } from './silhouette-overlay';

/** „Etwa 12 W weniger bei 40 km/h, ± 4 W.“ */
function wattSentence(result: { change: number; range: number }, kmh: number, cda: number): string {
  const watts = de(Math.abs(wattsForChange(result.change, kmh, cda)));
  const error = de(wattsForChange(result.range, kmh, cda));
  const speed = measure(kmh, 'speed');
  return result.change < 0
    ? $localize`Etwa ${watts}:watts: W weniger bei ${speed}:speed:, ± ${error}:error: W.`
    : $localize`Etwa ${watts}:watts: W mehr bei ${speed}:speed:, ± ${error}:error: W.`;
}

const de = (value: number, digits = 0): string => formatNumber(value, digits, digits);

/**
 * „In welcher Position ist meine Stirnfläche kleiner?“, aus Fotos von vorn. Ergänzt die
 * Aero-Auswertung: Fotos sagen auf der Rolle, welche Positionen sich lohnen, der Positionstest im
 * Radcomputer misst danach, ob die beste wirklich schneller ist.
 */
@Component({
  selector: 'app-frontal-area-page',
  imports: [Icon, PhotoMeasure, RouterLink, SilhouetteOverlay, UnitPipe],
  templateUrl: './frontal-area-page.html',
  styleUrls: ['../account.css', './frontal-area-page.css'],
})
export class FrontalAreaPage {
  protected readonly nav = inject(NavigationService);
  private readonly store = inject(FrontalAreaStore);
  private readonly settings = inject(SettingsStore);
  private readonly notifications = inject(NotificationService);

  protected readonly file = signal<File | null>(null);
  protected readonly speedText = signal(figure(40, 'speed'));
  private readonly speed = computed(() => {
    const shown = parseNumber(this.speedText(), convert(15, 'speed'), convert(80, 'speed'));
    return shown == null ? null : toMetric(shown, 'speed');
  });
  protected readonly cdaText = signal(de(DEFAULT_CDA, 2));

  /** Kleinste Fläche zuerst. */
  protected readonly groups = computed(() =>
    [...this.store.groups()].sort((a, b) => a.areaM2 - b.areaM2),
  );
  private readonly largest = computed(() => Math.max(...this.groups().map((g) => g.areaM2)));

  /** Sitzpositionen aus dem Konto und alles, was schon gemessen ist. */
  protected readonly names = computed(() => [
    ...new Set([
      ...this.store.groups().map((g) => g.name),
      ...effectivePositions(this.settings.value().aeroPositions).map((p) => p.name),
    ]),
  ]);

  /** Vorgabe: die zuerst gemessene Position gegen die zuletzt dazugekommene. */
  protected readonly baseName = linkedSignal<PositionGroup[], string>({
    source: this.store.groups,
    computation: (groups, previous) =>
      groups.some((g) => g.name === previous?.value) ? previous!.value : (groups[0]?.name ?? ''),
  });
  protected readonly otherName = linkedSignal<PositionGroup[], string>({
    source: this.store.groups,
    computation: (groups, previous) =>
      groups.length === previous?.source.length && groups.some((g) => g.name === previous.value)
        ? previous.value
        : (groups[groups.length - 1]?.name ?? ''),
  });

  protected readonly comparison = computed(() => {
    const groups = this.store.groups();
    const base = groups.find((g) => g.name === this.baseName());
    const other = groups.find((g) => g.name === this.otherName());
    if (!base || !other || base === other) return null;
    const result = compareAreas(base, other, this.store.noise());
    const speed = this.speed();
    const cda = parseNumber(this.cdaText(), 0.15, 0.7);
    const smaller = result.change < 0;
    return {
      ...result,
      smaller,
      percent: `${smaller ? '−' : '+'}${de(Math.abs(result.change) * 100, 1)}`,
      verdict: !result.clear
        ? $localize`Zu knapp: bis ${de(result.range * 100, 1)}:range: % kann der Unterschied vom Foto kommen.`
        : smaller
          ? $localize`Stirnfläche: ${other.name}:name: ist kleiner als ${base.name}:name2:.`
          : $localize`Stirnfläche: ${other.name}:name: ist größer als ${base.name}:name2:.`,
      watts: speed != null && cda != null ? wattSentence(result, speed, cda) : null,
      fewShots: base.shots.length < 3 || other.shots.length < 3,
      baseOutline: base.shots[base.shots.length - 1].outline,
      otherOutline: other.shots[other.shots.length - 1].outline,
    };
  });

  /** Wer auf einer Seite wählt, was auf der anderen steht, tauscht beide. */
  protected chooseBase(name: string): void {
    if (name === this.otherName()) this.otherName.set(this.baseName());
    this.baseName.set(name);
  }

  protected chooseOther(name: string): void {
    if (name === this.baseName()) this.baseName.set(this.otherName());
    this.otherName.set(name);
  }

  protected area(m2: number): string {
    return de(m2, 3);
  }

  protected share(group: PositionGroup): number {
    return (group.areaM2 / this.largest()) * 100;
  }

  protected pick(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.file.set(input.files?.[0] ?? null);
    // Sonst löst dasselbe Foto beim zweiten Mal kein `change` aus.
    input.value = '';
  }

  protected save(measurement: Measurement): void {
    const shot: Shot = { ...measurement, id: crypto.randomUUID(), takenAt: Date.now() };
    const kept = this.store.add(shot);
    this.file.set(null);
    if (kept) this.notifications.show($localize`Foto ausgemessen.`, 'success');
    else this.warnNotKept();
  }

  protected remove(shot: Shot): void {
    this.store.remove(shot.id);
    this.notifications.show($localize`Messung gelöscht.`, 'success', {
      label: $localize`Rückgängig`,
      run: () => {
        if (!this.store.add(shot)) this.warnNotKept();
      },
    });
  }

  private warnNotKept(): void {
    this.notifications.show(
      $localize`Der Browser konnte die Messung nicht speichern. Sie gilt bis zum Neuladen.`,
      'error',
    );
  }

  protected valueOf(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }
}
