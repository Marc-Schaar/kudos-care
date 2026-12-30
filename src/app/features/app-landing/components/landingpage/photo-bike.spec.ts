import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BikePose, PhotoBike } from './photo-bike';

/**
 * jsdom zeichnet nicht. Geprüft wird deshalb nur, was die Seite am Leben hält: ohne Bilder bleibt
 * die Zeichnung stehen, und wenn sich nichts mehr bewegt, meldet das Rad das auch, sonst liefe
 * der rAF-Loop der Landing-Page für immer.
 */
describe('PhotoBike', () => {
  let drawing: HTMLElement;
  let photo: HTMLElement;
  let bike: PhotoBike;
  let requested: string[];
  let drawn: { src: string; alpha: number; sx: number; sy: number; angle: number }[];
  let failing: (src: string) => boolean;

  const pose = (change: Partial<BikePose> = {}): BikePose => ({
    x: 0,
    y: 0,
    scale: 0.5,
    edgeX: 600,
    wheelDeg: 0,
    crankDeg: 0,
    chainTravel: 0,
    dirt: 0,
    chainColor: '#c8f060',
    wet: 0,
    ...change,
  });

  /** Zeichnet Bild für Bild, bis Ruhe ist. Liefert die Zahl der Bilder. */
  const settle = (target: BikePose): number => {
    for (let frame = 1; frame <= 2000; frame++) {
      if (!bike.draw(16, target)) return frame;
    }
    return Infinity;
  };

  const load = async (small = false): Promise<void> => {
    await bike.load(small, () => undefined);
    bike.resize(1200, 800);
  };

  beforeEach(() => {
    requested = [];
    drawn = [];
    failing = () => false;

    class FakeImage {
      src = '';
      naturalWidth = 2652;
      decode(): Promise<void> {
        requested.push(this.src);
        return failing(this.src) ? Promise.reject(new Error('404')) : Promise.resolve();
      }
    }
    class FakePath {
      moveTo(): void {}
      lineTo(): void {}
      closePath(): void {}
    }
    vi.stubGlobal('Image', FakeImage);
    vi.stubGlobal('Path2D', FakePath);

    const gradient = { addColorStop: () => undefined };
    let angle = 0;
    const turns: number[] = [];
    const context = new Proxy({ globalAlpha: 1 } as Record<string, unknown>, {
      get: (state, key: string) => {
        if (key in state) return state[key];
        if (key === 'save') return () => turns.push(angle);
        if (key === 'restore') return () => (angle = turns.pop() ?? 0);
        if (key === 'rotate') return (by: number) => (angle += by);
        if (key === 'createLinearGradient') return () => gradient;
        if (key === 'drawImage') {
          return (image: { src?: string }, sx: number, sy: number) =>
            image.src &&
            drawn.push({ src: image.src, alpha: state['globalAlpha'] as number, sx, sy, angle });
        }
        return () => undefined;
      },
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never);

    drawing = document.createElement('div');
    photo = document.createElement('div');
    bike = new PhotoBike(document.createElement('canvas'), { drawn: [drawing], photo: [photo] });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('lässt die Zeichnung stehen, wenn die Bilder ausbleiben', async () => {
    failing = () => true;
    await load();
    expect(bike.draw(16, pose())).toBe(false);
    expect(drawing.style.visibility).toBe('');
    expect(photo.style.visibility).toBe('');
    expect(drawn).toEqual([]);
  });

  it('zeigt kein halbes Foto, wenn ein Bild der Landschaft fehlt', async () => {
    failing = (src) => src.includes('land-trees');
    await load();
    expect(bike.draw(16, pose())).toBe(false);
    expect(drawing.style.visibility).toBe('');
    expect(photo.style.visibility).toBe('');
    expect(drawn).toEqual([]);
  });

  it('zeigt das saubere Rad weiter, wenn nur das dreckige fehlt', async () => {
    failing = (src) => src.includes('dirty');
    await load();
    bike.draw(Infinity, pose({ dirt: 1 }));
    expect(drawn.length).toBeGreaterThan(0);
    expect(drawn.every((part) => part.src.includes('clean'))).toBe(true);
    const frame = drawn.filter((part) => part.sx === 0 && part.sy === 0);
    expect(frame.map((part) => part.alpha)).toEqual([1, 1]);
  });

  it('nimmt am Telefon die kleinen Bilder', async () => {
    await load(true);
    expect(requested).toContain('landing/bike-clean-m.webp');
    expect(requested).toContain('landing/land-road-m.webp');
    expect(requested.every((src) => src.endsWith('-m.webp') || src.includes('post'))).toBe(true);
  });

  it('blendet die Zeichnung erst aus, wenn das Foto ganz steht', async () => {
    await load();
    bike.draw(16, pose());
    expect(drawing.style.visibility).toBe('');
    expect(drawing.style.clipPath).toContain('inset');
    expect(photo.style.visibility).toBe('visible');
    expect(photo.style.clipPath).toContain('inset');
    settle(pose());
    expect(drawing.style.visibility).toBe('hidden');
    expect(drawing.style.clipPath).toBe('');
    expect(photo.style.clipPath).toBe('');
  });

  /** Eingebranntes Licht drehte sich mit und sah aus wie eine Unwucht (turning.py). */
  it('dreht Räder und Kurbel, aber nicht ihr Licht', async () => {
    await load();
    drawn = [];
    bike.draw(Infinity, pose({ wheelDeg: 90, crankDeg: 40 }));
    const at = (sx: number, sy: number) =>
      drawn.filter((part) => part.sx === sx && part.sy === sy).map((part) => part.angle);
    const turned = (deg: number) => expect.closeTo((deg * Math.PI) / 180, 6);
    expect(at(1682, 0)).toEqual([turned(90), turned(90)]);
    expect(at(384, 1200)).toEqual([turned(90)]);
    // hinterer Kurbelarm, Kurbel, vorderer Arm noch einmal vor der Kette
    expect(at(0, 1200)).toEqual([turned(220), turned(40), turned(40)]);
    // Schatten: Räder, Kassette, Kettenblatt
    expect(at(2174, 978)).toEqual([0, 0]);
    expect(at(1100, 1200)).toEqual([0]);
    expect(at(1320, 1200)).toEqual([0]);
  });

  it('überspringt bei `Infinity` alle Übergänge', async () => {
    await load();
    expect(bike.draw(Infinity, pose({ wet: 1, dirt: 1, chainColor: '#f43f5e' }))).toBe(false);
    expect(drawing.style.visibility).toBe('hidden');
  });

  it('kommt nach Regen, Fahrt und Farbwechsel zur Ruhe', async () => {
    await load();
    for (let i = 0; i < 60; i++) {
      bike.draw(16, pose({ wet: 1, wheelDeg: i * 20, chainColor: '#f43f5e' }));
    }
    expect(settle(pose({ wheelDeg: 1180 }))).toBeLessThan(600);
  });

  it('blendet das dreckige Rad über das saubere', async () => {
    await load();
    drawn = [];
    bike.draw(Infinity, pose({ dirt: 0.4 }));
    const dirty = drawn.filter((part) => part.src.includes('dirty'));
    expect(dirty.length).toBeGreaterThan(0);
    expect(dirty.every((part) => part.alpha === 0.4)).toBe(true);
  });
});
