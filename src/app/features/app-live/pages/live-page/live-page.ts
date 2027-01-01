import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { clockTime } from '../../../../core/i18n/day-pipe';
import { pageTitle } from '../../../../core/page-title/page-title';
import { LoadError } from '../../../../shared/components/load-error/load-error';
import { Stage, StageScene } from '../../../../shared/components/stage/stage';
import { NavigationService } from '../../../../shared/services/navigation-service/navigation-service';
import { BikeArt } from '../../../app-maintenance/components/bike-art/bike-art';
import { BikeTiles } from '../../../app-radcomputer/nav/bike-map/bike-tiles';
import { LiveMap } from '../../components/live-map/live-map';
import { RoadLine } from '../../components/road-line/road-line';
import { headline, lead, moodOf, roadFigures } from '../../models/live-text';
import { nearestPlace, placeTile } from '../../models/nearest-place';
import { LiveWatch } from '../../services/live-watch';

/**
 * „Wo bist du gerade?“, beantwortet ohne zu fragen: die Seite hinter dem Link, den jemand vom
 * Radcomputer aus teilt. Ohne App und ohne Konto.
 *
 * Unterwegs steht oben der Satz und das Rad auf der Straße, darunter die Karte. Davor und danach
 * steht das Rad in der Werkstatt, und die Karte ist weg: dann gibt es auch nichts mehr zu zeigen.
 */
@Component({
  selector: 'app-live-page',
  imports: [Stage, RoadLine, LiveMap, BikeArt, LoadError, RouterLink],
  providers: [LiveWatch],
  templateUrl: './live-page.html',
  styleUrl: './live-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'main', '[class.split]': 'onRoad()' },
})
export class LivePage {
  protected readonly nav = inject(NavigationService);
  protected readonly watch = inject(LiveWatch);
  private readonly tiles = inject(BikeTiles);

  protected readonly ride = this.watch.ride;
  protected readonly mood = computed(() => {
    const ride = this.ride();
    return ride && moodOf(ride, this.watch.now());
  });
  protected readonly onRoad = computed(() => {
    const mood = this.mood();
    return !this.watch.missing() && !!mood && mood !== 'waiting' && mood !== 'finished';
  });
  protected readonly scene = computed<StageScene | null>(() => {
    if (this.onRoad()) return 'road';
    return this.ride() || this.watch.missing() ? 'room' : null;
  });

  /** Der Ort zur letzten bekannten Stelle, sobald die Karte ihn kennt. */
  private readonly place = signal<string | null>(null);

  protected readonly headline = computed(() => {
    const ride = this.ride();
    const mood = this.mood();
    return ride && mood ? headline(ride, mood, this.place(), this.watch.now()) : '';
  });
  protected readonly lead = computed(() => {
    const ride = this.ride();
    const mood = this.mood();
    return ride && mood ? lead(ride, mood, this.place(), this.watch.now()) : '';
  });
  protected readonly figures = computed(() => {
    const ride = this.ride();
    return ride && roadFigures(ride);
  });
  /** Frisch oder nicht: daran hängt, ob man der Karte glauben darf. */
  protected readonly fresh = computed(
    () => !this.watch.failed() && this.mood() !== 'silent' && this.onRoad(),
  );
  protected readonly asOf = computed(() => {
    const at = this.watch.failed() ? this.watch.askedAt() : this.ride()?.received_at;
    return at ? clockTime(at) : '';
  });

  constructor() {
    pageTitle(() => (this.watch.missing() ? null : this.headline() || null));
    this.watch.follow(inject(ActivatedRoute).snapshot.paramMap.get('token') ?? '');
    effect(() => {
      const here = this.ride()?.here;
      this.tiles.version();
      untracked(() => {
        if (!here) {
          this.place.set(null);
          return;
        }
        const tile = this.tiles.best(placeTile(here));
        // Solange die Kachel lädt, bleibt der letzte Ort stehen.
        if (tile) this.place.set(nearestPlace(here, tile));
      });
    });
  }
}
