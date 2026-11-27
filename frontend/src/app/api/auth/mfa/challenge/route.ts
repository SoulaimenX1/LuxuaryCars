import { NextResponse } from 'next/server';
import { buildApiUrl } from '@/lib/api';
import { buildBffForwardedHeaders, parseBackendJson } from '@/lib/bff-headers';

interface ChallengeRequestBody {
    preAuthToken?: string;
}

export async function POST(request: Request) {
    try {
        const body = (await request.json().catch(() => null)) as ChallengeRequestBody | null;
        if (!body?.preAuthToken) {
            return NextResponse.json(
                { message: 'Pre-authentication token is required.' },
                { status: 400 },
            );
        }

        const backendResponse = await fetch(buildApiUrl('/auth/mfa/challenge'), {
            method: 'POST',
            headers: {
                ...buildBffForwardedHeaders(request),
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ preAuthToken: body.preAuthToken }),
            cache: 'no-store',
        });

        const data = await parseBackendJson<Record<string, unknown>>(
            backendResponse,
            'Unable to load verification challenge details.',
        );

        return NextResponse.json(data, {
            status: backendResponse.status,
            headers: { 'Cache-Control': 'no-store' },
        });
    } catch {
        return NextResponse.json(
            { message: 'Unable to reach security verification service.' },
            { status: 500 },
        );
    }
}
