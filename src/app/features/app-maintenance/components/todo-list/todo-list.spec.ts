import { TestBed } from '@angular/core/testing';
import { NextRideForecast, WarnStatus } from '../../models/maintenance.models';
import { DueItem } from '../../shared/utils/utils';
import { buildTodo, Todo } from './todo';
import { TodoList } from './todo-list';

const bike = { id: 1, name: 'Grizl' };

function part(id: number, status: WarnStatus, days = id): DueItem {
  return {
    key: `part-${id}`,
    title: `Teil ${id}`,
    where: 'Antrieb',
    detail: '1 von 2 Tagen',
    remaining: `noch ${days} Tage`,
    ratio: 0.9,
    status,
    left: { value: days, unit: 'days' },
    component: { id, wear_ratio: 0.9, warn_status_overall: status },
  } as DueItem;
}

const care = (id: number, status: WarnStatus) =>
  ({
    ...part(id, status),
    key: `interval-${id}`,
    component: undefined,
    interval: { id },
  }) as DueItem;

const forecast = (items: NextRideForecast['items'], overrides = {}): NextRideForecast => ({
  min_rides: 4,
  ride_count: 9,
  predicted_date: '2027-01-02',
  days_until: 4,
  items,
  ...overrides,
});

const todoOf = (due: DueItem[], ride: NextRideForecast | null = null) =>
  buildTodo([{ bike, due, forecast: ride, kmPerDay: 0 }]);

describe('buildTodo', () => {
  it('nimmt Rotes und Gelbes auf, Grünes nur, wenn es die nächste Fahrt nicht hält', () => {
    const todo = todoOf(
      [part(1, 'ok'), part(2, 'warn'), part(3, 'critical'), part(4, 'ok')],
      forecast([{ kind: 'part', id: 4, status_today: 'ok', status_then: 'critical' }]),
    );
    expect(todo.entries.map((entry) => entry.item.title)).toEqual(['Teil 3', 'Teil 2', 'Teil 4']);
    expect(todo.entries[2].note).toBe('nach der Fahrt am Sa überfällig');
    expect(todo.next!.item.title).toBe('Teil 1');
  });

  it('stellt ganz nach hinten, was ohne km vom Vorbesitzer kam', () => {
    const taken = {
      ...part(1, 'unknown'),
      ratio: null,
      left: null,
      component: { id: 1, km_gap: true },
    } as DueItem;
    const todo = todoOf([taken, part(2, 'warn'), { ...part(3, 'unknown'), ratio: null }]);
    expect(todo.entries.map((entry) => entry.item.title)).toEqual(['Teil 2', 'Teil 1']);
  });

  it('nennt das Rad nur, wenn der Satz darüber es nicht tut', () => {
    const source = (id: number, status: WarnStatus) => ({
      bike: { id, name: `Rad ${id}` },
      due: [part(id, status)],
      forecast: null,
      kmPerDay: 0,
    });
    expect(buildTodo([source(1, 'warn'), source(2, 'ok')]).nameBikes).toBe(false);
    expect(buildTodo([source(1, 'warn'), source(2, 'warn')]).nameBikes).toBe(true);
    expect(buildTodo([source(1, 'ok'), source(2, 'ok')]).nameBikes).toBe(true);
    expect(buildTodo([source(1, 'ok')]).nameBikes).toBe(false);
  });

  it('nennt nach einer Pause keinen Tag', () => {
    const todo = todoOf(
      [part(1, 'warn')],
      forecast([{ kind: 'part', id: 1, status_today: 'warn', status_then: 'critical' }], {
        is_overdue: true,
        days_until: 0,
      }),
    );
    expect(todo.entries[0].note).toBe('nach der nächsten Fahrt überfällig');
  });
});

describe('TodoList', () => {
  function render(todo: Todo) {
    const fixture = TestBed.createComponent(TodoList);
    fixture.componentRef.setInput('todo', todo);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return { fixture, el, text: () => el.textContent!.replace(/\s+/g, ' ') };
  }

  it('bietet je Zeile genau einen Knopf an: Prüfen beim Teil, Erledigt bei der Pflege', () => {
    const { el } = render(todoOf([part(1, 'critical'), part(2, 'warn'), care(3, 'critical')]));
    const labels = [...el.querySelectorAll('.act')].map((button) => button.textContent!.trim());
    // Überfällig nach Tagen: Teil 1, Pflege 3, dann das bald fällige Teil 2.
    expect(labels).toEqual(['Prüfen', 'Erledigt', 'Prüfen']);
  });

  it('schreibt „Grenze“ nur an die erste Zeile', () => {
    const { el } = render(todoOf([part(1, 'critical'), part(2, 'warn')]));
    expect(el.querySelectorAll('.limit-label').length).toBe(1);
  });

  it('zeigt sechs Posten ganz, ab sieben die fünf dringendsten', () => {
    const items = (count: number) => Array.from({ length: count }, (_, i) => part(i + 1, 'warn'));
    expect(render(todoOf(items(6))).el.querySelectorAll('app-due-row').length).toBe(6);

    const { fixture, el, text } = render(todoOf(items(7)));
    expect(el.querySelectorAll('app-due-row').length).toBe(5);
    expect(text()).toContain('Alle 7 anzeigen');
    el.querySelector<HTMLButtonElement>('.more')!.click();
    fixture.detectChanges();
    expect(el.querySelectorAll('app-due-row').length).toBe(7);
  });

  it('sagt, wenn nichts zu tun ist, und was als Nächstes kommt', () => {
    const text = render(todoOf([part(9, 'ok')], forecast([]))).text();
    expect(text).toContain('Nichts zu tun.');
    expect(text).toContain('Auch nicht nach der nächsten Fahrt.');
    expect(text).toContain('Als Nächstes: Teil 9, noch 9 Tage.');
  });

  it('verspricht ohne Prognose nichts über die nächste Fahrt', () => {
    const text = render(todoOf([part(9, 'ok')])).text();
    expect(text).toContain('Nichts zu tun.');
    expect(text).not.toMatch(/auch nicht/i);
  });
});
