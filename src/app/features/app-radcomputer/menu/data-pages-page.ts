import { Component, computed, inject, signal } from '@angular/core';

import { DataPageConfig } from '../core/models';
import { RC } from '../core/paths';
import { SettingsStore } from '../core/settings-store';
import {
  FIELDS,
  FIELD_GROUPS,
  FieldGroup,
  MAX_FIELDS,
  MAX_PAGES,
  effectivePages,
  fieldDef,
  pageLayout,
} from '../ride/fields';
import { SubHeader } from './sub-header';

/** Name des Felds für Liste und Vorschau, mit Gruppe als Unterzeile. */
function fieldLabel(key: string): string {
  return fieldDef(key)?.label ?? key;
}

/**
 * Datenseiten selbst belegen: welche Seiten, in welcher Reihenfolge, welche Felder. Jede
 * Änderung geht sofort in die Einstellungen (und damit ins Konto); die Fahrtseite zeigt sie
 * beim nächsten Wischen. Karte und Training hängen immer hinten an.
 */
@Component({
  selector: 'rc-data-pages-page',
  imports: [SubHeader],
  template: `
    <div class="scroll">
      <rc-sub-header
        title="Datenseiten"
        i18n-title
        [back]="rc.settings"
        backLabel="Einstellungen"
      />

      <p class="hint intro" i18n>
        Das erste Feld steht groß, die übrigen paarweise darunter. Bis zu {{ maxFields }} Felder je
        Seite und {{ maxPages }} Seiten; Karte und Training kommen immer dahinter.
      </p>

      @for (page of pages(); track $index; let p = $index) {
        <section
          class="page"
          [class.open]="open() === p"
          [attr.aria-label]="pageLabel(p + 1, page.name)"
        >
          <!-- Zugeklappt zeigt jede Seite nur Name und Vorschau; bearbeitet wird eine zur
               Zeit. So bleibt die Liste kurz genug, um die Reihenfolge zu überblicken. -->
          <button
            type="button"
            class="page-toggle"
            [attr.aria-expanded]="open() === p"
            [attr.aria-controls]="'page-body-' + p"
            (click)="toggle(p)"
          >
            <span class="page-no digits">{{ p + 1 }}</span>
            <span class="page-title">
              <span class="page-label">{{ page.name }}</span>
              <span class="page-count">
                @if (page.fields.length === 1) {
                  <ng-container i18n>1 Feld</ng-container>
                } @else {
                  <ng-container i18n>{{ page.fields.length }} Felder</ng-container>
                }
              </span>
            </span>
            <span class="page-action">
              @if (open() === p) {
                <ng-container i18n>Fertig</ng-container>
              } @else {
                <ng-container i18n>Bearbeiten</ng-container>
              }
            </span>
          </button>

          <!-- Vorschau im Seitenraster: so wird die Seite auf der Fahrt aufgeteilt. -->
          <div
            class="preview"
            aria-hidden="true"
            [style.grid-template-rows]="layout(page).rows"
            (click)="open() === p || toggle(p)"
          >
            @for (key of page.fields; track $index; let f = $index) {
              <span
                [class.full]="layout(page).sizes[f] !== 'normal'"
                [class.hero]="layout(page).sizes[f] === 'hero'"
                >{{ label(key) }}</span
              >
            }
          </div>

          @if (open() === p) {
            <div class="page-body" [id]="'page-body-' + p">
              <div class="form-row">
                <label [attr.for]="'name-' + p" i18n>Name der Seite</label>
                <input
                  [id]="'name-' + p"
                  type="text"
                  maxlength="20"
                  [value]="page.name"
                  (change)="rename(p, $event)"
                />
              </div>

              <ol class="fields">
                @for (key of page.fields; track $index; let f = $index) {
                  <li>
                    <span class="field-name">{{ label(key) }}</span>
                    <button
                      type="button"
                      class="mini"
                      [disabled]="f === 0"
                      attr.aria-label="{{ label(key) }} nach oben"
                      i18n-attr.aria-label
                      (click)="moveField(p, f, -1)"
                    >
                      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15l6-6 6 6" /></svg>
                    </button>
                    <button
                      type="button"
                      class="mini"
                      [disabled]="f === page.fields.length - 1"
                      attr.aria-label="{{ label(key) }} nach unten"
                      i18n-attr.aria-label
                      (click)="moveField(p, f, 1)"
                    >
                      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
                    </button>
                    <button
                      type="button"
                      class="mini"
                      [disabled]="page.fields.length === 1"
                      attr.aria-label="{{ label(key) }} entfernen"
                      i18n-attr.aria-label
                      (click)="removeField(p, f)"
                    >
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M6 6l12 12M18 6L6 18" />
                      </svg>
                    </button>
                  </li>
                }
              </ol>

              @if (page.fields.length < maxFields) {
                <div class="form-row">
                  <label [attr.for]="'add-' + p" i18n>Feld hinzufügen</label>
                  <select [id]="'add-' + p" (change)="addField(p, $event)">
                    <option value="" selected i18n>Feld wählen …</option>
                    @for (group of groups; track group.key) {
                      <optgroup [label]="group.label">
                        @for (field of fieldsIn(group.key); track field.key) {
                          <option [value]="field.key">
                            {{ field.label }}{{ field.hint ? ' – ' + field.hint : '' }}
                          </option>
                        }
                      </optgroup>
                    }
                  </select>
                </div>
              }

              <div class="page-actions">
                <button
                  type="button"
                  class="btn"
                  [disabled]="p === 0"
                  (click)="movePage(p, -1)"
                  i18n
                >
                  Nach vorn
                </button>
                <button
                  type="button"
                  class="btn danger"
                  [disabled]="pages().length === 1"
                  (click)="removePage(p)"
                  i18n
                >
                  Seite löschen
                </button>
              </div>
            </div>
          }
        </section>
      }

      <div class="stack end">
        @if (pages().length < maxPages) {
          <button type="button" class="btn primary" (click)="addPage()" i18n>
            Seite hinzufügen
          </button>
        }
        @if (custom()) {
          <button type="button" class="btn" (click)="resetPages()" i18n>
            Standardseiten wiederherstellen
          </button>
        }
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
      height: 100%;
    }
    .intro {
      margin-bottom: 20px;
    }
    .page {
      padding: 12px 0 16px;
      border-top: 1px solid var(--line);
      display: grid;
      gap: 10px;
    }
    .page-toggle {
      min-height: 56px;
      display: grid;
      grid-template-columns: 40px minmax(0, 1fr) auto;
      align-items: center;
      gap: 12px;
      text-align: left;
    }
    .page-no {
      width: 40px;
      height: 40px;
      display: grid;
      place-items: center;
      border: 2px solid var(--fg);
      border-radius: var(--r);
      font-size: var(--d-xl);
    }
    /* Die Seite, die man gerade bearbeitet: Nummernschild gefüllt, wie gesetzte Einträge
       im Menü. */
    .page.open .page-no {
      background: var(--fg);
      color: var(--bg);
    }
    .page-title {
      display: grid;
      gap: 2px;
      min-width: 0;
    }
    .page-label {
      font-family: var(--digits);
      font-size: var(--d-xl);
      font-weight: 700;
      line-height: 1.1;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .page-count {
      font-size: var(--t-s);
      color: var(--muted);
    }
    .page-action {
      min-height: 44px;
      padding: 0 12px;
      border: 1.5px solid var(--edge);
      border-radius: var(--r);
      display: grid;
      place-items: center;
      font-family: var(--digits);
      font-size: var(--d-m);
      font-weight: 700;
      letter-spacing: 0.035em;
      text-transform: uppercase;
    }
    .page.open .page-action {
      border-color: var(--fg);
    }
    .page-body {
      display: grid;
      gap: 12px;
    }
    /* Kleines Abbild der Fahrtseite, Haarlinien wie dort. */
    .preview {
      height: 132px;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 1px;
      background: var(--line);
      border: 1px solid var(--line);
      border-radius: var(--r);
      overflow: hidden;
    }
    .preview span {
      min-width: 0;
      padding: 4px 6px;
      overflow: hidden;
      background: var(--bg);
      font-family: var(--digits);
      font-size: var(--d-s);
      font-weight: 700;
      color: var(--muted);
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    .preview span.full {
      grid-column: 1 / -1;
    }
    .preview {
      cursor: pointer;
    }
    .page.open .preview {
      cursor: default;
    }
    .preview span.hero {
      display: grid;
      align-content: center;
      color: var(--fg);
      font-size: var(--t-l);
    }
    .fields {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .fields li {
      min-height: 56px;
      display: flex;
      align-items: center;
      gap: 6px;
      border-bottom: 1px solid var(--line);
    }
    .field-name {
      flex: 1;
      min-width: 0;
      font-size: var(--t-l);
      font-weight: 600;
    }
    .mini {
      width: 48px;
      height: 48px;
      flex: none;
      display: grid;
      place-items: center;
      border: 1.5px solid var(--edge);
      border-radius: var(--r);
    }
    .mini:disabled {
      opacity: 0.3;
    }
    .mini svg {
      width: 22px;
      height: 22px;
      fill: none;
      stroke: currentColor;
      stroke-width: 2.25;
      stroke-linecap: round;
    }
    .page-actions {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
    }
    .end {
      padding-top: 18px;
      border-top: 1px solid var(--line);
    }
  `,
})
export class DataPagesPage {
  protected pageLabel(no: number, name: string): string {
    return $localize`Seite ${no}:no:: ${name}:name:`;
  }

  protected readonly rc = RC;
  private readonly settings = inject(SettingsStore);

  protected readonly maxPages = MAX_PAGES;
  protected readonly maxFields = MAX_FIELDS;
  protected readonly groups = (Object.keys(FIELD_GROUPS) as FieldGroup[]).map((key) => ({
    key,
    label: FIELD_GROUPS[key],
  }));
  protected readonly label = fieldLabel;
  protected readonly layout = (page: DataPageConfig) => pageLayout(page.fields.length);

  protected readonly pages = computed(() => effectivePages(this.settings.value().dataPages));
  protected readonly custom = computed(() => this.settings.value().dataPages.length > 0);
  /** Index der Seite, die gerade bearbeitet wird; `null` = alle zugeklappt. */
  protected readonly open = signal<number | null>(null);

  protected toggle(p: number): void {
    this.open.update((o) => (o === p ? null : p));
  }

  protected fieldsIn(group: FieldGroup) {
    return FIELDS.filter((f) => f.group === group);
  }

  private save(pages: DataPageConfig[]): void {
    this.settings.patch({ dataPages: pages });
  }

  private edit(p: number, change: (fields: string[]) => string[]): void {
    this.save(
      this.pages().map((page, i) =>
        i === p ? { ...page, fields: change([...page.fields]) } : page,
      ),
    );
  }

  protected rename(p: number, event: Event): void {
    const name =
      (event.target as HTMLInputElement).value.trim().slice(0, 20) || $localize`Seite ${p + 1}:p:`;
    this.save(this.pages().map((page, i) => (i === p ? { ...page, name } : page)));
  }

  protected addField(p: number, event: Event): void {
    const select = event.target as HTMLSelectElement;
    const key = select.value;
    select.value = '';
    if (fieldDef(key)) this.edit(p, (fields) => [...fields, key].slice(0, MAX_FIELDS));
  }

  protected removeField(p: number, f: number): void {
    this.edit(p, (fields) => (fields.length > 1 ? fields.filter((_, i) => i !== f) : fields));
  }

  protected moveField(p: number, f: number, delta: number): void {
    this.edit(p, (fields) => move(fields, f, delta));
  }

  protected movePage(p: number, delta: number): void {
    const before = this.pages();
    const after = move(before, p, delta);
    this.save(after);
    if (after !== before) this.open.set(p + delta);
  }

  protected removePage(p: number): void {
    if (this.pages().length > 1) {
      this.save(this.pages().filter((_, i) => i !== p));
      this.open.set(null);
    }
  }

  protected addPage(): void {
    const n = this.pages().length;
    if (n >= MAX_PAGES) return;
    this.save([
      ...this.pages(),
      { name: $localize`Seite ${n + 1}:n:`, fields: ['speed', 'distance', 'time'] },
    ]);
    this.open.set(n);
  }

  protected resetPages(): void {
    this.save([]);
    this.open.set(null);
  }
}

function move<T>(list: T[], from: number, delta: number): T[] {
  const to = from + delta;
  if (to < 0 || to >= list.length) return list;
  const out = [...list];
  [out[from], out[to]] = [out[to], out[from]];
  return out;
}
