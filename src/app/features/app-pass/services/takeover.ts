import { inject, Injectable } from '@angular/core';
import { NavigationService } from '../../../shared/services/navigation-service/navigation-service';
import { StravaService } from '../../../shared/services/strava-service/strava-service';
import { BikeBrakes, BikeType } from '../../app-maintenance/models/maintenance.models';

/** Ein Rad, das jemand gerade übernimmt. Übersteht den Umweg über Anmeldung und neues Konto. */
export interface PendingTakeover {
  token: string;
  secret: string;
  title: string;
  bike_type: BikeType;
  brakes: BikeBrakes;
  /** Bei manchen Teilen sind die km unbekannt (Strava-Fahrten des Vorbesitzers). */
  incomplete: boolean;
}

const STORAGE_KEY = 'kudos.takeover';
/** Danach ist es keine Übernahme mehr, die jemand gerade macht. */
const KEEP_MS = 24 * 3600 * 1000;

@Injectable({ providedIn: 'root' })
export class Takeover {
  private readonly nav = inject(NavigationService);
  private readonly account = inject(StravaService);
  /** Falls der Browser nichts speichert, reicht es wenigstens ohne Umweg. */
  private kept: PendingTakeover | null = null;

  /** Merkt sich das Rad und geht es holen. Wer kein Konto hat, legt vorher eins an. */
  begin(takeover: PendingTakeover): void {
    this.kept = takeover;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...takeover, at: Date.now() }));
    } catch {
      // Dann bleibt es bei `kept`.
    }
    const goTakeOver = () => void this.nav.goTo(this.nav.to.takeOver());
    if (this.account.user()) {
      goTakeOver();
      return;
    }
    this.account.fetchUser().subscribe({
      next: goTakeOver,
      error: () => {
        this.nav.rememberReturnUrl(this.nav.to.takeOver().join('/'));
        void this.nav.goTo(this.nav.to.register());
      },
    });
  }

  pending(): PendingTakeover | null {
    if (this.kept) return this.kept;
    try {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as
        | (PendingTakeover & { at: number })
        | null;
      return stored && Date.now() - stored.at < KEEP_MS ? stored : null;
    } catch {
      return null;
    }
  }

  forget(): void {
    this.kept = null;
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Dann ist auch nichts gespeichert.
    }
  }
}
