import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/error-interceptor/error-interceptor';
import { StravaService } from '../../../shared/services/strava-service/strava-service';
import { syncWithAccount } from './account-sync';
import { clamp } from './format';
import { Settings } from './models';
import { store } from './storage';

const KEY = 'radcomputer.settings.v2';
/** Wartezeit nach der letzten Änderung, bevor gespeichert wird: Zahlenfelder ändern sich je Taste. */
const SAVE_DELAY_MS = 800;

export const DEFAULT_SETTINGS: Settings = {
  theme: 'night',
  autoPause: true,
  autoPauseKmh: 3,
  autoPauseInWorkout: true,
  ftp: 200,
  audio: 'speech',
  powerAlerts: true,
  lapAnnouncements: true,
  mapTiles: true,
  headingUp: true,
  routingProvider: 'brouter',
  routingProfile: 'trekking',
  showStatusBar: true,
  showControls: true,
  bellButton: true,
  bellSound: 'classic',
  mapStyle: 'cyclosm',
  dataPages: [],
  aeroPositions: [],
  trainerMount: 'direct',
};

/** Feldnamen im Frontend ↔ in der API (GET|PUT /api/radcomputer/settings/). */
const API_FIELDS: Record<keyof Settings, string> = {
  theme: 'theme',
  autoPause: 'auto_pause',
  autoPauseKmh: 'auto_pause_kmh',
  autoPauseInWorkout: 'auto_pause_in_workout',
  ftp: 'ftp',
  audio: 'audio',
  powerAlerts: 'power_alerts',
  lapAnnouncements: 'lap_announcements',
  mapTiles: 'map_tiles',
  headingUp: 'heading_up',
  routingProvider: 'routing_provider',
  routingProfile: 'routing_profile',
  showStatusBar: 'show_status_bar',
  showControls: 'show_controls',
  bellButton: 'bell_button',
  bellSound: 'bell_sound',
  mapStyle: 'map_style',
  dataPages: 'data_pages',
  aeroPositions: 'aero_positions',
  trainerMount: 'trainer_mount',
};

type ApiSettings = Record<string, unknown> & { stored?: boolean };

function load(): Settings {
  // Ältere Stände hatten noch Backend-Adresse und Token; die braucht es in Kudos Care nicht mehr.
  const saved =
    store.get<Partial<Settings> & { backendUrl?: string; backendToken?: string }>(KEY) ?? {};
  delete saved.backendUrl;
  delete saved.backendToken;
  return { ...DEFAULT_SETTINGS, ...saved };
}

function fromApi(body: ApiSettings): Partial<Settings> {
  const out: Partial<Record<keyof Settings, unknown>> = {};
  for (const [key, field] of Object.entries(API_FIELDS) as [keyof Settings, string][]) {
    if (body[field] !== undefined) out[key] = body[field];
  }
  return out as Partial<Settings>;
}

/**
 * Einstellungen des Radcomputers. Maßgeblich ist das Kudos-Konto (die Werte folgen auf jedes
 * Gerät); der localStorage hält eine Kopie, damit der Radcomputer auch ohne Netz sofort mit
 * den letzten Werten startet. Ohne Konto bleibt alles auf dem Gerät und wandert mit der ersten
 * Anmeldung hoch, außer das Konto hat schon eigene Werte: dann gelten die.
 */
@Injectable({ providedIn: 'root' })
export class SettingsStore {
  private readonly http = inject(HttpClient);
  private readonly kudos = inject(StravaService);
  private readonly url = `${environment.apiUrl}/radcomputer/settings/`;
  private readonly context = new HttpContext().set(SKIP_ERROR_TOAST, true);

  /** Dient zugleich als Modell des Einstellungsformulars. */
  readonly value = signal<Settings>(load());

  // Bereinigte Werte: Das Formular darf vorübergehend leere oder unsinnige Zahlen enthalten.
  readonly ftp = computed(() => clamp(this.value().ftp ?? DEFAULT_SETTINGS.ftp!, 50, 600));
  /** Auto-Pause-Schwelle in m/s */
  readonly autoPauseSpeed = computed(
    () => clamp(this.value().autoPauseKmh ?? DEFAULT_SETTINGS.autoPauseKmh!, 0.5, 20) / 3.6,
  );

  /** Erst nach dem ersten Abgleich mit dem Konto speichern, sonst überschreibt ein altes Gerät die Werte. */
  private readonly loaded = signal(false);
  /** Mit dem Konto abgeglichen oder daran gescheitert: ab jetzt springt kein Wert mehr um. */
  readonly ready = this.loaded.asReadonly();
  /**
   * Stand im Konto, soweit bekannt. Geschickt wird nur, was davon abweicht: am Laptop und am
   * Lenker stellt man Verschiedenes ein, und keins von beiden darf das andere zurücksetzen.
   */
  private known: Record<string, unknown> | null = null;
  private loading: Promise<void> | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    // Das Farbthema setzt der Rahmen (radcomputer-shell) auf sich selbst, nicht aufs Dokument:
    // Kudos Care hat eigene Farben.
    effect(() => store.set(KEY, this.value()));
    effect(() => {
      const body = this.toApi();
      if (!this.loaded() || this.kudos.signedOut()) return;
      clearTimeout(this.timer);
      this.timer = setTimeout(() => void this.save(body), SAVE_DELAY_MS);
    });
    syncWithAccount(
      () => {
        this.loaded.set(false);
        void this.refresh();
      },
      () => {
        this.known = null;
        this.loaded.set(true);
      },
    );
  }

  /** Holt den Stand aus dem Konto. Noch nicht Gespeichertes von hier bleibt dabei stehen. */
  refresh(): Promise<void> {
    if (this.kudos.signedOut()) return Promise.resolve();
    this.loading ??= this.fetch().finally(() => (this.loading = null));
    return this.loading;
  }

  patch(part: Partial<Settings>): void {
    this.value.update((v) => ({ ...v, ...part }));
  }

  private async fetch(): Promise<void> {
    try {
      const body = await firstValueFrom(
        this.http.get<ApiSettings>(this.url, { context: this.context }),
      );
      if (body.stored) {
        const pending = this.known ? this.changes(this.toApi()) : {};
        this.value.update((v) => ({ ...v, ...fromApi({ ...body, ...pending }) }));
        this.known = { ...this.toApi() };
        for (const field of Object.keys(pending)) this.known[field] = body[field];
      }
      // Ohne gespeicherte Werte schickt der erste Durchlauf des Effekts die lokalen Werte
      // hoch: so wandern die bisher nur im Browser gespeicherten Einstellungen ins Konto.
    } catch {
      // Offline: mit den lokalen Werten weiter; die nächste Änderung versucht es erneut.
    } finally {
      this.loaded.set(true);
    }
  }

  private changes(body: Record<string, unknown>): Record<string, unknown> {
    const known = this.known;
    if (!known) return body;
    return Object.fromEntries(
      Object.entries(body).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(known[k])),
    );
  }

  private async save(body: Record<string, unknown>): Promise<void> {
    const changes = this.changes(body);
    if (Object.keys(changes).length === 0) return;
    try {
      await firstValueFrom(this.http.put(this.url, changes, { context: this.context }));
      this.known = { ...this.known, ...changes };
    } catch {
      // Bleibt lokal gespeichert und geht mit der nächsten Änderung mit.
    }
  }

  /** Bereinigte Werte im API-Format; die Zahlenfelder als die tatsächlich wirksamen Werte. */
  private toApi(): Record<string, unknown> {
    const v = this.value();
    const out: Record<string, unknown> = {};
    for (const [key, field] of Object.entries(API_FIELDS) as [keyof Settings, string][]) {
      out[field] = v[key];
    }
    out['ftp'] = this.ftp();
    out['auto_pause_kmh'] = Math.round(this.autoPauseSpeed() * 3.6 * 10) / 10;
    return out;
  }
}
