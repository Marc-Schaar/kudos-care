import { Injector } from '@angular/core';

import { HEALTH } from './health';

/** Store-App: neue Fahrten aus den Gesundheitsdaten von selbst holen. Im Browser lädt hier nichts. */
export async function watchHealth(injector: Injector): Promise<void> {
  if (!injector.get(HEALTH)) return;
  const { HealthRides } =
    await import('../../features/app-activity/services/health-rides/health-rides');
  injector.get(HealthRides).start();
}
