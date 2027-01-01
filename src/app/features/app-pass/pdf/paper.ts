import { jsPDF } from 'jspdf';

import { WarnStatus } from '../../app-maintenance/models/maintenance.models';

/** A4 hochkant, alles in Millimetern. */
export const PAGE = { width: 210, height: 297 };
export const MARGIN = { side: 18, top: 20, bottom: 20 };
export const RIGHT = PAGE.width - MARGIN.side;
export const INNER = PAGE.width - 2 * MARGIN.side;

export const INK = '#15181c';
export const QUIET = '#5b626b';
export const PAST = '#9aa0a7';
export const HAIR = '#c9cdd1';
/** Dieselbe Ampel wie im hellen Modus: Form und Farbe, damit auch ein Schwarzweißdruck sie zeigt. */
const SIGNAL: Record<WarnStatus, string> = {
  ok: '#2f7d32',
  warn: '#a85b00',
  critical: '#c0183a',
  unknown: QUIET,
};

/** `display` für Überschriften, `strong` und `text` für Sätze. */
export type Face = 'display' | 'strong' | 'text';
const FONT_FILES: Record<Face, string> = {
  display: 'fonts/BarlowCondensed-700.ttf',
  strong: 'fonts/Barlow-500.ttf',
  text: 'fonts/Barlow-400.ttf',
};

const MM_PER_PT = 25.4 / 72;
const LINE = 1.32;

export interface TextStyle {
  face?: Face;
  /** Schriftgrad in Punkt. */
  size?: number;
  color?: string;
  align?: 'left' | 'center' | 'right';
  /** Grad gegen den Uhrzeigersinn. */
  angle?: number;
}

/** Was die eingebetteten Schriften nicht kennen, stünde als leeres Kästchen da. */
export const printable = (text: string): string =>
  text
    .normalize('NFC')
    .replace(/[\u2000-\u200a\u202f]/g, '\u00a0')
    .replace(/[^\u0020-\u007e\u00a0-\u017f\u2013\u2014\u2018-\u201e\u2022\u2026\u20ac\u2212]/gu, '')
    .trim();

async function fontData(path: string): Promise<string> {
  const answer = await fetch(new URL(path, document.baseURI));
  if (!answer.ok) throw new Error(`Schrift fehlt: ${path}`);
  const bytes = new Uint8Array(await answer.arrayBuffer());
  let raw = '';
  for (let i = 0; i < bytes.length; i += 8192) {
    raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return btoa(raw);
}

/** Ein Blatt Papier: setzt Text mit unseren Schriften und merkt sich, wie weit es beschrieben ist. */
export class Paper {
  /** Oberkante der nächsten Zeile. */
  y = MARGIN.top;

  private constructor(readonly doc: jsPDF) {}

  static async create(): Promise<Paper> {
    const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
    const faces = Object.entries(FONT_FILES);
    const files = await Promise.all(faces.map(([, path]) => fontData(path)));
    faces.forEach(([face], i) => {
      doc.addFileToVFS(`${face}.ttf`, files[i]);
      doc.addFont(`${face}.ttf`, face, 'normal');
    });
    return new Paper(doc);
  }

  /** Noch so viel Platz auf dieser Seite? Sonst die nächste. */
  ensure(height: number): boolean {
    if (this.y + height <= PAGE.height - MARGIN.bottom) return false;
    this.doc.addPage();
    this.y = MARGIN.top;
    return true;
  }

  private use({ face = 'text', size = 9.5, color = INK }: TextStyle): void {
    this.doc.setFont(face, 'normal');
    this.doc.setFontSize(size);
    this.doc.setTextColor(color);
  }

  width(text: string, style: TextStyle = {}): number {
    this.use(style);
    return this.doc.getTextWidth(printable(text));
  }

  lines(text: string, width: number, style: TextStyle = {}): string[] {
    this.use(style);
    return this.doc.splitTextToSize(printable(text), width) as string[];
  }

  /** Eine Zeile, `y` ist ihre Grundlinie. */
  put(text: string, x: number, y: number, style: TextStyle = {}): void {
    this.use(style);
    this.doc.text(printable(text), x, y, { align: style.align ?? 'left', angle: style.angle });
  }

  /** Ein Absatz ab Oberkante `y`. Gibt zurück, wo er endet. */
  block(text: string, x: number, y: number, width: number, style: TextStyle = {}): number {
    const step = (style.size ?? 9.5) * MM_PER_PT * (style.face === 'display' ? 1.02 : LINE);
    const ascent = (style.size ?? 9.5) * MM_PER_PT * 0.92;
    const lines = this.lines(text, width, style);
    lines.forEach((line, i) => this.put(line, x, y + ascent + i * step, style));
    return y + lines.length * step;
  }

  /** So kurz, dass es in die Breite passt. */
  clip(text: string, width: number, style: TextStyle = {}): string {
    let shown = printable(text);
    if (this.width(shown, style) <= width) return shown;
    while (shown.length > 1 && this.width(`${shown}…`, style) > width) shown = shown.slice(0, -1);
    return `${shown.trimEnd()}…`;
  }

  line(x1: number, y1: number, x2: number, y2: number, weight = 0.2, color = INK): void {
    this.doc.setDrawColor(color);
    this.doc.setLineWidth(weight);
    this.doc.line(x1, y1, x2, y2);
  }

  /** Nummer im Kreis, wie an einer technischen Zeichnung. `y` ist die Mitte. */
  number(value: number, x: number, y: number): void {
    this.doc.setDrawColor(INK);
    this.doc.setFillColor('#ffffff');
    this.doc.setLineWidth(0.3);
    this.doc.circle(x, y, 2.5, 'FD');
    this.put(String(value), x, y + 1.15, { face: 'display', size: 9, align: 'center' });
  }

  /** Kreis, Dreieck, Raute, Ring. `y` ist die Mitte. */
  signal(status: WarnStatus, x: number, y: number, r = 1.1): void {
    const { doc } = this;
    doc.setFillColor(SIGNAL[status]);
    doc.setDrawColor(SIGNAL[status]);
    doc.setLineWidth(0.35);
    if (status === 'ok') doc.circle(x, y, r, 'F');
    else if (status === 'warn')
      doc.triangle(x, y - r * 1.1, x - r * 1.2, y + r, x + r * 1.2, y + r, 'F');
    else if (status === 'critical') {
      doc.triangle(x, y - r * 1.3, x - r * 1.3, y, x + r * 1.3, y, 'F');
      doc.triangle(x, y + r * 1.3, x - r * 1.3, y, x + r * 1.3, y, 'F');
    } else doc.circle(x, y, r * 0.85, 'S');
  }

  static signalColor = (status: WarnStatus): string => SIGNAL[status];
}
