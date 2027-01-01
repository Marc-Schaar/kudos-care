import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../../../shared/components/icon/icon';
import { NavigationService } from '../../../shared/services/navigation-service/navigation-service';
import { NotificationService } from '../../../shared/services/notification-service/notification-service';
import { StravaService } from '../../../shared/services/strava-service/strava-service';
import { AccountSettings } from '../account-settings';
import { SettingSwitch } from '../components/setting-switch/setting-switch';

/**
 * Strava verbinden, Hochladen erlauben, trennen. Das Trennen fragt mit Zahlen nach: Strava verlangt,
 * dass dann alle von dort bezogenen Fahrten gelöscht werden.
 */
@Component({
  selector: 'app-strava-page',
  imports: [Icon, RouterLink, SettingSwitch],
  templateUrl: './strava-page.html',
  styleUrl: '../account.css',
})
export class StravaPage {
  private readonly kudos = inject(StravaService);
  private readonly notifications = inject(NotificationService);
  readonly nav = inject(NavigationService);
  readonly settings = inject(AccountSettings);

  readonly user = this.kudos.user;
  readonly confirmingDisconnect = signal(false);
  readonly stravaRides = signal<number | null>(null);
  readonly disconnecting = signal(false);

  connectStrava() {
    window.location.href = this.kudos.stravaAuthorizeUrl('account');
  }

  sync() {
    this.kudos.triggerSync().subscribe();
  }

  requestDisconnect() {
    this.confirmingDisconnect.set(true);
    this.stravaRides.set(null);
    this.kudos.stravaRideCount().subscribe((count) => this.stravaRides.set(count));
  }

  disconnect() {
    this.disconnecting.set(true);
    this.kudos.disconnectStrava().subscribe({
      next: (res) => {
        this.disconnecting.set(false);
        this.confirmingDisconnect.set(false);
        this.kudos.fetchActivities().subscribe({ error: () => undefined });
        this.notifications.show(
          $localize`Strava getrennt. ${res.deleted_rides}:deleted_rides: Fahrten von Strava gelöscht, der Verschleiß bleibt.`,
          'success',
        );
      },
      error: () => this.disconnecting.set(false),
    });
  }
}
