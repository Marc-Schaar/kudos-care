import { Routes } from '@angular/router';
import { Dashboard } from '../features/app-dashboard/components/dashboard/dashboard';
import { Login } from '../features/app-login/components/login/login';
import { StravaCallback } from '../features/app-login/components/strava-callback/strava-callback';
import { authGuard } from '../features/app-login/guard/auth-guard';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('../features/app-landing/components/landingpage/landingpage').then(
        (m) => m.Landingpage,
      ),
  },
  // Alte Landing-Page-Url — leitet auf die jetzige Startseite weiter, falls noch irgendwo
  // (Lesezeichen, extern) darauf verlinkt wird.
  { path: 'landingpage', redirectTo: '', pathMatch: 'full' },
  {
    path: 'impressum',
    loadComponent: () =>
      import('../features/app-legal/components/imprint/imprint').then((m) => m.Imprint),
  },
  {
    path: 'datenschutz',
    loadComponent: () =>
      import('../features/app-legal/components/privacy/privacy').then((m) => m.Privacy),
  },
  {
    path: 'app',
    children: [
      { path: '', redirectTo: 'login', pathMatch: 'full' },
      { path: 'login', component: Login },
      // Der Link aus der Mail (Anmelden, Konto anlegen, Passwort vergessen).
      {
        path: 'login/link',
        loadComponent: () =>
          import('../features/app-login/components/login-link/login-link').then((m) => m.LoginLink),
      },
      {
        path: 'login/passwort-vergessen',
        loadComponent: () =>
          import('../features/app-login/components/forgot-password/forgot-password').then(
            (m) => m.ForgotPassword,
          ),
      },
      { path: 'strava-callback', component: StravaCallback },
      { path: 'dashboard', canActivate: [authGuard], component: Dashboard },
      {
        path: 'activities',
        canActivate: [authGuard],
        loadComponent: () =>
          import('../features/app-activity/components/activity-list/activity-list').then(
            (m) => m.ActivityList,
          ),
      },
      {
        path: 'activities/neu',
        canActivate: [authGuard],
        loadComponent: () =>
          import('../features/app-activity/components/add-ride/add-ride').then((m) => m.AddRide),
      },
      {
        path: 'pro',
        canActivate: [authGuard],
        loadComponent: () => import('../features/app-pro/pro-page').then((m) => m.ProPage),
      },
      {
        path: 'konto',
        canActivate: [authGuard],
        loadComponent: () =>
          import('../features/app-account/account-page/account-page').then((m) => m.AccountPage),
      },
      {
        path: 'activity/:id',
        canActivate: [authGuard],
        loadComponent: () =>
          import('../features/app-activity/components/activity-detail/activity-detail').then(
            (m) => m.ActivityDetail,
          ),
      },
      {
        path: 'radcomputer',
        canActivate: [authGuard],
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
