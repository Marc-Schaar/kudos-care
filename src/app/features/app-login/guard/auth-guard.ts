import { inject } from '@angular/core';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot } from '@angular/router';
import { NavigationService } from '../../../shared/services/navigation-service/navigation-service';
import { map, catchError, timeout } from 'rxjs/operators';
import { of } from 'rxjs';
import { StravaService } from '../../../shared/services/strava-service/strava-service';

// Die Argumente sind optional, damit der Guard im Test auch ohne Router-Zustand läuft.
export const authGuard = (_route?: ActivatedRouteSnapshot, state?: RouterStateSnapshot) => {
  const stravaService = inject(StravaService);
  const router = inject(Router);
  const nav = inject(NavigationService);

  if (stravaService.user() !== null) {
    return true;
  }

  return stravaService.fetchUser().pipe(
    map(() => true),
    // createUrlTree statt navigate: ein Guard gibt das Ziel zurueck, er springt
    // nicht selbst. Das Ziel wird gemerkt, damit der Login danach dorthin zurückführt
    // (z.B. das Rad aus der Warn-Mail).
    catchError(() => {
      nav.rememberReturnUrl(state?.url);
      return of(router.createUrlTree(nav.to.login()));
    }),
  );
};

/** So lange wartet der Radcomputer bei schlechtem Netz darauf, ob jemand angemeldet ist. */
const SESSION_PATIENCE_MS = 4000;

/**
 * Lässt jeden durch, klärt aber vorher, ob jemand angemeldet ist. Für den Radcomputer: losfahren
 * geht ohne Konto und ohne Netz, nur das Speichern braucht irgendwann beides.
 */
export const sessionGuard = () => {
  const stravaService = inject(StravaService);
  if (stravaService.user() !== null) return true;
  return stravaService.fetchUser().pipe(
    map(() => true),
    timeout(SESSION_PATIENCE_MS),
    catchError(() => of(true)),
  );
};
