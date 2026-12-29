import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { DueRow } from '../due-row/due-row';
import { Todo, TodoEntry } from './todo';

/** So viele Posten stehen sofort da. Einer mehr wird nicht versteckt, der Knopf wäre ebenso hoch. */
const COLLAPSED = 5;

/**
 * Der Zettel "Zu tun", auf der Startseite und in der Werkstatt derselbe: gleiche Reihenfolge,
 * gleiche Knöpfe. Rechnet nichts, die Posten kommen aus `buildTodo()`.
 */
@Component({
  selector: 'app-todo-list',
  imports: [DueRow],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="g-paper" aria-labelledby="todo-title">
      <h2 class="g-section-title" id="todo-title">Zu tun</h2>
      @if (todo().entries.length > 0) {
        <div class="g-rows rows">
          @for (entry of visible(); track entry.key) {
            <app-due-row
              [item]="entry.item"
              [note]="entry.note"
              [bikeName]="todo().nameBikes ? entry.bike.name : null"
              [limitLabel]="$first"
              (opened)="opened.emit(entry)"
              (acted)="acted.emit(entry)"
            />
          }
        </div>
        @if (collapsible()) {
          <button
            type="button"
            class="g-link-btn more"
            [attr.aria-expanded]="expanded()"
            (click)="expanded.set(!expanded())"
          >
            {{ expanded() ? 'Weniger anzeigen' : 'Alle ' + todo().entries.length + ' anzeigen' }}
          </button>
        }
      } @else {
        <div class="empty">
          <p class="nothing">
            {{
              todo().pastNextRide
                ? 'Nichts zu tun, auch nicht nach der nächsten Fahrt.'
                : 'Nichts zu tun.'
            }}
          </p>
          @if (todo().next; as next) {
            <p class="g-sub">
              Als Nächstes{{ todo().nameBikes ? ' am ' + next.bike.name : '' }}: {{ next.item.title
              }}{{ next.item.remaining ? ', ' + next.item.remaining : '' }}.
            </p>
          }
        </div>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }

    .rows {
      margin-top: 0.25rem;
    }

    .more {
      margin-top: 0.25rem;
    }

    .empty {
      padding: 0.75rem 0 0.25rem;
    }

    .nothing {
      font-weight: 500;
    }
  `,
})
export class TodoList {
  todo = input.required<Todo>();
  /** Auf die Zeile getippt: das Teil oder die Pflege öffnen. */
  opened = output<TodoEntry>();
  /** Auf den Knopf getippt: "Prüfen" beim Teil, "Erledigt" bei der Pflege. */
  acted = output<TodoEntry>();

  expanded = signal(false);
  collapsible = computed(() => this.todo().entries.length > COLLAPSED + 1);
  visible = computed(() =>
    this.collapsible() && !this.expanded()
      ? this.todo().entries.slice(0, COLLAPSED)
      : this.todo().entries,
  );
}
