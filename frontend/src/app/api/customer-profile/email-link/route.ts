import { NextResponse } from 'next/server';

import { buildApiUrl } from '@/lib/api';
import { buildBffForwardedHeaders, parseBackendJson } from '@/lib/bff-headers';

// POST /api/customer-profile/email-link : permis saisi depuis le lien de l'e-mail.
export async function POST(request: Request) {
    const failure = 'Unable to save your driving licence. Please try again.';
    try {
        const { licenceToken, ...profile } = await request.json();
        const response = await fetch(buildApiUrl('/customer-profiles/email-link'), {
            method: 'POST',
            headers: buildBffForwardedHeaders(request, { Authorization: `Bearer ${String(licenceToken)}` }),
            body: JSON.stringify(profile),
            cache: 'no-store',
        });
        return NextResponse.json(await parseBackendJson(response, failure), { status: response.status });
    } catch {
        return NextResponse.json({ message: failure }, { status: 500 });
    }
}
