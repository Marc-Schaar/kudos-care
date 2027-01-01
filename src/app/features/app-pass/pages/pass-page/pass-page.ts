import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DayPipe } from '../../../../core/i18n/day-pipe';
import { pageTitle } from '../../../../core/page-title/page-title';
import {
  LoadError,
  LoadFailure,
  loadFailure,
} from '../../../../shared/components/load-error/load-error';
import { Skeleton } from '../../../../shared/components/skeleton/skeleton';
import { NavigationService } from '../../../../shared/services/navigation-service/navigation-service';
import { environment } from '../../../../../environments/environment';
import { PassSheetView } from '../../components/pass-sheet/pass-sheet';
import { PdfButton } from '../../components/pdf-button/pdf-button';
import { PublicPass } from '../../models/pass.models';
import { PassService } from '../../services/pass-service';
import { Takeover } from '../../services/takeover';

/**
 * Der Rad-Pass, wie ihn jeder mit dem Link sieht, ohne Konto. Steht hinter der Adresse ein `#…`,
 * kam der Link vom Verkäufer selbst: damit kann der Käufer das Rad übernehmen. Der Teil hinter `#`
 * verlässt den Browser nicht, er steht also in keinem Server-Protokoll.
 */
@Component({
  selector: 'app-pass-page',
  imports: [PassSheetView, PdfButton, RouterLink, LoadError, Skeleton, DayPipe],
  templateUrl: './pass-page.html',
  styleUrl: './pass-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PassPage {
  protected readonly nav = inject(NavigationService);
  private readonly service = inject(PassService);
  private readonly takeover = inject(Takeover);
  private readonly route = inject(ActivatedRoute);

  private readonly token = this.route.snapshot.paramMap.get('token') ?? '';
  /** Ohne den Schlüssel hinter `#`: der gehört nicht auf ein Blatt Papier. */
  protected readonly link = `${environment.redirectUrl}/pass/${this.token}`;
  private readonly secret = toSignal(this.route.fragment);

  protected readonly pass = signal<PublicPass | null>(null);
  protected readonly failure = signal<LoadFailure | null>(null);
  protected readonly starting = signal(false);

  protected readonly canTakeOver = computed(() => {
    const pass = this.pass();
    return pass?.state === 'open' && pass.handover_open && !!this.secret();
  });
  /** Der Link war zum Übernehmen gedacht, gilt dafür aber nicht mehr. */
  protected readonly tooLate = computed(() => {
    const pass = this.pass();
    return pass?.state === 'open' && !pass.handover_open && !!this.secret();
  });

  constructor() {
    pageTitle(() => this.pass()?.sheet?.title, $localize`Rad-Pass`);
    this.load();
  }

  protected load(): void {
    this.failure.set(null);
    this.service.read(this.token).subscribe({
      next: (pass) => this.pass.set(pass),
      error: (err: HttpErrorResponse) => this.failure.set(loadFailure(err)),
    });
  }

  protected takeOver(): void {
    const sheet = this.pass()?.sheet;
    const secret = this.secret();
    if (!sheet || !secret) return;
    this.starting.set(true);
    this.takeover.begin({
      token: this.token,
      secret,
      title: sheet.title,
      bike_type: sheet.bike_type,
      brakes: sheet.brakes,
      incomplete: sheet.incomplete,
    });
  }
}
