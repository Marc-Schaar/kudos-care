import { Injectable, signal } from '@angular/core';

export interface AppNotification {
  message: string;
  type: 'success' | 'error' | 'warning' | 'info';
  action?: NotificationAction;
}

/** Ein Knopf im Toast, z. B. "Rückgängig". */
export interface NotificationAction {
  label: string;
  run: () => void;
}

const DURATION_MS = 3000;
/** Wer sich vertippt hat, muss es erst merken, dann lesen, dann treffen. */
const ACTION_DURATION_MS = 8000;

@Injectable({
  providedIn: 'root',
})
export class NotificationService {
  notification = signal<AppNotification | null>(null);

  private timer?: ReturnType<typeof setTimeout>;

  show(message: string, type: AppNotification['type'] = 'info', action?: NotificationAction) {
    // Sonst räumt die Uhr des vorigen Toasts diesen hier zu früh ab.
    clearTimeout(this.timer);
    this.notification.set({ message, type, action });
    this.timer = setTimeout(() => this.dismiss(), action ? ACTION_DURATION_MS : DURATION_MS);
  }

  dismiss() {
    clearTimeout(this.timer);
    this.notification.set(null);
  }

  runAction() {
    const action = this.notification()?.action;
    this.dismiss();
    action?.run();
  }
}
