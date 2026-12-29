// Baut das Sprachpaket der Ansagen neu. Aufruf und Einrichtung: siehe README.md daneben.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const [python, model, out] = process.argv.slice(2);
if (!python || !model || !out) {
  console.error('node tools/voice/build.mjs <python> <stimme.onnx> <ziel.bin>');
  process.exit(1);
}
const here = dirname(fileURLToPath(import.meta.url));
const core = join(here, '../../src/app/features/app-radcomputer/core');
const work = mkdtempSync(join(tmpdir(), 'kudos-voice-'));

// Die Wortliste steht in TypeScript, damit App, Tests und Generator dieselbe benutzen.
await build({
  stdin: {
    contents: `export * from './voice-phrases'; export { voiceKey } from './voice-pack';`,
    resolveDir: core,
  },
  bundle: true,
  format: 'esm',
  platform: 'node',
  outfile: join(work, 'phrases.mjs'),
});
const { voicePhrases, voiceKey } = await import(pathToFileURL(join(work, 'phrases.mjs')).href);
const phrases = Object.fromEntries(voicePhrases().map((p) => [voiceKey(p.text), p.spoken]));
writeFileSync(join(work, 'phrases.json'), JSON.stringify(phrases));
execFileSync(
  python,
  [join(here, 'generate.py'), join(work, 'phrases.json'), resolve(model), resolve(out)],
  { stdio: 'inherit' },
);
