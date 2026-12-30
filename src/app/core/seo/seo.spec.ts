import { TestBed } from '@angular/core/testing';
import { Meta } from '@angular/platform-browser';
import { afterEach, describe, expect, it } from 'vitest';
import { Seo, SITE_URL } from './seo';

describe('Seo', () => {
  const robots = () => TestBed.inject(Meta).getTag('name="robots"')?.content;
  const canonical = () =>
    document.head.querySelector('link[rel="canonical"]')?.getAttribute('href');

  afterEach(() => {
    document.head.querySelector('meta[name="robots"]')?.remove();
    document.head.querySelector('link[rel="canonical"]')?.remove();
  });

  it('gibt öffentlichen Seiten ein Canonical und sperrt alles andere', () => {
    const seo = TestBed.inject(Seo);

    seo.apply('/impressum');
    expect(canonical()).toBe(`${SITE_URL}/impressum`);
    expect(robots()).toBeUndefined();

    seo.apply('/app/dashboard');
    expect(canonical()).toBeUndefined();
    expect(robots()).toBe('noindex, nofollow');

    seo.apply('/');
    expect(robots()).toBeUndefined();
  });

  it('hebt ein noindex aus index.html nicht auf', () => {
    TestBed.inject(Meta).addTag({ name: 'robots', content: 'noindex, nofollow' });

    TestBed.inject(Seo).apply('/');

    expect(robots()).toBe('noindex, nofollow');
  });
});
