import { Component, inject, OnInit, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Workshop } from '../../../../shared/components/workshop/workshop';
import { CameraPan } from '../../../../shared/services/camera-pan/camera-pan';
import {
  NavigationService,
  RouteCommands,
} from '../../../../shared/services/navigation-service/navigation-service';
import { NotificationService } from '../../../../shared/services/notification-service/notification-service';
import { StravaService } from '../../../../shared/services/strava-service/strava-service';
import { Skeleton } from '../../../../shared/components/skeleton/skeleton';
import { Icon } from '../../../../shared/components/icon/icon';
import { PasswordReveal } from '../../../../shared/components/password-reveal/password-reveal';
import { SmoothHeight } from '../../directives/smooth-height/smooth-height';

type Stage = 'checking' | 'welcome' | 'reset' | 'error';

/**
 * Hier landet der Link aus der Mail (`/app/login/link?token=…`).
 *
 * Der Token ist nur einmal gültig, deshalb wird er sofort eingelöst und aus der Adresszeile
 * entfernt. Danach je nach Zweck: ein neues Konto bekommt die Begrüßung mit optionalem
 * Passwort, „Passwort vergessen“ direkt das Passwortfeld, ein normaler Login geht weiter.
 */
@Component({
  selector: 'app-login-link',
  imports: [
    FormsModule,
    NgTemplateOutlet,
    RouterLink,
    Skeleton,
    Icon,
    PasswordReveal,
    Workshop,
    SmoothHeight,
  ],
  templateUrl: './login-link.html',
  styleUrls: ['../login/login.css', './login-link.css'],
})
export class LoginLink implements OnInit {
  readonly nav = inject(NavigationService);
  private readonly route = inject(ActivatedRoute);
  private readonly stravaService = inject(StravaService);
  private readonly notifications = inject(NotificationService);
  private readonly pan = inject(CameraPan);

  stage = signal<Stage>('checking');
  errorMessage = signal('');
  busy = signal(false);
  passwordError = signal<string | null>(null);
  password = '';

  ngOnInit() {
    const token = this.route.snapshot.queryParamMap.get('token');
    // Aus der Adresszeile nehmen: der Token ist ein Schlüssel und gehört nicht in den Verlauf.
    history.replaceState(null, '', location.pathname);
    if (!token) {
      this.fail($localize`Dem Link fehlt ein Teil. Öffne ihn bitte direkt aus der Mail.`);
      return;
    }
    this.stravaService.confirmEmailLink(token).subscribe({
      next: (res) => {
        if (res.purpose === 'reset') {
          this.stage.set('reset');
        } else if (res.new_account) {
          this.stage.set('welcome');
        } else if (res.purpose === 'verify') {
          this.notifications.show($localize`Adresse bestätigt.`, 'success');
          this.nav.goTo(this.nav.to.account());
        } else {
          this.enter();
        }
      },
      error: (err) => {
        const code = err?.error?.code;
        this.fail(
          code === 'email_in_use'
            ? $localize`Diese Adresse gehört schon zu einem anderen Konto. Melde dich dort an oder trage eine andere ein.`
            : code === 'link_invalid'
              ? $localize`Der Link ist abgelaufen oder wurde schon benutzt. Fordere einfach einen neuen an.`
              : $localize`Der Link konnte gerade nicht geprüft werden. Bitte versuch es gleich noch einmal.`,
        );
      },
    });
  }

  savePassword() {
    if (!this.password) {
      this.passwordError.set('Bitte ein Passwort eingeben.');
      return;
    }
    this.busy.set(true);
    this.passwordError.set(null);
    this.stravaService.setPassword(this.password).subscribe({
      next: () => {
        this.busy.set(false);
        this.notifications.show($localize`Passwort gespeichert.`, 'success');
        if (this.stage() === 'reset') this.enter();
        else this.password = '';
      },
      error: (err) => {
        this.busy.set(false);
        this.passwordError.set(
          err?.error?.error ?? $localize`Das Passwort konnte nicht gespeichert werden.`,
        );
      },
    });
  }

  continue() {
    this.enter(this.nav.to.bikes());
  }

  private enter(fallback?: RouteCommands) {
    void this.pan.intoApp(() => this.nav.goToAfterLogin(fallback));
  }

  private fail(message: string) {
    this.errorMessage.set(message);
    this.stage.set('error');
  }
}
