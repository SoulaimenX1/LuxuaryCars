import { NextResponse } from 'next/server';
import { buildApiUrl } from '@/lib/api';
import { buildBffForwardedHeaders, parseBackendJson } from '@/lib/bff-headers';
import { fetchBackendWithAutoRefresh } from '@/lib/server-auth';

interface EnrollVerifyBody {
    token?: string;
    preAuthToken?: string;
}

interface IssueEnrollBody {
    targetUserId?: string;
    verificationNote?: string;
    ttlMinutes?: number;
}

interface BackendEnrollResponse {
    verified?: boolean;
    adminSessionState?: string;
    accessToken?: string;
    refreshToken?: string;
    expiresIn?: number;
    refreshExpiresIn?: number;
    tokenType?: string;
    elevation?: unknown;
    recoveryCodes?: string[];
    count?: number;
    remainingUnusedCount?: number;
    user?: unknown;
    message?: string | string[];
}

export async function POST(request: Request) {
    try {
        const body = (await request.json().catch(() => null)) as EnrollVerifyBody | null;
        if (!body?.token?.trim()) {
            return NextResponse.json(
                { message: 'A verified security enrollment token is required.' },
                { status: 400 },
            );
        }

        const isPreAuth = Boolean(body.preAuthToken);
        const backendResponse = isPreAuth
            ? await fetch(buildApiUrl('/auth/mfa/enroll/verify-preauth'), {
                  method: 'POST',
                  headers: {
                      ...buildBffForwardedHeaders(request),
                      'Content-Type': 'application/json',
                  },
                  body: JSON.stringify({
                      preAuthToken: body.preAuthToken,
                      token: body.token.trim(),
                  }),
                  cache: 'no-store',
              })
            : await fetchBackendWithAutoRefresh(
                  buildApiUrl('/auth/mfa/enroll/verify'),
                  {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ token: body.token.trim() }),
                  },
              );

        if (!backendResponse) {
            return NextResponse.json(
                { message: 'Authentication required.' },
                { status: 401 },
            );
        }

        const data = await parseBackendJson<BackendEnrollResponse>(
            backendResponse,
            'Unable to verify security enrollment token.',
        );

        if (!backendResponse.ok) {
            return NextResponse.json(data, { status: backendResponse.status });
        }

        const response = NextResponse.json(
            {
                verified: true,
                adminSessionState: data.adminSessionState ?? 'ADMIN_VERIFIED',
                elevation: data.elevation,
                recoveryCodes: data.recoveryCodes ?? [],
                count: data.count ?? 0,
                remainingUnusedCount: data.remainingUnusedCount ?? 0,
                ...(data.user ? { user: data.user } : {}),
            },
            { status: 200, headers: { 'Cache-Control': 'no-store' } },
        );

        if (data.accessToken) {
            response.cookies.set('access_token', data.accessToken, {
                httpOnly: true,
                secure: process.env.NODE_ENV === 'production',
                sameSite: 'lax',
                path: '/',
                maxAge: typeof data.expiresIn === 'number' ? data.expiresIn : 900,
            });
        }

        if (data.refreshToken) {
            response.cookies.set('refresh_token', data.refreshToken, {
                httpOnly: true,
                secure: process.env.NODE_ENV === 'production',
                sameSite: 'lax',
                path: '/',
                maxAge:
                    typeof data.refreshExpiresIn === 'number'
                        ? data.refreshExpiresIn
                        : 60 * 60 * 24 * 7,
            });
        }

        return response;
    } catch {
        return NextResponse.json(
            { message: 'Unable to reach security enrollment service.' },
            { status: 500 },
        );
    }
}

export async function PUT(request: Request) {
    try {
        const body = (await request.json().catch(() => null)) as IssueEnrollBody | null;
        if (!body?.targetUserId) {
            return NextResponse.json(
                { message: 'Target administrator ID is required.' },
                { status: 400 },
            );
        }

        const backendResponse = await fetchBackendWithAutoRefresh(
            buildApiUrl('/auth/mfa/enroll/issue'),
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    targetUserId: body.targetUserId,
                    verificationNote: body.verificationNote,
                    ttlMinutes: body.ttlMinutes,
                }),
            },
        );

        if (!backendResponse) {
            return NextResponse.json(
                { message: 'Authentication required.' },
                { status: 401 },
            );
        }

        const data = await backendResponse.json().catch(() => null);
        return NextResponse.json(
            data ?? { message: 'Unable to issue enrollment token.' },
            {
                status: backendResponse.status,
                headers: { 'Cache-Control': 'no-store' },
            },
        );
    } catch {
        return NextResponse.json(
            { message: 'Unable to reach security enrollment service.' },
            { status: 500 },
        );
    }
}
