import { TestBed } from '@angular/core/testing';
import { Meta } from '@angular/platform-browser';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Seo, SITE_URL } from './seo';

describe('Seo', () => {
  const robots = () => TestBed.inject(Meta).getTag('name="robots"')?.content;
  const canonical = () =>
    document.head.querySelector('link[rel="canonical"]')?.getAttribute('href');

  const clean = () => {
    document.head.querySelector('meta[name="robots"]')?.remove();
    document.head.querySelector('link[rel="canonical"]')?.remove();
  };
  // Auch vorher: andere Specs teilen sich das Dokument und lassen ihre Tags stehen.
  beforeEach(clean);
  afterEach(clean);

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

  it('nennt Suchmaschinen die Startseite in jeder Sprache', () => {
    const seo = TestBed.inject(Seo);
    const alternates = () =>
      [...document.head.querySelectorAll('link[rel="alternate"][hreflang]')].map((link) => [
        link.getAttribute('hreflang'),
        link.getAttribute('href'),
      ]);

    seo.apply('/en');
    expect(canonical()).toBe(`${SITE_URL}/en`);
    expect(alternates()).toEqual([
      ['de', `${SITE_URL}/de`],
      ['en', `${SITE_URL}/en`],
      ['it', `${SITE_URL}/it`],
      ['x-default', `${SITE_URL}/`],
    ]);

    seo.apply('/impressum');
    expect(alternates()).toEqual([]);
  });

  it('hebt ein noindex aus index.html nicht auf', () => {
    TestBed.inject(Meta).addTag({ name: 'robots', content: 'noindex, nofollow' });

    TestBed.inject(Seo).apply('/');

    expect(robots()).toBe('noindex, nofollow');
  });
});
