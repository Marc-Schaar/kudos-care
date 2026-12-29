import {
  AssembliesResponse,
  BikeAssembly,
  BikeComponent,
  ComponentSlot,
} from '../../models/maintenance.models';
import { liveAssemblies } from './utils';

/** Ein einzelnes Teil, das gerade nirgends montiert ist. */
export interface CellarPart {
  component: BikeComponent;
  slot: ComponentSlot;
  assembly: BikeAssembly | null;
  /** Wie es heißt: "Bremsbeläge vorne". */
  name: string;
  /** Marke und Modell, leer ohne Angabe. */
  product: string;
  /** Seine Baugruppe ist ausgemustert: es braucht erst einen neuen Platz. */
  homeless: boolean;
}

function parts(
  assembly: BikeAssembly | null,
  slots: ComponentSlot[],
  pick: (slot: ComponentSlot) => BikeComponent[],
): CellarPart[] {
  return slots.flatMap((slot) =>
    pick(slot).map((component) => ({
      component,
      slot,
      assembly,
      name: slot.display_name,
      product: component.label === slot.display_name ? '' : component.label,
      homeless: assembly?.is_retired ?? false,
    })),
  );
}

/** Alle guten Einzelteile, auch die, deren Platz es noch gibt. Heimatlose zuerst. */
export function spareParts(garage: AssembliesResponse): CellarPart[] {
  const spare = (slot: ComponentSlot) => slot.spare_components;
  return [
    ...garage.retired_assemblies.flatMap((a) => parts(a, a.slots, spare)),
    ...liveAssemblies(garage).flatMap((a) => parts(a, a.slots, spare)),
    ...parts(null, garage.ungrouped_slots, spare),
  ];
}

/**
 * Einzeln ausgemusterte Teile, zuletzt ausgemusterte zuerst. Was mit seiner Baugruppe ging, gehört
 * zu ihr und kommt mit ihr zurück; es steht hier nicht noch einmal.
 */
export function retiredParts(garage: AssembliesResponse): CellarPart[] {
  const retired = (slot: ComponentSlot) => slot.retired_components;
  return [
    ...liveAssemblies(garage).flatMap((a) => parts(a, a.slots, retired)),
    ...parts(null, garage.ungrouped_slots, retired),
  ].sort((a, b) => (b.component.retired_at ?? '').localeCompare(a.component.retired_at ?? ''));
}
