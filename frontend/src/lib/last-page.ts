import { sanitizeRedirectPath } from './deep-links';

const KEY = 'lc_last_page';
const SIGN_IN_PAGES = /^\/(login|register|mfa|verify-email|forgot-password|reset-password)(\/|$)/;

function requestedPage(): string | null {
  const params = new URLSearchParams(window.location.search);
  return params.get('redirect') || params.get('returnUrl');
}

/** Called on every page change, so that signing in can bring the customer back. */
export function rememberPage(): void {
  const { pathname, search } = window.location;
  const page = SIGN_IN_PAGES.test(pathname) ? sanitizeRedirectPath(requestedPage()) : pathname + search;
  try {
    if (page) sessionStorage.setItem(KEY, page);
  } catch {
    // Storage may be blocked: the customer then lands on their account.
  }
}

/** The page to return to after signing in: the one asked for, else the last one visited in this tab. */
export function pageToReturnTo(role?: string | null): string | null {
  const requested = sanitizeRedirectPath(requestedPage(), role);
  if (requested || (role && role !== 'customer')) return requested;
  try {
    return sanitizeRedirectPath(sessionStorage.getItem(KEY), 'customer');
  } catch {
    return null;
  }
}
