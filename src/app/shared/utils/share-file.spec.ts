import { Capacitor } from '@capacitor/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { canShareFiles, shareFile } from './share-file';

/** Die Plugins sind Stellvertreter für das Telefon, `vi.spyOn` findet an ihnen nichts. */
const phone = vi.hoisted(() => ({ writeFile: vi.fn(), share: vi.fn() }));
vi.mock('@capacitor/filesystem', () => ({
  Directory: { Cache: 'CACHE' },
  Filesystem: { writeFile: phone.writeFile },
}));
vi.mock('@capacitor/share', () => ({ Share: { share: phone.share } }));

const file = () => new File(['Bild'], 'fahrt.jpg', { type: 'image/jpeg' });

describe('Datei teilen', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  describe('im Browser', () => {
    const click = () => vi.spyOn(HTMLAnchorElement.prototype, 'click').mockReturnValue(undefined);

    beforeEach(() => {
      URL.createObjectURL = vi.fn(() => 'blob:x');
      URL.revokeObjectURL = vi.fn();
    });

    it('öffnet das Teilen-Menü', async () => {
      const share = vi.fn().mockResolvedValue(undefined);
      vi.stubGlobal('navigator', { share, canShare: () => true });
      expect(canShareFiles(file())).toBe(true);
      expect(await shareFile(file())).toBe('shared');
    });

    it('lädt nichts herunter, wenn jemand das Menü schließt', async () => {
      const clicked = click();
      const share = vi
        .fn()
        .mockRejectedValue(Object.assign(new Error('zu'), { name: 'AbortError' }));
      vi.stubGlobal('navigator', { share, canShare: () => true });
      expect(await shareFile(file())).toBe('cancelled');
      expect(clicked).not.toHaveBeenCalled();
    });

    it('lädt die Datei herunter, wenn der Browser nicht teilen kann', async () => {
      const clicked = click();
      vi.stubGlobal('navigator', {});
      expect(canShareFiles(file())).toBe(false);
      expect(await shareFile(file())).toBe('downloaded');
      expect(clicked).toHaveBeenCalledOnce();
    });
  });

  describe('in der Store-App', () => {
    beforeEach(() => {
      vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
      phone.writeFile.mockReset().mockResolvedValue({ uri: 'file:///cache/fahrt.jpg' });
      phone.share.mockReset().mockResolvedValue({});
    });

    it('geht über den Zwischenspeicher ans Telefon', async () => {
      expect(canShareFiles(file())).toBe(true);
      expect(await shareFile(file())).toBe('shared');
      expect(phone.writeFile).toHaveBeenCalledWith({
        path: 'fahrt.jpg',
        data: btoa('Bild'),
        directory: 'CACHE',
      });
      expect(phone.share.mock.calls[0][0].files).toEqual(['file:///cache/fahrt.jpg']);
    });

    it('unterscheidet abgebrochen von gescheitert', async () => {
      phone.share.mockRejectedValueOnce(new Error('Share canceled'));
      expect(await shareFile(file())).toBe('cancelled');
      phone.share.mockRejectedValueOnce(new Error('kein Platz'));
      expect(await shareFile(file())).toBe('failed');
    });
  });
});
