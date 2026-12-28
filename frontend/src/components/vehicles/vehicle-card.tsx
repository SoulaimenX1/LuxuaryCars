'use client';

import type { CSSProperties } from 'react';
import Link from 'next/link';
import { ArrowRight, ChartNoAxesColumn, Eye, Heart } from 'lucide-react';
import type { VehicleItem } from '@/lib/catalog-types';
import { Price } from '@/components/currency-provider';
import { VehicleBrandLogo } from '@/components/vehicles/VehicleBrandLogo';
import { VehicleThumbnail } from '@/components/vehicles/VehicleThumbnail';

import styles from './vehicle-card.module.css';

// Mini-vitrine : même mise en scène que l'accueil et la page voiture.

interface VehicleCardProps {
  vehicle: VehicleItem;
  index: number;
  detailHref?: string;
  availableLabel?: string;
  onQuickView?: () => void;
  premiumActions?: {
    compared: boolean;
    favorite: boolean;
    canFavorite?: boolean;
    onCompare: () => void;
    onFavorite: () => void;
  };
  cta: {
    label: string;
    href?: string;
    onClick?: () => void;
  };
}

export default function VehicleCard({
  vehicle,
  index,
  detailHref,
  availableLabel,
  onQuickView,
  cta,
  premiumActions,
}: VehicleCardProps) {
  const resolvedDetailHref =
    detailHref ?? `/vehicles/${encodeURIComponent(vehicle.id)}`;

  const name = `${vehicle.brandName} ${vehicle.modelName}`;
  const edition = vehicle.isLimited
    ? vehicle.editionSize
      ? `One of ${vehicle.editionSize}`
      : 'Limited edition'
    : vehicle.isSpecial
      ? 'Special edition'
      : null;

  const specs = [
    { label: 'Power', value: vehicle.powerHp ? `${vehicle.powerHp} hp` : null },
    {
      label: '0–100 km/h',
      value:
        vehicle.acceleration0To100 != null
          ? `${Number(vehicle.acceleration0To100).toFixed(1)} s`
          : null,
    },
    { label: 'Seats', value: String(vehicle.seats) },
  ].filter((spec) => spec.value);

  const ctaContent = (
    <>
      <span>{cta.label}</span>
      <ArrowRight size={17} strokeWidth={1.5} aria-hidden="true" />
    </>
  );

  return (
    <article className={styles.vehicleCard}>
      <div className={styles.stageTop}>
        <span>{vehicle.categoryName}</span>
        {edition && <span>{edition}</span>}
      </div>

      <h3 className={styles.title}>
        <span className={styles.brand}>
          <VehicleBrandLogo
            brandName={vehicle.brandName}
            brandLogoUrl={vehicle.brandLogoUrl}
            size={20}
          />
          {vehicle.brandName}
        </span>{' '}
        <Link
          href={resolvedDetailHref}
          className={styles.model}
          style={{ '--chars': Math.max(11, vehicle.modelName.length) } as CSSProperties}
        >
          {vehicle.modelName}
        </Link>
      </h3>

      <div className={styles.photo}>
        <VehicleThumbnail
          imageUrl={vehicle.imageUrl}
          brandName={vehicle.brandName}
          modelName={vehicle.modelName}
          variant="card"
          priority={index < 3}
          fillContainer
          optimized
        />
      </div>

      {availableLabel && <p className={styles.available}>{availableLabel}</p>}

      <dl className={styles.specs}>
        {specs.map((spec) => (
          <div key={spec.label}>
            <dt>{spec.label}</dt>
            <dd>{spec.value}</dd>
          </div>
        ))}
      </dl>

      <div className={styles.offer}>
        <p className={styles.price}>
          <Price value={vehicle.dailyPrice} />
          <small>per day</small>
        </p>

        <div className={styles.tools}>
          {premiumActions && (
            <button
              type="button"
              aria-pressed={premiumActions.compared}
              aria-label={`Compare ${name}`}
              title="Compare"
              className={styles.tool}
              onClick={premiumActions.onCompare}
            >
              <ChartNoAxesColumn size={18} strokeWidth={1.5} aria-hidden="true" />
            </button>
          )}
          {onQuickView && (
            <button
              type="button"
              aria-label={`Quick view of ${name}`}
              title="Quick view"
              className={styles.tool}
              onClick={onQuickView}
            >
              <Eye size={18} strokeWidth={1.5} aria-hidden="true" />
            </button>
          )}
          {premiumActions?.canFavorite && (
            <button
              type="button"
              aria-pressed={premiumActions.favorite}
              aria-label={`Save ${name}`}
              title="Save"
              className={styles.tool}
              onClick={premiumActions.onFavorite}
            >
              <Heart
                size={18}
                strokeWidth={1.5}
                fill={premiumActions.favorite ? 'currentColor' : 'none'}
                aria-hidden="true"
              />
            </button>
          )}
        </div>
      </div>

      {cta.href ? (
        <Link href={cta.href} className={styles.cta}>
          {ctaContent}
        </Link>
      ) : (
        <button type="button" className={styles.cta} onClick={cta.onClick}>
          {ctaContent}
        </button>
      )}
    </article>
  );
}
