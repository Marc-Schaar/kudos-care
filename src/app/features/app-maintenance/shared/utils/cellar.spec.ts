import { describe, expect, it } from 'vitest';
import { AssembliesResponse, BikeAssembly, ComponentSlot } from '../../models/maintenance.models';
import { retiredParts, spareParts } from './cellar';

function slot(id: number, spare: string[] = [], retired: [string, string][] = []): ComponentSlot {
  return {
    id,
    display_name: 'Bremsbeläge',
    spare_components: spare.map((label, i) => ({ id: id * 10 + i, label })),
    retired_components: retired.map(([label, retired_at], i) => ({
      id: id * 100 + i,
      label,
      retired_at,
    })),
  } as unknown as ComponentSlot;
}

const assembly = (id: number, slots: ComponentSlot[], is_retired = false) =>
  ({ id, slots, is_retired }) as BikeAssembly;

const garage = (parts: Partial<AssembliesResponse>) =>
  ({
    assemblies: [],
    parked_assemblies: [],
    retired_assemblies: [],
    ungrouped_slots: [],
    ...parts,
  }) as unknown as AssembliesResponse;

describe('Einzelne Teile im Keller', () => {
  it('zeigt auch Teile, deren Baugruppe noch da ist, Heimatlose zuerst', () => {
    const parts = spareParts(
      garage({
        assemblies: [assembly(1, [slot(1, ['SwissStop'])])],
        parked_assemblies: [assembly(2, [slot(2, ['Conti'])])],
        retired_assemblies: [assembly(3, [slot(3, ['Schwalbe'])], true)],
        ungrouped_slots: [slot(4, ['Bremsbeläge'])],
      }),
    );
    expect(parts.map((part) => [part.product, part.homeless])).toEqual([
      ['Schwalbe', true],
      ['SwissStop', false],
      ['Conti', false],
      // Ohne Marke heißt das Teil wie sein Platz; das steht schon als Name da.
      ['', false],
    ]);
  });

  it('führt einzeln Ausgemustertes auf, zuletzt Ausgemustertes zuerst', () => {
    const parts = retiredParts(
      garage({
        assemblies: [
          assembly(1, [
            slot(
              1,
              [],
              [
                ['A', '2026-03-01'],
                ['B', '2026-10-01'],
              ],
            ),
          ]),
        ],
        // Ging mit seinem Laufrad und kommt mit ihm zurück.
        retired_assemblies: [assembly(3, [slot(3, [], [['C', '2026-11-01']])], true)],
      }),
    );
    expect(parts.map((part) => part.product)).toEqual(['B', 'A']);
  });
});
