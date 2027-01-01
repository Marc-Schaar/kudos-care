import { UnitPipe } from '../../../shared/units/measure-pipe';
import { LOCALE } from '../../../core/i18n/language';
import { NgTemplateOutlet } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { HttpContext } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';

import { SKIP_ERROR_TOAST } from '../../../core/interceptors/error-interceptor/error-interceptor';

import { PictureCanvas } from '../../app-picture/components/picture-canvas/picture-canvas';
import { PictureRide, buildPicture, motifsOf } from '../../app-picture/models/ride-picture';
import { NavigationService } from '../../../shared/services/navigation-service/navigation-service';
import { RideOutbox } from '../../../shared/services/ride-outbox/ride-outbox';
import { StravaService } from '../../../shared/services/strava-service/strava-service';
import { fmtTime, num, shown } from '../core/format';
import { LiveShare } from '../core/live-share';
import { RC } from '../core/paths';
import { RideBike } from '../core/ride-bike';
import { pictureOfRecording } from '../core/ride-picture';
import { RideRecorder } from '../core/ride-recorder';
import {
  RouteShape,
  SHAPE_H,
  SHAPE_W,
  barelyRidden,
  defaultRideName,
  routeShape,
} from '../core/ride-summary';
import { RideSync, UploadDraft, emptyDraft } from '../core/ride-sync';
import { RideView } from '../core/ride-view';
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
import { KeptRides } from './kept-rides';
import { RidePictureView } from './ride-picture';
import { RideResult } from './ride-result';
import { SaveAccount } from './save-account';
import { SubHeader } from './sub-header';

/** So lange bleibt „Verwerfen“ nach dem ersten Tippen scharf. */
const DISCARD_ARM_MS = 4000;
/**
 * „Stop“ und „Speichern“ liegen an derselben Stelle der Leiste. Ein nervöser Doppeltipp auf „Stop“
 * soll die Fahrt nicht gleich abschließen.
 */
const DOUBLE_TAP_MS = 700;
/** Zuletzt gewähltes Fahrtprofil, aus demselben Grund: wer pendelt, pendelt meistens. */
const LAST_PROFILE_KEY = 'radcomputer.lastProfile';
/** Nach dem Speichern so oft nach dem Strava-Upload fragen, dann reicht die Fahrtseite. */
const UPLOAD_POLLS = 30;
const UPLOAD_POLL_MS = 4000;

/** Wo der Upload zu Strava gerade steht, aus Sicht der Fertig-Seite. */
export type UploadView = 'off' | 'pending' | 'done' | 'failed' | 'scope_missing';

export const SPORT_TYPES: readonly { value: RideSportType; label: string }[] = [
  { value: 'Ride', label: $localize`Radfahrt` },
  { value: 'GravelRide', label: $localize`Gravel` },
  { value: 'MountainBikeRide', label: $localize`Mountainbike` },
  { value: 'EBikeRide', label: $localize`E-Bike` },
  { value: 'EMountainBikeRide', label: $localize`E-Mountainbike` },
  { value: 'VirtualRide', label: $localize`Virtuell (Rolle mit App)` },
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
  { key: 'commute', label: $localize`Pendelfahrt` },
  { key: 'trainer', label: $localize`Rolle` },
  { key: 'hideFromHome', label: $localize`Nicht im Feed` },
];

interface Facts {
  time: string;
  km: string;
  /** `null` auf der Rolle */
  ascent: string | null;
  extra: string;
}

/** Was nach dem Speichern stehen bleibt, obwohl die Fahrt schon zurückgesetzt ist. */
interface DoneSummary {
  headline: string;
  /** Nur auf dem Gerät: unter dieser Id liegt sie in der Ablage. */
  kept: { id: string; why: 'guest' | 'offline' } | null;
  name: string;
  when: string;
  /** Daraus wird das Bild zum Teilen. */
  picture: PictureRide;
  facts: Facts;
  tags: string[];
  /** Die Fahrt in Kudos Care, `null` nach „nur als Datei gesichert“ */
  rideId: number | null;
  notice: string | null;
}

/**
 * Fahrt speichern, als Datei exportieren oder verwerfen.
 *
 * Nach der Fahrt will niemand ein Formular ausfüllen: oben die eigene Strecke und die Zahlen,
 * darunter in zwei Zeilen, wie gespeichert wird (Titel, Rad, Profil, Strava), alles vorbelegt.
 * Gespeichert wird mit einem Tipp auf die Hauptaste der Leiste. Titel, Rad, Art, Tags und
 * Beschreibung stehen hinter „Ändern“; nur nach dem Rad fragt die Seite von selbst, wenn sie es
 * nicht kennt, denn davon hängt der Verschleiß ab. Darunter der Export, ganz unten und abgesetzt
 * das Verwerfen. Nach dem Senden bleibt die Seite stehen und zeigt, was gespeichert wurde.
 *
 * Ohne Konto speichert derselbe Tipp auf dem Gerät. Erst dann, mit dem Ergebnis vor Augen, fragt die
 * Seite nach einem Konto; meldet man sich an, wandert die Fahrt ins Konto und die Seite zieht nach.
 */
@Component({
  selector: 'rc-save-page',
  imports: [
    SubHeader,
    RouterLink,
    NgTemplateOutlet,
    KeptRides,
    RideResult,
    SaveAccount,
    UnitPipe,
    PictureCanvas,
    RidePictureView,
  ],
  templateUrl: './save-page.html',
  styleUrl: './save-page.css',
})
export class SavePage {
  protected readonly title = computed(() =>
    this.ride.status() === 'idle' ? $localize`Fahrt speichern` : $localize`Fahrt abschließen`,
  );

  protected readonly ride = inject(RideRecorder);
  protected readonly sync = inject(RideSync);
  protected readonly strava = inject(Strava);
  protected readonly kudos = inject(NavigationService);
  private readonly account = inject(StravaService);
  protected readonly outbox = inject(RideOutbox);
  private readonly toasts = inject(Toasts);
  private readonly router = inject(Router);
  private readonly view = inject(RideView);
  private readonly live = inject(LiveShare);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly viewBox = `0 0 ${SHAPE_W} ${SHAPE_H}`;
  protected readonly armMs = DISCARD_ARM_MS;
  protected readonly sportTypes = SPORT_TYPES;
  protected readonly tagOptions = TAG_OPTIONS;
  protected readonly profiles = RIDE_PROFILES;
  protected readonly exported = signal(false);
  /** Titel, Rad, Tags und Beschreibung aufgeklappt? */
  protected readonly editing = signal(false);
  /** Es gibt Räder, aber kein naheliegendes: dann fragt die Seite von selbst, und die Frage bleibt stehen. */
  protected readonly askBike = signal(false);
  private readonly noBikeChosen = signal(false);
  /** „Kein Rad“ gilt als gewählt, sobald es jemand antippt oder die Seite gar nicht erst fragt. */
  protected readonly noBike = computed(
    () => this.draft().bikeId === null && (this.noBikeChosen() || !this.askBike()),
  );
  private readonly openedAt = Date.now();
  protected readonly uploadError = signal<string | null>(null);
  protected readonly discardArmed = signal(false);
  protected readonly done = signal<DoneSummary | null>(null);
  /** Das Bild zum Teilen ist offen. */
  protected readonly picturing = signal(false);
  protected readonly shot = computed(() => {
    const ride = this.done()?.picture;
    return ride ? { picture: buildPicture(ride), motif: motifsOf(ride)[0] } : null;
  });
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

  /** Die eben gespeicherte Fahrt, falls sie inzwischen aus der Ablage ins Konto gewandert ist. */
  private readonly arrived = computed(() => {
    const kept = this.done()?.kept;
    return kept ? (this.outbox.sent().find((s) => s.id === kept.id) ?? null) : null;
  });
  protected readonly inAccount = computed(() => !!this.done()?.rideId || this.arrived() != null);
  /** Die Fahrt in Kudos Care, sobald es sie dort gibt. */
  protected readonly rideId = computed(
    () => this.done()?.rideId ?? this.arrived()?.ride?.id ?? null,
  );
  protected readonly keptWhy = computed(() => {
    const kept = this.done()?.kept;
    return kept && !this.arrived() ? kept.why : null;
  });
  protected readonly headline = computed(() =>
    this.arrived() ? $localize`In Kudos Care gespeichert` : (this.done()?.headline ?? ''),
  );
  /** Gerade gespeichert, aber ohne Rad: dann zählt nichts mit. */
  protected readonly needsBike = computed(
    () => this.inAccount() && this.rideBike.state() === 'ok' && !this.bikes().length,
  );

  /** Ein paar Sekunden zum Ausprobieren gehen nicht von selbst vor alle Follower. */
  private readonly barelyRidden = computed(() => {
    const { track, stats } = this.recording();
    const located = track.some((p) => p[1] != null);
    return barelyRidden(stats, this.ride.indoor(), located);
  });
  private readonly autoUpload = computed(() => {
    const user = this.account.user();
    return !!user?.strava_connected && !!user.auto_upload_to_strava && !!user.can_upload;
  });
  /** Zu Strava hochladen? Ohne eigene Wahl gilt die Einstellung im Konto. */
  protected readonly uploadOn = computed(
    () => this.draft().uploadToStrava ?? (this.autoUpload() && !this.barelyRidden()),
  );
  /** Sonst ginge sie von selbst zu Strava, nur diese nicht: das muss dastehen. */
  protected readonly heldBack = computed(
    () => this.draft().uploadToStrava == null && this.autoUpload() && this.barelyRidden(),
  );
  private readonly rideBike = inject(RideBike);
  protected readonly bikes = this.rideBike.bikes;
  /** Bis zu so vielen Rädern stehen alle als Platten da, darüber ein Auswahlfeld. */
  protected readonly maxBikePlates = 4;
  protected readonly draft = this.sync.draft;
  private discardTimer: ReturnType<typeof setTimeout> | null = null;

  /** Was gespeichert wird. Hängt an `trackLength`, weil der Track selbst bewusst kein Signal ist. */
  private readonly recording = computed(() => {
    this.ride.trackLength();
    return this.sync.recording();
  });
  protected readonly route = computed(() => routeShape(this.recording().track));

  /** Titel-Vorschlag: aus dem Profil, sonst nach Tageszeit wie bei Strava. */
  protected readonly suggestedName = computed(() => {
    const startedAt = this.ride.stats().startedAt;
    const profile = rideProfile(this.draft().profile);
    return profile ? profileTitle(profile, startedAt) : defaultRideName(startedAt);
  });

  /** So heißt die Fahrt, wenn jetzt gespeichert wird. */
  protected readonly rideName = computed(() => this.draft().name.trim() || this.suggestedName());

  /** „Grizl · Pendeln · auch zu Strava“: was gespeichert wird, ohne dass man aufklappen muss. */
  protected readonly summary = computed(() => {
    const d = this.draft();
    const bike = this.bikes().find((b) => b.id === d.bikeId);
    const parts = this.detailLabels(d);
    if (bike) parts.unshift(bike.name);
    else if (this.bikes().length) parts.unshift($localize`Kein Rad`);
    if (this.uploadOn()) parts.push($localize`auch zu Strava`);
    return parts.join(' · ');
  });

  protected readonly facts = computed<Facts>(() => {
    const { stats, laps: saved } = this.recording();
    const laps = saved.length;
    const extra: string[] = [];
    // Unterwegs stand mehr da: sagen, wo der Rest geblieben ist.
    const stood = this.ride.stats().movingMs - stats.movingMs;
    if (stood >= 30_000) extra.push($localize`${fmtTime(stood)}:time: Stehen weggelassen`);
    if (laps > 1) extra.push($localize`${laps}:laps: Runden`);
    if (stats.pwrN > 0) extra.push(`Ø ${Math.round(stats.pwrSum / stats.pwrN)} W`);
    return {
      time: fmtTime(stats.movingMs),
      km: shown(stats.distanceM / 1000, 'distance', 2),
      ascent: this.ride.indoor() ? null : shown(stats.ascentM, 'height'),
      extra: extra.join(', '),
    };
  });

  protected readonly sendLabel = computed(() =>
    this.sync.saving() ? $localize`Speichert …` : $localize`Fahrt speichern`,
  );

  constructor() {
    void this.loadBikes();
    this.restoreProfile();
    effect(() => {
      const ride = this.arrived()?.ride;
      if (!ride) return;
      untracked(() => {
        const view = uploadView(ride.strava_upload.status);
        this.upload.set({ view, stravaId: ride.strava_id, error: null });
        if (view === 'pending') this.pollUpload(ride.id, UPLOAD_POLLS);
      });
    });
    this.destroyRef.onDestroy(() => this.stopPolling());
  }

  private async loadBikes(): Promise<void> {
    await this.rideBike.load();
    // Zuletzt benutztes Rad vorschlagen, solange es noch existiert und nichts gewählt ist.
    const bike = this.rideBike.current();
    if (bike && this.draft().bikeId == null) this.applyBike(bike);
    this.askBike.set(this.draft().bikeId == null && this.bikes().length > 0);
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

  /** „Fertig“ auf der Tastatur schließt sie nur. Sonst wäre die Fahrt gespeichert, bevor der Rest passt. */
  protected closeKeyboard(event: Event): void {
    event.preventDefault();
    (event.target as HTMLElement).blur();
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
    const last = this.ride.indoor() ? 'indoor' : store.get<RideProfileKey>(LAST_PROFILE_KEY);
    if (rideProfile(last)) this.applyProfile(last);
  }

  protected setBike(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.pickBike(value ? Number(value) : null);
  }

  protected pickBike(bikeId: number | null): void {
    const bike = this.bikes().find((b) => b.id === bikeId);
    this.noBikeChosen.set(!bike);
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
    if (result === 'empty') this.toasts.show($localize`Noch nichts aufgezeichnet.`);
    if (result === 'downloaded') this.toasts.show($localize`Fahrt als TCX-Datei gespeichert.`);
    if (result === 'failed')
      this.toasts.show($localize`Das hat nicht geklappt. Versuch es noch einmal.`);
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
    if (Date.now() - this.openedAt < DOUBLE_TAP_MS) return;
    // Die Aufnahme kann bis eben gelaufen sein: eine Profil-Beschreibung nennt den Endstand.
    if (this.draft().descriptionAuto) this.applyProfile(this.draft().profile);
    const d = this.draft();
    const name = this.rideName();
    this.uploadError.set(null);
    try {
      // Ohne Anmeldung ist über Strava nichts entschieden: dann gilt die Einstellung im Konto.
      const undecided = d.uploadToStrava ?? (this.barelyRidden() ? false : null);
      const uploadToStrava = this.account.user() ? this.uploadOn() : undecided;
      const result = await this.sync.save(name, { ...d, uploadToStrava });
      if (d.bikeId != null) this.rideBike.use(d.bikeId);
      this.sync.forgetRideId();
      if (result.kind === 'kept') {
        this.complete(true, {
          headline: $localize`Auf diesem Handy gespeichert`,
          name,
          rideId: null,
          kept: { id: result.id, why: result.why },
          notice: null,
        });
        return;
      }
      const res = result.ride;
      const view = uploadView(res.strava_upload.status);
      this.upload.set({ view, stravaId: res.strava_id, error: null });
      this.complete(true, {
        headline: res.created
          ? $localize`In Kudos Care gespeichert`
          : $localize`War schon gespeichert`,
        name: res.name || name,
        rideId: res.id,
        kept: null,
        notice: null,
      });
      if (view === 'pending') this.pollUpload(res.id, UPLOAD_POLLS);
    } catch (err) {
      this.uploadError.set(
        err instanceof Error ? err.message : $localize`Speichern fehlgeschlagen.`,
      );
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
    const rideId = this.rideId();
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
      headline: $localize`Als Datei gesichert`,
      name: this.rideName(),
      rideId: null,
      kept: null,
      notice: null,
    });
    this.upload.set({ view: 'off', stravaId: null, error: null });
  }

  private complete(
    uploaded: boolean,
    result: Pick<DoneSummary, 'headline' | 'name' | 'rideId' | 'kept' | 'notice'>,
  ): void {
    const d = this.draft();
    const startedAt = this.ride.stats().startedAt;
    this.done.set({
      ...result,
      when: startedAt
        ? new Date(startedAt).toLocaleString(LOCALE, {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            hour: '2-digit',
            minute: '2-digit',
          })
        : '',
      picture: pictureOfRecording(
        { ...this.recording(), indoor: this.ride.indoor() },
        result.name,
        this.bikes().find((b) => b.id === d.bikeId) ?? null,
        d.sportType,
      ),
      facts: this.facts(),
      tags: uploaded ? this.tagLabels(d) : [],
    });
    this.clear('finished');
  }

  /** Fahrt abgeschlossen oder verworfen: alles auf Anfang, vorn wieder die Seite vor der Fahrt. */
  private clear(how: 'finished' | 'discarded'): void {
    this.live.finish(how);
    this.ride.reset();
    this.view.show('start');
    this.exported.set(false);
    this.editing.set(false);
    this.uploadError.set(null);
    this.draft.set(emptyDraft());
  }

  private tagLabels(d: UploadDraft): string[] {
    const bike = this.bikes().find((b) => b.id === d.bikeId);
    return [...(bike ? [bike.name] : []), ...this.detailLabels(d)];
  }

  /** Profil, Art und Tags in Worten, ohne das Übliche. */
  private detailLabels(d: UploadDraft): string[] {
    const labels: string[] = [];
    const profile = rideProfile(d.profile);
    if (profile) labels.push(profile.label);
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
    this.clear('discarded');
    this.toasts.show($localize`Fahrt verworfen.`);
  }
}

function uploadView(status: string): UploadView {
  if (status === 'done') return 'done';
  if (status === 'failed') return 'failed';
  if (status === 'scope_missing') return 'scope_missing';
  if (status === 'pending' || status === 'processing') return 'pending';
  return 'off';
}
