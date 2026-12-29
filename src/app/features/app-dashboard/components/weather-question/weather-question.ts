import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NavigationService } from '../../../../shared/services/navigation-service/navigation-service';
import { NotificationService } from '../../../../shared/services/notification-service/notification-service';
import {
  StravaService,
  UserSettingsPatch,
} from '../../../../shared/services/strava-service/strava-service';

/**
 * Die Frage nach dem Wetter, gestellt nach der ersten Fahrt: erst dann gibt es etwas zu rechnen.
 * Beide Antworten sind gleich große Knöpfe, eine Einwilligung darf nicht der bequemere Weg sein.
 * Ob gefragt wird (`ask_for_weather`), entscheidet das Backend.
 */
@Component({
  selector: 'app-weather-question',
  imports: [RouterLink],
  template: `
    <section class="g-card card" aria-labelledby="weather-title">
      <h2 class="title" id="weather-title">Soll das Wetter mitzählen?</h2>
      <p class="g-hint">
        Bei Regen verschleißen Kette und Beläge schneller. Um das einzurechnen, schicken wir
        Startpunkt und Datum jeder Fahrt an Open-Meteo, auch die deiner bisherigen. Im Konto kannst
        du das jederzeit wieder ausschalten.
        <a class="more" [routerLink]="nav.to.privacy()">Mehr dazu</a>
      </p>
      <div class="actions">
        <button type="button" class="g-btn" [disabled]="saving()" (click)="accept()">
          Wetter einrechnen
        </button>
        <button type="button" class="g-btn" [disabled]="saving()" (click)="decline()">
          Nicht jetzt
        </button>
      </div>
    </section>
  `,
  styles: `
    .card {
      padding: 1rem;
    }
    .title {
      margin-bottom: 0.35rem;
      font-size: var(--t-md);
      font-weight: 600;
      color: var(--text);
    }
    .g-hint {
      max-width: 68ch;
    }
    .more {
      color: var(--text);
      text-decoration: underline;
      text-underline-offset: 3px;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      margin-top: 0.875rem;
    }
  `,
})
export class WeatherQuestion {
  readonly nav = inject(NavigationService);
  private readonly kudos = inject(StravaService);
  private readonly notifications = inject(NotificationService);

  readonly saving = signal(false);

  accept() {
    this.save({ weather_consent: true }, () =>
      this.notifications.show(
        'Das Wetter zählt jetzt mit. Deine bisherigen Fahrten rechnen wir gerade nach.',
        'success',
      ),
    );
  }

  decline() {
    this.save({ weather_prompt_declined: true });
  }

  /** Die Antwort bringt den neuen Stand mit, die Karte verschwindet dadurch von selbst. */
  private save(patch: UserSettingsPatch, done?: () => void) {
    this.saving.set(true);
    this.kudos.updateSettings(patch).subscribe({
      next: () => {
        this.saving.set(false);
        done?.();
      },
      error: () => this.saving.set(false),
    });
  }
}
