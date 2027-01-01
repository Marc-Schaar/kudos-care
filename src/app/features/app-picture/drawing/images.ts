import { bikeHalves } from '../../app-maintenance/components/bike-art/bike-halves';
import { PictureBike } from '../models/ride-picture';
import { Forest } from './forest';

/** Die Bilder, aus denen das Bild entsteht. Fehlt eins, bleibt es weg, das Bild entsteht trotzdem. */
export interface PictureImages {
  ridge: Forest | null;
  trees: Forest | null;
  road: HTMLImageElement | null;
  room: HTMLImageElement | null;
  bike: readonly HTMLImageElement[];
}

export function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

export async function loadPictureImages(
  bike: PictureBike,
  indoor: boolean,
): Promise<PictureImages> {
  const [ridge, trees, road, room, ...halves] = await Promise.all([
    indoor ? null : loadImage('/landing/land-wood.webp'),
    indoor ? null : loadImage('/landing/land-trees.webp'),
    indoor ? null : loadImage('/landing/land-road.webp'),
    indoor ? loadImage('/workshop/room.webp') : null,
    ...bikeHalves(bike.type, bike.brakes).map((src) => loadImage(src)),
  ]);
  return {
    ridge: ridge && Forest.from(ridge),
    trees: trees && Forest.from(trees),
    road,
    room,
    // Ein halbes Rad ist keins.
    bike: halves.every((half) => half !== null) ? halves : [],
  };
}
