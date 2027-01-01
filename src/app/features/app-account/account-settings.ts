import { inject, Injectable, signal } from '@angular/core';
import { NotificationService } from '../../shared/services/notification-service/notification-service';
import {
  StravaService,
  UserSettingsPatch,
} from '../../shared/services/strava-service/strava-service';

type Flag =
  | 'weather_consent'
  | 'route_weather_consent'
  | 'ai_consent'
  | 'calibration_consent'
  | 'email_notifications_enabled'
  | 'ride_tips_enabled'
  | 'auto_upload_to_strava';

/** Speichert Einstellungen am Konto (`PATCH me/`), für alle Seiten unter `/app/konto`. */
@Injectable({ providedIn: 'root' })
export class AccountSettings {
  private readonly kudos = inject(StravaService);
  private readonly notifications = inject(NotificationService);

  readonly saving = signal(false);

  toggle(key: Flag) {
    const enabled = !this.kudos.user()?.[key];
    this.patch({ [key]: enabled }, () =>
      this.notifications.show(
        enabled ? $localize`Eingeschaltet.` : $localize`Ausgeschaltet.`,
        'info',
      ),
    );
  }

  patch(patch: UserSettingsPatch, done: () => void) {
    this.saving.set(true);
    this.kudos.updateSettings(patch).subscribe({
      next: () => {
        this.saving.set(false);
        done();
      },
      error: () => {
        this.saving.set(false);
        this.notifications.show($localize`Einstellung konnte nicht gespeichert werden.`, 'error');
      },
    });
  }
}
