import {
  AfterContentInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  signal,
} from '@angular/core';
import { Icon } from '../icon/icon';

/**
 * Hüllt ein `<input type="password">` und bringt einen Knopf zum Anzeigen mit.
 *
 * Das Feld bleibt das eigene Input der Seite (eigene Klassen, `ngModel`, `autocomplete`),
 * die Hülle schaltet nur dessen `type` um. So braucht keine Seite einen eigenen Formular-
 * Baustein, und Passwort-Manager sehen weiter ein normales Passwortfeld.
 *
 * ```html
 * <app-password-reveal>
 *   <input type="password" ... />
 * </app-password-reveal>
 * ```
 */
@Component({
  selector: 'app-password-reveal',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-content />
    <button
      type="button"
      class="reveal"
      [attr.aria-label]="visible() ? 'Passwort verbergen' : 'Passwort anzeigen'"
      [attr.aria-pressed]="visible()"
      (click)="toggle()"
    >
      <app-icon [name]="visible() ? 'eye-off' : 'eye'" [size]="18" />
    </button>
  `,
  styles: `
    :host {
      position: relative;
      display: block;
    }
    :host ::ng-deep input {
      width: 100%;
      padding-right: 3rem;
    }
    .reveal {
      position: absolute;
      top: 50%;
      right: 2px;
      transform: translateY(-50%);
      width: 44px;
      height: 44px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      background: none;
      border: 0;
      border-radius: var(--r-m, 6px);
      color: var(--muted);
      cursor: pointer;
    }
    .reveal:hover {
      color: var(--text);
    }
    .reveal:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: -2px;
    }
  `,
})
export class PasswordReveal implements AfterContentInit {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private input: HTMLInputElement | null = null;

  readonly visible = signal(false);

  ngAfterContentInit(): void {
    this.input = this.host.nativeElement.querySelector('input');
  }

  toggle(): void {
    if (!this.input) return;
    const next = !this.visible();
    this.visible.set(next);
    this.input.type = next ? 'text' : 'password';
    this.input.focus();
  }
}
