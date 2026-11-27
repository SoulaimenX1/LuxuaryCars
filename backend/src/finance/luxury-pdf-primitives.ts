import { Buffer } from 'node:buffer';
import * as zlib from 'node:zlib';

export interface LuxuryDocumentOptions {
  contractNumber?: string;
  reservationNumber?: string;
  invoiceNumber?: string;
  receiptNumber?: string;
  paymentId?: string;
  paymentType?:
    | 'rental_payment'
    | 'deposit_payment'
    | 'deposit_refund'
    | 'charge_payment'
    | 'refund'
    | (string & {});
  provider?: string;
  issuedAt?: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  customerAddress?: string;
  vehicleName?: string;
  brandName?: string;
  modelName?: string;
  licensePlate?: string;
  vin?: string;
  vehicleYear?: number | null;
  vehicleColor?: string | null;
  vehicleValue?: string | null;
  vehicleCategory?: string;
  pickupLocation?: string;
  dropoffLocation?: string;
  imageBuffer?: Buffer | null;
  brandLogoBuffer?: Buffer | null;
  pickupAt?: string;
  returnAt?: string;
  dailyPrice?: string;
  rentalDays?: number;
  subtotalAmount?: string;
  taxRate?: string;
  taxAmount?: string;
  totalAmount?: string;
  transactionAmount?: string;
  rentalTotalAmount?: string;
  rentalPaidAmount?: string;
  rentalBalanceDue?: string;
  currency?: string;
  amountPaid?: string;
  balanceDue?: string;
  depositAmount?: string;
  depositStatus?: string;
  depositReceivedAmount?: string;
  depositOutstandingAmount?: string;
  depositReleasedAmount?: string;
  depositRetainedAmount?: string;
  depositRetentionReason?: string;
  depositRefundId?: string;
  additionalChargesAmount?: string;
  additionalChargesCount?: number;
  paymentStatus?: string;
  paymentMethod?: string;
  paymentReference?: string;
  paymentNotes?: string;
  recordedBy?: string;
  paidAt?: string;
  deliveryFee?: string;
  discountAmount?: string;
  extrasAmount?: string;
  promotionCode?: string;
  mileageAllowance?: string;
  fuelPolicy?: string;
  departureInspection?: string;
  returnInspection?: string;
  handoverCondition?: string;
  authorizedDrivers?: string;
  driverLicense?: string;
  signatureStatus?: string;
  verificationCode?: string;
  terms?: string[];
  footerNote?: string;
  isDemo?: boolean;
}

export interface DecodedPng {
  width: number;
  height: number;
  rgbDeflated: Buffer;
  alphaDeflated: Buffer;
}

/**
 * Parse and de-filter raw PNG bytes to extract deflated RGB and Alpha streams
 * for native PDF /FlateDecode image embedding without external binaries.
 * Supports 8-bit non-interlaced RGBA (6), RGB (2), Indexed Palette (3),
 * Grayscale (0), and Grayscale+Alpha (4).
 */
export function decodePngSafe(buf: Buffer): DecodedPng | null {
  try {
    if (!buf || buf.length < 24) return null;
    if (buf[0] !== 0x89 || buf[1] !== 0x50 || buf[2] !== 0x4e || buf[3] !== 0x47) {
      return null;
    }

    let offset = 8;
    let width = 0;
    let height = 0;
    let colorType = 6;
    let bitDepth = 8;
    let interlace = 0;
    let palette: Buffer | null = null;
    let trns: Buffer | null = null;
    const idatChunks: Buffer[] = [];

    while (offset + 12 <= buf.length) {
      const len = buf.readUInt32BE(offset);
      if (offset + 12 + len > buf.length) break;
      const type = buf.slice(offset + 4, offset + 8).toString('ascii');
      const dataStart = offset + 8;
      if (type === 'IHDR' && len >= 13) {
        width = buf.readUInt32BE(dataStart);
        height = buf.readUInt32BE(dataStart + 4);
        bitDepth = buf[dataStart + 8];
        colorType = buf[dataStart + 9];
        interlace = buf[dataStart + 12];
        if (bitDepth !== 8 || interlace !== 0 || ![0, 2, 3, 4, 6].includes(colorType)) {
          return null;
        }
      } else if (type === 'PLTE') {
        palette = buf.slice(dataStart, dataStart + len);
      } else if (type === 'tRNS') {
        trns = buf.slice(dataStart, dataStart + len);
      } else if (type === 'IDAT') {
        idatChunks.push(buf.slice(dataStart, dataStart + len));
      } else if (type === 'IEND') {
        break;
      }
      offset += 12 + len;
    }

    if (!width || !height || idatChunks.length === 0) return null;
    if (colorType === 3 && !palette) return null;

    const raw = zlib.inflateSync(Buffer.concat(idatChunks));
    const bpp = colorType === 6 ? 4 : colorType === 2 ? 3 : colorType === 4 ? 2 : 1;
    const rowLen = 1 + width * bpp;
    if (raw.length < height * rowLen) return null;

    const rgb = Buffer.alloc(width * height * 3);
    const alpha = Buffer.alloc(width * height);
    let prevRow = Buffer.alloc(width * bpp);
    let currRow = Buffer.alloc(width * bpp);

    const paeth = (a: number, b: number, c: number): number => {
      const p = a + b - c;
      const pa = Math.abs(p - a);
      const pb = Math.abs(p - b);
      const pc = Math.abs(p - c);
      if (pa <= pb && pa <= pc) return a;
      if (pb <= pc) return b;
      return c;
    };

    for (let y = 0; y < height; y++) {
      const filter = raw[y * rowLen];
      const scan = raw.slice(y * rowLen + 1, (y + 1) * rowLen);

      for (let x = 0; x < width * bpp; x++) {
        const left = x >= bpp ? currRow[x - bpp] : 0;
        const up = prevRow[x];
        const upLeft = x >= bpp ? prevRow[x - bpp] : 0;
        let val = scan[x];

        if (filter === 1) val = (val + left) & 0xff;
        else if (filter === 2) val = (val + up) & 0xff;
        else if (filter === 3) val = (val + Math.floor((left + up) / 2)) & 0xff;
        else if (filter === 4) val = (val + paeth(left, up, upLeft)) & 0xff;

        currRow[x] = val;
      }

      for (let x = 0; x < width; x++) {
        const outPx = y * width + x;
        if (colorType === 6) {
          const px = x * 4;
          rgb[outPx * 3] = currRow[px];
          rgb[outPx * 3 + 1] = currRow[px + 1];
          rgb[outPx * 3 + 2] = currRow[px + 2];
          alpha[outPx] = currRow[px + 3];
        } else if (colorType === 2) {
          const px = x * 3;
          rgb[outPx * 3] = currRow[px];
          rgb[outPx * 3 + 1] = currRow[px + 1];
          rgb[outPx * 3 + 2] = currRow[px + 2];
          alpha[outPx] = 255;
        } else if (colorType === 3 && palette) {
          const idx = currRow[x];
          const pOff = idx * 3;
          rgb[outPx * 3] = pOff + 2 < palette.length ? palette[pOff] : 0;
          rgb[outPx * 3 + 1] = pOff + 2 < palette.length ? palette[pOff + 1] : 0;
          rgb[outPx * 3 + 2] = pOff + 2 < palette.length ? palette[pOff + 2] : 0;
          alpha[outPx] = trns && idx < trns.length ? trns[idx] : 255;
        } else if (colorType === 4) {
          const px = x * 2;
          const g = currRow[px];
          rgb[outPx * 3] = g;
          rgb[outPx * 3 + 1] = g;
          rgb[outPx * 3 + 2] = g;
          alpha[outPx] = currRow[px + 1];
        } else {
          const g = currRow[x];
          rgb[outPx * 3] = g;
          rgb[outPx * 3 + 1] = g;
          rgb[outPx * 3 + 2] = g;
          alpha[outPx] = 255;
        }
      }

      const temp = prevRow;
      prevRow = currRow;
      currRow = temp;
    }

    return {
      width,
      height,
      rgbDeflated: zlib.deflateSync(rgb),
      alphaDeflated: zlib.deflateSync(alpha),
    };
  } catch {
    return null;
  }
}

/** Normalize text to clean printable ASCII for Base-14 PDF fonts (before literal escaping). */
export function sanitizeAscii(value: string | number | undefined | null): string {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/[\u2010-\u2015]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u20AC/g, 'EUR')
    .replace(/\u00B7/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function esc(value: string | number | undefined | null): string {
  return sanitizeAscii(value).replace(/[()\\]/g, '\\$&');
}

export function truncate(str: string | undefined | null, maxChars: number): string {
  if (!str) return '';
  const s = String(str).trim();
  if (s.length <= maxChars) return s;
  return s.slice(0, maxChars - 3) + '...';
}

export function fmtMoney(amount: string | number | undefined | null): string {
  if (amount === undefined || amount === null || amount === '') return '0.00';
  const num =
    typeof amount === 'number'
      ? amount
      : parseFloat(String(amount).replace(/[^0-9.-]/g, ''));
  if (isNaN(num)) return '0.00';
  return num.toFixed(2);
}

export function cleanShowroom(loc: string | undefined | null): string {
  if (!loc) return 'Budapest Flagship Showroom';
  let cleaned = String(loc)
    .replace(/^LuxuryCars\s*(Showroom)?\s*[-–—]?\s*/i, '')
    .trim();
  if (!cleaned) cleaned = String(loc);
  return truncate(cleaned, 32);
}

export function fmtDate(iso: string | undefined | null): string {
  if (!iso) return 'Scheduled Handover';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'UTC',
    });
  } catch {
    return String(iso);
  }
}

export function fmtDateOnly(iso: string | undefined | null): string {
  if (!iso) return 'Confirmed Date';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
  } catch {
    return String(iso);
  }
}

export function renderNeutralBrandBadge(
  p: string[],
  x: number,
  y: number,
  boxW: number,
  boxH: number,
  decodedLogo: DecodedPng,
  objectName = '/Im2',
) {
  p.push(
    `0.97 0.96 0.94 rg ${x} ${y} ${boxW} ${boxH} re f`,
    `0.78 0.65 0.42 RG 0.75 w ${x} ${y} ${boxW} ${boxH} re S`,
  );
  const pad = 3.5;
  const maxW = boxW - pad * 2;
  const maxH = boxH - pad * 2;
  const ratio = Math.min(maxW / decodedLogo.width, maxH / decodedLogo.height);
  const w = Math.max(1, Math.round(decodedLogo.width * ratio));
  const h = Math.max(1, Math.round(decodedLogo.height * ratio));
  const rx = Math.round(x + (boxW - w) / 2);
  const ry = Math.round(y + (boxH - h) / 2);
  p.push(`q ${w} 0 0 ${h} ${rx} ${ry} cm ${objectName} Do Q`);
}

/** Serialize one or two A4 page streams plus embedded PNG XObjects into a valid PDF 1.4 buffer. */
export function composeLuxuryPdfBuffer(
  page1Commands: string[],
  page2Commands: string[] | null,
  image: DecodedPng | null,
  brandLogo: DecodedPng | null,
): Buffer {
  const p1Buf = Buffer.from(page1Commands.join('\n') + '\n', 'latin1');
  const p2Buf = page2Commands
    ? Buffer.from(page2Commands.join('\n') + '\n', 'latin1')
    : null;
  const isMultiPage = Boolean(p2Buf);

  const objects: Buffer[] = [];
  const appendImageXObjects = (
    startObjNum: number,
    img: DecodedPng | null,
    logo: DecodedPng | null,
  ): { xObjectDict: string; extraObjects: Buffer[] } => {
    const entries: string[] = [];
    const extraObjects: Buffer[] = [];
    let nextNum = startObjNum;

    const pushPng = (name: string, decoded: DecodedPng) => {
      const rgbObjNum = nextNum;
      const alphaObjNum = nextNum + 1;
      nextNum += 2;
      entries.push(`${name} ${rgbObjNum} 0 R`);
      extraObjects.push(
        Buffer.concat([
          Buffer.from(
            `<< /Type /XObject /Subtype /Image /Width ${decoded.width} /Height ${decoded.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /SMask ${alphaObjNum} 0 R /Length ${decoded.rgbDeflated.length} >>\nstream\n`,
            'latin1',
          ),
          decoded.rgbDeflated,
          Buffer.from('\nendstream\n', 'latin1'),
        ]),
      );
      extraObjects.push(
        Buffer.concat([
          Buffer.from(
            `<< /Type /XObject /Subtype /Image /Width ${decoded.width} /Height ${decoded.height} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /Length ${decoded.alphaDeflated.length} >>\nstream\n`,
            'latin1',
          ),
          decoded.alphaDeflated,
          Buffer.from('\nendstream\n', 'latin1'),
        ]),
      );
    };

    if (img) pushPng('/Im1', img);
    if (logo) pushPng('/Im2', logo);

    const xObjectDict =
      entries.length > 0 ? ` /XObject << ${entries.join(' ')} >>` : '';
    return { xObjectDict, extraObjects };
  };

  if (isMultiPage && p2Buf) {
    const { xObjectDict, extraObjects } = appendImageXObjects(9, image, brandLogo);
    const extraFontStart = 9 + extraObjects.length;
    const fontDict = `/Font << /F1 5 0 R /F2 6 0 R /F3 ${extraFontStart} 0 R /F4 ${extraFontStart + 1} 0 R /F5 ${extraFontStart + 2} 0 R >>`;
    objects.push(Buffer.from('<< /Type /Catalog /Pages 2 0 R >>\n', 'latin1'));
    objects.push(Buffer.from('<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>\n', 'latin1'));
    objects.push(
      Buffer.from(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << ${fontDict}${xObjectDict} >> /Contents 7 0 R >>\n`,
        'latin1',
      ),
    );
    objects.push(
      Buffer.from(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << ${fontDict} >> /Contents 8 0 R >>\n`,
        'latin1',
      ),
    );
    objects.push(Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\n', 'latin1'));
    objects.push(Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\n', 'latin1'));
    objects.push(
      Buffer.concat([
        Buffer.from(`<< /Length ${p1Buf.length} >>\nstream\n`, 'latin1'),
        p1Buf,
        Buffer.from('\nendstream\n', 'latin1'),
      ]),
    );
    objects.push(
      Buffer.concat([
        Buffer.from(`<< /Length ${p2Buf.length} >>\nstream\n`, 'latin1'),
        p2Buf,
        Buffer.from('\nendstream\n', 'latin1'),
      ]),
    );
    objects.push(...extraObjects);
    objects.push(Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique >>\n', 'latin1'));
    objects.push(Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\n', 'latin1'));
    objects.push(Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold >>\n', 'latin1'));
  } else {
    // Keep /Im1 at obj 7 and /Im2 at obj 9 (after 1-6) for deterministic XObject numbering.
    const { xObjectDict, extraObjects } = appendImageXObjects(7, image, brandLogo);
    const extraFontStart = 7 + extraObjects.length;
    const fontDict = `/Font << /F1 4 0 R /F2 5 0 R /F3 ${extraFontStart} 0 R /F4 ${extraFontStart + 1} 0 R /F5 ${extraFontStart + 2} 0 R >>`;
    objects.push(Buffer.from('<< /Type /Catalog /Pages 2 0 R >>\n', 'latin1'));
    objects.push(Buffer.from('<< /Type /Pages /Kids [3 0 R] /Count 1 >>\n', 'latin1'));
    objects.push(
      Buffer.from(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << ${fontDict}${xObjectDict} >> /Contents 6 0 R >>\n`,
        'latin1',
      ),
    );
    objects.push(Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\n', 'latin1'));
    objects.push(Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\n', 'latin1'));
    objects.push(
      Buffer.concat([
        Buffer.from(`<< /Length ${p1Buf.length} >>\nstream\n`, 'latin1'),
        p1Buf,
        Buffer.from('\nendstream\n', 'latin1'),
      ]),
    );
    objects.push(...extraObjects);
    objects.push(Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique >>\n', 'latin1'));
    objects.push(Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\n', 'latin1'));
    objects.push(Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold >>\n', 'latin1'));
  }

  const chunks: Buffer[] = [Buffer.from('%PDF-1.4\n', 'ascii')];
  const offsets: number[] = [0];

  for (let i = 0; i < objects.length; i++) {
    offsets.push(chunks.reduce((sum, c) => sum + c.length, 0));
    chunks.push(Buffer.from(`${i + 1} 0 obj\n`, 'latin1'));
    chunks.push(objects[i]);
    chunks.push(Buffer.from('endobj\n', 'latin1'));
  }

  const xrefOffset = chunks.reduce((sum, c) => sum + c.length, 0);
  chunks.push(Buffer.from(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`, 'ascii'));

  for (const off of offsets.slice(1)) {
    chunks.push(Buffer.from(`${String(off).padStart(10, '0')} 00000 n \n`, 'ascii'));
  }

  chunks.push(
    Buffer.from(
      `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`,
      'ascii',
    ),
  );

  return Buffer.concat(chunks);
}
