import { DayPipe } from '../../core/i18n/day-pipe';
import { LOCALE } from '../../core/i18n/language';
import { MarkPipe, PctPipe, UnitPipe } from '../../shared/units/measure-pipe';
import { exampleDistance } from '../../shared/units/units';
import { Component, computed, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { IS_NATIVE_APP } from '../../core/native/native';
import { Landscape } from '../../shared/components/landscape/landscape';
import { Stage } from '../../shared/components/stage/stage';
import { NotificationService } from '../../shared/services/notification-service/notification-service';
import { BillingService, ProPlan } from '../../shared/services/billing-service/billing-service';
import { StravaService } from '../../shared/services/strava-service/strava-service';
import { WearImpact } from '../app-activity/components/wear-impact/wear-impact';
import {
  EXAMPLE_KM,
  EXAMPLE_POSITIONS,
  EXAMPLE_RAIN_FROM_KM,
  EXAMPLE_REACH,
  EXAMPLE_WHEELS,
  exampleBreakdown,
  REACH_SCALE_KM,
} from './pro-example';

/** Was nie Pro wird. Dieselbe Aufteilung wie `docs/plaene/monetarisierung.md`, Abschnitt 3. */
export const FREE_FEATURES = [
  $localize`Beliebig viele Räder, Teile und Wartungsintervalle`,
  $localize`Ampel mit Wetter-Gewichtung und Warn-Mails, wenn etwas fällig ist`,
  $localize`Strava-Sync, Upload zu Strava, Datei-Import, Radcomputer`,
  $localize`Verlauf, Datenexport, Konto löschen`,
];

const euros = (value: number): string =>
  new Intl.NumberFormat(LOCALE, { style: 'currency', currency: 'EUR' }).format(value);

/** Preise wie im Plan. Abgerechnet wird mit den Preisen bei Paddle, das hier ist nur Anzeige. */
export const PRICES: Record<ProPlan, { label: string; price: string; hint: string }> = {
  monthly: { label: $localize`Monatlich`, price: euros(2.99), hint: $localize`monatlich kündbar` },
  yearly: {
    label: $localize`Jährlich`,
    price: euros(24.99),
    hint: $localize`entspricht ${euros(2.08)}:price: im Monat`,
  },
};

/** So oft fragt die Seite nach dem Kauf nach, bis Paddles Webhook angekommen ist. */
const POLL_TRIES = 10;
const POLL_MS = 3000;

/**
 * Zeigt Pro an einer Beispielfahrt statt als Liste: vorher, unterwegs, danach, zu Hause. Die
 * Strecke läuft links durch die Seite und wird ab dem Regen blau.
 */
@Component({
  selector: 'app-pro-page',
  imports: [DayPipe, Landscape, Stage, WearImpact, MarkPipe, PctPipe, UnitPipe],
  templateUrl: './pro-page.html',
  styleUrl: './pro-page.css',
})
export class ProPage implements OnInit, OnDestroy {
  private readonly billing = inject(BillingService);
  private readonly kudos = inject(StravaService);
  private readonly notifications = inject(NotificationService);
  private readonly route = inject(ActivatedRoute);
  private readonly native = inject(IS_NATIVE_APP);
  private poll?: ReturnType<typeof setInterval>;

  readonly status = this.billing.status;
  readonly busy = signal<ProPlan | null>(null);
  readonly waitingForPayment = signal(false);
  readonly freeFeatures = FREE_FEATURES;
  readonly prices = PRICES;
  readonly plans: ProPlan[] = ['yearly', 'monthly'];

  readonly rideKm = EXAMPLE_KM;
  readonly rainFromKm = EXAMPLE_RAIN_FROM_KM;
  readonly scaleKm = REACH_SCALE_KM;
  readonly ridePct = (EXAMPLE_KM / REACH_SCALE_KM) * 100;
  readonly reach = EXAMPLE_REACH;
  readonly positions = EXAMPLE_POSITIONS;
  readonly wheels = EXAMPLE_WHEELS;
  readonly breakdown = exampleBreakdown();
  readonly abs = Math.abs;

  /** Ein echtes Abo oder Geschenk — nicht nur „jeder hat Pro, solange nichts gesperrt ist“. */
  readonly entitlement = computed(() => this.status()?.entitlement ?? null);

  /**
   * Preise erst, wenn der Status da ist (sonst blitzen sie bei Abonnenten auf), und vor dem
   * Verkaufsstart nicht in den Store-Apps: dort gelten die Preise des Stores.
   */
  readonly showPrices = computed(() => {
    const status = this.status();
    if (!status || status.entitlement?.source === 'web') return false;
    return status.checkout.available || !this.native;
  });

  ngOnInit() {
    this.billing.load().subscribe();
    if (this.route.snapshot.queryParamMap.get('danke')) this.waitForWebhook();
  }

  ngOnDestroy() {
    clearInterval(this.poll);
  }

  protected readonly distance = exampleDistance;

  reachPct(km: number): number {
    return Math.min((km / REACH_SCALE_KM) * 100, 100);
  }

  async buy(plan: ProPlan) {
    this.busy.set(plan);
    try {
      await this.billing.openCheckout(plan, this.kudos.user()?.email || undefined);
    } catch {
      this.notifications.show($localize`Die Kasse lässt sich gerade nicht öffnen.`, 'error');
    } finally {
      this.busy.set(null);
    }
  }

  private waitForWebhook() {
    this.waitingForPayment.set(true);
    let tries = 0;
    this.poll = setInterval(() => {
      tries++;
      this.billing.load().subscribe((s) => {
        if (s.entitlement?.source === 'web' || tries >= POLL_TRIES) {
          clearInterval(this.poll);
          this.waitingForPayment.set(false);
          this.kudos.fetchUser().subscribe();
        }
      });
    }, POLL_MS);
  }
}
