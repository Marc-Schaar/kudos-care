import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { HttpContext } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';

import { SKIP_ERROR_TOAST } from '../../../core/interceptors/error-interceptor/error-interceptor';

import { NavigationService } from '../../../shared/services/navigation-service/navigation-service';
import { StravaService } from '../../../shared/services/strava-service/strava-service';
import { fmtTime, num } from '../core/format';
import { RC } from '../core/paths';
import { RideRecorder } from '../core/ride-recorder';
import { RouteShape, SHAPE_H, SHAPE_W, defaultRideName, routeShape } from '../core/ride-summary';
import { RideSync, UploadDraft, emptyDraft } from '../core/ride-sync';
import {
  RIDE_PROFILES,
  RideProfileKey,
  profileDescription,
  profileTitle,
  rideProfile,
} from '../core/ride-profiles';
import { store } from '../core/storage';
import { KudosBike, RideSportType, Strava } from '../core/strava';
import { Toasts } from '../core/toasts';
import { SubHeader } from './sub-header';

/** So lange bleibt „Verwerfen“ nach dem ersten Tippen scharf. */
const DISCARD_ARM_MS = 4000;
/** Zuletzt gewähltes Rad (Kudos-Id): Wer pendelt, fährt fast immer dasselbe. Nur eine Bequemlichkeit. */
const LAST_BIKE_KEY = 'radcomputer.lastBikeId';
/** Zuletzt gewähltes Fahrtprofil, aus demselben Grund: wer pendelt, pendelt meistens. */
const LAST_PROFILE_KEY = 'radcomputer.lastProfile';
/** Nach dem Speichern so oft nach dem Strava-Upload fragen, dann reicht die Fahrtseite. */
const UPLOAD_POLLS = 30;
const UPLOAD_POLL_MS = 4000;

/** Wo der Upload zu Strava gerade steht, aus Sicht der Fertig-Seite. */
export type UploadView = 'off' | 'pending' | 'done' | 'failed' | 'scope_missing';

export const SPORT_TYPES: readonly { value: RideSportType; label: string }[] = [
  { value: 'Ride', label: 'Radfahrt' },
  { value: 'GravelRide', label: 'Gravel' },
  { value: 'MountainBikeRide', label: 'Mountainbike' },
  { value: 'EBikeRide', label: 'E-Bike' },
  { value: 'EMountainBikeRide', label: 'E-Mountainbike' },
  { value: 'VirtualRide', label: 'Virtuell (Rolle mit App)' },
];

/** Radtyp aus Kudos Care → passende Strava-Art, solange man sie nicht selbst wählt. */
const SPORT_BY_BIKE_TYPE: Record<string, RideSportType> = {
  gravel: 'GravelRide',
  cx: 'GravelRide',
  mtb: 'MountainBikeRide',
  ebike_road: 'EBikeRide',
  ebike_city: 'EBikeRide',
  ebike_mtb: 'EMountainBikeRide',
};

type TagKey = 'commute' | 'trainer' | 'hideFromHome';

const TAG_OPTIONS: readonly { key: TagKey; label: string }[] = [
  { key: 'commute', label: 'Pendelfahrt' },
  { key: 'trainer', label: 'Rolle' },
  { key: 'hideFromHome', label: 'Nicht im Feed' },
];

interface Facts {
  time: string;
  km: string;
  ascent: string;
  extra: string;
}

/** Was nach dem Speichern stehen bleibt, obwohl die Fahrt schon zurückgesetzt ist. */
interface DoneSummary {
  headline: string;
  name: string;
  when: string;
  route: RouteShape | null;
  facts: Facts;
  tags: string[];
  /** Die Fahrt in Kudos Care, `null` nach „nur als Datei gesichert“ */
  rideId: number | null;
  notice: string | null;
}

/**
 * Fahrt zu Strava senden, als Datei exportieren oder verwerfen.
 *
 * Aufbau nach Gewicht: oben die eigene Strecke und die Zahlen, dann Titel, Rad, Art und
 * Tags, genau eine Hauptaktion (Strava), darunter der Export, ganz unten und abgesetzt das
 * Verwerfen. Nach dem Senden bleibt die Seite stehen und zeigt, was gespeichert wurde —
 * vorher sprang sie mit einer Meldung auf die leere Fahrtseite zurück.
 */
@Component({
  selector: 'rc-save-page',
  imports: [SubHeader, RouterLink],
  templateUrl: './save-page.html',
  styleUrl: './save-page.css',
})
export class SavePage {
  protected readonly ride = inject(RideRecorder);
  protected readonly sync = inject(RideSync);
  protected readonly strava = inject(Strava);
  protected readonly kudos = inject(NavigationService);
  private readonly account = inject(StravaService);
  private readonly toasts = inject(Toasts);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly viewBox = `0 0 ${SHAPE_W} ${SHAPE_H}`;
  protected readonly armMs = DISCARD_ARM_MS;
  protected readonly sportTypes = SPORT_TYPES;
  protected readonly tagOptions = TAG_OPTIONS;
  protected readonly profiles = RIDE_PROFILES;
  protected readonly exported = signal(false);
  protected readonly uploadError = signal<string | null>(null);
  protected readonly discardArmed = signal(false);
  protected readonly done = signal<DoneSummary | null>(null);
  protected readonly upload = signal<{
    view: UploadView;
    stravaId: number | null;
    error: string | null;
  }>({
    view: 'off',
    stravaId: null,
    error: null,
  });
  private pollTimer: ReturnType<typeof setTimeout> | null = null;

  /** Zu Strava hochladen? Ohne eigene Wahl gilt die Einstellung im Konto. */
  protected readonly uploadOn = computed(() => {
    const chosen = this.draft().uploadToStrava;
    if (chosen != null) return chosen;
    const user = this.account.user();
    return !!user?.strava_connected && !!user.auto_upload_to_strava && !!user.can_upload;
  });
  protected readonly bikes = signal<KudosBike[]>([]);
  /** Bis zu so vielen Rädern stehen alle als Platten da, darüber ein Auswahlfeld. */
  protected readonly maxBikePlates = 4;
  protected readonly draft = this.sync.draft;
  private discardTimer: ReturnType<typeof setTimeout> | null = null;

  /** Hängt an `trackLength`, weil der Track selbst bewusst kein Signal ist. */
  protected readonly route = computed(() => {
    this.ride.trackLength();
    return routeShape(this.ride.snapshot().track);
  });

  /** Titel-Vorschlag: aus dem Profil, sonst nach Tageszeit wie bei Strava. */
  protected readonly suggestedName = computed(() => {
    const startedAt = this.ride.stats().startedAt;
    const profile = rideProfile(this.draft().profile);
    return profile ? profileTitle(profile, startedAt) : defaultRideName(startedAt);
  });

  protected readonly facts = computed<Facts>(() => {
    const stats = this.ride.stats();
    const laps = this.ride.laps().length;
    const extra: string[] = [];
    if (laps > 1) extra.push(`${laps} Runden`);
    if (stats.pwrN > 0) extra.push(`Ø ${Math.round(stats.pwrSum / stats.pwrN)} W`);
    return {
      time: fmtTime(stats.movingMs),
      km: num(stats.distanceM / 1000, 2),
      ascent: num(stats.ascentM, 0),
      extra: extra.join(', '),
    };
  });

  protected readonly sendLabel = computed(() =>
    this.sync.saving() ? 'Speichert …' : 'Fahrt speichern',
  );

  constructor() {
    void this.loadBikes();
    this.restoreProfile();
    this.destroyRef.onDestroy(() => this.stopPolling());
  }

  private async loadBikes(): Promise<void> {
    try {
      const bikes = await this.strava.bikes();
      this.bikes.set(bikes);
      // Zuletzt benutztes Rad vorschlagen, solange es noch existiert und nichts gewählt ist.
      const last = store.get<number>(LAST_BIKE_KEY);
      const bike = bikes.find((b) => b.id === last) ?? (bikes.length === 1 ? bikes[0] : null);
      if (bike && this.draft().bikeId == null) this.applyBike(bike);
    } catch {
      // Ohne Netz oder ohne Räder: die Fahrt zählt dann für kein Rad.
      this.bikes.set([]);
    }
  }

  protected setText(key: 'name' | 'description', event: Event): void {
    const value = (event.target as HTMLInputElement | HTMLTextAreaElement).value;
    this.draft.update((d) => ({
      ...d,
      [key]: value,
      // Selbst geschrieben: ab jetzt fasst das Profil die Beschreibung nicht mehr an.
      descriptionAuto: key === 'description' ? false : d.descriptionAuto,
    }));
  }

  /**
   * Profil wählen (oder abwählen): setzt die Strava-Tags des Profils und, solange man sie
   * nicht selbst geschrieben hat, die Beschreibung. Der Titel bleibt ein Vorschlag im
   * Platzhalter, ein eigener Titel wird nicht überschrieben.
   */
  protected pickProfile(key: RideProfileKey): void {
    const next = this.draft().profile === key ? null : key;
    this.applyProfile(next);
    if (next) store.set(LAST_PROFILE_KEY, next);
    else store.del(LAST_PROFILE_KEY);
  }

  private applyProfile(key: RideProfileKey | null): void {
    const profile = rideProfile(key);
    this.draft.update((d) => {
      const ownText = !d.descriptionAuto && d.description.trim() !== '';
      return {
        ...d,
        profile: key,
        commute: profile?.tags.commute ?? false,
        trainer: profile?.tags.trainer ?? false,
        hideFromHome: profile?.tags.hideFromHome ?? false,
        description: ownText
          ? d.description
          : profile
            ? profileDescription(profile, this.ride.stats())
            : '',
        descriptionAuto: !ownText && profile != null,
      };
    });
  }

  /** Das zuletzt benutzte Profil vorschlagen, solange auf der Seite noch nichts eingetragen ist. */
  private restoreProfile(): void {
    const d = this.draft();
    if (d.profile || d.name || d.description || !this.ride.hasData()) return;
    const last = store.get<RideProfileKey>(LAST_PROFILE_KEY);
    if (rideProfile(last)) this.applyProfile(last);
  }

  protected setBike(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.pickBike(value ? Number(value) : null);
  }

  protected pickBike(bikeId: number | null): void {
    const bike = this.bikes().find((b) => b.id === bikeId);
    if (bike) this.applyBike(bike);
    else this.draft.update((d) => ({ ...d, bikeId: null }));
  }

  protected toggleUpload(): void {
    const next = !this.uploadOn();
    this.draft.update((d) => ({ ...d, uploadToStrava: next }));
  }

  private applyBike(bike: KudosBike): void {
    this.draft.update((d) => ({
      ...d,
      bikeId: bike.id,
      sportType: d.sportTypeChosen ? d.sportType : (SPORT_BY_BIKE_TYPE[bike.bike_type] ?? 'Ride'),
    }));
  }

  protected setSportType(event: Event): void {
    const sportType = (event.target as HTMLSelectElement).value as RideSportType;
    this.draft.update((d) => ({ ...d, sportType, sportTypeChosen: true }));
  }

  protected toggleTag(key: TagKey): void {
    this.draft.update((d) => ({ ...d, [key]: !d[key] }));
  }

  protected async exportFile(): Promise<void> {
    const result = await this.sync.share();
    if (result === 'empty') this.toasts.show('Noch nichts aufgezeichnet.');
    if (result === 'downloaded') this.toasts.show('Fahrt als TCX-Datei gespeichert.');
    // Nach einem Export nicht sofort beenden: Wer will, lädt dieselbe Fahrt noch zu Strava.
    if (result === 'downloaded' || result === 'shared') this.exported.set(true);
  }

  /**
   * Speichert die Fahrt in Kudos Care. Danach ist sie abgeschlossen: Ergebnis zeigen, Fahrt
   * zurücksetzen. Der Upload zu Strava läuft im Backend weiter; die Seite fragt eine Weile
   * nach, wie weit er ist.
   */
  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    if (!this.ride.hasData() || this.sync.saving()) return;
    // Die Aufnahme kann bis eben gelaufen sein: eine Profil-Beschreibung nennt den Endstand.
    if (this.draft().descriptionAuto) this.applyProfile(this.draft().profile);
    const d = this.draft();
    const name = d.name.trim() || this.suggestedName();
    this.uploadError.set(null);
    try {
      const res = await this.sync.save(name, { ...d, uploadToStrava: this.uploadOn() });
      if (d.bikeId != null) store.set(LAST_BIKE_KEY, d.bikeId);
      this.sync.forgetRideId();
      const view = uploadView(res.strava_upload.status);
      this.upload.set({ view, stravaId: res.strava_id, error: null });
      this.complete(true, {
        headline: res.created ? 'In Kudos Care gespeichert' : 'War schon gespeichert',
        name: res.name || name,
        rideId: res.id,
        notice: null,
      });
      if (view === 'pending') this.pollUpload(res.id, UPLOAD_POLLS);
    } catch (err) {
      this.uploadError.set(err instanceof Error ? err.message : 'Speichern fehlgeschlagen.');
    }
  }

  private pollUpload(rideId: number, left: number): void {
    this.stopPolling();
    if (left <= 0) return;
    this.pollTimer = setTimeout(() => {
      this.account
        .fetchRideUpload(rideId, new HttpContext().set(SKIP_ERROR_TOAST, true))
        .subscribe({
          next: (res) => {
            const view = res.strava_id ? 'done' : uploadView(res.strava_upload.status);
            this.upload.set({
              view,
              stravaId: res.strava_id,
              error: res.strava_upload.error ?? null,
            });
            if (view === 'pending') this.pollUpload(rideId, left - 1);
          },
          error: () => this.pollUpload(rideId, left - 1),
        });
    }, UPLOAD_POLL_MS);
  }

  private stopPolling(): void {
    if (this.pollTimer) clearTimeout(this.pollTimer);
    this.pollTimer = null;
  }

  protected retryUpload(): void {
    const rideId = this.done()?.rideId;
    if (rideId == null) return;
    this.account.retryStravaUpload(rideId).subscribe({
      next: () => {
        this.upload.set({ view: 'pending', stravaId: null, error: null });
        this.pollUpload(rideId, UPLOAD_POLLS);
      },
    });
  }

  /** Nach dem Export ohne Strava abschließen. */
  protected finishLocal(): void {
    this.complete(false, {
      headline: 'Als Datei gesichert',
      name: this.draft().name.trim() || this.suggestedName(),
      rideId: null,
      notice: null,
    });
    this.upload.set({ view: 'off', stravaId: null, error: null });
  }

  private complete(
    uploaded: boolean,
    result: Pick<DoneSummary, 'headline' | 'name' | 'rideId' | 'notice'>,
  ): void {
    const d = this.draft();
    const startedAt = this.ride.stats().startedAt;
    this.done.set({
      ...result,
      when: startedAt
        ? new Date(startedAt).toLocaleString('de-DE', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            hour: '2-digit',
            minute: '2-digit',
          })
        : '',
      route: this.route(),
      facts: this.facts(),
      tags: uploaded ? this.tagLabels(d) : [],
    });
    this.ride.reset();
    this.exported.set(false);
    this.uploadError.set(null);
    this.draft.set(emptyDraft());
  }

  private tagLabels(d: UploadDraft): string[] {
    const labels: string[] = [];
    const profile = rideProfile(d.profile);
    if (profile) labels.push(profile.label);
    const bike = this.bikes().find((b) => b.id === d.bikeId);
    if (bike) labels.push(bike.name);
    if (d.sportType !== 'Ride') {
      labels.push(SPORT_TYPES.find((t) => t.value === d.sportType)?.label ?? d.sportType);
    }
    for (const tag of TAG_OPTIONS) if (d[tag.key]) labels.push(tag.label);
    return labels;
  }

  protected newRide(): void {
    this.stopPolling();
    this.done.set(null);
    void this.router.navigateByUrl(RC.ride);
  }

  /** Zweistufig statt Rückfrage-Dialog: Der fehlt in manchen eingebetteten Browsern. */
  protected discard(): void {
    if (!this.discardArmed()) {
      this.discardArmed.set(true);
      this.discardTimer = setTimeout(() => this.discardArmed.set(false), DISCARD_ARM_MS);
      return;
    }
    if (this.discardTimer) clearTimeout(this.discardTimer);
    this.discardArmed.set(false);
    this.exported.set(false);
    this.uploadError.set(null);
    this.draft.set(emptyDraft());
    this.ride.reset();
    this.toasts.show('Fahrt verworfen.');
  }
}

function uploadView(status: string): UploadView {
  if (status === 'done') return 'done';
  if (status === 'failed') return 'failed';
  if (status === 'scope_missing') return 'scope_missing';
  if (status === 'pending' || status === 'processing') return 'pending';
  return 'off';
}
