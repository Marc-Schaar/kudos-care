import { Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter } from 'rxjs';
import { BikeService } from '../../../features/app-maintenance/services/bike-service/bike-service';
import { NavigationService } from '../../../shared/services/navigation-service/navigation-service';
import { StravaService } from '../../services/strava-service/strava-service';
import { Icon } from '../icon/icon';
import { StageState } from '../stage/stage-state';
import { UserMenu } from '../user-menu/user-menu';

/** Routen ohne App-Chrome: alles davor liegt vor dem Login. */
const PUBLIC_ROUTES = [
  '/app/login',
  '/app/strava-callback',
  '/impressum',
  '/datenschutz',
  '/pass/',
  '/live/',
];

/** Bereiche, die den ganzen Bildschirm brauchen und ihre eigene Bedienung mitbringen. */
const FULLSCREEN_ROUTES = ['/app/radcomputer'];

/** Ab hier steht die Navigation links, siehe main-nav.css. */
const RAIL_QUERY = '(min-width: 960px)';

/** Läuft hier ein Vollbild-Bereich (Radcomputer am Lenker)? Dann ohne Leiste und Fußzeile. */
export function isFullscreenRoute(url: string): boolean {
  const path = url.split(/[?#]/)[0];
  return FULLSCREEN_ROUTES.some((route) => path.startsWith(route));
}

/** Die Landing-Page, auch unter `/de`, `/en` und `/it`. */
export function isLandingRoute(url: string): boolean {
  const path = url.split(/[?#]/)[0];
  return path === '/' || path === '/landingpage' || /^\/[a-z]{2}$/.test(path);
}

/** Gehört diese Adresse zum Bereich nach dem Login? Entscheidet über Navigation und Layout. */
export function isAppRoute(url: string): boolean {
  const path = url.split(/[?#]/)[0];
  if (isLandingRoute(path) || isFullscreenRoute(path)) return false;
  return !PUBLIC_ROUTES.some((route) => path.startsWith(route));
}

/**
 * Das Chrome der App: am Handy Kopfzeile und untere Leiste, am Desktop eine Seitenleiste.
 *
 * Lag zuerst nur im Wartungsbereich. Sobald sie aber auf Fahrten verweist, muss sie auch dort
 * stehen bleiben, sonst führt der Weg aus der Wartung heraus in eine Seite ohne Rückweg. Das
 * Benutzermenü liegt aus demselben Grund hier statt in einzelnen Seiten-Headern: dort fehlte
 * es auf den Fahrten und auf jeder Rad-Seite.
 *
 * Die Leiste ist Glas wie die Anmeldekarte: auf Seiten mit Bühne läuft deren Bild darunter durch.
 * Sie ist in beiden Farbmodi dunkel, damit sie beim Seitenwechsel nicht umspringt.
 *
 * Vier Ziele, immer dieselben: "Räder" führt bei einem einzigen Rad direkt dorthin, sonst zur
 * Liste.
 *
 * Die Sichtbarkeit hängt bewusst an der Route und nicht am angemeldeten Nutzer:
 * `StravaService.user` wird erst befüllt, wenn etwas es anstößt, und die Wartungsseiten tun das
 * nicht. Deshalb stößt diese Komponente es selbst an, sonst bliebe das Menü dort leer.
 */
@Component({
  selector: 'app-main-nav',
  imports: [RouterLink, RouterLinkActive, Icon, UserMenu],
  templateUrl: './main-nav.html',
  styleUrl: './main-nav.css',
})
export class MainNav {
  readonly nav = inject(NavigationService);
  private readonly bikeService = inject(BikeService);
  private readonly stravaService = inject(StravaService);
  private readonly router = inject(Router);

  private readonly url = signal(this.router.url);

  readonly visible = computed(() => isAppRoute(this.url()));

  /** Eine Fahrt (`activity/:id`) und ein Rad gehören zu ihrer Liste, auch ohne unter ihr zu liegen. */
  readonly area = computed<'rides' | 'bikes' | null>(() => {
    const path = this.url().split(/[?#]/)[0];
    if (path.startsWith('/app/activit')) return 'rides';
    if (/^\/app\/(maintenance|rad-uebernehmen)/.test(path)) return 'bikes';
    return null;
  });

  /** Mit genau einem aktiven Rad ist die Liste ein Umweg; ihr Rückweg steht auf der Rad-Seite. */
  readonly bikesLink = computed(() => {
    const active = this.bikeService.bikes().filter((bike) => !bike.retired);
    return active.length === 1 ? this.nav.to.bike(active[0].id) : this.nav.to.bikes();
  });

  private readonly rail = signal(false);
  private readonly stage = inject(StageState);
  /** Am Handy ist die Kopfzeile durchsichtig: dunkel ist sie nur, wenn eine Bühne darunter liegt. */
  readonly headerOnDark = computed(() => this.rail() || this.stage.present());

  constructor() {
    this.watchRail();

    this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe((event) => this.url.set(event.urlAfterRedirects));

    effect(() => {
      if (!this.visible()) return;
      untracked(() => {
        if (this.stravaService.user() === null) {
          this.stravaService.fetchUser().subscribe({ error: () => undefined });
        }
        if (this.bikeService.bikes().length === 0) {
          this.bikeService.fetchBikes().subscribe({ error: () => undefined });
        }
      });
    });
  }

  private watchRail() {
    const query = globalThis.matchMedia?.(RAIL_QUERY);
    if (!query) return;
    const update = () => this.rail.set(query.matches);
    update();
    query.addEventListener('change', update);
    inject(DestroyRef).onDestroy(() => query.removeEventListener('change', update));
  }
}
