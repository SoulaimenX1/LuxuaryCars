'use client';

import Link from 'next/link';
import {
  Zap,
  Cog,
  Timer,
  Gauge,
  Euro,
  ChartNoAxesColumn,
  Eye,
  Heart,
} from 'lucide-react';
import type { VehicleItem } from '@/lib/catalog-types';
import { formatLabel } from '@/lib/format';
import { Price } from '@/components/currency-provider';
import { VehicleBrandLogo } from '@/components/vehicles/VehicleBrandLogo';
import { VehicleThumbnail } from '@/components/vehicles/VehicleThumbnail';

import styles from './vehicle-card.module.css';

// ==========================================================
// LUXUAR — CARTE VÉHICULE HAUTE HORLOGERIE & COACHBUILDING
// Typographie : Plus Jakarta Sans (specs, prix, labels, CTA) +
// Playfair Display avec chiffres alignés (nom du modèle).
// ==========================================================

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

// Remplace les underscores par des espaces si le formatage conserve les valeurs brutes
function formatVehicleSpec(value: string): string {
  return formatLabel(value).replace(/_/g, ' ');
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

  const seatLabel = `${vehicle.seats} ${vehicle.seats === 1 ? 'Seat' : 'Seats'}`;
  const specSubtitle = vehicle.engine?.trim()
    ? `${seatLabel} · ${vehicle.engine.trim()}`
    : `${seatLabel} · ${formatLabel(vehicle.color)}`;

  return (
    <article className={styles.vehicleCard}>
      {/* ================================================ */}
      {/* VISUEL CINÉMATIQUE / SHOWROOM                    */}
      {/* ================================================ */}
      <Link
        href={resolvedDetailHref}
        className={styles.visualLink}
        aria-label={`${vehicle.brandName} ${vehicle.modelName}`}
      >
        <div className={styles.vehicleVisual}>
          <div className={styles.visualStageMedia}>
            <VehicleThumbnail
              imageUrl={vehicle.imageUrl}
              brandName={vehicle.brandName}
              modelName={vehicle.modelName}
              variant="card"
              priority={index < 6}
              fillContainer
            />
          </div>

          <div className={styles.visualScrim} />
          <div className={styles.visualShine} />

          <div className={styles.visualTop}>
            <span className={styles.categoryBadge}>
              {vehicle.categoryName}
            </span>
            <span className={styles.yearBadge}>
              {vehicle.manufactureYear}
            </span>
          </div>

          <div className={styles.visualBottom}>
            {(vehicle.isLimited || vehicle.isSpecial) && (
              <div className={styles.editionFlag}>
                <span
                  className={
                    vehicle.isLimited
                      ? styles.flagLimited
                      : styles.flagSpecial
                  }
                >
                  {vehicle.isLimited
                    ? vehicle.editionSize
                      ? `Limited · ${vehicle.editionSize} units`
                      : 'Limited edition'
                    : 'Special edition'}
                </span>
              </div>
            )}

            {availableLabel && (
              <div className={styles.availableLabel}>
                {availableLabel}
              </div>
            )}
          </div>
        </div>
      </Link>

      {/* ================================================ */}
      {/* INFORMATIONS & TYPOGRAPHIE LUXE                 */}
      {/* ================================================ */}
      <div className={styles.vehicleBody}>
        <span className={styles.vehicleBrand}>
          <VehicleBrandLogo
            brandName={vehicle.brandName}
            brandLogoUrl={vehicle.brandLogoUrl}
            size={20}
          />
          <span>{vehicle.brandName}</span>
        </span>

        <h3 className={styles.vehicleTitle}>
          <Link
            href={resolvedDetailHref}
            className={styles.titleLink}
          >
            {vehicle.modelName}
          </Link>
        </h3>

        <p className={styles.vehicleMetaLine} title={specSubtitle}>
          {specSubtitle}
        </p>

        {/* Telemetry Grid — 4 Concise Performance Markers */}
        <div
          className={styles.specGrid}
          role="list"
          aria-label="Vehicle specifications"
        >
          <div className={styles.specCell} role="listitem">
            <div className={styles.specIconWrap}>
              <Zap
                size={18}
                strokeWidth={1.6}
                className={styles.specIcon}
                aria-hidden="true"
              />
            </div>
            <div className={styles.specText}>
              <span className={styles.specLabel}>Power</span>
              <strong className={styles.specValue}>
                {vehicle.powerHp} HP
              </strong>
            </div>
          </div>

          <div className={styles.specCell} role="listitem">
            <div className={styles.specIconWrap}>
              <Timer
                size={18}
                strokeWidth={1.6}
                className={styles.specIcon}
                aria-hidden="true"
              />
            </div>
            <div className={styles.specText}>
              <span className={styles.specLabel}>0–100</span>
              <strong className={styles.specValue}>
                {vehicle.acceleration0To100 != null
                  ? `${Number(vehicle.acceleration0To100).toFixed(1)}s`
                  : '—'}
              </strong>
            </div>
          </div>

          <div className={styles.specCell} role="listitem">
            <div className={styles.specIconWrap}>
              <Gauge
                size={18}
                strokeWidth={1.6}
                className={styles.specIcon}
                aria-hidden="true"
              />
            </div>
            <div className={styles.specText}>
              <span className={styles.specLabel}>Top Speed</span>
              <strong className={styles.specValue}>
                {vehicle.topSpeedKmh != null
                  ? `${vehicle.topSpeedKmh} km/h`
                  : '—'}
              </strong>
            </div>
          </div>

          <div className={styles.specCell} role="listitem">
            <div className={styles.specIconWrap}>
              <Cog
                size={18}
                strokeWidth={1.6}
                className={styles.specIcon}
                aria-hidden="true"
              />
            </div>
            <div className={styles.specText}>
              <span className={styles.specLabel}>Powertrain</span>
              <strong className={styles.specValue}>
                <span className={styles.specNoBreak}>
                  {formatVehicleSpec(vehicle.transmission)}
                </span>{' '}
                <span aria-hidden="true">·</span>{' '}
                <span className={styles.specNoBreak}>
                  {formatVehicleSpec(vehicle.fuelType)}
                </span>
              </strong>
            </div>
          </div>
        </div>

        {/* ================================================ */}
        {/* TARIFS & DÉTAILS FINANCIERS                     */}
        {/* ================================================ */}
        <div className={styles.pricing}>
          <div className={styles.dailyRate}>
            <div className={styles.rateHeader}>
              <Euro
                size={20}
                strokeWidth={1.5}
                className={styles.rateIcon}
                aria-hidden="true"
              />
              <span className={styles.rateLabel}>DAILY RATE</span>
            </div>
            <div className={styles.rateValueWrap}>
              <strong className={styles.ratePrice}>
                <Price value={vehicle.dailyPrice} />
              </strong>
              <span className={styles.ratePeriod}>/ day</span>
            </div>
          </div>

          <div className={styles.pricingSecondary}>
            <div className={styles.deposit}>
              <span className={styles.secondaryLabel}>Deposit</span>
              <strong className={styles.secondaryValue}>
                <Price value={vehicle.securityDeposit} />
              </strong>
            </div>

            <div className={styles.vehicleValue}>
              <span className={styles.secondaryLabel}>Value</span>
              <strong className={styles.secondaryValue}>
                <Price value={vehicle.vehicleValue} />
              </strong>
            </div>
          </div>
        </div>

        {/* ================================================ */}
        {/* ACTIONS PREMIUM : COMPARER, APERÇU, SAUVEGARDER */}
        {/* ================================================ */}
        {(premiumActions || onQuickView) && (
          <div className={styles.premiumActions}>
            {premiumActions && (
              <button
                type="button"
                aria-pressed={premiumActions.compared}
                className={`${styles.actionButton} ${
                  premiumActions.compared ? styles.actionActive : ''
                }`}
                onClick={premiumActions.onCompare}
              >
                <ChartNoAxesColumn
                  size={16}
                  strokeWidth={1.6}
                  className={styles.actionIcon}
                  aria-hidden="true"
                />
                <span>{premiumActions.compared ? 'Comparing' : 'Compare'}</span>
              </button>
            )}

            {onQuickView && (
              <button
                type="button"
                className={styles.actionButton}
                onClick={onQuickView}
              >
                <Eye
                  size={16}
                  strokeWidth={1.6}
                  className={styles.actionIcon}
                  aria-hidden="true"
                />
                <span>Quick view</span>
              </button>
            )}

            {premiumActions?.canFavorite && (
              <button
                type="button"
                aria-pressed={premiumActions.favorite}
                className={`${styles.actionButton} ${
                  premiumActions.favorite ? styles.favoriteActive : ''
                }`}
                onClick={premiumActions.onFavorite}
              >
                <Heart
                  size={16}
                  strokeWidth={1.6}
                  className={styles.actionIcon}
                  fill={premiumActions.favorite ? 'currentColor' : 'none'}
                  aria-hidden="true"
                />
                <span>{premiumActions.favorite ? 'Saved' : 'Save'}</span>
              </button>
            )}
          </div>
        )}

        {/* ================================================ */}
        {/* BOUTON D'ACTION PRINCIPALE (CTA)                */}
        {/* ================================================ */}
        {cta.href ? (
          <Link href={cta.href} className={styles.reserveButton}>
            <span>{cta.label}</span>
          </Link>
        ) : (
          <button
            type="button"
            className={styles.reserveButton}
            onClick={cta.onClick}
          >
            <span>{cta.label}</span>
          </button>
        )}
      </div>
    </article>
  );
}
