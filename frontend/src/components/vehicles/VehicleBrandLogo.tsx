'use client';

import Image from 'next/image';
import { useState } from 'react';
import { resolveBrandLogoUrl } from '@/lib/vehicle-identity';
import { canOptimizeImage } from '@/components/vehicles/VehicleThumbnail';
import styles from './vehicle-identity.module.css';

export type VehicleBrandLogoSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

export interface VehicleBrandLogoProps {
  brandName?: string | null;
  logoUrl?: string | null;
  brandLogoUrl?: string | null;
  size?: VehicleBrandLogoSize | number;
  showName?: boolean;
  labelMode?: 'inline' | 'badge-only';
  className?: string;
}

const PIXEL_SIZE_MAP: Record<VehicleBrandLogoSize, number> = {
  xs: 18,
  sm: 20,
  md: 24,
  lg: 30,
  xl: 40,
};

function resolveLogoSizeToken(size: VehicleBrandLogoSize | number): VehicleBrandLogoSize {
  if (typeof size !== 'number') return size;
  if (size <= 18) return 'xs';
  if (size <= 22) return 'sm';
  if (size <= 26) return 'md';
  if (size <= 34) return 'lg';
  return 'xl';
}

function badgeSizeClass(size: VehicleBrandLogoSize): string {
  switch (size) {
    case 'xs':
      return styles.brandBadgeXs;
    case 'sm':
      return styles.brandBadgeSm;
    case 'lg':
      return styles.brandBadgeLg;
    case 'xl':
      return styles.brandBadgeXl;
    default:
      return styles.brandBadgeMd;
  }
}

export function VehicleBrandLogo({
  brandName,
  logoUrl,
  brandLogoUrl,
  size = 'sm',
  showName = false,
  labelMode = 'inline',
  className,
}: VehicleBrandLogoProps) {
  const safeName = (brandName ?? '').trim();
  const normalizedLogo = resolveBrandLogoUrl({ logoUrl: logoUrl ?? brandLogoUrl ?? null });
  const [failedLogoUrl, setFailedLogoUrl] = useState<string | null>(null);

  const hasValidLogo = Boolean(normalizedLogo && failedLogoUrl !== normalizedLogo);
  const sizeToken = resolveLogoSizeToken(size);
  const px = typeof size === 'number' ? size : PIXEL_SIZE_MAP[sizeToken];

  if (!hasValidLogo || !normalizedLogo) {
    if (!safeName || !showName) return null;
    if (labelMode === 'inline') {
      return (
        <span className={[styles.brandLogoWrap, className ?? ''].filter(Boolean).join(' ')}>
          <span className={styles.brandTextOnlyPill}>{safeName}</span>
        </span>
      );
    }
    return <span className={[styles.brandTextOnlyPill, className ?? ''].filter(Boolean).join(' ')}>{safeName}</span>;
  }

  return (
    <span
      className={[styles.brandLogoWrap, className ?? ''].filter(Boolean).join(' ')}
      title={safeName || undefined}
    >
      <span className={[styles.brandLogoBadge, badgeSizeClass(sizeToken)].join(' ')}>
        <Image
          src={normalizedLogo}
          alt={safeName ? `${safeName} emblem` : 'Manufacturer logo'}
          width={px}
          height={px}
          unoptimized={!canOptimizeImage(normalizedLogo)}
          loading="lazy"
          className={styles.brandLogoImg}
          onError={() => setFailedLogoUrl(normalizedLogo)}
        />
      </span>
      {showName && safeName && labelMode === 'inline' ? (
        <span className={styles.brandNameLabel}>{safeName}</span>
      ) : null}
    </span>
  );
}

export default VehicleBrandLogo;
