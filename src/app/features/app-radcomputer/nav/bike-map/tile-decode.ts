import { VectorTile, VectorTileFeature } from '@mapbox/vector-tile';
import Pbf from 'pbf';

/** Einheiten je Kachelkante; andere Ausdehnungen werden beim Lesen darauf umgerechnet. */
export const EXTENT = 4096;

export type FillKey = 'built' | 'green' | 'forest' | 'water' | 'building';
export type LineKey =
  | 'stream'
  | 'river'
  | 'tunnel'
  | 'foot'
  | 'path'
  | 'track'
  | 'lot'
  | 'service'
  | 'minor'
  | 'side'
  | 'main'
  | 'motorway'
  | 'rail'
  | 'cycleRough'
  | 'cycle';
export type ShapeKey = FillKey | LineKey;

/** Ein Linienzug oder Ring als x, y, x, y, … */
export type Ring = number[];

export interface RoadLabel {
  text: string;
  x: number;
  y: number;
  /** Richtung der Straße an dieser Stelle (Bogenmaß, Norden oben) */
  angle: number;
  /** Länge der Straße in der Kachel: ein Name steht nur, wo er hineinpasst. */
  room: number;
  /** Kleiner = wichtiger */
  rank: number;
}

export interface PlaceLabel {
  text: string;
  x: number;
  y: number;
  rank: number;
  /** Stadt und Ort stehen in Versalien, Ortsteile klein. */
  town: boolean;
}

/** Was die Karte aus einer Kachel braucht. Alles andere (Häfen, Läden, Hausnummern) bleibt liegen. */
export interface BikeTile {
  shapes: Partial<Record<ShapeKey, Ring[]>>;
  roads: RoadLabel[];
  places: PlaceLabel[];
  /** Trinkbrunnen als x, y, x, y, … */
  taps: number[];
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');

/** Wege, auf denen man schiebt. Sie stehen erst da, wenn man ganz nah herangezoomt hat. */
const ON_FOOT = new Set(['footway', 'pedestrian', 'steps', 'corridor']);
/** Einfahrten und Parkplätze führen nirgendwohin. */
const DEAD_ENDS = new Set(['driveway', 'parking_aisle', 'drive-through']);
/** Abstellgleise: eine Fläche voller Striche, auf der man nichts findet. */
const YARD = new Set(['yard', 'siding', 'crossover']);

/** Welche Linie zeichnet diesen Weg? `null` = gar nicht. */
export function roadKey(p: Record<string, unknown>): LineKey | null {
  const kind = str(p['class']);
  const sub = str(p['subclass']);
  const rough = p['surface'] === 'unpaved';
  const bikes = str(p['bicycle']);
  const forBikes =
    sub === 'cycleway' ||
    (kind === 'path' &&
      (bikes === 'designated' || (bikes === 'yes' && sub !== 'pedestrian' && sub !== 'steps')));
  if (p['brunnel'] === 'tunnel' && kind !== 'service' && kind !== 'path') {
    return ['rail', 'transit'].includes(kind) ? null : 'tunnel';
  }
  if (forBikes) return rough ? 'cycleRough' : 'cycle';
  switch (kind) {
    case 'motorway':
    case 'trunk':
      return 'motorway';
    case 'primary':
    case 'secondary':
      return 'main';
    case 'tertiary':
      return rough ? 'track' : 'side';
    case 'minor':
    case 'busway':
      return rough ? 'track' : 'minor';
    case 'service':
      if (p['brunnel'] === 'tunnel') return null;
      return DEAD_ENDS.has(str(p['service'])) ? 'lot' : 'service';
    case 'track':
      return 'track';
    case 'path':
      if (sub === 'platform' || p['brunnel'] === 'tunnel') return null;
      return ON_FOOT.has(sub) ? 'foot' : 'path';
    case 'rail':
      return YARD.has(str(p['service'])) ? null : 'rail';
    case 'transit':
      // Straßenbahnschienen gehören auf eine Radkarte: in die Rille gerät man nur einmal.
      return sub === 'tram' ? 'rail' : null;
    default:
      return null;
  }
}

const ROAD_RANK: Partial<Record<LineKey, number>> = {
  main: 0,
  side: 1,
  cycle: 2,
  cycleRough: 2,
  motorway: 3,
  minor: 4,
  track: 6,
  service: 7,
  path: 8,
  foot: 10,
  lot: 10,
};

const PLACE_RANK: Record<string, number> = {
  city: 0,
  town: 1,
  village: 2,
  suburb: 3,
  hamlet: 4,
  quarter: 5,
  neighbourhood: 6,
};

const GREEN_LANDUSE = new Set(['cemetery', 'pitch', 'playground', 'golf_course', 'zoo']);

/** Abstand zwischen zwei Stellen, an denen derselbe Straßenname stehen kann (Kacheleinheiten). */
const LABEL_EVERY = 900;
/** Kürzere Straßenstücke tragen auch ganz nah herangezoomt keinen Namen. */
const MIN_ROOM = 120;

/** Liest eine Kachel im OpenMapTiles-Schema. Eine leere Antwort ist eine leere Kachel (Meer). */
export function decodeTile(bytes: ArrayBuffer): BikeTile {
  const out: BikeTile = { shapes: {}, roads: [], places: [], taps: [] };
  if (!bytes.byteLength) return out;
  const tile = new VectorTile(new Pbf(new Uint8Array(bytes)));

  const each = (layer: string, use: (feature: VectorTileFeature) => void): void => {
    const source = tile.layers[layer];
    for (let i = 0; i < (source?.length ?? 0); i++) use(source.feature(i));
  };
  const rings = (feature: VectorTileFeature): Ring[] => {
    const k = EXTENT / feature.extent;
    return feature.loadGeometry().map((line) => {
      const ring: Ring = [];
      for (const p of line) ring.push(p.x * k, p.y * k);
      return ring;
    });
  };
  const add = (key: ShapeKey, feature: VectorTileFeature): void => {
    (out.shapes[key] ??= []).push(...rings(feature));
  };

  each('landuse', (f) => {
    const kind = str(f.properties['class']);
    if (kind === 'residential') add('built', f);
    else if (GREEN_LANDUSE.has(kind)) add('green', f);
  });
  each('landcover', (f) => {
    const kind = str(f.properties['class']);
    if (kind === 'wood') add('forest', f);
    else if (kind === 'grass' || kind === 'wetland') add('green', f);
  });
  each('water', (f) => {
    if (f.properties['brunnel'] !== 'tunnel') add('water', f);
  });
  each('waterway', (f) => {
    if (f.properties['brunnel'] === 'tunnel') return;
    add(['river', 'canal'].includes(str(f.properties['class'])) ? 'river' : 'stream', f);
  });
  each('building', (f) => add('building', f));
  each('transportation', (f) => {
    // Plätze und Brücken kommen auch als Fläche, hier zählen die Wege.
    const key = f.type === 2 ? roadKey(f.properties) : null;
    if (key) add(key, f);
  });
  each('transportation_name', (f) => {
    const text = str(f.properties['name']) || str(f.properties['ref']);
    const key = text && f.type === 2 ? roadKey(f.properties) : null;
    if (!key) return;
    for (const ring of rings(f)) out.roads.push(...roadLabels(text, ring, ROAD_RANK[key] ?? 9));
  });
  each('place', (f) => {
    const kind = str(f.properties['class']);
    const text = str(f.properties['name']);
    const rank = PLACE_RANK[kind];
    if (!text || rank === undefined) return;
    const [x, y] = rings(f)[0];
    out.places.push({ text, x, y, rank, town: rank < 3 });
  });
  each('poi', (f) => {
    if (f.properties['class'] !== 'drinking_water') return;
    const [x, y] = rings(f)[0];
    // Kacheln überlappen am Rand, sonst stünde derselbe Brunnen zweimal da.
    if (x >= 0 && y >= 0 && x < EXTENT && y < EXTENT) out.taps.push(x, y);
  });
  return out;
}

/** Stellen für den Namen: an geraden Stücken entlang der Straße, mit Abstand zueinander. */
export function roadLabels(text: string, ring: Ring, rank: number): RoadLabel[] {
  const pieces: { x: number; y: number; angle: number; len: number; at: number }[] = [];
  let room = 0;
  for (let i = 2; i < ring.length; i += 2) {
    const dx = ring[i] - ring[i - 2];
    const dy = ring[i + 1] - ring[i - 1];
    const len = Math.hypot(dx, dy);
    if (!len) continue;
    pieces.push({
      x: ring[i - 2] + dx / 2,
      y: ring[i - 1] + dy / 2,
      angle: Math.atan2(dy, dx),
      len,
      at: room + len / 2,
    });
    room += len;
  }
  if (room < MIN_ROOM) return [];
  const labels: RoadLabel[] = [];
  const spots = Math.max(1, Math.round(room / LABEL_EVERY));
  for (let s = 0; s < spots; s++) {
    const from = (room * s) / spots;
    const to = (room * (s + 1)) / spots;
    // Das längste Stück im Abschnitt ist das geradeste, dort liegt die Schrift am besten.
    let best: (typeof pieces)[number] | null = null;
    for (const p of pieces) if (p.at >= from && p.at < to && p.len > (best?.len ?? 0)) best = p;
    if (!best || best.x < 0 || best.y < 0 || best.x >= EXTENT || best.y >= EXTENT) continue;
    labels.push({ text, x: best.x, y: best.y, angle: best.angle, room, rank });
  }
  return labels;
}
