import { HttpContext } from '@angular/common/http';
import { Injectable, effect, inject, untracked } from '@angular/core';

import {
  CurrentUser,
  StravaService,
  UserSettingsPatch,
} from '../../shared/services/strava-service/strava-service';
import { unitRegion } from '../../shared/units/units';
import { SKIP_ERROR_TOAST } from '../interceptors/error-interceptor/error-interceptor';
import { ownLanguage } from './language';

type Region = Required<Pick<UserSettingsPatch, 'language' | 'units' | 'timezone'>>;

const deviceTimezone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Was im Konto anders steht. Felder, die ein älterer Server nicht kennt, bleiben weg. */
function differing(wanted: Region, user: CurrentUser): Partial<Region> {
  const keys = Object.keys(wanted) as (keyof Region)[];
  const changed = keys.filter((key) => user[key] !== undefined && user[key] !== wanted[key]);
  return Object.fromEntries(changed.map((key) => [key, wanted[key]]));
}

/**
 * Merkt Sprache, Einheiten und Zeitzone im Konto vor, denn Nachrichten schreibt der Server, wenn
 * niemand da ist. Es gilt, was das zuletzt benutzte Gerät zeigt. Läuft still: klappt es nicht, kommt
 * die nächste in der alten Sprache, und beim nächsten Öffnen geht es wieder.
 */
@Injectable({ providedIn: 'root' })
export class RegionSync {
  private readonly strava = inject(StravaService);
  private sent = '';

  constructor() {
    effect(() => {
      const user = this.strava.user();
      const wanted = { language: ownLanguage(), units: unitRegion(), timezone: deviceTimezone() };
      if (!user) {
        this.sent = '';
        return;
      }
      const patch = differing(wanted, user);
      const key = JSON.stringify(patch);
      if (!Object.keys(patch).length || key === this.sent) return;
      this.sent = key;
      untracked(() => this.send(patch));
    });
  }

  private send(patch: UserSettingsPatch): void {
    this.strava
      .updateSettings(patch, new HttpContext().set(SKIP_ERROR_TOAST, true))
      .subscribe({ error: () => undefined });
  }
}
