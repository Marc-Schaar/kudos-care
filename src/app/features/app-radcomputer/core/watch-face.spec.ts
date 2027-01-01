import { describe, expect, it } from 'vitest';

import { Cue, CueKind } from '../nav/nav-models';
import { WatchFace, buzzFor, readWatch, watchKey, watchRide } from './watch-face';

const cue = (kind: CueKind): Cue => ({ index: 1, dist: 100, kind, text: '' });

const face = (change: Partial<WatchFace> = {}): WatchFace => ({
  at: 1,
  phase: 'running',
  ride: 5,
  canStart: true,
  indoor: false,
  keep: true,
  time: '1:00',
  speed: '30',
  speedUnit: 'km/h',
  distance: '1,0',
  distanceUnit: 'km',
  lap: 1,
  ...change,
});

describe('Was die Uhr tippt', () => {
  it('kündigt mit einem Tipp an und zeigt die Richtung erst an der Abzweigung', () => {
    expect(buzzFor({ kind: 'soon', cue: cue('left') })).toBe('soon');
    expect(buzzFor({ kind: 'now', cue: cue('left') })).toBe('left');
    expect(buzzFor({ kind: 'now', cue: cue('sharp-right') })).toBe('right');
    expect(buzzFor({ kind: 'now', cue: cue('roundabout') })).toBe('ahead');
    expect(buzzFor({ kind: 'now', cue: cue('arrive') })).toBe('arrive');
  });

  it('meldet, wenn die Route verlassen ist und wenn man sie wieder hat', () => {
    expect(buzzFor({ kind: 'off' })).toBe('off');
    expect(buzzFor({ kind: 'back' })).toBe('back');
  });
});

describe('Was sofort an die Uhr muss', () => {
  const sign = { kind: 'left', off: false, near: false, distance: '900 m', text: 'Links' } as const;

  it('sind neue Zustände, nicht neue Zahlen', () => {
    const before = watchKey(face({ sign }));
    expect(
      watchKey(face({ at: 2, speed: '31', time: '1:01', sign: { ...sign, distance: '890 m' } })),
    ).toBe(before);
    expect(watchKey(face({ sign: { ...sign, near: true } }))).not.toBe(before);
    expect(watchKey(face({ sign, lap: 2 }))).not.toBe(before);
    expect(watchKey(face({ sign, phase: 'auto' }))).not.toBe(before);
  });

  it('und was über das Messen entscheidet, kommt auch später noch an', () => {
    expect(watchRide(face({ lap: 2, sign }))).toBe(watchRide(face()));
    expect(watchRide(face({ phase: 'idle', ride: undefined }))).not.toBe(watchRide(face()));
  });
});

describe('Was die Uhr erzählt', () => {
  it('versteht Gruß, Blick, Puls und Tasten', () => {
    expect(readWatch('{"kind":"hello"}')).toEqual({ kind: 'hello' });
    expect(readWatch('{"kind":"look","on":true}')).toEqual({ kind: 'look', on: true });
    expect(readWatch('{"kind":"heart","bpm":141.6,"at":7}')).toEqual({
      kind: 'heart',
      bpm: 142,
      at: 7,
    });
    expect(readWatch('{"kind":"do","command":"lap"}')).toEqual({ kind: 'do', command: 'lap' });
  });

  it('überhört Messfehler und was es nicht kennt', () => {
    for (const json of [
      '{"kind":"heart","bpm":0,"at":7}',
      '{"kind":"heart","bpm":400,"at":7}',
      '{"kind":"heart","bpm":"120","at":7}',
      '{"kind":"do","command":"reset"}',
      '{"kind":"battery","level":3}',
      'null',
      'kaputt',
    ])
      expect(readWatch(json), json).toBeNull();
  });
});
