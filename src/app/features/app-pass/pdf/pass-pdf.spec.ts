/// <reference types="node" />
import { readFile } from 'node:fs/promises';

import { care, part, passEvent, place, sheetOf } from '../utils/sheet.fixture';
import { printable } from './paper';
import { passPdf } from './pass-pdf';

const pagesOf = async (file: File): Promise<number> =>
  ((await file.text()).match(/\/Type \/Page\b/g) ?? []).length;

describe('passPdf', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', async (url: URL) => {
      const name = url.pathname.split('/').pop();
      return new Response(new Uint8Array(await readFile(`public/fonts/${name}`)));
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('macht aus dem Pass eine Datei, die wie das Rad heißt', async () => {
    const file = await passPdf(
      sheetOf({
        title: 'Canyon / Grizl: CF',
        places: [place('antrieb', { parts: [part('Kette')], care: [care('Wachs')] })],
        events: [passEvent()],
      }),
      'https://example.org/pass/abc',
    );
    expect(file.name).toBe('Rad-Pass-Canyon-Grizl-CF-2027-01-01.pdf');
    expect(file.type).toBe('application/pdf');
    expect((await file.text()).startsWith('%PDF')).toBe(true);
    expect(await pagesOf(file)).toBe(2);
  });

  it('kommt ohne Teile und Verlauf mit einem Blatt aus', async () => {
    const file = await passPdf(sheetOf({ entries: { total: 0, on_time: 0 } }));
    expect(await pagesOf(file)).toBe(1);
  });

  it('bricht lange Listen auf weitere Seiten um', async () => {
    const places = Array.from({ length: 12 }, (_, i) =>
      place(`Ort ${i}`, { parts: Array.from({ length: 8 }, (_, n) => part(`Teil ${n}`)) }),
    );
    expect(await pagesOf(await passPdf(sheetOf({ places })))).toBeGreaterThan(3);
  });
});

describe('printable', () => {
  it('lässt weg, was die Schrift nicht kennt', () => {
    expect(printable('🚲 Żółty Größe')).toBe('Żółty Größe');
    expect(printable('12\u202f839 km')).toBe('12\u00a0839 km');
    expect(printable('自行车')).toBe('');
  });
});
