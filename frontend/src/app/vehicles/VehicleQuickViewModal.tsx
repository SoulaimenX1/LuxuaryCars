'use client';

import Link from 'next/link';
import {
  CalendarCheck,
  ChartNoAxesColumn,
  Cog,
  Fuel,
  Gauge,
  Heart,
  Palette,
  Shield,
  Timer,
  Users,
  Zap,
} from 'lucide-react';
import { AppModal } from '@/components/ui';
import { Price } from '@/components/currency-provider';
import { VehicleBrandLogo } from '@/components/vehicles/VehicleBrandLogo';
import { VehicleThumbnail } from '@/components/vehicles/VehicleThumbnail';
import { formatLabel } from '@/lib/format';
import type { VehicleItem } from '@/lib/catalog-types';
import styles from './vehicles.module.css';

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

  const specs = [
    {
      label: 'Engine',
      value: vehicle.engine?.trim() || '—',
      icon: <Cog size={16} aria-hidden="true" />,
    },
    {
      label: 'Horsepower',
      value: `${vehicle.powerHp} HP`,
      icon: <Zap size={16} aria-hidden="true" />,
    },
    {
      label: 'Torque',
      value: vehicle.torqueNm != null ? `${vehicle.torqueNm} Nm` : '—',
      icon: <Gauge size={16} aria-hidden="true" />,
    },
    {
      label: '0–100 km/h',
      value:
        vehicle.acceleration0To100 != null
          ? `${Number(vehicle.acceleration0To100).toFixed(1)} s`
          : '—',
      icon: <Timer size={16} aria-hidden="true" />,
    },
    {
      label: 'Top speed',
      value: vehicle.topSpeedKmh != null ? `${vehicle.topSpeedKmh} km/h` : '—',
      icon: <Gauge size={16} aria-hidden="true" />,
    },
    {
      label: 'Powertrain',
      value: `${formatSpec(vehicle.transmission)} · ${formatSpec(vehicle.fuelType)}`,
      icon: <Fuel size={16} aria-hidden="true" />,
    },
    {
      label: 'Seating',
      value: `${vehicle.seats} ${vehicle.seats === 1 ? 'Seat' : 'Seats'}`,
      icon: <Users size={16} aria-hidden="true" />,
    },
    {
      label: 'Exterior finish',
      value: formatLabel(vehicle.color),
      icon: <Palette size={16} aria-hidden="true" />,
    },
  ];

  return (
    <AppModal
      open={Boolean(vehicle)}
      onClose={onClose}
      size="lg"
      eyebrow={`${vehicle.categoryName} · ${vehicle.manufactureYear}`}
      title={`${vehicle.brandName} ${vehicle.modelName}`}
      description={vehicle.description?.trim() || undefined}
      footer={
        <div className={styles.quickViewFooter}>
          <div className={styles.quickViewSecondaryActions}>
            <button
              type="button"
              className={`${styles.modalActionBtn} ${
                isCompared ? styles.modalActionBtnActive : ''
              }`}
              onClick={() => onToggleCompare(vehicle.id)}
            >
              <ChartNoAxesColumn size={15} aria-hidden="true" />
              <span>{isCompared ? 'Comparing' : 'Add to compare'}</span>
            </button>

            {canFavorite && (
              <button
                type="button"
                className={`${styles.modalActionBtn} ${
                  isFavorite ? styles.modalActionBtnActive : ''
                }`}
                onClick={() => onToggleFavorite(vehicle.id)}
              >
                <Heart
                  size={15}
                  fill={isFavorite ? 'currentColor' : 'none'}
                  aria-hidden="true"
                />
                <span>{isFavorite ? 'Saved' : 'Save vehicle'}</span>
              </button>
            )}
          </div>

          <div className={styles.quickViewPrimaryActions}>
            <Link
              href={detailHref}
              className={styles.modalLinkBtn}
              onClick={onClose}
            >
              Full dossier &amp; gallery
            </Link>
            <Link
              href={reserveHref}
              className={styles.modalPrimaryBtn}
              onClick={onClose}
            >
              {isAdminUser
                ? 'View vehicle details →'
                : hasActiveDates
                  ? 'Reserve selected dates →'
                  : 'Reserve this vehicle →'}
            </Link>
          </div>
        </div>
      }
    >
      <div className={styles.quickViewBody}>
        <div className={styles.quickViewStage}>
          <div className={styles.quickViewMediaFrame}>
            <VehicleThumbnail
              imageUrl={vehicle.imageUrl}
              brandName={vehicle.brandName}
              modelName={vehicle.modelName}
              variant="hero"
              priority
              fillContainer
            />
          </div>

          <div className={styles.quickViewBadges}>
            <span className={styles.quickViewBrandChip}>
              <VehicleBrandLogo
                brandName={vehicle.brandName}
                brandLogoUrl={vehicle.brandLogoUrl}
                size={18}
              />
              <span>{vehicle.brandName}</span>
            </span>

            {(vehicle.isLimited || vehicle.isSpecial) && (
              <span className={styles.quickViewEditionChip}>
                {vehicle.isLimited
                  ? vehicle.editionSize
                    ? `Limited · ${vehicle.editionSize} units`
                    : 'Limited edition'
                  : 'Special edition'}
              </span>
            )}

            {hasActiveDates && isAvailableForDates && (
              <span className={styles.quickViewAvailChip}>
                <CalendarCheck size={14} aria-hidden="true" />
                <span>Available for selected dates</span>
              </span>
            )}
          </div>
        </div>

        <div className={styles.quickViewRates}>
          <div className={styles.quickViewRateCard}>
            <span>Daily rate</span>
            <strong>
              <Price value={vehicle.dailyPrice} />
              <small> / day</small>
            </strong>
          </div>
          <div className={styles.quickViewRateCard}>
            <span>
              <Shield size={13} aria-hidden="true" /> Security deposit
            </span>
            <strong>
              <Price value={vehicle.securityDeposit} />
            </strong>
          </div>
          <div className={styles.quickViewRateCard}>
            <span>Insured vehicle value</span>
            <strong className={styles.quickViewGoldValue}>
              <Price value={vehicle.vehicleValue} />
            </strong>
          </div>
        </div>

        <div className={styles.quickViewSpecsGrid}>
          {specs.map((spec) => (
            <div key={spec.label} className={styles.quickViewSpecItem}>
              <div className={styles.quickViewSpecHead}>
                <span className={styles.quickViewSpecIcon}>{spec.icon}</span>
                <span>{spec.label}</span>
              </div>
              <strong>{spec.value}</strong>
            </div>
          ))}
        </div>
      </div>
    </AppModal>
  );
}
