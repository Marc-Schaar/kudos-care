# Stimme der Ansagen

Erzeugt `public/voice/thorsten-<Nr>.bin`, das Sprachpaket des Radcomputers. Nötig, wenn sich
`src/app/features/app-radcomputer/core/voice-phrases.ts` ändert.

1. Außerhalb des Projekts eine Python-Umgebung (3.12) anlegen: `pip install piper-tts`.
   `ffmpeg` muss im Pfad liegen.
2. Stimme laden, `.onnx` und `.onnx.json`:
   <https://huggingface.co/rhasspy/piper-voices/tree/main/de/de_DE/thorsten/medium>
3. Bauen (dauert mehrere Minuten):
   `node tools/voice/build.mjs <python> <de_DE-thorsten-medium.onnx> public/voice/thorsten-<Nr>.bin`
4. Nummer hochzählen, `VOICE_FILE` in `voice-pack.ts` anpassen, alte Datei löschen.

**Lizenz:** „medium“ ist CC0 und baut auf einer CC0-Stimme auf. „high“ nicht nehmen: Sie baut auf
der Stimme „lessac“ auf, deren Daten eine eigene Lizenz mit Auflagen haben. Piper selbst (GPL) ist
nur Werkzeug und wird nicht mit ausgeliefert.
