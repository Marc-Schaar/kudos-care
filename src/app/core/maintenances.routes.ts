import { Routes } from '@angular/router';

/**
 * Routen des Wartungsbereichs. Ein Rad hat zwei Seiten, getrennt nach der Frage, mit der man
 * kommt: der **Showroom** (`bikes/:id`) beantwortet "kann ich losfahren?" und verändert nichts,
 * die **Werkstatt** (`bikes/:id/werkstatt`) beantwortet "was muss ich tun?". Unter der Werkstatt
 * liegen die Orte, an denen man etwas tut: Laufräder wechseln und der Keller. Eine Baugruppe
 * hat ihre eigene Seite; einzelne Aktionen gehen als Bottom Sheet über der Seite auf.
 *
 * Die Navigationsleiste liegt bewusst NICHT hier, sondern in der App-Shell
 * (`shared/components/main-nav`): sobald sie auf Fahrten und Start verweist, muss sie
 * auch dort stehen bleiben.
 *
 * `title` nennt den Ort; den Namen des Rads setzen die Seiten davor (`pageTitle()`). Der Showroom
 * hat keinen, dort steht nur das Rad.
 */
export const MAINTENANCE_ROUTES: Routes = [
  {
    path: '',
    title: $localize`Räder`,
    loadComponent: () =>
      import('../features/app-maintenance/pages/bike-list/bike-list').then((m) => m.BikeListPage),
  },
  {
    path: 'bikes/:id',
    loadComponent: () =>
      import('../features/app-maintenance/pages/showroom-page/showroom-page').then(
        (m) => m.ShowroomPage,
      ),
  },
  {
    path: 'bikes/:id/werkstatt',
    title: $localize`Werkstatt`,
    loadComponent: () =>
      import('../features/app-maintenance/pages/workshop-page/workshop-page').then(
        (m) => m.WorkshopPage,
      ),
  },
  {
    path: 'bikes/:id/werkstatt/laufraeder',
    title: $localize`Laufräder`,
    loadComponent: () =>
      import('../features/app-maintenance/pages/wheels-page/wheels-page').then((m) => m.WheelsPage),
  },
  {
    path: 'bikes/:id/werkstatt/keller',
    title: $localize`Keller`,
    loadComponent: () =>
      import('../features/app-maintenance/pages/cellar-page/cellar-page').then((m) => m.CellarPage),
  },
  {
    path: 'bikes/:id/werkstatt/verlauf',
    title: $localize`Verlauf`,
    loadComponent: () =>
      import('../features/app-maintenance/pages/history-page/history-page').then(
        (m) => m.HistoryPage,
      ),
  },
  {
    path: 'bikes/:id/pass',
    title: $localize`Rad-Pass`,
    loadComponent: () =>
      import('../features/app-pass/pages/seller-page/seller-page').then((m) => m.SellerPage),
  },
  {
    path: 'bikes/:id/baugruppen/:assemblyId',
    title: $localize`Baugruppe`,
    loadComponent: () =>
      import('../features/app-maintenance/pages/assembly-page/assembly-page').then(
        (m) => m.AssemblyPage,
      ),
  },
  // Alte Adresse, die in Lesezeichen stehen kann. Steht hinter laufraeder/keller/verlauf,
  // sonst hielte sie die drei für eine Baugruppen-Id.
  { path: 'bikes/:id/werkstatt/:assemblyId', redirectTo: 'bikes/:id/baugruppen/:assemblyId' },
];
