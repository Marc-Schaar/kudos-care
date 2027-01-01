import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  Injector,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { FormField, email, form, required } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';

import { NavigationService } from '../../../shared/services/navigation-service/navigation-service';
import { RideOutbox } from '../../../shared/services/ride-outbox/ride-outbox';
import { StravaService } from '../../../shared/services/strava-service/strava-service';
import { RC } from '../core/paths';
import { Wind } from '../core/wind';

/** So lange wartet „Neuen Code schicken“. */
const RESEND_S = 60;
const CODE_LENGTH = 6;

/**
 * Nach der ersten Fahrt ohne Konto: Adresse eingeben, Code aus der Mail eintippen, fertig. Bleibt
 * auf der Seite, auf der die Fahrt steht. Der Link aus der Mail täte es auch, öffnet sich aber im
 * Standardbrowser, und die Fahrt liegt hier.
 *
 * Ob es zur Adresse schon ein Konto gibt, verrät die Seite nicht, der Ablauf ist derselbe. Das
 * Hochladen übernimmt die Ablage (`RideOutbox`), sobald jemand angemeldet ist.
 */
@Component({
  selector: 'rc-save-account',
  imports: [FormField],
  template: `
    @if (!sentTo()) {
      <h3 class="title">
        @if (count() > 1) {
          <ng-container i18n>Fahrten behalten</ng-container>
        } @else {
          <ng-container i18n>Fahrt behalten</ng-container>
        }
      </h3>
      <p class="why" i18n>
        Mit einem Konto ist sie sicher und auf jedem Gerät da. Und dein Rad weiß, wann die Kette
        fällig ist.
      </p>
      <form class="stack" (submit)="send($event)">
        <div class="form-row">
          <label for="acc-email" i18n>E-Mail</label>
          <input
            id="acc-email"
            type="email"
            inputmode="email"
            autocomplete="email"
            autocapitalize="none"
            enterkeyhint="send"
            placeholder="du@example.de"
            i18n-placeholder
            [formField]="fields.email"
            [attr.aria-describedby]="error() ? 'acc-error' : 'acc-hint'"
          />
          @if (error(); as message) {
            <span class="error" id="acc-error" role="alert">{{ message }}</span>
          }
        </div>
        <button type="submit" class="btn primary" [disabled]="busy()">
          @if (busy()) {
            <ng-container i18n>Wird verschickt …</ng-container>
          } @else {
            <ng-container i18n>Code schicken</ng-container>
          }
        </button>
        <p class="hint" id="acc-hint" i18n>
          Ohne Passwort. Mit demselben Code meldest du dich an, wenn du schon ein Konto hast.
        </p>
      </form>
      <div class="other">
        <button type="button" class="strava" (click)="withStrava()">
          <img
            src="strava/btn_strava_connect_with_orange.svg"
            alt="Connect with Strava"
            i18n-alt
            width="237"
            height="48"
          />
        </button>
        <button type="button" class="link" (click)="withPassword()" i18n>
          Mit Passwort anmelden
        </button>
      </div>
    } @else {
      <h3 class="title" i18n>Schau ins Postfach</h3>
      @if (request()) {
        <p class="why" i18n>
          Sechs Ziffern sind unterwegs an <strong>{{ sentTo() }}</strong
          >. Die Mail heißt „Konto bei Kudos Care anlegen“ oder „Dein Anmeldelink“.
        </p>
        <form class="stack" (submit)="confirm($event)">
          <div class="form-row">
            <label for="acc-code" i18n>Code aus der Mail</label>
            <input
              #codeInput
              id="acc-code"
              class="code digits"
              type="text"
              inputmode="numeric"
              autocomplete="one-time-code"
              maxlength="7"
              enterkeyhint="done"
              [value]="code()"
              (input)="typeCode($event)"
              [attr.aria-describedby]="error() ? 'acc-error' : null"
            />
            @if (error(); as message) {
              <span class="error" id="acc-error" role="alert">{{ message }}</span>
            }
          </div>
          <button
            type="submit"
            class="btn primary"
            [disabled]="busy() || code().length < codeLength"
          >
            @if (busy()) {
              <ng-container i18n>Einen Moment …</ng-container>
            } @else {
              <ng-container i18n>Fahrt ins Konto</ng-container>
            }
          </button>
        </form>
      } @else {
        <p class="why" i18n>
          Ein Link ist unterwegs an <strong>{{ sentTo() }}</strong
          >. Öffne ihn auf diesem Gerät und komm dann hierher zurück.
        </p>
      }
      <div class="other row">
        <button type="button" class="link" (click)="send()" [disabled]="wait() > 0 || busy()">
          @if (wait() > 0) {
            <ng-container i18n>Neuer Code in {{ wait() }} s</ng-container>
          } @else {
            <ng-container i18n>Neuen Code schicken</ng-container>
          }
        </button>
        <button type="button" class="link" (click)="otherAddress()" i18n>Andere Adresse</button>
      </div>
    }
  `,
  styleUrl: './save-account.css',
})
export class SaveAccount {
  /** So viele Fahrten liegen auf dem Gerät. */
  readonly count = input(1);

  private readonly kudos = inject(StravaService);
  private readonly outbox = inject(RideOutbox);
  private readonly nav = inject(NavigationService);
  private readonly wind = inject(Wind);
  private readonly injector = inject(Injector);
  private readonly codeInput = viewChild<ElementRef<HTMLInputElement>>('codeInput');

  protected readonly codeLength = CODE_LENGTH;
  private readonly model = signal({ email: '' });
  protected readonly fields = form(this.model, (path) => {
    required(path.email);
    email(path.email);
  });
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly sentTo = signal<string | null>(null);
  /** Id der Anfrage, zu der der Code gehört. Leer, wenn der Server nur Links verschickt. */
  protected readonly request = signal<string | null>(null);
  protected readonly code = signal('');
  protected readonly wait = signal(0);
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor() {
    const doc = inject(DOCUMENT);
    // Zurück aus dem Mail-Programm: vielleicht hat dort schon jemand den Link geöffnet.
    const back = (): void => {
      if (doc.visibilityState === 'visible' && this.sentTo()) this.lookAgain();
    };
    doc.addEventListener('visibilitychange', back);
    inject(DestroyRef).onDestroy(() => {
      doc.removeEventListener('visibilitychange', back);
      clearInterval(this.timer);
    });
  }

  protected async send(event?: Event): Promise<void> {
    event?.preventDefault();
    if (this.busy()) return;
    const address = this.model().email.trim();
    if (!address || this.fields.email().invalid()) {
      this.error.set('Bitte gib deine E-Mail-Adresse ein.');
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      const res = await firstValueFrom(
        this.kudos.requestEmailLink(address, 'login', this.wind.consent() === true),
      );
      this.request.set(res.request ?? null);
      this.code.set('');
      this.sentTo.set(address);
      this.startWait();
      afterNextRender(() => this.codeInput()?.nativeElement.focus(), { injector: this.injector });
    } catch (err) {
      this.error.set(
        message(err, $localize`Die Mail ging nicht raus. Versuch es gleich noch einmal.`),
      );
    } finally {
      this.busy.set(false);
    }
  }

  /** Nimmt „482 913“ und „482913“. Mit der letzten Ziffer geht es von selbst weiter. */
  protected typeCode(event: Event): void {
    const field = event.target as HTMLInputElement;
    const digits = field.value.replace(/\D/g, '').slice(0, CODE_LENGTH);
    if (field.value !== digits) field.value = digits;
    this.code.set(digits);
    this.error.set(null);
    if (digits.length === CODE_LENGTH) void this.confirm();
  }

  protected async confirm(event?: Event): Promise<void> {
    event?.preventDefault();
    const request = this.request();
    if (!request || this.busy() || this.code().length < CODE_LENGTH) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      // Danach ist jemand angemeldet, und die Ablage schickt die Fahrten los.
      await firstValueFrom(this.kudos.confirmEmailCode(request, this.code()));
    } catch (err) {
      this.code.set('');
      this.error.set(
        message(err, $localize`Der Code ließ sich nicht prüfen. Versuch es noch einmal.`),
      );
      this.codeInput()?.nativeElement.focus();
    } finally {
      this.busy.set(false);
    }
  }

  protected otherAddress(): void {
    this.sentTo.set(null);
    this.error.set(null);
  }

  /** Strava verlässt die Seite. Die Fahrt liegt auf dem Gerät, danach geht es hierher zurück. */
  protected withStrava(): void {
    this.nav.rememberReturnUrl(RC.save);
    window.location.href = this.kudos.stravaAuthorizeUrl();
  }

  protected withPassword(): void {
    this.nav.rememberReturnUrl(RC.save);
    void this.nav.goTo(this.nav.to.login());
  }

  private lookAgain(): void {
    this.kudos.fetchUser().subscribe({ error: () => undefined });
    void this.outbox.refresh();
  }

  private startWait(): void {
    clearInterval(this.timer);
    this.wait.set(RESEND_S);
    this.timer = setInterval(() => {
      this.wait.update((s) => Math.max(0, s - 1));
      if (!this.wait()) clearInterval(this.timer);
    }, 1000);
  }
}

function message(err: unknown, fallback: string): string {
  if (!(err instanceof HttpErrorResponse)) return fallback;
  if (err.status === 0) return $localize`Keine Verbindung. Die Fahrt bleibt auf dem Handy.`;
  if (err.status === 429) return $localize`Zu viele Versuche. Bitte warte eine Minute.`;
  const body = err.error as { error?: string } | null;
  return body?.error ?? fallback;
}
