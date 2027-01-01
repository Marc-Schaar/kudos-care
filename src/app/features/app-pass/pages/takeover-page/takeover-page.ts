import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Stage } from '../../../../shared/components/stage/stage';
import { NavigationService } from '../../../../shared/services/navigation-service/navigation-service';
import { BikeArt } from '../../../app-maintenance/components/bike-art/bike-art';
import { BikeService } from '../../../app-maintenance/services/bike-service/bike-service';
import { ClaimedBike } from '../../models/pass.models';
import { PassService } from '../../services/pass-service';
import { Takeover } from '../../services/takeover';

/**
 * Der Moment, in dem das Rad den Besitzer wechselt. Übernommen wird gleich beim Öffnen: wer hier
 * ankommt, hat auf dem Pass schon „Rad übernehmen“ getippt und sich danach höchstens angemeldet.
 */
@Component({
  selector: 'app-takeover-page',
  imports: [BikeArt, RouterLink, Stage],
  templateUrl: './takeover-page.html',
  styleUrl: './takeover-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TakeoverPage {
  protected readonly nav = inject(NavigationService);
  private readonly service = inject(PassService);
  private readonly takeover = inject(Takeover);
  private readonly bikes = inject(BikeService);

  protected readonly pending = this.takeover.pending();
  protected readonly claimed = signal<ClaimedBike | null>(null);
  protected readonly problem = signal<string | null>(null);
  /** Kein Nein vom Server, nur keine Verbindung: nochmal versuchen hilft. */
  protected readonly canRetry = signal(false);

  constructor() {
    this.claim();
  }

  protected claim(): void {
    const pending = this.pending;
    if (!pending) return;
    this.problem.set(null);
    this.service.claim(pending.token, pending.secret).subscribe({
      next: (bike) => {
        this.takeover.forget();
        this.claimed.set(bike);
        this.bikes.fetchBikes().subscribe({ error: () => undefined });
      },
      error: (err: HttpErrorResponse) => {
        const answer = (err.error as { error?: string } | null)?.error;
        const refused = err.status >= 400 && err.status < 500 && !!answer;
        if (refused) this.takeover.forget();
        this.canRetry.set(!refused);
        this.problem.set(
          refused
            ? answer
            : $localize`Der Server antwortet gerade nicht. Das Rad ist noch beim Vorbesitzer, versuch es gleich nochmal.`,
        );
      },
    });
  }
}
