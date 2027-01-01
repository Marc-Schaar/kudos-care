import { Component, inject, OnDestroy, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Workshop } from '../../../../shared/components/workshop/workshop';
import { NavigationService } from '../../../../shared/services/navigation-service/navigation-service';
import { StravaService } from '../../../../shared/services/strava-service/strava-service';
import { SmoothHeight } from '../../directives/smooth-height/smooth-height';

/** Wie auf der Login-Seite: nicht schneller nachschicken, als das Limit im Backend erlaubt. */
const RESEND_COOLDOWN_S = 60;

/**
 * Passwort vergessen: Link anfordern, der anmeldet und direkt zum neuen Passwort führt
 * (`/app/login/link`, Zweck `reset`).
 *
 * Eine eigene Seite statt eines Knopfs auf dem Login, der sofort verschickte: dort ging
 * der Link ohne Rückfrage an das, was gerade im Adressfeld stand. Die Antwort ist für
 * jede Adresse dieselbe, die Seite verrät also nicht, ob es dazu ein Konto gibt.
 */
@Component({
  selector: 'app-forgot-password',
  imports: [FormsModule, RouterLink, Workshop, SmoothHeight],
  templateUrl: './forgot-password.html',
  styleUrl: '../login/login.css',
})
export class ForgotPassword implements OnDestroy {
  readonly nav = inject(NavigationService);
  private readonly stravaService = inject(StravaService);

  readonly sent = signal(false);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly cooldown = signal(0);

  /** Vom Login mitgebracht (Router-State), damit niemand die Adresse zweimal tippt. */
  email: string =
    inject(Router).currentNavigation()?.extras.state?.['email'] ?? history.state?.email ?? '';
  private timer: ReturnType<typeof setInterval> | null = null;

  send() {
    const email = this.email.trim();
    if (!email) {
      this.error.set('Bitte gib deine E-Mail-Adresse ein.');
      return;
    }
    if (this.cooldown() > 0) return;
    this.busy.set(true);
    this.error.set(null);
    this.stravaService.requestEmailLink(email, 'reset').subscribe({
      next: () => {
        this.busy.set(false);
        this.sent.set(true);
        this.startCooldown();
      },
      error: (err) => {
        this.busy.set(false);
        this.error.set(
          err?.status === 429
            ? $localize`Zu viele Versuche. Bitte warte kurz.`
            : (err?.error?.error ?? $localize`Der Link konnte nicht verschickt werden.`),
        );
      },
    });
  }

  otherAddress() {
    this.sent.set(false);
    this.error.set(null);
  }

  ngOnDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private startCooldown() {
    this.cooldown.set(RESEND_COOLDOWN_S);
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => {
      this.cooldown.update((s) => Math.max(0, s - 1));
      if (this.cooldown() === 0 && this.timer) {
        clearInterval(this.timer);
        this.timer = null;
      }
    }, 1000);
  }
}
