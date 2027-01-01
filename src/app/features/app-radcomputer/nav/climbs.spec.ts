import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { RideRecorder } from '../core/ride-recorder';
import { RideView } from '../core/ride-view';
import { RidePage } from '../ride/ride-page';
import { ClimbGuide } from './climb-guide';
import { climbSegments, routeElevation, routeTerrain, terrainWords } from './climbs';
import { NavProgress, RouteCoord } from './nav-models';
import { buildRoute } from './route-builder';
import { RouteGuide } from './route-guide';

const M_LAT = 111_320;

/** Strecke nach Norden aus Teilstücken [Länge m, Steigung %], ein Punkt alle 20 m. */
function hills(...legs: [number, number][]) {
  const coords: RouteCoord[] = [[51, 7, 200]];
  let north = 0;
  let ele = 200;
  for (const [length, grade] of legs) {
    for (let d = 20; d <= length; d += 20) {
      north += 20;
      ele += (20 * grade) / 100;
      coords.push([51 + north / M_LAT, 7, ele]);
    }
  }
  return buildRoute('Berge', coords);
}

describe('Anstiege erkennen', () => {
  it('findet Fuß, Ende, Höhe und Steigung', () => {
    const terrain = routeTerrain(hills([2000, 0], [1500, 6], [2000, -4]).points)!;
    expect(terrain.climbs).toHaveLength(1);
    const [climb] = terrain.climbs;
    // Geglättet über 100 m, auf so viel genau.
    expect(Math.abs(climb.startM - 2000)).toBeLessThanOrEqual(100);
    expect(Math.abs(climb.endM - 3500)).toBeLessThanOrEqual(100);
    expect(climb.gainM).toBeGreaterThan(85);
    expect(climb.grade).toBeCloseTo(6, 0);
    expect(terrain.ascentM).toBeGreaterThan(85);
    expect(terrain.ascentM).toBeLessThan(91);
    expect(terrainWords(terrain)).toEqual([`${Math.round(terrain.ascentM)} m hoch`, '1 Anstieg']);
  });

  it('lässt eine kleine Senke im Anstieg, trennt aber an einem Tal', () => {
    const dip = routeTerrain(hills([1000, 6], [200, -2], [1000, 6]).points)!;
    expect(dip.climbs).toHaveLength(1);
    const valley = routeTerrain(hills([1000, 6], [800, -5], [1000, 6]).points)!;
    expect(valley.climbs.map((c) => c.number)).toEqual([1, 2]);
  });

  it('zählt Hügel, Rampen und falsches Flach nicht', () => {
    expect(routeTerrain(hills([1000, 0], [200, 8], [1000, 0]).points)!.climbs).toEqual([]);
    expect(routeTerrain(hills([8000, 1.5]).points)!.climbs).toEqual([]);
  });

  it('findet nichts, wo es nur bergab geht', () => {
    const down = routeTerrain(hills([3000, -5]).points)!;
    expect(down.climbs).toEqual([]);
    expect(down.ascentM).toBe(0);
  });

  it('behauptet ohne brauchbare Höhen nichts', () => {
    const at = (i: number, ele?: number): RouteCoord => [51 + (i * 50) / M_LAT, 7, ele];
    const route = (ele: (i: number) => number | undefined) =>
      buildRoute(
        'x',
        Array.from({ length: 40 }, (_, i) => at(i, ele(i))),
      ).points;
    expect(routeElevation(route(() => undefined))).toBeNull();
    // Manche Programme schreiben überall 0 hinein.
    expect(routeElevation(route(() => 0))).toBeNull();
    expect(routeElevation(route((i) => (i % 2 ? i : undefined)))).toBeNull();
    // Einzelne Lücken werden überbrückt.
    const gap = routeElevation(route((i) => (i === 20 ? undefined : i)))!;
    expect(gap.samples[20]).toBeCloseTo(20, 0);
  });

  it('teilt den Anstieg in lesbare Stücke mit eigener Steigung', () => {
    const terrain = routeTerrain(hills([500, 0], [500, 4], [500, 10], [500, -5]).points)!;
    const segments = climbSegments(terrain.elevation, terrain.climbs[0]);
    expect(segments.length).toBeLessThanOrEqual(7);
    expect(segments[0].fromM).toBe(0);
    expect(segments.at(-1)!.toM).toBeCloseTo(terrain.climbs[0].endM - terrain.climbs[0].startM);
    expect(segments[1].grade).toBeLessThan(5);
    expect(segments.at(-2)!.grade).toBeGreaterThan(8);
  });
});

describe('Anstiegsseite', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });
  afterEach(() => localStorage.clear());

  function ride() {
    const guide = TestBed.inject(RouteGuide);
    const climbs = TestBed.inject(ClimbGuide);
    const view = TestBed.inject(RideView);
    TestBed.inject(RideRecorder).start();
    guide.route.set(hills([2000, 0], [1500, 6], [2000, -4], [1500, 6]));
    const at = (alongM: number, patch: Partial<NavProgress> = {}) => {
      guide.progress.set({ alongM, offRoute: false, arrived: false, ...patch } as NavProgress);
      TestBed.tick();
    };
    return { climbs, view, at };
  }

  it('kündigt den Anstieg an, schlägt auf und geht oben zurück', () => {
    const { climbs, view, at } = ride();
    view.show('data-1');
    at(1000);
    expect(climbs.ahead()).toBeNull();
    at(1700);
    expect(climbs.ahead()?.climb.number).toBe(1);
    expect(view.page()).toBe('data-1');

    at(2600);
    expect(view.page()).toBe('climb');
    expect(climbs.rest()!.distM).toBeGreaterThan(700);
    expect(climbs.rest()!.upM).toBeGreaterThan(40);
    expect(climbs.rest()!.grade).toBeCloseTo(6, 0);

    at(3600);
    expect(climbs.active()).toBeNull();
    expect(view.page()).toBe('data-1');
  });

  it('drängt sich nicht wieder auf, wenn man sie wegwischt, erst beim nächsten Anstieg', () => {
    const { view, at } = ride();
    at(2600);
    view.show('data');
    at(2700);
    expect(view.page()).toBe('data');
    at(4000);
    at(6000);
    expect(view.page()).toBe('climb');
  });

  it('lässt die Karte in Ruhe', () => {
    const { climbs, view, at } = ride();
    view.show('map');
    at(2600);
    expect(climbs.active()).not.toBeNull();
    expect(view.page()).toBe('map');
  });

  it('schweigt abseits der Route', () => {
    const { climbs, at } = ride();
    at(2600, { offRoute: true });
    expect(climbs.active()).toBeNull();
    expect(climbs.rest()).toBeNull();
  });

  it('zeigt Rest, Profil und Steigung je Abschnitt', () => {
    const { at } = ride();
    const fixture = TestBed.createComponent(RidePage);
    at(2600);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const text = el.textContent!.replace(/\s+/g, ' ');
    expect(text).toContain('Anstieg 1 von 2');
    expect(text).toContain('Bis oben');
    const grades = [...el.querySelectorAll('.grades li')];
    expect(grades.length).toBeGreaterThan(3);
    expect(grades.filter((g) => g.getAttribute('aria-current')).length).toBe(1);
    expect(el.querySelector('rc-elevation-profile svg')!.getAttribute('aria-label')).toContain(
      'geschafft',
    );
  });
});
