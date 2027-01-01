import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { filter, interval, Observable, switchMap, take } from 'rxjs';
import { environment } from '../../../../../environments/environment';
import { DayPipe } from '../../../../core/i18n/day-pipe';
import { ConfirmAction } from '../../../../shared/components/confirm-action/confirm-action';
import { Icon } from '../../../../shared/components/icon/icon';
import {
  LoadError,
  LoadFailure,
  loadFailure,
} from '../../../../shared/components/load-error/load-error';
import { Skeleton } from '../../../../shared/components/skeleton/skeleton';
import { Stage } from '../../../../shared/components/stage/stage';
import { NavigationService } from '../../../../shared/services/navigation-service/navigation-service';
import { NotificationService } from '../../../../shared/services/notification-service/notification-service';
import { UnitPipe } from '../../../../shared/units/measure-pipe';
import { fromField, toField } from '../../../../shared/units/units';
import { BikeService } from '../../../app-maintenance/services/bike-service/bike-service';
import { PassSheetView } from '../../components/pass-sheet/pass-sheet';
import { PdfButton } from '../../components/pdf-button/pdf-button';
import { QrCode } from '../../components/qr-code/qr-code';
import { OwnPass, OwnPassPatch } from '../../models/pass.models';
import { PassService } from '../../services/pass-service';

/** So oft und so lange sieht die Seite nach, ob der Käufer das Rad schon hat. */
const WATCH_MS = 5000;
const WATCH_TIMES = 120;

/**
 * Der Rad-Pass aus Sicht des Verkäufers, in der Reihenfolge eines Verkaufs: herzeigen, dann
 * übergeben. Daneben die Angaben, die nur er kennt, und darunter genau das Blatt, das andere sehen.
 */
@Component({
  selector: 'app-seller-page',
  imports: [
    ConfirmAction,
    DayPipe,
    FormsModule,
    Icon,
    LoadError,
    PassSheetView,
    PdfButton,
    QrCode,
    RouterLink,
    Skeleton,
    Stage,
    UnitPipe,
  ],
  templateUrl: './seller-page.html',
  styleUrl: './seller-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SellerPage {
  protected readonly nav = inject(NavigationService);
  private readonly service = inject(PassService);
  private readonly bikes = inject(BikeService);
  private readonly notifications = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly titleField = viewChild<ElementRef<HTMLInputElement>>('titleField');

  protected readonly bikeId = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));
  protected readonly pass = signal<OwnPass | null>(null);
  protected readonly failure = signal<LoadFailure | null>(null);
  protected readonly busy = signal(false);

  /** Der Pass kennt den neuesten Namen: hier lässt er sich auch ändern. */
  protected readonly bikeName = computed(() => {
    const pass = this.pass();
    if (pass?.title) return pass.title;
    const known = [this.bikes.selectedBike(), ...this.bikes.bikes()];
    return known.find((bike) => bike?.id === this.bikeId)?.name ?? null;
  });

  // ── Angaben ────────────────────────────────────────────────────────────────
  protected readonly title = signal('');
  protected readonly km = signal<number | null>(null);
  protected readonly frameNumber = signal('');
  protected readonly withCellar = signal(true);
  /** Ohne Namen gibt es keinen Pass. */
  protected readonly titleMissing = signal(false);

  /** Nur, was sich gegenüber dem Gespeicherten geändert hat. */
  private readonly changes = computed<OwnPassPatch>(() => {
    const saved = this.pass();
    if (!saved) return {};
    const km = this.km();
    return {
      ...(this.title().trim() !== saved.title && { title: this.title().trim() }),
      ...(km !== toField(saved.declared_km) && { declared_km: fromField(km) }),
      ...(this.frameNumber().trim() !== saved.frame_number && {
        frame_number: this.frameNumber().trim(),
      }),
      ...(this.withCellar() !== saved.with_cellar && { with_cellar: this.withCellar() }),
    };
  });
  protected readonly changed = computed(() => Object.keys(this.changes()).length > 0);

  // ── Links ──────────────────────────────────────────────────────────────────
  protected readonly link = computed(() => {
    const token = this.pass()?.token;
    return token ? `${environment.redirectUrl}/pass/${token}` : '';
  });
  /** Der Schlüssel steht hinter `#`: so kommt er nie bei einem Server an. */
  protected readonly handoverLink = computed(() => {
    const handover = this.pass()?.handover;
    return handover ? `${this.link()}#${handover.secret}` : '';
  });
  protected readonly canShare = typeof navigator !== 'undefined' && 'share' in navigator;

  constructor() {
    this.load();
    if (!this.bikeName()) this.bikes.fetchBikes().subscribe({ error: () => undefined });
    effect((onCleanup) => {
      const token = this.handoverLink() && this.pass()?.token;
      if (!token) return;
      const watch = this.watch(token).subscribe({
        next: () => this.load(),
        error: () => undefined,
      });
      onCleanup(() => watch.unsubscribe());
    });
  }

  protected load(): void {
    this.failure.set(null);
    this.service
      .own(this.bikeId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (pass) => this.show(pass),
        error: (err: HttpErrorResponse) => this.failure.set(loadFailure(err)),
      });
  }

  protected save(): void {
    if (this.changed()) {
      this.run(this.service.change(this.bikeId, this.changes()), $localize`Angaben gespeichert.`);
    }
  }

  protected publish(): void {
    this.withTitle(() => this.service.publish(this.bikeId));
  }

  protected withdraw(): void {
    this.run(this.service.withdraw(this.bikeId), $localize`Link zurückgezogen.`);
  }

  protected openHandover(): void {
    this.withTitle(() => this.service.openHandover(this.bikeId));
  }

  protected closeHandover(): void {
    this.run(this.service.closeHandover(this.bikeId), $localize`Übergabe abgebrochen.`);
  }

  protected async copy(link: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(link);
      this.notifications.show($localize`Link kopiert.`, 'success');
    } catch {
      this.notifications.show(
        $localize`Kopieren geht hier nicht. Halte den Link gedrückt und kopiere ihn von Hand.`,
        'error',
      );
    }
  }

  protected async share(link: string): Promise<void> {
    const title = this.pass()?.title ?? '';
    try {
      await navigator.share({ title: $localize`Rad-Pass: ${title}:title:`, url: link });
    } catch (err) {
      // Wer das Teilen-Blatt schließt, hat es sich nur anders überlegt.
      if ((err as DOMException).name !== 'AbortError') await this.copy(link);
    }
  }

  /** Der Link gilt für das, was im Formular steht, auch wenn es noch niemand gespeichert hat. */
  private withTitle(action: () => Observable<OwnPass>): void {
    if (!this.title().trim()) {
      this.titleMissing.set(true);
      this.titleField()?.nativeElement.focus();
      return;
    }
    this.run(
      this.changed()
        ? this.service.change(this.bikeId, this.changes()).pipe(switchMap(action))
        : action(),
    );
  }

  private run(request: Observable<OwnPass>, done?: string): void {
    this.busy.set(true);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (pass) => {
        this.busy.set(false);
        this.show(pass);
        if (done) this.notifications.show(done, 'success');
      },
      error: (err: HttpErrorResponse) => {
        this.busy.set(false);
        const answer = (err.error as { error?: string } | null)?.error;
        this.notifications.show(
          answer ?? $localize`Das hat nicht geklappt. Versuch es gleich nochmal.`,
          'error',
        );
      },
    });
  }

  private show(pass: OwnPass): void {
    this.pass.set(pass);
    this.title.set(pass.title);
    this.km.set(toField(pass.declared_km));
    this.frameNumber.set(pass.frame_number);
    this.withCellar.set(pass.with_cellar);
    this.titleMissing.set(false);
  }

  /** Meldet sich einmal, sobald der Käufer das Rad übernommen hat. */
  private watch(token: string): Observable<unknown> {
    return interval(WATCH_MS).pipe(
      take(WATCH_TIMES),
      filter(() => document.visibilityState === 'visible'),
      switchMap(() => this.service.read(token)),
      filter((answer) => answer.state === 'handed_over'),
      take(1),
    );
  }
}
