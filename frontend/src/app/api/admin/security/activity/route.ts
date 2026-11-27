import { NextResponse } from 'next/server';
import { buildApiUrl } from '@/lib/api';
import { fetchBackendWithAutoRefresh } from '@/lib/server-auth';

export async function GET(request: Request) {
    try {
        const { searchParams } = new URL(request.url);
        const category = searchParams.get('category');
        const page = searchParams.get('page');
        const limit = searchParams.get('limit');

        const query = new URLSearchParams();
        if (category) query.set('category', category);
        if (page) query.set('page', page);
        if (limit) query.set('limit', limit);

        const qs = query.toString();
        const url = buildApiUrl(`/admin/security/activity${qs ? `?${qs}` : ''}`);
        const backendResponse = await fetchBackendWithAutoRefresh(url, {
            method: 'GET',
        });

        if (!backendResponse) {
            return NextResponse.json(
                { message: 'Authentication required.' },
                { status: 401 },
            );
        }

        const data = await backendResponse.json().catch(() => null);
        return NextResponse.json(
            data ?? { events: [], total: 0 },
            {
                status: backendResponse.status,
                headers: { 'Cache-Control': 'no-store' },
            },
        );
    } catch {
        return NextResponse.json(
            { message: 'Unable to load security activity.' },
            { status: 500 },
        );
    }
}
