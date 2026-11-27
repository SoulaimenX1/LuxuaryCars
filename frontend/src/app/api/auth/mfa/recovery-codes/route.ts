import { NextResponse } from 'next/server';
import { buildApiUrl } from '@/lib/api';
import { fetchBackendWithAutoRefresh } from '@/lib/server-auth';

export async function GET() {
    try {
        const backendResponse = await fetchBackendWithAutoRefresh(
            buildApiUrl('/auth/mfa/status'),
            { method: 'GET' },
        );
        if (!backendResponse) {
            return NextResponse.json(
                { message: 'Authentication required.' },
                { status: 401 },
            );
        }
        const data = await backendResponse.json().catch(() => null);
        if (!backendResponse.ok) {
            return NextResponse.json(
                data ?? { message: 'Unable to check recovery code status.' },
                { status: backendResponse.status },
            );
        }
        return NextResponse.json(data, {
            status: 200,
            headers: { 'Cache-Control': 'no-store' },
        });
    } catch {
        return NextResponse.json(
            { message: 'Failed to connect to recovery service.' },
            { status: 500 },
        );
    }
}

export async function POST(request: Request) {
    try {
        const rawBody = await request.text().catch(() => '');
        const hasBody = rawBody.trim().length > 0;
        const backendResponse = await fetchBackendWithAutoRefresh(
            buildApiUrl('/auth/mfa/recovery-codes/regenerate'),
            {
                method: 'POST',
                headers: hasBody ? { 'Content-Type': 'application/json' } : undefined,
                body: hasBody ? rawBody : undefined,
            },
        );

        if (!backendResponse) {
            return NextResponse.json(
                { message: 'Authentication required.' },
                { status: 401 },
            );
        }

        const data = await backendResponse.json().catch(() => null);
        if (!backendResponse.ok) {
            return NextResponse.json(
                data ?? { message: 'Unable to regenerate recovery codes.' },
                { status: backendResponse.status },
            );
        }

        const response = NextResponse.json(data, {
            status: 200,
            headers: { 'Cache-Control': 'no-store' },
        });

        if (data?.accessToken && typeof data.accessToken === 'string') {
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
            { message: 'Failed to connect to recovery service.' },
            { status: 500 },
        );
    }
}
