import { describe, expect, it } from 'vitest';
import { HistoryEvent, HistoryEventKind } from '../../models/maintenance.models';
import {
  collapseSwitches,
  describeEvent,
  eventDetail,
  eventLifetime,
  filterHistory,
  groupByMonth,
} from './history';

function event(kind: HistoryEventKind, date = '2026-11-20', extra: Partial<HistoryEvent> = {}) {
  return {
    date,
    kind,
    title: 'Kette',
    where: 'Antrieb',
    assembly_id: 1,
    condition_pct: null,
    note: '',
    ...extra,
  } as HistoryEvent;
}

describe('describeEvent', () => {
  it('nennt eine Prüfung mit Restzustand', () => {
    expect(describeEvent(event('checked', undefined, { condition_pct: 70 }))).toBe(
      'Kette geprüft, noch 70 %',
    );
  });

  it('nennt eine Prüfung ohne Schätzung als Freigabe', () => {
    expect(describeEvent(event('checked'))).toBe('Kette geprüft und freigegeben');
  });

  it('spricht vom Keller, wenn ein Satz abgezogen wurde', () => {
    expect(describeEvent(event('parked', undefined, { title: 'Sommer-Satz' }))).toBe(
      'Sommer-Satz in den Keller',
    );
  });

  it('formuliert Einbau, Pflege und Ausmustern', () => {
    expect(describeEvent(event('installed'))).toBe('Kette eingebaut');
    expect(describeEvent(event('done', undefined, { title: 'Kette ölen' }))).toBe(
      'Kette ölen erledigt',
    );
    expect(describeEvent(event('assembly_retired', undefined, { title: 'Winter' }))).toBe(
      'Winter ausgemustert',
    );
  });
});

describe('Tausch', () => {
  const swap = (km: number, previous_km: number | null) =>
    event('installed', undefined, {
      title: 'KMC X11',
      part: 'Kette',
      product: 'KMC X11',
      replaces: { label: 'Shimano', km, previous_km },
    });

  it('ist ein Satz mit dem Namen des Platzes, das Produkt steht darunter', () => {
    expect(describeEvent(swap(2140, null))).toBe('Kette ersetzt');
    expect(eventDetail(swap(2140, null))).toBe('Antrieb · KMC X11');
  });

  it('sagt, wie lange das alte Teil hielt, und vergleicht erst ab dem zweiten', () => {
    expect(eventLifetime(swap(2140.4, null))).toBe('Das alte Teil hielt 2.140 km.');
    expect(eventLifetime(swap(2140, 2450))).toBe(
      'Das alte Teil hielt 2.140 km, 310 km weniger als das davor.',
    );
    expect(eventLifetime(swap(2450, 2140))).toContain('310 km mehr als das davor.');
    expect(eventLifetime(swap(2140, 2150))).toContain('etwa so viel wie das davor.');
  });

  it('behauptet ohne gezählte Kilometer nichts', () => {
    expect(eventLifetime(swap(0, 2000))).toBe('');
    expect(eventLifetime(swap(2140, 0))).toBe('Das alte Teil hielt 2.140 km.');
    expect(eventLifetime(event('installed'))).toBe('');
    expect(eventLifetime(event('retired', undefined, { km: 900 }))).toBe('Hielt 900 km.');
  });
});

describe('collapseSwitches', () => {
  const wheel = (kind: HistoryEventKind, title: string, date = '2026-11-20') =>
    event(kind, date, { title });
  const lines = (events: HistoryEvent[]) => collapseSwitches(events).map(describeEvent);

  it('macht aus einem Satzwechsel eine Zeile', () => {
    expect(
      lines([
        wheel('parked', 'Alu vorne'),
        wheel('parked', 'Alu hinten'),
        wheel('mounted', 'Carbon vorne'),
        wheel('mounted', 'Carbon hinten'),
      ]),
    ).toEqual(['Alu → Carbon gewechselt']);
  });

  it('fasst Laufräder auch zusammen, wenn die Seite vorn steht oder italienisch ist', () => {
    for (const [front, rear, both] of [
      ['Front wheel', 'Rear wheel', 'Wheel'],
      ['Ruota anteriore', 'Ruota posteriore', 'Ruota'],
    ]) {
      expect(lines([wheel('mounted', front), wheel('mounted', rear)])).toEqual([
        `${both} aufgezogen`,
      ]);
    }
  });

  it('nennt die Seite, wenn nur ein Laufrad gewechselt wurde', () => {
    expect(lines([wheel('parked', 'Alu vorne'), wheel('mounted', 'Carbon vorne')])).toEqual([
      'Alu vorne → Carbon vorne gewechselt',
    ]);
  });

  it('rät bei mehreren Wechseln am selben Tag nicht, was wofür kam', () => {
    const both = ['Alu vorne', 'Alu hinten', 'Carbon vorne', 'Carbon hinten'];
    expect(
      lines([...both.map((t) => wheel('parked', t)), ...both.map((t) => wheel('mounted', t))]),
    ).toEqual(['Alu in den Keller', 'Carbon in den Keller', 'Alu aufgezogen', 'Carbon aufgezogen']);
  });

  it('lässt anderes und andere Tage unberührt', () => {
    expect(
      lines([
        wheel('mounted', 'Alu vorne', '2026-11-20'),
        event('installed', '2026-11-20'),
        wheel('mounted', 'Alu vorne', '2026-11-01'),
      ]),
    ).toEqual(['Alu vorne aufgezogen', 'Kette eingebaut', 'Alu vorne aufgezogen']);
  });
});

describe('filterHistory', () => {
  const all = [event('installed'), event('checked'), event('done'), event('mounted')];

  it('lässt bei "alle" alles stehen', () => {
    expect(filterHistory(all, 'all')).toHaveLength(4);
  });

  it('zählt Einbau und Wechsel zum Tausch', () => {
    expect(filterHistory(all, 'swap').map((e) => e.kind)).toEqual(['installed', 'mounted']);
  });

  it('trennt Prüfung und Pflege', () => {
    expect(filterHistory(all, 'check').map((e) => e.kind)).toEqual(['checked']);
    expect(filterHistory(all, 'care').map((e) => e.kind)).toEqual(['done']);
  });
});

describe('groupByMonth', () => {
  it('gruppiert in Server-Reihenfolge und beschriftet deutsch', () => {
    const months = groupByMonth([
      event('done', '2026-11-20'),
      event('checked', '2026-11-02'),
      event('installed', '2026-07-14'),
    ]);
    expect(months.map((m) => m.label)).toEqual(['November 2026', 'Juli 2026']);
    expect(months[0].events).toHaveLength(2);
  });

  it('liest den Ersten eines Monats als Kalendertag', () => {
    expect(groupByMonth([event('done', '2026-12-01')])[0].label).toBe('Dezember 2026');
  });
});
