'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import {
    AlertTriangle,
    Calendar,
    Camera,
    Car,
    Check,
    Edit3,
    ExternalLink,
    Eye,
    EyeOff,
    Info,
    ShieldCheck,
    X,
} from 'lucide-react';

import { formatAmount } from '@/lib/format';
import { adminMaintenanceUrl, adminRentalUrl, adminReservationUrl } from '@/lib/deep-links';
import VehicleBrandLogo from '@/components/vehicles/VehicleBrandLogo';
import VehicleThumbnail from '@/components/vehicles/VehicleThumbnail';
import {
    getCatalogAvailabilityNote,
    primaryImageOf,
    type FleetVehicleOps,
    type Vehicle,
    type VehicleMaintenanceSummary,
} from './catalog-types';
import styles from './public-catalog.module.css';

interface CatalogManageDrawerProps {
    vehicle: Vehicle | null;
    brandName: string;
    brandLogoUrl?: string | null;
    categoryName: string;
    ops?: FleetVehicleOps;
    maintenanceSummary: VehicleMaintenanceSummary | null;
    maintenanceLoading: boolean;
    maintenanceError?: string;
    actionLoading: boolean;
    onClose: () => void;
    onSavePricing: (
        vehicle: Vehicle,
        dailyPrice: number,
        securityDeposit: number,
    ) => Promise<boolean>;
    onTogglePublish: (vehicle: Vehicle) => Promise<void>;
    onEditVehicle: (vehicle: Vehicle) => void;
    onOpenMediaStudio: (vehicle: Vehicle) => void;
}

export default function CatalogManageDrawer({
    vehicle,
    brandName,
    brandLogoUrl,
    categoryName,
    ops,
    maintenanceSummary,
    maintenanceLoading,
    maintenanceError,
    actionLoading,
    onClose,
    onSavePricing,
    onTogglePublish,
    onEditVehicle,
    onOpenMediaStudio,
}: CatalogManageDrawerProps) {
    const closeBtnRef = useRef<HTMLButtonElement | null>(null);

    const [dailyPriceInput, setDailyPriceInput] = useState<string>('');
    const [depositInput, setDepositInput] = useState<string>('');
    const [activePhotoIndex, setActivePhotoIndex] = useState<number>(0);
    const [savingPricing, setSavingPricing] = useState<boolean>(false);
    const [pricingError, setPricingError] = useState<string>('');
    const [brokenSrcs, setBrokenSrcs] = useState<Record<string, boolean>>({});

    const vehicleSig = vehicle
        ? `${vehicle.id}|${vehicle.dailyPrice}|${vehicle.securityDeposit}`
        : '';
    const [prevSig, setPrevSig] = useState<string>('');

    if (vehicleSig !== prevSig) {
        setPrevSig(vehicleSig);
        if (vehicle) {
            setDailyPriceInput(vehicle.dailyPrice);
            setDepositInput(vehicle.securityDeposit);
            setActivePhotoIndex(0);
            setPricingError('');
        }
    }

    useEffect(() => {
        if (!vehicle) return;

        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                onClose();
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        closeBtnRef.current?.focus({ preventScroll: true });

        return () => {
            document.body.style.overflow = previousOverflow;
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [vehicle, onClose]);

    if (!vehicle) {
        return null;
    }

    const activeSummary =
        maintenanceSummary && maintenanceSummary.vehicleId === vehicle.id
            ? maintenanceSummary
            : null;
    const photos = (vehicle.images ?? []).filter((item) => item.mediaType === 'image');
    const selectedPhoto = photos[activePhotoIndex] ?? primaryImageOf(vehicle);
    const isPublished = vehicle.status === 'active';
    const isMaintenance = vehicle.status === 'maintenance';
    const availNote = getCatalogAvailabilityNote(vehicle, ops);

    const parsedDaily = Number(dailyPriceInput);
    const parsedDeposit = Number(depositInput);
    const isDailyValid = Number.isFinite(parsedDaily) && parsedDaily > 0;
    const isDepositValid = Number.isFinite(parsedDeposit) && parsedDeposit >= 0;
    const hasPricingChanges =
        dailyPriceInput.trim() !== '' &&
        depositInput.trim() !== '' &&
        isDailyValid &&
        isDepositValid &&
        (Math.abs(parsedDaily - Number(vehicle.dailyPrice)) > 0.001 ||
            Math.abs(parsedDeposit - Number(vehicle.securityDeposit)) > 0.001);

    const hasActiveRental = Boolean(
        ops?.hasActiveRental ||
            activeSummary?.otherActiveBlocks.includes('active_rental_in_progress'),
    );
    const affectedReservationsCount = activeSummary?.affectedReservations.length ?? 0;

    async function handlePricingSubmit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!vehicle) return;

        if (!isDailyValid) {
            setPricingError('Daily rental rate must be greater than €0.');
            return;
        }
        if (!isDepositValid) {
            setPricingError('Security deposit must be €0 or greater.');
            return;
        }

        setPricingError('');
        setSavingPricing(true);
        try {
            await onSavePricing(
                vehicle,
                Number(parsedDaily.toFixed(2)),
                Number(parsedDeposit.toFixed(2)),
            );
        } finally {
            setSavingPricing(false);
        }
    }

    return (
        <>
            <div
                className={styles.drawerBackdrop}
                onClick={onClose}
                aria-hidden="true"
            />

            <aside
                className={styles.drawer}
                role="dialog"
                aria-modal="true"
                aria-labelledby="catalog-manage-drawer-title"
            >
                <header className={styles.drawerHeader}>
                    <div className={styles.drawerHeaderInfo}>
                        <span className={styles.drawerEyebrow}>
                            {vehicle.manufactureYear} · {categoryName}
                        </span>
                        <h2 id="catalog-manage-drawer-title" className={styles.drawerTitle} style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                            <VehicleBrandLogo brandName={brandName} logoUrl={brandLogoUrl} size="sm" labelMode="badge-only" />
                            <span>{brandName} {vehicle.model.name}</span>
                        </h2>
                        <div className={styles.drawerBadgesRow}>
                            <span className={styles.plateBadge}>{vehicle.licensePlate}</span>
                            <span
                                className={
                                    isPublished
                                        ? styles.badgePublished
                                        : styles.badgeUnpublished
                                }
                            >
                                <span className={styles.statusDot} />
                                {isPublished ? 'Published' : 'Unpublished'}
                            </span>
                        </div>
                    </div>

                    <button
                        ref={closeBtnRef}
                        type="button"
                        className={styles.drawerCloseBtn}
                        onClick={onClose}
                        aria-label="Close vehicle management drawer"
                    >
                        <X size={18} />
                    </button>
                </header>

                <div className={styles.drawerBody}>
                    {/* OVERVIEW */}
                    <section className={styles.drawerSection} aria-label="Overview">
                        <div className={styles.drawerSectionHead}>
                            <h3 className={styles.drawerSectionTitle}>
                                <Car size={15} />
                                Overview
                            </h3>
                            <Link
                                href={`/vehicles/${vehicle.id}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={styles.availLink}
                            >
                                Public Preview ↗
                            </Link>
                        </div>

                        <div className={styles.drawerHeroFrame}>
                            <VehicleThumbnail
                                imageUrl={selectedPhoto?.storagePath ?? null}
                                alt={selectedPhoto?.altText ?? `${brandName} ${vehicle.model.name}`}
                                variant="drawer"
                                priority
                                className={styles.drawerHeroImg}
                            />
                        </div>

                        <div className={styles.drawerMetaGrid}>
                            <div className={styles.drawerMetaBox}>
                                <span className={styles.drawerMetaLabel}>Brand & Model</span>
                                <span className={styles.drawerMetaValue}>
                                    {brandName} {vehicle.model.name}
                                </span>
                            </div>

                            <div className={styles.drawerMetaBox}>
                                <span className={styles.drawerMetaLabel}>License Plate</span>
                                <span className={styles.drawerMetaValue}>{vehicle.licensePlate}</span>
                            </div>

                            <div className={styles.drawerMetaBox}>
                                <span className={styles.drawerMetaLabel}>Category</span>
                                <span className={styles.drawerMetaValue}>{categoryName}</span>
                            </div>

                            <div className={styles.drawerMetaBox}>
                                <span className={styles.drawerMetaLabel}>Model Year</span>
                                <span className={styles.drawerMetaValue}>{vehicle.manufactureYear}</span>
                            </div>

                            <div className={styles.drawerMetaBox}>
                                <span className={styles.drawerMetaLabel}>Catalogue Visibility</span>
                                <span className={styles.drawerMetaValue}>
                                    {isPublished ? 'Published on /vehicles' : 'Unpublished (Hidden)'}
                                </span>
                            </div>

                            <div className={styles.drawerMetaBox}>
                                <span className={styles.drawerMetaLabel}>Reservation Availability</span>
                                <span className={styles.drawerMetaValue}>
                                    {availNote.calendarHref ? (
                                        <Link href={availNote.calendarHref} className={styles.availLink}>
                                            <Calendar size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                                            {availNote.shortLabel}
                                        </Link>
                                    ) : (
                                        availNote.shortLabel
                                    )}
                                </span>
                            </div>
                        </div>
                    </section>

                    {/* PRICING */}
                    <section className={styles.drawerSection} aria-label="Pricing">
                        <div className={styles.drawerSectionHead}>
                            <h3 className={styles.drawerSectionTitle}>
                                <ShieldCheck size={15} />
                                Pricing
                            </h3>
                            <Link href="/admin/pricing" className={styles.availLink}>
                                Dynamic Pricing Rules →
                            </Link>
                        </div>

                        <form onSubmit={(e) => void handlePricingSubmit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                            <div className={styles.drawerFormGrid}>
                                <div className={styles.drawerField}>
                                    <label htmlFor="drawer-daily-price" className={styles.drawerFieldLabel}>
                                        Daily Rental Rate (€)
                                    </label>
                                    <input
                                        id="drawer-daily-price"
                                        type="number"
                                        step="0.01"
                                        min="1"
                                        className={styles.drawerInput}
                                        value={dailyPriceInput}
                                        onChange={(e) => {
                                            setDailyPriceInput(e.target.value);
                                            if (pricingError) setPricingError('');
                                        }}
                                        required
                                    />
                                </div>

                                <div className={styles.drawerField}>
                                    <label htmlFor="drawer-security-deposit" className={styles.drawerFieldLabel}>
                                        Security Deposit (€)
                                    </label>
                                    <input
                                        id="drawer-security-deposit"
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        className={styles.drawerInput}
                                        value={depositInput}
                                        onChange={(e) => {
                                            setDepositInput(e.target.value);
                                            if (pricingError) setPricingError('');
                                        }}
                                        required
                                    />
                                </div>
                            </div>

                            {pricingError && (
                                <div className={styles.drawerNoticeWarning} role="alert">
                                    <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                                    <span>{pricingError}</span>
                                </div>
                            )}

                            <div className={styles.drawerActionsRow}>
                                <span className={styles.kpiMeta}>
                                    Active catalog tariff: €{formatAmount(vehicle.dailyPrice)}/day · Deposit €{formatAmount(vehicle.securityDeposit)}
                                </span>

                                <button
                                    type="submit"
                                    className={styles.btnManage}
                                    disabled={!hasPricingChanges || savingPricing || actionLoading}
                                >
                                    <Check size={14} />
                                    {savingPricing ? 'Saving…' : 'Save Pricing'}
                                </button>
                            </div>
                        </form>
                    </section>

                    {/* MEDIA */}
                    <section className={styles.drawerSection} aria-label="Media">
                        <div className={styles.drawerSectionHead}>
                            <h3 className={styles.drawerSectionTitle}>
                                <Camera size={15} />
                                Media ({photos.length})
                            </h3>
                            <button
                                type="button"
                                className={styles.btnPreview}
                                onClick={() => {
                                    onClose();
                                    onOpenMediaStudio(vehicle);
                                }}
                            >
                                <Camera size={13} />
                                Manage Photos →
                            </button>
                        </div>

                        {photos.length > 0 ? (
                            <div className={styles.drawerThumbGrid}>
                                {photos.map((photo, index) => (
                                    <button
                                        key={photo.id}
                                        type="button"
                                        className={`${styles.drawerThumbCard} ${
                                            index === activePhotoIndex ? styles.drawerThumbCardActive : ''
                                        }`}
                                        onClick={() => setActivePhotoIndex(index)}
                                        aria-label={`Select photograph ${index + 1}${photo.isPrimary ? ' (primary)' : ''}`}
                                    >
                                        {!brokenSrcs[photo.storagePath] ? (
                                            <Image
                                                src={photo.storagePath}
                                                alt={photo.altText ?? ''}
                                                width={96}
                                                height={68}
                                                unoptimized
                                                className={styles.drawerThumbImg}
                                                onError={() =>
                                                    setBrokenSrcs((prev) => ({
                                                        ...prev,
                                                        [photo.storagePath]: true,
                                                    }))
                                                }
                                            />
                                        ) : (
                                            <Car size={16} />
                                        )}
                                    </button>
                                ))}
                            </div>
                        ) : (
                            <div className={styles.drawerNoticeWarning}>
                                <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                                <span>
                                    No photos uploaded · Attach a cover photo in the Media tab.
                                </span>
                            </div>
                        )}
                    </section>

                    {/* PUBLICATION */}
                    <section className={styles.drawerSection} aria-label="Publication">
                        <div className={styles.drawerSectionHead}>
                            <h3 className={styles.drawerSectionTitle}>
                                {isPublished ? <Eye size={15} /> : <EyeOff size={15} />}
                                Publication & Restrictions
                            </h3>
                            <span
                                className={
                                    isPublished
                                        ? styles.badgePublished
                                        : styles.badgeUnpublished
                                }
                            >
                                <span className={styles.statusDot} />
                                {isPublished ? 'Published' : 'Unpublished'}
                            </span>
                        </div>

                        <div className={styles.drawerNoticeInfo}>
                            <Info size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                            <span>{availNote.detailText}</span>
                        </div>

                        {isMaintenance && (
                            <div className={styles.drawerNoticeWarning}>
                                <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                                <span>
                                    <strong>Maintenance Restriction:</strong> This vehicle is currently in maintenance and cannot be published directly until active maintenance is completed in{' '}
                                    <Link
                                        href={adminMaintenanceUrl({ vehicleId: vehicle.id })}
                                        className={styles.availLink}
                                    >
                                        Maintenance Dossier →
                                    </Link>
                                </span>
                            </div>
                        )}

                        {hasActiveRental && (
                            <div className={styles.drawerNoticeWarning}>
                                <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                                <span>
                                    <strong>Active Rental Notice:</strong> Unpublishing hides the vehicle from public showroom browsing while keeping existing contracts and return flows intact.
                                </span>
                            </div>
                        )}

                        {maintenanceError && (
                            <div className={styles.drawerNoticeWarning} role="alert">
                                <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                                <span>{maintenanceError}</span>
                            </div>
                        )}

                        {!maintenanceLoading && !maintenanceError && affectedReservationsCount > 0 && (
                            <div className={styles.drawerNoticeInfo}>
                                <Info size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                                <span>
                                    {affectedReservationsCount} reservation{affectedReservationsCount === 1 ? '' : 's'} linked to this unit. Visibility updates do not cancel existing reservations.
                                </span>
                            </div>
                        )}

                        {!isMaintenance && (
                            <button
                                type="button"
                                className={
                                    isPublished
                                        ? styles.btnUnpublishDrawer
                                        : styles.btnPublishDrawer
                                }
                                disabled={actionLoading || savingPricing}
                                onClick={() => void onTogglePublish(vehicle)}
                            >
                                {isPublished ? <EyeOff size={15} /> : <Eye size={15} />}
                                {isPublished
                                    ? 'Unpublish from Public Catalogue'
                                    : 'Publish to Public Catalogue'}
                            </button>
                        )}

                        <div className={styles.drawerFooterLinks}>
                            <button
                                type="button"
                                className={styles.btnPreview}
                                onClick={() => {
                                    onClose();
                                    onEditVehicle(vehicle);
                                }}
                            >
                                <Edit3 size={14} />
                                Edit Vehicle
                            </button>

                            <Link
                                href={`/vehicles/${vehicle.id}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={styles.btnPreview}
                            >
                                <ExternalLink size={14} />
                                Preview Public Page
                            </Link>

                            <Link
                                href={adminReservationUrl({ vehicleId: vehicle.id })}
                                className={styles.btnPreview}
                            >
                                Reservations →
                            </Link>

                            <Link
                                href={adminRentalUrl({ vehicleId: vehicle.id })}
                                className={styles.btnPreview}
                            >
                                Rentals →
                            </Link>
                        </div>
                    </section>
                </div>
            </aside>
        </>
    );
}
