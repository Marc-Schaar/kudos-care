import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { environment } from './../../../../environments/environment';
import { catchError, interval, map, of, switchMap, takeWhile, tap } from 'rxjs';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/error-interceptor/error-interceptor';
import { UnitRegion } from '../../units/units';
import { NotificationService } from '../notification-service/notification-service';
import { isNativeApp } from '../../../core/native/native';
import { NavigationService } from '../../../shared/services/navigation-service/navigation-service';

/**
 * Strava-Rechte, die Kudos Care bei der Anmeldung anfragt. Upload (activity:write) und
 * private Routen (read_all) für den Radcomputer gehören direkt dazu: Strava ersetzt die
 * Rechte bei jeder Anmeldung, ein Login ohne sie nähme eine spätere Freigabe wieder weg.
 * Nutzer können beide bei Strava abwählen, dann bietet der Radcomputer das Nachholen an.
 */
export const STRAVA_SCOPE = 'profile:read_all,activity:read_all,activity:write,read_all';

/** Wohin der Strava-Callback danach führt bzw. was er mitnimmt (OAuth-`state`). */
export type StravaAuthState = 'radcomputer' | 'account';

/** Herkunft einer Fahrt, wie das Backend sie speichert (`RideSource`). */
export type RideSource =
  | 'strava'
  | 'recorder'
  | 'file'
  | 'manual'
  | 'apple_health'
  | 'health_connect'
  | 'wahoo';

/** Stand des Uploads einer selbst erfassten Fahrt zu Strava. */
export type StravaUploadStatus = 'pending' | 'processing' | 'done' | 'failed';

/** Antwort von `activities/import/` und `activities/manual/`. */
export interface RideCreated {
  id: number;
  created: boolean;
  name: string;
  source: RideSource;
  strava_id: number | null;
  /** `off`: nicht gewünscht; `strava_not_connected`/`scope_missing`: nicht möglich. */
  strava_upload: {
    status: StravaUploadStatus | 'off' | 'strava_not_connected' | 'scope_missing';
    error?: string | null;
  };
}

/** Was beim Upload zu Strava mitgeht. `upload_to_strava` leer = Einstellung im Konto. */
export interface StravaUploadOptions {
  upload_to_strava?: boolean;
  description?: string;
  commute?: boolean;
  trainer?: boolean;
  sport_type?: string;
  hide_from_home?: boolean;
}

export interface ManualRide extends StravaUploadOptions {
  name?: string;
  /** Wanduhrzeit ohne Zone, `YYYY-MM-DDTHH:mm`. */
  start_date: string;
  elapsed_time: number;
  distance_km: number;
  bike?: number | null;
  external_id?: string;
  timezone?: string;
}

export interface Activity {
  id: number;
  name: string;
  distance: number | null;
  start_date: string | null;
  elapsed_time: number | null;
  bike: number | null;
  source?: RideSource;
  strava_id?: number | null;
  strava_upload_status?: StravaUploadStatus | null;
  /** Auf der Rolle gefahren; leer = draußen. */
  indoor?: '' | 'direct' | 'wheel_on';
  /** WKT aus PostGIS, `SRID=4326;LINESTRING (lng lat, ...)`. Null ohne GPS. */
  track?: string | null;
  /** Null, solange keine Wetter-Einwilligung vorliegt oder die Fahrt nicht nachgerechnet ist. */
  weather_data?: {
    /** Stunden im Format von Open-Meteo, ohne Zonenangabe (wie `start_date` Ortszeit). */
    time?: string[];
    precipitation?: (number | null)[];
    temperature_2m?: (number | null)[];
    /** Regen während der Fahrt aus 15-Minuten-Werten. Fehlt, wenn nur Stundenwerte vorliegen. */
    ride_rain?: { mm_h: number } | null;
  } | null;
}

export interface SyncStatusResponse {
  sync_status: 'idle' | 'running' | 'success' | 'error' | 'cancelled';
  sync_started_at: string | null;
  sync_finished_at: string | null;
  sync_error: string;
  last_sync_count: number | null;
  sync_progress_current: number | null;
  sync_progress_total: number | null;
}

export interface SyncProgress {
  current: number;
  total: number | null;
}

/**
 * Antwort von GET /api/strava/me/.
 *
 * `firstname` kommt NICHT vom Backend (der Name wird dort bewusst nicht persistiert),
 * sondern aus dem localStorage-Cache — siehe setLoggedInUser(). `needs_email` steuert
 * den Dialog beim nächsten Login: ohne Adresse verschickt das Backend gar nichts.
 */
export interface CurrentUser {
  /** Dieselbe Nummer, solange es das Konto gibt. Für Einstellungen, die auf dem Gerät liegen. */
  profile_id?: number;
  /** Strava-Athleten-Id, `null` ohne Strava-Verbindung. */
  athlete_id: number | null;
  strava_connected: boolean;
  firstname: string | null;
  email: string;
  /** Bestätigte Adresse, mit der man sich anmeldet (Link oder Passwort). Leer = keine. */
  login_email: string;
  /** Die eingetragene `email` ist bestätigt. */
  email_verified: boolean;
  has_password: boolean;
  /** Selbst erfasste Fahrten automatisch zu Strava hochladen. */
  auto_upload_to_strava: boolean;
  /** Fahrergewicht für die Aero-Auswertung, freiwillig. */
  rider_weight_kg?: number | null;
  email_notifications_enabled: boolean;
  needs_email: boolean;
  weather_consent: boolean;
  /** Gerundete Streckenpunkte an Open-Meteo, baut auf `weather_consent` auf. */
  route_weather_consent: boolean;
  /** Darf die Startseite nach dem Wetter fragen? „Nicht jetzt“ zählt das Backend mit. */
  ask_for_weather?: boolean;
  ai_consent: boolean;
  /** Prüfungen und Fahrten dürfen die Verschleiß-Rechnung für alle verbessern. */
  calibration_consent?: boolean;
  /** Radcomputer: Strava-Recht activity:write erteilt (Upload) */
  can_upload?: boolean;
  /** Radcomputer: Strava-Recht read_all erteilt (private Routen) */
  private_routes?: boolean;
  /** Kudos Pro. Solange der Verkauf nicht läuft (`BILLING_ENFORCED` aus), immer true. */
  pro?: boolean;
  /** Sprache und Einheiten für Mails, setzt `RegionSync`. */
  language?: string;
  units?: UnitRegion;
  /** Wann dort Morgen ist, für die Nachricht am Tag. Setzt ebenfalls `RegionSync`. */
  timezone?: string;
  /** Nachricht auf dem Gerät, wenn sich eine Fahrt lohnt. */
  ride_tips_enabled?: boolean;
}

export interface UserSettingsPatch {
  email?: string;
  email_notifications_enabled?: boolean;
  weather_consent?: boolean;
  /** „Nicht jetzt“ auf der Karte der Startseite. */
  weather_prompt_declined?: true;
  route_weather_consent?: boolean;
  ai_consent?: boolean;
  calibration_consent?: boolean;
  auto_upload_to_strava?: boolean;
  rider_weight_kg?: number | null;
  language?: string;
  units?: UnitRegion;
  timezone?: string;
  ride_tips_enabled?: boolean;
}

/** Antwort auf einen eingelösten Link oder Code aus der Mail. */
export interface EmailLogin {
  status: string;
  purpose: 'login' | 'verify' | 'reset';
  new_account: boolean;
  has_password: boolean;
}

/** Eine erwartete Fehlerantwort, die kein Toast werden soll. */
const quiet = (): HttpContext => new HttpContext().set(SKIP_ERROR_TOAST, true);

@Injectable({
  providedIn: 'root',
})
export class StravaService {
  readonly nav = inject(NavigationService);
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl;
  private readonly notificationService: NotificationService = inject(NotificationService);

  private readonly displayNameStorageKey = 'kudos_care_display_name';

  public user = signal<CurrentUser | null>(null);
  /**
   * Der Server hat gesagt, dass hier niemand angemeldet ist. Ohne Netz bleibt es offen: dann ist
   * `user` leer und `signedOut` falsch, und niemand wird deshalb als Gast behandelt.
   */
  public signedOut = signal(false);
  public activities = signal<Activity[]>([]);
  public syncing = signal(false);
  public syncProgress = signal<SyncProgress | null>(null);

  public triggerSync() {
    return this.http.post<{ status: string }>(`${this.baseUrl}/strava/sync/`, {}).pipe(
      tap(() => {
        this.notificationService.show($localize`Abgleich mit Strava gestartet.`, 'info');
        this.startPolling();
      }),
    );
  }

  public cancelSync() {
    return this.http
      .post<{ status: string }>(`${this.baseUrl}/strava/sync/cancel/`, {})
      .pipe(tap(() => this.syncing.set(false)));
  }

  public checkOngoingSync() {
    return this.fetchSyncStatus().pipe(
      tap((res) => {
        if (res.sync_status === 'running') {
          this.notificationService.show(
            $localize`Der Abgleich mit Strava läuft im Hintergrund.`,
            'info',
          );
          this.startPolling();
        }
      }),
    );
  }

  private fetchSyncStatus() {
    return this.http.get<SyncStatusResponse>(`${this.baseUrl}/strava/sync-status/`);
  }

  private startPolling() {
    if (this.syncing()) {
      return;
    }
    this.syncing.set(true);

    interval(3000)
      .pipe(
        switchMap(() => this.fetchSyncStatus()),
        takeWhile((res) => res.sync_status === 'running', true),
      )
      .subscribe((res) => {
        if (res.sync_status === 'running') {
          this.syncProgress.set(
            res.sync_progress_current != null
              ? { current: res.sync_progress_current, total: res.sync_progress_total }
              : null,
          );
          return;
        }
        this.syncing.set(false);
        this.syncProgress.set(null);

        if (res.sync_status === 'success') {
          this.notificationService.show(
            $localize`Synchronisierung abgeschlossen (${res.last_sync_count ?? 0}:last_sync_count: Aktivitäten)`,
            'success',
          );
          this.fetchActivities().subscribe({
            error: () =>
              this.notificationService.show(
                $localize`Abgeglichen, aber die Fahrten ließen sich nicht neu laden.`,
                'error',
              ),
          });
        } else if (res.sync_status === 'error') {
          this.notificationService.show(
            res.sync_error || $localize`Synchronisierung fehlgeschlagen`,
            'error',
          );
        } else if (res.sync_status === 'cancelled') {
          this.notificationService.show($localize`Synchronisierung abgebrochen`, 'info');
        }
      });
  }

  /**
   * Der echte Name wird bewusst nicht vom Backend geliefert (landet nicht in der DB),
   * sondern beim Login einmalig clientseitig gecacht — siehe setLoggedInUser().
   */
  public fetchUser() {
    // Leise: das ist auch der Session-Check (Login-Seite, Strava-Callback, authGuard). Eine
    // 401 heißt dort nur „noch nicht angemeldet“, der Toast „Nicht eingeloggt“ kam aber
    // jedes Mal beim Anmelden.
    return this.http
      .get<Omit<CurrentUser, 'firstname'>>(`${this.baseUrl}/strava/me/`, { context: quiet() })
      .pipe(
        tap({
          next: (userData) => {
            this.user.set({
              ...userData,
              firstname: localStorage.getItem(this.displayNameStorageKey),
            });
            this.signedOut.set(false);
          },
          error: (err: HttpErrorResponse) => {
            if (err.status !== 401 && err.status !== 403) return;
            this.user.set(null);
            this.signedOut.set(true);
          },
        }),
      );
  }

  /**
   * Nach einem Login: Namen merken, dann den echten Stand von `me/` laden.
   *
   * Früher stand hier ein Platzhalter-User (E-Mail leer, keine Einwilligungen, ohne
   * `can_upload`), den „gleich danach“ fetchUser() ersetzen sollte. Das tat aber niemand:
   * authGuard und Navigation laden nur, solange `user()` leer ist. Nach dem Strava-Login
   * fehlte deshalb die bestätigte E-Mail, der Upload hieß „nicht erlaubt“, und Schalter
   * zeigten Defaults statt der gespeicherten Werte.
   */
  public setLoggedInUser(firstname: string) {
    if (firstname) {
      localStorage.setItem(this.displayNameStorageKey, firstname);
    }
    return this.fetchUser();
  }

  /** E-Mail und/oder Benachrichtigungs-Schalter aendern (Usermenue, E-Mail-Dialog). */
  public updateSettings(patch: UserSettingsPatch, context?: HttpContext) {
    return this.http
      .patch<Omit<CurrentUser, 'firstname'>>(`${this.baseUrl}/strava/me/`, patch, { context })
      .pipe(
        tap((userData) =>
          this.user.update((current) => ({
            ...userData,
            firstname: current?.firstname ?? null,
          })),
        ),
      );
  }

  /**
   * Loescht das Konto samt aller Daten (Art. 17 DSGVO).
   *
   * `confirm=true` verlangt das Backend zusaetzlich zur Rueckfrage im Client —
   * ein versehentlich abgesetztes DELETE wuerde jahrelange Fahrthistorie
   * unwiederbringlich entfernen.
   */
  /** Alle Daten des Kontos als JSON (Art. 20 DSGVO), siehe Backend `app_auth/export.py`. */
  public exportData() {
    return this.http.get(`${this.baseUrl}/auth/export/`, { responseType: 'blob' });
  }

  public deleteAccount() {
    return this.http.delete<void>(`${this.baseUrl}/strava/me/?confirm=true`);
  }

  /**
   * Nur fuer lokale Entwicklung (siehe environment.devLoginEnabled) — ruft den
   * Dev-Mock-Login des Backends auf (existiert dort nur bei DEBUG=True) statt des
   * echten Strava-OAuth-Roundtrips.
   */
  public devLogin() {
    return this.http
      .post<{ athlete: { id: number | null; firstname: string } }>(`${this.baseUrl}/dev/login/`, {})
      .pipe(switchMap((res) => this.setLoggedInUser(res.athlete.firstname).pipe(map(() => res))));
  }

  // ── Anmelden ohne Strava (app_auth/account.py im Backend) ───────────────────

  /**
   * Schickt einen Anmeldelink, oder einen Link, der das Konto anlegt. Das Backend antwortet
   * in beiden Fällen gleich, das Formular verrät nicht, welche Adressen ein Konto haben.
   */
  public requestEmailLink(email: string, purpose: 'login' | 'reset', weatherConsent = false) {
    return this.http.post<{
      status: string;
      /** Gehört zum Code aus derselben Mail, siehe `confirmEmailCode`. */
      request?: string;
    }>(
      `${this.baseUrl}/auth/email-link/`,
      { email, purpose, ...(weatherConsent ? { weather_consent: true } : {}) },
      { context: quiet() },
    );
  }

  /**
   * Meldet mit dem Code aus der Mail an, und zwar in dem Fenster, das sie angefordert hat. Der Link
   * öffnet sich dagegen dort, wo das Mail-Programm ihn öffnet.
   */
  public confirmEmailCode(request: string, code: string) {
    return this.http
      .post<EmailLogin>(`${this.baseUrl}/auth/email-code/`, { request, code }, { context: quiet() })
      .pipe(switchMap((res) => this.fetchUser().pipe(map(() => res))));
  }

  /** Löst einen Link aus der Mail ein: bestätigt die Adresse bei Bedarf und meldet an. */
  public confirmEmailLink(token: string) {
    return this.http
      .post<EmailLogin>(`${this.baseUrl}/auth/email-link/confirm/`, { token }, { context: quiet() })
      .pipe(switchMap((res) => this.fetchUser().pipe(map(() => res))));
  }

  public passwordLogin(email: string, password: string) {
    return this.http
      .post<{
        status: string;
      }>(`${this.baseUrl}/auth/login/`, { email, password }, { context: quiet() })
      .pipe(switchMap(() => this.fetchUser()));
  }

  /** Passwort festlegen oder ändern. Direkt nach einer Anmeldung per Link ohne das alte. */
  public setPassword(password: string, currentPassword = '') {
    return this.http
      .post<{
        has_password: boolean;
      }>(
        `${this.baseUrl}/auth/password/`,
        { password, current_password: currentPassword },
        { context: quiet() },
      )
      .pipe(tap(() => this.user.update((u) => (u ? { ...u, has_password: true } : u))));
  }

  /** Bestätigungslink für die eingetragene Adresse erneut schicken. */
  public resendVerification() {
    return this.http.post<{ status: string }>(`${this.baseUrl}/auth/verify-email/`, {});
  }

  // ── Strava verbinden / trennen ─────────────────────────────────────────────

  /** Strava-Autorisierung; der Callback meldet an oder verbindet mit dem eingeloggten Konto. */
  public stravaAuthorizeUrl(state?: StravaAuthState): string {
    const params = new URLSearchParams({
      client_id: String(environment.clientID),
      redirect_uri: `${environment.redirectUrl}/app/strava-callback`,
      response_type: 'code',
      approval_prompt: 'auto',
      scope: STRAVA_SCOPE,
    });
    if (state) params.set('state', state);
    // In der Store-App öffnet die mobile Seite direkt die Strava-App, falls installiert.
    // Zurück kommt der Code über den App Link auf `/app/strava-callback`.
    const page = isNativeApp() ? 'oauth/mobile/authorize' : 'oauth/authorize';
    return `https://www.strava.com/${page}?${params}`;
  }

  /** Strava mit dem eingeloggten Konto verbinden (oder seine Rechte erneuern). */
  public connectStrava(code: string, scope?: string) {
    return this.http
      .post<{
        status: string;
        created: boolean;
      }>(`${this.baseUrl}/strava/connect/`, { code, scope }, { context: quiet() })
      .pipe(switchMap((res) => this.fetchUser().pipe(map(() => res))));
  }

  /**
   * Trennen. Ohne `confirm` antwortet das Backend mit 400 und der Zahl der Strava-Fahrten,
   * die dabei gelöscht würden (`strava_rides`) — die Grundlage für die Rückfrage.
   */
  public disconnectStrava() {
    return this.http
      .delete<{
        deleted_rides: number;
        kept_rides: number;
      }>(`${this.baseUrl}/strava/connection/?confirm=true`)
      .pipe(switchMap((res) => this.fetchUser().pipe(map(() => res))));
  }

  /** Wie viele Fahrten von Strava ein Trennen löschen würde, ohne etwas zu tun. */
  public stravaRideCount() {
    return this.http.delete(`${this.baseUrl}/strava/connection/`, { context: quiet() }).pipe(
      map(() => 0),
      catchError((err) => of((err?.error?.strava_rides as number | undefined) ?? 0)),
    );
  }

  // ── Fahrten ohne Strava ────────────────────────────────────────────────────

  /** GPX/TCX/FIT aus dem Radcomputer (`source=recorder`) oder vom Gerät (`file`). */
  /** Lädt die Liste nicht neu: wer mehrere schickt, tut das einmal am Ende. */
  public sendRide(form: FormData, context?: HttpContext) {
    return this.http.post<RideCreated>(`${this.baseUrl}/activities/import/`, form, { context });
  }

  public importRide(form: FormData, context?: HttpContext) {
    return this.sendRide(form, context).pipe(
      tap(() => this.fetchActivities().subscribe({ error: () => undefined })),
    );
  }

  public addManualRide(ride: ManualRide, context?: HttpContext) {
    return this.http
      .post<RideCreated>(`${this.baseUrl}/activities/manual/`, ride, { context })
      .pipe(tap(() => this.fetchActivities().subscribe({ error: () => undefined })));
  }

  /** Upload zu Strava (erneut) anstoßen. */
  public retryStravaUpload(activityId: number, options: StravaUploadOptions = {}) {
    return this.http
      .post<{ status: string }>(`${this.baseUrl}/activities/${activityId}/strava-upload/`, options)
      .pipe(
        tap(() =>
          this.activities.update((list) =>
            list.map((a) =>
              a.id === activityId ? { ...a, strava_upload_status: 'pending' as const } : a,
            ),
          ),
        ),
      );
  }

  /** Eine selbst erfasste Fahrt löschen (Strava-Fahrten löscht man auf Strava). */
  public deleteRide(activityId: number) {
    return this.http
      .delete<{
        deleted: boolean;
        still_on_strava: boolean;
      }>(`${this.baseUrl}/activities/${activityId}/`)
      .pipe(tap(() => this.activities.update((list) => list.filter((a) => a.id !== activityId))));
  }

  /** Nur Name, Rad und Upload-Stand — für das Nachfragen nach dem Speichern. */
  public fetchRideUpload(activityId: number, context?: HttpContext) {
    return this.http.get<{
      strava_id: number | null;
      strava_upload: { status: StravaUploadStatus | 'off'; error?: string | null };
    }>(`${this.baseUrl}/activities/${activityId}/`, { context });
  }

  /** Leise: wer die Fahrten zeigt, zeigt auch, dass sie nicht laden (`app-load-error`). */
  public fetchActivities() {
    return this.http
      .get<Activity[]>(`${this.baseUrl}/activities/`, { context: quiet() })
      .pipe(tap((res) => this.activities.set(res)));
  }

  public logout() {
    this.http.post(`${this.baseUrl}/strava/logout/`, {}).subscribe({
      next: () => {
        localStorage.removeItem(this.displayNameStorageKey);
        this.user.set(null);
        this.signedOut.set(true);
        this.activities.set([]);
        this.nav.goTo(this.nav.to.login());
      },
      error: (err) => {
        console.error('Logout failed', err);
      },
    });
  }
}
