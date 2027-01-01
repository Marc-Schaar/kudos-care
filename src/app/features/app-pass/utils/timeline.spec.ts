import { care, part, place, sheetOf } from './sheet.fixture';
import { buildTimeline, numberPlaces, shortCare } from './timeline';

describe('numberPlaces', () => {
  it('zählt von links nach rechts wie am Rad, ohne festen Ort dahinter, den Keller zuletzt', () => {
    const sheet = sheetOf({
      places: [
        place('keller', { category: 'wheels', position: 'rear', in_cellar: true }),
        place('zubehör', { category: 'accessories' }),
        place('vorn', { category: 'wheels', position: 'front' }),
        place('antrieb'),
        place('hinten', { category: 'wheels', position: 'rear' }),
      ],
    });
    const numbered = numberPlaces(sheet);
    expect(numbered.map((entry) => entry.key)).toEqual([
      'hinten',
      'antrieb',
      'vorn',
      'zubehör',
      'keller',
    ]);
    expect(numbered.map((entry) => entry.number)).toEqual([1, 2, 3, 4, 5]);
    expect(numbered.at(-1)?.anchor).toBeNull();
  });
});

describe('buildTimeline', () => {
  it('zeigt keine Zeitachse, solange das Rad erst ein paar Tage geführt wird', () => {
    expect(buildTimeline(sheetOf({ since: '2026-12-25' }))).toBeNull();
  });

  it('läuft von heute oben zum ersten Tag unten', () => {
    const time = buildTimeline(sheetOf());
    expect(time?.days).toBe(365);
    expect(time?.monthAt(0)).toBe('2027-01');
    expect(time?.monthAt(0.5)).toBe('2026-07');
    expect(time?.monthAt(1)).toBe('2026-01');
    expect(time?.years.map((year) => year.label)).toEqual(['2027', '2026']);
  });

  it('legt getauschte Teile hintereinander auf eine Spur und die Prüfung an ihre Stelle', () => {
    const chain = part('Kette', {
      segments: [
        { product: 'KMC X12', start: '2026-01-01', end: '2026-07-02', km: 2658 },
        { product: 'Shimano', start: '2026-07-02', end: null, km: 900 },
      ],
      checks: [
        {
          date: '2026-04-02',
          measure_kind: 'chain_wear',
          measure_value: 0,
          condition_pct: null,
          on_time: false,
        },
      ],
    });
    const [lane] = buildTimeline(
      sheetOf({ places: [place('antrieb', { parts: [chain] })] }),
    )!.lanes;
    const [thread] = lane.threads;
    expect(thread.kind).toBe('part');
    const [old, now] = thread.bars;
    expect(now.top).toBe(0);
    expect(old.top).toBeCloseTo(now.height, 5);
    expect(old.top + old.height).toBe(1);
    expect(thread.marks).toEqual([{ at: expect.closeTo(0.75, 1), late: true }]);
  });

  it('fasst Unverändertes zu einer dünnen Linie zusammen, mit dem schlimmsten Zustand', () => {
    const worn = part('Tretlager');
    worn.mounted!.status = 'critical';
    const time = buildTimeline(
      sheetOf({ places: [place('antrieb', { parts: [part('Kurbel'), worn] })] }),
    );
    const [thread] = time!.lanes[0].threads;
    expect(thread).toMatchObject({
      kind: 'quiet',
      name: 'Kurbel, Tretlager',
      status: 'critical',
    });
  });

  it('lässt Stellen ohne Geschichte und den Keller weg und verteilt die Breite auf den Rest', () => {
    const time = buildTimeline(
      sheetOf({
        places: [
          place('leer'),
          place('keller', { in_cellar: true, parts: [part('Kassette')] }),
          place('antrieb', { parts: [part('Kurbel')] }),
          place('hinten', {
            category: 'wheels',
            position: 'rear',
            care: [care('Dichtmilch', { done: [{ date: '2026-05-01', on_time: true }] })],
          }),
        ],
      }),
    );
    expect(time?.lanes.map((lane) => lane.place.key)).toEqual(['hinten', 'antrieb']);
    expect(time!.lanes.reduce((sum, lane) => sum + lane.width, 0)).toBeCloseTo(1);
  });
});

it('kürzt Pflegenamen um den Zusatz in Klammern', () => {
  expect(shortCare('Kettenwachs (Tropf-/Flüssigwachs) auffrischen')).toBe(
    'Kettenwachs auffrischen',
  );
});
