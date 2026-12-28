import { cache } from 'react';

import { buildApiUrl } from './api';
import { DEFAULT_SITE_SETTINGS, type SiteSettings } from './site-settings-types';

/** Public values of the admin Settings page, read once per request. */
export const getSiteSettings = cache(async (): Promise<SiteSettings> => {
    try {
        const response = await fetch(buildApiUrl('/settings/public'), {
            cache: 'no-store',
            signal: AbortSignal.timeout(2500),
        });
        if (!response.ok) return DEFAULT_SITE_SETTINGS;
        const data = (await response.json()) as Partial<SiteSettings>;
        return { ...DEFAULT_SITE_SETTINGS, ...data };
    } catch {
        // The site must still render when the API is restarting.
        return DEFAULT_SITE_SETTINGS;
    }
});
