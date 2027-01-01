import { HttpContext } from '@angular/common/http';
import { Injectable, effect, inject, untracked } from '@angular/core';

import { StravaService } from '../../shared/services/strava-service/strava-service';
import { unitRegion } from '../../shared/units/units';
import { SKIP_ERROR_TOAST } from '../interceptors/error-interceptor/error-interceptor';
import { ownLanguage } from './language';

/**
 * Merkt Sprache und Einheiten im Konto vor, denn Mails schreibt der Server, wenn niemand da ist. Es
 * gilt, was das zuletzt benutzte Gerät zeigt. Läuft still: klappt es nicht, kommt die nächste Mail
 * in der alten Sprache, und beim nächsten Öffnen geht es wieder.
 */
@Injectable({ providedIn: 'root' })
export class RegionSync {
  private readonly strava = inject(StravaService);
  private sent = '';

  constructor() {
    effect(() => {
      const user = this.strava.user();
      const units = unitRegion();
      if (!user) this.sent = '';
      // Ein älterer Server kennt die Felder nicht.
      if (!user || user.language === undefined || user.units === undefined) return;
      const language = ownLanguage();
      const wanted = `${language} ${units}`;
      if (wanted === `${user.language} ${user.units}` || wanted === this.sent) return;
      this.sent = wanted;
      untracked(() => this.send(language, units));
    });
  }

  private send(language: string, units: ReturnType<typeof unitRegion>): void {
    this.strava
      .updateSettings({ language, units }, new HttpContext().set(SKIP_ERROR_TOAST, true))
      .subscribe({ error: () => undefined });
  }
}
