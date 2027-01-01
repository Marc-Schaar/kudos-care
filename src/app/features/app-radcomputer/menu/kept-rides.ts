import { LOCALE } from '../../../core/i18n/language';
import { measure } from '../../../shared/units/units';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { NavigationService } from '../../../shared/services/navigation-service/navigation-service';
import { RideOutbox } from '../../../shared/services/ride-outbox/ride-outbox';
import { KeptRide } from '../../../shared/services/ride-outbox/ride-store';
import { fmtTime, num } from '../core/format';
import { shareFile } from '../../../shared/utils/share-file';
import { Strava } from '../core/strava';
import { Toasts } from '../core/toasts';
import { SaveAccount } from './save-account';

/** So lange bleibt „Löschen“ nach dem ersten Tippen scharf. */
const ARM_MS = 4000;

/**
 * Fertige Fahrten, die nur auf diesem Gerät liegen, und solche, die gerade ins Konto gewandert sind.
 * Steht auf „Fahrt speichern“, solange keine neue Fahrt läuft. Leer zeigt sie nichts.
 */
@Component({
  selector: 'rc-kept-rides',
  imports: [RouterLink, SaveAccount],
  template: `
    @if (sent().length) {
      <h3 class="section-title" i18n>Jetzt im Konto</h3>
      <ul class="list">
        @for (s of sent(); track s.id) {
          <li>
            <span class="sense" data-state="on" aria-hidden="true"></span>
            <span class="text">
              <span class="name">{{ s.name }}</span>
            </span>
            @if (s.ride; as ride) {
              <a class="btn" [routerLink]="nav.to.activity(ride.id)" i18n>Ansehen</a>
            }
          </li>
        }
      </ul>
    }
    @if (rides().length) {
      <h3 class="section-title" i18n>Nur auf diesem Handy</h3>
      <ul class="list">
        @for (ride of rides(); track ride.id) {
          <li>
            <span class="text">
              <span class="name">{{ ride.name }}</span>
              <span class="meta digits">{{ meta(ride) }}</span>
              @if (ride.problem) {
                <span class="problem">{{ ride.problem }}</span>
              }
            </span>
            <span class="keys">
              <button
                type="button"
                class="btn"
                ariaLabel="{{ ride.name }} als Datei sichern"
                i18n-ariaLabel
                (click)="share(ride)"
                i18n
              >
                Datei
              </button>
              <button
                type="button"
                class="btn danger"
                [attr.aria-label]="deleteLabel(ride)"
                (click)="remove(ride)"
              >
                @if (armed() === ride.id) {
                  <ng-container i18n>Wirklich?</ng-container>
                } @else {
                  <ng-container i18n>Löschen</ng-container>
                }
              </button>
            </span>
          </li>
        }
      </ul>
      @if (strava.guest()) {
        <rc-save-account [count]="rides().length" />
      } @else {
        <div class="stack">
          <button type="button" class="btn primary" [disabled]="outbox.busy()" (click)="upload()">
            @if (outbox.busy()) {
              <ng-container i18n>Lädt hoch …</ng-container>
            } @else {
              <ng-container i18n>Jetzt hochladen</ng-container>
            }
          </button>
          <p class="hint" i18n>
            Sonst passiert es von selbst, sobald du Netz hast und Kudos Care offen ist.
          </p>
        </div>
      }
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .list {
      margin: 0 0 20px;
      padding: 0;
      list-style: none;
    }
    li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px 14px;
      padding: 14px 0;
      border-bottom: 1px solid var(--line);
    }
    .text {
      flex: 1 1 180px;
      min-width: 0;
      display: grid;
      gap: 3px;
    }
    .name {
      font-family: var(--digits);
      font-size: var(--d-xl);
      font-weight: 700;
      line-height: 1.15;
      overflow-wrap: anywhere;
    }
    .meta {
      font-size: var(--d-m);
      color: var(--muted);
    }
    .problem {
      font-size: var(--t-m);
      line-height: 1.4;
      color: var(--warn);
    }
    .keys {
      display: flex;
      gap: 8px;
    }
  `,
})
export class KeptRides {
  protected deleteLabel(ride: KeptRide): string {
    return this.armed() === ride.id
      ? $localize`Wirklich löschen: ${ride.name}:name:`
      : $localize`Löschen: ${ride.name}:name:`;
  }

  protected readonly outbox = inject(RideOutbox);
  protected readonly strava = inject(Strava);
  protected readonly nav = inject(NavigationService);
  private readonly toasts = inject(Toasts);

  protected readonly rides = this.outbox.kept;
  protected readonly sent = computed(() => this.outbox.sent().slice(0, 5));
  protected readonly armed = signal<string | null>(null);

  protected meta(ride: KeptRide): string {
    const parts = [measure(ride.distanceKm, 'distance', 1, 1), fmtTime(ride.movingMs)];
    if (ride.startedAt) {
      parts.unshift(
        new Date(ride.startedAt).toLocaleDateString(LOCALE, {
          weekday: 'short',
          day: 'numeric',
          month: 'long',
        }),
      );
    }
    return parts.join(' · ');
  }

  protected async share(ride: KeptRide): Promise<void> {
    const result = await shareFile(this.outbox.file(ride));
    if (result === 'downloaded') this.toasts.show($localize`Fahrt als TCX-Datei gespeichert.`);
    if (result === 'failed') {
      this.toasts.show($localize`Das hat nicht geklappt. Versuch es noch einmal.`);
    }
  }

  protected async upload(): Promise<void> {
    await this.outbox.flush();
    if (this.rides().length && !this.rides().some((r) => r.problem)) {
      this.toasts.show($localize`Keine Verbindung zu Kudos Care. Netz prüfen.`);
    }
  }

  /** Zweistufig wie „Verwerfen“: hier gibt es kein Zurück. */
  protected remove(ride: KeptRide): void {
    if (this.armed() !== ride.id) {
      this.armed.set(ride.id);
      setTimeout(() => this.armed.update((id) => (id === ride.id ? null : id)), ARM_MS);
      return;
    }
    this.armed.set(null);
    void this.outbox.discard(ride.id);
  }
}
