import { describe, expect, it } from 'vitest';
import { lockScroll, unlockScroll } from './scroll-lock';

describe('scroll-lock', () => {
  it('gibt die Seite erst frei, wenn das letzte Blatt zu ist', () => {
    const { style } = document.documentElement;
    lockScroll();
    lockScroll();
    unlockScroll();
    expect(style.overflow).toBe('hidden');
    unlockScroll();
    expect(style.overflow).toBe('');
  });
});
