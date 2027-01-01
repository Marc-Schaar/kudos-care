import { inject, Injectable } from '@angular/core';
import { NavigationExtras, Router } from '@angular/router';

/** Was der Router als Ziel akzeptiert — Segmente und Parameter. */
export type RouteCommands = (string | number)[];

/**
 * Ein Ort für alle Wege durch die App.
 *
 * Vorher standen die Pfade als Literale in Komponenten und Templates verstreut,
 * und sie waren bereits auseinandergelaufen: dieselbe Bike-Seite hieß an einer
 * Stelle `['/maintenance/bikes', id]` und an anderer `['/maintenance', 'bikes',
 * id]`. Beides funktioniert, aber eine Routenänderung hätte man an jeder Stelle
 * einzeln finden müssen.
 *
 * `to` liefert die Segmente — für `[routerLink]` im Template.
 * `goTo()` navigiert direkt — für den Code.
 *
 * Beide Wege teilen sich dieselbe Definition, deshalb gibt es die Pfade nur
 * einmal.
 */
@Injectable({ providedIn: 'root' })
export class NavigationService {
  private readonly router = inject(Router);

  /**
   * Die Ziele der App. Als Funktionen statt als Konstanten, damit Parameter
   * (Bike, Baugruppe) typisiert mitgehen und kein Aufrufer die Segmente selbst
   * zusammensetzt.
   */
  readonly to = {
    /** Öffentliche Marketing-Startseite — bewusst außerhalb von `/app`. */
    landing: (): RouteCommands => ['/'],
    imprint: (): RouteCommands => ['/impressum'],
    privacy: (): RouteCommands => ['/datenschutz'],
    login: (): RouteCommands => ['/app/login'],
    /** Konto anlegen: Ziel von „Kostenlos starten“. */
    register: (): RouteCommands => ['/app/login', 'neu'],
    /** Link zum Zurücksetzen anfordern. Die Adresse geht per Router-State mit, nicht in der URL. */
    forgotPassword: (): RouteCommands => ['/app/login', 'passwort-vergessen'],
    dashboard: (): RouteCommands => ['/app/dashboard'],

    /** Konto: Anmeldung, Mails, Konto löschen. Die übrigen Einstellungen liegen darunter. */
    account: (): RouteCommands => ['/app/konto'],
    /** Gewicht, FTP, Sitzpositionen. */
    riderSettings: (): RouteCommands => ['/app/konto', 'fahrer'],
    /** Sitzpositionen aus Fotos von vorn vergleichen. */
    frontalArea: (): RouteCommands => ['/app/konto', 'fahrer', 'stirnflaeche'],
    /** Was man am Radcomputer einmal festlegt: Klingel, Pausenschwelle, Routendienst. */
    radcomputerSettings: (): RouteCommands => ['/app/konto', 'radcomputer'],
    /** Woher Fahrten von selbst kommen: Strava, Wahoo, Apple Health, Health Connect. */
    connections: (): RouteCommands => ['/app/konto', 'verbindungen'],
    /** Strava verbinden, hochladen, trennen. */
    stravaSettings: (): RouteCommands => ['/app/konto', 'strava'],
    /** Wahoo verbinden, alte Fahrten holen, trennen. */
    wahooSettings: (): RouteCommands => ['/app/konto', 'wahoo'],
    /** Einwilligungen und Datenexport. */
    dataSettings: (): RouteCommands => ['/app/konto', 'daten'],
    /** Kudos Pro: was es bringt, Preis, Abo verwalten. */
    pro: (): RouteCommands => ['/app/pro'],

    activities: (): RouteCommands => ['/app/activities'],
    /** Fahrt ohne Strava: Datei (GPX/FIT/TCX) oder von Hand. */
    addRide: (): RouteCommands => ['/app/activities', 'neu'],
    /** Alte Fahrten mitbringen: ein ganzes Archiv oder viele Dateien auf einmal. */
    bringRides: (): RouteCommands => ['/app/activities', 'mitbringen'],
    /** Radcomputer am Lenker: eigener Vollbild-Bereich, seine Unterseiten führt er selbst. */
    radcomputer: (): RouteCommands => ['/app/radcomputer'],
    /** Routen im Radcomputer, dort steht auch die Vorschau einer neuen Strecke. */
    radcomputerRoute: (): RouteCommands => ['/app/radcomputer', 'menue', 'route'],
    activity: (activityId: number): RouteCommands => ['/app/activity', activityId],

    /** Bike-Liste im Wartungsbereich. */
    bikes: (): RouteCommands => ['/app/maintenance'],
    /** Ein Rad im Showroom: wie es dasteht, ohne etwas zu verändern. */
    bike: (bikeId: number): RouteCommands => ['/app/maintenance', 'bikes', bikeId],
    /** Die Werkstatt eines Rads: was zu tun ist, und wo man es tut. */
    workshop: (bikeId: number): RouteCommands => ['/app/maintenance', 'bikes', bikeId, 'werkstatt'],
    /** Laufräder wechseln: Am Rad | Im Keller. */
    wheels: (bikeId: number): RouteCommands => [
      '/app/maintenance',
      'bikes',
      bikeId,
      'werkstatt',
      'laufraeder',
    ],
    /** Was am Rad wann passiert ist: Einbau, Prüfung, Pflege, Wechsel. */
    history: (bikeId: number): RouteCommands => [
      '/app/maintenance',
      'bikes',
      bikeId,
      'werkstatt',
      'verlauf',
    ],
    /** Rad-Pass: die Geschichte des Rads zum Zeigen und Übergeben. */
    bikePass: (bikeId: number): RouteCommands => ['/app/maintenance', 'bikes', bikeId, 'pass'],
    /** Derselbe Pass, wie ihn jeder mit dem Link sieht. */
    pass: (token: string): RouteCommands => ['/pass', token],
    /** Ein Rad mit seiner Geschichte ins eigene Konto holen. */
    takeOver: (): RouteCommands => ['/app/rad-uebernehmen'],
    /** Was gerade nicht am Rad ist: geparkte Sätze, einzelne Teile, Ausgemustertes. */
    cellar: (bikeId: number): RouteCommands => [
      '/app/maintenance',
      'bikes',
      bikeId,
      'werkstatt',
      'keller',
    ],
    /** Eine einzelne Baugruppe mit ihren Plätzen und Teilen. */
    assembly: (bikeId: number, assemblyId: number): RouteCommands => [
      '/app/maintenance',
      'bikes',
      bikeId,
      'baugruppen',
      assemblyId,
    ],
  } as const;

  /**
   * Navigiert zu einem Ziel aus `to`.
   *
   * Beispiel: `nav.goTo(nav.to.bike(bikeId))`
   */
  goTo(commands: RouteCommands, extras?: NavigationExtras): Promise<boolean> {
    return this.router.navigate(commands, extras);
  }

  /**
   * Merkt sich, wohin jemand ohne Session wollte (typisch: ein Link aus einer Mail), damit
   * der Login danach dorthin zurückführt statt pauschal aufs Dashboard.
   *
   * localStorage statt sessionStorage: der Login geht über Strava, auf dem Handy oft über
   * die Strava-App, und kommt dann nicht zwingend im selben Tab zurück.
   */
  rememberReturnUrl(url: string | undefined): void {
    if (!url || !this.isSafeReturnUrl(url)) return;
    try {
      localStorage.setItem(RETURN_URL_STORAGE_KEY, url);
    } catch {
      // Ohne Storage geht es eben aufs Dashboard.
    }
  }

  /** Nach erfolgreichem Login: zum gemerkten Ziel, sonst zum Fallback (Dashboard). */
  goToAfterLogin(fallback: RouteCommands = this.to.dashboard()): Promise<boolean> {
    let url: string | null = null;
    try {
      url = localStorage.getItem(RETURN_URL_STORAGE_KEY);
      localStorage.removeItem(RETURN_URL_STORAGE_KEY);
    } catch {
      url = null;
    }
    if (url && this.isSafeReturnUrl(url)) {
      return this.router.navigateByUrl(url);
    }
    return this.goTo(fallback);
  }

  /** Nur app-interne Pfade — ein gespeichertes `//fremd.de` wäre ein Open Redirect. */
  private isSafeReturnUrl(url: string): boolean {
    return (
      url.startsWith('/app/') &&
      !url.startsWith('//') &&
      !url.startsWith('/app/login') &&
      !url.startsWith('/app/strava-callback') &&
      !url.startsWith('/app/wahoo-callback')
    );
  }
}

const RETURN_URL_STORAGE_KEY = 'kudos_care_return_url';
