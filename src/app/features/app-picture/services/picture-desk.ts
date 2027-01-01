import { Injectable, OnDestroy, computed, linkedSignal, signal } from '@angular/core';

import { canShareFiles, shareFile } from '../../../shared/utils/share-file';
import { PicturePhoto } from '../drawing/draw-picture';
import { Format, Motif, PictureRide, buildPicture, motifsOf } from '../models/ride-picture';

/** Darunter lohnt das Komprimieren nicht: man tippt noch am Titel. */
const SETTLE_MS = 250;
/** So sieht man dem Bild nichts an, und es bleibt unter einem halben Megabyte. */
const QUALITY = 0.92;
const TYPE = 'image/jpeg';

const MOTIF_LABELS: Record<Motif, string> = {
  horizon: $localize`Berge`,
  route: $localize`Strecke`,
  room: $localize`Werkstatt`,
  photo: $localize`Foto`,
};

/**
 * Der Tisch, an dem ein Bild entsteht: was man auswählen kann und was am Ende geteilt wird. Je
 * Bedienfläche einer (`providers`), in der App und im Radcomputer derselbe. Alles bleibt auf dem
 * Gerät, auch ein eigenes Foto, bis jemand teilt.
 */
@Injectable()
export class PictureDesk implements OnDestroy {
  readonly ride = signal<PictureRide | null>(null);

  /** Selbst geschrieben bleibt stehen, auch wenn die Fahrt mit Wetter noch einmal ankommt. */
  readonly title = linkedSignal<PictureRide | null, string>({
    source: this.ride,
    computation: (ride, previous) =>
      previous?.source && previous.value !== previous.source.title
        ? previous.value
        : (ride?.title ?? ''),
  });
  readonly format = signal<Format>('post');
  readonly motifs = computed(() => {
    const ride = this.ride();
    return ride ? motifsOf(ride) : [];
  });
  readonly motif = linkedSignal<Motif[], Motif>({
    source: this.motifs,
    // Kommt das Wetter nach, bleibt die Auswahl stehen.
    computation: (motifs, previous) =>
      previous && motifs.includes(previous.value) && previous.source.length
        ? previous.value
        : (motifs[0] ?? 'horizon'),
  });
  readonly photo = signal<PicturePhoto | null>(null);
  readonly photoFailed = signal(false);

  readonly picture = computed(() => {
    const ride = this.ride();
    return ride && buildPicture(ride, this.title());
  });

  readonly busy = signal(false);
  readonly result = signal<'downloaded' | 'failed' | null>(null);
  /** Kann dieses Gerät Bilder teilen? Sonst werden sie gespeichert. */
  readonly canShare = canShareFiles(new File([], 'bild.jpg', { type: TYPE }));

  private canvas: HTMLCanvasElement | null = null;
  private file: Promise<File | null> | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;

  /** Ohne Höhen gibt es keine Berge, dann steht das Rad nur auf der Straße. */
  label(motif: Motif): string {
    return motif === 'horizon' && !this.ride()?.profile ? $localize`Straße` : MOTIF_LABELS[motif];
  }

  async takePhoto(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const chosen = input.files?.[0];
    // Sonst meldet sich dasselbe Foto beim zweiten Mal nicht mehr.
    input.value = '';
    if (!chosen) return;
    this.photoFailed.set(false);
    const image = await openPhoto(chosen);
    if (!image) {
      this.photoFailed.set(true);
      return;
    }
    this.photo.set({ image, at: 0.5 });
    this.motif.set('photo');
  }

  movePhoto(event: Event): void {
    const at = Number((event.target as HTMLInputElement).value) / 100;
    this.photo.update((photo) => photo && { ...photo, at });
  }

  /**
   * Ein neues Bild ist gezeichnet. Die Datei dazu entsteht gleich, nicht erst beim Tippen: nach einer
   * Pause gilt ein Tipp dem Browser nicht mehr als Tipp, und er teilt nichts.
   */
  drawn(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
    this.file = null;
    this.result.set(null);
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => (this.file ??= this.encode()), SETTLE_MS);
  }

  async share(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.result.set(null);
    try {
      const file = await (this.file ??= this.encode());
      const result = file ? await shareFile(file) : 'failed';
      this.result.set(result === 'downloaded' || result === 'failed' ? result : null);
    } catch {
      this.result.set('failed');
    } finally {
      this.busy.set(false);
    }
  }

  private encode(): Promise<File | null> {
    const name = ['kudos-care', this.ride()?.day].filter(Boolean).join('-');
    return new Promise((resolve) => {
      if (!this.canvas) return resolve(null);
      this.canvas.toBlob(
        (blob) => resolve(blob && new File([blob], `${name}.jpg`, { type: TYPE })),
        TYPE,
        QUALITY,
      );
    });
  }

  ngOnDestroy(): void {
    if (this.timer) clearTimeout(this.timer);
  }
}

async function openPhoto(file: File): Promise<HTMLImageElement | null> {
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
    return image.naturalWidth ? image : null;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}
