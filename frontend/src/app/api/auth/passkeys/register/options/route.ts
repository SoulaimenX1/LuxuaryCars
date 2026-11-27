import { NextResponse } from 'next/server';
import { buildApiUrl } from '@/lib/api';
import { fetchBackendWithAutoRefresh } from '@/lib/server-auth';

export async function POST() {
    try {
        const backendResponse = await fetchBackendWithAutoRefresh(
            buildApiUrl('/auth/passkeys/register/options'),
            { method: 'POST' },
        );

        if (!backendResponse) {
            return NextResponse.json(
                { message: 'Authentication required to enroll a passkey.' },
                { status: 401 },
            );
        }

        const data = await backendResponse.json().catch(() => ({
            message: 'Failed to generate passkey registration options.',
        }));

        return NextResponse.json(data, { status: backendResponse.status });
    } catch {
        return NextResponse.json(
            { message: 'Unable to connect to passkey service.' },
            { status: 500 },
        );
    }
}
