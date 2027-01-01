import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { NavigationService } from '../../../shared/services/navigation-service/navigation-service';
import { NotificationService } from '../../../shared/services/notification-service/notification-service';
import { Wahoo } from '../wahoo';

/**
 * Zurück von Wahoo. Der Code in der Adresse gilt einmal: die Seite löst ihn ein und ersetzt sich dann
 * durch die Seite der Verbindung, damit „Zurück“ im Browser ihn nicht noch einmal schickt.
 */
@Component({
  selector: 'app-wahoo-callback',
  imports: [RouterLink],
  template: `
    <div class="g-page account">
      <h1 class="g-title" i18n>Wahoo verbinden</h1>
      @if (problem(); as text) {
        <div class="g-section stack">
          <p class="g-text" role="alert">{{ text }}</p>
          <a class="g-btn back" [routerLink]="nav.to.wahooSettings()" i18n>Zurück zu Wahoo</a>
        </div>
      } @else {
        <p class="g-hint" role="status" i18n>Wird verbunden …</p>
      }
    </div>
  `,
  styleUrl: '../account.css',
  styles: `
    .back {
      align-self: flex-start;
    }
  `,
})
export class WahooCallback {
  private readonly notifications = inject(NotificationService);
  readonly nav = inject(NavigationService);
  readonly problem = signal<string | null>(null);

  constructor() {
    const params = inject(ActivatedRoute).snapshot.queryParamMap;
    const code = params.get('code');
    if (params.has('error')) {
      this.problem.set(
        $localize`Du hast die Freigabe bei Wahoo abgelehnt. Verbinden kannst du jederzeit.`,
      );
    } else if (!code) {
      this.problem.set(
        $localize`Wahoo hat uns keine Bestätigung geschickt. Fang bitte noch einmal an.`,
      );
    } else {
      inject(Wahoo)
        .connect(code, params.get('state') ?? '')
        .pipe(takeUntilDestroyed())
        .subscribe({
          next: () => {
            this.notifications.show($localize`Wahoo ist verbunden.`, 'success');
            void this.nav.goTo(this.nav.to.wahooSettings(), { replaceUrl: true });
          },
          error: (err: unknown) => this.problem.set(reason(err)),
        });
    }
  }
}

/** Was der Server dazu sagt, kommt schon in der Sprache der App. */
function reason(err: unknown): string {
  const body: unknown = err instanceof HttpErrorResponse ? err.error : null;
  if (body && typeof body === 'object' && 'error' in body && typeof body.error === 'string') {
    return body.error;
  }
  return $localize`Die Verbindung mit Wahoo hat nicht geklappt. Versuch es gleich noch einmal.`;
}
