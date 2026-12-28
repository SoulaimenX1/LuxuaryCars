import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

import { buildApiUrl } from '@/lib/api';
import { buildBffForwardedHeaders, parseBackendJson } from '@/lib/bff-headers';
import { defaultDashboardForRole, sanitizeRedirectPath } from '@/lib/deep-links';
import { GOOGLE_COOKIE, googleCookieOptions } from '@/lib/google-sign-in';

interface Session {
    accessToken?: string;
    refreshToken?: string;
    expiresIn?: number;
    refreshExpiresIn?: number;
    user?: { role?: string };
    emailVerificationRequired?: boolean;
}

/** Adresse relative : elle reste juste derrière un proxy ou dans Docker. */
function goTo(path: string) {
    const response = new NextResponse(null, { status: 303, headers: { Location: path } });
    response.cookies.set(GOOGLE_COOKIE, '', googleCookieOptions(0));
    return response;
}

// GET /api/auth/google/callback : retour de Google, ouvre la session du client.
export async function GET(request: Request) {
    const query = new URL(request.url).searchParams;
    let saved: { state?: string; nonce?: string; codeVerifier?: string; redirect?: string } = {};
    try {
        saved = JSON.parse((await cookies()).get(GOOGLE_COOKIE)?.value ?? '{}');
    } catch {
        // Cookie illisible : traité comme absent.
    }

    if (query.get('error') === 'access_denied') return goTo('/login?google=cancelled');

    const code = query.get('code');
    if (!code || !saved.state || query.get('state') !== saved.state) return goTo('/login?google=failed');

    try {
        const backend = await fetch(buildApiUrl('/auth/google'), {
            method: 'POST',
            headers: buildBffForwardedHeaders(request),
            body: JSON.stringify({ code, codeVerifier: saved.codeVerifier, nonce: saved.nonce }),
            cache: 'no-store',
        });
        const session = await parseBackendJson<Session>(backend, '');
        if (!backend.ok || !session.accessToken) {
            return goTo(`/login?google=${backend.status === 403 ? 'refused' : 'failed'}`);
        }

        const role = session.user?.role;
        const next = sanitizeRedirectPath(saved.redirect, role);
        // Nouveau client : il confirme son e-mail et saisit son permis avant de continuer.
        const welcome = `/account/profile${next ? `?next=${encodeURIComponent(next)}` : ''}`;
        const response = goTo(session.emailVerificationRequired ? welcome : next || defaultDashboardForRole(role));
        const options = {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax' as const,
            path: '/',
        };
        response.cookies.set('access_token', session.accessToken, { ...options, maxAge: session.expiresIn ?? 900 });
        if (session.refreshToken) {
            response.cookies.set('refresh_token', session.refreshToken, {
                ...options,
                maxAge: session.refreshExpiresIn ?? 30 * 24 * 60 * 60,
            });
        }
        return response;
    } catch {
        return goTo('/login?google=failed');
    }
}
