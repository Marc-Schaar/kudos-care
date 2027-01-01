import { cameraAt } from '../../../app-radcomputer/nav/map-camera';
import { LatLon } from '../../models/live.models';
import { along, between } from './follow';

describe('along', () => {
  const path: LatLon[] = [
    [51, 7],
    [51.01, 7],
    [51.04, 7],
  ];

  it('geht nach Strecke, nicht nach Punkten', () => {
    const half = along(path, 0.5);
    expect(half.at[0]).toBeCloseTo(51.02, 4);
    expect(half.passed).toBe(1);
  });

  it('beginnt vorn und endet genau am Ziel', () => {
    expect(along(path, 0)).toEqual({ at: [51, 7], passed: 0 });
    expect(along(path, 1).at[0]).toBeCloseTo(51.04, 6);
    expect(along([[51, 7]], 0.3)).toEqual({ at: [51, 7], passed: 0 });
  });

  it('bleibt auf doppelten Punkten nicht hängen', () => {
    const twice: LatLon[] = [
      [51, 7],
      [51, 7],
      [51.01, 7],
    ];
    expect(along(twice, 1).at[0]).toBeCloseTo(51.01, 6);
  });
});

describe('between', () => {
  const from = cameraAt(51, 7, 10);
  const to = cameraAt(51.1, 7.2, 15);

  it('beginnt und endet genau auf den beiden Kameras', () => {
    expect(between(from, to, 0)).toEqual(from);
    const end = between(from, to, 1);
    expect(end.x).toBeCloseTo(to.x, 9);
    expect(end.zoom).toBe(15);
  });

  it('ist beim Heranfliegen früh über dem Ziel, damit es im Bild bleibt', () => {
    const half = between(from, to, 0.5);
    expect((half.x - from.x) / (to.x - from.x)).toBeGreaterThan(0.8);
  });

  it('verschiebt auf gleicher Stufe gleichmäßig', () => {
    const half = between(from, { ...to, zoom: 10 }, 0.5);
    expect(half.x).toBeCloseTo((from.x + to.x) / 2, 9);
  });
});
