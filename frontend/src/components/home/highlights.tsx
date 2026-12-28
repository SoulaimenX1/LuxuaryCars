'use client';

import Link from 'next/link';

import {
  useEffect,
  useState, type CSSProperties } from 'react';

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

/**
 * Voiture en vitrine. La première occupe toute la largeur, avec son nom
 * en très grand derrière elle ; les autres reprennent la même mise en scène.
 */
function StageCard({
  vehicle,
  rank,
  featured = false,
}: {
  vehicle: VehicleItem;
  rank?: number;
  featured?: boolean;
}) {
  const bookingCount = vehicle.reservationCount ?? 0;
  // La taille du nom s'adapte à sa longueur pour toujours tenir sur une ligne.
  const nameStyle = {
    '--chars': Math.max(vehicle.modelName.length, 6),
  } as CSSProperties;

  return (
    <Link
      href={`/vehicles/${vehicle.id}`}
      className={featured ? `${styles.stage} ${styles.stageFeatured}` : styles.stage}
    >
      <div className={styles.stageTop}>
        <span className={styles.stageRank}>
          {rank !== undefined && bookingCount > 0
            ? `No. ${rank}${bookingCount > 1 ? ` · ${bookingCount} bookings` : ''}`
            : ''}
        </span>
        {vehicle.isLimited && vehicle.editionSize ? (
          <span>One of {vehicle.editionSize}</span>
        ) : null}
      </div>

      <div className={styles.stageName}>
        <span className={styles.stageBrand}>
          <VehicleBrandLogo
            brandName={vehicle.brandName}
            brandLogoUrl={vehicle.brandLogoUrl}
            size={featured ? 30 : 22}
          />
          {vehicle.brandName}
        </span>
        <h3 style={nameStyle}>{vehicle.modelName}</h3>
      </div>

      <div className={styles.stagePhoto}>
        <VehicleThumbnail
          imageUrl={vehicle.imageUrl}
          brandName={vehicle.brandName}
          modelName={vehicle.modelName}
          variant="card"
          fillContainer
        />
      </div>

      <div className={styles.stageFooter}>
        <dl className={styles.stageSpecs}>
          <div>
            <dt>Power</dt>
            <dd>{vehicle.powerHp} HP</dd>
          </div>
          {vehicle.acceleration0To100 != null && (
            <div>
              <dt>0–100 km/h</dt>
              <dd>{Number(vehicle.acceleration0To100).toFixed(1)} s</dd>
            </div>
          )}
          <div>
            <dt>Engine</dt>
            <dd>{formatLabel(vehicle.fuelType).replace(/_/g, ' ')}</dd>
          </div>
        </dl>

        <div className={styles.stageOffer}>
          <span className={styles.price}>
            <Price value={vehicle.dailyPrice} />
            <small> / day</small>
          </span>
          <span className={styles.stageAction}>
            {featured ? 'View this car' : 'View'} <span aria-hidden="true">↗</span>
          </span>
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

          <div className={styles.stageGrid}>
            {mostRented.map((vehicle, index) => (
              <StageCard
                key={vehicle.id}
                vehicle={vehicle}
                rank={hasBookings ? index + 1 : undefined}
                featured={index === 0}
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

            <div className={styles.stageTrio}>
              {limited.map((vehicle) => (
                <StageCard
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
