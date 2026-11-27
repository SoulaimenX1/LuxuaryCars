import { createHash } from 'node:crypto';
import {
  esc,
  renderNeutralBrandBadge,
  sanitizeAscii,
  type DecodedPng,
} from './luxury-pdf-primitives.js';

export type PdfFont = '/F1' | '/F2' | '/F3' | '/F4' | '/F5';
export type Rgb = readonly [number, number, number];

export const PDF_PALETTE = {
  obsidian: [0.067, 0.075, 0.09] as Rgb,
  obsidianCard: [0.102, 0.114, 0.137] as Rgb,
  obsidianStage: [0.055, 0.063, 0.078] as Rgb,
  obsidianDivider: [0.22, 0.23, 0.26] as Rgb,
  gold: [0.78, 0.651, 0.42] as Rgb,
  goldBright: [0.89, 0.77, 0.54] as Rgb,
  goldDeep: [0.43, 0.355, 0.225] as Rgb,
  ivory: [0.98, 0.973, 0.957] as Rgb,
  creamHeader: [0.937, 0.914, 0.867] as Rgb,
  zebraRow: [0.96, 0.948, 0.924] as Rgb,
  white: [1, 1, 1] as Rgb,
  borderTaupe: [0.835, 0.795, 0.718] as Rgb,
  borderSoft: [0.89, 0.865, 0.81] as Rgb,
  ink: [0.115, 0.125, 0.15] as Rgb,
  inkSecondary: [0.31, 0.3, 0.28] as Rgb,
  inkMuted: [0.48, 0.46, 0.43] as Rgb,
  creamText: [0.87, 0.84, 0.78] as Rgb,
  emeraldDarkBg: [0.078, 0.255, 0.165] as Rgb,
  emeraldDarkBorder: [0.23, 0.74, 0.48] as Rgb,
  emeraldDarkText: [0.7, 0.97, 0.82] as Rgb,
  emeraldText: [0.085, 0.44, 0.235] as Rgb,
  emeraldLightBg: [0.91, 0.965, 0.93] as Rgb,
  emeraldLightBorder: [0.25, 0.62, 0.4] as Rgb,
  escrowTealBg: [0.085, 0.215, 0.245] as Rgb,
  escrowTealBorder: [0.35, 0.76, 0.81] as Rgb,
  escrowTealText: [0.76, 0.95, 0.97] as Rgb,
  escrowTealAccent: [0.21, 0.51, 0.54] as Rgb,
  amberDarkBg: [0.275, 0.195, 0.065] as Rgb,
  amberDarkBorder: [0.89, 0.68, 0.25] as Rgb,
  amberDarkText: [0.99, 0.89, 0.62] as Rgb,
  amberText: [0.64, 0.4, 0.06] as Rgb,
  amberLightBg: [0.988, 0.953, 0.88] as Rgb,
  amberLightBorder: [0.82, 0.62, 0.2] as Rgb,
  crimsonText: [0.64, 0.17, 0.15] as Rgb,
  crimsonLightBg: [0.985, 0.93, 0.925] as Rgb,
  crimsonLightBorder: [0.8, 0.33, 0.3] as Rgb,
  slateLightBg: [0.935, 0.942, 0.952] as Rgb,
  slateText: [0.24, 0.28, 0.35] as Rgb,
  studioBg: [0.969, 0.961, 0.941] as Rgb,
  studioSubtle: [0.984, 0.980, 0.969] as Rgb,
  studioHeaderRow: [0.957, 0.949, 0.933] as Rgb,
  studioBorder: [0.902, 0.878, 0.839] as Rgb,
  studioHairline: [0.925, 0.914, 0.894] as Rgb,
  modernInk: [0.067, 0.094, 0.153] as Rgb,
  modernSlate: [0.294, 0.333, 0.388] as Rgb,
  modernMuted: [0.420, 0.447, 0.502] as Rgb,
  modernGold: [0.604, 0.455, 0.196] as Rgb,
  modernGoldLine: [0.773, 0.635, 0.388] as Rgb,
  emeraldDot: [0.063, 0.725, 0.506] as Rgb,
  emeraldPillBg: [0.925, 0.992, 0.961] as Rgb,
  emeraldPillBorder: [0.655, 0.953, 0.816] as Rgb,
  emeraldPillText: [0.024, 0.373, 0.275] as Rgb,
  tealDot: [0.078, 0.722, 0.651] as Rgb,
  tealPillBg: [0.941, 0.992, 0.980] as Rgb,
  tealPillBorder: [0.600, 0.965, 0.894] as Rgb,
  tealPillText: [0.067, 0.369, 0.349] as Rgb,
  amberDot: [0.961, 0.620, 0.043] as Rgb,
  amberPillBg: [1.000, 0.984, 0.922] as Rgb,
  amberPillBorder: [0.992, 0.902, 0.541] as Rgb,
  amberPillText: [0.573, 0.251, 0.055] as Rgb,
};

// Standard PostScript Base-14 AFM character widths (1/1000 em) for ASCII 32..126.
const HELVETICA_WIDTHS = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
  1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
  333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
  556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];

const HELVETICA_BOLD_WIDTHS = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611,
  975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556,
  333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611,
  611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
];

function fmtRgb(c: Rgb): string {
  return `${c[0].toFixed(3)} ${c[1].toFixed(3)} ${c[2].toFixed(3)}`;
}

function n(v: number): string {
  return Number.isInteger(v) ? String(v) : v.toFixed(2);
}

/** Compute exact width in PDF points for normalized ASCII text under a Base-14 font. */
export function measureTextWidth(
  text: string,
  font: PdfFont,
  fontSize: number,
): number {
  const clean = sanitizeAscii(text);
  if (!clean) return 0;
  if (font === '/F4' || font === '/F5') {
    return clean.length * 0.6 * fontSize;
  }
  const table = font === '/F2' ? HELVETICA_BOLD_WIDTHS : HELVETICA_WIDTHS;
  let total = 0;
  for (let i = 0; i < clean.length; i++) {
    const code = clean.charCodeAt(i);
    const w = code >= 32 && code <= 126 ? table[code - 32] : 556;
    total += w;
  }
  return (total / 1000) * fontSize;
}

/** Word-wrap text strictly within maxWidth using Base-14 font metrics. */
export function wrapText(
  text: string,
  font: PdfFont,
  fontSize: number,
  maxWidth: number,
  maxLines = 4,
): string[] {
  const clean = sanitizeAscii(text);
  if (!clean) return [];
  if (measureTextWidth(clean, font, fontSize) <= maxWidth) return [clean];

  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  const pushHardSplit = (word: string) => {
    let chunk = '';
    for (const ch of word) {
      if (measureTextWidth(chunk + ch, font, fontSize) > maxWidth && chunk) {
        lines.push(chunk);
        chunk = ch;
        if (lines.length >= maxLines) return;
      } else {
        chunk += ch;
      }
    }
    if (chunk && lines.length < maxLines) {
      current = chunk;
    }
  };

  for (const word of words) {
    if (lines.length >= maxLines) break;
    const candidate = current ? `${current} ${word}` : word;
    if (measureTextWidth(candidate, font, fontSize) <= maxWidth) {
      current = candidate;
    } else if (!current) {
      pushHardSplit(word);
    } else {
      lines.push(current);
      current = '';
      if (lines.length >= maxLines) break;
      if (measureTextWidth(word, font, fontSize) <= maxWidth) {
        current = word;
      } else {
        pushHardSplit(word);
      }
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  // Ellipsize final line cleanly if source text overflowed maxLines
  if (lines.length === maxLines) {
    const joined = lines.join(' ');
    if (joined.length < clean.length) {
      let last = lines[maxLines - 1];
      while (last.length > 3 && measureTextWidth(`${last}...`, font, fontSize) > maxWidth) {
        last = last.slice(0, -1).trimEnd();
      }
      lines[maxLines - 1] = `${last}...`;
    }
  }

  return lines;
}

/** Shrink font size down to minSize if needed so a single-line heading fits within maxWidth. */
export function fitFontSize(
  text: string,
  font: PdfFont,
  preferredSize: number,
  minSize: number,
  maxWidth: number,
): number {
  let size = preferredSize;
  while (size > minSize && measureTextWidth(text, font, size) > maxWidth) {
    size -= 0.5;
  }
  return size;
}

export function drawText(
  p: string[],
  x: number,
  y: number,
  text: string,
  opts: {
    font?: PdfFont;
    size?: number;
    color?: Rgb;
    align?: 'left' | 'center' | 'right';
    charSpace?: number;
  } = {},
) {
  const font = opts.font ?? '/F1';
  const size = opts.size ?? 8;
  const color = opts.color ?? PDF_PALETTE.ink;
  const align = opts.align ?? 'left';
  const tc = opts.charSpace ?? 0;

  let drawX = x;
  if (align === 'right' || align === 'center') {
    const clean = sanitizeAscii(text);
    const totalW =
      measureTextWidth(text, font, size) +
      (tc !== 0 && clean.length > 1 ? tc * (clean.length - 1) : 0);
    if (align === 'right') drawX = x - totalW;
    else drawX = x - totalW / 2;
  }

  if (tc !== 0) {
    p.push(
      `BT ${font} ${n(size)} Tf ${n(tc)} Tc ${fmtRgb(color)} rg ${n(drawX)} ${n(y)} Td (${esc(text)}) Tj 0 Tc ET`,
    );
  } else {
    p.push(
      `BT ${font} ${n(size)} Tf ${fmtRgb(color)} rg ${n(drawX)} ${n(y)} Td (${esc(text)}) Tj ET`,
    );
  }
}

export function drawWrappedText(
  p: string[],
  x: number,
  y: number,
  text: string,
  opts: {
    font?: PdfFont;
    size?: number;
    color?: Rgb;
    maxWidth: number;
    lineHeight?: number;
    maxLines?: number;
  },
): number {
  const font = opts.font ?? '/F1';
  const size = opts.size ?? 8;
  const lineHeight = opts.lineHeight ?? size + 3;
  const lines = wrapText(text, font, size, opts.maxWidth, opts.maxLines ?? 3);
  let curY = y;
  for (const line of lines) {
    drawText(p, x, curY, line, { font, size, color: opts.color });
    curY -= lineHeight;
  }
  return curY;
}

export function drawRect(
  p: string[],
  x: number,
  y: number,
  w: number,
  h: number,
  opts: { fill?: Rgb; stroke?: Rgb; lineWidth?: number } = {},
) {
  if (!opts.fill && !opts.stroke) return;
  p.push('q');
  if (opts.fill) p.push(`${fmtRgb(opts.fill)} rg`);
  if (opts.stroke) p.push(`${fmtRgb(opts.stroke)} RG ${n(opts.lineWidth ?? 0.75)} w`);
  const op = opts.fill && opts.stroke ? 'B' : opts.fill ? 'f' : 'S';
  p.push(`${n(x)} ${n(y)} ${n(w)} ${n(h)} re ${op} Q`);
}

export function drawRoundedRect(
  p: string[],
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  opts: { fill?: Rgb; stroke?: Rgb; lineWidth?: number } = {},
) {
  if (!opts.fill && !opts.stroke) return;
  const r = Math.min(radius, w / 2, h / 2);
  const k = 0.5522847498 * r;
  p.push('q');
  if (opts.fill) p.push(`${fmtRgb(opts.fill)} rg`);
  if (opts.stroke) p.push(`${fmtRgb(opts.stroke)} RG ${n(opts.lineWidth ?? 0.75)} w`);

  const x0 = x;
  const y0 = y;
  const x1 = x + w;
  const y1 = y + h;

  p.push(
    `${n(x0 + r)} ${n(y0)} m`,
    `${n(x1 - r)} ${n(y0)} l`,
    `${n(x1 - r + k)} ${n(y0)} ${n(x1)} ${n(y0 + r - k)} ${n(x1)} ${n(y0 + r)} c`,
    `${n(x1)} ${n(y1 - r)} l`,
    `${n(x1)} ${n(y1 - r + k)} ${n(x1 - r + k)} ${n(y1)} ${n(x1 - r)} ${n(y1)} c`,
    `${n(x0 + r)} ${n(y1)} l`,
    `${n(x0 + r - k)} ${n(y1)} ${n(x0)} ${n(y1 - r + k)} ${n(x0)} ${n(y1 - r)} c`,
    `${n(x0)} ${n(y0 + r)} l`,
    `${n(x0)} ${n(y0 + r - k)} ${n(x0 + r - k)} ${n(y0)} ${n(x0 + r)} ${n(y0)} c h`,
    opts.fill && opts.stroke ? 'B' : opts.fill ? 'f' : 'S',
    'Q',
  );
}

export function drawLine(
  p: string[],
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: Rgb,
  lineWidth = 0.75,
) {
  p.push(`q ${fmtRgb(color)} RG ${n(lineWidth)} w ${n(x1)} ${n(y1)} m ${n(x2)} ${n(y2)} l S Q`);
}

export function drawCircle(
  p: string[],
  cx: number,
  cy: number,
  r: number,
  opts: { fill?: Rgb; stroke?: Rgb; lineWidth?: number; dash?: string } = {},
) {
  const k = 0.5522847498 * r;
  p.push('q');
  if (opts.fill) p.push(`${fmtRgb(opts.fill)} rg`);
  if (opts.stroke) p.push(`${fmtRgb(opts.stroke)} RG ${n(opts.lineWidth ?? 0.8)} w`);
  if (opts.dash) p.push(`${opts.dash} d`);
  p.push(
    `${n(cx)} ${n(cy - r)} m`,
    `${n(cx + k)} ${n(cy - r)} ${n(cx + r)} ${n(cy - k)} ${n(cx + r)} ${n(cy)} c`,
    `${n(cx + r)} ${n(cy + k)} ${n(cx + k)} ${n(cy + r)} ${n(cx)} ${n(cy + r)} c`,
    `${n(cx - k)} ${n(cy + r)} ${n(cx - r)} ${n(cy + k)} ${n(cx - r)} ${n(cy)} c`,
    `${n(cx - r)} ${n(cy - k)} ${n(cx - k)} ${n(cy - r)} ${n(cx)} ${n(cy - r)} c h`,
    opts.fill && opts.stroke ? 'B' : opts.fill ? 'f' : 'S',
    'Q',
  );
}

export function drawCornerBrackets(
  p: string[],
  x: number,
  y: number,
  w: number,
  h: number,
  len = 9,
  thickness = 1.4,
  color = PDF_PALETTE.gold,
) {
  p.push(`q ${fmtRgb(color)} RG ${n(thickness)} w`);
  // Top-left
  p.push(`${n(x)} ${n(y + h - len)} m ${n(x)} ${n(y + h)} l ${n(x + len)} ${n(y + h)} l S`);
  // Top-right
  p.push(`${n(x + w - len)} ${n(y + h)} m ${n(x + w)} ${n(y + h)} l ${n(x + w)} ${n(y + h - len)} l S`);
  // Bottom-left
  p.push(`${n(x)} ${n(y + len)} m ${n(x)} ${n(y)} l ${n(x + len)} ${n(y)} l S`);
  // Bottom-right
  p.push(`${n(x + w - len)} ${n(y)} m ${n(x + w)} ${n(y)} l ${n(x + w)} ${n(y + len)} l S`);
  p.push('Q');
}

/** Auto-sized rounded pill badge aligned left or right. */
export function drawBadgePill(
  p: string[],
  anchorX: number,
  y: number,
  text: string,
  opts: {
    align?: 'left' | 'right' | 'center';
    height?: number;
    font?: PdfFont;
    fontSize?: number;
    padX?: number;
    fill: Rgb;
    border?: Rgb;
    textColor: Rgb;
  },
): number {
  const font = opts.font ?? '/F2';
  const fontSize = opts.fontSize ?? 6.8;
  const h = opts.height ?? 14;
  const padX = opts.padX ?? 7;
  const textW = measureTextWidth(text, font, fontSize);
  const w = textW + padX * 2;
  const align = opts.align ?? 'left';
  const x = align === 'right' ? anchorX - w : align === 'center' ? anchorX - w / 2 : anchorX;

  drawRoundedRect(p, x, y, w, h, h / 2, {
    fill: opts.fill,
    stroke: opts.border,
    lineWidth: 0.7,
  });
  drawText(p, x + w / 2, y + (h - fontSize) / 2 + 1.1, text, {
    font,
    size: fontSize,
    color: opts.textColor,
    align: 'center',
  });
  return w;
}

/** Warm-ivory bordered dossier section box with champagne header bar and gold accent tab. */
export function drawSectionBox(
  p: string[],
  x: number,
  y: number,
  w: number,
  h: number,
  title: string,
  rightBadge?: string,
) {
  drawRoundedRect(p, x, y, w, h, 3.5, {
    fill: PDF_PALETTE.ivory,
    stroke: PDF_PALETTE.borderTaupe,
    lineWidth: 0.75,
  });
  drawRect(p, x + 0.5, y + h - 18, w - 1, 17.5, {
    fill: PDF_PALETTE.creamHeader,
  });
  drawLine(p, x, y + h - 18, x + w, y + h - 18, PDF_PALETTE.borderTaupe, 0.6);
  drawRect(p, x, y + h - 18, 3.5, 18, { fill: PDF_PALETTE.gold });
  drawText(p, x + 10, y + h - 12.2, title, {
    font: '/F2',
    size: 7.5,
    color: PDF_PALETTE.ink,
  });
  if (rightBadge) {
    drawText(p, x + w - 10, y + h - 12, rightBadge, {
      font: '/F2',
      size: 6.8,
      color: PDF_PALETTE.goldDeep,
      align: 'right',
    });
  }
}

/** Crisp geometric LUXUAR diamond crest + wordmark inside top obsidian header. */
export function drawLuxuarBrandHeader(
  p: string[],
  cx: number,
  cy: number,
) {
  p.push(`q ${fmtRgb(PDF_PALETTE.goldBright)} RG 1.15 w`);
  p.push(`${n(cx - 11)} ${n(cy)} m ${n(cx)} ${n(cy + 13)} l ${n(cx + 11)} ${n(cy)} l ${n(cx)} ${n(cy - 13)} l h S`);
  p.push(`${fmtRgb(PDF_PALETTE.gold)} RG 0.85 w`);
  p.push(`${n(cx - 5.5)} ${n(cy)} m ${n(cx)} ${n(cy + 6.5)} l ${n(cx + 5.5)} ${n(cy)} l ${n(cx)} ${n(cy - 6.5)} l h S`);
  p.push(`${n(cx)} ${n(cy + 13)} m ${n(cx)} ${n(cy - 13)} l S`);
  p.push(`${n(cx - 11)} ${n(cy)} m ${n(cx + 11)} ${n(cy)} l S`);
  p.push('Q');

  drawText(p, cx + 20, cy + 1, 'LUXUAR', {
    font: '/F2',
    size: 15,
    color: PDF_PALETTE.goldBright,
    charSpace: 3.4,
  });
  drawText(p, cx + 20.5, cy - 11, 'PREMIUM CAR RENTAL', {
    font: '/F1',
    size: 6.4,
    color: PDF_PALETTE.creamText,
    charSpace: 1.5,
  });
}

export function drawCheckmarkIcon(
  p: string[],
  cx: number,
  cy: number,
  scale = 1,
  color = PDF_PALETTE.white,
  lineWidth = 1.3,
) {
  p.push(
    `q ${fmtRgb(color)} RG ${n(lineWidth)} w 1 J 1 j ` +
      `${n(cx - 3.2 * scale)} ${n(cy - 0.2 * scale)} m ` +
      `${n(cx - 0.8 * scale)} ${n(cy - 2.6 * scale)} l ` +
      `${n(cx + 3.6 * scale)} ${n(cy + 2.8 * scale)} l S Q`,
  );
}

/** Centered double-ring circular Treasury Validation Seal. */
export function drawTreasurySeal(
  p: string[],
  cx: number,
  cy: number,
  opts: {
    topLabel?: string;
    centerLabel?: string;
    bottomLabel?: string;
    accentColor?: Rgb;
    centerColor?: Rgb;
    radius?: number;
  } = {},
) {
  const accent = opts.accentColor ?? PDF_PALETTE.gold;
  const centerColor = opts.centerColor ?? PDF_PALETTE.emeraldText;
  const topLabel = opts.topLabel ?? 'TREASURY';
  const centerLabel = opts.centerLabel ?? 'RECONCILED';
  const bottomLabel = opts.bottomLabel ?? 'AUDIT CLEARED';
  const r = opts.radius ?? 30;

  drawCircle(p, cx, cy, r, { fill: PDF_PALETTE.white, stroke: accent, lineWidth: 0.95 });
  drawCircle(p, cx, cy, r - 3.5, { stroke: accent, lineWidth: 0.55, dash: '[1.8 1.4]' });

  drawRect(p, cx - (r + 1), cy - 6.5, (r + 1) * 2, 13, {
    fill: PDF_PALETTE.ivory,
    stroke: accent,
    lineWidth: 0.65,
  });

  drawText(p, cx, cy + 12, topLabel, {
    font: '/F2',
    size: 5.5,
    color: PDF_PALETTE.goldDeep,
    align: 'center',
  });
  drawText(p, cx, cy - 2.2, centerLabel, {
    font: '/F2',
    size: 6.7,
    color: centerColor,
    align: 'center',
  });
  drawText(p, cx, cy - 16.5, bottomLabel, {
    font: '/F1',
    size: 5.0,
    color: PDF_PALETTE.inkMuted,
    align: 'center',
  });

  drawCircle(p, cx, cy + r - 6.5, 3.6, { fill: centerColor });
  drawCheckmarkIcon(p, cx, cy + r - 6.5, 0.58, PDF_PALETTE.white, 0.9);
}

/** Compute deterministic human-readable verification digest for ledger records. */
export function computeReceiptDigest(seed: string): string {
  const hex = createHash('sha256').update(seed || 'LUXUAR').digest('hex').toUpperCase();
  return `LUX-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`;
}

/** Draw a compact deterministic 5x5 symmetric geometric verification mark. */
export function drawVerificationMark(
  p: string[],
  x: number,
  y: number,
  cellSize: number,
  seed: string,
  primary = PDF_PALETTE.obsidian,
  accent = PDF_PALETTE.gold,
) {
  const hash = createHash('sha256').update(seed || 'LUXUAR').digest();
  const total = cellSize * 5;
  drawRoundedRect(p, x - 2, y - 2, total + 4, total + 4, 2, {
    fill: PDF_PALETTE.white,
    stroke: PDF_PALETTE.borderTaupe,
    lineWidth: 0.6,
  });

  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 3; col++) {
      const bit = (hash[row * 3 + col] ?? 0) & 1;
      const isCorner = (row === 0 || row === 4) && col === 0;
      if (bit || isCorner) {
        const fill = isCorner ? accent : primary;
        drawRect(p, x + col * cellSize, y + (4 - row) * cellSize, cellSize - 0.4, cellSize - 0.4, {
          fill,
        });
        if (col < 2) {
          drawRect(
            p,
            x + (4 - col) * cellSize,
            y + (4 - row) * cellSize,
            cellSize - 0.4,
            cellSize - 0.4,
            { fill },
          );
        }
      }
    }
  }
}

/** Render the dark-obsidian Vehicle Showcase & Telemetry card used in both receipt variants. */
export function drawVehicleShowcaseCard(
  p: string[],
  x: number,
  y: number,
  w: number,
  h: number,
  opts: {
    vehicleName: string;
    categoryLabel: string;
    plateLabel: string;
    vinLabel: string;
    metaLines: { label: string; value: string }[];
    decodedImage?: DecodedPng | null;
    decodedLogo?: DecodedPng | null;
  },
) {
  drawRoundedRect(p, x, y, w, h, 4.5, {
    fill: PDF_PALETTE.obsidianStage,
    stroke: PDF_PALETTE.goldDeep,
    lineWidth: 0.75,
  });

  const stageW = 194;

  if (opts.decodedImage) {
    const hasLogo = Boolean(opts.decodedLogo);
    const imgAreaX = hasLogo ? x + 36 : x + 12;
    const imgAreaW = hasLogo ? stageW - 44 : stageW - 24;
    const imgAreaH = h - 16;
    const ratio = Math.min(
      imgAreaW / opts.decodedImage.width,
      imgAreaH / opts.decodedImage.height,
    );
    const rw = Math.max(1, Math.round(opts.decodedImage.width * ratio));
    const rh = Math.max(1, Math.round(opts.decodedImage.height * ratio));
    const rx = Math.round(imgAreaX + (imgAreaW - rw) / 2);
    const ry = Math.round(y + (h - rh) / 2);
    p.push(`q ${rw} 0 0 ${rh} ${rx} ${ry} cm /Im1 Do Q`);
    if (opts.decodedLogo) {
      renderNeutralBrandBadge(p, x + 10, y + h - 32, 22, 20, opts.decodedLogo, '/Im2');
    }
  } else {
    if (opts.decodedLogo) {
      renderNeutralBrandBadge(p, x + (stageW - 34) / 2, y + h / 2 - 10, 34, 30, opts.decodedLogo, '/Im2');
    } else {
      drawRoundedRect(p, x + 24, y + h / 2 - 12, stageW - 48, 30, 3.5, {
        fill: PDF_PALETTE.obsidianCard,
        stroke: PDF_PALETTE.goldDeep,
        lineWidth: 0.65,
      });
      drawText(p, x + stageW / 2, y + h / 2, 'LUXUAR FLEET', {
        font: '/F2',
        size: 7.5,
        color: PDF_PALETTE.goldBright,
        align: 'center',
      });
    }
    drawText(p, x + stageW / 2, y + 12, 'REGISTERED FLEET ASSET', {
      font: '/F1',
      size: 5.8,
      color: PDF_PALETTE.creamText,
      align: 'center',
    });
  }

  // Subtle vertical divider
  const rightX = x + stageW + 4;
  drawLine(p, rightX - 4, y + 10, rightX - 4, y + h - 10, PDF_PALETTE.obsidianDivider, 0.7);

  const rightInnerX = rightX + 10;
  const rightEndX = x + w - 14;
  const rightW = rightEndX - rightInnerX;

  drawText(p, rightInnerX, y + h - 19, opts.categoryLabel, {
    font: '/F2',
    size: 6.5,
    color: PDF_PALETTE.gold,
    charSpace: 0.5,
  });
  drawText(p, rightEndX, y + h - 19, `PLATE  ${opts.plateLabel}`, {
    font: '/F5',
    size: 6.8,
    color: PDF_PALETTE.goldBright,
    align: 'right',
  });

  const titleSize = fitFontSize(opts.vehicleName.toUpperCase(), '/F2', 11.5, 8.5, rightW);
  drawText(p, rightInnerX, y + h - 36, opts.vehicleName.toUpperCase(), {
    font: '/F2',
    size: titleSize,
    color: PDF_PALETTE.white,
  });

  drawText(p, rightInnerX, y + h - 49, opts.vinLabel, {
    font: '/F4',
    size: 6.8,
    color: PDF_PALETTE.creamText,
  });

  drawLine(p, rightInnerX, y + h - 56, rightEndX, y + h - 56, PDF_PALETTE.obsidianDivider, 0.5);

  let metaY = y + h - 69;
  for (const row of opts.metaLines.slice(0, 2)) {
    drawText(p, rightInnerX, metaY, row.label, {
      font: '/F2',
      size: 6.4,
      color: PDF_PALETTE.gold,
    });
    const labelW = measureTextWidth(row.label, '/F2', 6.4) + 6;
    const availW = Math.max(80, rightW - labelW);
    const valSize = fitFontSize(row.value, '/F1', 7.3, 6.4, availW);
    drawText(p, rightInnerX + labelW, metaY, row.value, {
      font: '/F1',
      size: valSize,
      color: PDF_PALETTE.ivory,
    });
    metaY -= 12.5;
  }
}

/** Modern pill badge with a clean status dot indicator. */
export function drawDotBadgePill(
  p: string[],
  anchorX: number,
  y: number,
  text: string,
  opts: {
    align?: 'left' | 'right';
    height?: number;
    fontSize?: number;
    fill: Rgb;
    border: Rgb;
    textColor: Rgb;
    dotColor: Rgb;
  },
): number {
  const fontSize = opts.fontSize ?? 6.4;
  const h = opts.height ?? 14.5;
  const padL = 7;
  const padR = 7.5;
  const dotSpace = 8.5;
  const textW = measureTextWidth(text, '/F2', fontSize);
  const w = padL + dotSpace + textW + padR;
  const x = (opts.align ?? 'left') === 'right' ? anchorX - w : anchorX;

  drawRoundedRect(p, x, y, w, h, h / 2, {
    fill: opts.fill,
    stroke: opts.border,
    lineWidth: 0.65,
  });
  drawCircle(p, x + padL + 2.2, y + h / 2, 2.1, { fill: opts.dotColor });
  drawText(p, x + padL + dotSpace, y + (h - fontSize) / 2 + 1.1, text, {
    font: '/F2',
    size: fontSize,
    color: opts.textColor,
  });
  return w;
}

/** Brushed-gold crossed-diamond LUXUAR Car Rental emblem & wordmark matching web/gold identity. */
export function drawModernBrandMarkLight(
  p: string[],
  x: number,
  cy: number,
) {
  const cx = x + 12;
  const r = 11.5;
  const inner = 5.4;
  const goldOuter: Rgb = [0.663, 0.525, 0.275];
  const goldStroke: Rgb = [0.718, 0.584, 0.345];
  const goldWord: Rgb = [0.620, 0.482, 0.235];

  p.push(`q 0 j 0 J ${fmtRgb(goldOuter)} RG 1.3 w`);
  p.push(`${n(cx - r)} ${n(cy + 1)} m ${n(cx)} ${n(cy + 1 + r)} l ${n(cx + r)} ${n(cy + 1)} l ${n(cx)} ${n(cy + 1 - r)} l h S`);
  p.push(`${fmtRgb(goldStroke)} RG 0.95 w`);
  p.push(`${n(cx - inner)} ${n(cy + 1)} m ${n(cx)} ${n(cy + 1 + inner)} l ${n(cx + inner)} ${n(cy + 1)} l ${n(cx)} ${n(cy + 1 - inner)} l h S`);
  p.push(`${n(cx)} ${n(cy + 1 + r)} m ${n(cx)} ${n(cy + 1 - r)} l S`);
  p.push(`${n(cx - r)} ${n(cy + 1)} m ${n(cx + r)} ${n(cy + 1)} l S`);
  p.push('Q');

  drawText(p, x + 31, cy + 1.2, 'L U X U A R', {
    font: '/F2',
    size: 13.6,
    color: goldWord,
    charSpace: 0.7,
  });
  drawText(p, x + 31.5, cy - 10.5, 'PREMIUM CAR RENTAL', {
    font: '/F2',
    size: 5.7,
    color: PDF_PALETTE.modernSlate,
    charSpace: 1.75,
  });
}

/** Shared clean white editorial header used across all LUXUAR financial PDFs. */
export function drawModernDocumentHeader(
  p: string[],
  opts: {
    kicker: string;
    title: string;
    refLine: string;
    isDemo?: boolean;
  },
) {
  drawModernBrandMarkLight(p, 44, 785);

  drawText(p, 551, 795, opts.kicker, {
    font: '/F2',
    size: 6.6,
    color: PDF_PALETTE.modernGold,
    align: 'right',
    charSpace: 0.9,
  });

  if (opts.isDemo) {
    drawDotBadgePill(p, 265, 777, 'DEMO MODE', {
      align: 'left',
      height: 13,
      fontSize: 5.8,
      fill: PDF_PALETTE.amberPillBg,
      border: PDF_PALETTE.amberPillBorder,
      textColor: PDF_PALETTE.amberPillText,
      dotColor: PDF_PALETTE.amberDot,
    });
  }

  const titleSize = fitFontSize(opts.title, '/F2', 15.5, 11.2, 275);
  drawText(p, 551, 776, opts.title, {
    font: '/F2',
    size: titleSize,
    color: PDF_PALETTE.modernInk,
    align: 'right',
  });

  drawText(p, 551, 761, opts.refLine, {
    font: '/F1',
    size: 7.3,
    color: PDF_PALETTE.modernMuted,
    align: 'right',
  });

  drawLine(p, 44, 746, 551, 746, PDF_PALETTE.modernGoldLine, 0.9);
}

/** Shared crisp editorial bottom footer with legal line and page counter. */
export function drawModernPageFooter(
  p: string[],
  opts: {
    footerNote: string;
    pageLabel: string;
  },
) {
  drawLine(p, 44, 62, 551, 62, PDF_PALETTE.modernGoldLine, 0.75);
  drawText(p, 44, 46, opts.footerNote, {
    font: '/F1',
    size: 6.8,
    color: PDF_PALETTE.modernMuted,
  });
  drawText(p, 551, 46, opts.pageLabel, {
    font: '/F2',
    size: 7.2,
    color: PDF_PALETTE.modernInk,
    align: 'right',
  });
}

/** Clean white studio showcase card with open car cutout (zero black box) and specs. */
export function drawPorcelainVehicleCard(
  p: string[],
  x: number,
  y: number,
  w: number,
  h: number,
  opts: {
    vehicleName: string;
    categoryLabel: string;
    plateLabel: string;
    vinLabel: string;
    pickupDate: string;
    returnDate: string;
    showroomLine: string;
    termOrValue: string;
    decodedImage?: DecodedPng | null;
    decodedLogo?: DecodedPng | null;
  },
) {
  drawRoundedRect(p, x, y, w, h, 6, {
    fill: PDF_PALETTE.white,
    stroke: PDF_PALETTE.studioBorder,
    lineWidth: 0.75,
  });

  const stageW = 196;
  if (opts.decodedImage) {
    const hasLogo = Boolean(opts.decodedLogo);
    const imgAreaX = hasLogo ? x + 36 : x + 12;
    const imgAreaW = hasLogo ? stageW - 44 : stageW - 24;
    const imgAreaH = h - 16;
    const ratio = Math.min(
      imgAreaW / opts.decodedImage.width,
      imgAreaH / opts.decodedImage.height,
    );
    const rw = Math.max(1, Math.round(opts.decodedImage.width * ratio));
    const rh = Math.max(1, Math.round(opts.decodedImage.height * ratio));
    const rx = Math.round(imgAreaX + (imgAreaW - rw) / 2);
    const ry = Math.round(y + (h - rh) / 2);
    p.push(`q ${rw} 0 0 ${rh} ${rx} ${ry} cm /Im1 Do Q`);
    if (opts.decodedLogo) {
      drawRoundedRect(p, x + 10, y + h - 32, 23, 21, 3.5, {
        fill: PDF_PALETTE.white,
        stroke: PDF_PALETTE.studioHairline,
        lineWidth: 0.5,
      });
      const lRatio = Math.min(17 / opts.decodedLogo.width, 15 / opts.decodedLogo.height);
      const lw = Math.max(1, Math.round(opts.decodedLogo.width * lRatio));
      const lh = Math.max(1, Math.round(opts.decodedLogo.height * lRatio));
      const lrx = Math.round(x + 10 + (23 - lw) / 2);
      const lry = Math.round(y + h - 32 + (21 - lh) / 2);
      p.push(`q ${lw} 0 0 ${lh} ${lrx} ${lry} cm /Im2 Do Q`);
    }
  } else {
    if (opts.decodedLogo) {
      drawRoundedRect(p, x + (stageW - 46) / 2, y + (h - 40) / 2 + 4, 46, 40, 5, {
        fill: PDF_PALETTE.white,
        stroke: PDF_PALETTE.studioHairline,
        lineWidth: 0.65,
      });
      const lRatio = Math.min(34 / opts.decodedLogo.width, 28 / opts.decodedLogo.height);
      const lw = Math.max(1, Math.round(opts.decodedLogo.width * lRatio));
      const lh = Math.max(1, Math.round(opts.decodedLogo.height * lRatio));
      const lrx = Math.round(x + (stageW - lw) / 2);
      const lry = Math.round(y + (h - lh) / 2 + 4);
      p.push(`q ${lw} 0 0 ${lh} ${lrx} ${lry} cm /Im2 Do Q`);
    } else {
      drawRoundedRect(p, x + 28, y + h / 2 - 8, stageW - 56, 26, 4, {
        fill: PDF_PALETTE.studioSubtle,
        stroke: PDF_PALETTE.studioHairline,
        lineWidth: 0.6,
      });
      drawText(p, x + stageW / 2, y + h / 2 + 2, 'LUXUAR FLEET', {
        font: '/F2',
        size: 7.4,
        color: PDF_PALETTE.modernGold,
        align: 'center',
      });
    }
    drawText(p, x + stageW / 2, y + 14, 'SHOWROOM CERTIFIED VEHICLE', {
      font: '/F1',
      size: 5.8,
      color: PDF_PALETTE.modernMuted,
      align: 'center',
    });
  }

  // Soft hairline vertical divider between open white car studio stage and specs
  const rightStart = x + stageW + 10;
  const rightEnd = x + w - 16;
  drawLine(p, x + stageW, y + 12, x + stageW, y + h - 12, PDF_PALETTE.studioHairline, 0.7);

  drawText(p, rightStart, y + h - 19, opts.categoryLabel, {
    font: '/F2',
    size: 6.4,
    color: PDF_PALETTE.modernGold,
    charSpace: 0.6,
  });
  drawBadgePill(p, rightEnd, y + h - 22.5, opts.plateLabel, {
    align: 'right',
    height: 13.5,
    font: '/F5',
    fontSize: 6.4,
    padX: 6.5,
    fill: PDF_PALETTE.studioSubtle,
    border: PDF_PALETTE.studioBorder,
    textColor: PDF_PALETTE.modernInk,
  });

  const titleSize = fitFontSize(opts.vehicleName, '/F2', 12.2, 8.8, rightEnd - rightStart);
  drawText(p, rightStart, y + h - 37, opts.vehicleName, {
    font: '/F2',
    size: titleSize,
    color: PDF_PALETTE.modernInk,
  });

  drawText(p, rightStart, y + h - 50, opts.vinLabel, {
    font: '/F4',
    size: 6.7,
    color: PDF_PALETTE.modernMuted,
  });

  drawLine(p, rightStart, y + h - 58, rightEnd, y + h - 58, PDF_PALETTE.studioHairline, 0.55);

  const midCol = rightStart + 138;
  drawText(p, rightStart, y + 32, 'PICKUP', {
    font: '/F2',
    size: 6.0,
    color: PDF_PALETTE.modernMuted,
    charSpace: 0.5,
  });
  drawText(p, rightStart, y + 21, opts.pickupDate, {
    font: '/F2',
    size: 7.4,
    color: PDF_PALETTE.modernInk,
  });

  drawText(p, midCol, y + 32, 'RETURN', {
    font: '/F2',
    size: 6.0,
    color: PDF_PALETTE.modernMuted,
    charSpace: 0.5,
  });
  drawText(p, midCol, y + 21, opts.returnDate, {
    font: '/F2',
    size: 7.4,
    color: PDF_PALETTE.modernInk,
  });

  drawText(p, rightStart, y + 9.5, opts.showroomLine, {
    font: '/F1',
    size: 6.9,
    color: PDF_PALETTE.modernSlate,
  });
  drawText(p, rightEnd, y + 9.5, opts.termOrValue, {
    font: '/F2',
    size: 6.9,
    color: PDF_PALETTE.modernGold,
    align: 'right',
  });
}

/** Clean, quiet modern Treasury verification card for the footer row. */
export function drawModernTreasuryBadge(
  p: string[],
  rightX: number,
  y: number,
  opts: {
    statusTag: string;
    accentColor?: Rgb;
  },
) {
  const w = 134;
  const h = 34;
  const x = rightX - w;
  drawRoundedRect(p, x, y, w, h, 4.5, {
    fill: PDF_PALETTE.studioBg,
    stroke: PDF_PALETTE.studioBorder,
    lineWidth: 0.7,
  });
  drawRect(p, x, y + 6, 2.5, h - 12, { fill: opts.accentColor ?? PDF_PALETTE.modernGoldLine });

  drawText(p, x + 10, y + 22, 'TREASURY', {
    font: '/F2',
    size: 6.1,
    color: PDF_PALETTE.modernGold,
    charSpace: 0.8,
  });
  drawText(p, x + 10, y + 10.5, 'RECONCILED', {
    font: '/F2',
    size: 7.3,
    color: PDF_PALETTE.emeraldPillText,
  });
  drawText(p, x + w - 9, y + 22, opts.statusTag, {
    font: '/F2',
    size: 5.5,
    color: PDF_PALETTE.modernMuted,
    align: 'right',
  });
}
