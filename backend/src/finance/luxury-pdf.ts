// ==============================================================
// LUXUAR — BESPOKE LUXURY AUTOMOTIVE PDF GENERATOR
// Zero-dependency native PDF 1.4 engine supporting:
// 1. One-Page Luxury Commercial Invoice (A4 print-ready)
// 2. Two-Page Luxury Rental Contract & Covenants (A4 print-ready)
// 3. One-Page Official Payment Receipt (A4 print-ready)
// Embedded FlateDecode PNG photography, vector emblems,
// precise financial tables, and verified LUXUAR luxury identity.
// ==============================================================

import type { Buffer } from 'node:buffer';
import {
  cleanShowroom,
  composeLuxuryPdfBuffer,
  decodePngSafe,
  fmtDate,
  fmtDateOnly,
  fmtMoney,
  truncate,
  type DecodedPng,
  type LuxuryDocumentOptions,
} from './luxury-pdf-primitives.js';
import {
  drawBadgePill,
  drawCheckmarkIcon,
  drawCircle,
  drawDotBadgePill,
  drawLine,
  drawModernDocumentHeader,
  drawModernPageFooter,
  drawModernTreasuryBadge,
  drawPorcelainVehicleCard,
  drawRect,
  drawRoundedRect,
  drawText,
  fitFontSize,
  PDF_PALETTE,
  wrapText,
} from './luxury-pdf-drawing.js';
import { buildLuxuryReceiptPage } from './luxury-pdf-receipt.js';

export type { LuxuryDocumentOptions };

// ==============================================================
// 1. LUXURY COMMERCIAL INVOICE — STRICTLY ONE PAGE (A4)
// ==============================================================
function buildLuxuryInvoicePage(
  options?: LuxuryDocumentOptions,
  decodedImage?: DecodedPng | null,
  decodedLogo?: DecodedPng | null,
): string[] {
  const p: string[] = [];
  const invoiceNumber = options?.invoiceNumber || 'INV-2026-000001';
  const reservationNumber = options?.reservationNumber || 'RES-OFFICIAL';
  const status = (options?.paymentStatus || 'PAID IN FULL').toUpperCase();
  const isPaid = status.includes('PAID') || status.includes('SETTLED');

  drawModernDocumentHeader(p, {
    kicker: options?.isDemo ? 'DEMONSTRATION FISCAL INVOICE' : 'COMMERCIAL TAX INVOICE',
    title: 'COMMERCIAL RENTAL INVOICE',
    refLine: `Issued ${fmtDateOnly(options?.issuedAt || options?.pickupAt)}  |  Official Settlement Dossier`,
    isDemo: options?.isDemo,
  });

  // Top summary split: Invoice Hero Card (left) & Bill To Client Block (right)
  drawRoundedRect(p, 44, 642, 250, 90, 6, {
    fill: PDF_PALETTE.studioBg,
    stroke: PDF_PALETTE.studioBorder,
    lineWidth: 0.75,
  });

  drawText(p, 58, 715, 'INVOICE TOTAL (INCL. VAT)', {
    font: '/F2',
    size: 6.4,
    color: PDF_PALETTE.modernGold,
    charSpace: 0.7,
  });

  drawDotBadgePill(p, 282, 712, status, {
    align: 'right',
    fill: isPaid ? PDF_PALETTE.emeraldPillBg : PDF_PALETTE.amberPillBg,
    border: isPaid ? PDF_PALETTE.emeraldPillBorder : PDF_PALETTE.amberPillBorder,
    textColor: isPaid ? PDF_PALETTE.emeraldPillText : PDF_PALETTE.amberPillText,
    dotColor: isPaid ? PDF_PALETTE.emeraldDot : PDF_PALETTE.amberDot,
  });

  drawText(p, 58, 682, `EUR ${fmtMoney(options?.totalAmount)}`, {
    font: '/F2',
    size: 20.5,
    color: PDF_PALETTE.modernInk,
  });

  drawText(p, 58, 657, 'Invoice No.', {
    font: '/F1',
    size: 7.2,
    color: PDF_PALETTE.modernMuted,
  });
  drawText(p, 108, 657, invoiceNumber, {
    font: '/F5',
    size: 7.4,
    color: PDF_PALETTE.modernInk,
  });

  // Right: Bill To Client Block
  drawText(p, 312, 720, 'BILL TO', {
    font: '/F2',
    size: 6.4,
    color: PDF_PALETTE.modernGold,
    charSpace: 0.7,
  });

  const customerName = options?.customerName || 'Valued Private Client';
  drawText(
    p,
    312,
    703,
    customerName,
    {
      font: '/F2',
      size: fitFontSize(customerName, '/F2', 11.2, 8.2, 239),
      color: PDF_PALETTE.modernInk,
    },
  );

  const clientEmail = options?.customerEmail || 'Verified Client Profile';
  drawText(p, 312, 689, clientEmail, {
    font: '/F1',
    size: fitFontSize(clientEmail, '/F1', 7.6, 6.2, 239),
    color: PDF_PALETTE.modernSlate,
  });

  const clientPhone = options?.customerPhone || 'Showroom Concierge Handover';
  const clientAddress = options?.customerAddress || 'Account Verified';
  drawText(p, 312, 678, clientPhone, {
    font: '/F1',
    size: 7.3,
    color: PDF_PALETTE.modernMuted,
  });
  drawText(p, 312, 667, clientAddress, {
    font: '/F1',
    size: fitFontSize(clientAddress, '/F1', 7.3, 6.2, 239),
    color: PDF_PALETTE.modernMuted,
  });

  drawLine(p, 312, 658, 551, 658, PDF_PALETTE.studioHairline, 0.55);

  drawText(p, 312, 645, 'Booking Reference', {
    font: '/F1',
    size: 7.1,
    color: PDF_PALETTE.modernMuted,
  });
  drawText(p, 551, 645, reservationNumber, {
    font: '/F5',
    size: 7.3,
    color: PDF_PALETTE.modernInk,
    align: 'right',
  });

  // Open White Vehicle Studio Stage (zero black box behind car)
  const rentalDays = options?.rentalDays || 1;
  const catParts: string[] = [];
  if (options?.vehicleCategory) catParts.push(options.vehicleCategory.toUpperCase());
  if (options?.vehicleYear) catParts.push(String(options.vehicleYear));

  drawPorcelainVehicleCard(p, 44, 532, 507, 96, {
    vehicleName: (options?.vehicleName || 'OFFICIAL FLEET ASSET').toUpperCase(),
    categoryLabel: catParts.length > 0 ? catParts.join(' / ') : 'LUXUAR SHOWROOM FLEET',
    plateLabel: `PLATE: ${options?.licensePlate || 'LC-OFFICIAL'}`,
    vinLabel: `VIN: ${options?.vin || 'VERIFIED ON FILE'}`,
    pickupDate: fmtDate(options?.pickupAt),
    returnDate: fmtDate(options?.returnAt),
    showroomLine: cleanShowroom(options?.pickupLocation),
    termOrValue: `EUR ${fmtMoney(options?.dailyPrice)} / day (${rentalDays}d)`,
    decodedImage,
    decodedLogo,
  });

  // Itemized Financial Table
  drawText(p, 44, 512, 'ITEMIZED FISCAL BREAKDOWN', {
    font: '/F2',
    size: 6.8,
    color: PDF_PALETTE.modernGold,
    charSpace: 0.85,
  });

  drawRoundedRect(p, 44, 484, 507, 20, 4, {
    fill: PDF_PALETTE.studioHeaderRow,
  });
  drawText(p, 56, 491, 'ITEM / SERVICE', { font: '/F2', size: 6.4, color: PDF_PALETTE.modernMuted, charSpace: 0.45 });
  drawText(p, 345, 491, 'DAILY RATE', { font: '/F2', size: 6.4, color: PDF_PALETTE.modernMuted, align: 'right' });
  drawText(p, 426, 491, 'TERM / QTY', { font: '/F2', size: 6.4, color: PDF_PALETTE.modernMuted, align: 'right' });
  drawText(p, 539, 491, 'AMOUNT', { font: '/F2', size: 6.4, color: PDF_PALETTE.modernMuted, align: 'right' });

  const dailyRate = options?.dailyPrice ? parseFloat(options.dailyPrice) : 0;
  const baseTotal = dailyRate > 0 ? dailyRate * rentalDays : parseFloat(options?.totalAmount || '0');
  const invoiceRows: Array<{
    title: string;
    sub?: string;
    rate: string;
    qty: string;
    amount: string;
    color?: readonly [number, number, number];
  }> = [
    {
      title: `Vehicle Hire - ${truncate(options?.vehicleName || 'Luxury Fleet Asset', 38)}`,
      sub: `Chassis plate ${options?.licensePlate || 'Fleet Asset'}`,
      rate: `EUR ${fmtMoney(options?.dailyPrice)}`,
      qty: `${rentalDays} Days`,
      amount: `EUR ${fmtMoney(baseTotal)}`,
    },
  ];

  if (options?.deliveryFee && parseFloat(options.deliveryFee) > 0) {
    invoiceRows.push({
      title: 'White-Glove Delivery & Transfer',
      rate: 'Flat Fee',
      qty: '1',
      amount: `EUR ${fmtMoney(options.deliveryFee)}`,
    });
  }
  if (options?.extrasAmount && parseFloat(options.extrasAmount) > 0) {
    invoiceRows.push({
      title: 'Concierge Extras & Vehicle Protection',
      rate: 'Package',
      qty: '1',
      amount: `EUR ${fmtMoney(options.extrasAmount)}`,
    });
  }
  if (options?.additionalChargesAmount && parseFloat(options.additionalChargesAmount) > 0) {
    invoiceRows.push({
      title: 'Post-Rental Inspection & Additional Charges',
      rate: 'As Billed',
      qty: '1',
      amount: `EUR ${fmtMoney(options.additionalChargesAmount)}`,
    });
  }
  if (options?.discountAmount && parseFloat(options.discountAmount) > 0) {
    invoiceRows.push({
      title: `Promotional Credit - Code: ${options.promotionCode || 'DIRECT'}`,
      rate: 'Credit',
      qty: '1',
      amount: `-EUR ${fmtMoney(options.discountAmount)}`,
      color: PDF_PALETTE.emeraldPillText,
    });
  }

  let rowY = 463;
  invoiceRows.forEach((row) => {
    const c = row.color ?? PDF_PALETTE.modernInk;
    drawText(p, 56, rowY, row.title, {
      font: row.sub ? '/F2' : '/F1',
      size: 8.1,
      color: c,
    });
    if (row.sub) {
      drawText(p, 56, rowY - 10, row.sub, {
        font: '/F1',
        size: 6.7,
        color: PDF_PALETTE.modernMuted,
      });
    }
    drawText(p, 345, rowY, row.rate, { font: '/F1', size: 7.7, color: row.color ?? PDF_PALETTE.modernSlate, align: 'right' });
    drawText(p, 426, rowY, row.qty, { font: '/F1', size: 7.7, color: row.color ?? PDF_PALETTE.modernSlate, align: 'right' });
    drawText(p, 539, rowY, row.amount, { font: '/F2', size: 8.1, color: c, align: 'right' });

    const step = row.sub ? 29 : 22;
    drawLine(p, 56, rowY - (row.sub ? 18 : 11), 539, rowY - (row.sub ? 18 : 11), PDF_PALETTE.studioHairline, 0.5);
    rowY -= step;
  });

  // Financial Totals Summary
  const sumTop = Math.min(rowY - 2, 346);
  const subtotal = options?.subtotalAmount || options?.totalAmount || '0.00';
  const taxRate = options?.taxRate ? `${options.taxRate}%` : '0.00%';
  const taxAmount = options?.taxAmount || '0.00';

  drawText(p, 304, sumTop, 'Rental Subtotal (Excl. VAT)', { font: '/F1', size: 7.9, color: PDF_PALETTE.modernSlate });
  drawText(p, 541, sumTop, `EUR ${fmtMoney(subtotal)}`, { font: '/F2', size: 7.9, color: PDF_PALETTE.modernInk, align: 'right' });

  drawText(p, 304, sumTop - 16, `Value Added Tax (${taxRate})`, { font: '/F1', size: 7.9, color: PDF_PALETTE.modernSlate });
  drawText(p, 541, sumTop - 16, `EUR ${fmtMoney(taxAmount)}`, { font: '/F1', size: 7.9, color: PDF_PALETTE.modernInk, align: 'right' });

  drawRoundedRect(p, 294, sumTop - 52, 257, 26, 4.5, {
    fill: PDF_PALETTE.modernInk,
  });
  drawText(p, 306, sumTop - 42, 'Total Commercial Invoice', { font: '/F2', size: 8.6, color: PDF_PALETTE.white });
  drawText(p, 541, sumTop - 42, `EUR ${fmtMoney(options?.totalAmount)}`, { font: '/F2', size: 10.6, color: PDF_PALETTE.white, align: 'right' });

  const amountPaid = options?.amountPaid || options?.totalAmount || '0.00';
  const balance = options?.balanceDue || '0.00';
  const payMethod = options?.paymentMethod || 'Card (Stripe)';
  const settledLine = `Settled: EUR ${fmtMoney(amountPaid)} (${truncate(payMethod, 42)})`;
  drawText(p, 56, sumTop - 72, settledLine, {
    font: '/F2',
    size: fitFontSize(settledLine, '/F2', 7.6, 6.4, 320),
    color: PDF_PALETTE.emeraldPillText,
  });
  drawText(p, 541, sumTop - 72, `Balance Due: EUR ${fmtMoney(balance)}`, {
    font: '/F2',
    size: 7.6,
    color: parseFloat(balance) > 0 ? PDF_PALETTE.amberPillText : PDF_PALETTE.modernInk,
    align: 'right',
  });
  drawText(p, 56, sumTop - 84, 'Payment confirmed and reconciled with gateway and bank ledgers.', {
    font: '/F1',
    size: 6.9,
    color: PDF_PALETTE.modernMuted,
  });

  // Dedicated Independent Security Deposit Guarantee Card (non-revenue)
  drawRoundedRect(p, 44, 120, 507, 78, 6, {
    fill: PDF_PALETTE.studioBg,
    stroke: PDF_PALETTE.studioBorder,
    lineWidth: 0.75,
  });
  drawRect(p, 44, 128, 3, 62, { fill: PDF_PALETTE.modernGoldLine });

  drawText(p, 58, 178, 'SECURITY DEPOSIT GUARANTEE', {
    font: '/F2',
    size: 7.8,
    color: PDF_PALETTE.modernInk,
    charSpace: 0.4,
  });
  drawBadgePill(p, 537, 174, 'NOT RENTAL REVENUE', {
    align: 'right',
    height: 13.5,
    font: '/F2',
    fontSize: 5.8,
    padX: 7,
    fill: PDF_PALETTE.white,
    border: PDF_PALETTE.studioBorder,
    textColor: PDF_PALETTE.modernGold,
  });

  drawText(p, 58, 158, 'Pre-Authorized Hold:', {
    font: '/F1',
    size: 7.6,
    color: PDF_PALETTE.modernSlate,
  });
  drawText(p, 144, 158, `EUR ${fmtMoney(options?.depositAmount || '0.00')}`, {
    font: '/F2',
    size: 10.5,
    color: PDF_PALETTE.modernGold,
  });
  drawDotBadgePill(p, 537, 154.5, 'PRE-AUTHORIZED IN ESCROW', {
    align: 'right',
    fill: PDF_PALETTE.emeraldPillBg,
    border: PDF_PALETTE.emeraldPillBorder,
    textColor: PDF_PALETTE.emeraldPillText,
    dotColor: PDF_PALETTE.emeraldDot,
  });

  drawText(p, 58, 140, 'Held as an independent refundable guarantee — NOT rental income and excluded from taxable invoice revenue.', {
    font: '/F1',
    size: 7.0,
    color: PDF_PALETTE.modernSlate,
  });
  drawText(p, 58, 129, 'Released automatically upon post-return showroom inspection. Concierge: luxurycarsrentcars@gmail.com', {
    font: '/F1',
    size: 7.0,
    color: PDF_PALETTE.modernMuted,
  });

  // Footer Verification & Legal Stamp
  drawCircle(p, 50, 88, 6, { fill: PDF_PALETTE.emeraldPillBg, stroke: PDF_PALETTE.emeraldPillBorder, lineWidth: 0.7 });
  drawCheckmarkIcon(p, 50, 88, 0.72, PDF_PALETTE.emeraldPillText, 1.15);
  drawText(p, 62, 85.5, 'Official Fiscal Invoice Dossier', {
    font: '/F2',
    size: 8.1,
    color: PDF_PALETTE.modernInk,
  });
  drawText(p, 44, 73, `Ref: ${truncate(options?.paymentReference || reservationNumber, 42)}  |  Contract: ${options?.contractNumber || 'ON FILE'}`, {
    font: '/F4',
    size: 6.7,
    color: PDF_PALETTE.modernMuted,
  });

  drawModernTreasuryBadge(p, 551, 70, {
    statusTag: 'VAT RECONCILED',
  });

  drawModernPageFooter(p, {
    footerNote:
      options?.footerNote ||
      'LUXUAR AUTOMOTIVE ATELIER KFT. | Andrassy ut 12, 1061 Budapest | luxurycarsrentcars@gmail.com',
    pageLabel: 'Page 1 of 1',
  });

  return p;
}

// ==============================================================
// 2. LUXURY RENTAL CONTRACT — STRICTLY TWO PAGES (A4)
// PAGE 1: RENTAL AGREEMENT
// PAGE 2: TERMS OF CUSTODY, VEHICLE CARE & SIGNATURES
// ==============================================================
function buildLuxuryContractPages(
  options?: LuxuryDocumentOptions,
  decodedImage?: DecodedPng | null,
  decodedLogo?: DecodedPng | null,
): { page1: string[]; page2: string[] } {
  const contractNumber = options?.contractNumber || 'CTR-2026-OFFICIAL';
  const reservationNumber = options?.reservationNumber || 'RES-OFFICIAL';
  const custodyStatus = (options?.paymentStatus || 'ACTIVE IN CUSTODY').toUpperCase();
  const rentalDays = options?.rentalDays || 1;

  // -------------------------------------------------------------
  // CONTRACT PAGE 1: RENTAL AGREEMENT
  // -------------------------------------------------------------
  const p1: string[] = [];

  drawModernDocumentHeader(p1, {
    kicker: 'VEHICLE CUSTODY & HIRE CONTRACT',
    title: 'OFFICIAL RENTAL AGREEMENT',
    refLine: `Issued ${fmtDateOnly(options?.issuedAt || options?.pickupAt)}  |  Budapest Flagship Showroom`,
    isDemo: options?.isDemo,
  });

  // Compact Contract Reference Strip
  drawRoundedRect(p1, 44, 708, 507, 28, 5, {
    fill: PDF_PALETTE.studioBg,
    stroke: PDF_PALETTE.studioBorder,
    lineWidth: 0.7,
  });
  drawText(p1, 58, 719, 'CONTRACT', {
    font: '/F2',
    size: 6.2,
    color: PDF_PALETTE.modernGold,
    charSpace: 0.6,
  });
  drawText(p1, 108, 719, contractNumber, {
    font: '/F5',
    size: 8.1,
    color: PDF_PALETTE.modernInk,
  });
  drawText(p1, 232, 719, 'DOSSIER REF', {
    font: '/F2',
    size: 6.2,
    color: PDF_PALETTE.modernGold,
    charSpace: 0.6,
  });
  drawText(p1, 294, 719, reservationNumber, {
    font: '/F5',
    size: 8.1,
    color: PDF_PALETTE.modernInk,
  });
  drawDotBadgePill(p1, 539, 715.5, custodyStatus, {
    align: 'right',
    fill: PDF_PALETTE.emeraldPillBg,
    border: PDF_PALETTE.emeraldPillBorder,
    textColor: PDF_PALETTE.emeraldPillText,
    dotColor: PDF_PALETTE.emeraldDot,
  });

  // Open White Vehicle Custody Card (zero black box behind the car)
  const catParts: string[] = [];
  if (options?.vehicleCategory) catParts.push(options.vehicleCategory.toUpperCase());
  if (options?.vehicleYear) catParts.push(String(options.vehicleYear));

  drawPorcelainVehicleCard(p1, 44, 594, 507, 102, {
    vehicleName: (options?.vehicleName || 'OFFICIAL FLEET ASSET').toUpperCase(),
    categoryLabel: catParts.length > 0 ? catParts.join(' / ') : 'CUSTODY VEHICLE',
    plateLabel: `PLATE: ${options?.licensePlate || 'LC-OFFICIAL'}`,
    vinLabel: `VIN: ${options?.vin || 'VERIFIED ON FILE'}`,
    pickupDate: fmtDate(options?.pickupAt),
    returnDate: fmtDate(options?.returnAt),
    showroomLine: cleanShowroom(options?.pickupLocation),
    termOrValue: `${rentalDays} Days  |  EUR ${fmtMoney(options?.dailyPrice)} / day`,
    decodedImage,
    decodedLogo,
  });

  // Two-column Parties & Handover Logistics Cards (y = 456..580)
  drawRoundedRect(p1, 44, 456, 246, 124, 6, {
    fill: PDF_PALETTE.white,
    stroke: PDF_PALETTE.studioBorder,
    lineWidth: 0.75,
  });
  drawText(p1, 58, 562, '01  REGISTERED HIRER & OPERATORS', {
    font: '/F2',
    size: 6.4,
    color: PDF_PALETTE.modernGold,
    charSpace: 0.6,
  });
  const hirerName = options?.customerName || 'Valued Private Client';
  drawText(p1, 58, 543, hirerName, {
    font: '/F2',
    size: fitFontSize(hirerName, '/F2', 11.2, 8.2, 218),
    color: PDF_PALETTE.modernInk,
  });
  const hirerEmail = options?.customerEmail || 'Verified Client Profile';
  drawText(p1, 58, 529, hirerEmail, {
    font: '/F1',
    size: fitFontSize(hirerEmail, '/F1', 7.5, 6.2, 218),
    color: PDF_PALETTE.modernSlate,
  });
  drawText(p1, 58, 517, `Tel: ${options?.customerPhone || 'Showroom Concierge'}`, {
    font: '/F1',
    size: 7.4,
    color: PDF_PALETTE.modernMuted,
  });
  drawLine(p1, 58, 505, 276, 505, PDF_PALETTE.studioHairline, 0.55);
  drawText(p1, 58, 491, 'AUTHORIZED OPERATORS', {
    font: '/F2',
    size: 5.9,
    color: PDF_PALETTE.modernMuted,
    charSpace: 0.5,
  });
  drawText(p1, 58, 479, truncate(options?.authorizedDrivers || hirerName, 32), {
    font: '/F2',
    size: 8.1,
    color: PDF_PALETTE.modernInk,
  });
  drawText(p1, 58, 466, "Licence Credentials: Verified on File (EU/Int'l)", {
    font: '/F1',
    size: 7.0,
    color: PDF_PALETTE.emeraldPillText,
  });

  drawRoundedRect(p1, 305, 456, 246, 124, 6, {
    fill: PDF_PALETTE.white,
    stroke: PDF_PALETTE.studioBorder,
    lineWidth: 0.75,
  });
  drawText(p1, 319, 562, '02  HANDOVER LOGISTICS & POLICY', {
    font: '/F2',
    size: 6.4,
    color: PDF_PALETTE.modernGold,
    charSpace: 0.6,
  });
  drawText(p1, 319, 545, 'COLLECTION HANDOVER', {
    font: '/F2',
    size: 5.9,
    color: PDF_PALETTE.modernMuted,
    charSpace: 0.45,
  });
  drawText(p1, 319, 533, `${fmtDate(options?.pickupAt)}  |  ${cleanShowroom(options?.pickupLocation)}`, {
    font: '/F2',
    size: fitFontSize(`${fmtDate(options?.pickupAt)}  |  ${cleanShowroom(options?.pickupLocation)}`, '/F2', 7.6, 6.2, 218),
    color: PDF_PALETTE.modernInk,
  });
  drawText(p1, 319, 515, 'SCHEDULED RETURN', {
    font: '/F2',
    size: 5.9,
    color: PDF_PALETTE.modernMuted,
    charSpace: 0.45,
  });
  drawText(p1, 319, 503, `${fmtDate(options?.returnAt)}  |  ${cleanShowroom(options?.dropoffLocation)}`, {
    font: '/F2',
    size: fitFontSize(`${fmtDate(options?.returnAt)}  |  ${cleanShowroom(options?.dropoffLocation)}`, '/F2', 7.6, 6.2, 218),
    color: PDF_PALETTE.modernInk,
  });
  drawLine(p1, 319, 491, 537, 491, PDF_PALETTE.studioHairline, 0.55);
  drawText(p1, 319, 478, `Mileage: ${options?.mileageAllowance || '250 km/day included'}`, {
    font: '/F2',
    size: 7.3,
    color: PDF_PALETTE.modernSlate,
  });
  drawText(p1, 319, 466, `Fuel Policy: ${options?.fuelPolicy || 'Full-to-Full (98 Octane RON)'}`, {
    font: '/F1',
    size: 7.2,
    color: PDF_PALETTE.modernGold,
  });

  // Section 03: Financial Settlement & Deposit Strip (y = 344..442)
  drawRoundedRect(p1, 44, 344, 507, 98, 6, {
    fill: PDF_PALETTE.studioBg,
    stroke: PDF_PALETTE.studioBorder,
    lineWidth: 0.75,
  });
  drawText(p1, 58, 424, '03  FINANCIAL SETTLEMENT & SECURITY GUARANTEE', {
    font: '/F2',
    size: 6.6,
    color: PDF_PALETTE.modernGold,
    charSpace: 0.65,
  });

  const kpis: Array<{
    x: number;
    label: string;
    value: string;
    sub: string;
    color?: readonly [number, number, number];
  }> = [
    {
      x: 58,
      label: 'DAILY HIRE RATE',
      value: `EUR ${fmtMoney(options?.dailyPrice)}`,
      sub: 'per 24-hour cycle',
    },
    {
      x: 184,
      label: 'TOTAL RENTAL HIRE',
      value: `EUR ${fmtMoney(options?.totalAmount)}`,
      sub: 'inclusive of VAT',
    },
    {
      x: 314,
      label: 'SECURITY DEPOSIT HOLD',
      value: `EUR ${fmtMoney(options?.depositAmount)}`,
      sub: 'card pre-authorization',
      color: PDF_PALETTE.modernGold,
    },
    {
      x: 446,
      label: 'SETTLEMENT STATUS',
      value: options?.paymentStatus || 'Reconciled',
      sub: 'escrow verified',
      color: PDF_PALETTE.emeraldPillText,
    },
  ];

  kpis.forEach((kpi) => {
    drawText(p1, kpi.x, 405, kpi.label, {
      font: '/F2',
      size: 6.0,
      color: PDF_PALETTE.modernMuted,
      charSpace: 0.4,
    });
    drawText(p1, kpi.x, 388, kpi.value, {
      font: '/F2',
      size: fitFontSize(kpi.value, '/F2', 11.2, 7.6, 98),
      color: kpi.color ?? PDF_PALETTE.modernInk,
    });
    drawText(p1, kpi.x, 375, kpi.sub, {
      font: '/F1',
      size: 6.9,
      color: PDF_PALETTE.modernMuted,
    });
  });

  drawLine(p1, 58, 364, 537, 364, PDF_PALETTE.studioHairline, 0.55);
  drawText(p1, 58, 353, 'Security deposit is held separately from rental fees and released automatically upon return inspection.', {
    font: '/F1',
    size: 7.0,
    color: PDF_PALETTE.modernSlate,
  });

  // Section 04: Concise Departure Handover Checklist (y = 216..328)
  drawText(p1, 44, 318, '04  DEPARTURE HANDOVER PROTOCOL', {
    font: '/F2',
    size: 6.8,
    color: PDF_PALETTE.modernGold,
    charSpace: 0.75,
  });

  drawRoundedRect(p1, 44, 224, 507, 84, 6, {
    fill: PDF_PALETTE.white,
    stroke: PDF_PALETTE.studioBorder,
    lineWidth: 0.75,
  });

  const protocols = [
    'Digital photographic telemetry records exterior bodywork, wheels, mileage, and fuel state at handover.',
    'Only the verified registered hirer and approved operators in Section 01 may drive the vehicle.',
    'Comprehensive luxury fleet protection and 24/7 concierge support apply per covenants on Page 2.',
  ];
  protocols.forEach((line, idx) => {
    const py = 288 - idx * 23;
    drawRect(p1, 58, py + 2.5, 3.5, 3.5, { fill: PDF_PALETTE.modernGoldLine });
    drawText(p1, 70, py, line, {
      font: '/F1',
      size: 7.7,
      color: PDF_PALETTE.modernSlate,
    });
  });

  // Bottom custody summary badge row above footer
  drawCircle(p1, 50, 96, 6, { fill: PDF_PALETTE.emeraldPillBg, stroke: PDF_PALETTE.emeraldPillBorder, lineWidth: 0.7 });
  drawCheckmarkIcon(p1, 50, 96, 0.72, PDF_PALETTE.emeraldPillText, 1.15);
  drawText(p1, 62, 93.5, 'Binding Custody Agreement (Page 1 of 2)', {
    font: '/F2',
    size: 8.1,
    color: PDF_PALETTE.modernInk,
  });
  drawText(p1, 44, 80, 'Legal covenants, insurance liability, and mutual signature execution appear on Page 2.', {
    font: '/F1',
    size: 7.0,
    color: PDF_PALETTE.modernMuted,
  });
  drawModernTreasuryBadge(p1, 551, 76, {
    statusTag: 'CUSTODY RECORD',
  });

  drawModernPageFooter(p1, {
    footerNote:
      options?.footerNote || 'LUXUAR | PREMIUM CAR RENTAL | Andrassy ut 12, 1061 Budapest | luxurycarsrentcars@gmail.com',
    pageLabel: 'Page 1 of 2',
  });

  // -------------------------------------------------------------
  // CONTRACT PAGE 2: TERMS OF CUSTODY, VEHICLE CARE & SIGNATURES
  // -------------------------------------------------------------
  const p2: string[] = [];

  drawModernDocumentHeader(p2, {
    kicker: 'LUXUAR RENTAL COVENANTS',
    title: 'TERMS OF CUSTODY, VEHICLE CARE & SIGNATURES',
    refLine: `${contractNumber}  |  ${reservationNumber}  |  Binding Covenants`,
    isDemo: options?.isDemo,
  });

  let y2 = 720;
  const contractTerms = [
    '1. VEHICLE CUSTODY & HANDOVER INSPECTION: Delivered in immaculate mechanical and cosmetic condition; digital handover photos establish the return benchmark.',
    '2. OPERATING RESTRICTIONS & TRACK PROHIBITION: Public road operation by listed verified drivers only. Track use, racing, sub-leasing, and off-road use void coverage.',
    '3. INSURANCE & LIABILITY LIMITS: Comprehensive luxury fleet insurance applies with agreed client deductible. Excludes gross negligence, DUI, unauthorized drivers, or track use.',
    '4. SECURITY DEPOSIT PRE-AUTHORIZATION: Held independently throughout custody and released upon clean return inspection, less verified damage, wear, or deficits.',
    '5. FUEL & BATTERY CONDITION: Return with equivalent fuel (min. 98 Octane RON) or charge (80%+ SOC) recorded at collection; shortfalls settle at showroom tariff.',
    '6. TRAFFIC FINES, TOLLS & RETURN PUNCTUALITY: Hirer assumes full liability for all traffic, parking, and toll infractions. Delays over 60 minutes incur daily surcharges.',
  ];

  const termsToRender = options?.terms?.length ? options.terms : contractTerms;

  for (const term of termsToRender) {
    if (y2 < 310) break;
    const colonIdx = term.indexOf(':');
    if (colonIdx > 0 && colonIdx < 68) {
      const heading = term.slice(0, colonIdx + 1).trim();
      const body = term.slice(colonIdx + 1).trim();
      drawText(p2, 44, y2, heading, {
        font: '/F2',
        size: 8.3,
        color: PDF_PALETTE.modernInk,
      });
      y2 -= 15;
      const bodyLines = wrapText(body, '/F1', 8.0, 507);
      for (const bLine of bodyLines) {
        if (y2 < 300) break;
        drawText(p2, 44, y2, bLine, {
          font: '/F1',
          size: 8.0,
          color: PDF_PALETTE.modernSlate,
        });
        y2 -= 13.5;
      }
    } else {
      const allLines = wrapText(term, '/F1', 8.0, 507);
      allLines.forEach((line, idx) => {
        if (y2 < 300) return;
        drawText(p2, 44, y2, line, {
          font: idx === 0 ? '/F2' : '/F1',
          size: idx === 0 ? 8.3 : 8.0,
          color: idx === 0 ? PDF_PALETTE.modernInk : PDF_PALETTE.modernSlate,
        });
        y2 -= 13.5;
      });
    }
    drawLine(p2, 44, y2 - 4, 551, y2 - 4, PDF_PALETTE.studioHairline, 0.5);
    y2 -= 24;
  }

  // Formal Custody Acknowledgement Card (y = 226..278)
  drawRoundedRect(p2, 44, 226, 507, 52, 6, {
    fill: PDF_PALETTE.studioBg,
    stroke: PDF_PALETTE.studioBorder,
    lineWidth: 0.75,
  });
  drawRect(p2, 44, 234, 3, 36, { fill: PDF_PALETTE.modernGoldLine });
  drawText(p2, 58, 261, 'FORMAL CUSTODY ACKNOWLEDGEMENT & EXECUTION', {
    font: '/F2',
    size: 7.4,
    color: PDF_PALETTE.modernInk,
    charSpace: 0.4,
  });
  drawText(p2, 58, 246, 'I confirm receipt of the vehicle in inspected condition and accept all custody, deductible, and security deposit covenants.', {
    font: '/F1',
    size: 7.3,
    color: PDF_PALETTE.modernSlate,
  });
  drawText(p2, 58, 235, `Signed electronically under Dossier ${reservationNumber} (${contractNumber}).`, {
    font: '/F1',
    size: 6.9,
    color: PDF_PALETTE.modernMuted,
  });

  // Mutual Signatures & Showroom Validation Block (y = 94..210)
  drawRoundedRect(p2, 44, 94, 507, 116, 6, {
    fill: PDF_PALETTE.white,
    stroke: PDF_PALETTE.studioBorder,
    lineWidth: 0.75,
  });

  // Column 1: Client
  drawText(p2, 58, 190, 'AUTHORIZED HIRER / CLIENT', {
    font: '/F2',
    size: 6.4,
    color: PDF_PALETTE.modernGold,
    charSpace: 0.5,
  });
  const sigClient = options?.customerName || 'Valued Client';
  drawText(p2, 58, 173, sigClient, {
    font: '/F2',
    size: fitFontSize(sigClient, '/F2', 10.2, 8.0, 178),
    color: PDF_PALETTE.modernInk,
  });
  drawDotBadgePill(p2, 58, 152, 'ELECTRONICALLY SIGNED', {
    fill: PDF_PALETTE.emeraldPillBg,
    border: PDF_PALETTE.emeraldPillBorder,
    textColor: PDF_PALETTE.emeraldPillText,
    dotColor: PDF_PALETTE.emeraldDot,
    height: 13.5,
    fontSize: 5.7,
  });
  drawLine(p2, 58, 120, 234, 120, PDF_PALETTE.studioBorder, 0.75);
  drawText(p2, 58, 108, 'Client Signature & Handover Date', {
    font: '/F1',
    size: 6.9,
    color: PDF_PALETTE.modernMuted,
  });

  // Column 2: Showroom Agent
  drawText(p2, 260, 190, 'SHOWROOM HANDOVER DESK', {
    font: '/F2',
    size: 6.4,
    color: PDF_PALETTE.modernGold,
    charSpace: 0.5,
  });
  drawText(p2, 260, 173, 'Showroom Concierge Agent', {
    font: '/F2',
    size: 9.2,
    color: PDF_PALETTE.modernInk,
  });
  drawDotBadgePill(p2, 260, 152, 'HANDOVER APPROVED', {
    fill: PDF_PALETTE.emeraldPillBg,
    border: PDF_PALETTE.emeraldPillBorder,
    textColor: PDF_PALETTE.emeraldPillText,
    dotColor: PDF_PALETTE.emeraldDot,
    height: 13.5,
    fontSize: 5.7,
  });
  drawLine(p2, 260, 120, 424, 120, PDF_PALETTE.studioBorder, 0.75);
  drawText(p2, 260, 108, 'Agent Signature & Showroom Seal', {
    font: '/F1',
    size: 6.9,
    color: PDF_PALETTE.modernMuted,
  });

  // Column 3: Clean Geometric Showroom Validation Seal
  drawRoundedRect(p2, 446, 114, 90, 56, 5, {
    fill: PDF_PALETTE.studioBg,
    stroke: PDF_PALETTE.modernGoldLine,
    lineWidth: 0.9,
  });
  drawRoundedRect(p2, 449, 117, 84, 50, 4, {
    stroke: PDF_PALETTE.studioBorder,
    lineWidth: 0.55,
  });
  drawText(p2, 491, 149, 'SHOWROOM', {
    font: '/F2',
    size: 7.4,
    color: PDF_PALETTE.modernGold,
    align: 'center',
    charSpace: 0.6,
  });
  drawText(p2, 491, 137, 'VALIDATION', {
    font: '/F2',
    size: 7.4,
    color: PDF_PALETTE.modernInk,
    align: 'center',
    charSpace: 0.6,
  });
  drawText(p2, 491, 125, 'HANDOVER DESK', {
    font: '/F1',
    size: 5.6,
    color: PDF_PALETTE.modernMuted,
    align: 'center',
  });

  drawModernPageFooter(p2, {
    footerNote:
      options?.footerNote || 'LUXUAR | PREMIUM CAR RENTAL | Andrassy ut 12, 1061 Budapest | luxurycarsrentcars@gmail.com',
    pageLabel: 'Page 2 of 2',
  });

  return { page1: p1, page2: p2 };
}

// ==============================================================
// 4. MAIN DISPATCHER & PDF OBJECT COMPOSER
// ==============================================================
export function createLuxuryPdf(
  title: string,
  subtitle: string,
  lines: string[] = [],
  options?: LuxuryDocumentOptions,
): Buffer {
  const isInvoice = title.toUpperCase().includes('INVOICE');
  const isReceipt = title.toUpperCase().includes('RECEIPT');

  const image = options?.imageBuffer ? decodePngSafe(options.imageBuffer) : null;
  const brandLogo = options?.brandLogoBuffer ? decodePngSafe(options.brandLogoBuffer) : null;

  let page1Commands: string[] = [];
  let page2Commands: string[] | null = null;

  if (isInvoice) {
    page1Commands = buildLuxuryInvoicePage(options, image, brandLogo);
  } else if (isReceipt) {
    page1Commands = buildLuxuryReceiptPage(title, subtitle, lines, options, image, brandLogo);
  } else {
    const { page1, page2 } = buildLuxuryContractPages(options, image, brandLogo);
    page1Commands = page1;
    page2Commands = page2;
  }

  return composeLuxuryPdfBuffer(page1Commands, page2Commands, image, brandLogo);
}

export function createLuxuryInvoicePdf(options: LuxuryDocumentOptions): Buffer {
  return createLuxuryPdf('COMMERCIAL RENTAL INVOICE', 'Commercial Rental Invoice & Settlement Record', [], options);
}

export function createLuxuryContractPdf(options: LuxuryDocumentOptions): Buffer {
  return createLuxuryPdf('OFFICIAL RENTAL AGREEMENT', 'Official Custody & High-Performance Vehicle Hire Agreement', [], options);
}

export function createLuxuryReceiptPdf(options: LuxuryDocumentOptions): Buffer {
  return createLuxuryPdf('OFFICIAL PAYMENT RECEIPT', 'Verified Payment Transaction Record', [], options);
}
