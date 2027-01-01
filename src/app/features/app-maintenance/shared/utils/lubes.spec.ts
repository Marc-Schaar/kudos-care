import { DueItem, lubesConflict, needsAttention } from './utils';

const HOT_WAX = 'Kettenwachs (Heißwachs/Tauchbad) auffrischen';
const DRIP_WAX = 'Kettenwachs (Tropf-/Flüssigwachs) auffrischen';
const OIL = 'Kettenöl / Kettenschmierung auffrischen';

describe('lubesConflict', () => {
  it('schließt Wachs und Öl gegenseitig aus, zwei Wachse nicht', () => {
    expect(lubesConflict(HOT_WAX, OIL)).toBe(true);
    expect(lubesConflict(OIL, DRIP_WAX)).toBe(true);
    expect(lubesConflict(HOT_WAX, DRIP_WAX)).toBe(false);
  });

  it('lässt andere Pflege in Ruhe', () => {
    expect(lubesConflict(OIL, 'Schaltung Akku (Di2/AXS) laden')).toBe(false);
    expect(lubesConflict('Gabelöl wechseln', HOT_WAX)).toBe(false);
  });

  it('erkennt die Namen auch auf Englisch und Italienisch', () => {
    for (const [hotWax, dripWax, oil] of [
      ['Refresh chain wax (hot wax)', 'Refresh chain wax (drip wax)', 'Oil / lube the chain'],
      [
        'Rinnova la cera catena (a caldo)',
        'Rinnova la cera catena (a gocce)',
        'Lubrifica la catena con olio',
      ],
    ]) {
      expect(lubesConflict(hotWax, oil)).toBe(true);
      expect(lubesConflict(oil, dripWax)).toBe(true);
      expect(lubesConflict(hotWax, dripWax)).toBe(false);
    }
    expect(lubesConflict('Fork oil / lower leg service', HOT_WAX)).toBe(false);
  });
});

describe('needsAttention', () => {
  it('nimmt nur Gelb und Rot auf die Tafel', () => {
    const statuses = ['ok', 'warn', 'critical', 'unknown'] as const;
    expect(statuses.filter((status) => needsAttention({ status } as DueItem))).toEqual([
      'warn',
      'critical',
    ]);
  });
});
