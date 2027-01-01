import { MeasurePipe, UnitPipe } from '../../../shared/units/measure-pipe';
import { figure, measure } from '../../../shared/units/units';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Icon } from '../../../shared/components/icon/icon';
import { NavigationService } from '../../../shared/services/navigation-service/navigation-service';
import { NotificationService } from '../../../shared/services/notification-service/notification-service';
import { StravaService } from '../../../shared/services/strava-service/strava-service';
import { parseWeight } from '../../../shared/utils/parse-weight';
import { clamp } from '../../app-radcomputer/core/format';
import { AeroPosition, AeroPositionKey } from '../../app-radcomputer/core/models';
import {
  effectivePositions,
  POSITION_KEYS,
  POSITION_NAMES,
} from '../../app-radcomputer/core/positions';
import { SettingsStore } from '../../app-radcomputer/core/settings-store';
import { AccountSettings } from '../account-settings';

/**
 * Was zum Fahrer gehört und nicht zu einem Rad: Gewicht, FTP, Sitzpositionen.
 *
 * Die FTP steht als einziger Wert auch im Radcomputer: beim Training senkt man sie unterwegs, auch
 * ohne Netz. Beide lesen denselben `SettingsStore`.
 */
@Component({
  selector: 'app-rider-page',
  imports: [FormsModule, Icon, RouterLink, MeasurePipe, UnitPipe],
  templateUrl: './rider-page.html',
  styleUrls: ['../account.css', './rider-page.css'],
})
export class RiderPage {
  private readonly kudos = inject(StravaService);
  private readonly notifications = inject(NotificationService);
  readonly nav = inject(NavigationService);
  readonly settings = inject(AccountSettings);
  readonly radcomputer = inject(SettingsStore);

  readonly user = this.kudos.user;

  constructor() {
    void this.radcomputer.refresh();
  }

  // ── Gewicht (Aero-Auswertung) ──────────────────────────────────────────────
  readonly editingWeight = signal(false);
  weightDraft = '';

  weightText(kg: number): string {
    return figure(kg, 'weight', 1);
  }

  startEditingWeight() {
    const kg = this.user()?.rider_weight_kg;
    this.weightDraft = kg != null ? this.weightText(kg) : '';
    this.editingWeight.set(true);
  }

  saveWeight() {
    const kg = parseWeight(this.weightDraft, 30, 250);
    if (kg === undefined || kg === null) {
      this.notifications.show(
        $localize`Bitte eine Zahl zwischen ${figure(30, 'weight')}:x: und ${measure(250, 'weight')}:x2:.`,
        'error',
      );
      return;
    }
    this.settings.patch({ rider_weight_kg: kg }, () => {
      this.editingWeight.set(false);
      this.notifications.show($localize`Gewicht gespeichert.`, 'success');
    });
  }

  clearWeight() {
    this.settings.patch({ rider_weight_kg: null }, () =>
      this.notifications.show($localize`Gewicht gelöscht.`, 'info'),
    );
  }

  // ── FTP ────────────────────────────────────────────────────────────────────
  readonly ftpRange = { min: 50, max: 600 };

  setFtp(event: Event) {
    const input = event.target as HTMLInputElement;
    const watts = Math.round(input.valueAsNumber);
    if (Number.isFinite(watts)) {
      this.radcomputer.patch({ ftp: clamp(watts, this.ftpRange.min, this.ftpRange.max) });
    }
    input.value = String(this.radcomputer.ftp());
  }

  // ── Sitzpositionen ─────────────────────────────────────────────────────────
  private readonly used = computed(() =>
    effectivePositions(this.radcomputer.value().aeroPositions),
  );

  /** Alle vier Vorgaben, die verwendeten mit ihrem Namen. Die Grundposition ist die erste. */
  readonly positions = computed(() => {
    const used = this.used();
    return POSITION_KEYS.map((key) => {
      const own = used.find((p) => p.key === key);
      return {
        key,
        preset: POSITION_NAMES[key],
        enabled: own != null,
        name: own?.name ?? POSITION_NAMES[key],
        base: used[0].key === key,
      };
    });
  });

  togglePosition(key: AeroPositionKey) {
    const used = this.used();
    this.writePositions(
      used.some((p) => p.key === key)
        ? used.filter((p) => p.key !== key)
        : [...used, { key, name: POSITION_NAMES[key] }],
    );
  }

  renamePosition(key: AeroPositionKey, event: Event) {
    const input = event.target as HTMLInputElement;
    const name = input.value.trim().slice(0, 20) || POSITION_NAMES[key];
    input.value = name;
    this.writePositions(this.used().map((p) => (p.key === key ? { ...p, name } : p)));
  }

  /** Die Grundposition steht in der Liste vorn, das Backend liest sie genauso. */
  setBase(key: AeroPositionKey) {
    const used = this.used();
    this.writePositions([
      ...used.filter((p) => p.key === key),
      ...used.filter((p) => p.key !== key),
    ]);
  }

  private writePositions(aeroPositions: AeroPosition[]) {
    this.radcomputer.patch({ aeroPositions });
  }
}
