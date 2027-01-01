import { AeroPosition, AeroPositionKey } from './models';

export const POSITION_NAMES: Record<AeroPositionKey, string> = {
  hoods: $localize`Bremsgriffe`,
  drops: $localize`Unterlenker`,
  tops: $localize`Oberlenker`,
  aerobars: $localize`Aufleger`,
};
export const POSITION_KEYS = Object.keys(POSITION_NAMES) as AeroPositionKey[];
export const DEFAULT_POSITIONS: AeroPosition[] = [
  { key: 'hoods', name: POSITION_NAMES.hoods },
  { key: 'drops', name: POSITION_NAMES.drops },
];

/** Die Positionen aus den Einstellungen, ohne Doppelte; leer = Vorgabe. */
export function effectivePositions(
  list: readonly AeroPosition[] | null | undefined,
): AeroPosition[] {
  const seen = new Set<string>();
  const own = (list ?? []).filter(
    (p) => POSITION_KEYS.includes(p.key) && !seen.has(p.key) && seen.add(p.key),
  );
  return own.length
    ? own.slice(0, 4).map((p) => ({ key: p.key, name: p.name.trim() || POSITION_NAMES[p.key] }))
    : DEFAULT_POSITIONS;
}
