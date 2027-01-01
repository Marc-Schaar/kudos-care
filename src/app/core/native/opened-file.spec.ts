import { afterEach, describe, expect, it, vi } from 'vitest';

import { makeFit, makeGpx, makeTcx } from '../../features/app-activity/models/archive-samples';

const { deleteFile } = vi.hoisted(() => ({ deleteFile: vi.fn() }));
vi.mock('@capacitor/filesystem', () => ({ Filesystem: { deleteFile } }));

import { isFileUrl, readOpenedFile } from './opened-file';

const START = '2024-05-02T08:00:00Z';

describe('readOpenedFile', () => {
  afterEach(() => vi.unstubAllGlobals());

  const open = (url: string, content: string | Uint8Array<ArrayBuffer>, status = 200) => {
    vi.stubGlobal('fetch', async () => ({
      ok: status === 200,
      status,
      blob: async () => new Blob([content]),
    }));
    return readOpenedFile(url);
  };

  it('behält den Namen und räumt die Kopie von iOS weg', async () => {
    const url = 'file:///private/var/Documents/Inbox/Rund%20um%20Bonn.gpx';
    expect((await open(url, makeGpx(START))).name).toBe('Rund um Bonn.gpx');
    await vi.waitFor(() => expect(deleteFile).toHaveBeenCalledWith({ path: url }));
  });

  it('benennt nach dem Inhalt, wenn Android nur eine Nummer nennt', async () => {
    const url = 'content://com.android.providers.downloads.documents/document/msf%3A42';
    expect((await open(url, makeFit({ start: START }))).name).toBe('fahrt.fit');
    expect((await open(url, makeTcx(START))).name).toBe('fahrt.tcx');
    expect((await open(url, makeGpx(START))).name).toBe('fahrt.gpx');
  });

  it('meldet, wenn es die Datei nicht mehr gibt', async () => {
    await expect(open('content://x/1', '', 404)).rejects.toThrow();
  });
});

describe('isFileUrl', () => {
  it('unterscheidet Dateien von Links', () => {
    expect(isFileUrl('content://x/1')).toBe(true);
    expect(isFileUrl('file:///x.gpx')).toBe(true);
    expect(isFileUrl('https://kudoscare.marc-schaar.com/app/login/link')).toBe(false);
  });
});
