import { Injectable, inject, signal } from '@angular/core';

import { BellSound } from './models';
import { SettingsStore } from './settings-store';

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

/** Ein Teilton einer Glocke: Frequenz relativ zum Grundton, Lautstärke, Abklingzeit (s). */
interface BellPartial {
  ratio: number;
  gain: number;
  decay: number;
}

interface BellShape {
  /** Anschläge: Zeitpunkt (s), Grundton (Hz), Lautstärke relativ. */
  strikes: { at: number; hz: number; gain?: number }[];
  partials: BellPartial[];
}

/**
 * Glockenschale: Grundton im Bereich, in dem Telefonlautsprecher am lautesten sind (2–4 kHz),
 * dazu unharmonische Teiltöne. Der leicht verstimmte zweite Grundton lässt sie schwebend
 * nachklingen statt wie ein Piepton.
 */
const BOWL: BellPartial[] = [
  { ratio: 1, gain: 0.5, decay: 1.4 },
  { ratio: 1.004, gain: 0.3, decay: 1.2 },
  { ratio: 2.32, gain: 0.25, decay: 0.7 },
  { ratio: 4.25, gain: 0.12, decay: 0.35 },
];
/** Messing: tiefer, mit länger klingenden oberen Teiltönen. */
const BRASS: BellPartial[] = [
  { ratio: 1, gain: 0.5, decay: 2.4 },
  { ratio: 1.006, gain: 0.3, decay: 2.1 },
  { ratio: 2.76, gain: 0.28, decay: 1.3 },
  { ratio: 5.4, gain: 0.1, decay: 0.6 },
];
/** Kurze, harte Schläge für die Drehklingel. */
const CLAPPER: BellPartial[] = [
  { ratio: 1, gain: 0.45, decay: 0.22 },
  { ratio: 2.4, gain: 0.25, decay: 0.12 },
];

/**
 * Die Klingeltöne zur Auswahl (Einstellungen → Klingel). Backend:
 * `RadcomputerSettings.BellSound`, dieselben Schlüssel.
 */
export const BELL_SOUNDS: Record<BellSound, BellShape> = {
  classic: {
    strikes: [
      { at: 0, hz: 2100 },
      { at: 0.16, hz: 2100 },
    ],
    partials: BOWL,
  },
  single: { strikes: [{ at: 0, hz: 2100, gain: 1.2 }], partials: BOWL },
  ding_dong: {
    strikes: [
      { at: 0, hz: 2350 },
      { at: 0.32, hz: 1760 },
    ],
    partials: BOWL,
  },
  triple: {
    strikes: [0, 0.12, 0.24].map((at) => ({ at, hz: 2300, gain: 0.85 })),
    partials: BOWL,
  },
  brass: {
    strikes: [
      { at: 0, hz: 1250 },
      { at: 0.22, hz: 1250 },
    ],
    partials: BRASS,
  },
  rattle: {
    strikes: Array.from({ length: 10 }, (_, i) => ({
      at: i * 0.045,
      hz: i % 2 ? 2750 : 2600,
      gain: 0.8,
    })),
    partials: CLAPPER,
  },
};

/**
 * Sprach- und Tonhinweise. Je nach Einstellung spricht die App (Sprachausgabe des
 * Browsers), piept nur oder bleibt still. Fehlt die Sprachausgabe, fällt sie auf Töne zurück.
 */
@Injectable({ providedIn: 'root' })
export class AudioFeedback {
  private readonly settings = inject(SettingsStore);
  private readonly synth: SpeechSynthesis | null =
    typeof speechSynthesis === 'undefined' ? null : speechSynthesis;
  private ctx: AudioContext | null = null;
  private voice: SpeechSynthesisVoice | null = null;
  private speechUnlocked = false;

  readonly speechSupported = this.synth != null;
  /** Letzter Hinweis als Text, unabhängig davon, ob er gesprochen oder gepiept wurde. */
  readonly lastMessage = signal('');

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
  say(text: string, opts: { urgent?: boolean; tone?: Tone } = {}): void {
    const mode = this.settings.value().audio;
    if (mode === 'off') return;
    this.lastMessage.set(text);
    if (mode === 'speech' && this.synth) {
      if (opts.urgent) this.synth.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'de-DE';
      utterance.rate = 1.05;
      const voice = this.germanVoice();
      if (voice) utterance.voice = voice;
      this.synth.speak(utterance);
      return;
    }
    this.play(opts.tone ?? 'info');
  }

  tone(kind: Tone): void {
    if (this.settings.value().audio !== 'off') this.play(kind);
  }

  /**
   * Fahrradklingel im eingestellten Klang (`sound` für die Vorschau in den Einstellungen).
   * Klingelt auch, wenn die Hinweise aus sind, denn sie ist ein Tipp, keine Ansage. Läuft über
   * Web Audio und mischt sich deshalb mit Musik, statt sie anzuhalten; auf dem iPhone bleibt
   * sie dafür im Stummmodus still.
   */
  bell(sound: BellSound = this.settings.value().bellSound): void {
    const ctx = this.context();
    if (!ctx) return;
    const shape = BELL_SOUNDS[sound] ?? BELL_SOUNDS.classic;
    // Laut, aber ohne Übersteuern: mehrere Teiltöne addieren sich.
    const out = ctx.createDynamicsCompressor();
    out.threshold.value = -12;
    out.ratio.value = 6;
    out.connect(ctx.destination);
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

  private germanVoice(): SpeechSynthesisVoice | null {
    // Stimmen laden manche Browser verzögert: so lange suchen, bis eine da ist.
    this.voice ??=
      this.synth?.getVoices().find((v) => v.lang.toLowerCase().startsWith('de')) ?? null;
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
