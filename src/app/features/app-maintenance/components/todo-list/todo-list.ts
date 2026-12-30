import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { DueRow } from '../due-row/due-row';
import { Todo, TodoEntry } from './todo';

/** So viele Posten stehen sofort da. Einer mehr wird nicht versteckt, der Knopf wäre ebenso hoch. */
const COLLAPSED = 5;

/**
 * Die Tafel "Zu tun", auf der Startseite und in der Werkstatt dieselbe: gleiche Reihenfolge, gleiche
 * Knöpfe. Liegt als Glas vor dem Foto, gehört also auf eine Bühne. Rechnet nichts, die Posten kommen
 * aus `buildTodo()`.
 */
@Component({
  selector: 'app-todo-list',
  imports: [DueRow],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="g-panel" aria-labelledby="todo-title">
      <div class="g-section-head">
        <h2 class="g-section-title" id="todo-title">Zu tun</h2>
      </div>
      @if (todo().entries.length > 0) {
        <div class="board">
          @for (entry of visible(); track entry.key) {
            <app-due-row
              [item]="entry.item"
              [note]="entry.note"
              [bikeName]="todo().nameBikes ? entry.bike.name : null"
              [lead]="$first"
              (opened)="opened.emit(entry)"
              (acted)="acted.emit(entry)"
            />
          }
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
        </div>
      } @else {
        <p class="g-verdict nothing">Nichts zu tun.</p>
        @if (todo().pastNextRide) {
          <p class="g-lead">Auch nicht nach der nächsten Fahrt.</p>
        }
        @if (todo().next; as next) {
          <p class="g-sub next">
            Als Nächstes{{ todo().nameBikes ? ' am ' + next.bike.name : '' }}: {{ next.item.title
            }}{{ next.item.remaining ? ', ' + next.item.remaining : '' }}.
          </p>
        }
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }

    app-due-row:not(.lead) {
      border-top: 1px solid color-mix(in srgb, var(--text) 14%, transparent);
    }

    .more {
      justify-self: start;
    }

    .nothing {
      margin-top: 0.25rem;
      font-size: var(--t-2xl);
    }

    .next {
      margin-top: 0.5rem;
    }

    /* Das Dringendste links, der Rest rechts daneben: so passt die Tafel ohne Rollen ins Bild. */
    @media (min-width: 1080px) {
      .board:has(> :nth-child(2)) {
        display: grid;
        grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
        column-gap: clamp(2rem, 4vw, 4rem);
        align-items: start;
      }

      .board > .lead {
        grid-row: 1 / span 50;
        position: sticky;
        top: 1rem;
      }

      .board > :not(.lead) {
        grid-column: 2;
      }

      .lead + app-due-row {
        border-top: 0;
      }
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
