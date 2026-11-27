import { NextResponse } from 'next/server';
import { buildApiUrl } from '@/lib/api';
import { fetchBackendWithAutoRefresh } from '@/lib/server-auth';

export async function POST(request: Request) {
    try {
        const body = await request.json();

        const backendResponse = await fetchBackendWithAutoRefresh(
            buildApiUrl('/auth/passkeys/register/verify'),
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            },
        );

        if (!backendResponse) {
            return NextResponse.json(
                { message: 'Authentication required to complete passkey enrollment.' },
                { status: 401 },
            );
        }

        const data = await backendResponse.json().catch(() => ({
            message: 'Failed to verify passkey registration.',
        }));

        return NextResponse.json(data, { status: backendResponse.status });
    } catch {
        return NextResponse.json(
            { message: 'Unable to connect to passkey service.' },
            { status: 500 },
        );
    }
}
