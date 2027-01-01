import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';

/**
 * Löschen und andere Schritte ohne Zurück: ein Knopf, der erst fragt. Die Folgen stehen als
 * Inhalt dazwischen (`<app-confirm-action …>Was dann weg ist.</app-confirm-action>`).
 */
@Component({
  selector: 'app-confirm-action',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (asking()) {
      <div class="g-form" role="group" [attr.aria-label]="label()">
        <p class="g-text"><ng-content /></p>
        <div class="g-actions">
          <button type="button" class="g-btn ghost" (click)="asking.set(false)" i18n>
            Abbrechen
          </button>
          <button
            type="button"
            class="g-btn danger-solid"
            [disabled]="busy()"
            (click)="confirmed.emit()"
          >
            {{ confirmLabel() }}
          </button>
        </div>
      </div>
    } @else {
      <button type="button" class="g-btn danger wide" (click)="asking.set(true)">
        {{ label() }}
      </button>
    }
  `,
  styles: `
    :host {
      display: block;
    }
  `,
})
export class ConfirmAction {
  /** Beschriftung des ersten Knopfs, z. B. „Rad löschen“. */
  label = input.required<string>();
  confirmLabel = input($localize`Endgültig löschen`);
  busy = input(false);
  confirmed = output<void>();

  protected readonly asking = signal(false);
}
