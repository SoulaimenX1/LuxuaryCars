import {
  cleanShowroom,
  fmtDate,
  fmtDateOnly,
  fmtMoney,
  truncate,
  type DecodedPng,
  type LuxuryDocumentOptions,
} from './luxury-pdf-primitives.js';
import {
  computeReceiptDigest,
  drawCheckmarkIcon,
  drawCircle,
  drawDotBadgePill,
  drawLine,
  drawModernDocumentHeader,
  drawModernPageFooter,
  drawModernTreasuryBadge,
  drawPorcelainVehicleCard,
  drawRoundedRect,
  drawText,
  fitFontSize,
  PDF_PALETTE,
  type Rgb,
} from './luxury-pdf-drawing.js';

function parseMoney(value: string | number | undefined | null): number {
  if (value === undefined || value === null || value === '') return 0;
  const parsed =
    typeof value === 'number'
      ? value
      : parseFloat(String(value).replace(/[^0-9.-]/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
}

interface DotStatusStyle {
  label: string;
  fill: Rgb;
  border: Rgb;
  text: Rgb;
  dot: Rgb;
}

function formatShortMethod(options?: LuxuryDocumentOptions): string {
  if (options?.isDemo) return 'Demo Mode';
  const raw = (options?.paymentMethod || 'Card (Stripe)').trim();
  const upper = raw.toUpperCase();
  const provider = (options?.provider || '').toLowerCase();

  if (provider === 'stripe' || upper.includes('STRIPE')) return 'Card (Stripe)';
  if (provider === 'manual_agency' || upper.includes('AGENCY')) {
    if (upper.includes('CARD') || upper.includes('POS')) return 'Agency POS Card';
    if (upper.includes('BANK') || upper.includes('WIRE')) return 'Agency Bank Wire';
    return 'Agency Cash';
  }
  if (upper.includes('BANK') || upper.includes('WIRE')) return 'Bank Transfer';
  if (upper.includes('CASH')) return 'Counter Cash';
  return truncate(raw, 24);
}

function drawModernHeader(
  p: string[],
  opts: {
    title: string;
    refLine: string;
    isDemo?: boolean;
  },
) {
  drawModernDocumentHeader(p, {
    kicker: 'OFFICIAL PAYMENT RECEIPT',
    title: opts.title,
    refLine: opts.refLine,
    isDemo: opts.isDemo,
  });
}

function drawHeroAndClientBlock(
  p: string[],
  options: LuxuryDocumentOptions | undefined,
  opts: {
    amountLabel: string;
    amountDisplay: string;
    methodSubline: string;
    statusBadge: DotStatusStyle;
    partyLabel: string;
    contractDisplay: string;
    txReference: string;
  },
) {
  // Left soft porcelain studio summary card (x: 44..294, y: 644..734)
  drawRoundedRect(p, 44, 644, 250, 90, 6, {
    fill: PDF_PALETTE.studioBg,
    stroke: PDF_PALETTE.studioBorder,
    lineWidth: 0.75,
  });

  drawText(p, 58, 715, opts.amountLabel, {
    font: '/F2',
    size: 6.5,
    color: PDF_PALETTE.modernMuted,
    charSpace: 0.7,
  });

  drawDotBadgePill(p, 282, 711, opts.statusBadge.label, {
    align: 'right',
    height: 14,
    fontSize: 5.8,
    fill: opts.statusBadge.fill,
    border: opts.statusBadge.border,
    textColor: opts.statusBadge.text,
    dotColor: opts.statusBadge.dot,
  });

  const amtSize = fitFontSize(opts.amountDisplay, '/F2', 21, 15, 224);
  drawText(p, 58, 682, opts.amountDisplay, {
    font: '/F2',
    size: amtSize,
    color: PDF_PALETTE.modernInk,
  });

  drawText(p, 58, 663, truncate(opts.methodSubline, 40), {
    font: '/F1',
    size: 7.3,
    color: PDF_PALETTE.modernSlate,
  });

  // Right open client & reference column (x: 314..551)
  const rx = 314;
  const rEnd = 551;

  drawText(p, rx, 723, opts.partyLabel, {
    font: '/F2',
    size: 6.4,
    color: PDF_PALETTE.modernGold,
    charSpace: 0.7,
  });

  const name = options?.customerName || 'Valued Private Client';
  drawText(p, rx, 709, name, {
    font: '/F2',
    size: fitFontSize(name, '/F2', 9.8, 8, 235),
    color: PDF_PALETTE.modernInk,
  });

  const emailText = options?.customerEmail || 'Verified LUXUAR Client Profile';
  drawText(p, rx, 697, truncate(emailText, 44), {
    font: '/F1',
    size: fitFontSize(emailText, '/F1', 7.3, 6.2, 236),
    color: PDF_PALETTE.modernSlate,
  });

  let infoY = 686;
  if (options?.customerPhone) {
    drawText(p, rx, infoY, options.customerPhone, {
      font: '/F1',
      size: 7.2,
      color: PDF_PALETTE.modernMuted,
    });
    infoY -= 10;
  }

  if (options?.customerAddress) {
    drawText(p, rx, infoY, truncate(options.customerAddress, 48), {
      font: '/F1',
      size: 6.9,
      color: PDF_PALETTE.modernMuted,
    });
  }

  drawLine(p, rx, 668, rEnd, 668, PDF_PALETTE.studioHairline, 0.7);

  drawText(p, rx, 657, 'Contract', {
    font: '/F1',
    size: 7.2,
    color: PDF_PALETTE.modernMuted,
  });
  drawText(p, rEnd, 657, opts.contractDisplay, {
    font: '/F2',
    size: 7.3,
    color: PDF_PALETTE.modernInk,
    align: 'right',
  });

  drawText(p, rx, 646, 'Reference', {
    font: '/F1',
    size: 7.2,
    color: PDF_PALETTE.modernMuted,
  });
  const refFit = fitFontSize(opts.txReference, '/F4', 6.8, 5.4, 178);
  drawText(p, rEnd, 646, opts.txReference, {
    font: '/F4',
    size: refFit,
    color: PDF_PALETTE.modernSlate,
    align: 'right',
  });
}

function drawModernFooterBlock(
  p: string[],
  options: LuxuryDocumentOptions | undefined,
  opts: {
    seed: string;
    verifiedBy: string;
    sealTag: string;
    accentColor?: Rgb;
  },
) {
  drawLine(p, 44, 152, 551, 152, PDF_PALETTE.studioHairline, 0.7);

  const digest = options?.verificationCode || computeReceiptDigest(opts.seed);

  drawCircle(p, 50, 128, 6, { fill: PDF_PALETTE.emeraldPillBg, stroke: PDF_PALETTE.emeraldPillBorder, lineWidth: 0.7 });
  drawCheckmarkIcon(p, 50, 128, 0.72, PDF_PALETTE.emeraldPillText, 1.15);

  drawText(p, 62, 125.5, 'Verified Financial Ledger Record', {
    font: '/F2',
    size: 7.8,
    color: PDF_PALETTE.modernInk,
  });

  drawText(
    p,
    44,
    111,
    `Verify: ${digest}  |  ID: ${options?.paymentId || 'LEDGER-OFFICIAL'}`,
    { font: '/F4', size: 6.7, color: PDF_PALETTE.modernMuted },
  );

  drawText(
    p,
    44,
    98,
    options?.paymentNotes
      ? `Note: ${truncate(options.paymentNotes, 58)}  |  Verified by ${truncate(opts.verifiedBy, 24)}`
      : `Verified by ${truncate(opts.verifiedBy, 28)}  |  Concierge: luxurycarsrentcars@gmail.com`,
    { font: '/F1', size: 7.0, color: PDF_PALETTE.modernSlate },
  );

  drawModernTreasuryBadge(p, 551, 98, {
    statusTag: opts.sealTag,
    accentColor: opts.accentColor,
  });

  drawModernPageFooter(p, {
    footerNote:
      options?.footerNote ||
      'LUXUAR Automotive Atelier Kft.  |  Andrassy ut 12, 1061 Budapest  |  luxurycarsrentcars@gmail.com',
    pageLabel: 'Page 1 of 1',
  });
}

/**
 * Render the modern 1-Page A4 Rental Payment Receipt
 * (also handles Additional Charge and Rental Refund receipts).
 */
function buildRentalReceiptPage(
  options: LuxuryDocumentOptions | undefined,
  decodedImage?: DecodedPng | null,
  decodedLogo?: DecodedPng | null,
): string[] {
  const p: string[] = [];
  const currency = (options?.currency || 'EUR').toUpperCase();
  const typeNorm = (options?.paymentType || 'rental_payment').toLowerCase();
  const isRefund = typeNorm === 'refund';
  const isCharge = typeNorm === 'charge_payment';

  const txAmount = parseMoney(options?.transactionAmount ?? options?.totalAmount);
  const rentalTotal = parseMoney(options?.rentalTotalAmount ?? options?.totalAmount ?? txAmount);
  const addCharges = parseMoney(options?.additionalChargesAmount);
  const totalWithCharges = rentalTotal + addCharges;
  const cumulativePaid = parseMoney(
    options?.rentalPaidAmount ?? (isRefund ? 0 : txAmount),
  );
  const balanceDue =
    options?.rentalBalanceDue !== undefined
      ? parseMoney(options.rentalBalanceDue)
      : Math.max(0, totalWithCharges - cumulativePaid);

  const depositRequired = parseMoney(options?.depositAmount);
  const depositReceived = parseMoney(
    options?.depositReceivedAmount ??
      (options?.depositStatus === 'held' || options?.depositStatus === 'released'
        ? depositRequired
        : 0),
  );
  const depositStatusRaw = (options?.depositStatus || '').toLowerCase();

  const reservationNumber = options?.reservationNumber || 'RES-OFFICIAL';
  const receiptRef =
    options?.receiptNumber ||
    (options?.paymentId
      ? `REC-${options.paymentId.slice(0, 8).toUpperCase()}`
      : options?.contractNumber && !options.contractNumber.startsWith('pi_')
        ? options.contractNumber
        : `REC-${reservationNumber}`);
  const txReference =
    options?.paymentReference ||
    (options?.contractNumber && options.contractNumber !== receiptRef
      ? options.contractNumber
      : reservationNumber);
  const contractDisplay =
    options?.contractNumber && !options.contractNumber.startsWith('pi_')
      ? options.contractNumber
      : 'At Handover';

  const shortMethod = formatShortMethod(options);
  const txTimestamp = fmtDate(options?.paidAt || options?.pickupAt || options?.issuedAt);
  const txDateOnly = fmtDateOnly(options?.paidAt || options?.pickupAt || options?.issuedAt);
  const verifiedBy =
    options?.recordedBy ||
    (shortMethod.includes('Stripe') ? 'Stripe Gateway' : 'LUXUAR Treasury');

  let statusBadge: DotStatusStyle;
  if (isRefund) {
    statusBadge = {
      label: 'REFUND DISBURSED',
      fill: PDF_PALETTE.tealPillBg,
      border: PDF_PALETTE.tealPillBorder,
      text: PDF_PALETTE.tealPillText,
      dot: PDF_PALETTE.tealDot,
    };
  } else if (balanceDue > 0.01) {
    statusBadge = {
      label: 'PARTIAL SETTLEMENT',
      fill: PDF_PALETTE.amberPillBg,
      border: PDF_PALETTE.amberPillBorder,
      text: PDF_PALETTE.amberPillText,
      dot: PDF_PALETTE.amberDot,
    };
  } else {
    statusBadge = {
      label: 'SETTLED & RECONCILED',
      fill: PDF_PALETTE.emeraldPillBg,
      border: PDF_PALETTE.emeraldPillBorder,
      text: PDF_PALETTE.emeraldPillText,
      dot: PDF_PALETTE.emeraldDot,
    };
  }

  const title = isRefund
    ? 'PAYMENT REFUND RECEIPT'
    : isCharge
      ? 'ADDITIONAL CHARGE RECEIPT'
      : 'RENTAL PAYMENT RECEIPT';

  // 1. Editorial Light Header
  drawModernHeader(p, {
    title,
    refLine: `${receiptRef}  |  ${reservationNumber}  |  ${txDateOnly}`,
    isDemo: options?.isDemo,
  });

  // 2. Hero Summary Card & Client Column
  drawHeroAndClientBlock(p, options, {
    amountLabel: isRefund ? 'REFUND DISBURSED' : 'AMOUNT PAID',
    amountDisplay: `${isRefund ? '-' : ''}${currency} ${fmtMoney(txAmount)}`,
    methodSubline: `${shortMethod}  |  ${txTimestamp}`,
    statusBadge,
    partyLabel: 'BILLED TO',
    contractDisplay,
    txReference,
  });

  // 3. Porcelain Studio Vehicle Card (y: 532..634, h=102)
  const categoryStr = [
    (options?.vehicleCategory || 'PRESTIGE FLEET').toUpperCase(),
    options?.vehicleYear ? String(options.vehicleYear) : '',
    options?.vehicleColor ? options.vehicleColor.toUpperCase() : '',
  ]
    .filter(Boolean)
    .join('  /  ');
  const rentalDays = options?.rentalDays || 1;
  drawPorcelainVehicleCard(p, 44, 526, 507, 102, {
    vehicleName: options?.vehicleName || 'Registered Showroom Vehicle',
    categoryLabel: categoryStr,
    plateLabel: options?.licensePlate || 'LC-OFFICIAL',
    vinLabel: `VIN: ${options?.vin || 'Verified on Dossier'}`,
    pickupDate: fmtDate(options?.pickupAt),
    returnDate: fmtDate(options?.returnAt),
    showroomLine: cleanShowroom(options?.pickupLocation),
    termOrValue: options?.dailyPrice
      ? `${currency} ${fmtMoney(options.dailyPrice)} / day (${rentalDays}d)`
      : `${rentalDays} ${rentalDays === 1 ? 'Day' : 'Days'}`,
    decodedImage,
    decodedLogo,
  });

  // 4. Modern Charge Breakdown Table (y: 230..514)
  drawText(p, 44, 505, 'PAYMENT BREAKDOWN', {
    font: '/F2',
    size: 6.8,
    color: PDF_PALETTE.modernGold,
    charSpace: 0.8,
  });

  drawRoundedRect(p, 44, 476, 507, 20, 3.5, {
    fill: PDF_PALETTE.studioHeaderRow,
  });
  drawText(p, 54, 483, 'DESCRIPTION', { font: '/F2', size: 6.6, color: PDF_PALETTE.modernMuted });
  drawText(p, 355, 483, 'RATE', { font: '/F2', size: 6.6, color: PDF_PALETTE.modernMuted, align: 'right' });
  drawText(p, 428, 483, 'QTY', { font: '/F2', size: 6.6, color: PDF_PALETTE.modernMuted, align: 'right' });
  drawText(p, 541, 483, 'AMOUNT', { font: '/F2', size: 6.6, color: PDF_PALETTE.modernMuted, align: 'right' });

  const extrasNum = parseMoney(options?.extrasAmount);
  const deliveryNum = parseMoney(options?.deliveryFee);
  const discountNum = parseMoney(options?.discountAmount);
  const dailyNum = parseMoney(options?.dailyPrice);
  const computedBase =
    dailyNum > 0
      ? dailyNum * rentalDays
      : Math.max(0, rentalTotal - extrasNum - deliveryNum + discountNum);

  const items: {
    desc: string;
    rate: string;
    qty: string;
    amount: string;
    color?: Rgb;
  }[] = [
    {
      desc: `Vehicle Hire - ${truncate(options?.vehicleName || 'Fleet Vehicle', 34)}`,
      rate: dailyNum > 0 ? `${currency} ${fmtMoney(dailyNum)}` : 'Agreed',
      qty: `${rentalDays} ${rentalDays === 1 ? 'day' : 'days'}`,
      amount: `${currency} ${fmtMoney(computedBase)}`,
    },
  ];
  if (extrasNum > 0) {
    items.push({
      desc: 'Concierge Extras & Protection',
      rate: 'Package',
      qty: '1',
      amount: `${currency} ${fmtMoney(extrasNum)}`,
    });
  }
  if (deliveryNum > 0) {
    items.push({
      desc: 'Vehicle Delivery',
      rate: 'Flat Fee',
      qty: '1',
      amount: `${currency} ${fmtMoney(deliveryNum)}`,
    });
  }
  if (discountNum > 0) {
    items.push({
      desc: `Promo Discount (${options?.promotionCode || 'PRIVILEGE'})`,
      rate: 'Credit',
      qty: '1',
      amount: `-${currency} ${fmtMoney(discountNum)}`,
      color: PDF_PALETTE.emeraldPillText,
    });
  }
  if (addCharges > 0) {
    items.push({
      desc: 'Additional Return Charges',
      rate: 'Inspection',
      qty: String(options?.additionalChargesCount || 1),
      amount: `${currency} ${fmtMoney(addCharges)}`,
      color: PDF_PALETTE.amberPillText,
    });
  }

  let rowY = 456;
  for (const item of items.slice(0, 5)) {
    drawText(p, 54, rowY, item.desc, {
      font: '/F1',
      size: 8.1,
      color: item.color ?? PDF_PALETTE.modernInk,
    });
    drawText(p, 355, rowY, item.rate, {
      font: '/F1',
      size: 7.7,
      color: item.color ?? PDF_PALETTE.modernSlate,
      align: 'right',
    });
    drawText(p, 428, rowY, item.qty, {
      font: '/F1',
      size: 7.7,
      color: item.color ?? PDF_PALETTE.modernSlate,
      align: 'right',
    });
    drawText(p, 541, rowY, item.amount, {
      font: '/F2',
      size: 8.2,
      color: item.color ?? PDF_PALETTE.modernInk,
      align: 'right',
    });
    drawLine(p, 44, rowY - 8, 551, rowY - 8, PDF_PALETTE.studioHairline, 0.5);
    rowY -= 23;
  }

  // Right-aligned summary totals with modern dark pill highlight
  const totTop = Math.min(rowY + 2, 316);
  const sumX = 312;
  const otherPaid = isRefund ? cumulativePaid : Math.max(0, cumulativePaid - txAmount);

  drawText(p, sumX, totTop, 'Rental Total', {
    font: '/F1',
    size: 7.8,
    color: PDF_PALETTE.modernMuted,
  });
  drawText(p, 541, totTop, `${currency} ${fmtMoney(totalWithCharges)}`, {
    font: '/F2',
    size: 8.2,
    color: PDF_PALETTE.modernInk,
    align: 'right',
  });

  let nextY = totTop - 15;
  if (otherPaid > 0.01) {
    drawText(p, sumX, nextY, isRefund ? 'Net Settled After Refund' : 'Prior Payments', {
      font: '/F1',
      size: 7.8,
      color: PDF_PALETTE.modernMuted,
    });
    drawText(p, 541, nextY, `${currency} ${fmtMoney(otherPaid)}`, {
      font: '/F1',
      size: 8.0,
      color: PDF_PALETTE.modernSlate,
      align: 'right',
    });
    nextY -= 15;
  }

  // Highlighted compact dark pill
  const barY = nextY - 22;
  drawRoundedRect(p, sumX - 10, barY, 551 - (sumX - 10), 24, 4, {
    fill: PDF_PALETTE.modernInk,
  });
  drawText(p, sumX, barY + 8.2, isRefund ? 'Refund Disbursed' : 'Amount Paid', {
    font: '/F2',
    size: 8.5,
    color: PDF_PALETTE.goldBright,
  });
  drawText(
    p,
    541,
    barY + 7.8,
    `${isRefund ? '-' : ''}${currency} ${fmtMoney(txAmount)}`,
    {
      font: '/F2',
      size: 10,
      color: PDF_PALETTE.white,
      align: 'right',
    },
  );

  drawText(p, sumX, barY - 14, 'Balance Due', {
    font: '/F1',
    size: 7.8,
    color: PDF_PALETTE.modernMuted,
  });
  drawText(p, 541, barY - 14, `${currency} ${fmtMoney(balanceDue)}`, {
    font: '/F2',
    size: 8.2,
    color: balanceDue > 0.01 ? PDF_PALETTE.amberPillText : PDF_PALETTE.emeraldPillText,
    align: 'right',
  });

  // 5. Clean 1-Line Deposit Cross-Reference Card (y: 174..208)
  drawRoundedRect(p, 44, 174, 507, 34, 5, {
    fill: PDF_PALETTE.studioSubtle,
    stroke: PDF_PALETTE.studioBorder,
    lineWidth: 0.7,
  });
  drawText(p, 56, 193, 'Security Deposit (Non-Revenue Escrow)', {
    font: '/F2',
    size: 7.7,
    color: PDF_PALETTE.modernInk,
  });
  drawText(
    p,
    56,
    182,
    `Required: ${currency} ${fmtMoney(depositRequired)}  |  Held in Escrow: ${currency} ${fmtMoney(depositReceived)}`,
    { font: '/F1', size: 7.1, color: PDF_PALETTE.modernMuted },
  );

  let depStyle: DotStatusStyle = {
    label: 'PENDING ESCROW',
    fill: PDF_PALETTE.amberPillBg,
    border: PDF_PALETTE.amberPillBorder,
    text: PDF_PALETTE.amberPillText,
    dot: PDF_PALETTE.amberDot,
  };
  if (depositRequired <= 0) {
    depStyle = {
      label: 'NONE REQUIRED',
      fill: PDF_PALETTE.studioBg,
      border: PDF_PALETTE.studioBorder,
      text: PDF_PALETTE.modernSlate,
      dot: PDF_PALETTE.modernMuted,
    };
  } else if (depositStatusRaw === 'released') {
    depStyle = {
      label: 'ESCROW RELEASED',
      fill: PDF_PALETTE.emeraldPillBg,
      border: PDF_PALETTE.emeraldPillBorder,
      text: PDF_PALETTE.emeraldPillText,
      dot: PDF_PALETTE.emeraldDot,
    };
  } else if (depositStatusRaw === 'held' || depositReceived >= depositRequired) {
    depStyle = {
      label: `HELD: ${currency} ${fmtMoney(depositRequired)}`,
      fill: PDF_PALETTE.emeraldPillBg,
      border: PDF_PALETTE.emeraldPillBorder,
      text: PDF_PALETTE.emeraldPillText,
      dot: PDF_PALETTE.emeraldDot,
    };
  }
  drawDotBadgePill(p, 539, 183.5, depStyle.label, {
    align: 'right',
    height: 15,
    fontSize: 6.3,
    fill: depStyle.fill,
    border: depStyle.border,
    textColor: depStyle.text,
    dotColor: depStyle.dot,
  });

  // 6. Modern Verification & Footer
  const seed = `${options?.paymentId || receiptRef}|${reservationNumber}|${txAmount.toFixed(2)}|${options?.paidAt || ''}`;
  drawModernFooterBlock(p, options, {
    seed,
    verifiedBy,
    sealTag: 'AUDIT CLEARED',
  });

  return p;
}

function drawMinimalEscrowTrack(
  p: string[],
  y: number,
  activeStep: number,
  finalLabel: string,
) {
  const steps = ['Authorized', 'Held in Escrow', 'Return Check', finalLabel];
  const centers = [92, 226, 360, 494];
  const railY = y + 15;

  for (let i = 0; i < 3; i++) {
    const done = i + 1 < activeStep || activeStep === 4;
    drawLine(
      p,
      centers[i] + 8,
      railY,
      centers[i + 1] - 8,
      railY,
      done ? PDF_PALETTE.emeraldDot : PDF_PALETTE.studioBorder,
      done ? 1.4 : 0.9,
    );
  }

  steps.forEach((label, idx) => {
    const idx1 = idx + 1;
    const cx = centers[idx];
    const done = idx1 < activeStep || (idx1 === 4 && activeStep === 4);
    const current = idx1 === activeStep && activeStep < 4;

    if (done) {
      drawCircle(p, cx, railY, 6.2, { fill: PDF_PALETTE.emeraldDot });
      drawCheckmarkIcon(p, cx, railY, 0.72, PDF_PALETTE.white, 1.1);
    } else if (current) {
      drawCircle(p, cx, railY, 7.6, {
        fill: PDF_PALETTE.tealPillBg,
        stroke: PDF_PALETTE.tealDot,
        lineWidth: 0.9,
      });
      drawCircle(p, cx, railY, 4.2, { fill: PDF_PALETTE.tealDot });
    } else {
      drawCircle(p, cx, railY, 5.5, {
        fill: PDF_PALETTE.white,
        stroke: PDF_PALETTE.studioBorder,
        lineWidth: 0.85,
      });
    }

    drawText(p, cx, y, label, {
      font: done || current ? '/F2' : '/F1',
      size: 6.9,
      color: done || current ? PDF_PALETTE.modernInk : PDF_PALETTE.modernMuted,
      align: 'center',
    });
  });
}

/**
 * Render the modern 1-Page A4 Security Deposit Escrow / Refund Receipt.
 */
function buildDepositReceiptPage(
  options: LuxuryDocumentOptions | undefined,
  decodedImage?: DecodedPng | null,
  decodedLogo?: DecodedPng | null,
): string[] {
  const p: string[] = [];
  const currency = (options?.currency || 'EUR').toUpperCase();
  const typeNorm = (options?.paymentType || 'deposit_payment').toLowerCase();
  const isRefund = typeNorm === 'deposit_refund';

  const txAmount = parseMoney(options?.transactionAmount ?? options?.totalAmount);
  const requiredDeposit = parseMoney(options?.depositAmount ?? txAmount);
  const receivedDeposit = parseMoney(
    options?.depositReceivedAmount ?? (isRefund ? requiredDeposit : txAmount),
  );
  const outstandingDeposit =
    options?.depositOutstandingAmount !== undefined
      ? parseMoney(options.depositOutstandingAmount)
      : Math.max(0, requiredDeposit - receivedDeposit);
  const releasedDeposit = parseMoney(
    options?.depositReleasedAmount ?? (isRefund ? txAmount : 0),
  );
  const retainedDeposit = parseMoney(options?.depositRetainedAmount);
  const rentalTotal = parseMoney(options?.rentalTotalAmount);
  const rentalPaid = parseMoney(options?.rentalPaidAmount);

  const rawDepStatus = (options?.depositStatus || '').toLowerCase();
  const depositStatus =
    rawDepStatus ||
    (isRefund
      ? retainedDeposit > 0
        ? 'partially_retained'
        : 'released'
      : receivedDeposit >= requiredDeposit && requiredDeposit > 0
        ? 'held'
        : 'pending');

  const reservationNumber = options?.reservationNumber || 'RES-OFFICIAL';
  const certRef =
    options?.receiptNumber ||
    (options?.paymentId
      ? `DEP-${options.paymentId.slice(0, 8).toUpperCase()}`
      : `DEP-${reservationNumber}`);
  const txReference =
    options?.paymentReference ||
    (options?.contractNumber && !options.contractNumber.startsWith('pi_')
      ? options.contractNumber
      : `${reservationNumber}-DEP`);
  const contractDisplay =
    options?.contractNumber && !options.contractNumber.startsWith('pi_')
      ? options.contractNumber
      : 'At Handover';

  const shortMethod = formatShortMethod(options);
  const txTimestamp = fmtDate(options?.paidAt || options?.pickupAt || options?.issuedAt);
  const txDateOnly = fmtDateOnly(options?.paidAt || options?.pickupAt || options?.issuedAt);
  const verifiedBy =
    options?.recordedBy ||
    (shortMethod.includes('Stripe') ? 'Stripe Escrow' : 'Agency Escrow');

  let statusBadge: DotStatusStyle;
  let activeStep = 2;
  let finalStepLabel = 'Released';

  if (depositStatus === 'released' || isRefund) {
    statusBadge = {
      label: retainedDeposit > 0 ? 'PARTIAL REFUND SETTLED' : 'ESCROW RELEASED',
      fill: PDF_PALETTE.emeraldPillBg,
      border: PDF_PALETTE.emeraldPillBorder,
      text: PDF_PALETTE.emeraldPillText,
      dot: PDF_PALETTE.emeraldDot,
    };
    activeStep = 4;
    finalStepLabel = retainedDeposit > 0 ? 'Settled' : 'Released';
  } else if (depositStatus === 'partially_retained') {
    statusBadge = {
      label: 'PARTIALLY RETAINED',
      fill: PDF_PALETTE.amberPillBg,
      border: PDF_PALETTE.amberPillBorder,
      text: PDF_PALETTE.amberPillText,
      dot: PDF_PALETTE.amberDot,
    };
    activeStep = 4;
    finalStepLabel = 'Settled';
  } else if (depositStatus === 'retained') {
    statusBadge = {
      label: 'RETAINED ON CLAIM',
      fill: PDF_PALETTE.amberPillBg,
      border: PDF_PALETTE.amberPillBorder,
      text: PDF_PALETTE.amberPillText,
      dot: PDF_PALETTE.amberDot,
    };
    activeStep = 4;
    finalStepLabel = 'Retained';
  } else if (depositStatus === 'held' || outstandingDeposit <= 0.01) {
    statusBadge = {
      label: 'HELD IN ESCROW',
      fill: PDF_PALETTE.tealPillBg,
      border: PDF_PALETTE.tealPillBorder,
      text: PDF_PALETTE.tealPillText,
      dot: PDF_PALETTE.tealDot,
    };
    activeStep = 2;
  } else {
    statusBadge = {
      label: 'PARTIAL ESCROW HOLD',
      fill: PDF_PALETTE.amberPillBg,
      border: PDF_PALETTE.amberPillBorder,
      text: PDF_PALETTE.amberPillText,
      dot: PDF_PALETTE.amberDot,
    };
    activeStep = 1;
  }

  // 1. Editorial Light Header
  drawModernHeader(p, {
    title: isRefund ? 'DEPOSIT REFUND RECEIPT' : 'SECURITY DEPOSIT RECEIPT',
    refLine: `${certRef}  |  ${reservationNumber}  |  ${txDateOnly}`,
    isDemo: options?.isDemo,
  });

  // 2. Hero Summary Card & Depositor Column
  drawHeroAndClientBlock(p, options, {
    amountLabel: isRefund ? 'DEPOSIT REFUNDED' : 'SECURITY DEPOSIT HELD',
    amountDisplay: `${currency} ${fmtMoney(txAmount)}`,
    methodSubline: `${shortMethod}  |  ${txTimestamp}`,
    statusBadge,
    partyLabel: 'DEPOSITOR',
    contractDisplay,
    txReference,
  });

  // 3. Porcelain Studio Collateral Vehicle Card (y: 532..634, h=102)
  const categoryStr = [
    (options?.vehicleCategory || 'PRESTIGE COLLATERAL').toUpperCase(),
    options?.vehicleYear ? String(options.vehicleYear) : '',
  ]
    .filter(Boolean)
    .join('  /  ');
  const rentalDays = options?.rentalDays || 1;
  drawPorcelainVehicleCard(p, 44, 526, 507, 102, {
    vehicleName: options?.vehicleName || 'Registered Fleet Vehicle',
    categoryLabel: categoryStr,
    plateLabel: options?.licensePlate || 'LC-OFFICIAL',
    vinLabel: options?.vehicleValue
      ? `VIN: ${options?.vin || 'Verified'}  |  Insured Value: ${currency} ${fmtMoney(options.vehicleValue)}`
      : `VIN: ${options?.vin || 'Verified on Dossier'}`,
    pickupDate: fmtDate(options?.pickupAt),
    returnDate: fmtDate(options?.returnAt),
    showroomLine: cleanShowroom(options?.pickupLocation),
    termOrValue: `${rentalDays} ${rentalDays === 1 ? 'Day' : 'Days'} Custody`,
    decodedImage,
    decodedLogo,
  });

  // 4. Minimalist Escrow Stepper (y: 468..514)
  drawText(p, 44, 506, 'ESCROW LIFECYCLE', {
    font: '/F2',
    size: 6.8,
    color: PDF_PALETTE.modernGold,
    charSpace: 0.8,
  });
  drawText(p, 551, 506, 'NON-REVENUE GUARANTEE', {
    font: '/F2',
    size: 6.5,
    color: PDF_PALETTE.tealPillText,
    align: 'right',
    charSpace: 0.6,
  });
  drawMinimalEscrowTrack(p, 470, activeStep, finalStepLabel);

  // 5. Clean Escrow Accounting Table (y: 236..454)
  drawRoundedRect(p, 44, 434, 507, 20, 3.5, {
    fill: PDF_PALETTE.studioHeaderRow,
  });
  drawText(p, 54, 441, 'ESCROW ENTRY', { font: '/F2', size: 6.6, color: PDF_PALETTE.modernMuted });
  drawText(p, 355, 441, 'BASIS', { font: '/F2', size: 6.6, color: PDF_PALETTE.modernMuted, align: 'right' });
  drawText(p, 445, 441, 'STATUS', { font: '/F2', size: 6.6, color: PDF_PALETTE.modernMuted, align: 'right' });
  drawText(p, 541, 441, 'AMOUNT', { font: '/F2', size: 6.6, color: PDF_PALETTE.modernMuted, align: 'right' });

  const ledgerRows: {
    entry: string;
    basis: string;
    status: string;
    amount: string;
    color?: Rgb;
  }[] = [
    {
      entry: 'Required Security Deposit',
      basis: reservationNumber,
      status: 'REQUIRED',
      amount: `${currency} ${fmtMoney(requiredDeposit)}`,
    },
    {
      entry: isRefund ? 'Deposit Refund Disbursed' : 'This Deposit Payment',
      basis: shortMethod,
      status: isRefund ? 'DISBURSED' : 'VERIFIED',
      amount: `${currency} ${fmtMoney(txAmount)}`,
      color: PDF_PALETTE.emeraldPillText,
    },
    {
      entry: 'Total Held in Escrow',
      basis: 'Client Escrow',
      status: depositStatus.replace(/_/g, ' ').toUpperCase(),
      amount: `${currency} ${fmtMoney(receivedDeposit)}`,
    },
  ];

  if (releasedDeposit > 0 || retainedDeposit > 0) {
    if (retainedDeposit > 0) {
      ledgerRows.push({
        entry: `Retained (${truncate(options?.depositRetentionReason || 'Return Claim', 42)})`,
        basis: 'Inspection',
        status: 'RETAINED',
        amount: `-${currency} ${fmtMoney(retainedDeposit)}`,
        color: PDF_PALETTE.crimsonText,
      });
    } else {
      ledgerRows.push({
        entry: 'Released to Client',
        basis: options?.depositRefundId ? truncate(options.depositRefundId, 20) : 'Return Passed',
        status: 'RELEASED',
        amount: `${currency} ${fmtMoney(releasedDeposit)}`,
        color: PDF_PALETTE.emeraldPillText,
      });
    }
  } else if (outstandingDeposit > 0.01) {
    ledgerRows.push({
      entry: 'Remaining Deposit Due',
      basis: 'Pre-Handover',
      status: 'PENDING',
      amount: `${currency} ${fmtMoney(outstandingDeposit)}`,
      color: PDF_PALETTE.amberPillText,
    });
  }

  let lY = 414;
  for (const row of ledgerRows.slice(0, 4)) {
    drawText(p, 54, lY, row.entry, {
      font: '/F1',
      size: 8.1,
      color: row.color ?? PDF_PALETTE.modernInk,
    });
    drawText(p, 355, lY, row.basis, {
      font: '/F1',
      size: 7.6,
      color: PDF_PALETTE.modernSlate,
      align: 'right',
    });
    drawText(p, 445, lY, row.status, {
      font: '/F2',
      size: 6.8,
      color: row.color ?? PDF_PALETTE.modernSlate,
      align: 'right',
    });
    drawText(p, 541, lY, row.amount, {
      font: '/F2',
      size: 8.2,
      color: row.color ?? PDF_PALETTE.modernInk,
      align: 'right',
    });
    drawLine(p, 44, lY - 8, 551, lY - 8, PDF_PALETTE.studioHairline, 0.5);
    lY -= 22;
  }

  // Right-aligned escrow totals with modern dark pill highlight
  const totTop = Math.min(lY + 2, 316);
  const totX = 304;
  if (rentalTotal > 0) {
    drawText(p, totX, totTop, 'Rental Fee (Separate)', {
      font: '/F1',
      size: 7.6,
      color: PDF_PALETTE.modernMuted,
    });
    drawText(p, 541, totTop, `${currency} ${fmtMoney(rentalTotal)} (Paid: ${fmtMoney(rentalPaid)})`, {
      font: '/F1',
      size: 7.6,
      color: PDF_PALETTE.modernSlate,
      align: 'right',
    });
  }

  const taxY = rentalTotal > 0 ? totTop - 14 : totTop;
  drawText(p, totX, taxY, 'Taxable Revenue Impact', {
    font: '/F1',
    size: 7.6,
    color: PDF_PALETTE.modernMuted,
  });
  drawText(p, 541, taxY, 'EUR 0.00 (Exempt Escrow)', {
    font: '/F2',
    size: 7.6,
    color: PDF_PALETTE.emeraldPillText,
    align: 'right',
  });

  const barY = taxY - 28;
  drawRoundedRect(p, totX - 10, barY, 551 - (totX - 10), 24, 4, {
    fill: PDF_PALETTE.modernInk,
  });

  let netLabel = 'Net Deposit Held';
  let netAmount = txAmount;
  if (isRefund) {
    netLabel = 'Net Refunded to Client';
    netAmount = txAmount;
  } else if (depositStatus === 'released') {
    netLabel = 'Deposit Released';
    netAmount = releasedDeposit > 0 ? releasedDeposit : txAmount;
  } else if (depositStatus === 'partially_retained') {
    netLabel = 'Net Released';
    netAmount = releasedDeposit > 0 ? releasedDeposit : txAmount;
  } else if (depositStatus === 'retained') {
    netLabel = 'Retained on Claim';
    netAmount = retainedDeposit > 0 ? retainedDeposit : txAmount;
  }

  drawText(p, totX, barY + 8.2, netLabel, {
    font: '/F2',
    size: 8.5,
    color: PDF_PALETTE.goldBright,
  });
  drawText(p, 541, barY + 7.8, `${currency} ${fmtMoney(netAmount)}`, {
    font: '/F2',
    size: 10,
    color: PDF_PALETTE.white,
    align: 'right',
  });

  // 6. Clean Escrow Summary Note (y: 170..216)
  drawRoundedRect(p, 44, 170, 507, 46, 5, {
    fill: PDF_PALETTE.studioSubtle,
    stroke: PDF_PALETTE.studioBorder,
    lineWidth: 0.7,
  });
  const bullets = [
    'Non-revenue refundable security hold (0% rental VAT impact).',
    'Covers bodywork, wheels, interior, fuel, mileage, and fines.',
    'Released after return inspection (3-7 business days).',
  ];
  let bY = 202;
  for (const b of bullets) {
    drawCircle(p, 56, bY + 2.5, 1.5, { fill: PDF_PALETTE.tealDot });
    drawText(p, 64, bY, b, {
      font: '/F1',
      size: 7.3,
      color: PDF_PALETTE.modernSlate,
    });
    bY -= 11;
  }

  // 7. Modern Verification & Footer
  const seed = `${options?.paymentId || certRef}|${reservationNumber}|DEP|${txAmount.toFixed(2)}|${options?.paidAt || ''}`;
  drawModernFooterBlock(p, options, {
    seed,
    verifiedBy,
    sealTag: 'ESCROW VERIFIED',
    accentColor: PDF_PALETTE.tealDot,
  });

  return p;
}

/**
 * Render the official one-page A4 payment receipt command stream,
 * dispatching cleanly between Rental Payment receipts and Security Deposit Escrow receipts.
 */
export function buildLuxuryReceiptPage(
  _title: string,
  _subtitle: string,
  _lines: string[],
  options?: LuxuryDocumentOptions,
  decodedImage?: DecodedPng | null,
  decodedLogo?: DecodedPng | null,
): string[] {
  const typeNorm = (options?.paymentType || '').toLowerCase();
  const statusNorm = (options?.paymentStatus || '').toUpperCase();
  const isDeposit =
    typeNorm === 'deposit_payment' ||
    typeNorm === 'deposit_refund' ||
    (!typeNorm && statusNorm.includes('DEPOSIT'));

  if (isDeposit) {
    return buildDepositReceiptPage(options, decodedImage, decodedLogo);
  }
  return buildRentalReceiptPage(options, decodedImage, decodedLogo);
}
