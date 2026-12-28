'use client';

import type { CSSProperties } from 'react';
import Link from 'next/link';
import { ArrowRight, ChartNoAxesColumn, Heart } from 'lucide-react';
import { AppModal } from '@/components/ui';
import { Price } from '@/components/currency-provider';
import { VehicleBrandLogo } from '@/components/vehicles/VehicleBrandLogo';
import { VehicleThumbnail } from '@/components/vehicles/VehicleThumbnail';
import { formatLabel } from '@/lib/format';
import type { VehicleItem } from '@/lib/catalog-types';
import styles from './fleet-modals.module.css';

interface VehicleQuickViewModalProps {
  vehicle: VehicleItem | null;
  onClose: () => void;
  isCompared: boolean;
  isFavorite: boolean;
  canFavorite: boolean;
  isAdminUser: boolean;
  dateQuerySuffix: string;
  hasActiveDates: boolean;
  isAvailableForDates: boolean;
  onToggleCompare: (vehicleId: string) => void;
  onToggleFavorite: (vehicleId: string) => void;
}

function formatSpec(value: string): string {
  return formatLabel(value).replace(/_/g, ' ');
}

export default function VehicleQuickViewModal({
  vehicle,
  onClose,
  isCompared,
  isFavorite,
  canFavorite,
  isAdminUser,
  dateQuerySuffix,
  hasActiveDates,
  isAvailableForDates,
  onToggleCompare,
  onToggleFavorite,
}: VehicleQuickViewModalProps) {
  if (!vehicle) return null;

  const detailHref = `/vehicles/${encodeURIComponent(vehicle.id)}${dateQuerySuffix}`;
  const reserveHref = isAdminUser
    ? detailHref
    : `/vehicles/${encodeURIComponent(vehicle.id)}/reserve${dateQuerySuffix}`;

  const edition = vehicle.isLimited
    ? vehicle.editionSize
      ? `One of ${vehicle.editionSize}`
      : 'Limited edition'
    : vehicle.isSpecial
      ? 'Special edition'
      : null;

  const metrics = [
    { label: 'Power', value: vehicle.powerHp ? `${vehicle.powerHp} hp` : null },
    {
      label: '0–100 km/h',
      value:
        vehicle.acceleration0To100 != null
          ? `${Number(vehicle.acceleration0To100).toFixed(1)} s`
          : null,
    },
    {
      label: 'Top speed',
      value: vehicle.topSpeedKmh != null ? `${vehicle.topSpeedKmh} km/h` : null,
    },
    { label: 'Seats', value: String(vehicle.seats) },
  ].filter((metric) => metric.value);

  const details = [
    { label: 'Engine', value: vehicle.engine?.trim() },
    { label: 'Peak torque', value: vehicle.torqueNm != null ? `${vehicle.torqueNm} Nm` : null },
    { label: 'Transmission', value: formatSpec(vehicle.transmission) },
    { label: 'Fuel', value: formatSpec(vehicle.fuelType) },
    { label: 'Colour', value: formatLabel(vehicle.color) },
    { label: 'Model year', value: String(vehicle.manufactureYear) },
    { label: 'Refundable deposit', value: <Price value={vehicle.securityDeposit} /> },
    { label: 'Insured value', value: <Price value={vehicle.vehicleValue} /> },
  ].filter((detail) => detail.value);

  return (
    <AppModal
      open={Boolean(vehicle)}
      onClose={onClose}
      size="lg"
      title="Quick view"
      footer={
        <div className={styles.footer}>
          <p className={styles.price}>
            <Price value={vehicle.dailyPrice} />
            <small>per day</small>
          </p>

          <div className={styles.actions}>
            <button
              type="button"
              aria-pressed={isCompared}
              className={styles.tool}
              onClick={() => onToggleCompare(vehicle.id)}
            >
              <ChartNoAxesColumn size={18} strokeWidth={1.5} aria-hidden="true" />
              {isCompared ? 'Comparing' : 'Compare'}
            </button>

            {canFavorite && (
              <button
                type="button"
                aria-pressed={isFavorite}
                className={styles.tool}
                onClick={() => onToggleFavorite(vehicle.id)}
              >
                <Heart
                  size={18}
                  strokeWidth={1.5}
                  fill={isFavorite ? 'currentColor' : 'none'}
                  aria-hidden="true"
                />
                {isFavorite ? 'Saved' : 'Save'}
              </button>
            )}

            {!isAdminUser && (
              <Link href={detailHref} className={styles.secondary} onClick={onClose}>
                See all details
              </Link>
            )}
            <Link href={reserveHref} className={styles.primary} onClick={onClose}>
              {isAdminUser
                ? 'View this car'
                : hasActiveDates
                  ? 'Reserve these dates'
                  : 'Reserve this car'}
              <ArrowRight size={17} strokeWidth={1.5} aria-hidden="true" />
            </Link>
          </div>
        </div>
      }
    >
      <div className={styles.stage}>
        <div className={styles.stageTop}>
          <span>{vehicle.categoryName}</span>
          {edition && <span>{edition}</span>}
        </div>

        <h3 className={styles.name}>
          <span className={styles.brand}>
            <VehicleBrandLogo
              brandName={vehicle.brandName}
              brandLogoUrl={vehicle.brandLogoUrl}
              size={22}
            />
            {vehicle.brandName}
          </span>{' '}
          <span
            className={styles.model}
            style={{ '--chars': Math.max(10, vehicle.modelName.length) } as CSSProperties}
          >
            {vehicle.modelName}
          </span>
        </h3>

        <div className={styles.photo}>
          <VehicleThumbnail
            imageUrl={vehicle.imageUrl}
            brandName={vehicle.brandName}
            modelName={vehicle.modelName}
            variant="hero"
            priority
            fillContainer
            optimized
          />
        </div>

        <dl className={styles.metrics}>
          {metrics.map((metric) => (
            <div key={metric.label}>
              <dt>{metric.label}</dt>
              <dd>{metric.value}</dd>
            </div>
          ))}
        </dl>
      </div>

      {hasActiveDates && isAvailableForDates && (
        <p className={styles.available}>Available for your dates</p>
      )}
      {vehicle.description?.trim() && (
        <p className={styles.summary}>{vehicle.description.trim()}</p>
      )}

      <dl className={styles.ledger}>
        {details.map((detail) => (
          <div key={detail.label}>
            <dt>{detail.label}</dt>
            <dd>{detail.value}</dd>
          </div>
        ))}
      </dl>
    </AppModal>
  );
}
