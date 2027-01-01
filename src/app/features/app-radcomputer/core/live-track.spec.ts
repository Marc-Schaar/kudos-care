import { buildRoute } from '../nav/route-builder';
import { haversine } from './geo';
import { HIDE_START_M, LatLon, LiveTrack } from './live-track';
import { TrackPoint } from './models';

const M_PER_DEG = 111_195;

/** Punkte alle 10 m vom Start aus, `bearing` in Grad. */
function ride(start: LatLon, bearing: number, meters: number): TrackPoint[] {
  const rad = (bearing * Math.PI) / 180;
  return Array.from({ length: meters / 10 + 1 }, (_, i) => {
    const d = i * 10;
    const lat = start[0] + (d * Math.cos(rad)) / M_PER_DEG;
    const lon = start[1] + (d * Math.sin(rad)) / (M_PER_DEG * Math.cos((start[0] * Math.PI) / 180));
    return [i, lat, lon, null, d, null, null, null];
  });
}

const DOOR: LatLon = [51.04731, 7.01266];

describe('LiveTrack', () => {
  it('zeigt nichts aus der Umgebung des Starts, in keiner Richtung', () => {
    for (let bearing = 0; bearing < 360; bearing += 30) {
      const track = new LiveTrack();
      track.extend(ride(DOOR, bearing, 2000));
      for (const [lat, lon] of track.points) {
        expect(haversine(DOOR[0], DOOR[1], lat, lon)).toBeGreaterThanOrEqual(HIDE_START_M);
      }
      expect(track.points.length).toBeGreaterThan(20);
    }
  });

  it('verrät die Haustür auch nicht als Mitte mehrerer Fahrten', () => {
    const starts = [0, 90, 180, 270].map((bearing) => {
      const track = new LiveTrack();
      track.extend(ride(DOOR, bearing, 2000));
      return track.points[0];
    });
    // Nord gegen Süd, Ost gegen West: die Mitte liegt neben der Tür.
    const lat = (starts[0][0] + starts[2][0]) / 2;
    const lon = (starts[1][1] + starts[3][1]) / 2;
    expect(haversine(DOOR[0], DOOR[1], lat, lon)).toBeGreaterThan(50);
  });

  it('dünnt aus und kommt nach einem Neuladen auf dieselbe Spur', () => {
    const track = ride(DOOR, 45, 3000);
    const whole = new LiveTrack();
    whole.extend(track);
    const pieces = new LiveTrack();
    pieces.extend(track.slice(0, 120));
    pieces.extend(track);
    expect(pieces.points).toEqual(whole.points);
    const [a, b] = whole.points;
    expect(haversine(a[0], a[1], b[0], b[1])).toBeGreaterThanOrEqual(49);
  });

  it('zeigt lieber nichts, solange der Start unbekannt ist', () => {
    expect(new LiveTrack().hides(51, 7)).toBe(true);
  });

  it('nimmt auch der geplanten Strecke den Start, das Ziel bleibt', () => {
    const points = ride(DOOR, 90, 5000).map(([, lat, lon]) => [lat!, lon!] as LatLon);
    const track = new LiveTrack();
    track.extend(ride(DOOR, 90, 20));
    const line = track.routeLine(buildRoute('', points, { cues: [] }));
    expect(haversine(DOOR[0], DOOR[1], ...line[0])).toBeGreaterThanOrEqual(HIDE_START_M);
    expect(haversine(...points.at(-1)!, ...line.at(-1)!)).toBeLessThan(2);
    expect(line.length).toBeLessThan(200);
  });
});
