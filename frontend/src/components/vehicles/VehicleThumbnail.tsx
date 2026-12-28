'use client';

import Image from 'next/image';
import { Car } from 'lucide-react';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { normalizeMediaUrl } from '@/lib/vehicle-identity';
import styles from './vehicle-identity.module.css';

export type VehicleThumbnailVariant =
  | 'compact'
  | 'table'
  | 'card'
  | 'hero'
  | 'drawer'
  | 'document';

export type VehicleThumbnailSize = 'sm' | 'md' | 'lg';

export interface VehicleThumbnailProps {
  imageUrl?: string | null;
  alt?: string;
  brandName?: string | null;
  modelName?: string | null;
  variant?: VehicleThumbnailVariant;
  size?: VehicleThumbnailSize;
  priority?: boolean;
  aspectRatio?: string;
  objectFit?: 'contain' | 'cover';
  fillContainer?: boolean;
  showUnavailableText?: boolean;
  overlay?: ReactNode;
  sizes?: string;
  className?: string;
  imgClassName?: string;
  /** Serve a resized WebP instead of the original file. */
  optimized?: boolean;
  style?: CSSProperties;
}

/** Only local bitmap files go through the image optimizer. */
export function canOptimizeImage(url: string): boolean {
  return /^\/(?!\/)[^?]+\.(png|jpe?g|webp|avif)$/i.test(url);
}

function resolveSizeClass(
  variant: VehicleThumbnailVariant,
  size: VehicleThumbnailSize,
): string {
  switch (variant) {
    case 'compact':
      if (size === 'sm') return styles.thumbCompactSm;
      if (size === 'lg') return styles.thumbCompactLg;
      return styles.thumbCompactMd;
    case 'table':
      if (size === 'sm') return styles.thumbTableSm;
      if (size === 'lg') return styles.thumbTableLg;
      return styles.thumbTableMd;
    case 'document':
      return styles.thumbDocument;
    case 'card':
      return styles.thumbCard;
    case 'drawer':
      return styles.thumbDrawer;
    case 'hero':
      return styles.thumbHero;
  }
}

function defaultSizesFor(variant: VehicleThumbnailVariant): string {
  switch (variant) {
    case 'compact':
      return '96px';
    case 'table':
      return '160px';
    case 'document':
      return '140px';
    case 'drawer':
      return '(max-width: 768px) 100vw, 480px';
    case 'hero':
      return '(max-width: 1024px) 100vw, 760px';
    case 'card':
      return '(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 420px';
  }
}

export function VehicleThumbnail({
  imageUrl,
  alt,
  brandName,
  modelName,
  variant = 'card',
  size = 'md',
  priority = false,
  aspectRatio,
  objectFit = 'contain',
  fillContainer = false,
  showUnavailableText = true,
  overlay,
  sizes,
  className,
  imgClassName,
  optimized = false,
  style,
}: VehicleThumbnailProps) {
  const resolvedAlt =
    (alt ?? [brandName, modelName].filter(Boolean).join(' ').trim()) || 'Vehicle photograph';
  const normalizedUrl = normalizeMediaUrl(imageUrl);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);

  const isBroken = Boolean(normalizedUrl && failedUrl === normalizedUrl);
  const showImage = Boolean(normalizedUrl && !isBroken);
  const isLoading = Boolean(showImage && normalizedUrl && loadedUrl !== normalizedUrl);
  const isUltraCompact = variant === 'compact' && size === 'sm';

  const frameClasses = [
    styles.thumbFrame,
    resolveSizeClass(variant, size),
    fillContainer ? styles.thumbFillContainer : '',
    isLoading ? styles.thumbLoading : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  const mergedStyle: CSSProperties = aspectRatio
    ? { ...style, aspectRatio }
    : style ?? {};

  const iconSize =
    variant === 'hero' || variant === 'drawer' || variant === 'card'
      ? 26
      : isUltraCompact
        ? 15
        : 18;

  return (
    <div className={frameClasses} style={mergedStyle}>
      {showImage && normalizedUrl ? (
        <Image
          src={normalizedUrl}
          alt={resolvedAlt}
          fill
          unoptimized={!optimized || !canOptimizeImage(normalizedUrl)}
          priority={priority}
          loading={priority ? undefined : 'lazy'}
          sizes={sizes ?? defaultSizesFor(variant)}
          className={[
            styles.thumbImg,
            objectFit === 'cover' ? styles.thumbImgCover : '',
            imgClassName ?? '',
          ]
            .filter(Boolean)
            .join(' ')}
          onLoad={() => setLoadedUrl(normalizedUrl)}
          onError={() => setFailedUrl(normalizedUrl)}
        />
      ) : (
        <div
          className={[
            styles.thumbUnavailable,
            isUltraCompact ? styles.thumbUnavailableCompact : '',
          ]
            .filter(Boolean)
            .join(' ')}
          role="img"
          aria-label={`${resolvedAlt} — Photo unavailable`}
        >
          <Car
            size={iconSize}
            strokeWidth={1.6}
            className={styles.thumbUnavailableIcon}
            aria-hidden="true"
          />
          {showUnavailableText && !isUltraCompact ? (
            <span className={styles.thumbUnavailableText}>Photo unavailable</span>
          ) : showUnavailableText && isUltraCompact ? (
            <span className={styles.thumbUnavailableText}>No photo</span>
          ) : null}
        </div>
      )}

      {overlay ? <div className={styles.thumbOverlaySlot}>{overlay}</div> : null}
    </div>
  );
}

export default VehicleThumbnail;
