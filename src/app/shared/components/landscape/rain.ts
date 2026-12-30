/** Kleiner Zufallsgenerator mit festem Start: der Regen sieht bei jedem Aufruf gleich aus. */
function mulberry32(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Schräge Tropfen als ein einziger SVG-Pfad. */
export function rainPath(width: number, height: number, drops = 230, seed = 11): string {
  const random = mulberry32(seed);
  let path = '';
  for (let i = 0; i < drops; i++) {
    const length = 9 + random() ** 2 * 34;
    const x = random() * width;
    const y = random() * height;
    path += `M${x.toFixed(1)} ${y.toFixed(1)}l${(-length * 0.2).toFixed(1)} ${length.toFixed(1)}`;
  }
  return path;
}
