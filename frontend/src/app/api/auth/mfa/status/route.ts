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
        return NextResponse.json(
            data ?? { message: 'Unable to load MFA status.' },
            {
                status: backendResponse.status,
                headers: { 'Cache-Control': 'no-store' },
            },
        );
    } catch {
        return NextResponse.json(
            { message: 'Unable to reach security status service.' },
            { status: 500 },
        );
    }
}
