'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { resolveVehicleIdentity } from '@/lib/vehicle-identity';
import VehicleBrandLogo, { type VehicleBrandLogoSize } from './VehicleBrandLogo';
import VehicleThumbnail, { type VehicleThumbnailSize } from './VehicleThumbnail';
import styles from './vehicle-identity.module.css';

export type VehicleIdentityVariant =
  | 'compact'
  | 'table'
  | 'card'
  | 'hero'
  | 'drawer'
  | 'document';

export type VehicleIdentitySize = 'sm' | 'md' | 'lg';

export interface VehicleIdentityProps {
  vehicleId?: string | null;
  brandName?: string | null;
  modelName?: string | null;
  vehicleName?: string | null;
  brandLogoUrl?: string | null;
  imageUrl?: string | null;
  categoryName?: string | null;
  year?: number | null;
  licensePlate?: string | null;
  vin?: string | null;
  status?: string | null;
  variant?: VehicleIdentityVariant;
  size?: VehicleIdentitySize;
  priority?: boolean;
  href?: string | null;
  target?: string;
  onClick?: () => void;
  showStatus?: boolean;
  showUnavailableText?: boolean;
  overlay?: ReactNode;
  subtitle?: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
  footer?: ReactNode;
  className?: string;
}

function logoSizeFor(
  variant: VehicleIdentityVariant,
  size: VehicleIdentitySize,
): VehicleBrandLogoSize {
  if (variant === 'hero' || variant === 'drawer') return 'lg';
  if (variant === 'card') return size === 'lg' ? 'lg' : 'md';
  if (variant === 'compact') return size === 'sm' ? 'xs' : 'sm';
  return size === 'lg' ? 'md' : 'sm';
}

function thumbSizeFor(size: VehicleIdentitySize): VehicleThumbnailSize {
  if (size === 'sm') return 'sm';
  if (size === 'lg') return 'lg';
  return 'md';
}

function statusClass(status?: string | null): string {
  const s = (status ?? '').toLowerCase();
  if (s === 'active' || s === 'available') return styles.statusActive;
  if (s === 'maintenance') return styles.statusMaintenance;
  return styles.statusInactive;
}

export function VehicleIdentity({
  vehicleId,
  brandName,
  modelName,
  vehicleName,
  brandLogoUrl,
  imageUrl,
  categoryName,
  year,
  licensePlate,
  vin,
  status,
  variant = 'table',
  size = 'md',
  priority = false,
  href,
  target,
  onClick,
  showStatus = false,
  showUnavailableText = true,
  overlay,
  subtitle,
  meta,
  actions,
  footer,
  className,
}: VehicleIdentityProps) {
  const resolved = resolveVehicleIdentity({
    vehicleId,
    brandName,
    modelName,
    vehicleName,
    brandLogoUrl,
    imageUrl,
    categoryName,
    manufactureYear: year ?? null,
    licensePlate,
    vin,
    status,
  });

  const variantClass =
    variant === 'compact'
      ? styles.identityCompact
      : variant === 'card'
        ? styles.identityCard
        : variant === 'hero'
          ? styles.identityHero
          : variant === 'drawer'
            ? styles.identityDrawer
            : variant === 'document'
              ? styles.identityDocument
              : styles.identityTable;

  const isInteractive = Boolean(href || onClick);
  const rootClasses = [
    styles.identityRoot,
    variantClass,
    isInteractive ? styles.identityInteractive : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  const displayBrand = resolved.brandName ?? '';
  const displayTitle =
    resolved.modelName && resolved.brandName
      ? variant === 'card' || variant === 'hero'
        ? resolved.modelName
        : `${resolved.brandName} ${resolved.modelName}`
      : resolved.vehicleName;

  const metaParts: string[] = [];
  if (resolved.year) metaParts.push(String(resolved.year));
  if (resolved.categoryName) metaParts.push(resolved.categoryName);

  const innerContent = (
    <>
      <VehicleThumbnail
        imageUrl={resolved.imageUrl}
        alt={resolved.vehicleName}
        variant={variant}
        size={thumbSizeFor(size)}
        priority={priority}
        showUnavailableText={showUnavailableText}
        overlay={overlay}
      />

      <div className={styles.identityBody}>
        <div className={styles.identityHeaderRow}>
          <VehicleBrandLogo
            brandName={displayBrand}
            logoUrl={resolved.brandLogoUrl}
            size={logoSizeFor(variant, size)}
            labelMode="badge-only"
          />

          <div className={styles.identityTitleBlock}>
            {(variant === 'card' || variant === 'hero' || variant === 'drawer') &&
            displayBrand ? (
              <span className={styles.identityBrandEyebrow}>{displayBrand}</span>
            ) : null}

            <span className={styles.identityTitle}>{displayTitle}</span>
          </div>
        </div>

        {(metaParts.length > 0 || resolved.licensePlate || showStatus || subtitle) ? (
          <div className={styles.identityMetaRow}>
            {metaParts.length > 0 ? <span>{metaParts.join(' · ')}</span> : null}
            {resolved.licensePlate ? (
              <span className={styles.plateChip}>{resolved.licensePlate}</span>
            ) : null}
            {showStatus && resolved.status ? (
              <span className={[styles.statusChip, statusClass(resolved.status)].join(' ')}>
                {resolved.status}
              </span>
            ) : null}
            {subtitle}
          </div>
        ) : null}

        {meta}
        {actions}
        {footer}
      </div>
    </>
  );

  if (href) {
    return (
      <Link
        href={href}
        target={target}
        rel={target === '_blank' ? 'noopener noreferrer' : undefined}
        className={rootClasses}
      >
        {innerContent}
      </Link>
    );
  }

  if (onClick) {
    return (
      <div
        role="button"
        tabIndex={0}
        className={rootClasses}
        onClick={onClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onClick();
          }
        }}
      >
        {innerContent}
      </div>
    );
  }

  return <div className={rootClasses}>{innerContent}</div>;
}

export default VehicleIdentity;
