import { NextResponse } from 'next/server';
import { buildApiUrl } from '@/lib/api';
import { buildBffForwardedHeaders, parseBackendJson } from '@/lib/bff-headers';

interface SkipRequestBody {
    preAuthToken?: string;
}

interface BackendSkipResponse {
    accessToken?: string;
    refreshToken?: string;
    expiresIn?: number;
    refreshExpiresIn?: number;
    tokenType?: string;
    adminSessionState?: string;
    availableMethods?: unknown;
    elevation?: unknown;
    user?: {
        id?: string;
        email?: string;
        firstName?: string;
        lastName?: string;
        role?: string;
    };
    message?: string | string[];
}

export async function POST(request: Request) {
    try {
        const body = (await request.json().catch(() => null)) as SkipRequestBody | null;
        if (!body?.preAuthToken) {
            return NextResponse.json(
                { message: 'Pre-authentication token is required.' },
                { status: 400 },
            );
        }

        const backendResponse = await fetch(buildApiUrl('/auth/mfa/skip'), {
            method: 'POST',
            headers: {
                ...buildBffForwardedHeaders(request),
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ preAuthToken: body.preAuthToken }),
            cache: 'no-store',
        });

        const data = await parseBackendJson<BackendSkipResponse>(
            backendResponse,
            'Unable to enter read-only administrator session.',
        );

        if (!backendResponse.ok) {
            return NextResponse.json(data, { status: backendResponse.status });
        }

        if (!data.accessToken) {
            return NextResponse.json(
                { message: 'Authentication token not returned by server.' },
                { status: 500 },
            );
        }

        const response = NextResponse.json(
            {
                user: data.user,
                tokenType: data.tokenType ?? 'Bearer',
                adminSessionState: data.adminSessionState,
                availableMethods: data.availableMethods,
                elevation: data.elevation,
            },
            { status: 200, headers: { 'Cache-Control': 'no-store' } },
        );

        response.cookies.set('access_token', data.accessToken, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            path: '/',
            maxAge: data.expiresIn ?? 900,
        });

        if (data.refreshToken) {
            response.cookies.set('refresh_token', data.refreshToken, {
                httpOnly: true,
                secure: process.env.NODE_ENV === 'production',
                sameSite: 'lax',
                path: '/',
                maxAge: data.refreshExpiresIn ?? 60 * 60 * 24 * 7,
            });
        }

        return response;
    } catch {
        return NextResponse.json(
            { message: 'Unable to reach security service.' },
            { status: 500 },
        );
    }
}
