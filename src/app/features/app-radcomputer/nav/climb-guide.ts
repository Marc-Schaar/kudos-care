import { Injectable, computed, effect, inject, untracked } from '@angular/core';

import { RidePageKey, RideView } from '../core/ride-view';
import { RideRecorder } from '../core/ride-recorder';
import { Climb, climbSegments, elevationAt, gradeBetween, routeTerrain } from './climbs';
import { RouteGuide } from './route-guide';

/** So weit vorher kündigt der Streifen den Anstieg an: genug, um zu essen und zu schalten. */
const AHEAD_M = 500;
/** „Steigung jetzt“ schaut so weit voraus: das Stück, auf das man gerade tritt. */
const GRADE_WINDOW_M = 100;
/** Näher am Ende ist man oben, sonst bliebe die Seite wegen ein paar Metern GPS-Fehler stehen. */
const TOP_M = 20;

/**
 * Anstiege auf der Route: welcher kommt, in welchem man steckt, was noch bleibt.
 *
 * Beginnt einer, während eine Datenseite offen ist, schlägt der Radcomputer die Anstiegsseite von
 * selbst auf und danach die vorige wieder. Wer wegwischt, hat für diesen Anstieg Ruhe. Karte und
 * Training hat man sich bewusst hingelegt, dort steht nur der Streifen.
 */
@Injectable({ providedIn: 'root' })
export class ClimbGuide {
  private readonly guide = inject(RouteGuide);
  private readonly ride = inject(RideRecorder);
  private readonly view = inject(RideView);

  private before: RidePageKey = 'data';
  private last: Climb | null = null;

  readonly terrain = computed(() => {
    const route = this.guide.route();
    return route ? routeTerrain(route.points) : null;
  });

  /** Wo auf der Route man ist, `null` abseits davon oder auf der Rolle. */
  private readonly alongM = computed(() => {
    const p = this.guide.progress();
    return !p || p.offRoute || p.arrived || this.ride.indoor() ? null : p.alongM;
  });

  /** Der Anstieg, in dem man gerade fährt. */
  readonly active = computed<Climb | null>(() => {
    const at = this.alongM();
    if (at == null) return null;
    return this.terrain()?.climbs.find((c) => at >= c.startM && at < c.endM - TOP_M) ?? null;
  });

  /** Der nächste Anstieg kurz voraus, mit Abstand bis zum Fuß. */
  readonly ahead = computed(() => {
    const at = this.alongM();
    if (at == null || this.active()) return null;
    const climb = this.terrain()?.climbs.find((c) => c.startM > at && c.startM - at <= AHEAD_M);
    return climb ? { climb, distM: climb.startM - at } : null;
  });

  readonly segments = computed(() => {
    const climb = this.active();
    const terrain = this.terrain();
    return climb && terrain ? climbSegments(terrain.elevation, climb) : [];
  });

  /** Was im laufenden Anstieg noch bleibt. */
  readonly rest = computed(() => {
    const climb = this.active();
    const e = this.terrain()?.elevation;
    const at = this.alongM();
    if (!climb || !e || at == null) return null;
    return {
      distM: climb.endM - at,
      upM: Math.max(0, elevationAt(e, climb.endM) - elevationAt(e, at)),
      grade: gradeBetween(e, at, Math.min(climb.endM, at + GRADE_WINDOW_M)),
      /** Anteil, der geschafft ist, 0 bis 1. */
      done: (at - climb.startM) / (climb.endM - climb.startM),
    };
  });

  constructor() {
    effect(() => {
      const climb = this.active();
      untracked(() => this.follow(climb));
    });
  }

  /** Aufschlagen und merken, wohin es danach zurückgeht. */
  open(): void {
    if (this.view.page() === 'climb') return;
    this.before = this.view.page();
    this.view.show('climb');
  }

  private follow(climb: Climb | null): void {
    if (climb === this.last) return;
    this.last = climb;
    if (!climb) {
      if (this.view.page() === 'climb') this.view.show(this.before);
      return;
    }
    const page = this.view.page();
    const onData = page !== 'map' && page !== 'workout';
    if (onData && this.ride.status() === 'running') this.open();
  }
}
