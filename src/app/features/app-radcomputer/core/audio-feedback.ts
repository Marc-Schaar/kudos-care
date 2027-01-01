import { LANGUAGE, LOCALE } from '../../../core/i18n/language';
import { Injectable, effect, inject, signal } from '@angular/core';

import { BELL_SAMPLES, BellShape, shapeFor } from './bell-sounds';
import { BellSound } from './models';
import { SettingsStore } from './settings-store';
import { VOICE_FILE, VoicePack, matchClips, readVoicePack } from './voice-pack';

export type Tone = 'tick' | 'go' | 'info' | 'alert';

interface ToneShape {
  hz: number;
  ms: number;
  gapMs: number;
  count: number;
}

const TONES: Record<Tone, ToneShape> = {
  tick: { hz: 880, ms: 90, gapMs: 0, count: 1 }, // Countdown
  go: { hz: 1320, ms: 420, gapMs: 0, count: 1 }, // Start, neuer Schritt
  info: { hz: 990, ms: 110, gapMs: 90, count: 2 }, // Hinweis
  alert: { hz: 440, ms: 160, gapMs: 90, count: 3 }, // Warnung
};

/** Aufnahmen gibt es nur auf Deutsch, in den anderen Sprachen spricht die Stimme des Geräts. */
const HAS_CLIPS = LANGUAGE === 'de';

/** So lange wartet ein Tipp auf die Aufnahme, dann klingelt der erzeugte Klang. */
const SAMPLE_WAIT_MS = 500;
/** So lange darf der Ton zum Aufwachen brauchen, dann spricht die Systemstimme. */
const RESUME_WAIT_MS = 500;
/** Atempause zwischen zwei Stücken einer Ansage. */
const CLIP_GAP_S = 0.06;
/** iOS meldet das Ende der Systemstimme nicht immer; danach geht es trotzdem weiter. */
const SYNTH_MAX_MS = 15_000;

export interface SayOptions {
  urgent?: boolean;
  tone?: Tone;
  /**
   * Dieselbe Ansage ohne Namen (Straße, Ziel, Route): Die sind nicht aufgenommen. So bleibt es
   * bei einer Stimme; der Name steht auf dem Display.
   */
  short?: string;
}

const wait = (ms: number): Promise<null> =>
  new Promise((resolve) => setTimeout(() => resolve(null), ms));

/**
 * Sprach- und Tonhinweise. Je nach Einstellung spricht die App, piept nur oder bleibt still.
 * Gesprochen wird mit den Aufnahmen aus dem Sprachpaket (`voice-pack.ts`, erzeugt mit Piper).
 * Ist es noch nicht geladen oder fehlt ein Wort, spricht die Systemstimme; fehlt auch die,
 * kommt ein Ton.
 */
@Injectable({ providedIn: 'root' })
export class AudioFeedback {
  private readonly settings = inject(SettingsStore);
  private readonly synth: SpeechSynthesis | null =
    typeof speechSynthesis === 'undefined' ? null : speechSynthesis;
  private ctx: AudioContext | null = null;
  private voice: SpeechSynthesisVoice | null = null;
  private speechUnlocked = false;

  private pack: Promise<VoicePack | null> | null = null;
  private voicePack: VoicePack | null = null;
  /** Eine Ansage nach der anderen, egal aus welcher Quelle. */
  private queue: Promise<void> = Promise.resolve();
  /** Zählt die Abbrüche: Was vorher angestellt war, wird nicht mehr gesprochen. */
  private speech = 0;
  private speaking: AudioBufferSourceNode[] = [];
  private stopWaiting: (() => void) | null = null;

  private readonly files = new Map<BellSound, Promise<ArrayBuffer | null>>();
  private readonly buffers = new Map<BellSound, AudioBuffer>();
  private source: AudioBufferSourceNode | null = null;
  private playing: BellSound | null = null;
  /** Zählt die Tipps, damit nur der letzte klingelt. */
  private ring = 0;

  /**
   * Der Radcomputer ist offen: Sprachpaket (5 MB) vorab laden, unterwegs fehlt oft das Netz. Die
   * Klingel-Vorschau im Konto braucht es nicht.
   */
  readonly onBike = signal(false);

  /** Letzter Hinweis als Text, unabhängig davon, ob er gesprochen oder gepiept wurde. */
  readonly lastMessage = signal('');

  constructor() {
    // Die eingestellte Klingel vorab laden: unterwegs fehlt oft das Netz.
    effect(() => {
      const sound = this.settings.value().bellSound;
      if (BELL_SAMPLES.has(sound)) void this.download(sound);
    });
    effect(() => {
      if (HAS_CLIPS && this.onBike() && this.settings.value().audio === 'speech')
        void this.loadVoice();
    });
  }

  /** Aus einem Tipp heraus aufrufen: iOS gibt Ton erst nach einer Nutzeraktion frei. */
  unlock(): void {
    if (this.settings.value().audio === 'off') return;
    this.context();
    if (this.synth && !this.speechUnlocked) {
      const silent = new SpeechSynthesisUtterance(' ');
      silent.volume = 0;
      this.synth.speak(silent);
      this.speechUnlocked = true;
    }
  }

  /** Spricht den Text oder spielt, wenn nur Töne gewünscht sind, den passenden Ton. */
  say(text: string, opts: SayOptions = {}): void {
    const mode = this.settings.value().audio;
    if (mode === 'off') return;
    this.lastMessage.set(text);
    if (mode !== 'speech') {
      this.play(opts.tone ?? 'info');
      return;
    }
    if (opts.urgent) this.cancelSpeech();
    const speech = this.speech;
    this.queue = this.queue.then(async () => {
      if (speech !== this.speech) return;
      if (await this.speakClips(text, opts.short, speech)) return;
      if (speech !== this.speech) return;
      if (this.synth) await this.speakSystem(this.synth, text);
      else this.play(opts.tone ?? 'info');
    });
  }

  private cancelSpeech(): void {
    this.speech++;
    this.synth?.cancel();
    this.speaking.forEach((source) => source.stop());
    this.speaking = [];
    this.stopWaiting?.();
  }

  /** `true`, wenn die Ansage aus Aufnahmen lief (oder dabei abgebrochen wurde). */
  private async speakClips(
    text: string,
    short: string | undefined,
    speech: number,
  ): Promise<boolean> {
    if (!HAS_CLIPS) return false;
    const pack = this.voicePack;
    if (!pack) {
      void this.loadVoice();
      return false;
    }
    const keys = matchClips(text, pack.index) ?? (short ? matchClips(short, pack.index) : null);
    const ctx = keys && this.context();
    if (!keys || !ctx) return false;
    try {
      if (ctx.state !== 'running') await Promise.race([ctx.resume(), wait(RESUME_WAIT_MS)]);
      if (ctx.state !== 'running') return false;
      const buffers = await Promise.all(
        keys.map((key) => {
          const [from, length] = pack.index.get(key)!;
          return ctx.decodeAudioData(pack.clips.slice(from, from + length));
        }),
      );
      if (speech !== this.speech) return true;
      let at = ctx.currentTime + 0.02;
      this.speaking = buffers.map((buffer) => {
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        source.start(at);
        at += buffer.duration + CLIP_GAP_S;
        return source;
      });
      await this.waitFor((at - ctx.currentTime) * 1000);
      return true;
    } catch {
      return false;
    }
  }

  private async speakSystem(synth: SpeechSynthesis, text: string): Promise<void> {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = LOCALE;
    utterance.rate = 1.05;
    const voice = this.systemVoice();
    if (voice) utterance.voice = voice;
    const done = this.waitFor(SYNTH_MAX_MS);
    utterance.onend = utterance.onerror = () => this.stopWaiting?.();
    synth.speak(utterance);
    await done;
  }

  /** Wartet, bis die Ansage vorbei ist oder abgebrochen wird. */
  private waitFor(ms: number): Promise<void> {
    return new Promise((resolve) => {
      const done = (): void => {
        clearTimeout(timer);
        if (this.stopWaiting === done) this.stopWaiting = null;
        resolve();
      };
      const timer = setTimeout(done, ms);
      this.stopWaiting = done;
    });
  }

  /** Ein Fehlschlag wird vergessen: die nächste Ansage versucht es neu. */
  private loadVoice(): Promise<VoicePack | null> {
    this.pack ??= fetch(VOICE_FILE)
      .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(`${res.status}`))))
      .then((file) => (this.voicePack = readVoicePack(file)))
      .catch(() => (this.pack = null));
    return this.pack;
  }

  tone(kind: Tone): void {
    if (this.settings.value().audio !== 'off') this.play(kind);
  }

  /**
   * Fahrradklingel im eingestellten Klang (`sound` für die Vorschau in den Einstellungen).
   * Klingelt auch, wenn die Hinweise aus sind, denn sie ist ein Tipp, keine Ansage. Läuft über
   * Web Audio und mischt sich deshalb mit Musik, statt sie anzuhalten; auf dem iPhone bleibt
   * sie dafür im Stummmodus still.
   *
   * Jeder Tipp klingelt neu, nur die lange Eiswagen-Melodie hält der zweite Tipp an. Ist die
   * Aufnahme nicht gleich da (Funkloch), klingelt der erzeugte Klang: eine Klingel darf nie
   * stumm bleiben.
   */
  async bell(sound: BellSound = this.settings.value().bellSound): Promise<void> {
    const ctx = this.context();
    if (!ctx) return;
    const ring = ++this.ring;
    const playing = this.playing;
    this.stopBell();
    if (sound === 'ice_cream' && playing === sound) return;
    const buffer = BELL_SAMPLES.has(sound)
      ? await Promise.race([this.sample(ctx, sound), wait(SAMPLE_WAIT_MS)])
      : null;
    // Inzwischen wurde schon wieder getippt.
    if (ring !== this.ring) return;
    if (buffer) this.playSample(ctx, sound, buffer);
    else this.playShape(ctx, shapeFor(sound));
  }

  private stopBell(): void {
    this.source?.stop();
    this.source = null;
    this.playing = null;
  }

  private playSample(ctx: AudioContext, sound: BellSound, buffer: AudioBuffer): void {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.onended = () => {
      if (this.source === source) this.stopBell();
    };
    source.start();
    this.source = source;
    this.playing = sound;
  }

  private playShape(ctx: AudioContext, shape: BellShape): void {
    // Laut, aber ohne Übersteuern: mehrere Teiltöne addieren sich.
    const out = ctx.createDynamicsCompressor();
    out.threshold.value = -12;
    out.ratio.value = 6;
    const level = ctx.createGain();
    level.gain.value = shape.level;
    out.connect(level).connect(ctx.destination);
    const start = ctx.currentTime + 0.01;
    for (const strike of shape.strikes) {
      for (const p of shape.partials) {
        const at = start + strike.at;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.value = strike.hz * p.ratio;
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.exponentialRampToValueAtTime(p.gain * (strike.gain ?? 1), at + 0.004);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + p.decay);
        osc.connect(gain).connect(out);
        osc.start(at);
        osc.stop(at + p.decay + 0.05);
      }
    }
  }

  /** Lädt die Aufnahme einmal; ein Fehlschlag wird vergessen, damit der nächste Tipp es neu versucht. */
  private download(sound: BellSound): Promise<ArrayBuffer | null> {
    let file = this.files.get(sound);
    if (!file) {
      file = fetch(`bell-sounds/${sound}.mp3`)
        .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(`${res.status}`))))
        .catch(() => {
          this.files.delete(sound);
          return null;
        });
      this.files.set(sound, file);
    }
    return file;
  }

  private async sample(ctx: AudioContext, sound: BellSound): Promise<AudioBuffer | null> {
    const ready = this.buffers.get(sound);
    if (ready) return ready;
    const file = await this.download(sound);
    if (!file) return null;
    try {
      // Dekodieren verbraucht den Puffer, deshalb eine Kopie.
      const buffer = await ctx.decodeAudioData(file.slice(0));
      this.buffers.set(sound, buffer);
      return buffer;
    } catch {
      return null;
    }
  }

  private systemVoice(): SpeechSynthesisVoice | null {
    // Stimmen laden manche Browser verzögert: so lange suchen, bis eine da ist.
    this.voice ??=
      this.synth?.getVoices().find((v) => v.lang.toLowerCase().startsWith(LANGUAGE)) ?? null;
    return this.voice;
  }

  private context(): AudioContext | null {
    try {
      this.ctx ??= new AudioContext();
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch {
      this.ctx = null;
    }
    return this.ctx;
  }

  private play(kind: Tone): void {
    const ctx = this.context();
    if (!ctx) return;
    const shape = TONES[kind];
    let at = ctx.currentTime + 0.02;
    for (let i = 0; i < shape.count; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const end = at + shape.ms / 1000;
      osc.frequency.value = shape.hz;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.5, at + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);
      osc.connect(gain).connect(ctx.destination);
      osc.start(at);
      osc.stop(end + 0.02);
      at = end + shape.gapMs / 1000;
    }
  }
}
