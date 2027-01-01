import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RegionSettings } from '../../../core/i18n/region-settings';
import { ConfirmAction } from '../../../shared/components/confirm-action/confirm-action';
import { Icon } from '../../../shared/components/icon/icon';
import { PasswordReveal } from '../../../shared/components/password-reveal/password-reveal';
import { NotificationService } from '../../../shared/services/notification-service/notification-service';
import { DeviceNotices } from '../../../shared/services/device-notices/device-notices';
import { StravaService } from '../../../shared/services/strava-service/strava-service';
import { AccountSettings } from '../account-settings';
import { SettingSwitch } from '../components/setting-switch/setting-switch';

/**
 * Konto: Anmeldung (Adresse, Passwort), Nachrichten, Sprache und Einheiten, Konto löschen. Abgemeldet wird im Benutzermenü.
 *
 * Die übrigen Einstellungen liegen auf eigenen Seiten darunter (Fahrer, Radcomputer, Strava,
 * Daten). Auf einer Seite standen sieben Themen untereinander, und jeder Link „im Konto“ landete
 * oben bei der Adresse.
 */
@Component({
  selector: 'app-account-page',
  imports: [ConfirmAction, FormsModule, Icon, PasswordReveal, SettingSwitch],
  templateUrl: './account-page.html',
  styleUrl: '../account.css',
})
export class AccountPage {
  private readonly kudos = inject(StravaService);
  private readonly notifications = inject(NotificationService);
  readonly settings = inject(AccountSettings);
  readonly region = inject(RegionSettings);
  readonly notices = inject(DeviceNotices);

  readonly user = this.kudos.user;
  /** Bestätigungslink oder Passwort unterwegs. */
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
      this.notifications.show($localize`Bitte eine E-Mail-Adresse eingeben.`, 'error');
      return;
    }
    this.settings.patch({ email }, () => {
      this.editingEmail.set(false);
      this.notifications.show(
        this.user()?.email_verified
          ? $localize`E-Mail-Adresse gespeichert.`
          : $localize`Gespeichert. Wir haben dir einen Link zum Bestätigen geschickt.`,
        'success',
      );
    });
  }

  resendVerification() {
    this.saving.set(true);
    this.kudos.resendVerification().subscribe({
      next: () => {
        this.saving.set(false);
        this.notifications.show($localize`Link zum Bestätigen ist unterwegs.`, 'success');
      },
      error: () => this.saving.set(false),
    });
  }

  // ── Nachrichten ────────────────────────────────────────────────────────────
  async toggleNotices() {
    if (this.notices.status() === 'on') {
      await this.notices.disable();
    } else if (!(await this.notices.enable()) && this.notices.status() === 'off') {
      this.notifications.show(
        $localize`Das hat nicht geklappt. Versuch es später noch mal.`,
        'error',
      );
    }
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
        this.notifications.show($localize`Passwort gespeichert.`, 'success');
      },
      error: (err) => {
        this.saving.set(false);
        this.passwordError.set(
          err?.error?.error ?? $localize`Das Passwort konnte nicht gespeichert werden.`,
        );
      },
    });
  }

  // ── Konto löschen ──────────────────────────────────────────────────────────
  readonly deleting = signal(false);

  deleteAccount() {
    this.deleting.set(true);
    this.kudos.deleteAccount().subscribe({
      next: () => {
        this.deleting.set(false);
        this.notifications.show($localize`Konto und alle Daten gelöscht.`, 'success');
        void this.notices.forget();
        // Die Session ist serverseitig weg — den lokalen Zustand mitnehmen.
        this.kudos.logout();
      },
      error: (err) => {
        this.deleting.set(false);
        this.notifications.show(err?.error?.error ?? $localize`Löschen fehlgeschlagen.`, 'error');
      },
    });
  }
}
