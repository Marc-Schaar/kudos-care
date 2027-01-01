import { LOCALE } from '../../../core/i18n/language';
import { Component, computed, effect, inject, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';

import { NavigationService } from '../../../shared/services/navigation-service/navigation-service';
import { StravaService } from '../../../shared/services/strava-service/strava-service';
import { BikeCheck } from '../core/bike-check';
import { fmtDistance } from '../core/format';
import { Gps } from '../core/gps';
import { LiveShare } from '../core/live-share';
import { RC } from '../core/paths';
import { RideBike } from '../core/ride-bike';
import { RideView } from '../core/ride-view';
import { sunTimes } from '../core/sun';
import { Ticker } from '../core/ticker';
import { Wind } from '../core/wind';
import { ClimbGuide } from '../nav/climb-guide';
import { terrainWords } from '../nav/climbs';
import { RouteGuide } from '../nav/route-guide';
import { bikeLine, daylightLine, weatherHeadline, windSentence } from './departure';

/**
 * Die Seite vor dem Start. Steht dort, wo vor der Fahrt nur leere Felder wären, und beantwortet,
 * was man sonst an drei Stellen nachsieht: Steht am Rad etwas an, wie ist der Wind, wie lange ist
 * es hell. Mit „Start“ verschwindet sie, geblättert wird wie immer.
 *
 * Das hier gewählte Rad gilt für die ganze Fahrt, beim Speichern fragt dann niemand mehr.
 */
@Component({
  selector: 'rc-start-check',
  imports: [RouterLink],
  template: `
    <h2 class="sr-only" i18n>Vor der Fahrt</h2>

    <section class="row">
      <h3 class="label" i18n>Rad</h3>
      <div class="says">
        @if (bikes().length > 1) {
          <select class="pick" aria-label="Rad wählen" i18n-aria-label (change)="pick($event)">
            @if (!bike()) {
              <option value="" selected disabled i18n>Welches Rad?</option>
            }
            @for (b of bikes(); track b.id) {
              <option [value]="b.id" [selected]="b.id === bike()?.id">{{ b.name }}</option>
            }
          </select>
        } @else if (bike()) {
          <p class="name">{{ bike()?.name }}</p>
        }

        @if (bike(); as b) {
          @if (verdict(); as v) {
            <a class="verdict" [routerLink]="nav.to.workshop(b.id)">
              <span class="headline big">
                <span class="mark" [attr.data-tone]="v.tone" aria-hidden="true"></span>
                {{ v.headline }}
              </span>
              @for (line of v.detail; track $index) {
                <span class="detail">{{ line }}</span>
              }
              <span class="sr-only" i18n>Zur Werkstatt</span>
            </a>
            @if (staleText(); as stale) {
              <p class="hint">{{ stale }}</p>
            }
          } @else if (check.unknown()) {
            <p class="detail" i18n>Was ansteht, lässt sich gerade nicht laden.</p>
          } @else {
            <p class="headline big wait" i18n>Sieht nach …</p>
          }
        } @else if (kudos.signedOut()) {
          <p class="headline big" i18n>Einfach losfahren</p>
          <p class="detail" i18n>
            Ein Konto brauchst du erst, wenn du die Fahrt behalten willst. Dann zählt auch dein Rad
            mit.
          </p>
          <button type="button" class="btn" (click)="signIn()" i18n>Ich habe ein Konto</button>
        } @else if (!bikes().length) {
          @switch (rideBike.state()) {
            @case ('ok') {
              <p class="headline big" i18n>Noch kein Rad</p>
              <p class="detail" i18n>
                Aufzeichnen geht trotzdem. Mit einem Rad zählt Kudos Care den Verschleiß mit.
              </p>
            }
            @case ('failed') {
              <p class="detail" i18n>Deine Räder lassen sich gerade nicht laden.</p>
            }
          }
        }
      </div>
    </section>

    @if (here()) {
      <section class="row">
        <h3 class="label" i18n>Wetter</h3>
        <div class="says">
          @if (weather(); as w) {
            @if (w.headline) {
              <p class="headline">{{ w.headline }}</p>
            }
            <p class="detail">{{ w.wind }}</p>
          } @else if (wind.state() === 'consent') {
            @if (kudos.signedOut()) {
              <p class="detail" i18n>
                Wind und Regen kommen von Open-Meteo. Dorthin gehen Ort und Zeit deiner Fahrten, auf
                etwa 1 km gerundet und ohne deinen Namen.
              </p>
              <button type="button" class="btn" (click)="wind.agreeAsGuest()" i18n>
                Einverstanden
              </button>
            } @else {
              <p class="detail" i18n>Ohne Freigabe fragt die App kein Wetter ab.</p>
              <a class="btn" [routerLink]="nav.to.dataSettings()" i18n>Wetter freigeben</a>
            }
          } @else {
            <p class="detail">{{ weatherWait() }}</p>
          }
        </div>
      </section>
      @if (light(); as l) {
        <section class="row">
          <h3 class="label" i18n>Licht</h3>
          <div class="says">
            <p class="headline">{{ l.headline }}</p>
            <p class="detail">{{ l.detail }}</p>
          </div>
        </section>
      }
    } @else {
      <section class="row">
        <h3 class="label" i18n>Wetter</h3>
        <div class="says">
          @if (gps.state() === 'busy' || gps.state() === 'on') {
            <p class="detail" i18n>Standort wird gesucht …</p>
          } @else {
            <p class="detail" i18n>Mit deinem Standort stehen hier Wind, Regen und Tageslicht.</p>
            <button type="button" class="btn" (click)="gps.start()" i18n>Standort an</button>
          }
        </div>
      </section>
    }

    <section class="row">
      <h3 class="label" i18n>Route</h3>
      <div class="says side">
        @if (route(); as r) {
          <div>
            <p class="headline">{{ r.name }}</p>
            <p class="detail">{{ r.length }}</p>
          </div>
          <button type="button" class="btn" (click)="view.show('map')" i18n>Karte</button>
        } @else {
          <p class="headline" i18n>Ohne Route</p>
          <a class="btn" [routerLink]="rc.route" i18n>Wählen</a>
        }
      </div>
    </section>

    @if (!kudos.signedOut()) {
      <section class="row">
        <h3 class="label" i18n>Standort</h3>
        <div class="says side">
          @if (live.share()) {
            <div>
              <p class="headline" i18n>Für alle mit deinem Link</p>
              <p class="detail" i18n>Sichtbar, sobald du losfährst.</p>
            </div>
            <a class="btn" [routerLink]="rc.live" i18n>Ansehen</a>
          } @else {
            <p class="headline" i18n>Nur bei dir</p>
            <a class="btn" [routerLink]="rc.live" i18n>Teilen</a>
          }
        </div>
      </section>
    }
  `,
  styleUrl: './start-check.css',
})
export class StartCheck {
  protected readonly rc = RC;
  protected readonly nav = inject(NavigationService);
  protected readonly kudos = inject(StravaService);
  protected readonly gps = inject(Gps);
  protected readonly wind = inject(Wind);
  protected readonly view = inject(RideView);
  protected readonly check = inject(BikeCheck);
  protected readonly rideBike = inject(RideBike);
  protected readonly live = inject(LiveShare);
  private readonly guide = inject(RouteGuide);
  private readonly climbs = inject(ClimbGuide);
  private readonly ticker = inject(Ticker);

  protected readonly bikes = this.rideBike.bikes;
  protected readonly bike = this.rideBike.current;
  private readonly bikeId = computed(() => this.bike()?.id ?? null);

  protected readonly verdict = computed(() => {
    const state = this.check.state();
    return state ? bikeLine(state) : null;
  });
  protected readonly staleText = computed(() => {
    const at = this.check.staleSince();
    if (at == null) return null;
    const day = new Date(at).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long' });
    return $localize`Gerade kein Netz, Stand vom ${day}:day:.`;
  });

  /** Der letzte bekannte Standort reicht: vor dem Start steht man. */
  protected readonly here = this.gps.fix;
  protected readonly weather = computed(() => {
    const reading = this.wind.current();
    return reading
      ? {
          headline: weatherHeadline(reading),
          wind: windSentence(reading, this.guide.route()?.points ?? null),
        }
      : null;
  });
  protected readonly weatherWait = computed(() => {
    const state = this.wind.state();
    return state === 'offline' || state === 'error'
      ? $localize`Das Wetter lässt sich gerade nicht laden.`
      : $localize`Wetter wird geladen …`;
  });
  protected readonly light = computed(() => {
    const at = this.here();
    const now = this.ticker.now();
    const sun = at ? sunTimes(new Date(now), at.lat, at.lon) : null;
    return sun ? daylightLine(now, sun) : null;
  });

  protected readonly route = computed(() => {
    const route = this.guide.route();
    return route
      ? {
          name: route.name,
          length: [fmtDistance(route.lengthM), ...terrainWords(this.climbs.terrain())].join(', '),
        }
      : null;
  });

  constructor() {
    effect(() => {
      const id = this.bikeId();
      if (id != null) untracked(() => void this.check.load(id));
    });
    void this.gps.startIfAllowed();
  }

  /** Nach dem Anmelden geht es hierher zurück. */
  protected signIn(): void {
    this.nav.rememberReturnUrl(RC.ride);
    void this.nav.goTo(this.nav.to.login());
  }

  protected pick(event: Event): void {
    this.rideBike.use(Number((event.target as HTMLSelectElement).value));
  }
}
