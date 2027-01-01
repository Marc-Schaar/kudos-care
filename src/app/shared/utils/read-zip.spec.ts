import { describe, expect, it } from 'vitest';

import { makeZip, nodeBlob, pack } from '../../features/app-activity/models/archive-samples';
import { NotAZip, readZip, unpack } from './read-zip';

const LONG = 'Kette geölt, dann Regen. '.repeat(200);

async function contents(zip: Uint8Array<ArrayBuffer>) {
  const entries = await readZip(await nodeBlob(zip));
  return Promise.all(
    entries.map(async (entry) => [entry.name, entry.size, await (await entry.read()).text()]),
  );
}

describe('readZip', () => {
  it('packt gepackte Einträge aus, mit Umlauten im Namen', async () => {
    const zip = await makeZip({ 'Aktivitäten/a.gpx': LONG, 'b.txt': 'kurz' });
    expect(zip.length).toBeLessThan(LONG.length);
    expect(await contents(zip)).toEqual([
      ['Aktivitäten/a.gpx', new TextEncoder().encode(LONG).length, LONG],
      ['b.txt', 4, 'kurz'],
    ]);
  });

  it('liest ungepackte Einträge und große Archive (ZIP64)', async () => {
    const files = { 'a.fit': 'eins', 'b.fit': 'zwei' };
    const expected = [
      ['a.fit', 4, 'eins'],
      ['b.fit', 4, 'zwei'],
    ];
    expect(await contents(await makeZip(files, { stored: true }))).toEqual(expected);
    expect(await contents(await makeZip(files, { large: true }))).toEqual(expected);
  });

  it('überspringt Ordner', async () => {
    const entries = await readZip(await nodeBlob(await makeZip({ 'ordner/': '', 'a.gpx': 'x' })));
    expect(entries.map((entry) => entry.name)).toEqual(['a.gpx']);
  });

  it('sagt, wenn es kein Archiv ist oder eins, das abbricht', async () => {
    const zip = await makeZip({ 'a.gpx': LONG });
    await expect(readZip(await nodeBlob('kein Archiv'))).rejects.toBeInstanceOf(NotAZip);
    await expect(readZip(await nodeBlob(zip.slice(0, 60)))).rejects.toBeInstanceOf(NotAZip);
  });

  it('packt einzelne .gz-Dateien aus', async () => {
    const packed = await nodeBlob(await pack(LONG, 'gzip'));
    expect(await (await unpack(packed)).text()).toBe(LONG);
  });
});
