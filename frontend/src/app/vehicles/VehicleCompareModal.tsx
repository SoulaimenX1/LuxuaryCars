'use client';

import Link from 'next/link';
import {
  Cog,
  Euro,
  Fuel,
  Gauge,
  Shield,
  Timer,
  Users,
  X,
  Zap,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { AppModal } from '@/components/ui';
import { Price } from '@/components/currency-provider';
import { VehicleBrandLogo } from '@/components/vehicles/VehicleBrandLogo';
import { VehicleThumbnail } from '@/components/vehicles/VehicleThumbnail';
import { formatLabel } from '@/lib/format';
import type { VehicleItem } from '@/lib/catalog-types';
import styles from './vehicles.module.css';

type CompareDirection = 'high' | 'low';

interface CompareRow {
  label: string;
  icon: ReactNode;
  cell: (vehicle: VehicleItem) => ReactNode;
  value?: (vehicle: VehicleItem) => number | null;
  better?: CompareDirection;
}

function toNumber(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : null;
}

function formatSpec(value: string): string {
  return formatLabel(value).replace(/_/g, ' ');
}

const compareRows: CompareRow[] = [
  {
    label: 'Daily rate',
    icon: <Euro size={16} strokeWidth={1.6} className={styles.compareRowIcon} aria-hidden="true" />,
    cell: (vehicle) => <Price value={vehicle.dailyPrice} />,
    value: (vehicle) => toNumber(vehicle.dailyPrice),
    better: 'low',
  },
  {
    label: 'Security deposit',
    icon: <Shield size={16} strokeWidth={1.6} className={styles.compareRowIcon} aria-hidden="true" />,
    cell: (vehicle) => <Price value={vehicle.securityDeposit} />,
    value: (vehicle) => toNumber(vehicle.securityDeposit),
    better: 'low',
  },
  {
    label: 'Insured value',
    icon: <Euro size={16} strokeWidth={1.6} className={styles.compareRowIcon} aria-hidden="true" />,
    cell: (vehicle) => <Price value={vehicle.vehicleValue} />,
    value: (vehicle) => toNumber(vehicle.vehicleValue),
    better: 'high',
  },
  {
    label: 'Power',
    icon: <Zap size={16} strokeWidth={1.6} className={styles.compareRowIcon} aria-hidden="true" />,
    cell: (vehicle) => `${vehicle.powerHp} HP`,
    value: (vehicle) => toNumber(vehicle.powerHp),
    better: 'high',
  },
  {
    label: '0–100 km/h',
    icon: <Timer size={16} strokeWidth={1.6} className={styles.compareRowIcon} aria-hidden="true" />,
    cell: (vehicle) =>
      vehicle.acceleration0To100 != null
        ? `${Number(vehicle.acceleration0To100).toFixed(1)} s`
        : '—',
    value: (vehicle) => toNumber(vehicle.acceleration0To100),
    better: 'low',
  },
  {
    label: 'Top speed',
    icon: <Gauge size={16} strokeWidth={1.6} className={styles.compareRowIcon} aria-hidden="true" />,
    cell: (vehicle) =>
      vehicle.topSpeedKmh != null ? `${vehicle.topSpeedKmh} km/h` : '—',
    value: (vehicle) => toNumber(vehicle.topSpeedKmh),
    better: 'high',
  },
  {
    label: 'Torque',
    icon: <Gauge size={16} strokeWidth={1.6} className={styles.compareRowIcon} aria-hidden="true" />,
    cell: (vehicle) => (vehicle.torqueNm != null ? `${vehicle.torqueNm} Nm` : '—'),
    value: (vehicle) => toNumber(vehicle.torqueNm),
    better: 'high',
  },
  {
    label: 'Seats',
    icon: <Users size={16} strokeWidth={1.6} className={styles.compareRowIcon} aria-hidden="true" />,
    cell: (vehicle) => `${vehicle.seats} ${vehicle.seats === 1 ? 'Seat' : 'Seats'}`,
    value: (vehicle) => toNumber(vehicle.seats),
    better: 'high',
  },
  {
    label: 'Engine',
    icon: <Cog size={16} strokeWidth={1.6} className={styles.compareRowIcon} aria-hidden="true" />,
    cell: (vehicle) => vehicle.engine?.trim() || '—',
  },
  {
    label: 'Transmission',
    icon: <Cog size={16} strokeWidth={1.6} className={styles.compareRowIcon} aria-hidden="true" />,
    cell: (vehicle) => formatSpec(vehicle.transmission),
  },
  {
    label: 'Fuel type',
    icon: <Fuel size={16} strokeWidth={1.6} className={styles.compareRowIcon} aria-hidden="true" />,
    cell: (vehicle) => formatSpec(vehicle.fuelType),
  },
];

function bestCompareIndex(
  values: (number | null)[],
  direction: CompareDirection,
): number {
  const numeric = values.filter((value): value is number => value !== null);

  if (numeric.length < 2 || numeric.every((value) => value === numeric[0])) {
    return -1;
  }

  const best = direction === 'high' ? Math.max(...numeric) : Math.min(...numeric);
  return values.findIndex((value) => value === best);
}

interface VehicleCompareModalProps {
  open: boolean;
  vehicles: VehicleItem[];
  isAdminUser: boolean;
  dateQuerySuffix: string;
  onClose: () => void;
  onRemoveVehicle: (vehicleId: string) => void;
  onClearAll: () => void;
}

export default function VehicleCompareModal({
  open,
  vehicles,
  isAdminUser,
  dateQuerySuffix,
  onClose,
  onRemoveVehicle,
  onClearAll,
}: VehicleCompareModalProps) {
  if (!open || vehicles.length === 0) return null;

  return (
    <AppModal
      open={open}
      onClose={onClose}
      size="fullscreen"
      eyebrow="MAISON COMPARISON STUDIO"
      title={`Compare ${vehicles.length} ${vehicles.length === 1 ? 'vehicle' : 'vehicles'}`}
      description={
        vehicles.length < 2
          ? 'Select at least one more vehicle from the fleet to highlight best-in-class metrics.'
          : 'Highlighted values indicate the strongest performance or most favourable rate per specification.'
      }
      footer={
        <div className={styles.compareModalFooter}>
          {vehicles.length > 1 && (
            <p className={styles.compareLegend}>
              <span aria-hidden="true">✓</span> Best value / strongest specification
            </p>
          )}
          <div className={styles.compareFooterActions}>
            <button
              type="button"
              className={styles.modalActionBtn}
              onClick={() => {
                onClearAll();
                onClose();
              }}
            >
              Clear selection
            </button>
            <button
              type="button"
              className={styles.modalPrimaryBtn}
              onClick={onClose}
            >
              Back to fleet
            </button>
          </div>
        </div>
      }
    >
      <div className={styles.compareScroll}>
        <table className={styles.compareTable}>
          <thead>
            <tr>
              <th scope="col" className={styles.compareSpecCol}>
                Specification
              </th>
              {vehicles.map((vehicle) => (
                <th key={vehicle.id} scope="col" className={styles.compareVehicleCol}>
                  <div className={styles.compareVehicleHead}>
                    <button
                      type="button"
                      className={styles.compareRemoveColBtn}
                      aria-label={`Remove ${vehicle.brandName} ${vehicle.modelName} from comparison`}
                      onClick={() => onRemoveVehicle(vehicle.id)}
                    >
                      <X size={14} aria-hidden="true" />
                    </button>

                    <div className={styles.compareThumbBox}>
                      <VehicleThumbnail
                        imageUrl={vehicle.imageUrl}
                        brandName={vehicle.brandName}
                        modelName={vehicle.modelName}
                        variant="card"
                        fillContainer
                      />
                    </div>

                    <div className={styles.compareVehicleIdentity}>
                      <span className={styles.compareVehicleBrand}>
                        <VehicleBrandLogo
                          brandName={vehicle.brandName}
                          brandLogoUrl={vehicle.brandLogoUrl}
                          size={16}
                        />
                        <span>{vehicle.brandName}</span>
                      </span>
                      <strong className={styles.compareVehicleModel}>
                        {vehicle.modelName}
                      </strong>
                      <small className={styles.compareVehicleMeta}>
                        {vehicle.manufactureYear} · {vehicle.categoryName}
                      </small>
                    </div>
                  </div>
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {compareRows.map((row) => {
              const values = vehicles.map((vehicle) =>
                row.value ? row.value(vehicle) : null,
              );
              const best = row.better ? bestCompareIndex(values, row.better) : -1;

              return (
                <tr key={row.label}>
                  <th scope="row">
                    <div className={styles.compareLabelWrap}>
                      {row.icon}
                      <span>{row.label}</span>
                    </div>
                  </th>
                  {vehicles.map((vehicle, index) => (
                    <td
                      key={vehicle.id}
                      className={index === best ? styles.compareBest : undefined}
                      title={index === best ? 'Best in selection' : undefined}
                    >
                      {row.cell(vehicle)}
                    </td>
                  ))}
                </tr>
              );
            })}

            <tr className={styles.compareActionRow}>
              <th scope="row">
                <div className={styles.compareLabelWrap}>
                  <span>Action</span>
                </div>
              </th>
              {vehicles.map((vehicle) => (
                <td key={vehicle.id}>
                  <div className={styles.compareCellActions}>
                    <Link
                      href={
                        isAdminUser
                          ? `/vehicles/${encodeURIComponent(vehicle.id)}`
                          : `/vehicles/${encodeURIComponent(vehicle.id)}/reserve${dateQuerySuffix}`
                      }
                      className={styles.compareReserveLink}
                      onClick={onClose}
                    >
                      {isAdminUser ? 'View vehicle →' : 'Reserve →'}
                    </Link>
                    <Link
                      href={`/vehicles/${encodeURIComponent(vehicle.id)}${dateQuerySuffix}`}
                      className={styles.compareDossierLink}
                      onClick={onClose}
                    >
                      Full details
                    </Link>
                  </div>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </AppModal>
  );
}
