// Übersetzungen pflegen. Aufruf über `npm run i18n` (siehe README.md in diesem Ordner).
//
// Die Texte stehen auf Deutsch im Code (`i18n`-Attribute, `$localize`). Angular gibt jedem eine
// Nummer, die sich mit dem Text ändert. Gepflegt wird `texts.json`: der deutsche Text mit beiden
// Übersetzungen, lesbar statt über Nummern. Daraus entstehen `src/locale/en.json` und `it.json`.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '../..');
const TEXTS = join(HERE, 'texts.json');
const LANGUAGES = ['en', 'it'];
const check = process.argv.includes('--check');

/** Lässt Angular alle Texte aus dem Code sammeln, samt Fundstellen. */
function extract() {
  const dir = mkdtempSync(join(ROOT, '.i18n-'));
  try {
    const args = ['ng', 'extract-i18n', '--format=arb', '--out-file=texts.arb'];
    execFileSync('npx', [...args, `--output-path=${relative(ROOT, dir)}`], {
      cwd: ROOT,
      stdio: ['ignore', 'ignore', 'inherit'],
    });
    return JSON.parse(readFileSync(join(dir, 'texts.arb'), 'utf8'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** `{$START_TAG_SPAN}{$INTERPOLATION_1}{$CLOSE_TAG_SPAN}` wird `<span>{1}</span>`, und zurück. */
export function readable(raw) {
  const back = new Map();
  const text = raw.replace(/\{\$([A-Za-z0-9_]+)\}/g, (whole, name) => {
    const token = short(name);
    back.set(token, whole);
    return token;
  });
  return { text: text.replace(/\s+/g, ' ').trim(), back };
}

function short(name) {
  const plain = /^INTERPOLATION(?:_(\d+))?$/.exec(name);
  if (plain) return `{${plain[1] ?? 0}}`;
  const tag = /^(START_|CLOSE_)?(?:TAG_)?([A-Z_]+?)(_\d+)?$/.exec(name);
  if (!tag) return `{${name}}`;
  const nice = { BOLD_TEXT: 'b', ITALIC_TEXT: 'i', EMPHASISED_TEXT: 'em', LINK: 'a' };
  const label = (nice[tag[2]] ?? tag[2].toLowerCase()) + (tag[3] ?? '');
  if (tag[1] === 'CLOSE_') return `</${label}>`;
  return tag[1] === 'START_' ? `<${label}>` : `<${label}/>`;
}

/** Baut die Übersetzung mit Angulars Platzhaltern; wirft, wenn einer fehlt oder zu viel ist. */
function translate(raw, translation) {
  const { back } = readable(raw);
  const used = new Set();
  const body = translation.replace(/\{[A-Za-z0-9_]+\}|<\/?[a-z_0-9]+\/?>/g, (token) => {
    if (!back.has(token)) throw new Error(`unbekannter Platzhalter ${token}`);
    used.add(token);
    return back.get(token);
  });
  const missing = [...back.keys()].filter((token) => !used.has(token));
  if (missing.length) throw new Error(`es fehlt ${missing.join(' ')}`);
  return raw.match(/^\s*/)[0] + body + raw.match(/\s*$/)[0];
}

const found = extract();
const known = new Map(JSON.parse(readFileSync(TEXTS, 'utf8')).map((entry) => [entry.de, entry]));
const entries = new Map();
const out = Object.fromEntries(LANGUAGES.map((language) => [language, {}]));
const problems = [];

const ids = Object.keys(found).filter((key) => !key.startsWith('@'));
for (const id of ids) {
  const raw = found[id];
  const note = found[`@${id}`]?.description;
  const de = readable(raw).text + (note ? ` [${note}]` : '');
  const entry = known.get(de) ?? { de, ...Object.fromEntries(LANGUAGES.map((l) => [l, ''])) };
  const at = found[`@${id}`]?.['x-locations']?.[0];
  const where = at ? `${at.file}:${at.start.line}` : '';
  if (!entries.has(de)) entries.set(de, entry);
  for (const language of LANGUAGES) {
    try {
      if (!entry[language]) throw new Error('nicht übersetzt');
      out[language][id] = translate(raw, entry[language]);
    } catch (error) {
      problems.push(`${language} ${where}: ${error.message}\n    ${de}`);
    }
  }
}

const json = (value) => `${JSON.stringify(value, null, 1)}\n`;
const files = [
  [TEXTS, json([...entries.values()])],
  ...LANGUAGES.map((language) => [join(ROOT, `src/locale/${language}.json`), json(out[language])]),
];
for (const [file, content] of files) {
  if (!check) writeFileSync(file, content);
  else if (readFileSync(file, 'utf8') !== content)
    problems.push(`veraltet: ${relative(ROOT, file)}`);
}

console.log(`${entries.size} Texte, ${problems.length} offen`);
if (problems.length) {
  console.error(problems.slice(0, 200).join('\n'));
  process.exit(1);
}
