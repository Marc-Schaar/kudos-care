/**
 * Fahrtprofile: Pendeln, Training, Ausfahrt, … Ein Tipp auf der Speichern-Seite setzt
 * Titel, Strava-Tags und eine Beschreibung, die mit der Fahrt zu Strava geht.
 *
 * Bewusst reine Funktionen ohne Angular: Titel und Text hängen nur an Profil, Startzeit
 * und Kennzahlen, so lassen sie sich ohne Seite testen. Der Spruch wird aus der Startzeit
 * gewählt statt zufällig, damit dieselbe Fahrt beim erneuten Öffnen denselben Text zeigt.
 */

export type RideProfileKey = 'commute' | 'training' | 'endurance' | 'recovery' | 'indoor' | 'race';

/** Die Strava-Tags, die ein Profil setzt. Fehlende bleiben aus. */
export interface ProfileTags {
  commute: boolean;
  trainer: boolean;
  hideFromHome: boolean;
}

export interface RideProfile {
  key: RideProfileKey;
  label: string;
  emoji: string;
  tags: ProfileTags;
  /** Titel aus Startzeit; `daypart` ist „Morgen“, „Abend“, … */
  title: (start: Date) => string;
  lines: readonly string[];
}

/** Was die Beschreibung braucht, ein Ausschnitt aus `RideStats`. */
export interface ProfileStats {
  startedAt: number | null;
  movingMs: number;
  distanceM: number;
  ascentM: number;
  pwrSum: number;
  pwrN: number;
}

const NO_TAGS: ProfileTags = { commute: false, trainer: false, hideFromHome: false };

const WEEKDAYS = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

/** „Morgen“, „Mittag“, … wie `defaultRideName()`, nur als Wort für „am …“. */
export function daypart(start: Date): string {
  const h = start.getHours();
  if (h >= 5 && h < 11) return 'Morgen';
  if (h >= 11 && h < 14) return 'Mittag';
  if (h >= 14 && h < 18) return 'Nachmittag';
  if (h >= 18 && h < 22) return 'Abend';
  return 'späten Abend';
}

export const RIDE_PROFILES: readonly RideProfile[] = [
  {
    key: 'commute',
    label: 'Pendeln',
    emoji: '🚲',
    tags: { ...NO_TAGS, commute: true },
    title: (start) => (start.getHours() < 12 ? 'Weg zur Arbeit' : 'Heimweg'),
    lines: [
      'Stau? Kenn ich nur aus dem Radio.',
      'Pünktlich wie die Bahn. Also pünktlicher.',
      'CO₂ gespart, Kaffee verdient.',
      'Parkplatzsuche: 0 Minuten.',
      'Der schnellste Weg ins Büro hat zwei Räder.',
    ],
  },
  {
    key: 'training',
    label: 'Training',
    emoji: '🔥',
    tags: NO_TAGS,
    title: (start) => `Training am ${daypart(start)}`,
    lines: [
      'Die Beine haben protestiert und wurden überstimmt.',
      'Intervalle erledigt, Sofa verdient.',
      'Heute investiert, morgen schneller.',
      'Schmerz ist nur Schwäche, die den Körper verlässt. Sagt man.',
    ],
  },
  {
    key: 'endurance',
    label: 'Ausfahrt',
    emoji: '🌄',
    tags: NO_TAGS,
    title: (start) => `${WEEKDAYS[start.getDay()]}sausfahrt`,
    lines: [
      'Kilometer gesammelt, Kopf geleert.',
      'Kein Ziel, nur Strecke.',
      'Die besten Gedanken kommen ab Kilometer 40.',
      'Wer bremst, verliert. Wer genießt, gewinnt.',
    ],
  },
  {
    key: 'recovery',
    label: 'Locker',
    emoji: '☕',
    tags: NO_TAGS,
    title: () => 'Lockere Runde',
    lines: [
      'Locker bleiben ist auch Training.',
      'Puls im Keller, Laune auf dem Dach.',
      'Heute nur zum Bäcker. Mit Umweg.',
    ],
  },
  {
    key: 'indoor',
    label: 'Rolle',
    emoji: '🏠',
    tags: { ...NO_TAGS, trainer: true },
    title: (start) => `Rolle am ${daypart(start)}`,
    lines: [
      'Kein Wind, kein Regen, nur Schweiß.',
      'Viele Kilometer, null Meter vom Fleck.',
      'Ventilator auf Stufe drei.',
    ],
  },
  {
    key: 'race',
    label: 'Rennen',
    emoji: '🏁',
    tags: NO_TAGS,
    title: () => 'Rennen',
    lines: [
      'Startnummer ab, Grinsen bleibt.',
      'Alles gegeben. Wirklich alles.',
      'Am Ende zählt, wer gefahren ist.',
    ],
  },
];

export function rideProfile(key: RideProfileKey | null | undefined): RideProfile | null {
  return RIDE_PROFILES.find((p) => p.key === key) ?? null;
}

/** Titel für das Profil; ohne Startzeit gilt jetzt. */
export function profileTitle(profile: RideProfile, startedAt: number | null): string {
  return profile.title(new Date(startedAt ?? Date.now()));
}

const de = (value: number, digits: number) =>
  value.toLocaleString('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits });

function duration(ms: number): string {
  const total = Math.round(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(h ? 2 : 1, '0');
  return h ? `${h}:${mm}:${String(s).padStart(2, '0')}` : `${mm}:${String(s).padStart(2, '0')}`;
}

/**
 * Die Beschreibung für Strava: eine Zeile Zahlen, ein Spruch, die Herkunft.
 *
 * Nur Zahlen, die die Aufzeichnung wirklich hat: ohne Strecke keine km, ohne Leistungsmesser
 * keine Watt, unter 10 hm keine Höhenmeter. Der Spruch hängt an der Startzeit, damit
 * er sich nicht bei jedem Öffnen ändert.
 */
export function profileDescription(profile: RideProfile, stats: ProfileStats): string {
  const facts: string[] = [];
  const km = stats.distanceM / 1000;
  if (km >= 0.1) facts.push(`${de(km, 1)} km`);
  if (stats.movingMs >= 60_000) facts.push(duration(stats.movingMs));
  if (km >= 0.1 && stats.movingMs >= 60_000) {
    facts.push(`Ø ${de(km / (stats.movingMs / 3_600_000), 1)} km/h`);
  }
  if (stats.ascentM >= 10) facts.push(`↑ ${de(stats.ascentM, 0)} hm`);
  if (stats.pwrN > 0) facts.push(`Ø ${Math.round(stats.pwrSum / stats.pwrN)} W`);

  const seed = Math.floor((stats.startedAt ?? 0) / 60_000);
  const line = profile.lines[seed % profile.lines.length];

  const head = [`${profile.emoji} ${profile.label}`, ...facts].join(' · ');
  return [head, line, 'Verschleiß im Blick mit Kudos Care'].join('\n');
}
