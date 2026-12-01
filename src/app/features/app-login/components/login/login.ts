import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { environment } from '../../../../../environments/environment';
import { StravaService } from '../../../../shared/services/strava-service/strava-service';
import { NavigationService } from '../../../../shared/services/navigation-service/navigation-service';
import { Icon } from '../../../../shared/components/icon/icon';
import { PasswordReveal } from '../../../../shared/components/password-reveal/password-reveal';

export const WEATHER_CONSENT_STATE = 'weather_consent';

/** So lange wartet „Erneut schicken“, damit niemand das Postfach (und das Limit) zuschüttet. */
const RESEND_COOLDOWN_S = 60;

type Mode = 'link' | 'password' | 'sent';

/**
 * Anmelden: per Passwort, per Link (zugleich Registrierung) oder mit Strava.
 *
 * Das Passwortformular steht vorn, die beiden anderen Wege darunter als gleichrangige Knöpfe.
 * Der Link legt bei einer unbekannten Adresse ein Konto an; ob es zur Adresse schon eins
 * gibt, verrät das Formular nicht, das Backend antwortet in beiden Fällen gleich.
 * „Passwort vergessen“ hat eine eigene Seite (`ForgotPassword`).
 */
@Component({
  selector: 'app-login',
  imports: [RouterLink, FormsModule, Icon, PasswordReveal],
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class Login implements OnInit {
  readonly nav = inject(NavigationService);
  private readonly stravaService = inject(StravaService);

  checking = signal(true);
  mode = signal<Mode>('password');
  busy = signal(false);
  error = signal<string | null>(null);
  /** Nach „Passwort vergessen“: der Link erlaubt danach ein neues Passwort ohne das alte. */
  sentForReset = signal(false);
  cooldown = signal(0);
  /** Bewusst nicht vorausgewählt: eine Einwilligung muss eine aktive Handlung sein. */
  weatherConsent = signal(false);
  devLoginEnabled = environment.devLoginEnabled;

  email = '';
  password = '';
  private cooldownTimer: ReturnType<typeof setInterval> | null = null;

  ngOnInit() {
    this.stravaService.fetchUser().subscribe({
      next: () => this.nav.goToAfterLogin(),
      error: () => this.checking.set(false),
    });
  }

  setMode(mode: Mode) {
    this.error.set(null);
    this.mode.set(mode);
  }

  /** Die eingetippte Adresse geht mit, damit niemand sie zweimal schreibt. */
  forgotPassword() {
    this.nav.goTo(this.nav.to.forgotPassword(), { state: { email: this.email.trim() } });
  }

  sendLink(purpose: 'login' | 'reset' = 'login') {
    const email = this.email.trim();
    if (!email) {
      this.error.set('Bitte gib deine E-Mail-Adresse ein.');
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.stravaService.requestEmailLink(email, purpose, this.weatherConsent()).subscribe({
      next: () => {
        this.busy.set(false);
        this.sentForReset.set(purpose === 'reset');
        this.mode.set('sent');
        this.startCooldown();
      },
      error: (err) => {
        this.busy.set(false);
        this.error.set(
          err?.status === 429
            ? 'Zu viele Versuche. Bitte warte kurz.'
            : (err?.error?.error ?? 'Der Link konnte nicht verschickt werden.'),
        );
      },
    });
  }

  resend() {
    if (this.cooldown() > 0) return;
    this.sendLink(this.sentForReset() ? 'reset' : 'login');
  }

  loginWithPassword() {
    const email = this.email.trim();
    if (!email || !this.password) {
      this.error.set('Bitte Adresse und Passwort eingeben.');
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.stravaService.passwordLogin(email, this.password).subscribe({
      next: () => {
        this.busy.set(false);
        this.nav.goToAfterLogin();
      },
      error: (err) => {
        this.busy.set(false);
        this.password = '';
        this.error.set(
          err?.status === 429
            ? 'Zu viele Versuche. Bitte warte eine Minute.'
            : (err?.error?.error ?? 'Anmeldung fehlgeschlagen.'),
        );
      },
    });
  }

  connectWithStrava() {
    window.location.href = this.stravaService.stravaAuthorizeUrl(
      this.weatherConsent() ? WEATHER_CONSENT_STATE : undefined,
    );
  }

  devLogin() {
    this.stravaService.devLogin().subscribe({
      next: () => this.nav.goToAfterLogin(),
      error: (err) => console.error('Dev-Login fehlgeschlagen', err),
    });
  }

  private startCooldown() {
    this.cooldown.set(RESEND_COOLDOWN_S);
    if (this.cooldownTimer) clearInterval(this.cooldownTimer);
    this.cooldownTimer = setInterval(() => {
      this.cooldown.update((s) => Math.max(0, s - 1));
      if (this.cooldown() === 0 && this.cooldownTimer) {
        clearInterval(this.cooldownTimer);
        this.cooldownTimer = null;
      }
    }, 1000);
  }
}
