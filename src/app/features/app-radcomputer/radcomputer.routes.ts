import { Routes } from '@angular/router';

import { DataPagesPage } from './menu/data-pages-page';
import { LivePage } from './menu/live-page';
import { MenuPage } from './menu/menu-page';
import { SavePage } from './menu/save-page';
import { SettingsPage } from './menu/settings-page';
import { WatchPage } from './menu/watch-page';
import { RoutePlanPage } from './nav/route-plan-page';
import { RadcomputerShell } from './radcomputer-shell';
import { RidePage } from './ride/ride-page';
import { TrainerPage } from './workout/trainer-page';
import { WorkoutPage } from './workout/workout-page';

/**
 * Unterseiten des Radcomputers. Bewusst ohne eigenes Lazy Loading: Der ganze Bereich kommt
 * als ein Paket, damit unterwegs ohne Netz kein Seitenwechsel scheitert.
 */
export const RADCOMPUTER_ROUTES: Routes = [
  {
    path: '',
    component: RadcomputerShell,
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'fahrt' },
      { path: 'fahrt', title: $localize`Radcomputer`, component: RidePage },
      { path: 'menue', title: $localize`Menü – Radcomputer`, component: MenuPage },
      {
        path: 'menue/route',
        title: $localize`Routenplanung – Radcomputer`,
        component: RoutePlanPage,
      },
      { path: 'menue/training', title: $localize`Training – Radcomputer`, component: WorkoutPage },
      {
        path: 'menue/rolle',
        title: $localize`Rollentrainer – Radcomputer`,
        component: TrainerPage,
      },
      {
        path: 'menue/speichern',
        title: $localize`Fahrt speichern – Radcomputer`,
        component: SavePage,
      },
      {
        path: 'menue/teilen',
        title: $localize`Standort teilen – Radcomputer`,
        component: LivePage,
      },
      { path: 'menue/uhr', title: $localize`Apple Watch – Radcomputer`, component: WatchPage },
      {
        path: 'menue/einstellungen',
        title: $localize`Einstellungen – Radcomputer`,
        component: SettingsPage,
      },
      {
        path: 'menue/einstellungen/datenseiten',
        title: $localize`Datenseiten – Radcomputer`,
        component: DataPagesPage,
      },
      { path: '**', redirectTo: 'fahrt' },
    ],
  },
];
