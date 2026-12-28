'use client';

import { Price } from '@/components/currency-provider';
import { VehicleIdentity } from '@/components/vehicles/VehicleIdentity';
import { useSiteSettings } from '@/components/site-settings-provider';
import { paymentWindow } from '@/lib/site-settings-types';
import type { AvailabilityCheckResult, BookingQuote, VehicleItem } from '@/lib/booking';
import styles from './booking.module.css';

// ==========================================================
// REVUE ET CONFIRMATION
// ==========================================================
//
// La confirmation appelle le service NestJS réel : disponibilité
// revérifiée, prix recalculé, réservation enregistrée en
// PostgreSQL. Aucun paiement n'est simulé.

export default function BookingReview({
  vehicle,
  vehicleLabel,
  // agencyLabel,
  pickupLabel,
  returnLabel,
  quote,
  availability,
  checking,
  submitting,
  error,
  disabled,
  onConfirm,
}: {
  vehicle?: VehicleItem | null;
  vehicleLabel: string;
  agencyLabel: string;
  pickupLabel: string;
  returnLabel: string;
  quote: BookingQuote | null;
  availability: AvailabilityCheckResult | null;
  checking: boolean;
  submitting: boolean;
  error: string;
  disabled: boolean;
  onConfirm: () => void;
}) {
  const settings = useSiteSettings();
  const available = availability?.available === true;
  const category = (vehicle?.categoryName ?? '').toLowerCase();
  const minAge =
    category === 'hypercar'
      ? settings.hypercarMinAge
      : category === 'supercar'
        ? settings.supercarMinAge
        : null;

  return (
    <div>
      {vehicle && (
        <div style={{ marginBottom: 14 }}>
          <VehicleIdentity
            variant="compact"
            size="sm"
            vehicleId={vehicle.id}
            brandName={vehicle.brandName}
            modelName={vehicle.modelName}
            brandLogoUrl={vehicle.brandLogoUrl}
            imageUrl={vehicle.imageUrl}
            year={vehicle.manufactureYear}
          />
        </div>
      )}
      {error && (
        <div className={styles.errorBox} role="alert">
          {error}
        </div>
      )}

      {!checking && availability && !available && (
        <div className={styles.errorBox} role="alert">
          {availability.message ?? 'This period is not available for the selected vehicle.'}
        </div>
      )}

      {available && (
        <div className={styles.noticeBox}>
          Availability confirmed for the selected interval.
        </div>
      )}

      <ul className={styles.reviewList}>
        <li>
          <span>Vehicle</span>
          <span>{vehicleLabel}</span>
        </li>
        <li>
          <span>Rental start</span>
          <span>{pickupLabel}</span>
        </li>
        <li>
          <span>Return date &amp; time</span>
          <span>{returnLabel}</span>
        </li>
        <li>
          <span>Duration</span>
          <span>
            {quote ? `${quote.rentalDays} ${quote.rentalDays === 1 ? 'day' : 'days'}` : '—'}
          </span>
        </li>
        <li>
          <span>Rental total</span>
          <span>{quote ? <Price value={quote.totalAmount} /> : '—'}</span>
        </li>
        <li>
          <span>Security deposit</span>
          <span>{quote ? <Price value={quote.depositAmount} /> : '—'}</span>
        </li>
        <li>
          <span>Driver</span>
          <span>
            {minAge ? `${minAge} or older · ` : ''}
            licence held {settings.minLicenceYears}+ {settings.minLicenceYears === 1 ? 'year' : 'years'}
          </span>
        </li>
      </ul>

      {checking && <p className={styles.loading}>Verifying availability…</p>}

      <button
        type="button"
        className={styles.confirmButton}
        disabled={disabled || checking || submitting}
        onClick={onConfirm}
      >
        {submitting ? 'Confirming…' : 'Confirm reservation'}
      </button>

      <p className={styles.terms} style={{ listStyle: 'none', paddingLeft: 0 }}>
        Concierge review first · No charge today · {paymentWindow(settings)} to pay online once approved · Deposit refundable per terms.
      </p>
    </div>
  );
}
