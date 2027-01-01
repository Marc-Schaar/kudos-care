import { Component } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { BikeList } from '../../../features/app-maintenance/models/maintenance.models';
import { BikeService } from '../../../features/app-maintenance/services/bike-service/bike-service';
import { StageState } from '../stage/stage-state';
import { MainNav } from './main-nav';

@Component({ template: '' })
class Page {}

const bike = (id: number, retired = false) => ({ id, name: `Rad ${id}`, retired }) as BikeList;

describe('MainNav', () => {
  async function open(url: string, bikes: BikeList[]) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', component: Page }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    TestBed.inject(BikeService).bikes.set(bikes);
    await TestBed.inject(Router).navigateByUrl(url);
    const fixture = TestBed.createComponent(MainNav);
    fixture.detectChanges();
    const items = [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLAnchorElement>('.nav-item'),
    ];
    return {
      labels: items.map((item) => item.textContent!.trim()),
      bikes: items.find((item) => item.textContent!.includes('Räder'))!,
      header: (fixture.nativeElement as HTMLElement).querySelector('header')!,
      refresh: () => fixture.detectChanges(),
      active: () =>
        items.filter((i) => i.getAttribute('aria-current')).map((i) => i.textContent!.trim()),
    };
  }

  it('hat vier Ziele', async () => {
    const nav = await open('/app/dashboard', []);
    expect(nav.labels).toEqual(['Start', 'Fahrten', 'Räder', 'Radcomputer']);
    expect(nav.bikes.getAttribute('href')).toBe('/app/maintenance');
  });

  it('führt mit einem aktiven Rad direkt dorthin, Räder im Ruhestand zählen nicht', async () => {
    const nav = await open('/app/dashboard', [bike(4), bike(5, true)]);
    expect(nav.bikes.getAttribute('href')).toBe('/app/maintenance/bikes/4');
  });

  it('führt mit mehreren Rädern zur Liste', async () => {
    const nav = await open('/app/dashboard', [bike(4), bike(5)]);
    expect(nav.bikes.getAttribute('href')).toBe('/app/maintenance');
  });

  it('bleibt auf jeder Seite eines Rads und einer Fahrt aktiv', async () => {
    expect((await open('/app/maintenance/bikes/4/werkstatt', [bike(4)])).active()).toEqual([
      'Räder',
    ]);
    TestBed.resetTestingModule();
    expect((await open('/app/activity/9', [bike(4)])).active()).toEqual(['Fahrten']);
  });

  it('legt die Kopfzeile ins Bild, solange eine Bühne steht', async () => {
    const nav = await open('/app/dashboard', []);
    expect(nav.header.classList).not.toContain('g-dark');
    const leave = TestBed.inject(StageState).enter();
    nav.refresh();
    expect(nav.header.classList).toContain('g-dark');
    leave();
    nav.refresh();
    expect(nav.header.classList).not.toContain('g-dark');
  });

  it('bleibt weg, wo jemand nur zu Besuch ist', async () => {
    expect((await open('/live/abc', [])).labels).toEqual([]);
    TestBed.resetTestingModule();
    expect((await open('/pass/abc', [])).labels).toEqual([]);
  });
});
