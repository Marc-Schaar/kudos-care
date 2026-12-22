import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioFeedback } from './audio-feedback';
import { BellSound } from './models';
import { SettingsStore } from './settings-store';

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
