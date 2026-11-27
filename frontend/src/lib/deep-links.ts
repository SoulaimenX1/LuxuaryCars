export type AdminReservationTab = 'overview' | 'finance';
export type AdminCustomerTab = 'overview' | 'licence' | 'reservations' | 'activity';
export type AdminVehicleAction = 'inspect' | 'edit' | 'media';
export type AdminMaintenanceTab = 'active' | 'review' | 'history';
export type AdminFinanceTab = 'requests' | 'transactions' | 'documents' | 'history';

const SAFE_ID_REGEX = /^[a-zA-Z0-9._:-]{1,128}$/;

export function isSafeId(value: string | null | undefined): value is string {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  return SAFE_ID_REGEX.test(trimmed);
}

export function cleanSafeId(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return SAFE_ID_REGEX.test(trimmed) ? trimmed : null;
}

export function defaultDashboardForRole(role?: string | null): string {
  if (role === 'admin') return '/admin';
  if (role === 'staff') return '/admin/rentals';
  return '/account';
}

export function sanitizeRedirectPath(
  raw: string | null | undefined,
  role?: string | null,
): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return null;
  }
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('/login') ||
    lower.startsWith('/register') ||
    lower.startsWith('/mfa') ||
    lower.startsWith('/auth')
  ) {
    return null;
  }
  if (lower.startsWith('/admin') && role && role !== 'admin' && role !== 'staff') {
    return null;
  }
  return trimmed;
}

export function loginUrl(redirectPath?: string | null): string {
  const safe = sanitizeRedirectPath(redirectPath);
  if (!safe) return '/login';
  return `/login?redirect=${encodeURIComponent(safe)}`;
}

function buildUrl(
  basePath: string,
  params: Record<string, string | null | undefined>,
  hash?: string,
): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value.trim() !== '') {
      query.set(key, value.trim());
    }
  }
  const qs = query.toString();
  const suffix = hash ? `#${hash.replace(/^#/, '')}` : '';
  return `${basePath}${qs ? `?${qs}` : ''}${suffix}`;
}

export function adminReservationUrl(opts?: {
  reservationId?: string | null;
  focus?: string | null;
  customerId?: string | null;
  vehicleId?: string | null;
  status?: string | null;
  tab?: AdminReservationTab | null;
}): string {
  return buildUrl('/admin/reservations', {
    reservationId: cleanSafeId(opts?.reservationId),
    focus: opts?.focus ?? null,
    customerId: cleanSafeId(opts?.customerId),
    vehicleId: cleanSafeId(opts?.vehicleId),
    status: opts?.status ?? null,
    tab: opts?.tab ?? null,
  });
}

export function adminCustomerUrl(
  customerId: string,
  opts?: { tab?: AdminCustomerTab | null },
): string {
  return buildUrl('/admin/customers', {
    customerId: cleanSafeId(customerId),
    tab: opts?.tab ?? null,
  });
}

export function adminVehicleUrl(
  vehicleId: string,
  opts?: { action?: AdminVehicleAction | null; filter?: string | null },
): string {
  return buildUrl('/admin/vehicles', {
    vehicleId: cleanSafeId(vehicleId),
    action: opts?.action ?? 'inspect',
    filter: opts?.filter ?? null,
  });
}

export function adminMaintenanceUrl(opts?: {
  vehicleId?: string | null;
  recordId?: string | null;
  tab?: AdminMaintenanceTab | null;
}): string {
  return buildUrl('/admin/maintenance', {
    vehicleId: cleanSafeId(opts?.vehicleId),
    recordId: cleanSafeId(opts?.recordId),
    tab: opts?.tab ?? null,
  });
}

export function adminFinanceUrl(opts?: {
  tab?: AdminFinanceTab | null;
  filter?: string | null;
  reservationId?: string | null;
  transactionId?: string | null;
  requestId?: string | null;
}): string {
  return buildUrl('/admin/finance', {
    tab: opts?.tab ?? null,
    filter: opts?.filter ?? null,
    reservationId: cleanSafeId(opts?.reservationId),
    transactionId: cleanSafeId(opts?.transactionId),
    requestId: cleanSafeId(opts?.requestId),
  });
}

export function adminRentalUrl(opts?: {
  rentalId?: string | null;
  reservationId?: string | null;
  vehicleId?: string | null;
  customerId?: string | null;
  filter?: 'all' | 'overdue' | null;
}): string {
  return buildUrl('/admin/rentals', {
    rentalId: cleanSafeId(opts?.rentalId),
    reservationId: cleanSafeId(opts?.reservationId),
    vehicleId: cleanSafeId(opts?.vehicleId),
    customerId: cleanSafeId(opts?.customerId),
    filter: opts?.filter ?? null,
  });
}

export function adminReturnUrl(opts?: {
  reservationId?: string | null;
  vehicleId?: string | null;
  customerId?: string | null;
  action?: 'settle' | null;
}): string {
  return buildUrl('/admin/returns', {
    reservationId: cleanSafeId(opts?.reservationId),
    vehicleId: cleanSafeId(opts?.vehicleId),
    customerId: cleanSafeId(opts?.customerId),
    action: opts?.action ?? null,
  });
}

export function adminAvailabilityUrl(opts?: {
  vehicleId?: string | null;
  month?: string | null;
}): string {
  return buildUrl('/admin/availability', {
    vehicleId: cleanSafeId(opts?.vehicleId),
    month: opts?.month ?? null,
  });
}

export function adminHistoryUrl(opts?: {
  reservationId?: string | null;
  vehicleId?: string | null;
  customerId?: string | null;
  status?: string | null;
}): string {
  return buildUrl('/admin/history', {
    reservationId: cleanSafeId(opts?.reservationId),
    vehicleId: cleanSafeId(opts?.vehicleId),
    customerId: cleanSafeId(opts?.customerId),
    status: opts?.status ?? null,
  });
}

export function adminPricingUrl(opts?: {
  section?: 'insights' | null;
  recommendationId?: string | null;
}): string {
  return buildUrl(
    '/admin/pricing',
    { recommendationId: cleanSafeId(opts?.recommendationId) },
    opts?.section === 'insights' ? 'insights' : undefined,
  );
}

export function accountReservationsUrl(opts?: {
  reservationId?: string | null;
  focus?: string | null;
}): string {
  return buildUrl('/account/reservations', {
    reservationId: cleanSafeId(opts?.reservationId),
    focus: opts?.focus ?? null,
  });
}

export function accountRentalsUrl(opts?: {
  rentalId?: string | null;
  reservationId?: string | null;
  filter?: string | null;
}): string {
  return buildUrl('/account/rentals', {
    rentalId: cleanSafeId(opts?.rentalId),
    reservationId: cleanSafeId(opts?.reservationId),
    filter: opts?.filter ?? null,
  });
}

export function accountPaymentsUrl(opts?: {
  reservationId?: string | null;
  focus?: string | null;
  filter?: string | null;
}): string {
  return buildUrl('/account/payments', {
    reservationId: cleanSafeId(opts?.reservationId),
    focus: opts?.focus ?? null,
    filter: opts?.filter ?? null,
  });
}

export function scrollAndHighlightElement(selector: string, durationMs = 2800): boolean {
  if (typeof document === 'undefined') return false;
  const el = document.querySelector<HTMLElement>(selector);
  if (!el) return false;
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.setAttribute('data-deep-link-highlight', 'true');
  window.setTimeout(() => {
    if (document.body.contains(el)) {
      el.removeAttribute('data-deep-link-highlight');
    }
  }, durationMs);
  return true;
}

export function replaceQueryParams(
  updates: Record<string, string | null | undefined>,
  mode: 'replace' | 'push' = 'replace',
): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  let changed = false;

  for (const [key, value] of Object.entries(updates)) {
    const prev = url.searchParams.get(key);
    if (value === undefined || value === null || value === '') {
      if (url.searchParams.has(key)) {
        url.searchParams.delete(key);
        changed = true;
      }
    } else if (prev !== value) {
      url.searchParams.set(key, value);
      changed = true;
    }
  }

  if (!changed) return;
  const next = `${url.pathname}${url.search}${url.hash}`;
  if (mode === 'push') {
    window.history.pushState(null, '', next);
  } else {
    window.history.replaceState(null, '', next);
  }
}
