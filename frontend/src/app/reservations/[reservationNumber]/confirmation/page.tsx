'use client';

import { useSiteSettings } from '@/components/site-settings-provider';
import { paymentWindow } from '@/lib/site-settings-types';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';

import { Price } from '@/components/currency-provider';
import { VehicleIdentity } from '@/components/vehicles/VehicleIdentity';
import type { VehicleItem } from '@/lib/catalog-types';
import bookingStyles from '@/components/booking/booking.module.css';
import styles from './confirmation.module.css';

// ==========================================================
// CONFIRMATION DE RÉSERVATION
// ==========================================================
//
// La page ne s'appuie que sur la réservation réellement
// enregistrée en PostgreSQL (GET /reservations/me). Elle ne
// fabrique aucun statut ni aucun montant.

interface ReservationRow {
  reservationNumber: string;
  status: string;
  vehicleId: string;
  vehicleName?: string | null;
  brandId?: string | null;
  brandName?: string | null;
  modelName?: string | null;
  brandLogoUrl?: string | null;
  vehicleYear?: number | null;
  imageUrl?: string | null;
  pickupAt: string;
  returnAt: string;
  rentalDays: number;
  dailyPrice: string;
  depositAmount: string;
  totalAmount: string;
  pickupLocation?: string | null;
}

function formatInstant(value: string, timeZone: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat('en-GB', {
      dateStyle: 'full',
      timeStyle: 'short',
      ...(timeZone ? { timeZone } : {}),
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat('en-GB', { dateStyle: 'full', timeStyle: 'short' }).format(date);
  }
}

export default function ConfirmationPage() {
  const settings = useSiteSettings();
  const params = useParams<{ reservationNumber: string }>();
  const number = decodeURIComponent(params.reservationNumber ?? '').toUpperCase();

  const [state, setState] = useState<'loading' | 'ok' | 'missing' | 'auth' | 'error'>(
    'loading' as const,
  );
  const [reservation, setReservation] = useState<ReservationRow | null>(null);
  const [vehicle, setVehicle] = useState<VehicleItem | null>(null);
  const [timezone, setTimezone] = useState('');

  useEffect(() => {
    let isMounted = true;

    void (async () => {
      try {
        const listResponse = await fetch('/api/reservations', {
          cache: 'no-store',
          
        });

        if (listResponse.status === 401) {
          setState('auth');
          return;
        }
        if (!listResponse.ok) {
          throw new Error('Unable to load your reservations.');
        }

        const list: unknown = await listResponse.json();
        const rows = Array.isArray(list) ? (list as ReservationRow[]) : [];
        const found =
          rows.find(
            (row) =>
              typeof row.reservationNumber === 'string' &&
              row.reservationNumber.toUpperCase() === number,
          ) ?? null;

        if (!found) {
          setState('missing');
          return;
        }
        setReservation(found);

        // Résoudre la marque / le modèle réels du véhicule réservé.
        try {
          const catalogResponse = await fetch('/api/vehicles/catalog', {
            cache: 'no-store',
            
          });
          if (catalogResponse.ok) {
            const catalog: unknown = await catalogResponse.json();
            const list2 = Array.isArray(catalog) ? (catalog as VehicleItem[]) : [];
            setVehicle(list2.find((item) => item.id === found.vehicleId) ?? null);
          }
        } catch {
          // Le nom du véhicule reste facultatif à l'affichage.
        }

        // Fuseau horaire du point de service, pour un affichage cohérent.
        try {
          const locationResponse = await fetch(`/api/vehicles/${found.vehicleId}/agency`, {
            cache: 'no-store',
            
          });
          if (locationResponse.ok) {
            const agency = (await locationResponse.json()) as { timezone?: string } | null;
            if (agency?.timezone) setTimezone(agency.timezone);
          }
        } catch {
          // L'affichage retombe sur le fuseau local du navigateur.
        }

        setState('ok');
      } catch {
        if (isMounted) setState('error');
      }
    })();

    return () => { isMounted = false; };
  }, [number]);

  if (state === 'loading') {
    return (
      <main className={styles.page}>
        <p className={bookingStyles.loading}>Loading your reservation…</p>
      </main>
    );
  }

  if (state === 'auth') {
    return (
      <main className={styles.page}>
        <div className={styles.card}>
          <h1 className={styles.title}>Sign in required</h1>
          <p className={styles.lead}>Please sign in to view this reservation.</p>
          <div className={styles.actions}>
            <Link href="/login" className={styles.primary}>
              Sign in
            </Link>
          </div>
        </div>
      </main>
    );
  }

  if (state !== 'ok' || !reservation) {
    return (
      <main className={styles.page}>
        <div className={styles.card}>
          <h1 className={styles.title}>Reservation not found</h1>
          <p className={styles.lead}>
            We could not find this reservation in your account. It may belong to another account or the
            reference may be incorrect.
          </p>
          <div className={styles.actions}>
            <Link href="/account/reservations" className={styles.primary}>
              My reservations
            </Link>
            <Link href="/vehicles" className={styles.secondary}>
              Browse the collection
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const resolvedBrandName = reservation.brandName || vehicle?.brandName || null;
  const resolvedModelName = reservation.modelName || vehicle?.modelName || null;
  const resolvedBrandLogoUrl = reservation.brandLogoUrl ?? vehicle?.brandLogoUrl ?? null;
  const resolvedImageUrl = reservation.imageUrl ?? vehicle?.imageUrl ?? null;
  const resolvedYear = reservation.vehicleYear ?? vehicle?.manufactureYear ?? null;
  const vehicleLabel =
    reservation.vehicleName ||
    [resolvedBrandName, resolvedModelName].filter(Boolean).join(' ') ||
    'Selected vehicle';

  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <span className={styles.badge}>Reservation received · Pending Review</span>
        <h1 className={styles.title}>Thank you, your reservation request is received</h1>
        <p className={styles.lead}>
          Your request has been submitted to LUXURY CARS concierge team for priority verification. Once reviewed and approved, you will receive an official payment invitation via email and have {paymentWindow(settings)} to settle your rental and refundable security deposit securely via Stripe Checkout.
        </p>

        <div className={styles.reference}>
          <span>Reservation number</span>
          <strong>{reservation.reservationNumber}</strong>
        </div>

        <div style={{ marginTop: 14, marginBottom: 14 }}>
          <VehicleIdentity
            variant="document"
            size="md"
            vehicleId={reservation.vehicleId}
            brandName={resolvedBrandName}
            modelName={resolvedModelName}
            vehicleName={vehicleLabel}
            brandLogoUrl={resolvedBrandLogoUrl}
            imageUrl={resolvedImageUrl}
            year={resolvedYear}
            href={`/vehicles/${encodeURIComponent(reservation.vehicleId)}`}
          />
        </div>

        <dl className={styles.details}>
          <div>
            <dt>Status</dt>
            <dd>{reservation.status}</dd>
          </div>
          <div>
            <dt>Vehicle</dt>
            <dd>{vehicleLabel}</dd>
          </div>
          <div>
            <dt>Rental start</dt>
            <dd>{formatInstant(reservation.pickupAt, timezone)}</dd>
          </div>
          <div>
            <dt>Return</dt>
            <dd>{formatInstant(reservation.returnAt, timezone)}</dd>
          </div>
          <div>
            <dt>Duration</dt>
            <dd>
              {reservation.rentalDays} {reservation.rentalDays === 1 ? 'day' : 'days'}
            </dd>
          </div>
          <div>
            <dt>Daily rate</dt>
            <dd>
              <Price value={reservation.dailyPrice} />
            </dd>
          </div>
          <div>
            <dt>Rental total</dt>
            <dd>
              <Price value={reservation.totalAmount} />
            </dd>
          </div>
          <div>
            <dt>Security deposit</dt>
            <dd>
              <Price value={reservation.depositAmount} />
            </dd>
          </div>
        </dl>

        <div className={styles.actions}>
          <Link href={`/reservations/${encodeURIComponent(reservation.reservationNumber)}`} className={styles.primary}>
            Track Reservation &amp; Payment Hub →
          </Link>
          <Link href="/account/reservations" className={styles.secondary}>
            My reservations
          </Link>
          <Link href="/account/payments" className={styles.secondary}>
            My Payments
          </Link>
          <Link href="/vehicles" className={styles.secondary}>
            Browse the collection
          </Link>
        </div>
      </div>
    </main>
  );
}
