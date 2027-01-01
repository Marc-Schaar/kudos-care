import { BikeBrakes, BikeType, BrakeType, defaultBrakes } from '../../models/maintenance.models';

/** Mit Zug oder hydraulisch sieht man von der Seite nicht, beide zeigen dasselbe Bild. */
const imageKey = (brake: BrakeType): string => (brake === 'disc_cable' ? 'disc' : brake);

/** Die zwei Bilder, aus denen das Rad besteht. Hinten zuerst: die vordere Hälfte überdeckt die Naht. */
export function bikeHalves(type: BikeType, brakes?: BikeBrakes): [rear: string, front: string] {
  const { rear, front } = brakes ?? defaultBrakes(type);
  const base = `bike-illustrations/${type}`;
  return [`${base}-rear-${imageKey(rear)}.webp`, `${base}-front-${imageKey(front)}.webp`];
}
