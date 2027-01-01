import { DOCUMENT } from '@angular/common';
import {
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, EMPTY, exhaustMap, filter, interval, Observable, switchMap } from 'rxjs';

import { clockTime, DayPipe } from '../../../core/i18n/day-pipe';
import { ConfirmAction } from '../../../shared/components/confirm-action/confirm-action';
import { Icon } from '../../../shared/components/icon/icon';
import { LoadError } from '../../../shared/components/load-error/load-error';
import { Skeleton } from '../../../shared/components/skeleton/skeleton';
import { NavigationService } from '../../../shared/services/navigation-service/navigation-service';
import { NotificationService } from '../../../shared/services/notification-service/notification-service';
import { BikeService } from '../../app-maintenance/services/bike-service/bike-service';
import { Wahoo, WahooRides } from '../wahoo';

/** Solange alte Fahrten kommen, sieht die Seite nach. Macht Wahoo Pause, reicht es selten. */
const WATCH_MS = 4000;
const WATCH_PAUSED_MS = 30_000;

/** Wahoo verbinden, das Rad wählen, alte Fahrten holen, trennen. */
@Component({
  selector: 'app-wahoo-page',
  imports: [ConfirmAction, DayPipe, FormsModule, Icon, LoadError, RouterLink, Skeleton],
  templateUrl: './wahoo-page.html',
  styleUrls: ['../account.css', './wahoo-page.css'],
})
export class WahooPage {
  private readonly wahoo = inject(Wahoo);
  private readonly bikeService = inject(BikeService);
  private readonly notifications = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  readonly nav = inject(NavigationService);

  readonly state = this.wahoo.state;
  readonly busy = signal(false);
  readonly loadFailed = signal(false);
  /** Was gerade nicht geklappt hat, an der Stelle, an der es passiert ist. */
  readonly problem = signal<'connect' | 'bike' | 'history' | 'disconnect' | null>(null);
  readonly confirming = signal(false);
  private readonly question = viewChild<ElementRef<HTMLElement>>('question');

  readonly bikes = computed(() => this.bikeService.bikes().filter((bike) => !bike.retired));
  readonly running = computed(() => this.state()?.history?.status === 'running');
  /** Mehrere Räder und keins gewählt: alte Fahrten lägen dann alle auf keinem. */
  readonly bikeMissing = computed(() => this.bikes().length > 0 && this.state()?.bike === null);
  readonly resumesAt = computed(() => {
    const at = this.state()?.history?.resume_at;
    return at ? clockTime(new Date(at)) : '';
  });

  constructor() {
    this.reload();
    this.bikeService.fetchBikes().subscribe({ error: () => undefined });
    toObservable(
      computed(() => (!this.running() ? 0 : this.resumesAt() ? WATCH_PAUSED_MS : WATCH_MS)),
    )
      .pipe(
        switchMap((ms) => (ms ? interval(ms) : EMPTY)),
        filter(() => !this.document.hidden),
        exhaustMap(() => this.wahoo.load().pipe(catchError(() => EMPTY))),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  reload() {
    this.loadFailed.set(false);
    this.wahoo
      .load()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ error: () => this.loadFailed.set(true) });
  }

  connect() {
    this.run('connect', this.wahoo.authorize(), ({ url }) => this.leaveTo(url));
  }

  setBike(bike: number | null) {
    this.run('bike', this.wahoo.setBike(bike));
  }

  fetchHistory() {
    this.run('history', this.wahoo.fetchHistory());
  }

  ask() {
    this.confirming.set(true);
    setTimeout(() => this.question()?.nativeElement.focus());
  }

  disconnect(rides: WahooRides) {
    this.run('disconnect', this.wahoo.disconnect(rides), ({ deleted_rides }) => {
      this.confirming.set(false);
      this.notifications.show(
        rides === 'delete'
          ? $localize`${deleted_rides}:count: Fahrten von Wahoo gelöscht, der Verschleiß bleibt.`
          : $localize`Wahoo getrennt.`,
        'success',
      );
    });
  }

  /** Eigene Methode, damit Tests nicht wirklich wegspringen. */
  protected leaveTo(url: string) {
    this.document.location.href = url;
  }

  private run<T>(
    what: 'connect' | 'bike' | 'history' | 'disconnect',
    request: Observable<T>,
    done: (result: T) => void = () => undefined,
  ) {
    this.problem.set(null);
    this.busy.set(true);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        this.busy.set(false);
        done(result);
      },
      error: () => {
        this.busy.set(false);
        this.problem.set(what);
      },
    });
  }
}
