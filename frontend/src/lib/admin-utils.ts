import { readApiError } from './error-messages';

export type CsvCellValue = string | number | boolean | null | undefined;

export interface CsvExportOptions {
  delimiter?: ',' | ';';
}

/** Detect Excel's regional Windows list separator (`;` on comma-decimal European Windows, `,` elsewhere). */
export function detectExcelCsvDelimiter(): ',' | ';' {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return ',';
  }
  const platformHint = `${navigator.platform ?? ''} ${navigator.userAgent ?? ''}`;
  if (!/Win/i.test(platformHint)) {
    return ',';
  }
  try {
    return new Intl.NumberFormat().format(1.1).includes(',') ? ';' : ',';
  } catch {
    return ',';
  }
}

/** Produce a filesystem-safe `.csv` filename across OS explorers. */
export function sanitizeCsvFilename(filename: string): string {
  const withoutExt = filename.replace(/\.csv$/i, '').trim() || 'export';
  const safe = withoutExt
    .replace(/[<>:"/\\|?*\s]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return `${safe || 'export'}.csv`;
}

/** Format timestamps into comma-free spreadsheet DateTime (`YYYY-MM-DD HH:mm`) for reliable sorting. */
export function formatCsvDateTime(value: string | Date | null | undefined): string {
  if (!value) return '';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) {
    return String(value).replace(/[\r\n]+/g, ' ').trim();
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Format calendar dates cleanly as `YYYY-MM-DD`. */
export function formatCsvDate(value: string | Date | null | undefined): string {
  if (!value) return '';
  const raw = typeof value === 'string' ? value.trim() : '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) {
    return raw.replace(/[\r\n]+/g, ' ').trim();
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Parse and normalize monetary/numeric CSV cells without emitting `NaN` or `Infinity`. */
export function formatCsvAmount(
  value: number | string | null | undefined,
  decimals = 2,
): string {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value.toFixed(decimals) : '';
  }
  let cleaned = value.trim().replace(/[^0-9.,-]/g, '');
  if (!cleaned) return '';
  const lastComma = cleaned.lastIndexOf(',');
  const lastDot = cleaned.lastIndexOf('.');
  if (lastComma !== -1 && lastDot !== -1) {
    cleaned = lastDot > lastComma ? cleaned.replace(/,/g, '') : cleaned.replace(/\./g, '').replace(',', '.');
  } else if (lastComma !== -1) {
    cleaned = cleaned.replace(',', '.');
  }
  const num = Number(cleaned);
  return Number.isFinite(num) ? num.toFixed(decimals) : '';
}

/** Escape a single CSV cell safely (RFC-4180 + formula-injection guard without corrupting numeric negatives or spaced phones). */
export function serializeCsvCell(value: CsvCellValue): string {
  if (value === null || value === undefined) {
    return '""';
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? `"${String(value)}"` : '""';
  }
  if (typeof value === 'boolean') {
    return `"${value ? 'Yes' : 'No'}"`;
  }
  let text = String(value).replace(/\r\n|\r|\n/g, ' ');
  const trimmedStart = text.trimStart();
  const trimmed = trimmedStart.trim();
  const isPureNumeric = /^[+-]?\d+(?:\.\d+)?$/.test(trimmed);
  const isSpacedPhone =
    /^\+\d{1,4}(?:[\s()./-]*\d+)+$/.test(trimmed) && /[\s()]/.test(trimmed);
  if (
    /^[=@\t]/.test(trimmedStart) ||
    (!isPureNumeric && !isSpacedPhone && /^[+-]/.test(trimmedStart))
  ) {
    text = `'${text}`;
  }
  return `"${text.replace(/"/g, '""')}"`;
}

/** Build a UTF-8 BOM RFC-4180 CSV payload with strict header/row column count alignment. */
export function buildCsvContent(
  headers: readonly string[],
  rows: ReadonlyArray<ReadonlyArray<CsvCellValue>>,
  options?: CsvExportOptions,
): string {
  const delimiter = options?.delimiter ?? ',';
  const colCount = headers.length;
  const headerLine = headers.map((h) => serializeCsvCell(h)).join(delimiter);
  const bodyLines = rows.map((row) => {
    const normalized: CsvCellValue[] = [];
    for (let i = 0; i < colCount; i += 1) {
      normalized.push(i < row.length ? row[i] : '');
    }
    return normalized.map((cell) => serializeCsvCell(cell)).join(delimiter);
  });
  return `\uFEFF${[headerLine, ...bodyLines].join('\r\n')}`;
}

/** Export tabular admin records as a UTF-8 BOM CSV file. Returns false when no data rows are present. */
export function downloadCsv(
  filename: string,
  headers: readonly string[],
  rows: ReadonlyArray<ReadonlyArray<CsvCellValue>>,
  options?: CsvExportOptions,
): boolean {
  if (typeof window === 'undefined' || headers.length === 0 || rows.length === 0) {
    return false;
  }
  const delimiter = options?.delimiter ?? detectExcelCsvDelimiter();
  const content = buildCsvContent(headers, rows, { delimiter });
  const blob = new Blob([content], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = sanitizeCsvFilename(filename);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

/** Download a binary document/PDF safely via fetch+Blob without navigating away on errors. */
export async function downloadBlobFile(
  url: string,
  fallbackFilename: string,
): Promise<{ ok: true } | { ok: false; title: string; message: string }> {
  try {
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) {
      const parsed = await readApiError(response, 'Unable to download document.');
      return { ok: false, title: parsed.title, message: parsed.message };
    }
    const disposition = response.headers.get('content-disposition') ?? '';
    const filenameMatch = /filename\*?=(?:UTF-8''|")?([^";\n]+)/i.exec(disposition);
    const filename = filenameMatch?.[1]
      ? decodeURIComponent(filenameMatch[1].replace(/"/g, '').trim())
      : fallbackFilename;

    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    return { ok: true };
  } catch {
    return {
      ok: false,
      title: 'Download failed',
      message: 'Unable to download document right now. Please try again.',
    };
  }
}

const currencyFormatterCache = new Map<string, Intl.NumberFormat>();
const integerFormatter = new Intl.NumberFormat('en-GB');
const adminDateFormatter = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});
const adminDateTimeFormatter = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

function getCurrencyFormatter(currency: string, fractionDigits: number): Intl.NumberFormat {
  const key = `${currency}:${fractionDigits}`;
  let fmt = currencyFormatterCache.get(key);
  if (!fmt) {
    fmt = new Intl.NumberFormat('en-GB', {
      style: 'currency',
      currency,
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    });
    currencyFormatterCache.set(key, fmt);
  }
  return fmt;
}

/** Format numeric counters cleanly (`12,450`) using cached Intl formatter. */
export function formatAdminNumber(value: number | string | null | undefined, fallback = '0'): string {
  const num = Number(value);
  return Number.isFinite(num) ? integerFormatter.format(num) : fallback;
}

/** Format signed monetary delta cleanly (`-€50.00` instead of `€-50`). */
export function formatSignedCurrency(
  amount: number | string | null | undefined,
  currency = 'EUR',
  fractionDigits = 2,
): string {
  const num = Number(amount);
  const safe = Number.isFinite(num) ? num : 0;
  const formatted = getCurrencyFormatter(currency, fractionDigits).format(Math.abs(safe));
  if (safe < 0) return `-${formatted}`;
  if (safe > 0) return `+${formatted}`;
  return formatted;
}

/** Format positive/standard currency values uniformly in admin portals. */
export function formatAdminCurrency(
  amount: number | string | null | undefined,
  currency = 'EUR',
  fractionDigits = 2,
): string {
  const num = Number(amount);
  const safe = Number.isFinite(num) ? num : 0;
  const formatted = getCurrencyFormatter(currency, fractionDigits).format(Math.abs(safe));
  return safe < 0 ? `-${formatted}` : formatted;
}

/** Format ISO dates consistently across admin portals (`21 Nov 2026`). */
export function formatAdminDate(
  value: string | Date | null | undefined,
  fallback = '—',
): string {
  if (!value) return fallback;
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return typeof value === 'string' ? value : fallback;
  return adminDateFormatter.format(d);
}

/** Format ISO timestamps consistently across admin portals (`21 Nov 2026, 14:30`). */
export function formatAdminDateTime(
  value: string | Date | null | undefined,
  fallback = '—',
): string {
  if (!value) return fallback;
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return typeof value === 'string' ? value : fallback;
  return adminDateTimeFormatter.format(d);
}

/** Convert an ISO timestamp to a local `<input type="datetime-local">` value. */
export function toLocalDateTimeInput(value: string | Date | null | undefined): string {
  if (!value) return '';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Convert snake_case or uppercase internal status enums to readable labels. */
export function formatEnumLabel(value: string | null | undefined): string {
  if (!value) return '—';
  const cleaned = value.trim();
  if (!cleaned) return '—';
  const known: Record<string, string> = {
    environment_fallback: 'Environment Defaults',
    database: 'Database Policy',
    active_rental: 'Active Rental',
    awaiting_payment: 'Awaiting Payment',
    cancelled_unpaid: 'Cancelled (Unpaid)',
    no_show: 'No Show',
    bank_transfer: 'Bank Transfer',
    rental_payment: 'Rental Payment',
    deposit_payment: 'Security Deposit',
    charge_payment: 'Additional Charge',
    agency_payment_requested: 'Agency Approval Pending',
  };
  const key = cleaned.toLowerCase();
  if (known[key]) return known[key];
  return cleaned
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

/** Slice a dataset into paginated results with clamped page bounds. */
export function paginateItems<T>(
  items: readonly T[],
  page: number,
  pageSize: number,
): {
  items: T[];
  page: number;
  totalPages: number;
  totalItems: number;
  startIndex: number;
  endIndex: number;
} {
  const safePageSize = Math.max(1, pageSize);
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize));
  const clampedPage = Math.min(Math.max(1, page), totalPages);
  const start = (clampedPage - 1) * safePageSize;
  const slice = items.slice(start, start + safePageSize);
  return {
    items: slice,
    page: clampedPage,
    totalPages,
    totalItems,
    startIndex: totalItems === 0 ? 0 : start + 1,
    endIndex: Math.min(totalItems, start + safePageSize),
  };
}
