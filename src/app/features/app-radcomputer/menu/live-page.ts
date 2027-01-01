import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { FormField, form, maxLength } from '@angular/forms/signals';

import { clockTime } from '../../../core/i18n/day-pipe';
import { NavigationService } from '../../../shared/services/navigation-service/navigation-service';
import { StravaService } from '../../../shared/services/strava-service/strava-service';
import { fmtDistance } from '../core/format';
import { LiveShare } from '../core/live-share';
import { HIDE_START_M } from '../core/live-track';
import { RC } from '../core/paths';
import { Ticker } from '../core/ticker';
import { Toasts } from '../core/toasts';
import { SubHeader } from './sub-header';

const NAME_MAX = 40;
/** So lange danach sieht noch jemand zu: die Seite der Zuschauer fragt alle 15 s. */
const WATCHING_MS = 120_000;

/** Ein Link, und wer ihn hat, sieht die Fahrt auf der Karte. Hier beginnt und endet das Teilen. */
@Component({
  selector: 'rc-live-page',
  imports: [SubHeader, FormField, NgTemplateOutlet],
  templateUrl: './live-page.html',
  styleUrl: './live-page.css',
})
export class LivePage {
  protected readonly live = inject(LiveShare);
  protected readonly kudos = inject(StravaService);
  private readonly nav = inject(NavigationService);
  private readonly toasts = inject(Toasts);
  private readonly ticker = inject(Ticker);

  protected readonly hidden = fmtDistance(HIDE_START_M);
  protected readonly busy = signal(false);
  protected readonly nameMissing = signal(false);
  private readonly model = linkedSignal(() => ({
    name: this.live.share()?.name ?? this.live.lastName(),
  }));
  protected readonly fields = form(this.model, (path) => maxLength(path.name, NAME_MAX));
  protected readonly everyRide = linkedSignal(() => this.live.share()?.every_ride ?? false);

  private readonly name = computed(() => this.model().name.trim());
  protected readonly nameChanged = computed(() => this.name() !== this.live.share()?.name);

  protected readonly stateText = computed(() => {
    if (!this.live.active()) return $localize`Sobald du losfährst, zeigt der Link deine Fahrt.`;
    return this.live.offline()
      ? $localize`Gerade kein Netz. Die anderen sehen so lange deine letzte Stelle.`
      : $localize`Wer den Link hat, sieht gerade, wo du bist.`;
  });
  protected readonly watchedText = computed(() => {
    const at = this.live.share()?.watched_at;
    if (!at) return $localize`Noch hat niemand den Link geöffnet.`;
    return this.ticker.now() - Date.parse(at) < WATCHING_MS
      ? $localize`Gerade sieht jemand zu.`
      : $localize`Zuletzt hat jemand um ${clockTime(at)}:time: nachgesehen.`;
  });

  protected async start(event: Event): Promise<void> {
    event.preventDefault();
    if (await this.save()) await this.send();
  }

  /** Ändert den Namen auf der Seite der Zuschauer, der Link bleibt. */
  protected async rename(event: Event): Promise<void> {
    event.preventDefault();
    if (await this.save()) this.toasts.show($localize`Name geändert.`);
  }

  protected async toggleEveryRide(event: Event): Promise<void> {
    const box = event.target as HTMLInputElement;
    this.everyRide.set(box.checked);
    if (!this.live.share()) return;
    if (!(await this.save())) {
      this.everyRide.set(!this.everyRide());
      box.checked = this.everyRide();
    }
  }

  protected async stop(): Promise<void> {
    await this.run(async () => {
      await this.live.stop();
      this.toasts.show($localize`Dein Standort wird nicht mehr geteilt.`);
    });
  }

  /** Öffnet das Teilen-Blatt des Telefons. Wo es keins gibt, landet der Link in der Zwischenablage. */
  protected async send(): Promise<void> {
    const url = this.live.url();
    if (!url) return;
    if (typeof navigator.share !== 'function') return this.copy();
    try {
      await navigator.share({
        title: $localize`${this.name()}:name: fährt gerade Rad`,
        text: $localize`Hier siehst du, wo ich gerade fahre.`,
        url,
      });
    } catch (err) {
      // Abgebrochen, oder der Tipp liegt dem Browser zu lange zurück: die Taste steht gleich da.
      const { name } = err as DOMException;
      if (name !== 'AbortError' && name !== 'NotAllowedError') await this.copy();
    }
  }

  protected async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.live.url());
      this.toasts.show($localize`Link kopiert.`);
    } catch {
      this.toasts.show($localize`Kopieren geht hier nicht. Der Link steht auf der Seite.`);
    }
  }

  protected signUp(): void {
    this.nav.rememberReturnUrl(RC.live);
    void this.nav.goTo(this.nav.to.register());
  }

  private async save(): Promise<boolean> {
    const name = this.name();
    this.nameMissing.set(!name);
    if (!name) return false;
    return this.run(() => this.live.save(name, this.everyRide()));
  }

  private async run(action: () => Promise<void>): Promise<boolean> {
    if (this.busy()) return false;
    this.busy.set(true);
    try {
      await action();
      return true;
    } catch (err) {
      this.toasts.show((err as Error).message, 6000);
      return false;
    } finally {
      this.busy.set(false);
    }
  }
}
