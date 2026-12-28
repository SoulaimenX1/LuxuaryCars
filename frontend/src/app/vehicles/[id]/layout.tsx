import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { buildApiUrl } from '@/lib/api';
import type { VehicleItem } from '@/lib/catalog-types';

type Props = { params: Promise<{ id: string }>; children: ReactNode };

/** Title, description and share image of each car. */
export async function generateMetadata({ params }: Pick<Props, 'params'>): Promise<Metadata> {
  const { id } = await params;
  try {
    const response = await fetch(buildApiUrl('/vehicles/catalog'), {
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(2500),
    });
    if (!response.ok) return {};
    const car = ((await response.json()) as VehicleItem[]).find((item) => item.id === id);
    if (!car) return {};

    const name = car.modelName.startsWith(car.brandName)
      ? car.modelName
      : `${car.brandName} ${car.modelName}`;
    const description = `Rent the ${name} in Budapest: ${car.powerHp} hp, ${car.seats} seats, from €${Math.round(Number(car.dailyPrice)).toLocaleString('en-GB')} per day. Check live availability.`;
    return {
      title: { absolute: `${name} rental | Luxury Cars` },
      description,
      alternates: { canonical: `/vehicles/${id}` },
      openGraph: {
        title: `${name} rental`,
        description,
        url: `/vehicles/${id}`,
        ...(car.imageUrl ? { images: [{ url: car.imageUrl, alt: name }] } : {}),
      },
    };
  } catch {
    // The page still works when the API is restarting.
    return {};
  }
}

export default function VehicleLayout({ children }: Props) {
  return children;
}
