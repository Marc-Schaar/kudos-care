import { CUE_TEXT } from '../nav/nav-models';

/**
 * Alles, was die App ansagen kann, in Stücken. Daraus erzeugt `tools/voice/build.mjs` mit Piper
 * die Aufnahmen; `voice-pack.ts` setzt eine Ansage aus den längsten passenden Stücken zusammen.
 * Neue oder geänderte Ansagen hier eintragen und das Paket neu bauen, sonst spricht für sie die
 * Systemstimme.
 */
export interface VoicePhrase {
  /** Wortlaut wie in der Ansage */
  text: string;
  /** Was Piper vorliest: Zahlen ausgeschrieben, Komma am Ende heißt „geht weiter“ */
  spoken: string;
}

// prettier-ignore
const ONES = [
  'null', 'ein', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn',
  'elf', 'zwölf', 'dreizehn', 'vierzehn', 'fünfzehn', 'sechzehn', 'siebzehn', 'achtzehn',
  'neunzehn',
];
// prettier-ignore
const TENS = [
  '', '', 'zwanzig', 'dreißig', 'vierzig', 'fünfzig', 'sechzig', 'siebzig', 'achtzig', 'neunzig',
];

/** Zahl in Worten, vor einem Nomen („ein Watt“, „hundertein Watt“). */
export function numberWords(n: number): string {
  if (n >= 1000)
    return `${ONES[Math.floor(n / 1000)]}tausend${n % 1000 ? numberWords(n % 1000) : ''}`;
  if (n >= 100) {
    const hundreds = Math.floor(n / 100);
    return `${hundreds > 1 ? ONES[hundreds] : ''}hundert${n % 100 ? numberWords(n % 100) : ''}`;
  }
  if (n < 20) return ONES[n];
  return `${n % 10 ? `${ONES[n % 10]}und` : ''}${TENS[Math.floor(n / 10)]}`;
}

/** Alleinstehend: „Runde eins“ statt „Runde ein“. */
const count = (n: number): string => (n % 100 === 1 ? `${numberWords(n)}s` : numberWords(n));

const range = (from: number, to: number, step = 1): number[] =>
  Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);

const SENTENCES = [
  'Aufnahme gestartet',
  'Weiter',
  'Auto-Pause',
  'So klingen die Ansagen',
  'Training beendet',
  'Training abgeschlossen',
  'Leistung zu niedrig',
  'Leistung zu hoch',
  'Route verlassen',
  'Wieder auf der Route',
  'Route neu berechnet',
  'Route berechnet',
  'Route geladen',
  'Ziel erreicht',
  'Gleichmäßig treten, auf flacher Strecke',
  'Zur Halbzeit umdrehen',
  'Halbzeit, jetzt umdrehen',
  'Positionstest fertig',
  'Auswertung nach dem Speichern',
  'Positionstest beendet',
  'frei fahren',
];

/** Schrittnamen aus `workout-parsers.ts` und der Demo. */
const STEPS = [
  'Locker',
  'Grundlage',
  'Tempo',
  'Schwelle',
  'Sprint',
  'Rampe',
  'Maximal',
  'Freie Fahrt',
  'Einfahren',
  'Ausfahren',
];

/** Wie `POSITION_NAMES` in `positions.ts`; eigene Namen spricht die Systemstimme. */
const POSITIONS = ['Bremsgriffe', 'Unterlenker', 'Oberlenker', 'Aufleger'];

const ORDINALS = ['erste', 'zweite', 'dritte', 'vierte', 'fünfte', 'sechste', 'siebte', 'achte'];

const lowerFirst = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);

export function voicePhrases(): VoicePhrase[] {
  const phrases: VoicePhrase[] = [];
  const end = (text: string, spoken = text): void =>
    void phrases.push({ text, spoken: `${spoken}.` });
  const on = (text: string, spoken = text): void =>
    void phrases.push({ text, spoken: `${spoken},` });

  SENTENCES.forEach((s) => end(s));
  STEPS.forEach((s) => on(s));
  // So herum verständlich: „Pausiert“ und „Vau O zwei“ nuschelt die Stimme.
  end('Pausiert', 'Pause');
  on('VO2max', 'V O 2 max');

  const turns = Object.entries(CUE_TEXT)
    .filter(([kind]) => kind !== 'arrive')
    .map(([, text]) => ({ text: lowerFirst(text), spoken: lowerFirst(text) }));
  ORDINALS.forEach((ordinal, i) =>
    turns.push({
      text: `im Kreisverkehr die ${i + 1}. Ausfahrt nehmen`,
      spoken: `im Kreisverkehr die ${ordinal} Ausfahrt nehmen`,
    }),
  );
  for (const turn of turns) {
    end(turn.text, turn.spoken);
    end(`Jetzt ${turn.text}`, `Jetzt ${turn.spoken}`);
  }
  // Angekündigt wird höchstens 400 m vorher (`route-guide.ts`).
  for (const m of range(50, 400, 50)) {
    on(`In ${m} Metern`, `In ${numberWords(m)} Metern`);
    end(`Ziel in ${m} Metern`, `Ziel in ${numberWords(m)} Metern`);
  }

  on('Positionstest');
  for (const name of POSITIONS) {
    on(name);
    end(`Jetzt ${name}`);
    end(`Zuerst ${name}`);
  }
  for (const n of range(0, 30)) {
    end(`minus ${n} Prozent`, `minus ${numberWords(n)} Prozent`);
    end(`plus ${n} Prozent`, `plus ${numberWords(n)} Prozent`);
  }

  for (const n of range(1, 100)) end(`Runde ${n}`, `Runde ${count(n)}`);
  on('Letzte Runde');
  on('1 Stunde', 'eine Stunde');
  for (const n of range(2, 9)) on(`${n} Stunden`, `${numberWords(n)} Stunden`);
  on('1 Minute', 'eine Minute');
  on('1 Sekunde', 'eine Sekunde');
  for (const n of range(2, 59)) {
    on(`${n} Minuten`, `${numberWords(n)} Minuten`);
    on(`${n} Sekunden`, `${numberWords(n)} Sekunden`);
  }
  for (const n of range(1, 40)) {
    on(`Belastung ${n}`, `Belastung ${count(n)}`);
    on(`Erholung ${n}`, `Erholung ${count(n)}`);
    on(`von ${n}`, `von ${count(n)}`);
  }

  // Bis 500 W jedes Watt (Rundenschnitt), darüber Fünferschritte (Sprintvorgaben).
  for (const n of [...range(0, 500), ...range(505, 1000, 5)])
    end(`${n} Watt`, `${numberWords(n)} Watt`);
  // Rampen sagt die App auf 5 W gerundet an.
  for (const n of range(0, 1000, 5)) on(`von ${n} auf`, `von ${numberWords(n)} auf`);
  return phrases;
}
