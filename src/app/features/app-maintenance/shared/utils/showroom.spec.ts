import { describe, expect, it } from 'vitest';
import { WarnStatus } from '../../models/maintenance.models';
import { bikeVerdict } from './showroom';
import { DueItem } from './utils';

function item(
  status: WarnStatus,
  ratio: number | null,
  title = 'Kette',
  remaining = 'noch 10 km',
): DueItem {
  return { key: title + ratio, status, ratio, title, remaining } as DueItem;
}

describe('bikeVerdict', () => {
  it('schickt ein Rad ohne Teile in die Werkstatt', () => {
    const verdict = bikeVerdict([]);
    expect(verdict.headline).toBe('Noch nichts eingetragen.');
    expect(verdict.tone).toBe('unknown');
  });

  it('nennt ein einzelnes überfälliges Teil beim Namen', () => {
    const verdict = bikeVerdict([
      item('critical', 1.08, 'Kette', '150 km drüber'),
      item('ok', 0.2),
    ]);
    expect(verdict.headline).toBe('Kette ist überfällig.');
    expect(verdict.lead).toBe('150 km drüber.');
    expect(verdict.tone).toBe('critical');
  });

  it('zählt mehrere überfällige Dinge und nennt das am weitesten drüber zuerst', () => {
    const verdict = bikeVerdict([
      item('critical', 1.1, 'Kette', '5 km drüber'),
      item('critical', 3, 'Dichtmilch', '20 Tage drüber'),
      item('warn', 0.9, 'Bremsbeläge hinten', 'noch 520 km'),
    ]);
    expect(verdict.headline).toBe('2 Dinge sind überfällig.');
    expect(verdict.lead).toBe('Zuerst: Dichtmilch, 20 Tage drüber. Dazu eine Sache bald fällig.');
  });

  it('kündigt an, was bald fällig wird', () => {
    const verdict = bikeVerdict([item('warn', 0.85, 'Kette ölen', 'noch 40 km'), item('ok', 0.3)]);
    expect(verdict.headline).toBe('Bald wird etwas fällig.');
    expect(verdict.lead).toBe('Zuerst: Kette ölen, noch 40 km.');
    expect(verdict.tone).toBe('warn');
  });

  it('nennt im grünen Bereich, was als Nächstes kommt', () => {
    const verdict = bikeVerdict([
      item('ok', 0.2, 'Reifen'),
      item('ok', 0.6, 'Kette', 'noch 800 km'),
    ]);
    expect(verdict.headline).toBe('Alles in Ordnung.');
    expect(verdict.lead).toBe('Als Nächstes: Kette, noch 800 km.');
  });

  it('behauptet keine Reihenfolge, wenn keine Lebensdauer hinterlegt ist', () => {
    const verdict = bikeVerdict([item('unknown', null, 'Sattel', '')]);
    expect(verdict.lead).toBe('Für die eingetragenen Teile ist noch keine Lebensdauer hinterlegt.');
  });
});
