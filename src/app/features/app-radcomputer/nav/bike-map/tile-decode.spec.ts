import Pbf from 'pbf';

import { decodeTile, roadKey, roadLabels } from './tile-decode';
import { upright } from './draw-bike-map';

type Props = Record<string, string>;
interface TestFeature {
  type: 1 | 2;
  props: Props;
  points: [number, number][];
}

/** Schreibt eine Kachel im Mapbox-Format, gerade genug für die Tests hier. */
function encode(layers: Record<string, TestFeature[]>): ArrayBuffer {
  const pbf = new Pbf();
  for (const [name, features] of Object.entries(layers)) {
    const keys: string[] = [];
    const values: string[] = [];
    const index = (list: string[], entry: string): number =>
      list.includes(entry) ? list.indexOf(entry) : list.push(entry) - 1;
    pbf.writeMessage(
      3,
      (_, out) => {
        out.writeVarintField(15, 2);
        out.writeStringField(1, name);
        for (const f of features) {
          out.writeMessage(
            2,
            (__, o) => {
              o.writePackedVarint(
                2,
                Object.entries(f.props).flatMap(([k, v]) => [index(keys, k), index(values, v)]),
              );
              o.writeVarintField(3, f.type);
              const zig = (n: number): number => (n << 1) ^ (n >> 31);
              const geometry: number[] = [];
              let [x, y] = [0, 0];
              f.points.forEach(([px, py], i) => {
                if (i === 0) geometry.push((1 << 3) | 1);
                if (i === 1) geometry.push(((f.points.length - 1) << 3) | 2);
                geometry.push(zig(px - x), zig(py - y));
                [x, y] = [px, py];
              });
              o.writePackedVarint(4, geometry);
            },
            null,
          );
        }
        for (const k of keys) out.writeStringField(3, k);
        for (const v of values) out.writeMessage(4, (val, o) => o.writeStringField(1, val), v);
        out.writeVarintField(5, 4096);
      },
      null,
    );
  }
  return new Uint8Array(pbf.finish()).buffer;
}

describe('Wege auf der Karte', () => {
  it.each([
    [{ class: 'path', subclass: 'cycleway' }, 'cycle'],
    [{ class: 'path', subclass: 'cycleway', surface: 'unpaved' }, 'cycleRough'],
    [{ class: 'path', subclass: 'path', bicycle: 'designated' }, 'cycle'],
    [{ class: 'path', subclass: 'footway', bicycle: 'yes' }, 'cycle'],
    // In der Fußgängerzone darf man fahren, ein Radweg ist sie nicht.
    [{ class: 'path', subclass: 'pedestrian', bicycle: 'yes' }, 'foot'],
    [{ class: 'path', subclass: 'steps' }, 'foot'],
    [{ class: 'path', subclass: 'path' }, 'path'],
    [{ class: 'minor', surface: 'unpaved' }, 'track'],
    [{ class: 'minor', surface: 'paved' }, 'minor'],
    [{ class: 'secondary' }, 'main'],
    [{ class: 'motorway' }, 'motorway'],
    [{ class: 'motorway', brunnel: 'tunnel' }, 'tunnel'],
    [{ class: 'service', service: 'driveway' }, 'lot'],
    [{ class: 'rail', subclass: 'rail', service: 'yard' }, null],
    [{ class: 'transit', subclass: 'tram' }, 'rail'],
    [{ class: 'transit', subclass: 'subway' }, null],
    [{ class: 'ferry' }, null],
  ])('%o → %s', (props, key) => {
    expect(roadKey(props)).toBe(key);
  });

  it('beschriftet eine lange Straße mehrmals, eine kurze gar nicht', () => {
    expect(roadLabels('Allee', [0, 100, 3600, 100], 1)).toHaveLength(1);
    const winding = Array.from({ length: 37 }, (_, i) => [i * 100, i % 2 ? 120 : 100]).flat();
    expect(roadLabels('Allee', winding, 1)).toHaveLength(4);
    expect(roadLabels('Gasse', [0, 0, 60, 0], 1)).toEqual([]);
  });

  it('dreht Schrift nie auf den Kopf', () => {
    for (const deg of [0, 80, 100, 180, 260, 350, -120]) {
      expect(Math.abs(upright((deg * Math.PI) / 180))).toBeLessThanOrEqual(Math.PI / 2 + 1e-9);
    }
  });
});

describe('Kachel lesen', () => {
  it('nimmt Radwege, Namen, Orte und Trinkbrunnen heraus', () => {
    const tile = decodeTile(
      encode({
        transportation: [
          {
            type: 2,
            props: { class: 'path', subclass: 'cycleway' },
            points: [
              [0, 0],
              [500, 40],
            ],
          },
          {
            type: 2,
            props: { class: 'ferry' },
            points: [
              [0, 0],
              [500, 40],
            ],
          },
        ],
        transportation_name: [
          {
            type: 2,
            props: { class: 'minor', name: 'Limmatquai' },
            points: [
              [0, 9],
              [900, 9],
            ],
          },
        ],
        place: [{ type: 1, props: { class: 'village', name: 'Küsnacht' }, points: [[70, 80]] }],
        poi: [
          { type: 1, props: { class: 'drinking_water' }, points: [[10, 20]] },
          { type: 1, props: { class: 'bar' }, points: [[30, 40]] },
          // Im Rand der Kachel: die Nachbarkachel bringt ihn auch mit.
          { type: 1, props: { class: 'drinking_water' }, points: [[-5, 20]] },
        ],
      }),
    );
    expect(tile.shapes).toEqual({ cycle: [[0, 0, 500, 40]] });
    expect(tile.roads).toMatchObject([{ text: 'Limmatquai', room: 900, angle: 0 }]);
    expect(tile.places).toMatchObject([{ text: 'Küsnacht', x: 70, y: 80, town: true }]);
    expect(tile.taps).toEqual([10, 20]);
  });

  it('hält eine leere Antwort für eine leere Kachel', () => {
    expect(decodeTile(new ArrayBuffer(0))).toEqual({ shapes: {}, roads: [], places: [], taps: [] });
  });
});
