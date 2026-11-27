import { NextResponse } from 'next/server';
import { buildApiUrl } from '@/lib/api';
import { fetchBackendWithAutoRefresh } from '@/lib/server-auth';

export async function GET() {
    try {
        const backendResponse = await fetchBackendWithAutoRefresh(
            buildApiUrl('/auth/passkeys'),
            { method: 'GET' },
        );

        if (!backendResponse) {
            return NextResponse.json(
                { message: 'Authentication required.' },
                { status: 401 },
            );
        }

        const data = await backendResponse.json().catch(() => ({
            message: 'Failed to fetch passkeys.',
        }));

        return NextResponse.json(data, {
            status: backendResponse.status,
            headers: { 'Cache-Control': 'no-store' },
        });
    } catch {
        return NextResponse.json(
            { message: 'Unable to connect to passkey service.' },
            { status: 500 },
        );
    }
}

export async function DELETE(request: Request) {
    try {
        const url = new URL(request.url);
        let id = url.searchParams.get('id');

        if (!id) {
            try {
                const body = await request.json();
                id = body.id;
            } catch {
                id = null;
            }
        }

        if (!id) {
            return NextResponse.json(
                { message: 'Passkey ID is required.' },
                { status: 400 },
            );
        }

        const backendResponse = await fetchBackendWithAutoRefresh(
            buildApiUrl(`/auth/passkeys/${encodeURIComponent(id)}`),
            { method: 'DELETE' },
        );

        if (!backendResponse) {
            return NextResponse.json(
                { message: 'Authentication required.' },
                { status: 401 },
            );
        }

        const data = await backendResponse.json().catch(() => ({
            message: 'Failed to delete passkey.',
        }));

        return NextResponse.json(data, { status: backendResponse.status });
    } catch {
        return NextResponse.json(
            { message: 'Unable to connect to passkey service.' },
            { status: 500 },
        );
    }
}
