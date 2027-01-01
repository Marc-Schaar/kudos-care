import { encode } from 'uqr';

import { formatDay } from '../../../core/i18n/day-pipe';
import { LANGUAGE } from '../../../core/i18n/language';
import { measure } from '../../../shared/units/units';
import { bikeHalves } from '../../app-maintenance/components/bike-art/bike-halves';
import { PassCare, PassPart, PassSheet } from '../models/pass.models';
import {
  buildMonths,
  careStateText,
  careText,
  checkText,
  mileage,
  passVerdict,
  predecessors,
  stateText,
  trustNotes,
} from '../utils/pass-text';
import {
  buildTimeline,
  NumberedPlace,
  numberPlaces,
  shortCare,
  Thread,
  Timeline,
} from '../utils/timeline';
import { HAIR, INK, INNER, MARGIN, PAGE, PAST, Paper, printable, QUIET, RIGHT } from './paper';

const LEFT = MARGIN.side;
/** Blattrand der ersten Seite, wie bei einer Zeichnung. Das Schriftfeld sitzt in seiner Ecke. */
const FRAME = 10;
const PLATE = { width: 86, row: 9.5 };

/**
 * Der Rad-Pass als Datei zum Drucken: vorn das Zeichnungsblatt mit dem Rad auf seiner Geschichte,
 * danach Stückliste, Verlauf und woher die Angaben kommen. Alles ist Schrift und Linie, kein Foto der
 * Seite, und entsteht im Browser. `link` ist die öffentliche Adresse, ohne den Schlüssel hinter `#`.
 */
export async function passPdf(sheet: PassSheet, link = ''): Promise<File> {
  const [paper, bike] = await Promise.all([Paper.create(), bikeImage(sheet)]);
  const title = printable(sheet.title) || sheet.bike_type_display;
  const places = numberPlaces(sheet);
  paper.doc.setProperties({ title: $localize`Rad-Pass: ${title}:title:`, creator: 'Kudos Care' });
  paper.doc.setLanguage(LANGUAGE);

  front(paper, sheet, title, places, bike, link);
  // Ohne Teile und Verlauf steht schon alles auf dem ersten Blatt.
  if (places.length || sheet.entries.total) {
    paper.doc.addPage();
    paper.y = MARGIN.top;
    partsList(paper, places);
    history(paper, sheet, places);
  }
  trust(paper, sheet);
  footers(paper, title, sheet);

  const name = [$localize`Rad-Pass`, title, sheet.as_of].join('-').replace(/[^\p{L}\p{N}]+/gu, '-');
  return new File([paper.doc.output('blob')], `${name}.pdf`, { type: 'application/pdf' });
}

/** Beide Hälften des Rads auf Weiß: so bleibt die Datei klein. Ohne Bild geht es auch. */
async function bikeImage(sheet: PassSheet): Promise<HTMLCanvasElement | null> {
  try {
    const halves = await Promise.all(
      bikeHalves(sheet.bike_type, sheet.brakes).map(async (src) => {
        const image = new Image();
        image.src = src;
        await image.decode();
        return image;
      }),
    );
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 600;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, 1200, 600);
    for (const half of halves) ctx.drawImage(half, 0, 0, 1200, 600);
    return canvas;
  } catch {
    return null;
  }
}

// ── Das Zeichnungsblatt ──────────────────────────────────────────────────────

function front(
  paper: Paper,
  sheet: PassSheet,
  title: string,
  places: NumberedPlace[],
  bike: HTMLCanvasElement | null,
  link: string,
): void {
  const { doc } = paper;
  let y = paper.block(title, LEFT, 17, INNER, {
    face: 'display',
    size: title.length > 34 ? 24 : 34,
  });
  const since = formatDay(sheet.since, 'long');
  y = paper.block(
    $localize`${sheet.bike_type_display}:type:, dokumentiert seit ${since}:since:`,
    LEFT,
    y + 1.5,
    INNER,
    { size: 11, color: QUIET },
  );
  y += 2;
  for (const { status, text } of passVerdict(sheet)) {
    paper.signal(status, LEFT + 1.4, y + 2.1);
    y = paper.block(text, LEFT + 5, y, INNER - 5, { face: 'strong', size: 10 });
  }

  const plate = plateOf(sheet, title);
  const plateTop = PAGE.height - FRAME - plate.height;
  const timeline = buildTimeline(sheet, places);
  const marks = timeline
    ? timeline.lanes.map(({ place, left, width }) => ({ place, center: left + width / 2, width }))
    : places
        .filter((place) => !place.in_cellar)
        .map((place, i, all) => ({ place, center: (i + 0.5) / all.length, width: 1 / all.length }));

  const axis = timeline ? 11 : 0;
  const bikeWidth = timeline ? 104 : 150;
  const bikeLeft = (PAGE.width - bikeWidth) / 2;
  const bikeTop = y + 3;
  const scale = bikeWidth / 400;
  if (bike) doc.addImage(bike, 'JPEG', bikeLeft, bikeTop, bikeWidth, bikeWidth / 2);

  const km = mileage(sheet);
  const ground = bikeTop + bikeWidth / 2 + 2;
  const floor = ground + (km ? 8 : 0);
  const fan = floor + 9;
  const laneX = (share: number) => LEFT + axis + share * (INNER - axis);

  for (const { place, center } of marks) {
    if (!place.anchor) continue;
    const x = bikeLeft + place.anchor.x * scale;
    const top = bikeTop + place.anchor.y * scale;
    paper.line(x, top, x, floor, 0.15, QUIET);
    paper.line(x, floor, laneX(center), fan, 0.15, QUIET);
    doc.setFillColor(INK);
    doc.circle(x, top, 0.6, 'F');
  }
  if (km) {
    paper.line(bikeLeft, ground, bikeLeft + bikeWidth, ground, 0.25, PAST);
    paper.line(bikeLeft, ground, bikeLeft + bikeWidth * km.recorded, ground, 0.7);
    if (km.wet) paper.line(bikeLeft, ground, bikeLeft + bikeWidth * km.wet, ground, 0.7, '#2f6fa5');
    for (const x of [bikeLeft, bikeLeft + bikeWidth])
      paper.line(x, ground - 1.3, x, ground + 1.3, 0.3);
    const text = `${km.text}${km.wet ? ',' : ''} ${km.detail}`;
    const width = paper.width(text, { size: 9 }) + 3;
    doc.setFillColor('#ffffff');
    doc.rect(PAGE.width / 2 - width / 2, ground + 1.5, width, 4.4, 'F');
    paper.put(text, PAGE.width / 2, ground + 4.9, { size: 9, align: 'center' });
  }
  for (const { place, center, width } of marks) {
    const x = laneX(center);
    paper.number(place.number, x, fan + 2.5);
    const room = width * (INNER - axis) - 1;
    const name = { size: 7.5, align: 'center' } as const;
    paper
      .lines(place.title || $localize`Weitere Teile`, room, name)
      .slice(0, 2)
      .forEach((line, i) => paper.put(paper.clip(line, room, name), x, fan + 8.3 + i * 3, name));
  }

  if (timeline) {
    const top = fan + 14;
    tape(paper, timeline, top, plateTop - 14 - top, laneX);
    legend(paper, sheet, plateTop - 8);
  }

  doc.setDrawColor(INK);
  doc.setLineWidth(0.5);
  doc.rect(FRAME, FRAME, PAGE.width - 2 * FRAME, PAGE.height - 2 * FRAME);
  drawPlate(paper, plate, plateTop);
  if (link) invitation(paper, link, plateTop);
  paper.y = fan;
}

/** Nach unten ist früher, wie auf der Seite. */
function tape(
  paper: Paper,
  timeline: Timeline,
  top: number,
  height: number,
  laneX: (share: number) => number,
): void {
  const { doc } = paper;
  const at = (share: number) => top + share * height;
  for (const tick of timeline.ticks) paper.line(LEFT, at(tick), LEFT + 1.5, at(tick), 0.15, PAST);
  for (const { at: share, label } of timeline.years) {
    paper.line(LEFT, at(share), RIGHT, at(share), 0.15, PAST);
    paper.put(label, LEFT, at(share) - 1, { face: 'display', size: 9 });
  }
  paper.line(LEFT, top, RIGHT, top, 0.5);
  paper.line(LEFT, at(1), RIGHT, at(1), 0.2, PAST);

  const room = laneX(1) - laneX(0);
  const pitch = Math.min(
    7,
    ...timeline.lanes.map((lane) => (lane.width * room) / (lane.threads.length + 1)),
  );
  for (const lane of timeline.lanes) {
    const first = laneX(lane.left + lane.width / 2) - ((lane.threads.length - 1) * pitch) / 2;
    lane.threads.forEach((thread, i) => drawThread(paper, thread, first + i * pitch, pitch, at));
  }
  doc.setLineWidth(0.2);
}

function drawThread(
  paper: Paper,
  thread: Thread,
  x: number,
  pitch: number,
  at: (share: number) => number,
): void {
  const { doc } = paper;
  const width = Math.min(3.6, pitch * 0.66);
  if (thread.kind === 'care') paper.line(x, at(0), x, at(1), 0.1, HAIR);
  for (const bar of thread.bars) {
    const [from, to] = [at(bar.top), at(bar.top + bar.height)];
    if (thread.kind === 'quiet') {
      paper.line(x, from, x, to, 0.3);
      continue;
    }
    doc.setFillColor(bar.end ? PAST : INK);
    doc.rect(x - width / 2, from, width, Math.max(0.3, to - from - 0.5), 'F');
    const km = bar.km !== null && bar.km >= 1 ? measure(bar.km, 'distance') : '';
    const style = { size: 6.5, color: bar.end ? INK : '#ffffff', angle: 270 };
    const label = [[bar.product || bar.name, km].filter(Boolean).join(', '), km].find(
      (text) => text && paper.width(text, style) + 7 < to - from && width >= 2.6,
    );
    const cut = thread.marks.some(
      (mark) => label && at(mark.at) > from && at(mark.at) < from + 6 + paper.width(label, style),
    );
    if (label && !cut) paper.put(label, x - 0.75, from + 4.5, style);
  }
  for (const mark of thread.marks) {
    const reach = thread.kind === 'care' ? 1.1 : width / 2 + 0.8;
    if (thread.kind === 'part')
      paper.line(x - reach, at(mark.at), x + reach, at(mark.at), 1, '#ffffff');
    if (mark.late) doc.setLineDashPattern([0.5, 0.4], 0);
    paper.line(x - reach, at(mark.at), x + reach, at(mark.at), 0.4);
    doc.setLineDashPattern([], 0);
  }
  if (thread.status === 'warn' || thread.status === 'critical') {
    paper.signal(thread.status, x, at(0) - 2);
  }
}

function legend(paper: Paper, sheet: PassSheet, y: number): void {
  const { doc } = paper;
  const style = { size: 7.5, color: QUIET };
  let x = LEFT;
  const entry = (text: string, sample: (x: number) => void) => {
    sample(x);
    paper.put(text, x + 4, y + 1, style);
    x += 4 + paper.width(text, style) + 5;
  };
  const box = (color: string) => (at: number) => {
    doc.setFillColor(color);
    doc.rect(at, y - 1.6, 2.2, 3.2, 'F');
  };
  entry($localize`jetzt am Rad`, box(INK));
  entry($localize`war vorher dran`, box(PAST));
  entry($localize`gepflegt`, (at) => paper.line(at, y, at + 2.4, y, 0.4));
  entry($localize`geprüft`, (at) => {
    box(INK)(at + 0.4);
    paper.line(at - 0.3, y, at + 3.3, y, 1, '#ffffff');
    paper.line(at - 0.3, y, at + 3.3, y, 0.4);
  });
  if (sheet.entries.on_time < sheet.entries.total) {
    entry($localize`nachgetragen`, (at) => {
      doc.setLineDashPattern([0.5, 0.4], 0);
      paper.line(at, y, at + 2.4, y, 0.4);
      doc.setLineDashPattern([], 0);
    });
  }
}

// ── Das Schriftfeld ──────────────────────────────────────────────────────────

interface Plate {
  title: string;
  fields: [string, string][];
  height: number;
}

function plateOf(sheet: PassSheet, title: string): Plate {
  const fields: [string, string][] = [
    [$localize`Art`, sheet.bike_type_display],
    [
      $localize`Rahmennummer`,
      sheet.frame_number_end
        ? $localize`endet auf ${sheet.frame_number_end}:number:`
        : $localize`nicht eingetragen`,
    ],
  ];
  if (sheet.declared_km)
    fields.push([$localize`Laut Besitzer`, measure(sheet.declared_km, 'distance')]);
  if (sheet.recorded) {
    fields.push([$localize`Aufgezeichnet`, measure(sheet.recorded.km, 'distance')]);
    if (sheet.recorded.wet_km !== null) {
      fields.push([$localize`Davon bei Nässe`, measure(sheet.recorded.wet_km, 'distance')]);
    }
  }
  fields.push([$localize`Geführt seit`, formatDay(sheet.kept_since, 'medium')]);
  const days = sheet.handovers.slice(-4).map((day) => formatDay(day, 'medium'));
  for (const day of days) fields.push([$localize`:Schriftfeld|Schriftfeld:Übergeben`, day]);
  fields.push([$localize`Stand vom`, formatDay(sheet.as_of, 'medium')]);
  return { title, fields, height: (Math.ceil(fields.length / 2) + 2) * PLATE.row };
}

function drawPlate(paper: Paper, { title, fields, height }: Plate, top: number): void {
  const right = PAGE.width - FRAME;
  const left = right - PLATE.width;
  const half = PLATE.width / 2;
  const { row } = PLATE;
  paper.doc.setFillColor('#ffffff');
  paper.doc.rect(left, top, PLATE.width, height, 'F');
  paper.line(left, top, right, top, 0.5);
  paper.line(left, top, left, top + height, 0.5);

  const label = { size: 6.5, color: QUIET };
  const heading = { face: 'display', size: 15 } as const;
  paper.put($localize`Rad`, left + 3, top + 3.2, label);
  paper.put(paper.clip(title, PLATE.width - 6, heading), left + 3, top + 8, heading);
  fields.forEach(([name, value], i) => {
    const wide = i === fields.length - 1 && i % 2 === 0;
    const x = left + (i % 2) * half;
    const y = top + (1 + Math.floor(i / 2)) * row;
    if (i % 2 === 0) paper.line(left, y, right, y, 0.2);
    else paper.line(x, y, x, y + row, 0.2);
    const style = { face: 'strong', size: 9.5 } as const;
    paper.put(name, x + 3, y + 3.3, label);
    paper.put(paper.clip(value, (wide ? PLATE.width : half) - 6, style), x + 3, y + 7.6, style);
  });
  const last = top + height - row;
  paper.line(left, last, right, last, 0.2);
  paper.put('KUDOS CARE', left + 3, last + 6.3, { face: 'display', size: 13 });
}

/** Der Ausdruck altert, die Seite nicht. */
function invitation(paper: Paper, link: string, plateTop: number): void {
  const size = 25;
  const x = LEFT;
  const y = PAGE.height - FRAME - size - 6;
  if (y < plateTop) return;
  const { data, size: cells } = encode(link, { ecc: 'M', border: 0 });
  const cell = size / cells;
  paper.doc.setFillColor('#000000');
  data.forEach((line, row) => {
    for (let from = 0; from < line.length; from++) {
      if (!line[from]) continue;
      let to = from;
      while (line[to]) to++;
      paper.doc.rect(x + from * cell, y + row * cell, (to - from) * cell, cell + 0.01, 'F');
      from = to;
    }
  });
  const width = PAGE.width - FRAME - PLATE.width - x - size - 8;
  const end = paper.block(
    $localize`Den heutigen Stand zeigt die Seite zum Pass.`,
    x + size + 4,
    y,
    width,
    {
      face: 'strong',
      size: 9,
    },
  );
  paper.block($localize`Scannen, ohne App und ohne Konto.`, x + size + 4, end + 1, width, {
    size: 8.5,
    color: QUIET,
  });
}

// ── Die Listen ───────────────────────────────────────────────────────────────

const COLUMN = { name: LEFT, what: LEFT + 50, state: LEFT + 135 };
const FINE = { size: 8.5, color: QUIET } as const;

function section(paper: Paper, text: string, needs: number): void {
  if (paper.y > MARGIN.top) paper.y += 9;
  paper.ensure(needs);
  paper.y = paper.block(text, LEFT, paper.y, INNER, { face: 'display', size: 22 }) + 3;
}

function partsList(paper: Paper, places: NumberedPlace[]): void {
  if (!places.length) return;
  section(paper, $localize`Stückliste`.toLocaleUpperCase(), 40);
  let cellar = false;
  for (const place of places) {
    if (place.in_cellar && !cellar) {
      cellar = true;
      paper.ensure(30);
      paper.y = paper.block($localize`Gehört dazu, liegt im Keller`, LEFT, paper.y + 2, INNER, {
        face: 'display',
        size: 14,
      });
      paper.y += 2;
    }
    placeRows(paper, place);
  }
}

function placeRows(paper: Paper, place: NumberedPlace): void {
  const head = (suffix = '') => {
    paper.line(LEFT, paper.y, RIGHT, paper.y, 0.4);
    paper.number(place.number, LEFT + 2.8, paper.y + 5);
    const style = { face: 'display', size: 13 } as const;
    const title = `${place.title || $localize`Weitere Teile`}${suffix}`;
    paper.put(title, LEFT + 8, paper.y + 6.6, style);
    if (place.label && !suffix) {
      paper.put(place.label, LEFT + 11 + paper.width(title, style), paper.y + 6.5, FINE);
    }
    paper.y += 10;
  };
  const rows = [...place.parts.map(partRow), ...place.care.map(careRow)];
  paper.ensure(10 + (rows[0] ? rowHeight(paper, rows[0]) : 0));
  head();
  for (const row of rows) {
    if (paper.ensure(rowHeight(paper, row))) head(` (${$localize`Fortsetzung`})`);
    drawRow(paper, row);
  }
  paper.y += 4;
}

interface Row {
  name: string;
  /** Die erste Zeile ist das Produkt, der Rest steht klein darunter. */
  product: string;
  fine: string[];
  state: { status: PassCare['status']; text: string } | null;
}

function partRow(part: PassPart): Row {
  const now = part.mounted;
  const fine: string[] = [];
  if (now) {
    const since = now.since ? $localize`seit ${formatDay(now.since, 'medium')}:date:` : '';
    fine.push(
      [since, now.km !== null ? measure(now.km, 'distance') : ''].filter(Boolean).join(', '),
    );
    if (now.last_check) fine.push(checkText(now.last_check));
  } else fine.push($localize`Zurzeit ist keins dran`);
  const before = predecessors(part.segments);
  if (before) fine.push($localize`Davor: ${before}:before:`);
  for (const spare of part.spares) {
    const km = spare.km !== null ? `, ${measure(spare.km, 'distance')}` : '';
    fine.push($localize`Dazu im Keller: ${spare.product || part.name}:product:` + km);
  }
  return {
    name: part.name,
    product: now?.product ?? '',
    fine: fine.filter(Boolean),
    state: now && { status: now.status, text: stateText(now) },
  };
}

const careRow = (care: PassCare): Row => ({
  name: shortCare(care.name),
  product: '',
  fine: [careText(care)],
  state: { status: care.status, text: careStateText(care.status) },
});

const NAME = { face: 'strong', size: 9.5 } as const;
const widths = {
  name: COLUMN.what - COLUMN.name - 3,
  what: COLUMN.state - COLUMN.what - 4,
  state: RIGHT - COLUMN.state - 4,
};

/** Zeichnet die Zeile oder misst sie nur. Beides mit denselben Umbrüchen. */
function rowHeight(paper: Paper, row: Row): number {
  const lines = (text: string, width: number, style: object, step: number) =>
    text ? paper.lines(text, width, style).length * step : 0;
  const what =
    lines(row.product, widths.what, {}, 4.5) +
    row.fine.reduce((sum, text) => sum + lines(text, widths.what, FINE, 4), 0);
  return Math.max(lines(row.name, widths.name, NAME, 4.5), what, 4.5) + 3.4;
}

function drawRow(paper: Paper, row: Row): void {
  const top = paper.y;
  const height = rowHeight(paper, row);
  paper.line(LEFT, top, RIGHT, top, 0.12, HAIR);
  const text = top + 1.5;
  paper.block(row.name, COLUMN.name, text, widths.name, NAME);
  let y = text;
  if (row.product) y = paper.block(row.product, COLUMN.what, y, widths.what);
  for (const line of row.fine) y = paper.block(line, COLUMN.what, y, widths.what, FINE);
  if (row.state) {
    paper.signal(row.state.status, COLUMN.state + 1.2, text + 2.1);
    paper.block(row.state.text, COLUMN.state + 4, text, widths.state, {
      face: 'strong',
      size: 9,
      color: Paper.signalColor(row.state.status),
    });
  }
  paper.y = top + height;
}

function history(paper: Paper, sheet: PassSheet, places: NumberedPlace[]): void {
  const months = buildMonths(sheet);
  if (!months.length) return;
  const numbers = new Map(places.map((place) => [place.key, place.number]));
  section(paper, $localize`Verlauf`.toLocaleUpperCase(), 32);
  const left = COLUMN.what + 7;
  for (const month of months) {
    const label = (suffix = '') => {
      paper.line(LEFT, paper.y, RIGHT, paper.y, 0.12, INK);
      const style = { face: 'display', size: 11 } as const;
      paper.block(month.label + suffix, LEFT, paper.y + 1.4, widths.name, style);
      paper.y += 1.5;
    };
    paper.ensure(11);
    label();
    for (const entry of month.entries) {
      const late = entry.late ? $localize`(nachgetragen)` : '';
      const detail = [entry.detail, late].filter(Boolean).join(' ');
      const indent = paper.width(entry.text) + 2;
      const inline = indent + paper.width(detail, FINE) <= RIGHT - left;
      const height =
        paper.lines(entry.text, RIGHT - left).length * 4.5 +
        (inline || !detail ? 0 : paper.lines(detail, RIGHT - left, FINE).length * 4);
      if (paper.ensure(height + 1)) label(` (${$localize`Fortsetzung`})`);
      const number = entry.place && numbers.get(entry.place);
      if (number) {
        const style = { face: 'display', size: 9.5, color: QUIET } as const;
        paper.put(String(number), COLUMN.what, paper.y + 3.3, style);
      }
      const top = paper.y;
      paper.y = paper.block(entry.text, left, top, RIGHT - left);
      if (detail && inline) paper.put(detail, left + indent, top + 3.1, FINE);
      else if (detail) paper.y = paper.block(detail, left, paper.y, RIGHT - left, FINE);
    }
    paper.y += 2.6;
  }
}

function trust(paper: Paper, sheet: PassSheet): void {
  const notes = trustNotes(sheet);
  section(paper, $localize`Wie sicher ist das?`.toLocaleUpperCase(), 20 + notes.length * 11);
  for (const note of notes) paper.y = paper.block(note, LEFT, paper.y, 140, { size: 10 }) + 2;
}

function footers(paper: Paper, title: string, sheet: PassSheet): void {
  const pages = paper.doc.getNumberOfPages();
  const style = { size: 8, color: QUIET } as const;
  for (let page = 2; page <= pages; page++) {
    paper.doc.setPage(page);
    const y = PAGE.height - 10;
    const day = formatDay(sheet.as_of, 'medium');
    const text = $localize`Rad-Pass: ${title}:title:` + `. ${$localize`Stand vom`} ${day}`;
    paper.put(paper.clip(text, INNER - 25, style), LEFT, y, style);
    paper.put($localize`Seite ${page}:page: von ${pages}:pages:`, RIGHT, y, {
      ...style,
      align: 'right',
    });
  }
}
