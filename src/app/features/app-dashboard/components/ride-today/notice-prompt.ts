import { Component, computed, inject, signal } from '@angular/core';
import { DeviceNotices } from '../../../../shared/services/device-notices/device-notices';
import { NotificationService } from '../../../../shared/services/notification-service/notification-service';

const DECLINED_KEY = 'kudos.notices.declined';

function declined(): boolean {
  try {
    return localStorage.getItem(DECLINED_KEY) !== null;
  } catch {
    return false;
  }
}

/**
 * Bietet die Nachricht am Morgen dort an, wo man sie gerade vermisst. Ein „Nein“ gilt für immer,
 * einschalten kann man sie dann noch im Konto.
 */
@Component({
  selector: 'app-notice-prompt',
  template: `
    @if (offered()) {
      <div class="offer">
        <p class="g-sub" i18n>
          Soll Kudos Care sich an guten Tagen melden? Höchstens eine Nachricht am Tag.
        </p>
        <div class="actions">
          <button
            type="button"
            class="g-btn small"
            [disabled]="notices.busy()"
            (click)="accept()"
            i18n
          >
            Ja, morgens melden
          </button>
          <button type="button" class="g-btn small ghost" (click)="decline()" i18n>
            Nein danke
          </button>
        </div>
      </div>
    }
  `,
  styles: `
    :host:empty {
      display: none;
    }

    .offer {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.75rem 1.25rem;
      padding-top: 1rem;
      border-top: 1px solid var(--border-strong);
    }

    .g-sub {
      flex: 1 1 14rem;
    }

    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
  `,
})
export class NoticePrompt {
  readonly notices = inject(DeviceNotices);
  private readonly notifications = inject(NotificationService);

  private readonly declined = signal(declined());
  readonly offered = computed(() => this.notices.status() === 'off' && !this.declined());

  async accept() {
    if (await this.notices.enable()) {
      this.notifications.show(
        $localize`Kudos Care meldet sich morgens, wenn es sich lohnt.`,
        'success',
      );
    } else if (this.notices.status() === 'off') {
      this.notifications.show(
        $localize`Das hat nicht geklappt. Versuch es später noch mal.`,
        'error',
      );
    }
  }

  decline() {
    this.declined.set(true);
    try {
      localStorage.setItem(DECLINED_KEY, '1');
    } catch {
      // Ohne Speicher fragt die Karte beim nächsten Mal wieder.
    }
  }
}
