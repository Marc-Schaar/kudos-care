import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Landscape } from '../../../../shared/components/landscape/landscape';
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
  imports: [Landscape, RouterLink],
  template: `
    <section class="card g-dark g-photo" aria-labelledby="weather-title">
      <app-landscape class="view" [wet]="true" />
      <h2 class="g-verdict title" id="weather-title" i18n>Soll das Wetter mitzählen?</h2>
      <p class="g-sub text" i18n>
        Bei Regen verschleißen Kette und Beläge schneller. Um das einzurechnen und dir zu sagen,
        wann sich das Fahren lohnt, schicken wir Startpunkt und Datum jeder Fahrt an Open-Meteo,
        auch die deiner bisherigen. Im Konto kannst du das jederzeit wieder ausschalten.
        <a class="more" [routerLink]="nav.to.privacy()">Mehr dazu</a>
      </p>
      <div class="actions">
        <button type="button" class="g-btn" [disabled]="saving()" (click)="accept()" i18n>
          Wetter einrechnen
        </button>
        <button type="button" class="g-btn" [disabled]="saving()" (click)="decline()" i18n>
          Nicht jetzt
        </button>
      </div>
    </section>
  `,
  styles: `
    /* Regen auf der Straße: worum es in der Frage geht. */
    .card {
      position: relative;
      isolation: isolate;
      overflow: hidden;
      padding: 1.5rem 1.1rem;
      border-radius: var(--r-m);
      color: var(--text);
    }
    .view {
      --ground: 2.5rem;
      --land: 0.4px;
      z-index: -1;
    }
    /* Die Landschaft tritt hinter die Schrift zurück. */
    .view::after {
      content: '';
      position: absolute;
      inset: 0;
      background: linear-gradient(90deg, rgb(12 13 15 / 0.82) 45%, rgb(12 13 15 / 0.2));
    }
    .title {
      margin-bottom: 0.6rem;
      font-size: var(--t-2xl);
    }
    .text {
      max-width: 62ch;
      line-height: 1.5;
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
      margin-top: 1.1rem;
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
        $localize`Das Wetter zählt jetzt mit. Deine bisherigen Fahrten rechnen wir gerade nach.`,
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
