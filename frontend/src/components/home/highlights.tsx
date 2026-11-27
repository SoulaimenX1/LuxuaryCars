'use client';

import Link from 'next/link';

import {
  useEffect,
  useState,
} from 'react';

import type {
  VehicleItem,
} from '@/lib/catalog-types';

import { Price } from '@/components/currency-provider';
import { formatLabel } from '@/lib/format';
import { VehicleBrandLogo } from '@/components/vehicles/VehicleBrandLogo';
import { VehicleThumbnail } from '@/components/vehicles/VehicleThumbnail';

import styles from './highlights.module.css';

// ==========================================================
// VITRINE DE L'ACCUEIL
// ==========================================================
//
// Présente deux sélections sur la page d'accueil :
//
//  1. Les voitures les plus louées (classées par nombre de
//     réservations honorées ; à défaut, les modèles les plus
//     prestigieux du moment).
//  2. Les éditions limitées actuellement disponibles.
//
// Les données proviennent du catalogue public, avec sa photo
// réelle pour chaque véhicule.
// ==========================================================

function isVehicle(value: unknown): value is VehicleItem {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  return (
    'id' in value &&
    typeof value.id === 'string' &&
    'brandName' in value &&
    typeof value.brandName === 'string' &&
    'modelName' in value &&
    typeof value.modelName === 'string' &&
    'dailyPrice' in value
  );
}

function ShowcaseCard({
  vehicle,
  rank,
}: {
  vehicle: VehicleItem;
  rank?: number;
}) {
  const bookingCount = vehicle.reservationCount ?? 0;

  return (
    <Link
      href={`/vehicles/${vehicle.id}`}
      className={styles.card}
    >
      <div className={styles.media}>
        <VehicleThumbnail
          imageUrl={vehicle.imageUrl}
          brandName={vehicle.brandName}
          modelName={vehicle.modelName}
          variant="card"
          fillContainer
        />

        {vehicle.isLimited && (
          <span className={styles.badge}>
            Limited
            {vehicle.editionSize
              ? ` · ${vehicle.editionSize} units`
              : ''}
          </span>
        )}

        {!vehicle.isLimited && vehicle.isSpecial && (
          <span className={styles.badge}>
            Special edition
          </span>
        )}

        {rank !== undefined && bookingCount > 0 && (
          <span className={styles.requestBadge}>
            #{rank} · {bookingCount}{' '}
            {bookingCount === 1 ? 'booking' : 'bookings'}
          </span>
        )}
      </div>

      <div className={styles.body}>
        <span className={styles.brand} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <VehicleBrandLogo
            brandName={vehicle.brandName}
            brandLogoUrl={vehicle.brandLogoUrl}
            size={18}
          />
          <span>{vehicle.brandName}</span>
        </span>

        <h3 className={styles.modelName}>{vehicle.modelName}</h3>

        <div className={styles.specChips}>
          <span>{vehicle.powerHp} HP</span>
          {vehicle.acceleration0To100 != null && (
            <span>{Number(vehicle.acceleration0To100).toFixed(1)}s 0–100</span>
          )}
          <span>{formatLabel(vehicle.fuelType).replace(/_/g, ' ')}</span>
        </div>

        <div className={styles.meta}>
          <span className={styles.price}>
            <Price value={vehicle.dailyPrice} />
            <small> / day</small>
          </span>

          <span className={styles.arrow}>↗</span>
        </div>
      </div>
    </Link>
  );
}

export default function HomeHighlights({
  initialVehicles = [],
}: {
  initialVehicles?: VehicleItem[];
}) {
  const [vehicles, setVehicles] = useState<
    VehicleItem[]
  >(initialVehicles);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const response = await fetch(
          '/api/vehicles/catalog',
          { cache: 'no-store' },
        );

        if (!response.ok) {
          return;
        }

        const data: unknown = await response.json();

        if (!active || !Array.isArray(data)) {
          return;
        }

        setVehicles(data.filter(isVehicle));
      } catch {
        // Vitrine silencieuse : en cas d'erreur, on conserve les données SSR.
      }
    }

    load();

    return () => {
      active = false;
    };
  }, []);

  if (vehicles.length === 0) {
    return null;
  }

  // Classement par popularité réelle (réservations confirmées,
  // converties, en cours ou terminées en base de données).
  // Les égalités sont départagées par le tarif journalier puis la puissance.
  const byBookings = [...vehicles].sort((a, b) => {
    const countDiff =
      (b.reservationCount ?? 0) -
      (a.reservationCount ?? 0);

    if (countDiff !== 0) {
      return countDiff;
    }

    const priceDiff =
      Number(b.dailyPrice) - Number(a.dailyPrice);

    if (priceDiff !== 0) {
      return priceDiff;
    }

    return (b.powerHp ?? 0) - (a.powerHp ?? 0);
  });

  const hasBookings =
    (byBookings[0]?.reservationCount ?? 0) > 0;

  const totalBookings = vehicles.reduce(
    (sum, vehicle) => sum + (vehicle.reservationCount ?? 0),
    0,
  );

  // À défaut de réservation, on évite de répéter les
  // éditions limitées (déjà mises en avant plus bas).
  const fallbackPool = vehicles.filter(
    (vehicle) => !vehicle.isLimited,
  );

  const mostRented = (
    hasBookings
      ? byBookings
      : [...fallbackPool].sort(
          (a, b) =>
            Number(b.dailyPrice) -
            Number(a.dailyPrice),
        )
  ).slice(0, 3);

  // Éviter de répéter une voiture déjà mise en avant dans
  // « The most rented cars » juste au-dessus.
  const mostRentedIds = new Set(
    mostRented.map((vehicle) => vehicle.id),
  );

  const limited = vehicles
    .filter(
      (vehicle) =>
        vehicle.isLimited &&
        !mostRentedIds.has(vehicle.id),
    )
    .slice(0, 3);

  return (
    <section className={styles.highlights}>
      <div className={styles.container}>
        <div className={styles.showcase}>
          <header className={styles.headRow}>
            <div className={styles.head}>
              <p className={styles.label}>
                MOST REQUESTED
              </p>

              <h2>
                Most requested
                <em> fleet</em>
              </h2>

              <p className={styles.lead}>
                {hasBookings
                  ? `Ranked from ${totalBookings} confirmed & completed ${
                      totalBookings === 1 ? 'reservation' : 'reservations'
                    } across ${vehicles.length} active vehicles.`
                  : 'Curated flagship models ready for immediate reservation.'}
              </p>
            </div>

            <Link href="/vehicles" className={styles.headLink}>
              Browse all {vehicles.length} vehicles <span>↗</span>
            </Link>
          </header>

          <div className={styles.grid}>
            {mostRented.map((vehicle, index) => (
              <ShowcaseCard
                key={vehicle.id}
                vehicle={vehicle}
                rank={hasBookings ? index + 1 : undefined}
              />
            ))}
          </div>
        </div>

        {limited.length > 0 && (
          <div className={styles.showcase}>
            <header className={styles.headRow}>
              <div className={styles.head}>
                <p className={styles.label}>
                  LIMITED EDITIONS
                </p>

                <h2>
                  Rare allocations
                  <em> available now</em>
                </h2>
              </div>

              <Link
                href="/vehicles?edition=limited"
                className={styles.headLink}
              >
                All limited editions <span>↗</span>
              </Link>
            </header>

            <div className={styles.grid}>
              {limited.map((vehicle) => (
                <ShowcaseCard
                  key={vehicle.id}
                  vehicle={vehicle}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
