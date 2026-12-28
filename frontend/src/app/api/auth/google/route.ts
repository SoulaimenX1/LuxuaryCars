import { createHash, randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';

import { buildApiUrl } from '@/lib/api';
import { GOOGLE_COOKIE, googleCookieOptions, type GoogleSettings } from '@/lib/google-sign-in';

// GET /api/auth/google : envoie le client vers la page de connexion de Google.
export async function GET(request: Request) {
    const settings = await fetch(buildApiUrl('/auth/google/config'), { cache: 'no-store' })
        .then((response) => response.json() as Promise<GoogleSettings>)
        .catch((): GoogleSettings => ({ enabled: false }));

    if (!settings.enabled) {
        return new NextResponse(null, { status: 303, headers: { Location: '/login?google=unavailable' } });
    }

    const state = randomBytes(24).toString('base64url');
    const nonce = randomBytes(24).toString('base64url');
    const codeVerifier = randomBytes(48).toString('base64url');
    const redirect = new URL(request.url).searchParams.get('redirect')?.slice(0, 500) ?? '';

    const google = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    google.search = new URLSearchParams({
        client_id: settings.clientId,
        redirect_uri: settings.redirectUri,
        response_type: 'code',
        scope: 'openid email profile',
        state,
        nonce,
        code_challenge: createHash('sha256').update(codeVerifier).digest('base64url'),
        code_challenge_method: 'S256',
        prompt: 'select_account',
    }).toString();

    const response = NextResponse.redirect(google, 303);
    response.cookies.set(
        GOOGLE_COOKIE,
        JSON.stringify({ state, nonce, codeVerifier, redirect }),
        googleCookieOptions(600),
    );
    return response;
}
