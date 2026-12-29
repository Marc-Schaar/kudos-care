import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NavigationService } from '../../../shared/services/navigation-service/navigation-service';
import { Icon } from '../../../shared/components/icon/icon';
import { PasswordReveal } from '../../../shared/components/password-reveal/password-reveal';
import { parseWeight } from '../../../shared/utils/parse-weight';
import { NotificationService } from '../../../shared/services/notification-service/notification-service';
import {
  StravaService,
  UserSettingsPatch,
} from '../../../shared/services/strava-service/strava-service';
import { ConfirmAction } from '../../../shared/components/confirm-action/confirm-action';

type ConsentKey =
  | 'weather_consent'
  | 'route_weather_consent'
  | 'ai_consent'
  | 'calibration_consent';
type Flag = ConsentKey | 'email_notifications_enabled' | 'auto_upload_to_strava';

/**
 * Konto: Anmeldung (Adresse, Passwort), Strava-Verbindung, Einwilligungen, Benachrichtigungen.
 *
 * War bis zum Umbau auf Konten ohne Strava ein Dropdown im Benutzermenü. Mit Anmeldung,
 * Passwort und Strava-Verbindung passte es dort nicht mehr hinein, und das Trennen von
 * Strava braucht eine Rückfrage mit Zahlen, die in einem Menü keinen Platz hat.
 */
@Component({
  selector: 'app-account-page',
  imports: [ConfirmAction, FormsModule, Icon, PasswordReveal, RouterLink],
  templateUrl: './account-page.html',
  styleUrl: './account-page.css',
})
export class AccountPage {
  private readonly kudos = inject(StravaService);
  private readonly notifications = inject(NotificationService);
  readonly nav = inject(NavigationService);

  readonly user = this.kudos.user;
  readonly saving = signal(false);

  // ── Adresse ────────────────────────────────────────────────────────────────
  readonly editingEmail = signal(false);
  emailDraft = '';

  /** Die eingetragene Adresse ist noch nicht die, mit der man sich anmeldet. */
  readonly needsVerification = computed(() => {
    const u = this.user();
    return !!u?.email && !u.email_verified;
  });

  startEditingEmail() {
    this.emailDraft = this.user()?.email ?? '';
    this.editingEmail.set(true);
  }

  saveEmail() {
    const email = this.emailDraft.trim();
    if (!email) {
      this.notifications.show('Bitte eine E-Mail-Adresse eingeben.', 'error');
      return;
    }
    this.patch({ email }, () => {
      this.editingEmail.set(false);
      this.notifications.show(
        this.user()?.email_verified
          ? 'E-Mail-Adresse gespeichert.'
          : 'Gespeichert. Wir haben dir einen Link zum Bestätigen geschickt.',
        'success',
      );
    });
  }

  resendVerification() {
    this.saving.set(true);
    this.kudos.resendVerification().subscribe({
      next: () => {
        this.saving.set(false);
        this.notifications.show('Link zum Bestätigen ist unterwegs.', 'success');
      },
      error: () => this.saving.set(false),
    });
  }

  // ── Passwort ───────────────────────────────────────────────────────────────
  readonly editingPassword = signal(false);
  readonly passwordError = signal<string | null>(null);
  password = '';
  currentPassword = '';

  savePassword() {
    if (!this.password) {
      this.passwordError.set('Bitte ein Passwort eingeben.');
      return;
    }
    this.saving.set(true);
    this.passwordError.set(null);
    this.kudos.setPassword(this.password, this.currentPassword).subscribe({
      next: () => {
        this.saving.set(false);
        this.editingPassword.set(false);
        this.password = '';
        this.currentPassword = '';
        this.notifications.show('Passwort gespeichert.', 'success');
      },
      error: (err) => {
        this.saving.set(false);
        this.passwordError.set(
          err?.error?.error ?? 'Das Passwort konnte nicht gespeichert werden.',
        );
      },
    });
  }

  // ── Strava ─────────────────────────────────────────────────────────────────
  readonly confirmingDisconnect = signal(false);
  readonly stravaRides = signal<number | null>(null);
  readonly disconnecting = signal(false);

  connectStrava() {
    window.location.href = this.kudos.stravaAuthorizeUrl('account');
  }

  sync() {
    this.kudos.triggerSync().subscribe();
  }

  requestDisconnect() {
    this.confirmingDisconnect.set(true);
    this.stravaRides.set(null);
    this.kudos.stravaRideCount().subscribe((count) => this.stravaRides.set(count));
  }

  disconnect() {
    this.disconnecting.set(true);
    this.kudos.disconnectStrava().subscribe({
      next: (res) => {
        this.disconnecting.set(false);
        this.confirmingDisconnect.set(false);
        this.kudos.fetchActivities().subscribe({ error: () => undefined });
        this.notifications.show(
          `Strava getrennt. ${res.deleted_rides} Fahrten von Strava gelöscht, der Verschleiß bleibt.`,
          'success',
        );
      },
      error: () => this.disconnecting.set(false),
    });
  }

  // ── Gewicht (Aero-Auswertung) ──────────────────────────────────────────────
  readonly editingWeight = signal(false);
  weightDraft = '';

  weightText(kg: number): string {
    return kg.toLocaleString('de-DE', { maximumFractionDigits: 1 });
  }

  startEditingWeight() {
    const kg = this.user()?.rider_weight_kg;
    this.weightDraft = kg != null ? this.weightText(kg) : '';
    this.editingWeight.set(true);
  }

  saveWeight() {
    const kg = parseWeight(this.weightDraft, 30, 250);
    if (kg === undefined || kg === null) {
      this.notifications.show('Bitte eine Zahl zwischen 30 und 250 kg.', 'error');
      return;
    }
    this.patch({ rider_weight_kg: kg }, () => {
      this.editingWeight.set(false);
      this.notifications.show('Gewicht gespeichert.', 'success');
    });
  }

  clearWeight() {
    this.patch({ rider_weight_kg: null }, () =>
      this.notifications.show('Gewicht gelöscht.', 'info'),
    );
  }

  // ── Schalter ───────────────────────────────────────────────────────────────
  toggle(key: Flag) {
    const enabled = !this.user()?.[key];
    this.patch({ [key]: enabled } as UserSettingsPatch, () =>
      this.notifications.show(enabled ? 'Eingeschaltet.' : 'Ausgeschaltet.', 'info'),
    );
  }

  private patch(patch: UserSettingsPatch, done: () => void) {
    this.saving.set(true);
    this.kudos.updateSettings(patch).subscribe({
      next: () => {
        this.saving.set(false);
        done();
      },
      error: () => {
        this.saving.set(false);
        this.notifications.show('Einstellung konnte nicht gespeichert werden.', 'error');
      },
    });
  }

  // ── Abmelden / Konto löschen ───────────────────────────────────────────────
  /**
   * Zwei Schritte statt eines Dialogs: der erste Klick blendet die Warnung mit dem
   * endgültigen Knopf ein. Löschen entfernt Fahrten, Räder und die ganze Verschleiß-Historie.
   */
  readonly deleting = signal(false);

  logout() {
    this.kudos.logout();
  }

  /** Datenexport (Art. 20 DSGVO): die Datei kommt vom Backend, hier wird sie nur gespeichert. */
  readonly exporting = signal(false);

  exportData() {
    this.exporting.set(true);
    this.kudos.exportData().subscribe({
      next: (blob) => {
        this.exporting.set(false);
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `kudos-care-export-${new Date().toISOString().slice(0, 10)}.json`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
      error: () => this.exporting.set(false),
    });
  }

  deleteAccount() {
    this.deleting.set(true);
    this.kudos.deleteAccount().subscribe({
      next: () => {
        this.deleting.set(false);
        this.notifications.show('Konto und alle Daten gelöscht.', 'success');
        // Die Session ist serverseitig weg — den lokalen Zustand mitnehmen.
        this.kudos.logout();
      },
      error: (err) => {
        this.deleting.set(false);
        this.notifications.show(err?.error?.error ?? 'Löschen fehlgeschlagen.', 'error');
      },
    });
  }
}
