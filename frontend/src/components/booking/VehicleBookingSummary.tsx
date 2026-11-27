'use client';

import { Price } from '@/components/currency-provider';
import { VehicleBrandLogo } from '@/components/vehicles/VehicleBrandLogo';
import { VehicleThumbnail } from '@/components/vehicles/VehicleThumbnail';
import type { VehicleItem } from '@/lib/booking';
import { formatLabel } from '@/lib/format';
import styles from './booking.module.css';

// ==========================================================
// RÉCAPITULATIF DU VÉHICULE CHOISI
// ==========================================================
//
// Le véhicule est toujours celui sélectionné dans la flotte :
// cette fiche ne fait qu'afficher les données réelles renvoyées
// par le catalogue. Aucun identifiant n'est inventé ni remplacé.

export default function VehicleBookingSummary({ vehicle }: { vehicle: VehicleItem }) {
  return (
    <div className={styles.vehicleSummary}>
      <div className={styles.vehicleMedia} style={{ padding: 6 }}>
        <VehicleThumbnail
          imageUrl={vehicle.imageUrl}
          brandName={vehicle.brandName}
          modelName={vehicle.modelName}
          variant="card"
          fillContainer
          priority
        />
      </div>

      <div>
        <span className={styles.vehicleBrand} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <VehicleBrandLogo
            brandName={vehicle.brandName}
            brandLogoUrl={vehicle.brandLogoUrl}
            size={18}
          />
          <span>{vehicle.brandName}</span>
        </span>
        <h3 className={styles.vehicleName}>{vehicle.modelName}</h3>

        <div className={styles.vehicleSpecs}>
          <span className={styles.chip}>{formatLabel(vehicle.transmission)}</span>
          <span className={styles.chip}>{formatLabel(vehicle.fuelType)}</span>
          <span className={styles.chip}>{vehicle.seats} seats</span>
          <span className={styles.chip}>{vehicle.powerHp} hp</span>
          <span className={styles.chip}>{vehicle.manufactureYear}</span>
        </div>

        <dl className={styles.rateRow}>
          <div>
            <dt>Daily rate</dt>
            <dd>
              <Price value={vehicle.dailyPrice} />
            </dd>
          </div>
          <div>
            <dt>Security deposit</dt>
            <dd>
              <Price value={vehicle.securityDeposit} />
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
