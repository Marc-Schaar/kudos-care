import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CurrentUser, StravaService } from '../strava-service/strava-service';
import { DeviceNotices } from './device-notices';

@Component({ template: '' })
class Page {}

/** „AQID“ sind die Bytes 1, 2, 3. */
const KEY = 'AQID';
const ENDPOINT = 'https://push.example/abc';

interface FakeSubscription {
  endpoint: string;
  options: { applicationServerKey: ArrayBuffer | null };
  toJSON(): unknown;
  unsubscribe(): Promise<boolean>;
}

/** Ein Browser, der Nachrichten kann. Angemeldet ist, was in `held` liegt. */
function browser(permission: NotificationPermission, answer = permission) {
  const state = {
    held: null as FakeSubscription | null,
    listener: null as ((event: { data: unknown }) => void) | null,
    permission,
  };
  const make = (key: ArrayBuffer): FakeSubscription => ({
    endpoint: ENDPOINT,
    options: { applicationServerKey: key },
    toJSON: () => ({ endpoint: ENDPOINT, keys: { p256dh: 'p', auth: 'a' } }),
    unsubscribe: () => {
      state.held = null;
      return Promise.resolve(true);
    },
  });
  const registration = {
    pushManager: {
      getSubscription: () => Promise.resolve(state.held),
      subscribe: ({ applicationServerKey }: { applicationServerKey: Uint8Array<ArrayBuffer> }) => {
        state.held = make(applicationServerKey.slice().buffer);
        return Promise.resolve(state.held);
      },
    },
  };
  vi.stubGlobal('PushManager', class {});
  vi.stubGlobal('Notification', {
    get permission() {
      return state.permission;
    },
    requestPermission: () => {
      state.permission = answer;
      return Promise.resolve(answer);
    },
  });
  vi.stubGlobal(
    'navigator',
    Object.assign(Object.create(navigator), {
      serviceWorker: {
        ready: Promise.resolve(registration),
        register: vi.fn(() => Promise.resolve(registration)),
        getRegistration: () => Promise.resolve(registration),
        addEventListener: (_: string, listener: typeof state.listener) => {
          state.listener = listener;
        },
      },
    }),
  );
  return { state, make };
}

const settle = () => new Promise((resolve) => setTimeout(resolve));

describe('Nachrichten auf diesem Gerät', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: '**', component: Page }]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => vi.unstubAllGlobals());

  const answerKey = async () => {
    await settle();
    http.expectOne((r) => r.method === 'GET').flush({ public_key: KEY });
    await settle();
  };

  it('sagt es, wenn der Browser es nicht kann', async () => {
    const notices = TestBed.inject(DeviceNotices);
    expect(notices.status()).toBe('unsupported');
    expect(notices.switchable()).toBe(false);
    expect(await notices.enable()).toBe(false);
  });

  it('meldet das Gerät nach der Erlaubnis beim Server an', async () => {
    browser('default', 'granted');
    const notices = TestBed.inject(DeviceNotices);
    const done = notices.enable();
    await answerKey();
    const post = http.expectOne((r) => r.method === 'POST');
    expect(post.request.body).toEqual({ endpoint: ENDPOINT, keys: { p256dh: 'p', auth: 'a' } });
    post.flush(null);
    expect(await done).toBe(true);
    expect(notices.status()).toBe('on');
    expect(notices.busy()).toBe(false);
  });

  it('bleibt aus, wenn der Server nicht antwortet', async () => {
    browser('granted');
    const notices = TestBed.inject(DeviceNotices);
    const done = notices.enable();
    await settle();
    http.expectOne((r) => r.method === 'GET').error(new ProgressEvent('error'));
    expect(await done).toBe(false);
    expect(notices.status()).toBe('off');
  });

  it('merkt sich ein Nein des Browsers', async () => {
    browser('default', 'denied');
    const notices = TestBed.inject(DeviceNotices);
    expect(await notices.enable()).toBe(false);
    expect(notices.status()).toBe('blocked');
    http.expectNone(() => true);
  });

  it('meldet ein bekanntes Gerät nach dem Anmelden von selbst wieder an', async () => {
    const { state, make } = browser('granted');
    state.held = make(Uint8Array.of(9).buffer);
    const notices = TestBed.inject(DeviceNotices);
    TestBed.inject(StravaService).user.set({ firstname: 'Kim' } as CurrentUser);
    TestBed.tick();
    await answerKey();
    http.expectOne((r) => r.method === 'POST').flush(null);
    expect(notices.status()).toBe('on');
    // Der Server hatte einen neuen Schlüssel, mit dem alten käme nichts mehr an.
    expect(new Uint8Array(state.held?.options.applicationServerKey ?? new ArrayBuffer())).toEqual(
      Uint8Array.of(1, 2, 3),
    );
  });

  it('meldet erst das Gerät ab, dann beim Server', async () => {
    const { state } = browser('granted');
    const notices = TestBed.inject(DeviceNotices);
    const on = notices.enable();
    await answerKey();
    http.expectOne((r) => r.method === 'POST').flush(null);
    await on;
    const off = notices.forget();
    await settle();
    expect(state.held).toBeNull();
    const gone = http.expectOne((r) => r.method === 'DELETE');
    expect(gone.request.body).toEqual({ endpoint: ENDPOINT });
    gone.flush(null);
    await off;
    expect(notices.status()).toBe('off');
  });

  it('öffnet die Seite aus der Nachricht, aber nie mitten in einer Fahrt', async () => {
    const { state } = browser('granted');
    TestBed.inject(DeviceNotices);
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/app/dashboard');
    state.listener?.({ data: { type: 'kudos-open', path: 'https://boese.example' } });
    await settle();
    expect(router.url).toBe('/app/dashboard');
    state.listener?.({ data: { type: 'kudos-open', path: '/app/maintenance/bikes/3' } });
    await settle();
    expect(router.url).toBe('/app/maintenance/bikes/3');
    await router.navigateByUrl('/app/radcomputer/fahrt');
    state.listener?.({ data: { type: 'kudos-open', path: '/app/dashboard' } });
    await settle();
    expect(router.url).toBe('/app/radcomputer/fahrt');
  });
});
