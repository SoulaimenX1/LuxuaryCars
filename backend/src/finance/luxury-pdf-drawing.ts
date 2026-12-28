import { createHash } from 'node:crypto';
import { esc, sanitizeText, type DecodedImage } from './luxury-pdf-primitives.js';

// ==============================================================
// LUXUAR HOUSE STYLE — shared by every downloadable PDF.
// Engraved serif capitals, tracked micro-labels, hairlines and a
// studio stage for the car. No boxes, pills or bright colours.
// ==============================================================

/** F1 Helvetica · F2 Helvetica-Bold · F3 Times-Roman · F4 Times-Italic */
export type PdfFont = '/F1' | '/F2' | '/F3' | '/F4';
export type Rgb = readonly [number, number, number];
export type Align = 'left' | 'center' | 'right';

export const INK: Rgb = [0.09, 0.086, 0.078];
export const SLATE: Rgb = [0.29, 0.275, 0.25];
export const MUTED: Rgb = [0.455, 0.43, 0.39];
export const GOLD: Rgb = [0.557, 0.42, 0.2];
export const GOLD_LINE: Rgb = [0.757, 0.647, 0.443];
export const HAIRLINE: Rgb = [0.878, 0.855, 0.808];
export const STUDIO: Rgb = [0.965, 0.957, 0.937];
export const STUDIO_FLOOR: Rgb = [0.937, 0.925, 0.898];
export const STUDIO_LETTER: Rgb = [0.906, 0.89, 0.853];
export const GREEN: Rgb = [0.106, 0.318, 0.231];
export const BRONZE: Rgb = [0.6, 0.314, 0.078];
export const CRIMSON: Rgb = [0.55, 0.13, 0.12];

export const PAGE_W = 595;
export const LEFT = 50;
export const RIGHT = 545;
export const WIDTH = RIGHT - LEFT;
const MID = PAGE_W / 2;

// Base-14 AFM widths (1/1000 em) for characters 32..126.
const HELVETICA = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
  1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
  333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
  556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];
const HELVETICA_BOLD = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611,
  975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556,
  333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611,
  611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
];
const TIMES = [
  250, 333, 408, 500, 500, 833, 778, 180, 333, 333, 500, 564, 250, 333, 250, 278,
  500, 500, 500, 500, 500, 500, 500, 500, 500, 500, 278, 278, 564, 564, 564, 444,
  921, 722, 667, 667, 722, 611, 556, 722, 722, 333, 389, 722, 611, 889, 722, 722,
  556, 722, 667, 556, 611, 722, 722, 944, 722, 722, 611, 333, 278, 333, 469, 500,
  333, 444, 500, 444, 500, 444, 333, 500, 500, 278, 278, 500, 278, 778, 500, 500,
  500, 500, 333, 389, 278, 500, 500, 722, 500, 500, 444, 480, 200, 480, 541,
];
const TIMES_ITALIC = [
  250, 333, 420, 500, 500, 833, 778, 214, 333, 333, 500, 675, 250, 333, 250, 278,
  500, 500, 500, 500, 500, 500, 500, 500, 500, 500, 333, 333, 675, 675, 675, 500,
  920, 611, 611, 667, 722, 611, 611, 722, 722, 333, 444, 667, 556, 833, 667, 722,
  611, 722, 611, 500, 556, 722, 611, 833, 611, 556, 556, 389, 278, 389, 422, 500,
  333, 500, 500, 444, 500, 444, 278, 500, 500, 278, 278, 444, 278, 722, 500, 500,
  500, 500, 389, 389, 278, 500, 444, 667, 444, 444, 389, 400, 275, 400, 541,
];
const METRICS: Record<PdfFont, number[]> = {
  '/F1': HELVETICA,
  '/F2': HELVETICA_BOLD,
  '/F3': TIMES,
  '/F4': TIMES_ITALIC,
};

const rgb = (c: Rgb) => c.map((v) => v.toFixed(3)).join(' ');
const n = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(2));

/** Exact text width in points. Accented letters measure like their base letter. */
export function textWidth(text: string, font: PdfFont, size: number, track = 0): number {
  const clean = sanitizeText(text);
  let total = 0;
  for (const ch of clean) {
    const base = ch.normalize('NFKD').charCodeAt(0);
    total += base >= 32 && base <= 126 ? METRICS[font][base - 32] : 500;
  }
  return (total / 1000) * size + track * Math.max(0, clean.length - 1);
}

/** Largest size between min and preferred that fits on one line. */
export function fitSize(
  text: string,
  font: PdfFont,
  preferred: number,
  min: number,
  maxWidth: number,
  track = 0,
): number {
  let size = preferred;
  while (size > min && textWidth(text, font, size, track) > maxWidth) size -= 0.25;
  return size;
}

/** Shorten a single line with an ellipsis so that it never leaves its column. */
export function clip(text: string, font: PdfFont, size: number, maxWidth: number): string {
  let clean = sanitizeText(text);
  if (textWidth(clean, font, size) <= maxWidth) return clean;
  while (clean.length > 1 && textWidth(`${clean}...`, font, size) > maxWidth) {
    clean = clean.slice(0, -1).trimEnd();
  }
  return `${clean}...`;
}

export function wrap(text: string, font: PdfFont, size: number, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of sanitizeText(text).split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && textWidth(next, font, size) > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines.map((l) => clip(l, font, size, maxWidth));
}

export function text(
  p: string[],
  x: number,
  y: number,
  value: string,
  o: { font?: PdfFont; size?: number; color?: Rgb; align?: Align; track?: number } = {},
) {
  const { font = '/F1', size = 7.8, color = INK, align = 'left', track = 0 } = o;
  const w = align === 'left' ? 0 : textWidth(value, font, size, track);
  const dx = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
  p.push(
    `BT ${font} ${n(size)} Tf ${n(track)} Tc ${rgb(color)} rg ${n(dx)} ${n(y)} Td (${esc(value)}) Tj ET`,
  );
}

/** Tracked micro-capitals used for every caption. */
export function label(
  p: string[],
  x: number,
  y: number,
  value: string,
  o: { align?: Align; color?: Rgb; size?: number } = {},
) {
  text(p, x, y, value, { font: '/F1', size: o.size ?? 5.7, track: 1.05, color: o.color ?? GOLD, align: o.align });
}

export function rule(p: string[], x1: number, x2: number, y: number, color: Rgb = HAIRLINE, w = 0.5) {
  p.push(`q ${rgb(color)} RG ${n(w)} w ${n(x1)} ${n(y)} m ${n(x2)} ${n(y)} l S Q`);
}

export function vrule(p: string[], x: number, y1: number, y2: number, color: Rgb = HAIRLINE, w = 0.5) {
  p.push(`q ${rgb(color)} RG ${n(w)} w ${n(x)} ${n(y1)} m ${n(x)} ${n(y2)} l S Q`);
}

function fillRect(p: string[], x: number, y: number, w: number, h: number, color: Rgb) {
  p.push(`q ${rgb(color)} rg ${n(x)} ${n(y)} ${n(w)} ${n(h)} re f Q`);
}

export function diamond(p: string[], cx: number, cy: number, r: number, color: Rgb = GOLD_LINE, filled = true) {
  p.push(
    `q ${rgb(color)} ${filled ? 'rg' : 'RG 0.6 w'} ${n(cx - r)} ${n(cy)} m ${n(cx)} ${n(cy + r)} l ${n(cx + r)} ${n(cy)} l ${n(cx)} ${n(cy - r)} l h ${filled ? 'f' : 'S'} Q`,
  );
}

function ring(p: string[], cx: number, cy: number, r: number, color: Rgb, w: number) {
  const k = 0.5522847498 * r;
  p.push(
    `q ${rgb(color)} RG ${n(w)} w ${n(cx + r)} ${n(cy)} m`,
    `${n(cx + r)} ${n(cy + k)} ${n(cx + k)} ${n(cy + r)} ${n(cx)} ${n(cy + r)} c`,
    `${n(cx - k)} ${n(cy + r)} ${n(cx - r)} ${n(cy + k)} ${n(cx - r)} ${n(cy)} c`,
    `${n(cx - r)} ${n(cy - k)} ${n(cx - k)} ${n(cy - r)} ${n(cx)} ${n(cy - r)} c`,
    `${n(cx + k)} ${n(cy - r)} ${n(cx + r)} ${n(cy - k)} ${n(cx + r)} ${n(cy)} c h S Q`,
  );
}

/** Status: small diamond followed by tracked capitals. */
export function status(p: string[], x: number, y: number, value: string, color: Rgb, align: 'left' | 'right' = 'left') {
  const w = textWidth(value, '/F2', 5.8, 0.8);
  const start = align === 'right' ? x - w : x + 8;
  diamond(p, start - 6, y + 2.1, 2.1, color);
  text(p, start, y, value, { font: '/F2', size: 5.8, track: 0.8, color });
}

function emblem(p: string[], cx: number, cy: number, r: number) {
  const i = r * 0.47;
  p.push(
    `q ${rgb(GOLD_LINE)} RG 0.9 w ${n(cx - r)} ${n(cy)} m ${n(cx)} ${n(cy + r)} l ${n(cx + r)} ${n(cy)} l ${n(cx)} ${n(cy - r)} l h S`,
    `0.6 w ${n(cx - i)} ${n(cy)} m ${n(cx)} ${n(cy + i)} l ${n(cx + i)} ${n(cy)} l ${n(cx)} ${n(cy - i)} l h S`,
    `${n(cx)} ${n(cy + r)} m ${n(cx)} ${n(cy - r)} l ${n(cx - r)} ${n(cy)} m ${n(cx + r)} ${n(cy)} l S Q`,
  );
}

/** Centred letterhead and engraved title. Returns the y where content starts. */
export function masthead(
  p: string[],
  o: { kicker: string; title: string; reference: string; isDemo?: boolean },
): number {
  emblem(p, MID, 799, 10);
  text(p, MID, 768, 'L U X U A R', { font: '/F3', size: 19, track: 1.8, align: 'center' });
  label(p, MID, 756, 'PREMIUM CAR RENTAL', { align: 'center', color: MUTED, size: 5.2 });

  rule(p, LEFT, MID - 9, 741, GOLD_LINE);
  rule(p, MID + 9, RIGHT, 741, GOLD_LINE);
  diamond(p, MID, 741, 2.6);

  label(p, MID, 722, o.isDemo ? `${o.kicker} - DEMONSTRATION` : o.kicker, { align: 'center' });
  const size = fitSize(o.title, '/F3', 18, 12, WIDTH - 60, 1.6);
  text(p, MID, 701, o.title, { font: '/F3', size, track: 1.6, align: 'center' });
  text(p, MID, 687, o.reference, { font: '/F4', size: 9, color: MUTED, align: 'center' });
  return 672;
}

export function footer(p: string[], note: string, pageLabel: string) {
  rule(p, LEFT, RIGHT, 48, GOLD_LINE);
  text(p, LEFT, 35, note, { size: 6.2, color: MUTED });
  text(p, RIGHT, 35, pageLabel, { font: '/F4', size: 8, color: MUTED, align: 'right' });
}

/** Double-ring house stamp. */
export function seal(p: string[], cx: number, cy: number, lines: [string, string, string]) {
  ring(p, cx, cy, 30, GOLD_LINE, 0.9);
  ring(p, cx, cy, 27.2, GOLD_LINE, 0.4);
  diamond(p, cx, cy + 18, 2.2);
  const fit = (value: string, font: PdfFont, preferred: number, max: number) =>
    fitSize(value, font, preferred, 3, max, 0.4);
  text(p, cx, cy + 6.5, lines[0], { font: '/F3', size: fit(lines[0], '/F3', 7.4, 46), track: 0.4, align: 'center' });
  text(p, cx, cy - 2.5, lines[1], { font: '/F3', size: fit(lines[1], '/F3', 7.4, 48), track: 0.4, align: 'center' });
  text(p, cx, cy - 11.5, lines[2], { size: fit(lines[2], '/F1', 4.2, 42), track: 0.4, color: GOLD, align: 'center' });
}

function placeImage(p: string[], name: string, img: DecodedImage, cx: number, bottom: number, maxW: number, maxH: number) {
  const ratio = Math.min(maxW / img.width, maxH / img.height);
  const w = img.width * ratio;
  const h = img.height * ratio;
  p.push(`q ${n(w)} 0 0 ${n(h)} ${n(cx - w / 2)} ${n(bottom)} cm ${name} Do Q`);
}

/** The car on a studio stage, its model name in large tone-on-tone letters behind it. */
export function vehicleStage(
  p: string[],
  top: number,
  height: number,
  o: {
    vehicleName: string;
    modelName: string;
    category: string;
    plate: string;
    vin: string;
    image?: DecodedImage | null;
    logo?: DecodedImage | null;
  },
): number {
  const y = top - height;
  const floor = height * 0.24;
  fillRect(p, LEFT, y, WIDTH, height, STUDIO);
  fillRect(p, LEFT, y, WIDTH, floor, STUDIO_FLOOR);

  const word = sanitizeText(o.modelName).toUpperCase();
  const size = fitSize(word, '/F3', height * 0.62, 20, WIDTH - 40, 2);
  text(p, MID, y + floor + (height - floor - size * 0.68) / 2, word, {
    font: '/F3',
    size,
    track: 2,
    color: STUDIO_LETTER,
    align: 'center',
  });
  if (o.image) placeImage(p, '/Im1', o.image, MID, y + 8, Math.min(height * 2.4, 350), height - 14);
  if (o.logo) placeImage(p, '/Im2', o.logo, LEFT + 15, y - 33, 30, 24);
  const nameX = o.logo ? LEFT + 42 : LEFT;

  const name = o.vehicleName.toUpperCase();
  text(p, nameX, y - 20, name, { font: '/F3', size: fitSize(name, '/F3', 15, 9, 300, 0.8), track: 0.8 });
  label(p, nameX, y - 32, o.category, { size: 5.5 });
  text(p, RIGHT, y - 19, o.plate, { size: 7.4, align: 'right', track: 0.3 });
  text(p, RIGHT, y - 31, o.vin, { size: 6.6, color: MUTED, align: 'right' });
  return y - 44;
}

/** Row of captioned facts separated by vertical hairlines. */
export function facts(
  p: string[],
  top: number,
  items: Array<{ label: string; value: string; note?: string; color?: Rgb }>,
): number {
  const w = WIDTH / items.length;
  rule(p, LEFT, RIGHT, top);
  items.forEach((item, i) => {
    const x = LEFT + i * w + (i ? 12 : 0);
    const max = w - (i ? 16 : 8);
    if (i) vrule(p, LEFT + i * w, top - 8, top - 38);
    label(p, x, top - 14, item.label, { size: 5.3, color: MUTED });
    text(p, x, top - 27, item.value, {
      font: '/F3',
      size: fitSize(item.value, '/F3', 10.5, 7, max),
      color: item.color,
    });
    if (item.note) text(p, x, top - 37, clip(item.note, '/F1', 6.4, max), { size: 6.4, color: MUTED });
  });
  rule(p, LEFT, RIGHT, top - 46);
  return top - 46;
}

export interface Row {
  cells: [string, string, string, string];
  color?: Rgb;
}

/** Four-column ledger: description on the left, three right-aligned columns. */
export function ledger(p: string[], top: number, heads: [string, string, string, string], rows: Row[], step = 19): number {
  const xs = [LEFT, 375, 452, RIGHT];
  rule(p, LEFT, RIGHT, top, INK, 0.7);
  heads.forEach((h, i) => label(p, xs[i], top - 12, h, { align: i ? 'right' : 'left', color: MUTED, size: 5.3 }));
  rule(p, LEFT, RIGHT, top - 19);
  let y = top - 19;
  for (const row of rows) {
    const base = y - step / 2 - 2.6;
    text(p, xs[0], base, clip(row.cells[0], '/F1', 8, 235), { size: 8, color: row.color });
    text(p, xs[1], base, clip(row.cells[1], '/F1', 7.4, 95), { size: 7.4, color: SLATE, align: 'right' });
    text(p, xs[2], base, clip(row.cells[2], '/F1', 7.4, 70), { size: 7.4, color: SLATE, align: 'right' });
    text(p, xs[3], base, row.cells[3], { font: '/F3', size: 10, color: row.color, align: 'right' });
    y -= step;
    rule(p, LEFT, RIGHT, y);
  }
  return y;
}

export function computeReceiptDigest(seed: string): string {
  const hex = createHash('sha256').update(seed || 'LUXUAR').digest('hex').toUpperCase();
  return `LUX-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`;
}
