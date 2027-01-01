import { effect, inject, untracked } from '@angular/core';

import { StravaService } from '../../../shared/services/strava-service/strava-service';

/**
 * Für alles, was im Konto liegt: `load` läuft sofort, außer hier fährt ein Gast, und noch einmal,
 * sobald er sich anmeldet. Meldet sich jemand ab, räumt `clear` auf, was ihm gehört.
 */
export function syncWithAccount(load: () => void, clear: () => void = () => undefined): void {
  const kudos = inject(StravaService);
  let guest = kudos.signedOut();
  if (guest) clear();
  else load();
  effect(() => {
    const out = kudos.signedOut();
    if (out === guest) return;
    guest = out;
    untracked(out ? clear : load);
  });
}
