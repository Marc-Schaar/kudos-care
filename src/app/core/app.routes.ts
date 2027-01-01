import { Routes } from '@angular/router';
import { Dashboard } from '../features/app-dashboard/components/dashboard/dashboard';
import { Login } from '../features/app-login/components/login/login';
import { StravaCallback } from '../features/app-login/components/strava-callback/strava-callback';
import { authGuard, sessionGuard } from '../features/app-login/guard/auth-guard';
import { LANGUAGES } from './i18n/language';
import { nativeStart } from './native/native-start';

const landing = () =>
  import('../features/app-landing/components/landingpage/landingpage').then((m) => m.Landingpage);

/** `title` ist nur der Seitenname, „– Kudos Care“ hängt `PageTitle` an. */
export const routes: Routes = [
  {
    path: '',
    canActivate: [nativeStart],
    loadComponent: landing,
  },
  // Dieselbe Seite in fester Sprache (`addressLanguage`), damit Suchmaschinen alle drei finden.
  ...LANGUAGES.map(({ key }) => ({ path: key, loadComponent: landing })),
  // Alte Landing-Page-Url — leitet auf die jetzige Startseite weiter, falls noch irgendwo
  // (Lesezeichen, extern) darauf verlinkt wird.
  { path: 'landingpage', redirectTo: '', pathMatch: 'full' },
  {
    path: 'impressum',
    title: $localize`Impressum`,
    loadComponent: () =>
      import('../features/app-legal/components/imprint/imprint').then((m) => m.Imprint),
  },
  {
    path: 'datenschutz',
    title: $localize`Datenschutz`,
    loadComponent: () =>
      import('../features/app-legal/components/privacy/privacy').then((m) => m.Privacy),
  },
  {
    // Der Rad-Pass: wer den Link hat, liest ihn ohne Konto.
    path: 'pass/:token',
    title: $localize`Rad-Pass`,
    loadComponent: () =>
      import('../features/app-pass/pages/pass-page/pass-page').then((m) => m.PassPage),
  },
  {
    // Standort teilen: wer den Link hat, sieht die laufende Fahrt ohne Konto.
    path: 'live/:token',
    title: $localize`Live`,
    loadComponent: () =>
      import('../features/app-live/pages/live-page/live-page').then((m) => m.LivePage),
  },
  {
    path: 'app',
    children: [
      { path: '', redirectTo: 'login', pathMatch: 'full' },
      { path: 'login', title: $localize`Anmelden`, component: Login },
      {
        path: 'login/neu',
        title: $localize`Konto anlegen`,
        component: Login,
        data: { register: true },
      },
      // Der Link aus der Mail (Anmelden, Konto anlegen, Passwort vergessen).
      {
        path: 'login/link',
        title: $localize`Anmelden`,
        loadComponent: () =>
          import('../features/app-login/components/login-link/login-link').then((m) => m.LoginLink),
      },
      {
        path: 'login/passwort-vergessen',
        title: $localize`Passwort vergessen`,
        loadComponent: () =>
          import('../features/app-login/components/forgot-password/forgot-password').then(
            (m) => m.ForgotPassword,
          ),
      },
      { path: 'strava-callback', title: $localize`Strava verbinden`, component: StravaCallback },
      {
        path: 'dashboard',
        title: $localize`Start`,
        canActivate: [authGuard],
        component: Dashboard,
      },
      {
        path: 'activities',
        title: $localize`Fahrten`,
        canActivate: [authGuard],
        loadComponent: () =>
          import('../features/app-activity/components/activity-list/activity-list').then(
            (m) => m.ActivityList,
          ),
      },
      {
        path: 'activities/neu',
        title: $localize`Fahrt hinzufügen`,
        canActivate: [authGuard],
        loadComponent: () =>
          import('../features/app-activity/components/add-ride/add-ride').then((m) => m.AddRide),
      },
      {
        path: 'activities/mitbringen',
        title: $localize`Alte Fahrten mitbringen`,
        canActivate: [authGuard],
        loadComponent: () =>
          import('../features/app-activity/components/bring-rides/bring-rides').then(
            (m) => m.BringRides,
          ),
      },
      {
        path: 'pro',
        title: $localize`Kudos Pro`,
        canActivate: [authGuard],
        loadComponent: () => import('../features/app-pro/pro-page').then((m) => m.ProPage),
      },
      {
        path: 'konto',
        title: $localize`Konto`,
        canActivate: [authGuard],
        loadComponent: () =>
          import('../features/app-account/account-page/account-page').then((m) => m.AccountPage),
      },
      {
        path: 'konto/fahrer',
        title: $localize`Fahrer`,
        canActivate: [authGuard],
        loadComponent: () =>
          import('../features/app-account/rider-page/rider-page').then((m) => m.RiderPage),
      },
      {
        path: 'konto/fahrer/stirnflaeche',
        title: $localize`Stirnfläche vergleichen`,
        canActivate: [authGuard],
        loadComponent: () =>
          import('../features/app-account/frontal-area-page/frontal-area-page').then(
            (m) => m.FrontalAreaPage,
          ),
      },
      {
        path: 'konto/radcomputer',
        title: $localize`Radcomputer einrichten`,
        canActivate: [authGuard],
        loadComponent: () =>
          import('../features/app-account/radcomputer-page/radcomputer-page').then(
            (m) => m.RadcomputerPage,
          ),
      },
      {
        path: 'konto/verbindungen',
        title: $localize`Verbindungen`,
        canActivate: [authGuard],
        loadComponent: () =>
          import('../features/app-account/connections-page/connections-page').then(
            (m) => m.ConnectionsPage,
          ),
      },
      {
        path: 'konto/strava',
        title: 'Strava',
        canActivate: [authGuard],
        loadComponent: () =>
          import('../features/app-account/strava-page/strava-page').then((m) => m.StravaPage),
      },
      {
        path: 'konto/wahoo',
        title: 'Wahoo',
        canActivate: [authGuard],
        loadComponent: () =>
          import('../features/app-account/wahoo-page/wahoo-page').then((m) => m.WahooPage),
      },
      {
        // Rückweg von Wahoo. Verbunden wird nur, wer hier angemeldet ist und selbst angefangen hat.
        path: 'wahoo-callback',
        title: $localize`Wahoo verbinden`,
        canActivate: [authGuard],
        loadComponent: () =>
          import('../features/app-account/wahoo-callback/wahoo-callback').then(
            (m) => m.WahooCallback,
          ),
      },
      {
        path: 'konto/daten',
        title: $localize`Daten`,
        canActivate: [authGuard],
        loadComponent: () =>
          import('../features/app-account/data-page/data-page').then((m) => m.DataPage),
      },
      {
        path: 'rad-uebernehmen',
        title: $localize`Rad übernehmen`,
        canActivate: [authGuard],
        loadComponent: () =>
          import('../features/app-pass/pages/takeover-page/takeover-page').then(
            (m) => m.TakeoverPage,
          ),
      },
      {
        path: 'activity/:id',
        title: $localize`Fahrt`,
        canActivate: [authGuard],
        loadComponent: () =>
          import('../features/app-activity/components/activity-detail/activity-detail').then(
            (m) => m.ActivityDetail,
          ),
      },
      {
        path: 'radcomputer',
        // Ohne Konto: wer losfahren will, tippt auf „Start“. Gefragt wird nach der Fahrt.
        canActivate: [sessionGuard],
        loadChildren: () =>
          import('../features/app-radcomputer/radcomputer.routes').then(
            (m) => m.RADCOMPUTER_ROUTES,
          ),
      },
      {
        path: 'maintenance',
        // Ohne Guard landete man über die Links in den Mails (alle zeigen hierher) ohne
        // Session auf einer leeren Seite mit 401-Toasts, statt auf dem Login.
        canActivate: [authGuard],
        loadChildren: () => import('./maintenances.routes').then((m) => m.MAINTENANCE_ROUTES),
      },
    ],
  },
];
