import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioFeedback } from './audio-feedback';
import { BellSound } from './models';
import { SettingsStore } from './settings-store';
import { VOICE_FILE, matchClips, voiceKey } from './voice-pack';
import { voicePhrases } from './voice-phrases';
import { CUE_TEXT } from '../nav/nav-models';
import { intensityLabel } from '../workout/workout-parsers';
import { describeTarget } from '../workout/workout-player';
import { POSITION_NAMES } from './positions';
import { speakDistance, speakDuration } from './format';

const started: string[] = [];
const node = () => ({
  connect: (next: unknown) => next,
  gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
  frequency: { value: 0 },
  threshold: { value: 0 },
  ratio: { value: 0 },
  stop: vi.fn(),
});

class FakeContext {
  state = 'running';
  currentTime = 0;
  destination = {};
  createDynamicsCompressor = node;
  createGain = node;
  createOscillator = () => ({ ...node(), start: () => started.push('shape') });
  createBufferSource = () => ({
    ...node(),
    start: () => started.push('sample'),
    stop: () => started.push('stop'),
  });
  decodeAudioData = () => Promise.resolve({});
}

function feedback(bellSound: BellSound): AudioFeedback {
  TestBed.configureTestingModule({
    providers: [{ provide: SettingsStore, useValue: { value: signal({ bellSound }) } }],
  });
  return TestBed.inject(AudioFeedback);
}

describe('AudioFeedback.bell', () => {
  beforeEach(() => {
    started.length = 0;
    vi.stubGlobal('AudioContext', FakeContext);
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response(new ArrayBuffer(8)))),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it('loads the chosen recording before the first ring', () => {
    feedback('horn');
    TestBed.tick();
    expect(fetch).toHaveBeenCalledWith('bell-sounds/horn.mp3');
  });

  it('rings again on every tap', async () => {
    const audio = feedback('horn');
    await audio.bell();
    await audio.bell();
    expect(started).toEqual(['sample', 'stop', 'sample']);
  });

  it('stops the ice cream melody on the second tap', async () => {
    const audio = feedback('ice_cream');
    await audio.bell();
    await audio.bell();
    expect(started).toEqual(['sample', 'stop']);
  });

  it('never stays silent when the recording cannot be loaded', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new Error('offline'))),
    );
    await feedback('tram').bell();
    expect(started).toContain('shape');
  });
});

/** Ein kleines Sprachpaket: Inhalt der Stücke ist egal, nur die Länge zählt. */
function packFile(phrases: string[]): ArrayBuffer {
  const index = Object.fromEntries(phrases.map((p, i) => [voiceKey(p), [i, 1]]));
  const head = new TextEncoder().encode(JSON.stringify(index));
  const file = new Uint8Array(4 + head.length + phrases.length);
  new DataView(file.buffer).setUint32(0, head.length, true);
  file.set(head, 4);
  phrases.forEach((_, i) => (file[4 + head.length + i] = i));
  return file.buffer;
}

describe('AudioFeedback.say', () => {
  const phrases = ['Pausiert', 'Weiter', 'In 200 Metern', 'rechts abbiegen'];
  const system: string[] = [];
  let clips: number[];

  beforeEach(() => {
    clips = [];
    system.length = 0;
    vi.useFakeTimers();
    class ClipContext extends FakeContext {
      override decodeAudioData = ((data: ArrayBuffer) =>
        Promise.resolve({ duration: 1, id: new Uint8Array(data)[0] })) as never;
      override createBufferSource = (() => {
        const source = {
          buffer: null as { id: number } | null,
          connect: vi.fn(),
          start: () => clips.push(source.buffer!.id),
          stop: () => clips.push(-1),
        };
        return source;
      }) as never;
    }
    vi.stubGlobal('AudioContext', ClipContext);
    vi.stubGlobal(
      'SpeechSynthesisUtterance',
      class {
        onend?: () => void;
        constructor(readonly text: string) {}
      },
    );
    vi.stubGlobal('speechSynthesis', {
      getVoices: () => [],
      cancel: vi.fn(),
      speak: (u: { text: string; onend?: () => void }) => {
        system.push(u.text);
        setTimeout(() => u.onend?.(), 1000);
      },
    });
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) =>
        Promise.resolve(new Response(url === VOICE_FILE ? packFile(phrases) : new ArrayBuffer(8))),
      ),
    );
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  async function speaker(onBike = true): Promise<AudioFeedback> {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: SettingsStore,
          useValue: { value: signal({ audio: 'speech', bellSound: 'classic' }) },
        },
      ],
    });
    const audio = TestBed.inject(AudioFeedback);
    audio.onBike.set(onBike);
    TestBed.tick();
    await vi.advanceTimersByTimeAsync(10);
    return audio;
  }

  it('lädt das Sprachpaket erst im Radcomputer, nicht für die Klingel im Konto', async () => {
    const audio = await speaker(false);
    expect(fetch).not.toHaveBeenCalledWith(VOICE_FILE);
    audio.onBike.set(true);
    TestBed.tick();
    expect(fetch).toHaveBeenCalledWith(VOICE_FILE);
  });

  it('setzt die Ansage aus Aufnahmen zusammen, eine nach der anderen', async () => {
    const audio = await speaker();
    audio.say('In 200 Metern rechts abbiegen');
    audio.say('Pausiert');
    await vi.advanceTimersByTimeAsync(100);
    expect(clips).toEqual([2, 3]);
    await vi.advanceTimersByTimeAsync(3000);
    expect(clips).toEqual([2, 3, 0]);
    expect(system).toEqual([]);
  });

  it('lässt den Straßennamen weg, statt mitten im Satz die Stimme zu wechseln', async () => {
    const audio = await speaker();
    audio.say('In 200 Metern rechts abbiegen auf Hauptstraße', {
      short: 'In 200 Metern rechts abbiegen',
    });
    await vi.advanceTimersByTimeAsync(100);
    expect(clips).toEqual([2, 3]);
  });

  it('spricht Unbekanntes ganz mit der Systemstimme', async () => {
    const audio = await speaker();
    audio.say('Pausiert Zeitfahrlenker');
    await vi.advanceTimersByTimeAsync(100);
    expect(system).toEqual(['Pausiert Zeitfahrlenker']);
    expect(clips).toEqual([]);
  });

  it('bricht für eine dringende Ansage alles Wartende ab', async () => {
    const audio = await speaker();
    audio.say('In 200 Metern rechts abbiegen');
    audio.say('Pausiert');
    await vi.advanceTimersByTimeAsync(100);
    audio.say('Weiter', { urgent: true });
    await vi.advanceTimersByTimeAsync(5000);
    expect(clips).toEqual([2, 3, -1, -1, 1]);
  });

  it('spricht ohne Netz mit der Systemstimme und lädt später nach', async () => {
    vi.mocked(fetch).mockRejectedValue(new Error('offline'));
    const audio = await speaker();
    audio.say('Pausiert');
    await vi.advanceTimersByTimeAsync(2000);
    expect(system).toEqual(['Pausiert']);
    vi.mocked(fetch).mockImplementation(() => Promise.resolve(new Response(packFile(phrases))));
    audio.say('Weiter');
    await vi.advanceTimersByTimeAsync(2000);
    audio.say('Pausiert');
    await vi.advanceTimersByTimeAsync(2000);
    expect(clips).toEqual([0]);
  });
});

describe('Wortliste der Ansagen', () => {
  const known = new Set(voicePhrases().map((p) => voiceKey(p.text)));
  const covered = (text: string): void => {
    expect(matchClips(text, known), text).not.toBeNull();
  };

  it('deckt Navigation ab', () => {
    const { arrive, ...turns } = CUE_TEXT;
    covered(arrive);
    const texts = Object.values(turns).map((t) => t.charAt(0).toLowerCase() + t.slice(1));
    for (const text of texts) {
      covered(`Jetzt ${text}`);
      for (let m = 40; m <= 400; m += 10) covered(`In ${speakDistance(m)} ${text}`);
    }
    covered(`Ziel in ${speakDistance(380)}`);
    covered('Jetzt im Kreisverkehr die 3. Ausfahrt nehmen');
  });

  it('deckt Training und Runden ab', () => {
    for (const label of [...[0.5, 0.7, 0.9, 1, 1.2, 2].map(intensityLabel), 'Belastung 3 von 12'])
      for (const [fromW, toW] of [
        [143, 143],
        [143, 387],
        [null, null],
      ] as const)
        covered(
          `${label}. ${speakDuration(270)}, ${describeTarget({ label, durationS: 270, fromW, toW }, true)}`,
        );
    covered(`Runde 14. Letzte Runde ${speakDuration(3661)}, 187 Watt`);
    for (const name of Object.values(POSITION_NAMES)) covered(`${name} minus 12 Prozent`);
    covered(
      'Positionstest, 8 Minuten. Gleichmäßig treten, auf flacher Strecke. Zur Halbzeit umdrehen. Zuerst Unterlenker.',
    );
  });
});
