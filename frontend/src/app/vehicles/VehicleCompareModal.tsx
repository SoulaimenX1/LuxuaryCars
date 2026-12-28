'use client';

import Link from 'next/link';
import { Check, X } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import { AppModal } from '@/components/ui';
import { Price } from '@/components/currency-provider';
import { VehicleBrandLogo } from '@/components/vehicles/VehicleBrandLogo';
import { VehicleThumbnail } from '@/components/vehicles/VehicleThumbnail';
import { formatLabel } from '@/lib/format';
import type { VehicleItem } from '@/lib/catalog-types';
import styles from './fleet-modals.module.css';

type CompareDirection = 'high' | 'low';

interface CompareRow {
  label: string;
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
    label: 'Price per day',
    cell: (vehicle) => <Price value={vehicle.dailyPrice} />,
    value: (vehicle) => toNumber(vehicle.dailyPrice),
    better: 'low',
  },
  {
    label: 'Refundable deposit',
    cell: (vehicle) => <Price value={vehicle.securityDeposit} />,
    value: (vehicle) => toNumber(vehicle.securityDeposit),
    better: 'low',
  },
  {
    label: 'Insured value',
    cell: (vehicle) => <Price value={vehicle.vehicleValue} />,
  },
  {
    label: 'Power',
    cell: (vehicle) => `${vehicle.powerHp} hp`,
    value: (vehicle) => toNumber(vehicle.powerHp),
    better: 'high',
  },
  {
    label: '0–100 km/h',
    cell: (vehicle) =>
      vehicle.acceleration0To100 != null
        ? `${Number(vehicle.acceleration0To100).toFixed(1)} s`
        : '—',
    value: (vehicle) => toNumber(vehicle.acceleration0To100),
    better: 'low',
  },
  {
    label: 'Top speed',
    cell: (vehicle) =>
      vehicle.topSpeedKmh != null ? `${vehicle.topSpeedKmh} km/h` : '—',
    value: (vehicle) => toNumber(vehicle.topSpeedKmh),
    better: 'high',
  },
  {
    label: 'Torque',
    cell: (vehicle) => (vehicle.torqueNm != null ? `${vehicle.torqueNm} Nm` : '—'),
    value: (vehicle) => toNumber(vehicle.torqueNm),
    better: 'high',
  },
  {
    label: 'Seats',
    cell: (vehicle) => String(vehicle.seats),
    value: (vehicle) => toNumber(vehicle.seats),
    better: 'high',
  },
  {
    label: 'Engine',
    cell: (vehicle) => vehicle.engine?.trim() || '—',
  },
  {
    label: 'Transmission',
    cell: (vehicle) => formatSpec(vehicle.transmission),
  },
  {
    label: 'Fuel',
    cell: (vehicle) => formatSpec(vehicle.fuelType),
  },
];

/** Best value of a row, or null when the cars are equal. Ties are all marked. */
function bestValue(
  values: (number | null)[],
  direction: CompareDirection,
): number | null {
  const numeric = values.filter((value): value is number => value !== null);
  if (numeric.length < 2 || numeric.every((value) => value === numeric[0])) {
    return null;
  }
  return direction === 'high' ? Math.max(...numeric) : Math.min(...numeric);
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
      title="Compare cars"
      description={
        vehicles.length < 2
          ? 'Add at least one more car to see how they differ.'
          : undefined
      }
      footer={
        <div className={styles.footer}>
          <p className={styles.legend}>
            {vehicles.length > 1 && (
              <>
                <Check size={16} strokeWidth={1.75} aria-hidden="true" />
                Best of your selection
              </>
            )}
          </p>
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.tool}
              onClick={() => {
                onClearAll();
                onClose();
              }}
            >
              Clear selection
            </button>
            <button type="button" className={styles.secondary} onClick={onClose}>
              Back to the fleet
            </button>
          </div>
        </div>
      }
    >
      <div className={styles.scroll} tabIndex={0} role="region" aria-label="Comparison table">
        <table
          className={styles.table}
          style={{ '--cars': vehicles.length } as CSSProperties}
        >
          <thead>
            <tr>
              <td className={styles.labelCol} />
              {vehicles.map((vehicle) => (
                <th key={vehicle.id} scope="col">
                  <div className={styles.car}>
                    <button
                      type="button"
                      className={styles.remove}
                      aria-label={`Remove ${vehicle.brandName} ${vehicle.modelName} from comparison`}
                      onClick={() => onRemoveVehicle(vehicle.id)}
                    >
                      <X size={16} strokeWidth={1.5} aria-hidden="true" />
                    </button>
                    <span className={styles.brand}>
                      <VehicleBrandLogo
                        brandName={vehicle.brandName}
                        brandLogoUrl={vehicle.brandLogoUrl}
                        size={18}
                      />
                      {vehicle.brandName}
                    </span>
                    <span className={styles.carModel}>{vehicle.modelName}</span>
                    <div className={styles.carPhoto}>
                      <VehicleThumbnail
                        imageUrl={vehicle.imageUrl}
                        brandName={vehicle.brandName}
                        modelName={vehicle.modelName}
                        variant="card"
                        fillContainer
                        optimized
                      />
                    </div>
                  </div>
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {compareRows.map((row) => {
              const values = vehicles.map((vehicle) => row.value?.(vehicle) ?? null);
              const best = row.better ? bestValue(values, row.better) : null;

              return (
                <tr key={row.label}>
                  <th scope="row" className={styles.labelCol}>
                    {row.label}
                  </th>
                  {vehicles.map((vehicle, index) => {
                    const isBest = best !== null && values[index] === best;
                    return (
                      <td key={vehicle.id} className={isBest ? styles.best : undefined}>
                        {row.cell(vehicle)}
                        {isBest && (
                          <Check size={16} strokeWidth={1.75} role="img" aria-label="Best" />
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}

            <tr className={styles.actionRow}>
              <td className={styles.labelCol} />
              {vehicles.map((vehicle) => (
                <td key={vehicle.id}>
                  <Link
                    href={
                      isAdminUser
                        ? `/vehicles/${encodeURIComponent(vehicle.id)}`
                        : `/vehicles/${encodeURIComponent(vehicle.id)}/reserve${dateQuerySuffix}`
                    }
                    className={styles.primary}
                    onClick={onClose}
                  >
                    {isAdminUser ? 'View this car' : 'Reserve'}
                  </Link>
                  {!isAdminUser && (
                    <Link
                      href={`/vehicles/${encodeURIComponent(vehicle.id)}${dateQuerySuffix}`}
                      className={styles.textLink}
                      onClick={onClose}
                    >
                      See all details
                    </Link>
                  )}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </AppModal>
  );
}
