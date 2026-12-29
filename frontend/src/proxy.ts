import { NextResponse, type NextRequest } from 'next/server';
import {
    decodeJwtPayload,
    isJwtExpiredOrExpiring,
    refreshTokensDeduplicated,
    setAuthCookiesOnResponse,
     type RotatedTokens,
} from '@/lib/server-auth';
import { loginUrl } from '@/lib/deep-links';

const BYPASS_REFRESH_PATHS = new Set([
    '/api/auth/login',
    '/api/auth/logout',
    '/api/auth/register',
    '/api/auth/refresh',
    '/api/auth/password-reset/request',
    '/api/auth/password-reset/confirm',
    '/api/auth/verify-email/request',
    '/api/auth/verify-email/confirm',
]);

const isDev = process.env.NODE_ENV === 'development';

// What a page may load. Inline scripts only run with the code of this visit.
function contentSecurityPolicy(nonce: string): string {
    return [
        "default-src 'self'",
        `script-src 'self' 'nonce-${nonce}'${isDev ? " 'unsafe-eval'" : ''}`,
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: blob:",
        "media-src 'self'",
        "font-src 'self' data:",
        `connect-src 'self'${isDev ? ' ws:' : ''}`,
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'",
    ].join('; ');
}

/** Continue to the page or API route; pages receive their security policy. */
function proceed(request: NextRequest): NextResponse {
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set('cookie', request.cookies.toString());
    if (request.nextUrl.pathname.startsWith('/api/')) {
        return NextResponse.next({ request: { headers: requestHeaders } });
    }
    const nonce = btoa(crypto.randomUUID());
    const policy = contentSecurityPolicy(nonce);
    requestHeaders.set('x-nonce', nonce);
    requestHeaders.set('content-security-policy', policy);
    const response = NextResponse.next({ request: { headers: requestHeaders } });
    response.headers.set('Content-Security-Policy', policy);
    return response;
}

function enforcePageRbac(
    request: NextRequest,
    effectiveToken: string | undefined,
): NextResponse | null {
    const { pathname } = request.nextUrl;

    if (pathname.startsWith('/api/')) {
        return null;
    }

    const validToken =
        effectiveToken && !isJwtExpiredOrExpiring(effectiveToken, 0)
            ? effectiveToken
            : undefined;
    const payload = decodeJwtPayload(validToken);
    const role = payload?.role;
    // Signing in brings the visitor back to the page they asked for.
    const signIn = () => NextResponse.redirect(
        new URL(loginUrl(pathname + request.nextUrl.search), request.url),
    );

    if (pathname === '/admin' || pathname.startsWith('/admin/')) {
        if (!validToken || !role) {
            return signIn();
        }
        if (role === 'customer') {
            return NextResponse.redirect(new URL('/account', request.url));
        }
        if (role !== 'admin' && role !== 'staff') {
            return NextResponse.redirect(new URL('/login', request.url));
        }
        return null;
    }

    if (pathname === '/account' || pathname.startsWith('/account/')) {
        if (!validToken || !role) {
            return signIn();
        }
        if (role === 'admin') {
            return NextResponse.redirect(new URL('/admin', request.url));
        }
        if (role === 'staff') {
            return NextResponse.redirect(
                new URL('/admin/rentals', request.url),
            );
        }
        if (role !== 'customer') {
            return NextResponse.redirect(new URL('/login', request.url));
        }
        return null;
    }

    const isCustomerBookingRoute =
        pathname === '/reservations' ||
        pathname.startsWith('/reservations/') ||
        /^\/vehicles\/[^/]+\/reserve\/?$/.test(pathname);

    if (isCustomerBookingRoute && role === 'admin') {
        return NextResponse.redirect(
            new URL('/admin/reservations', request.url),
        );
    }

    if (isCustomerBookingRoute && role === 'staff') {
        return NextResponse.redirect(new URL('/admin/rentals', request.url));
    }

    return null;
}

export async function proxy(request: NextRequest) {
    const { pathname } = request.nextUrl;

    // Another website may never trigger an action here (CSRF). The browser sets
    // this header itself; SameSite cookies already block the signed-in cases.
    if (
        pathname.startsWith('/api/') &&
        !['GET', 'HEAD', 'OPTIONS'].includes(request.method) &&
        request.headers.get('sec-fetch-site') === 'cross-site'
    ) {
        return NextResponse.json({ message: 'Request refused' }, { status: 403 });
    }

    if (BYPASS_REFRESH_PATHS.has(pathname)) {
        return NextResponse.next();
    }

    const accessToken = request.cookies.get('access_token')?.value;
    const refreshToken = request.cookies.get('refresh_token')?.value;

    let rotated: RotatedTokens | null = null;

    if (
        refreshToken &&
        (!accessToken || isJwtExpiredOrExpiring(accessToken, 30))
    ) {
        rotated = await refreshTokensDeduplicated(refreshToken);
    }

    const effectiveToken = rotated?.accessToken ?? accessToken;
    const rbacRedirect = enforcePageRbac(request, effectiveToken);

    if (rbacRedirect) {
        if (rotated) {
            setAuthCookiesOnResponse(rbacRedirect, rotated);
        }
        return rbacRedirect;
    }

    if (!rotated) {
        return proceed(request);
    }

    request.cookies.set('access_token', rotated.accessToken);
    request.cookies.set('refresh_token', rotated.refreshToken);

    const response = proceed(request);
    setAuthCookiesOnResponse(response, rotated);
    return response;
}

export const config = {
    matcher: [
        '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|woff|woff2)$).*)',
    ],
};

