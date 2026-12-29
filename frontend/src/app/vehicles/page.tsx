import { buildApiUrl } from '@/lib/api';
import type { VehicleItem } from '@/lib/catalog-types';
import FleetPage from './FleetPage';

// The cars come with the page itself: nothing jumps while they load.
async function loadCatalogue(): Promise<VehicleItem[]> {
  try {
    const response = await fetch(buildApiUrl('/vehicles/catalog'), { cache: 'no-store' });
    const data: unknown = response.ok ? await response.json() : [];
    return Array.isArray(data) ? (data as VehicleItem[]) : [];
  } catch {
    // FleetPage asks again from the browser and shows the error if it still fails.
    return [];
  }
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [initialVehicles, params] = await Promise.all([loadCatalogue(), searchParams]);
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    const first = Array.isArray(value) ? value[0] : value;
    if (first) query.set(key, first);
  }
  return <FleetPage initialVehicles={initialVehicles} initialQuery={query.toString()} />;
}
