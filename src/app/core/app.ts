import { Component, computed, inject, NgZone, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, NavigationStart, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { listenForAppLinks } from './native/app-links';
import { AiConsentDialog } from '../shared/components/ai-consent-dialog/ai-consent-dialog';
import { EmailPromptDialog } from '../shared/components/email-prompt-dialog/email-prompt-dialog';
import { LegalLinks } from '../shared/components/legal-links/legal-links';
import { isAppRoute, isFullscreenRoute, MainNav } from '../shared/components/main-nav/main-nav';
import { NotificationComponent } from '../shared/components/notification-component/notification-component';
import { CameraPan } from '../shared/services/camera-pan/camera-pan';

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
    () => this.path().split(/[?#]/)[0] !== '/' && !isFullscreenRoute(this.path()),
  );
  /** Vor der Werkstatt (`app-workshop`) steht die Fußzeile im Bild. */
  protected readonly atLogin = computed(() => /^\/app\/(login|strava-callback)/.test(this.path()));
  /** Die Kamera schwenkt: die Fußzeile kommt erst, wenn das Bild steht, und geht vorher. */
  protected readonly panning = inject(CameraPan).running;
  protected readonly inApp = computed(() => isAppRoute(this.path()));

  /**
   * Nach der E-Mail fragen? Nie über dem Radcomputer: dort steht jemand mit dem Rad vor der Tür und
   * will los. Hängt am Ziel, nicht an der fertigen Seite, sonst blitzt der Dialog beim Laden auf.
   */
  protected readonly mayAskForEmail = computed(() => !isFullscreenRoute(this.target()));

  constructor() {
    listenForAppLinks(this.router, inject(NgZone));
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
}
