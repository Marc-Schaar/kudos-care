import {
  Component,
  computed,
  effect,
  inject,
  Injector,
  NgZone,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, NavigationStart, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { RegionSync } from './i18n/region-sync';
import { listenForAppLinks } from './native/app-links';
import { watchHealth } from './native/health-watch';
import { IncomingFiles } from '../shared/services/incoming-files/incoming-files';
import { AiConsentDialog } from '../shared/components/ai-consent-dialog/ai-consent-dialog';
import { EmailPromptDialog } from '../shared/components/email-prompt-dialog/email-prompt-dialog';
import { LegalLinks } from '../shared/components/legal-links/legal-links';
import {
  isAppRoute,
  isFullscreenRoute,
  isLandingRoute,
  MainNav,
} from '../shared/components/main-nav/main-nav';
import { NotificationComponent } from '../shared/components/notification-component/notification-component';
import { NotificationService } from '../shared/services/notification-service/notification-service';
import { RideOutbox } from '../shared/services/ride-outbox/ride-outbox';
import { DeviceNotices } from '../shared/services/device-notices/device-notices';
import { CameraPan } from '../shared/services/camera-pan/camera-pan';

const isVisit = (path: string): boolean => /^\/(pass|live)\//.test(path);

@Component({
  selector: 'app-root',
  imports: [
    RouterOutlet,
    NotificationComponent,
    EmailPromptDialog,
    AiConsentDialog,
    MainNav,
    LegalLinks,
  ],
  templateUrl: './app.html',
  styleUrl: './app.css',
  host: { '[class.at-login]': 'atLogin()' },
})
export class App {
  private readonly router = inject(Router);
  private readonly path = signal(this.router.url);
  /** Wohin es gerade geht, schon bevor die Seite geladen ist. */
  private readonly target = signal(this.router.url);

  protected readonly title = signal('kudos-care');
  protected readonly showFooter = computed(
    () => !isLandingRoute(this.path()) && !isFullscreenRoute(this.path()),
  );
  /** Rad-Pass und geteilte Fahrt: hier liest jemand etwas Fremdes, oft ohne Konto. */
  protected readonly visiting = computed(() => isVisit(this.path()));
  /** Vor der Werkstatt (`app-workshop`) steht die Fußzeile im Bild. */
  protected readonly atLogin = computed(() => /^\/app\/(login|strava-callback)/.test(this.path()));
  /** Die Kamera schwenkt: die Fußzeile kommt erst, wenn das Bild steht, und geht vorher. */
  protected readonly panning = inject(CameraPan).running;
  protected readonly inApp = computed(() => isAppRoute(this.path()));

  /**
   * Nach der E-Mail fragen? Nie über dem Radcomputer: dort steht jemand mit dem Rad vor der Tür und
   * will los. Auch nicht, wo jemand nur zu Besuch ist. Hängt am Ziel, nicht an der fertigen Seite,
   * sonst blitzt der Dialog beim Laden auf.
   */
  protected readonly mayAskForEmail = computed(
    () => !isFullscreenRoute(this.target()) && !isVisit(this.target()),
  );

  constructor() {
    inject(RegionSync);
    inject(DeviceNotices);
    this.announceSentRides();
    void watchHealth(inject(Injector));
    const incoming = inject(IncomingFiles);
    const notifications = inject(NotificationService);
    listenForAppLinks(this.router, inject(NgZone), (file) => {
      if (file) void incoming.offer([file]);
      else notifications.show($localize`Die Datei ließ sich nicht öffnen.`, 'error');
    });
    this.router.events
      .pipe(
        filter((event): event is NavigationStart => event instanceof NavigationStart),
        takeUntilDestroyed(),
      )
      .subscribe((event) => this.target.set(event.url));
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((event) => this.path.set(event.urlAfterRedirects));
  }

  /**
   * Fahrten, die ohne Konto oder ohne Netz gespeichert wurden, gehen von selbst hoch, auch wenn man
   * sich auf der Startseite anmeldet. Der Radcomputer sagt es in seiner eigenen Leiste.
   */
  private announceSentRides(): void {
    const outbox = inject(RideOutbox);
    const notifications = inject(NotificationService);
    effect(() => {
      const [last] = outbox.sent();
      if (!last || untracked(() => isFullscreenRoute(this.path()))) return;
      untracked(() =>
        notifications.show($localize`„${last.name}:name:“ ist jetzt in deinem Konto.`, 'success'),
      );
    });
  }
}
