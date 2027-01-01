import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Icon } from '../icon/icon';

/** `missing`: das Gesuchte gibt es nicht (404), nochmal laden hilft nicht. */
export type LoadFailure = 'error' | 'missing';

export function loadFailure(err: unknown): LoadFailure {
  return err instanceof HttpErrorResponse && err.status === 404 ? 'missing' : 'error';
}

/**
 * Etwas ließ sich nicht laden. Steht dort, wo sonst der Inhalt stünde, damit ein Ausfall nie wie
 * ein leeres Konto aussieht. Die Anfrage dahinter setzt `SKIP_ERROR_TOAST`, sonst meldet sich der
 * Fehler doppelt. Eine Ursache nennt der Text nicht: der Browser weiß sie nicht sicher.
 */
@Component({
  selector: 'app-load-error',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="g-note warn box" role="alert">
      <app-icon class="icon" name="triangle-alert" [size]="20" />
      <div class="body">
        <p class="title">{{ title() }}</p>
        @if (failure() === 'error') {
          <p class="g-hint">{{ text() }}</p>
          <button type="button" class="g-btn small" [disabled]="busy()" (click)="retry.emit()">
            @if (busy()) {
              <ng-container i18n>Lädt …</ng-container>
            } @else {
              <ng-container i18n>Nochmal versuchen</ng-container>
            }
          </button>
        }
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .box {
      display: flex;
      gap: 0.75rem;
      padding: 1rem;
    }

    .icon {
      flex: none;
      color: var(--warn);
    }

    .body {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 0.35rem;
      min-width: 0;
    }

    .title {
      font-size: var(--t-md);
      font-weight: 600;
    }

    .g-btn {
      margin-top: 0.4rem;
    }
  `,
})
export class LoadError {
  /** Was fehlt: „Die Fahrten ließen sich nicht laden.“ */
  title = input.required<string>();
  text = input(
    $localize`Prüf deine Verbindung oder versuch es gleich nochmal. Deine Daten sind gespeichert.`,
  );
  failure = input<LoadFailure>('error');
  busy = input(false);
  retry = output<void>();
}
