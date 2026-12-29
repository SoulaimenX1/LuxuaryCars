import { NextResponse } from 'next/server';
import { buildApiUrl } from '@/lib/api';
import { buildBffForwardedHeaders } from '@/lib/bff-headers';
import { fetchBackendWithAutoRefresh } from '@/lib/server-auth';

interface StepUpRequestBody {
    method?: 'passkey' | 'recovery';
    response?: unknown;
    code?: string;
}

interface BackendStepUpResponse {
    verified?: boolean;
    adminSessionState?: string;
    accessToken?: string;
    expiresIn?: number;
    elevation?: unknown;
    remainingUnusedCount?: number;
    message?: string | string[];
}

export async function POST(request: Request) {
    try {
        const body = (await request.json().catch(() => null)) as StepUpRequestBody | null;
        if (!body || (body.method !== 'passkey' && body.method !== 'recovery')) {
            return NextResponse.json(
                { message: 'Verification method (passkey or recovery) is required.' },
                { status: 400 },
            );
        }

        const endpoint =
            body.method === 'passkey'
                ? '/auth/mfa/step-up/passkey'
                : '/auth/mfa/step-up/recovery';

        const payload =
            body.method === 'passkey'
                ? { response: body.response }
                : { code: body.code };

        const backendResponse = await fetchBackendWithAutoRefresh(
            buildApiUrl(endpoint),
            {
                method: 'POST',
                headers: buildBffForwardedHeaders(request),
                body: JSON.stringify(payload),
            },
        );

        if (!backendResponse) {
            return NextResponse.json(
                { message: 'Authentication required.' },
                { status: 401 },
            );
        }

        const data = (await backendResponse
            .json()
            .catch(() => null)) as BackendStepUpResponse | null;

        if (!backendResponse.ok || !data) {
            return NextResponse.json(
                data ?? { message: 'Security verification failed.' },
                { status: backendResponse.status },
            );
        }

        const response = NextResponse.json(
            {
                verified: Boolean(data.verified),
                adminSessionState: data.adminSessionState,
                elevation: data.elevation,
                remainingUnusedCount: data.remainingUnusedCount,
            },
            {
                status: 200,
                headers: { 'Cache-Control': 'no-store' },
            },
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

        return response;
    } catch {
        return NextResponse.json(
            { message: 'Unable to reach security verification service.' },
            { status: 500 },
        );
    }
}

export async function DELETE() {
    try {
        const backendResponse = await fetchBackendWithAutoRefresh(
            buildApiUrl('/auth/mfa/elevation/revoke'),
            { method: 'POST' },
        );
        if (!backendResponse) {
            return NextResponse.json(
                { message: 'Authentication required.' },
                { status: 401 },
            );
        }
        const data = await backendResponse.json().catch(() => ({ elevated: false }));
        return NextResponse.json(data, {
            status: backendResponse.status,
            headers: { 'Cache-Control': 'no-store' },
        });
    } catch {
        return NextResponse.json(
            { message: 'Unable to revoke elevated session.' },
            { status: 500 },
        );
    }
}
