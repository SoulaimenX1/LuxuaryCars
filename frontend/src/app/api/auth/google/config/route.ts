import { NextResponse } from 'next/server';

import { buildApiUrl } from '@/lib/api';
import type { GoogleSettings } from '@/lib/google-sign-in';

// GET /api/auth/google/config : le bouton Google doit-il s'afficher ?
export async function GET() {
    const settings = await fetch(buildApiUrl('/auth/google/config'), { cache: 'no-store' })
        .then((response) => response.json() as Promise<GoogleSettings>)
        .catch((): GoogleSettings => ({ enabled: false }));
    return NextResponse.json({ enabled: settings.enabled === true });
}
