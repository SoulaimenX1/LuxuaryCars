import { NextResponse } from 'next/server';

import { buildApiUrl } from '@/lib/api';
import { buildBffForwardedHeaders, extractRetryAfterHeaders, parseBackendJson } from '@/lib/bff-headers';
import { fetchBackendWithAutoRefresh } from '@/lib/server-auth';

const FAILED = 'Unable to verify your email. Please try again.';

/** Confirms the signed-in customer's email with the 6 digits they received. */
export async function POST(request: Request) {
    try {
        const { code } = (await request.json()) as { code?: unknown };
        const response = await fetchBackendWithAutoRefresh(buildApiUrl('/auth/verify-email/code'), {
            method: 'POST',
            headers: buildBffForwardedHeaders(request),
            body: JSON.stringify({ code }),
        });
        if (!response) {
            return NextResponse.json({ message: 'Please sign in again.' }, { status: 401 });
        }
        return NextResponse.json(await parseBackendJson(response, FAILED), {
            status: response.status,
            headers: extractRetryAfterHeaders(response),
        });
    } catch {
        return NextResponse.json({ message: FAILED }, { status: 500 });
    }
}
