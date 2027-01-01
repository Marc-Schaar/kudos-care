import {
  Component,
  computed,
  ElementRef,
  inject,
  OnDestroy,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { Language, LANGUAGE, LANGUAGES } from '../../../core/i18n/language';
import { RegionSettings } from '../../../core/i18n/region-settings';
import {
  NavigationService,
  RouteCommands,
} from '../../services/navigation-service/navigation-service';
import { DeviceNotices } from '../../services/device-notices/device-notices';
import { StravaService } from '../../services/strava-service/strava-service';
import { lockScroll, unlockScroll } from '../bottom-sheet/scroll-lock';
import { Icon } from '../icon/icon';
import { IconName } from '../icon/icons';

interface MenuItem {
  label: string;
  /** Der Stand, wenn es einen gibt, sonst was dahinter liegt. */
  sub: string;
  icon: IconName;
  to: RouteCommands;
  /** Hier fehlt etwas, dasselbe Zeichen wie der Punkt am Avatar. */
  attention?: boolean;
}

/** So weit nach rechts gewischt, geht das Menü zu. */
const SWIPE_CLOSE_PX = 70;

/**
 * Benutzermenü im Chrome der App (`main-nav`): die Wege zu Konto und Einstellungen, Abmelden.
 * Jedes Thema hat seine Seite unter `/app/konto`. Nur die Sprache stellt man gleich hier um: wer die
 * falsche vor sich hat, findet die Seite dafür nicht.
 *
 * Am Handy gleitet es vom rechten Rand herein, dort sitzt der Avatar, und lässt sich dorthin
 * zurückwischen. Ab 960 px steht es als Karte über dem Avatar am Fuß der Seitenleiste. Beides ist
 * derselbe `<dialog>`: Fokus, Escape und die Sperre dahinter bringt er mit.
 */
@Component({
  selector: 'app-user-menu',
  imports: [Icon, RouterLink, RouterLinkActive],
  templateUrl: './user-menu.html',
  styleUrl: './user-menu.css',
})
export class UserMenu implements OnDestroy {
  /** So heißt der Knopf ab Tablet sichtbar. */
  protected readonly name = computed(() => this.user()?.firstname?.trim() || $localize`Konto`);
  /** Beginnt mit dem sichtbaren Namen, sonst findet ihn die Sprachsteuerung nicht. */
  protected readonly menuLabel = computed(() => {
    const menu = this.attention()
      ? $localize`Benutzermenü, etwas ist zu erledigen`
      : $localize`Benutzermenü`;
    return `${this.name()}, ${menu}`;
  });

  readonly nav = inject(NavigationService);
  private readonly region = inject(RegionSettings);
  protected readonly languages = LANGUAGES;
  protected readonly language = LANGUAGE;
  private readonly stravaService = inject(StravaService);
  private readonly notices = inject(DeviceNotices);
  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');

  readonly user = this.stravaService.user;
  readonly open = signal(false);
  readonly closing = signal(false);

  readonly initial = computed(() => {
    const name = this.user()?.firstname?.trim();
    return name ? name.charAt(0).toUpperCase() : '';
  });

  /** Keine Adresse (keine Warnungen) oder eine unbestätigte (keine Anmeldung damit). */
  readonly attention = computed(() => {
    const u = this.user();
    return !!u && (u.needs_email || (!!u.email && !u.email_verified));
  });

  readonly items = computed<MenuItem[]>(() => {
    const u = this.user();
    if (!u) return [];
    return [
      {
        label: $localize`Konto`,
        sub: !u.email
          ? $localize`E-Mail-Adresse fehlt`
          : u.email_verified
            ? $localize`Anmeldung, Mails`
            : $localize`E-Mail-Adresse bestätigen`,
        icon: 'user',
        to: this.nav.to.account(),
        attention: this.attention(),
      },
      {
        label: $localize`Fahrer`,
        sub: $localize`Gewicht, FTP, Sitzpositionen`,
        icon: 'zap',
        to: this.nav.to.riderSettings(),
      },
      {
        label: $localize`Radcomputer einrichten`,
        sub: $localize`Klingel, Auto-Pause, Routen`,
        icon: 'sliders-horizontal',
        to: this.nav.to.radcomputerSettings(),
      },
      {
        label: $localize`Verbindungen`,
        sub: !u.strava_connected
          ? $localize`Strava und andere Quellen`
          : u.can_upload
            ? $localize`Mit Strava verbunden`
            : $localize`Strava verbunden, Hochladen nicht erlaubt`,
        icon: 'link',
        to: this.nav.to.connections(),
      },
      {
        label: $localize`Daten`,
        sub: $localize`Wetter, KI, Export`,
        icon: 'shield-check',
        to: this.nav.to.dataSettings(),
      },
      {
        label: $localize`Kudos Pro`,
        sub: u.pro ? $localize`Aktiv` : $localize`Prognose, Laufradsätze, Aerodynamik`,
        icon: 'sparkles',
        to: this.nav.to.pro(),
      },
    ];
  });

  show() {
    const dialog = this.dialog()?.nativeElement;
    if (!dialog || this.open()) return;
    dialog.showModal();
    lockScroll();
    this.open.set(true);
  }

  /** Erst hinausgleiten, dann schließen: ein geschlossener Dialog ist sofort weg. */
  async close() {
    const dialog = this.dialog()?.nativeElement;
    if (!dialog || !this.open() || this.closing()) return;
    this.closing.set(true);
    // Die Klasse muss stehen, bevor nach ihrer Animation gefragt wird.
    dialog.classList.add('closing');
    await Promise.allSettled(dialog.getAnimations?.().map((a) => a.finished) ?? []);
    dialog.close();
    dialog.style.removeProperty('--drag');
    this.closing.set(false);
    this.onClosed();
  }

  /** Auch der Browser darf schließen, etwa beim zweiten Escape. */
  onClosed() {
    if (!this.open()) return;
    this.open.set(false);
    unlockScroll();
  }

  onCancel(event: Event) {
    event.preventDefault();
    void this.close();
  }

  /** Ein Klick auf den Hintergrund trifft den Dialog selbst, nicht sein Innenleben. */
  onDialogClick(event: MouseEvent) {
    if (event.target === this.dialog()?.nativeElement) void this.close();
  }

  /** Lädt die Seite neu, darum nicht für die Sprache, die schon gilt. */
  setLanguage(language: Language) {
    if (language !== this.language) this.region.setLanguage(language);
  }

  logout() {
    void this.close();
    void this.notices.forget().then(() => this.stravaService.logout());
  }

  // ── Wegwischen ─────────────────────────────────────────────────────────────
  private dragFrom: number | null = null;
  private dragged = 0;

  dragStart(event: PointerEvent) {
    if (event.pointerType !== 'touch') return;
    this.dragFrom = event.clientX;
    this.dragged = 0;
  }

  dragMove(event: PointerEvent) {
    if (this.dragFrom === null) return;
    this.dragged = Math.max(0, event.clientX - this.dragFrom);
    this.dialog()?.nativeElement.style.setProperty('--drag', `${this.dragged}px`);
  }

  dragEnd(released: boolean) {
    if (this.dragFrom === null) return;
    this.dragFrom = null;
    if (released && this.dragged > SWIPE_CLOSE_PX) void this.close();
    else this.dialog()?.nativeElement.style.removeProperty('--drag');
  }

  ngOnDestroy() {
    this.onClosed();
  }
}
