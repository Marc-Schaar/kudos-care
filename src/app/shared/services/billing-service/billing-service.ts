import { LANGUAGE } from '../../../core/i18n/language';
import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../../environments/environment';

export type ProPlan = 'monthly' | 'yearly';

/** `GET billing/status/` (Backend `app_billing/views.py`). */
export interface BillingStatus {
  pro: boolean;
  /** Sperren aktiv? Vorher hat jeder Pro. */
  enforced: boolean;
  entitlement: {
    source: 'web' | 'apple' | 'google' | 'grant';
    status: string;
    plan: string;
    expires_at: string | null;
    cancel_url: string;
    update_payment_url: string;
  } | null;
  checkout: {
    environment: 'sandbox' | 'production';
    client_token: string;
    prices: Record<ProPlan, string>;
    available: boolean;
  };
  profile_id: number;
}

/** Minimal, was wir von Paddle.js v2 brauchen. */
interface PaddleJs {
  Environment: { set(env: string): void };
  Initialize(options: { token: string; eventCallback?: (event: { name?: string }) => void }): void;
  Checkout: {
    open(options: {
      items: { priceId: string; quantity: number }[];
      customData: Record<string, string>;
      customer?: { email: string };
      settings?: { successUrl?: string; locale?: string; displayMode?: string };
    }): void;
  };
}

declare global {
  interface Window {
    Paddle?: PaddleJs;
  }
}

/** Fester Pfad, Paddle versioniert über `/v2/`. */
const PADDLE_JS = 'https://cdn.paddle.com/paddle/v2/paddle.js';

/**
 * Kudos Pro im Web: Status lesen und Paddles Checkout öffnen.
 *
 * Bezahlt wird bei Paddle (Merchant of Record), freigeschaltet ausschließlich per Webhook im
 * Backend. Der Checkout trägt deshalb die Profil-Id als `customData`; nach dem Kauf fragt die
 * Pro-Seite den Status ein paar Mal nach, bis der Webhook angekommen ist.
 */
@Injectable({ providedIn: 'root' })
export class BillingService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl;
  private paddleReady?: Promise<PaddleJs>;

  readonly status = signal<BillingStatus | null>(null);

  load(): Observable<BillingStatus> {
    return this.http
      .get<BillingStatus>(`${this.baseUrl}/billing/status/`)
      .pipe(tap((s) => this.status.set(s)));
  }

  async openCheckout(plan: ProPlan, email?: string): Promise<void> {
    const status = this.status();
    if (!status?.checkout.available) throw new Error('checkout_unavailable');
    const paddle = await this.paddle(status);
    paddle.Checkout.open({
      items: [{ priceId: status.checkout.prices[plan], quantity: 1 }],
      customData: { profile_id: String(status.profile_id) },
      ...(email ? { customer: { email } } : {}),
      settings: { successUrl: `${location.origin}/app/pro?danke=1`, locale: LANGUAGE },
    });
  }

  private paddle(status: BillingStatus): Promise<PaddleJs> {
    this.paddleReady ??= new Promise<PaddleJs>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = PADDLE_JS;
      script.async = true;
      script.onload = () => {
        const paddle = window.Paddle;
        if (!paddle) return reject(new Error('paddle_missing'));
        if (status.checkout.environment === 'sandbox') paddle.Environment.set('sandbox');
        paddle.Initialize({ token: status.checkout.client_token });
        resolve(paddle);
      };
      script.onerror = () => {
        this.paddleReady = undefined;
        reject(new Error('paddle_load_failed'));
      };
      document.head.appendChild(script);
    });
    return this.paddleReady;
  }
}
