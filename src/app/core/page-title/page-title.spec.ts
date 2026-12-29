import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter, TitleStrategy } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { PageTitle, pageTitle } from './page-title';

const loaded = signal<string | null>(null);

@Component({ template: '' })
class Plain {}

@Component({ template: '' })
class Named {
  constructor() {
    pageTitle(loaded, 'Werkstatt');
  }
}

describe('PageTitle', () => {
  const title = () => TestBed.inject(Title).getTitle();

  beforeEach(() => {
    loaded.set(null);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'fahrten', title: 'Fahrten', component: Plain },
          { path: 'ohne', component: Plain },
          { path: 'rad', title: 'Werkstatt', component: Named },
        ]),
        { provide: TitleStrategy, useExisting: PageTitle },
      ],
    });
  });

  it('hängt den Namen der App an, ohne Seitennamen steht er allein', async () => {
    const harness = await RouterTestingHarness.create('/fahrten');
    expect(title()).toBe('Fahrten – Kudos Care');
    await harness.navigateByUrl('/ohne');
    expect(title()).toBe('Kudos Care');
  });

  it('nennt das Rad, sobald es geladen ist, und behält es bei einem Filter', async () => {
    const harness = await RouterTestingHarness.create('/rad');
    expect(title()).toBe('Werkstatt – Kudos Care');
    loaded.set('Grizl');
    harness.detectChanges();
    expect(title()).toBe('Grizl, Werkstatt – Kudos Care');
    await harness.navigateByUrl('/rad?filter=1');
    expect(title()).toBe('Grizl, Werkstatt – Kudos Care');
    await harness.navigateByUrl('/fahrten');
    expect(title()).toBe('Fahrten – Kudos Care');
  });
});
