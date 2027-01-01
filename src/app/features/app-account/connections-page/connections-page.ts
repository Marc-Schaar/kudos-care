import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { clockTime } from '../../../core/i18n/day-pipe';
import { Icon } from '../../../shared/components/icon/icon';
import { NavigationService } from '../../../shared/services/navigation-service/navigation-service';
import { StravaService } from '../../../shared/services/strava-service/strava-service';
import { HealthRides, LookResult } from '../../app-activity/services/health-rides/health-rides';
import { BikeService } from '../../app-maintenance/services/bike-service/bike-service';
import { SettingSwitch } from '../components/setting-switch/setting-switch';
import { Wahoo } from '../wahoo';

/**
 * Woher Fahrten von selbst kommen. Jede Quelle ist ein Abschnitt; was an ihr einzustellen ist, steht
 * dort. Strava und Wahoo haben eigene Seiten, weil man sie dort verbindet und trennt.
 */
@Component({
  selector: 'app-connections-page',
  imports: [FormsModule, Icon, RouterLink, SettingSwitch],
  templateUrl: './connections-page.html',
  styleUrl: '../account.css',
})
export class ConnectionsPage {
  private readonly bikeService = inject(BikeService);
  readonly nav = inject(NavigationService);
  readonly user = inject(StravaService).user;
  readonly health = inject(HealthRides);
  private readonly wahooLink = inject(Wahoo);
  /** Erst zu sehen, wenn der Server Zugang zu Wahoo hat oder von früher Fahrten da sind. */
  readonly wahoo = computed(() => {
    const state = this.wahooLink.state();
    return state && (state.available || state.connected || state.rides > 0) ? state : null;
  });

  /** Nach dem Einschalten: das Telefon hat die Erlaubnis nicht gegeben. */
  readonly denied = signal(false);
  readonly busy = signal(false);
  readonly lookResult = signal<LookResult | null>(null);
  readonly lookedAt = computed(() => {
    const look = this.health.lastLook();
    return look ? clockTime(look.at) : '';
  });

  readonly bikes = computed(() =>
    this.bikeService.bikes().filter((bike) => !bike.retired || bike.id === this.health.bike()),
  );

  constructor() {
    this.wahooLink.load().subscribe({ error: () => undefined });
    if (!this.health.kind) return;
    void this.health.check();
    this.bikeService.fetchBikes().subscribe({ error: () => undefined });
  }

  async lookNow() {
    this.lookResult.set(null);
    this.lookResult.set(await this.health.look(true));
  }

  async toggleHealth() {
    this.denied.set(false);
    this.lookResult.set(null);
    if (this.health.on()) return this.health.turnOff();
    this.busy.set(true);
    try {
      const allowed = await this.health.connect();
      const bikes = this.bikes();
      if (allowed) this.health.turnOn(bikes.length === 1 ? bikes[0].id : null);
      this.denied.set(!allowed);
    } catch {
      this.denied.set(true);
    } finally {
      this.busy.set(false);
    }
  }
}
