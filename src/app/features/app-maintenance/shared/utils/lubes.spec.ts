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
});

describe('needsAttention', () => {
  it('nimmt nur Gelb und Rot auf den Zettel', () => {
    const statuses = ['ok', 'warn', 'critical', 'unknown'] as const;
    expect(statuses.filter((status) => needsAttention({ status } as DueItem))).toEqual([
      'warn',
      'critical',
    ]);
  });
});
