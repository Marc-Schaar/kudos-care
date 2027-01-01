import {
  buildMonths,
  mileage,
  passVerdict,
  predecessors,
  readingText,
  stateText,
  trustNotes,
} from './pass-text';
import { care, part, passEvent, place, sheetOf } from './sheet.fixture';

const plain = (text: string) => text.replace(/\u00a0/g, ' ');

describe('buildMonths', () => {
  it('fasst das Eintragen eines ganzen Rads zusammen, samt dem Aufziehen der Laufräder', () => {
    const names = ['Kette', 'Kassette', 'Kurbel', 'Reifen vorne'];
    const [month] = buildMonths(
      sheetOf({
        events: [
          passEvent({ kind: 'mounted', part: '', title: 'Alu vorne', product: '' }),
          ...names.map((name) => passEvent({ part: name, title: name })),
        ],
      }),
    );
    expect(month.label).toBe('Juni 2026');
    expect(month.entries.map((entry) => entry.text)).toEqual(['4 Teile eingetragen']);
  });

  it('nennt beim Tausch das neue Teil und nicht zusätzlich das alte', () => {
    const [month] = buildMonths(
      sheetOf({
        events: [
          passEvent({ replaces: { label: 'Shimano CN-M7100', km: 2832 } as never }),
          passEvent({ kind: 'retired', product: 'Shimano CN-M7100' }),
        ],
      }),
    );
    expect(month.entries).toHaveLength(1);
    expect(month.entries[0].kind).toBe('swap');
  });

  it('zählt dieselbe Pflege im Monat einmal', () => {
    const done = { kind: 'done' as const, title: 'Kette ölen', part: '', product: '' };
    const [month] = buildMonths(
      sheetOf({
        events: [
          passEvent({ ...done, date: '2026-06-28' }),
          passEvent({ ...done, date: '2026-06-02', on_time: false }),
        ],
      }),
    );
    expect(month.entries).toEqual([
      {
        place: 'antrieb',
        text: 'Kette ölen',
        detail: '2-mal erledigt',
        late: true,
        kind: 'care',
      },
    ]);
  });
});

describe('passVerdict', () => {
  const withStatus = (name: string, status: 'ok' | 'warn' | 'critical' | 'unknown') => {
    const entry = part(name);
    entry.mounted!.status = status;
    return entry;
  };
  const verdict = (...parts: ReturnType<typeof part>[]) =>
    passVerdict(sheetOf({ places: [place('antrieb', { parts })] })).map((line) => line.text);

  it('nennt zuerst, was überfällig ist', () => {
    expect(
      verdict(
        withStatus('Kette', 'ok'),
        withStatus('Reifen', 'warn'),
        withStatus('Lager', 'critical'),
      ),
    ).toEqual(['Überfällig: Lager', 'Bald fällig: Reifen', 'Alles andere ist in Ordnung']);
  });

  it('sagt nicht „alles andere ist in Ordnung“, wenn von Teilen nichts bekannt ist', () => {
    expect(verdict(withStatus('Kette', 'ok'), withStatus('Kurbel', 'unknown'))).toEqual([
      'In Ordnung: Kette',
      'Ohne Angabe: Kurbel',
    ]);
    expect(verdict(withStatus('Kurbel', 'unknown'))).toEqual([
      'Wie weit die Teile verschlissen sind, steht hier nicht',
    ]);
  });

  it('zählt ab dem vierten Namen nur noch und lässt den Keller weg', () => {
    const sheet = sheetOf({
      places: [
        place('antrieb', {
          parts: ['A', 'B', 'C', 'D', 'E'].map((name) => withStatus(name, 'warn')),
        }),
        place('keller', { in_cellar: true, parts: [withStatus('Alt', 'critical')] }),
      ],
    });
    expect(passVerdict(sheet).map((line) => line.text)).toEqual([
      'Bald fällig: A, B, C und 2 weitere',
    ]);
  });
});

describe('mileage', () => {
  it('zeigt Aufgezeichnetes mit dem nassen Anteil', () => {
    const line = mileage(sheetOf());
    expect(plain(line!.text)).toBe('5.000 km');
    expect(line).toMatchObject({ recorded: 1, wet: 0.2 });
  });

  it('kennzeichnet, was nur der Verkäufer sagt', () => {
    const line = mileage(sheetOf({ declared_km: 10000 }));
    expect(plain(line!.detail)).toBe('laut Verkäufer, 5.000 km aufgezeichnet');
    expect(line!.recorded).toBe(0.5);
  });

  it('nimmt keine Angabe, die unter dem Aufgezeichneten liegt', () => {
    expect(plain(mileage(sheetOf({ declared_km: 3000 }))!.text)).toBe('5.000 km');
  });

  it('bleibt weg, wenn niemand etwas weiß', () => {
    expect(mileage(sheetOf({ recorded: null }))).toBeNull();
  });
});

describe('Sätze zur Stückliste', () => {
  it('nennt die Vorgänger, neuester zuerst, ohne km wenn sie fehlen', () => {
    expect(
      plain(
        predecessors([
          { product: 'CN-M7100', start: '2024-01-01', end: '2025-01-01', km: null },
          { product: 'KMC X12', start: '2025-01-01', end: '2026-01-01', km: 2658 },
          { product: 'XT', start: '2026-01-01', end: null, km: 10 },
        ]),
      ),
    ).toBe('KMC X12 2.658 km, CN-M7100');
  });

  it('sagt beim unbekannten Zustand „Ohne Angabe“ statt einer Zahl', () => {
    const state = part('Kette').mounted!;
    expect(stateText({ ...state, status: 'unknown' })).toBe('Ohne Angabe');
  });

  it('nennt Messungen in der Sprache des Werkzeugs', () => {
    const reading = { date: '2026-06-01', condition_pct: null, on_time: true };
    expect(readingText({ ...reading, measure_kind: 'chain_wear', measure_value: 0 })).toBe(
      'Kettenlehre unter 0,5',
    );
    expect(readingText({ ...reading, measure_kind: 'pad_mm', measure_value: 1.6 })).toBe(
      '1,6 mm Belag',
    );
    expect(readingText({ ...reading, measure_kind: '', measure_value: null })).toBe('');
  });
});

describe('trustNotes', () => {
  it('sagt, wie viel nachgetragen wurde und dass Strava fehlt', () => {
    const notes = trustNotes(
      sheetOf({ entries: { total: 10, on_time: 7 }, incomplete: true }),
    ).join(' ');
    expect(notes).toContain('7 von 10 Einträgen');
    expect(notes).toContain('Strava');
    expect(notes).not.toContain('stammen aus aufgezeichneten Fahrten');
  });

  it('verspricht nie, dass Kudos Care das Rad kennt', () => {
    expect(trustNotes(sheetOf({ entries: { total: 0, on_time: 0 }, recorded: null }))).toEqual([
      expect.stringContaining('Kudos Care hat das Rad nicht gesehen'),
    ]);
  });
});

it('kennt Pflege, die noch nie gemacht wurde', async () => {
  const { careText } = await import('./pass-text');
  expect(careText(care('Dichtmilch'))).toBe('Noch nicht gemacht');
  expect(
    careText(
      care('Dichtmilch', {
        last_done: '2026-12-17',
        done: [
          { date: '2026-12-17', on_time: true },
          { date: '2026-06-17', on_time: true },
        ],
      }),
    ),
  ).toBe('2-mal, zuletzt am 17. Dez. 2026');
});
