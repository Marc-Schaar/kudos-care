import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { environment } from '../../../../../environments/environment';
import { StravaService } from '../../../../shared/services/strava-service/strava-service';
import { Workshop } from '../../../../shared/components/workshop/workshop';
import { Takeover } from '../../../app-pass/services/takeover';
import { CameraPan, isPlainClick } from '../../../../shared/services/camera-pan/camera-pan';
import { NavigationService } from '../../../../shared/services/navigation-service/navigation-service';
import { Icon } from '../../../../shared/components/icon/icon';
import { PasswordReveal } from '../../../../shared/components/password-reveal/password-reveal';
import { SmoothHeight } from '../../directives/smooth-height/smooth-height';

/** So lange wartet „Erneut schicken“, damit niemand das Postfach (und das Limit) zuschüttet. */
const RESEND_COOLDOWN_S = 60;

const CODE_LENGTH = 6;

type Mode = 'link' | 'password' | 'sent';

/**
 * Anmelden (`/app/login`) und Konto anlegen (`/app/login/neu`, Routen-Datum `register`).
 *
 * Anmelden: das Passwortformular steht vorn, Link und Strava darunter als gleichrangige Knöpfe.
 * Konto anlegen: nur Adresse und „Link schicken“ oder Strava. Beides ruft denselben Endpoint.
 * Der Link legt bei einer unbekannten Adresse ein Konto an; ob es zur Adresse schon eins
 * gibt, verrät das Formular nicht, das Backend antwortet in beiden Fällen gleich.
 * „Passwort vergessen“ hat eine eigene Seite (`ForgotPassword`).
 */
@Component({
  selector: 'app-login',
  imports: [RouterLink, FormsModule, Icon, PasswordReveal, Workshop, SmoothHeight],
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class Login implements OnInit {
  readonly nav = inject(NavigationService);
  private readonly stravaService = inject(StravaService);
  private readonly router = inject(Router);
  private readonly pan = inject(CameraPan);

  readonly registering = inject(ActivatedRoute).snapshot.data['register'] === true;

  /** Wer vom Rad-Pass kommt, will sein neues Rad: das steht hier, damit der Umweg Sinn ergibt. */
  readonly waitingBike = inject(Takeover).pending()?.title ?? null;

  /** Kommt die Seite im Schwenk von der Landing-Page herein? */
  readonly arriving = this.pan.running();
  readonly landingUrl = this.router.serializeUrl(this.router.createUrlTree(this.nav.to.landing()));

  /**
   * Im Schwenk und beim Wechsel zwischen den Anmeldeseiten steht gleich das Formular da, sonst
   * schrumpfte die Karte für einen Moment auf „Wird geprüft“. Geprüft wird trotzdem.
   */
  checking = signal(!this.arriving && !this.fromLoginPage());
  mode = signal<Mode>(this.registering ? 'link' : 'password');
  busy = signal(false);
  error = signal<string | null>(null);
  /** Nach „Passwort vergessen“: der Link erlaubt danach ein neues Passwort ohne das alte. */
  sentForReset = signal(false);
  cooldown = signal(0);
  devLoginEnabled = environment.devLoginEnabled;

  /** Kennung zur Mail, mit der sich statt des Links der Code darin eingeben lässt. */
  readonly request = signal<string | null>(null);
  readonly code = signal('');

  email = '';
  password = '';
  private cooldownTimer: ReturnType<typeof setInterval> | null = null;

  ngOnInit() {
    this.stravaService.fetchUser().subscribe({
      next: () => this.nav.goToAfterLogin(),
      error: () => this.checking.set(false),
    });
  }

  /** Wer direkt hier einsteigt, hat die Landing-Page noch nicht: laden, solange er zielt. */
  preloadLanding() {
    void import('../../../app-landing/components/landingpage/landingpage').catch(() => undefined);
  }

  /** „Was ist Kudos Care?“: die Kamera schwenkt zurück zur Landing-Page. */
  openLanding(event: MouseEvent, card: HTMLElement) {
    if (!isPlainClick(event)) return;
    event.preventDefault();
    void this.pan.back([{ el: card, shift: 13 }], () => this.nav.goTo(this.nav.to.landing()));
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
    this.stravaService.requestEmailLink(email, purpose).subscribe({
      next: (res) => {
        this.busy.set(false);
        this.request.set(res.request ?? null);
        this.code.set('');
        this.sentForReset.set(purpose === 'reset');
        this.mode.set('sent');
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

  resend() {
    if (this.cooldown() > 0) return;
    this.sendLink(this.sentForReset() ? 'reset' : 'login');
  }

  /** Nimmt „482 913“ und „482913“, die letzte Ziffer schickt ab. */
  typeCode(event: Event) {
    const field = event.target as HTMLInputElement;
    const digits = field.value.replace(/\D/g, '').slice(0, CODE_LENGTH);
    if (field.value !== digits) field.value = digits;
    this.code.set(digits);
    this.error.set(null);
    if (digits.length === CODE_LENGTH) this.confirmCode();
  }

  confirmCode() {
    const request = this.request();
    if (!request || this.busy() || this.code().length < CODE_LENGTH) return;
    this.busy.set(true);
    this.stravaService.confirmEmailCode(request, this.code()).subscribe({
      next: () => {
        this.busy.set(false);
        this.enter();
      },
      error: (err) => {
        this.busy.set(false);
        this.code.set('');
        this.error.set(
          err?.status === 429
            ? $localize`Zu viele Versuche. Bitte warte eine Minute.`
            : (err?.error?.error ??
                $localize`Der Code ließ sich nicht prüfen. Versuch es noch einmal.`),
        );
      },
    });
  }

  loginWithPassword() {
    const email = this.email.trim();
    if (!email || !this.password) {
      this.error.set('Bitte gib deine E-Mail-Adresse und dein Passwort ein.');
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.stravaService.passwordLogin(email, this.password).subscribe({
      next: () => {
        this.busy.set(false);
        this.enter();
      },
      error: (err) => {
        this.busy.set(false);
        this.password = '';
        this.error.set(
          err?.status === 429
            ? $localize`Zu viele Versuche. Bitte warte eine Minute.`
            : (err?.error?.error ??
                $localize`Die Anmeldung hat nicht geklappt. Bitte versuch es noch einmal.`),
        );
      },
    });
  }

  connectWithStrava() {
    window.location.href = this.stravaService.stravaAuthorizeUrl();
  }

  devLogin() {
    this.stravaService.devLogin().subscribe({
      next: () => this.enter(),
      error: (err) => console.error('Dev-Login fehlgeschlagen', err),
    });
  }

  /** Gerade angemeldet: die Kamera fährt in die App. Wer es schon war, landet ohne Umweg dort. */
  private enter() {
    void this.pan.intoApp(() => this.nav.goToAfterLogin());
  }

  private fromLoginPage(): boolean {
    const before = this.router.currentNavigation()?.previousNavigation?.finalUrl;
    return before?.toString().startsWith('/app/login') ?? false;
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
