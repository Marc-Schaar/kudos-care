import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/**
 * Eine Zeile mit Schalter AN/AUS in einer `.g-rows`-Liste. Was er bewirkt, steht als Inhalt
 * dazwischen: `<app-setting-switch label="KI-Texte" …>Kudo erklärt …</app-setting-switch>`.
 */
@Component({
  selector: 'app-setting-switch',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="g-row-main">
      <span class="g-row-title">{{ label() }}</span>
      <span class="g-row-sub"><ng-content /></span>
    </div>
    <button
      type="button"
      class="g-toggle"
      role="switch"
      [attr.aria-label]="label()"
      [attr.aria-checked]="on()"
      [class.on]="on()"
      [disabled]="disabled()"
      (click)="toggled.emit()"
    >
      @if (on()) {
        <ng-container i18n>AN</ng-container>
      } @else {
        <ng-container i18n>AUS</ng-container>
      }
    </button>
  `,
  styles: `
    :host {
      cursor: default;
    }

    .g-toggle {
      flex: none;
    }
  `,
  host: { class: 'g-row' },
})
export class SettingSwitch {
  label = input.required<string>();
  on = input.required<boolean>();
  disabled = input(false);
  toggled = output<void>();
}
