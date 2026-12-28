import type { MetadataRoute } from 'next';

import { buildApiUrl } from '@/lib/api';

export const dynamic = 'force-dynamic';

// ==========================================================
// SITEMAP.XML
// ==========================================================
//
// Seules les pages publiques indexables sont listées.
// Les pages privées sont exclues via robots.ts.
// ==========================================================

const baseUrl =
  process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';

async function vehicleIds(): Promise<string[]> {
  try {
    const response = await fetch(buildApiUrl('/vehicles/catalog'), {
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return [];
    return ((await response.json()) as { id: string }[]).map((vehicle) => vehicle.id);
  } catch {
    return [];
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const lastModified = new Date();
  const vehicles = await vehicleIds();

  return [
    {
      url: `${baseUrl}/`,
      lastModified,
      changeFrequency: 'weekly',
      priority: 1,
    },
    {
      url: `${baseUrl}/vehicles`,
      lastModified,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/contact`,
      lastModified,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    ...['terms', 'privacy'].map((page) => ({
      url: `${baseUrl}/${page}`,
      lastModified,
      changeFrequency: 'yearly' as const,
      priority: 0.3,
    })),
    ...vehicles.map((id) => ({
      url: `${baseUrl}/vehicles/${id}`,
      lastModified,
      changeFrequency: 'weekly' as const,
      priority: 0.7,
    })),
  ];
}
