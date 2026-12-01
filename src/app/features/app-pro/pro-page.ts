import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { NotificationService } from '../../shared/services/notification-service/notification-service';
import { BillingService, ProPlan } from '../../shared/services/billing-service/billing-service';
import { StravaService } from '../../shared/services/strava-service/strava-service';

/** Was Pro freischaltet. Dieselbe Aufteilung wie `docs/plaene/monetarisierung.md`, Abschnitt 3. */
export const PRO_FEATURES = [
  'Prognose für die nächste Fahrt, mit Wetter am Fahrtag und Vorhersage-Mails',
  'Was jede Fahrt gekostet hat: Aufschlüsselung, Verlauf entlang der Strecke, Jahresbilanz',
  'Mehrere Laufradsätze mit Kopplungen',
  'Aerodynamik: Auswertung, Live-Balken und Positionstest',
  'Kudos Texte zu Fahrten und Teilen (ohne Strava-Daten)',
];

export const FREE_FEATURES = [
  'Beliebig viele Räder, Teile und Wartungsintervalle',
  'Ampel mit Wetter-Gewichtung und Warn-Mails, wenn etwas fällig ist',
  'Strava-Sync, Upload zu Strava, Datei-Import, Radcomputer',
  'Verlauf, Datenexport, Konto löschen',
];

/** Preise wie im Plan. Abgerechnet wird mit den Preisen bei Paddle, das hier ist nur Anzeige. */
export const PRICES: Record<ProPlan, { label: string; price: string; hint: string }> = {
  monthly: { label: 'Monatlich', price: '2,99 €', hint: 'monatlich kündbar' },
  yearly: { label: 'Jährlich', price: '24,99 €', hint: 'entspricht 2,08 € im Monat' },
};

/** So oft fragt die Seite nach dem Kauf nach, bis Paddles Webhook angekommen ist. */
const POLL_TRIES = 10;
const POLL_MS = 3000;

@Component({
  selector: 'app-pro-page',
  imports: [DatePipe],
  templateUrl: './pro-page.html',
  styleUrl: './pro-page.css',
})
export class ProPage implements OnInit, OnDestroy {
  private readonly billing = inject(BillingService);
  private readonly kudos = inject(StravaService);
  private readonly notifications = inject(NotificationService);
  private readonly route = inject(ActivatedRoute);
  private poll?: ReturnType<typeof setInterval>;

  readonly status = this.billing.status;
  readonly busy = signal<ProPlan | null>(null);
  readonly waitingForPayment = signal(false);
  readonly proFeatures = PRO_FEATURES;
  readonly freeFeatures = FREE_FEATURES;
  readonly prices = PRICES;
  readonly plans: ProPlan[] = ['yearly', 'monthly'];

  /** Ein echtes Abo oder Geschenk — nicht nur „jeder hat Pro, solange nichts gesperrt ist“. */
  readonly entitlement = computed(() => this.status()?.entitlement ?? null);

  ngOnInit() {
    this.billing.load().subscribe();
    if (this.route.snapshot.queryParamMap.get('danke')) this.waitForWebhook();
  }

  ngOnDestroy() {
    clearInterval(this.poll);
  }

  async buy(plan: ProPlan) {
    this.busy.set(plan);
    try {
      await this.billing.openCheckout(plan, this.kudos.user()?.email || undefined);
    } catch {
      this.notifications.show('Die Kasse lässt sich gerade nicht öffnen.', 'error');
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
