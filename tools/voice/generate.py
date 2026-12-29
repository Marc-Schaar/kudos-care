"""Spricht die Phrasen mit Piper und packt sie als MP3 in eine Datei (Format: voice-pack.ts)."""

import json
import os
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

WORKERS = max(1, (os.cpu_count() or 2) // 2)
HEAD_S, TAIL_S = 0.02, 0.05
_voice = None


def _load(model: str) -> None:
    global _voice
    import onnxruntime
    from piper_tts import PiperVoice

    _voice = PiperVoice.load(model)
    # Ein Kern je Prozess: sonst nimmt sich jeder alle, und der Bau dauert ein Vielfaches.
    options = onnxruntime.SessionOptions()
    options.intra_op_num_threads = 1
    _voice.session = onnxruntime.InferenceSession(
        model, options, providers=["CPUExecutionProvider"]
    )


def _speak(item: tuple[str, str]) -> tuple[str, bytes]:
    key, spoken = item
    chunks = list(_voice.synthesize(spoken))
    rate = chunks[0].sample_rate
    audio = np.concatenate([c.audio_float_array for c in chunks])
    # Stille an den Rändern weg, sonst stockt die zusammengesetzte Ansage.
    loud = np.flatnonzero(np.abs(audio) > 0.01)
    start = max(0, loud[0] - int(HEAD_S * rate))
    audio = audio[start : loud[-1] + int(TAIL_S * rate)]
    pcm = (np.clip(audio, -1, 1) * 32767).astype("<i2").tobytes()
    command = ["ffmpeg", "-v", "error", "-f", "s16le", "-ar", str(rate), "-ac", "1"]
    command += ["-i", "-", "-b:a", "24k", "-f", "mp3", "-"]
    return key, subprocess.run(command, input=pcm, capture_output=True, check=True).stdout


def main() -> None:
    phrases_file, model, out = sys.argv[1:]
    phrases = json.loads(Path(phrases_file).read_text(encoding="utf-8"))
    index, clips = {}, bytearray()
    with ProcessPoolExecutor(WORKERS, initializer=_load, initargs=(model,)) as pool:
        for key, mp3 in pool.map(_speak, phrases.items(), chunksize=16):
            index[key] = [len(clips), len(mp3)]
            clips += mp3
    head = json.dumps(index, ensure_ascii=False, separators=(",", ":")).encode()
    Path(out).parent.mkdir(parents=True, exist_ok=True)
    Path(out).write_bytes(len(head).to_bytes(4, "little") + head + clips)
    print(f"{len(index)} Stücke, {len(clips) / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
