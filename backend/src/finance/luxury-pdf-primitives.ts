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

export interface DecodedImage {
  width: number;
  height: number;
  /** Colour stream: predictor-coded RGB, or the original JPEG bytes. */
  color: Buffer;
  /** Transparency mask; null for JPEG files. */
  alpha: Buffer | null;
  /** Number of JPEG colour components (1 or 3); undefined for PNG files. */
  jpegComponents?: number;
}

/** Compress samples with the PNG Paeth predictor: much smaller for photographs. */
function deflatePredicted(data: Buffer, width: number, height: number, colors: number): Buffer {
  const rowLen = width * colors;
  const out = Buffer.alloc(height * (rowLen + 1));
  for (let y = 0; y < height; y++) {
    const src = y * rowLen;
    const dst = y * (rowLen + 1);
    out[dst] = 4;
    for (let x = 0; x < rowLen; x++) {
      const a = x >= colors ? data[src + x - colors] : 0;
      const b = y ? data[src + x - rowLen] : 0;
      const c = y && x >= colors ? data[src + x - rowLen - colors] : 0;
      const pa = Math.abs(b - c);
      const pb = Math.abs(a - c);
      const pc = Math.abs(a + b - 2 * c);
      const pred = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      out[dst + 1 + x] = (data[src + x] - pred) & 0xff;
    }
  }
  return zlib.deflateSync(out, { level: 9 });
}

/** Average pixels down to maxWidth (alpha-weighted, so edges stay clean). */
function downscale(rgb: Buffer, alpha: Buffer, width: number, height: number, maxWidth: number) {
  const w = Math.min(width, maxWidth);
  const h = Math.max(1, Math.round((height * w) / width));
  const outRgb = Buffer.alloc(w * h * 3);
  const outAlpha = Buffer.alloc(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.floor((y * height) / h);
    const y1 = Math.max(y0 + 1, Math.floor(((y + 1) * height) / h));
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor((x * width) / w);
      const x1 = Math.max(x0 + 1, Math.floor(((x + 1) * width) / w));
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = y0; sy < y1; sy++) {
        for (let sx = x0; sx < x1; sx++) {
          const i = sy * width + sx;
          const w1 = alpha[i];
          r += rgb[i * 3] * w1;
          g += rgb[i * 3 + 1] * w1;
          b += rgb[i * 3 + 2] * w1;
          a += w1;
        }
      }
      const o = y * w + x;
      if (a > 0) {
        outRgb[o * 3] = Math.round(r / a);
        outRgb[o * 3 + 1] = Math.round(g / a);
        outRgb[o * 3 + 2] = Math.round(b / a);
        outAlpha[o] = Math.round(a / ((y1 - y0) * (x1 - x0)));
      }
    }
  }
  return { rgb: outRgb, alpha: outAlpha, width: w, height: h };
}

/** Baseline/progressive JPEG files can be embedded as they are. */
function readJpeg(buf: Buffer): DecodedImage | null {
  let o = 2;
  while (o + 9 < buf.length && buf[o] === 0xff) {
    const marker = buf[o + 1];
    if (marker >= 0xc0 && marker <= 0xc2) {
      const jpegComponents = buf[o + 9];
      if (jpegComponents !== 1 && jpegComponents !== 3) return null;
      return {
        height: buf.readUInt16BE(o + 5),
        width: buf.readUInt16BE(o + 7),
        color: buf,
        alpha: null,
        jpegComponents,
      };
    }
    o += 2 + buf.readUInt16BE(o + 2);
  }
  return null;
}

/**
 * Parse and de-filter raw PNG bytes to extract deflated RGB and Alpha streams
 * for native PDF /FlateDecode image embedding without external binaries.
 * Supports 8-bit non-interlaced RGBA (6), RGB (2), Indexed Palette (3),
 * Grayscale (0), and Grayscale+Alpha (4).
 * Images are reduced to maxWidth, which keeps the documents light.
 */
export function decodeImageSafe(buf: Buffer, maxWidth: number): DecodedImage | null {
  try {
    if (!buf || buf.length < 24) return null;
    if (buf[0] === 0xff && buf[1] === 0xd8) return readJpeg(buf);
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

    const small = downscale(rgb, alpha, width, height, maxWidth);
    return {
      width: small.width,
      height: small.height,
      color: deflatePredicted(small.rgb, small.width, small.height, 3),
      alpha: deflatePredicted(small.alpha, small.width, small.height, 1),
    };
  } catch {
    return null;
  }
}

/**
 * Normalize text for the WinAnsi-encoded Base-14 fonts. Western accents are kept
 * (é, ö, ü...); other accented letters fall back to their base letter.
 */
export function sanitizeText(value: string | number | undefined | null): string {
  return String(value ?? '')
    .normalize('NFKC')
    .replace(/[\u2010-\u2015]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u20AC/g, 'EUR')
    .replace(/\u2026/g, '...')
    .replace(/[^\x20-\x7E\u00A1-\u00FF]/g, (ch) => {
      const base = ch.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
      return /^[\x20-\x7E]+$/.test(base) ? base : ' ';
    })
    .replace(/\s+/g, ' ')
    .trim();
}

export function esc(value: string | number | undefined | null): string {
  return sanitizeText(value).replace(/[()\\]/g, '\\$&');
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
  return num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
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

/** Serialize one or two A4 page streams plus embedded PNG XObjects into a valid PDF 1.4 buffer. */
export function composeLuxuryPdfBuffer(
  page1Commands: string[],
  page2Commands: string[] | null,
  image: DecodedImage | null,
  brandLogo: DecodedImage | null,
  title = 'LUXUAR',
): Buffer {
  const p1Buf = Buffer.from(page1Commands.join('\n') + '\n', 'latin1');
  const p2Buf = page2Commands
    ? Buffer.from(page2Commands.join('\n') + '\n', 'latin1')
    : null;
  const isMultiPage = Boolean(p2Buf);

  const objects: Buffer[] = [];
  const appendImageXObjects = (
    startObjNum: number,
    img: DecodedImage | null,
    logo: DecodedImage | null,
  ): { xObjectDict: string; extraObjects: Buffer[] } => {
    const entries: string[] = [];
    const extraObjects: Buffer[] = [];
    let nextNum = startObjNum;

    const stream = (dict: string, data: Buffer) =>
      Buffer.concat([
        Buffer.from(`<< /Type /XObject /Subtype /Image ${dict} /Length ${data.length} >>\nstream\n`, 'latin1'),
        data,
        Buffer.from('\nendstream\n', 'latin1'),
      ]);

    const pushImage = (name: string, decoded: DecodedImage) => {
      const { width, height, jpegComponents } = decoded;
      const size = `/Width ${width} /Height ${height} /BitsPerComponent 8`;
      entries.push(`${name} ${nextNum} 0 R`);
      if (jpegComponents || !decoded.alpha) {
        nextNum += 1;
        extraObjects.push(
          stream(
            `${size} /ColorSpace ${jpegComponents === 1 ? '/DeviceGray' : '/DeviceRGB'} /Filter /DCTDecode`,
            decoded.color,
          ),
        );
        return;
      }
      const flate = (colors: number) =>
        `/Filter /FlateDecode /DecodeParms << /Predictor 15 /Colors ${colors} /BitsPerComponent 8 /Columns ${width} >>`;
      extraObjects.push(
        stream(`${size} /ColorSpace /DeviceRGB ${flate(3)} /SMask ${nextNum + 1} 0 R`, decoded.color),
      );
      extraObjects.push(stream(`${size} /ColorSpace /DeviceGray ${flate(1)}`, decoded.alpha));
      nextNum += 2;
    };

    if (img) pushImage('/Im1', img);
    if (logo) pushImage('/Im2', logo);

    const xObjectDict =
      entries.length > 0 ? ` /XObject << ${entries.join(' ')} >>` : '';
    return { xObjectDict, extraObjects };
  };

  if (isMultiPage && p2Buf) {
    const { xObjectDict, extraObjects } = appendImageXObjects(9, image, brandLogo);
    const extraFontStart = 9 + extraObjects.length;
    const fontDict = `/Font << /F1 5 0 R /F2 6 0 R /F3 ${extraFontStart} 0 R /F4 ${extraFontStart + 1} 0 R >>`;
    objects.push(Buffer.from('<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /DisplayDocTitle true >> >>\n', 'latin1'));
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
    objects.push(Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\n', 'latin1'));
    objects.push(Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\n', 'latin1'));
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
    objects.push(Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman /Encoding /WinAnsiEncoding >>\n', 'latin1'));
    objects.push(Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Times-Italic /Encoding /WinAnsiEncoding >>\n', 'latin1'));
  } else {
    // Keep /Im1 at obj 7 and /Im2 at obj 9 (after 1-6) for deterministic XObject numbering.
    const { xObjectDict, extraObjects } = appendImageXObjects(7, image, brandLogo);
    const extraFontStart = 7 + extraObjects.length;
    const fontDict = `/Font << /F1 4 0 R /F2 5 0 R /F3 ${extraFontStart} 0 R /F4 ${extraFontStart + 1} 0 R >>`;
    objects.push(Buffer.from('<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /DisplayDocTitle true >> >>\n', 'latin1'));
    objects.push(Buffer.from('<< /Type /Pages /Kids [3 0 R] /Count 1 >>\n', 'latin1'));
    objects.push(
      Buffer.from(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << ${fontDict}${xObjectDict} >> /Contents 6 0 R >>\n`,
        'latin1',
      ),
    );
    objects.push(Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\n', 'latin1'));
    objects.push(Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\n', 'latin1'));
    objects.push(
      Buffer.concat([
        Buffer.from(`<< /Length ${p1Buf.length} >>\nstream\n`, 'latin1'),
        p1Buf,
        Buffer.from('\nendstream\n', 'latin1'),
      ]),
    );
    objects.push(...extraObjects);
    objects.push(Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman /Encoding /WinAnsiEncoding >>\n', 'latin1'));
    objects.push(Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Times-Italic /Encoding /WinAnsiEncoding >>\n', 'latin1'));
  }

  objects.push(Buffer.from(`<< /Title (${esc(title)}) /Author (LUXUAR) >>\n`, 'latin1'));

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
      `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info ${objects.length} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`,
      'ascii',
    ),
  );

  return Buffer.concat(chunks);
}
