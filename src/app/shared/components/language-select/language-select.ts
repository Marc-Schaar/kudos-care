import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { LANGUAGE, LANGUAGES } from '../../../core/i18n/language';
import { RegionSettings } from '../../../core/i18n/region-settings';
import { Icon } from '../icon/icon';

/**
 * Die Sprache als leise Auswahl für Kopf und Fußzeile, in der Farbe ihrer Umgebung. Der Globus sagt
 * auch dem, der die Seite nicht lesen kann, worum es geht.
 */
@Component({
  selector: 'app-language-select',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-icon name="globe" [size]="16" />
    <select
      #language
      aria-label="Sprache"
      i18n-aria-label
      (change)="region.setLanguage(language.value)"
    >
      @for (option of languages; track option.key) {
        <option [value]="option.key" [lang]="option.key" [selected]="option.key === current">
          {{ option.name }}
        </option>
      }
    </select>
  `,
  styles: `
    :host {
      position: relative;
      display: inline-flex;
      align-items: center;
    }
    /* Liegt über der Auswahl, der Tipp geht hindurch. */
    app-icon {
      position: absolute;
      left: 0;
      pointer-events: none;
    }
    select {
      min-height: 2.75rem;
      padding-left: 1.4rem;
      background: transparent;
      border: 0;
      color: inherit;
      font: inherit;
      cursor: pointer;
    }
    /* Ganz schmal reicht der Platz neben der Wortmarke nur für den Namen. */
    @media (max-width: 374px) {
      app-icon {
        display: none;
      }
      select {
        padding-left: 0;
      }
    }
    option {
      background: #16181b;
      color: #e2e4e7;
    }
    select:focus-visible {
      outline: 2px solid currentColor;
      outline-offset: 2px;
    }
  `,
})
export class LanguageSelect {
  protected readonly region = inject(RegionSettings);
  protected readonly languages = LANGUAGES;
  protected readonly current = LANGUAGE;
}
