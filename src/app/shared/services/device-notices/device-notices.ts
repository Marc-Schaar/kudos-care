import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/error-interceptor/error-interceptor';
import { IS_NATIVE_APP } from '../../../core/native/native';
import { StravaService } from '../strava-service/strava-service';

/**
 * - `unsupported`: dieser Browser kann es nicht, oder es ist die Store-App.
 * - `needs-install`: iPhone im Browser. Es geht, sobald die App auf dem Home-Bildschirm liegt.
 * - `blocked`: in den Einstellungen des Browsers verboten, fragen geht nicht mehr.
 */
export type NoticeStatus = 'unsupported' | 'needs-install' | 'blocked' | 'off' | 'on';

const WORKER = '/sw.js';
const URL_PUSH = `${environment.apiUrl}/notifications/push/`;
const RECORDING = '/app/radcomputer';
/** Länger hält das Abmelden des Geräts niemanden beim Abmelden vom Konto auf. */
const FORGET_WITHIN_MS = 3000;

const isIos = (): boolean =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1);

const isSupported = (): boolean =>
  'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

function bytes(base64url: string): Uint8Array<ArrayBuffer> {
  const text = atob(base64url.replaceAll('-', '+').replaceAll('_', '/'));
  return Uint8Array.from(text, (char) => char.charCodeAt(0));
}

const sameKey = (subscription: PushSubscription, key: Uint8Array): boolean => {
  const own = subscription.options.applicationServerKey;
  if (!own) return true;
  const mine = new Uint8Array(own);
  return mine.length === key.length && mine.every((byte, index) => byte === key[index]);
};

/**
 * Nachrichten auf diesem Gerät (Web Push), höchstens eine am Tag. Was drinsteht und wann sie kommt,
 * entscheidet der Server; hier wird nur das Gerät an- und abgemeldet.
 */
@Injectable({ providedIn: 'root' })
export class DeviceNotices {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly kudos = inject(StravaService);
  private readonly quiet = { context: new HttpContext().set(SKIP_ERROR_TOAST, true) };

  private readonly possible = !inject(IS_NATIVE_APP) && isSupported();
  private readonly current = signal<NoticeStatus>(
    this.possible ? 'off' : !inject(IS_NATIVE_APP) && isIos() ? 'needs-install' : 'unsupported',
  );
  readonly status = this.current.asReadonly();
  readonly busy = signal(false);
  /** Ein Schalter hat hier etwas zu schalten. */
  readonly switchable = computed(() => this.status() === 'off' || this.status() === 'on');

  private bound = false;

  constructor() {
    if (!this.possible) return;
    if (Notification.permission === 'denied') this.current.set('blocked');
    navigator.serviceWorker.addEventListener('message', (event) => this.follow(event.data));
    effect(() => {
      if (!this.kudos.user()) {
        this.bound = false;
        return;
      }
      if (this.bound) return;
      this.bound = true;
      untracked(() => void this.restore());
    });
  }

  /** Muss direkt aus einem Tipp kommen, sonst fragt Safari nicht. False, wenn es nicht klappte. */
  async enable(): Promise<boolean> {
    if (!this.possible || this.busy()) return false;
    this.busy.set(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        this.current.set(permission === 'denied' ? 'blocked' : 'off');
        return false;
      }
      await navigator.serviceWorker.register(WORKER);
      await this.subscribe(await navigator.serviceWorker.ready);
      this.current.set('on');
      return true;
    } catch {
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  async disable(): Promise<void> {
    const subscription = await this.subscription();
    this.current.set(Notification.permission === 'denied' ? 'blocked' : 'off');
    if (!subscription) return;
    // Erst beim Browser abmelden: dann kommt nichts mehr an, auch wenn der Server es nicht erfährt.
    const { endpoint } = subscription;
    await subscription.unsubscribe();
    await firstValueFrom(this.http.delete(URL_PUSH, { ...this.quiet, body: { endpoint } })).catch(
      () => undefined,
    );
  }

  /** Vor dem Abmelden: auf einem fremden Gerät soll nichts über die eigenen Räder aufgehen. */
  async forget(): Promise<void> {
    if (this.status() !== 'on') return;
    const patience = new Promise<void>((resolve) => setTimeout(resolve, FORGET_WITHIN_MS));
    await Promise.race([this.disable().catch(() => undefined), patience]);
  }

  /** War dieses Gerät schon angemeldet, gehört es jetzt diesem Konto. */
  private async restore(): Promise<void> {
    try {
      if (!(await this.subscription()) || Notification.permission !== 'granted') return;
      this.current.set('on');
      await this.subscribe(await navigator.serviceWorker.ready);
    } catch {
      // Beim nächsten Öffnen wieder.
    }
  }

  private async subscription(): Promise<PushSubscription | null> {
    const registration = this.possible ? await navigator.serviceWorker.getRegistration('/') : null;
    return (await registration?.pushManager.getSubscription()) ?? null;
  }

  private async subscribe(registration: ServiceWorkerRegistration): Promise<void> {
    const { public_key } = await firstValueFrom(
      this.http.get<{ public_key: string }>(URL_PUSH, this.quiet),
    );
    const applicationServerKey = bytes(public_key);
    let subscription = await registration.pushManager.getSubscription();
    if (subscription && !sameKey(subscription, applicationServerKey)) {
      await subscription.unsubscribe();
      subscription = null;
    }
    subscription ??= await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey,
    });
    const { endpoint, keys } = subscription.toJSON();
    await firstValueFrom(this.http.post(URL_PUSH, { endpoint, keys }, this.quiet));
  }

  /** Jemand hat auf die Nachricht getippt, während die App offen war. */
  private follow(data: unknown): void {
    if (!data || typeof data !== 'object' || !('type' in data) || !('path' in data)) return;
    const { type, path } = data;
    if (type !== 'kudos-open' || typeof path !== 'string' || !path.startsWith('/app/')) return;
    if (this.router.url.startsWith(RECORDING)) return;
    void this.router.navigateByUrl(path);
  }
}
