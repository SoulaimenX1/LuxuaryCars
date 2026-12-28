// ==============================================================
// LUXUAR — DOWNLOADABLE DOCUMENTS (A4, native PDF 1.4)
//   1. Rental invoice ............ one page
//   2. Rental agreement .......... two pages
//   3. Rental payment receipt .... one page (also charges / refunds)
//   4. Security deposit receipt .. one page (also deposit refunds)
// All four share the house style defined in luxury-pdf-drawing.ts.
// ==============================================================

import type { Buffer } from 'node:buffer';
import {
  cleanShowroom,
  composeLuxuryPdfBuffer,
  decodeImageSafe,
  fmtDate,
  fmtDateOnly,
  fmtMoney,
  type DecodedImage,
  type LuxuryDocumentOptions,
} from './luxury-pdf-primitives.js';
import {
  BRONZE,
  clip,
  computeReceiptDigest,
  CRIMSON,
  diamond,
  facts,
  fitSize,
  footer,
  GOLD,
  GOLD_LINE,
  GREEN,
  HAIRLINE,
  INK,
  label,
  ledger,
  LEFT,
  masthead,
  MUTED,
  RIGHT,
  rule,
  seal,
  SLATE,
  status,
  text,
  vehicleStage,
  vrule,
  WIDTH,
  wrap,
  type Rgb,
  type Row,
} from './luxury-pdf-drawing.js';

export type { LuxuryDocumentOptions };

type Options = LuxuryDocumentOptions;
type Images = { image: DecodedImage | null; logo: DecodedImage | null };
type Status = { label: string; color: Rgb };

const CONTACT = 'luxurycarsrentcars@gmail.com';
const FOOTER = `LUXUAR AUTOMOTIVE ATELIER KFT. | Andrássy út 12, 1061 Budapest | ${CONTACT}`;

function num(value: string | number | undefined | null): number {
  const parsed = parseFloat(String(value ?? '').replace(/[^0-9.-]/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
}

const days = (count: number) => `${count} ${count === 1 ? 'day' : 'days'}`;
const currencyOf = (o: Options) => (o.currency || 'EUR').toUpperCase();
const money = (o: Options, value: string | number | undefined | null) => `${currencyOf(o)} ${fmtMoney(value)}`;
const isGatewayId = (value?: string) => Boolean(value?.startsWith('pi_'));

function shortMethod(o: Options): string {
  if (o.isDemo) return 'Demo Mode';
  const raw = (o.paymentMethod || 'Card (Stripe)').trim();
  const upper = raw.toUpperCase();
  const provider = (o.provider || '').toLowerCase();
  if (provider === 'stripe' || upper.includes('STRIPE')) return 'Card (Stripe)';
  if (provider === 'manual_agency' || upper.includes('AGENCY')) {
    if (upper.includes('CARD') || upper.includes('POS')) return 'Card at the agency';
    if (upper.includes('BANK') || upper.includes('WIRE')) return 'Bank transfer to the agency';
    return 'Cash at the agency';
  }
  if (upper.includes('BANK') || upper.includes('WIRE')) return 'Bank transfer';
  if (upper.includes('CASH')) return 'Cash';
  return raw;
}

/** Client, references and headline amount, side by side. */
function parties(
  p: string[],
  top: number,
  o: Options,
  c: {
    party: string;
    references: Array<[string, string]>;
    amountLabel: string;
    amount: string;
    amountNote: string;
    status: Status;
  },
): number {
  label(p, LEFT, top, c.party);
  const name = o.customerName || 'Private Client';
  text(p, LEFT, top - 17, clip(name, '/F3', 8, 172), { font: '/F3', size: fitSize(name, '/F3', 13.5, 8, 172) });
  let y = top - 30;
  const details = [o.customerEmail, o.customerPhone].filter((v): v is string => Boolean(v));
  for (const line of details) {
    text(p, LEFT, y, clip(line, '/F1', 7.3, 172), { size: 7.3, color: SLATE });
    y -= 10.5;
  }
  if (o.customerAddress) {
    for (const line of wrap(o.customerAddress, '/F1', 7.3, 172).slice(0, 2)) {
      text(p, LEFT, y, line, { size: 7.3, color: SLATE });
      y -= 10.5;
    }
  }

  vrule(p, 236, top + 4, top - 62);
  c.references.slice(0, 3).forEach(([key, value], i) => {
    label(p, 250, top - i * 24, key, { size: 5.3, color: MUTED });
    text(p, 250, top - 10 - i * 24, value, { size: fitSize(value, '/F1', 7.6, 5, 128) });
  });

  vrule(p, 390, top + 4, top - 62);
  label(p, RIGHT, top, c.amountLabel, { align: 'right' });
  text(p, RIGHT, top - 24, c.amount, {
    font: '/F3',
    size: fitSize(c.amount, '/F3', 21, 12, 144),
    align: 'right',
  });
  text(p, RIGHT, top - 38, clip(c.amountNote, '/F1', 7, 146), { size: 7, color: MUTED, align: 'right' });
  status(p, RIGHT, top - 55, c.status.label, c.status.color, 'right');
  return top - 76;
}

function stage(p: string[], top: number, height: number, o: Options, images: Images, vinSuffix = ''): number {
  const vehicleName = o.vehicleName || 'Fleet Vehicle';
  return vehicleStage(p, top, height, {
    vehicleName,
    modelName: o.modelName || vehicleName,
    category: [o.vehicleCategory, o.vehicleYear, o.vehicleColor]
      .filter(Boolean)
      .map((v) => String(v).toUpperCase())
      .join('  /  '),
    plate: `PLATE: ${o.licensePlate || 'ON FILE'}`,
    vin: `VIN: ${o.vin || 'on file'}${vinSuffix}`,
    ...images,
  });
}

/** Fewer ledger lines leave more room for the car, so the page always looks full. */
const stageHeight = (rows: number) => 120 + Math.max(0, 5 - rows) * 17;

function rentalFacts(p: string[], top: number, o: Options): number {
  return facts(p, top, [
    { label: 'COLLECTION', value: fmtDate(o.pickupAt), note: cleanShowroom(o.pickupLocation) },
    { label: 'RETURN', value: fmtDate(o.returnAt), note: cleanShowroom(o.dropoffLocation || o.pickupLocation) },
    { label: 'DURATION', value: days(o.rentalDays || 1), note: 'Rental period' },
    { label: 'DAILY RATE', value: o.dailyPrice ? money(o, o.dailyPrice) : 'As agreed', note: 'Per day' },
  ]);
}

/** Hire, extras, delivery, charges and discount — identical on invoice and receipt. */
function chargeRows(o: Options, rentalTotal: number): Row[] {
  const count = o.rentalDays || 1;
  const daily = num(o.dailyPrice);
  const extras = num(o.extrasAmount);
  const delivery = num(o.deliveryFee);
  const discount = num(o.discountAmount);
  const charges = num(o.additionalChargesAmount);
  const base = daily > 0 ? daily * count : Math.max(0, rentalTotal - extras - delivery + discount);

  const rows: Row[] = [
    {
      cells: [
        `Vehicle hire - ${o.vehicleName || 'Fleet Vehicle'}`,
        daily > 0 ? money(o, daily) : 'As agreed',
        days(count),
        money(o, base),
      ],
    },
  ];
  if (extras > 0) rows.push({ cells: ['Extras and vehicle protection', 'Package', '1', money(o, extras)] });
  if (delivery > 0) rows.push({ cells: ['Vehicle delivery', 'Flat fee', '1', money(o, delivery)] });
  if (charges > 0) {
    rows.push({
      cells: [
        'Additional charges after return',
        'As inspected',
        String(o.additionalChargesCount || 1),
        money(o, charges),
      ],
      color: BRONZE,
    });
  }
  if (discount > 0) {
    rows.push({
      cells: [`Discount - code ${o.promotionCode || 'PRIVILEGE'}`, 'Credit', '1', `-${money(o, discount)}`],
      color: GREEN,
    });
  }
  return rows;
}

/** Right-hand totals ending with the engraved headline amount. */
function totals(
  p: string[],
  top: number,
  lines: Array<{ label: string; value: string; color?: Rgb }>,
  grand: { label: string; value: string },
  after?: { label: string; value: string; color?: Rgb },
) {
  const x = 330;
  const line = (y: number, item: { label: string; value: string; color?: Rgb }) => {
    text(p, x, y, item.label, { size: 7.6, color: SLATE });
    text(p, RIGHT, y, item.value, { font: '/F3', size: 10, color: item.color, align: 'right' });
  };
  let y = top;
  for (const item of lines) {
    line(y, item);
    y -= 15;
  }
  rule(p, x, RIGHT, y + 5, INK, 0.7);
  text(p, x, y - 12, grand.label, { font: '/F4', size: 11 });
  text(p, RIGHT, y - 13, grand.value, {
    font: '/F3',
    size: fitSize(grand.value, '/F3', 16, 11, 125),
    align: 'right',
  });
  rule(p, x, RIGHT, y - 21, GOLD_LINE, 0.7);
  rule(p, x, RIGHT, y - 23, GOLD_LINE, 0.35);
  if (after) line(y - 37, after);
}

/** Left-hand note beside the totals. */
function note(
  p: string[],
  top: number,
  c: { title: string; tag?: string; value?: string; status?: Status; body: string },
) {
  label(p, LEFT, top, c.title);
  let y = top - 17;
  if (c.value) {
    text(p, LEFT, y, c.value, { font: '/F3', size: 14 });
    y -= 13;
  }
  if (c.status) {
    status(p, LEFT, y, c.status.label, c.status.color);
    y -= 13;
  }
  if (c.tag) {
    label(p, LEFT, y, c.tag, { size: 5.2, color: MUTED });
    y -= 12;
  }
  for (const line of wrap(c.body, '/F1', 7, 240)) {
    text(p, LEFT, y, line, { size: 7, color: SLATE });
    y -= 10;
  }
}

function verification(p: string[], lines: string[], stamp: [string, string, string]) {
  let y = 72 + (lines.length - 1) * 10.5;
  text(p, LEFT, y + 14, 'With our compliments', { font: '/F4', size: 11.5 });
  for (const line of lines) {
    text(p, LEFT, y, clip(line, '/F1', 6.6, 405), { size: 6.6, color: MUTED });
    y -= 10.5;
  }
  seal(p, RIGHT - 32, 91, stamp);
}

// ==============================================================
// 1. RENTAL INVOICE
// ==============================================================
function invoicePage(o: Options, images: Images): string[] {
  const p: string[] = [];
  const reservation = o.reservationNumber || 'RES-OFFICIAL';
  const state = (o.paymentStatus || 'PAID IN FULL').toUpperCase();
  const balance = num(o.balanceDue);
  const settled = balance <= 0.01 && /PAID|SETTLED/.test(state) && !state.includes('UNPAID');

  let y = masthead(p, {
    kicker: 'TAX INVOICE',
    title: 'COMMERCIAL RENTAL INVOICE',
    reference: `Issued ${fmtDateOnly(o.issuedAt || o.pickupAt)}`,
    isDemo: o.isDemo,
  });

  y = parties(p, y - 6, o, {
    party: 'BILLED TO',
    references: [
      ['INVOICE', o.invoiceNumber || 'INV-2026-000001'],
      ['RESERVATION', reservation],
      ['CONTRACT', o.contractNumber || 'On file'],
    ],
    amountLabel: 'TOTAL INCLUDING VAT',
    amount: money(o, o.totalAmount),
    amountNote: o.paymentMethod || 'Card (Stripe)',
    status: { label: state, color: settled ? GREEN : BRONZE },
  });

  const rows = chargeRows(o, num(o.totalAmount));
  y = stage(p, y, stageHeight(rows.length), o, images);
  y = rentalFacts(p, y, o);
  y = ledger(p, y - 16, ['DESCRIPTION', 'RATE', 'QUANTITY', 'AMOUNT'], rows);

  const top = y - 18;
  totals(
    p,
    top,
    [
      { label: 'Subtotal, excluding VAT', value: money(o, o.subtotalAmount || o.totalAmount) },
      { label: `VAT (${o.taxRate || '0.00'}%)`, value: money(o, o.taxAmount) },
    ],
    { label: 'Total', value: money(o, o.totalAmount) },
    { label: 'Balance due', value: money(o, balance), color: balance > 0.01 ? BRONZE : GREEN },
  );
  note(p, top, {
    title: 'SECURITY DEPOSIT GUARANTEE',
    value: money(o, o.depositAmount),
    tag: 'NOT RENTAL REVENUE',
    body: 'Refundable guarantee, NOT rental income. It is excluded from this invoice and released after the return inspection.',
  });

  verification(
    p,
    [
      `Paid: ${money(o, o.amountPaid || (settled ? o.totalAmount : 0))}  |  Reference: ${o.paymentReference || reservation}`,
      `Questions about this invoice: ${CONTACT}`,
    ],
    ['LUXUAR', settled ? 'SETTLED' : 'ISSUED', 'BUDAPEST'],
  );
  footer(p, FOOTER, 'Page 1 of 1');
  return p;
}

// ==============================================================
// 2. RENTAL AGREEMENT
// ==============================================================
const CONTRACT_TERMS = [
  '1. VEHICLE CUSTODY & HANDOVER INSPECTION: Delivered in immaculate mechanical and cosmetic condition; digital handover photos establish the return benchmark.',
  '2. OPERATING RESTRICTIONS & TRACK PROHIBITION: Public road operation by listed verified drivers only. Track use, racing, sub-leasing, and off-road use void coverage.',
  '3. INSURANCE & LIABILITY LIMITS: Comprehensive luxury fleet insurance applies with agreed client deductible. Excludes gross negligence, DUI, unauthorized drivers, or track use.',
  '4. SECURITY DEPOSIT PRE-AUTHORIZATION: Held independently throughout custody and released upon clean return inspection, less verified damage, wear, or deficits.',
  '5. FUEL & BATTERY CONDITION: Return with equivalent fuel (min. 98 Octane RON) or charge (80%+ SOC) recorded at collection; shortfalls settle at showroom tariff.',
  '6. TRAFFIC FINES, TOLLS & RETURN PUNCTUALITY: Hirer assumes full liability for all traffic, parking, and toll infractions. Delays over 60 minutes incur daily surcharges.',
];

function contractPages(o: Options, images: Images): { page1: string[]; page2: string[] } {
  const contract = o.contractNumber || 'CTR-2026-OFFICIAL';
  const reservation = o.reservationNumber || 'RES-OFFICIAL';
  const hirer = o.customerName || 'Private Client';
  const footerNote = FOOTER;

  const p: string[] = [];
  let y = masthead(p, {
    kicker: 'VEHICLE HIRE CONTRACT',
    title: 'OFFICIAL RENTAL AGREEMENT',
    reference: `${fmtDateOnly(o.issuedAt || o.pickupAt)}, Budapest`,
    isDemo: o.isDemo,
  });

  y = parties(p, y - 6, o, {
    party: 'THE HIRER',
    references: [
      ['CONTRACT', contract],
      ['RESERVATION', reservation],
      ['DRIVING LICENCE', o.driverLicense || 'To be shown at handover'],
    ],
    amountLabel: 'TOTAL RENTAL',
    amount: money(o, o.totalAmount),
    amountNote: 'Including VAT',
    status: { label: (o.paymentStatus || 'ACTIVE IN CUSTODY').toUpperCase(), color: GREEN },
  });

  y = stage(p, y, 204, o, images);
  y = rentalFacts(p, y, o);

  const column = (x: number, title: string, rows: Array<[string, string]>) => {
    label(p, x, y - 24, title);
    rows.forEach(([key, value], i) => {
      const ry = y - 41 - i * 17;
      text(p, x, ry, key, { size: 7.3, color: MUTED });
      text(p, x + 235, ry, value, { size: fitSize(value, '/F1', 7.6, 5.4, 160), align: 'right' });
      rule(p, x, x + 235, ry - 6);
    });
  };
  column(LEFT, 'CONDITIONS OF HIRE', [
    ['Mileage', o.mileageAllowance || '250 km / day included'],
    ['Fuel', o.fuelPolicy || 'Full-to-Full (98 Octane RON)'],
    ['Authorised driver', hirer],
  ]);
  column(310, 'SECURITY DEPOSIT', [
    ['Refundable amount', money(o, o.depositAmount)],
    ['Released', 'After the return inspection'],
    ['Held', 'Separately from the rental fee'],
  ]);
  y -= 104;

  label(p, LEFT, y, 'AT HANDOVER');
  const protocol = [
    'Photographs record the bodywork, wheels, mileage and fuel level before departure.',
    'Only the hirer and the drivers named in this agreement may drive the vehicle.',
    'Fleet insurance and 24/7 assistance apply under the terms on page 2.',
  ];
  protocol.forEach((line, i) => {
    diamond(p, LEFT + 3, y - 15.5 - i * 14, 1.8);
    text(p, LEFT + 12, y - 18 - i * 14, line, { size: 7.8, color: SLATE });
  });
  footer(p, footerNote, 'Page 1 of 2');

  // Page 2 — terms in two columns, then signatures
  const p2: string[] = [];
  const top = masthead(p2, {
    kicker: 'RENTAL TERMS',
    title: 'TERMS OF CUSTODY, VEHICLE CARE & SIGNATURES',
    reference: `${contract}  |  ${reservation}`,
    isDemo: o.isDemo,
  });

  const terms = o.terms?.length ? o.terms : CONTRACT_TERMS;
  const colW = 232;
  const floor = 262;
  const half = Math.ceil(terms.length / 2);
  [terms.slice(0, half), terms.slice(half)].forEach((group, col) => {
    const x = col ? RIGHT - colW : LEFT;
    let ty = top - 24;
    for (const term of group) {
      const split = term.indexOf(':');
      const hasHeading = split > 0 && split < 68;
      const heading = hasHeading ? term.slice(0, split).trim() : '';
      const body = hasHeading ? term.slice(split + 1).trim() : term;
      const lines = wrap(body, '/F1', 9, colW);
      if (ty - 22 - lines.length * 15 < floor) break;
      rule(p2, x, x + colW, ty + 12, GOLD_LINE);
      if (heading) {
        text(p2, x, ty - 3, heading, {
          font: '/F3',
          size: fitSize(heading, '/F3', 9.2, 6.5, colW, 0.3),
          track: 0.3,
        });
        ty -= 22;
      }
      for (const line of lines) {
        text(p2, x, ty, line, { size: 9, color: SLATE });
        ty -= 15;
      }
      ty -= 34;
    }
  });

  rule(p2, LEFT, RIGHT, 246, INK, 0.7);
  label(p2, LEFT, 230, 'ACKNOWLEDGEMENT');
  text(p2, LEFT, 213, 'I confirm receipt of the vehicle in the inspected condition and accept the terms of this agreement.', {
    font: '/F4',
    size: 11,
  });

  const signature = (x: number, title: string, name: string, caption: string) => {
    label(p2, x, 186, title);
    text(p2, x, 170, name, { font: '/F3', size: fitSize(name, '/F3', 12, 8, 180) });
    rule(p2, x, x + 180, 112, INK, 0.5);
    text(p2, x, 101, caption, { size: 6.6, color: MUTED });
  };
  signature(LEFT, 'THE HIRER', hirer, 'Signature and date');
  signature(255, 'FOR LUXUAR', 'Showroom handover desk', 'Name, signature and date');
  seal(p2, RIGHT - 32, 140, ['SHOWROOM', 'VALIDATION', 'BUDAPEST']);
  footer(p2, footerNote, 'Page 2 of 2');

  return { page1: p, page2: p2 };
}

// ==============================================================
// 3. RENTAL PAYMENT / CHARGE / REFUND RECEIPT
// ==============================================================
function receiptReferences(o: Options, receipt: string, reservation: string, fallback: string): Array<[string, string]> {
  return [
    ['RECEIPT', receipt],
    ['RESERVATION', reservation],
    ['PAYMENT REFERENCE', o.paymentReference || fallback],
  ];
}

function receiptVerification(p: string[], o: Options, seed: string, stamp: string) {
  const digest = o.verificationCode || computeReceiptDigest(seed);
  const verifiedBy = o.recordedBy || (shortMethod(o).includes('Stripe') ? 'Stripe' : 'LUXUAR Treasury');
  const lines = [
    `Verification: ${digest}  |  Contract: ${
      o.contractNumber && !isGatewayId(o.contractNumber) ? o.contractNumber : 'issued at handover'
    }  |  Recorded by ${verifiedBy}`,
    `Payment ID: ${o.paymentId || 'on file'}  |  ${CONTACT}`,
  ];
  if (o.paymentNotes) lines.splice(1, 0, `Note: ${o.paymentNotes}`);
  verification(p, lines, ['TREASURY', 'RECONCILED', stamp]);
  footer(p, FOOTER, 'Page 1 of 1');
}

function rentalReceiptPage(o: Options, images: Images): string[] {
  const p: string[] = [];
  const type = (o.paymentType || 'rental_payment').toLowerCase();
  const isRefund = type === 'refund';
  const isCharge = type === 'charge_payment';
  const amount = num(o.transactionAmount ?? o.totalAmount);
  const rentalTotal = num(o.rentalTotalAmount ?? o.totalAmount ?? amount);
  const due = rentalTotal + num(o.additionalChargesAmount);
  const paid = num(o.rentalPaidAmount ?? (isRefund ? 0 : amount));
  const balance = o.rentalBalanceDue !== undefined ? num(o.rentalBalanceDue) : Math.max(0, due - paid);
  const other = isRefund ? paid : Math.max(0, paid - amount);
  const when = o.paidAt || o.pickupAt || o.issuedAt;
  const reservation = o.reservationNumber || 'RES-OFFICIAL';
  const receipt =
    o.receiptNumber ||
    (o.paymentId ? `REC-${o.paymentId.slice(0, 8).toUpperCase()}` : `REC-${reservation}`);
  const signed = `${isRefund ? '-' : ''}${money(o, amount)}`;

  const state: Status = isRefund
    ? { label: 'REFUND DISBURSED', color: GREEN }
    : balance > 0.01
      ? { label: 'PARTIAL SETTLEMENT', color: BRONZE }
      : { label: 'SETTLED & RECONCILED', color: GREEN };

  let y = masthead(p, {
    kicker: 'OFFICIAL PAYMENT RECEIPT',
    title: isRefund ? 'PAYMENT REFUND RECEIPT' : isCharge ? 'ADDITIONAL CHARGE RECEIPT' : 'RENTAL PAYMENT RECEIPT',
    reference: fmtDateOnly(when),
    isDemo: o.isDemo,
  });
  y = parties(p, y - 6, o, {
    party: 'RECEIVED FROM',
    references: receiptReferences(o, receipt, reservation, reservation),
    amountLabel: isRefund ? 'AMOUNT REFUNDED' : 'AMOUNT PAID',
    amount: signed,
    amountNote: `${shortMethod(o)}, ${fmtDate(when)}`,
    status: state,
  });
  const rows = chargeRows(o, rentalTotal);
  y = stage(p, y, stageHeight(rows.length), o, images);
  y = rentalFacts(p, y, o);
  y = ledger(p, y - 16, ['DESCRIPTION', 'RATE', 'QUANTITY', 'AMOUNT'], rows);

  const lines = [{ label: 'Rental total', value: money(o, due) }];
  if (other > 0.01) {
    lines.push({ label: isRefund ? 'Net paid after refund' : 'Other payments', value: money(o, other) });
  }
  const top = y - 18;
  totals(p, top, lines, { label: isRefund ? 'Refunded' : 'Paid', value: signed }, {
    label: 'Balance Due',
    value: money(o, balance),
    color: balance > 0.01 ? BRONZE : GREEN,
  });

  const required = num(o.depositAmount);
  const depositState = (o.depositStatus || '').toLowerCase();
  const received = num(
    o.depositReceivedAmount ?? (depositState === 'held' || depositState === 'released' ? required : 0),
  );
  const deposit: Status =
    required <= 0
      ? { label: 'NONE REQUIRED', color: MUTED }
      : depositState === 'released'
        ? { label: 'DEPOSIT RELEASED', color: GREEN }
        : depositState.includes('retained')
          ? { label: depositState.replace(/_/g, ' ').toUpperCase(), color: BRONZE }
          : depositState === 'held' || received >= required
            ? { label: `HELD: ${money(o, required)}`, color: GREEN }
            : { label: 'PENDING ESCROW', color: BRONZE };
  note(p, top, {
    title: 'SECURITY DEPOSIT',
    value: money(o, required),
    status: deposit,
    body: 'Refundable guarantee, kept separate from the rental fee. It has its own receipt.',
  });

  receiptVerification(
    p,
    o,
    `${o.paymentId || receipt}|${reservation}|${amount.toFixed(2)}|${o.paidAt || ''}`,
    'AUDIT CLEARED',
  );
  return p;
}

// ==============================================================
// 4. SECURITY DEPOSIT / DEPOSIT REFUND RECEIPT
// ==============================================================
function depositTrack(p: string[], y: number, active: number, finalLabel: string) {
  const steps = ['Authorised', 'Held', 'Return inspection', finalLabel];
  const gap = (WIDTH - 110) / 3;
  steps.forEach((step, i) => {
    const x = LEFT + 55 + i * gap;
    const done = i < active;
    if (i < 3) rule(p, x + 9, x + gap - 9, y, i + 1 < active ? GOLD_LINE : HAIRLINE, i + 1 < active ? 0.9 : 0.6);
    diamond(p, x, y, 4, GOLD_LINE, done);
    text(p, x, y - 15, step, { font: done ? '/F3' : '/F4', size: 9, color: done ? INK : MUTED, align: 'center' });
  });
}

function depositReceiptPage(o: Options, images: Images): string[] {
  const p: string[] = [];
  const isRefund = (o.paymentType || '').toLowerCase() === 'deposit_refund';
  const amount = num(o.transactionAmount ?? o.totalAmount);
  const required = num(o.depositAmount ?? amount);
  const received = num(o.depositReceivedAmount ?? (isRefund ? required : amount));
  const outstanding =
    o.depositOutstandingAmount !== undefined ? num(o.depositOutstandingAmount) : Math.max(0, required - received);
  const released = num(o.depositReleasedAmount ?? (isRefund ? amount : 0));
  const retained = num(o.depositRetainedAmount);
  const rentalTotal = num(o.rentalTotalAmount);
  const when = o.paidAt || o.pickupAt || o.issuedAt;
  const reservation = o.reservationNumber || 'RES-OFFICIAL';
  const receipt =
    o.receiptNumber || (o.paymentId ? `DEP-${o.paymentId.slice(0, 8).toUpperCase()}` : `DEP-${reservation}`);
  const depositState =
    (o.depositStatus || '').toLowerCase() ||
    (isRefund
      ? retained > 0
        ? 'partially_retained'
        : 'released'
      : received >= required && required > 0
        ? 'held'
        : 'pending');

  let state: Status;
  let step = 4;
  let finalLabel = 'Released';
  let net = { label: 'Deposit held', value: amount };
  if (isRefund) {
    state = { label: retained > 0 ? 'PARTIAL REFUND SETTLED' : 'DEPOSIT RELEASED', color: GREEN };
    if (retained > 0) finalLabel = 'Settled';
    net = { label: 'Net Refunded to Client', value: amount };
  } else if (depositState === 'released') {
    state = { label: retained > 0 ? 'PARTIAL REFUND SETTLED' : 'DEPOSIT RELEASED', color: GREEN };
    if (retained > 0) finalLabel = 'Settled';
    net = { label: 'Deposit released', value: released || amount };
  } else if (depositState === 'partially_retained') {
    state = { label: 'PARTIALLY RETAINED', color: BRONZE };
    finalLabel = 'Settled';
    net = { label: 'Net released', value: released || amount };
  } else if (depositState === 'retained') {
    state = { label: 'RETAINED ON CLAIM', color: BRONZE };
    finalLabel = 'Retained';
    net = { label: 'Retained on claim', value: retained || amount };
  } else if (depositState === 'held' || outstanding <= 0.01) {
    state = { label: 'HELD IN ESCROW', color: GREEN };
    step = 2;
  } else {
    state = { label: 'PARTIAL ESCROW HOLD', color: BRONZE };
    step = 1;
  }

  let y = masthead(p, {
    kicker: 'OFFICIAL PAYMENT RECEIPT',
    title: isRefund ? 'DEPOSIT REFUND RECEIPT' : 'SECURITY DEPOSIT RECEIPT',
    reference: fmtDateOnly(when),
    isDemo: o.isDemo,
  });
  y = parties(p, y - 6, o, {
    party: isRefund ? 'REFUNDED TO' : 'RECEIVED FROM',
    references: receiptReferences(o, receipt, reservation, `${reservation}-DEP`),
    amountLabel: isRefund ? 'DEPOSIT REFUNDED' : 'SECURITY DEPOSIT',
    amount: money(o, amount),
    amountNote: `${shortMethod(o)}, ${fmtDate(when)}`,
    status: state,
  });
  y = stage(
    p,
    y,
    150,
    o,
    images,
    o.vehicleValue ? `  |  Insured value: ${money(o, o.vehicleValue)}` : '',
  );

  rule(p, LEFT, RIGHT, y);
  label(p, LEFT, y - 14, 'DEPOSIT PROGRESS');
  label(p, RIGHT, y - 14, 'NON-REVENUE GUARANTEE', { align: 'right', color: MUTED });
  depositTrack(p, y - 32, step, finalLabel);

  const rows: Row[] = [
    { cells: ['Deposit required', reservation, 'Required', money(o, required)] },
    {
      cells: [
        isRefund ? 'Deposit refund' : 'This payment',
        shortMethod(o),
        isRefund ? 'Refunded' : 'Verified',
        money(o, amount),
      ],
      color: GREEN,
    },
    { cells: ['Total deposit received', 'Held separately', 'Received', money(o, received)] },
  ];
  if (retained > 0) {
    rows.push({
      cells: [
        `Retained - ${o.depositRetentionReason || 'Return claim'}`,
        'Inspection',
        'Retained',
        `-${money(o, retained)}`,
      ],
      color: CRIMSON,
    });
  } else if (released > 0) {
    rows.push({ cells: ['Released to client', 'Return approved', 'Released', money(o, released)], color: GREEN });
  } else if (outstanding > 0.01) {
    rows.push({ cells: ['Deposit still due', 'Before handover', 'Pending', money(o, outstanding)], color: BRONZE });
  }
  y = ledger(p, y - 62, ['DESCRIPTION', 'BASIS', 'STATUS', 'AMOUNT'], rows);

  const lines = [{ label: 'VAT impact', value: 'EUR 0.00 (Exempt Escrow)' }];
  if (rentalTotal > 0) lines.unshift({ label: 'Rental fee, billed separately', value: money(o, rentalTotal) });
  const top = y - 18;
  totals(p, top, lines, { label: net.label, value: money(o, net.value) });
  note(p, top, {
    title: 'ABOUT THIS DEPOSIT',
    body: 'A refundable guarantee, not rental income. It covers bodywork, wheels, interior, fuel, mileage and fines, and is released after the return inspection, usually within 3 to 7 business days.',
  });

  receiptVerification(
    p,
    o,
    `${o.paymentId || receipt}|${reservation}|DEP|${amount.toFixed(2)}|${o.paidAt || ''}`,
    'ESCROW VERIFIED',
  );
  return p;
}

// ==============================================================
// PUBLIC API
// ==============================================================
export function createLuxuryPdf(
  title: string,
  _subtitle: string,
  _lines: string[] = [],
  options: LuxuryDocumentOptions = {},
): Buffer {
  const image = options.imageBuffer ? decodeImageSafe(options.imageBuffer, 1000) : null;
  const logo = options.brandLogoBuffer ? decodeImageSafe(options.brandLogoBuffer, 160) : null;
  const images: Images = { image, logo };
  const kind = title.toUpperCase();
  const documentTitle = [
    'LUXUAR',
    kind.includes('INVOICE') ? 'Invoice' : kind.includes('RECEIPT') ? 'Receipt' : 'Rental agreement',
    kind.includes('INVOICE')
      ? options.invoiceNumber
      : kind.includes('RECEIPT')
        ? options.receiptNumber || options.reservationNumber
        : options.contractNumber,
  ]
    .filter(Boolean)
    .join(' - ');

  if (kind.includes('INVOICE')) {
    return composeLuxuryPdfBuffer(invoicePage(options, images), null, image, logo, documentTitle);
  }
  if (kind.includes('RECEIPT')) {
    const type = (options.paymentType || '').toLowerCase();
    const isDeposit = type
      ? type === 'deposit_payment' || type === 'deposit_refund'
      : (options.paymentStatus || '').toUpperCase().includes('DEPOSIT');
    const page = isDeposit ? depositReceiptPage(options, images) : rentalReceiptPage(options, images);
    return composeLuxuryPdfBuffer(page, null, image, logo, documentTitle);
  }
  const { page1, page2 } = contractPages(options, images);
  return composeLuxuryPdfBuffer(page1, page2, image, logo, documentTitle);
}

export function createLuxuryInvoicePdf(options: LuxuryDocumentOptions): Buffer {
  return createLuxuryPdf('COMMERCIAL RENTAL INVOICE', '', [], options);
}

export function createLuxuryContractPdf(options: LuxuryDocumentOptions): Buffer {
  return createLuxuryPdf('OFFICIAL RENTAL AGREEMENT', '', [], options);
}

export function createLuxuryReceiptPdf(options: LuxuryDocumentOptions): Buffer {
  return createLuxuryPdf('OFFICIAL PAYMENT RECEIPT', '', [], options);
}
