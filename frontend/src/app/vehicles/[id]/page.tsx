'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cog,
  Fuel,
  Gauge,
  Heart,
  MapPin,
  Palette,
  Pause,
  Play,
  Share2,
  Shield,
  Sparkles,
  Star,
  Timer,
  Users,
  Zap,
} from 'lucide-react';
import { Price } from '@/components/currency-provider';
import { AppErrorState, AppSkeleton } from '@/components/ui';
import { useToast } from '@/components/toast';
import AvailabilityCalendar from '@/components/booking/AvailabilityCalendar';
import { VehicleBrandLogo } from '@/components/vehicles/VehicleBrandLogo';
import { VehicleThumbnail } from '@/components/vehicles/VehicleThumbnail';
import {
  fetchAvailabilityCalendar,
  fetchVehicleAgency,
  monthKey,
  type BookingLocation,
  type CalendarResponse,
} from '@/lib/booking';
import type { VehicleItem } from '@/lib/catalog-types';
import { adminVehicleUrl } from '@/lib/deep-links';
import { readApiError } from '@/lib/error-messages';
import { formatLabel } from '@/lib/format';
import styles from './vehicle-detail.module.css';

type Review = {
  id: string;
  rating: number;
  title: string;
  comment: string;
  serviceRating: number | null;
  serviceComment: string | null;
  reviewer: string;
  createdAt: string;
};

type EditorialReview = {
  id: string;
  headline: string;
  body: string;
  verdict: string | null;
  source: string;
  createdAt: string;
};

type VehiclePhotos = {
  photos: { id: string; url: string; alt: string }[];
};

const emptyMedia: VehiclePhotos = { photos: [] };

function formatSpecValue(value: string): string {
  return formatLabel(value).replace(/_/g, ' ');
}

function formatDateDisplay(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function daysBetween(from: string, to: string): number {
  if (!from || !to) return 0;
  const start = new Date(`${from}T00:00:00Z`).getTime();
  const end = new Date(`${to}T00:00:00Z`).getTime();
  return Math.max(0, Math.round((end - start) / 86_400_000));
}

export default function VehicleDetail() {
  const { id } = useParams<{ id: string }>();
  const toast = useToast();

  const [vehicle, setVehicle] = useState<VehicleItem | null>(null);
  const [relatedVehicles, setRelatedVehicles] = useState<VehicleItem[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [editorial, setEditorial] = useState<EditorialReview[]>([]);
  const [media, setMedia] = useState<VehiclePhotos>(emptyMedia);
  const [agency, setAgency] = useState<BookingLocation | null>(null);

  const [activePhoto, setActivePhoto] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);
  const [failedPhotoIds, setFailedPhotoIds] = useState<Record<string, boolean>>({});

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [isAdminUser, setIsAdminUser] = useState(false);
  const [isCustomer, setIsCustomer] = useState(false);
  const [isFavorite, setIsFavorite] = useState(false);
  const favoritePendingRef = useRef(false);

  // Disponibilité en direct pour ce véhicule
  const minMonth = useMemo(() => monthKey(), []);
  const [month, setMonth] = useState<string>(() => monthKey());
  const [calendar, setCalendar] = useState<CalendarResponse | null>(null);
  const [loadedCalendarMonth, setLoadedCalendarMonth] = useState('');
  const [calendarError, setCalendarError] = useState('');
  const [pickupDate, setPickupDate] = useState('');
  const [returnDate, setReturnDate] = useState('');
  const calendarLoading = loadedCalendarMonth !== month && !calendarError;

  // Pré-remplir d'éventuelles dates venant du catalogue (/vehicles)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const timer = window.setTimeout(() => {
      const search = new URLSearchParams(window.location.search);
      const pickup = search.get('pickupDate') ?? '';
      const back = search.get('returnDate') ?? '';
      if (/^\d{4}-\d{2}-\d{2}$/.test(pickup)) {
        setPickupDate(pickup);
        const targetMonth = pickup.slice(0, 7);
        if (targetMonth >= minMonth) {
          setMonth(targetMonth);
        }
      }
      if (/^\d{4}-\d{2}-\d{2}$/.test(back) && (!pickup || back > pickup)) {
        setReturnDate(back);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [minMonth]);

  const load = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const [
          catalogResponse,
          mediaResponse,
          reviewsResponse,
          editorialResponse,
          sessionResponse,
        ] = await Promise.all([
          fetch('/api/vehicles/catalog', { cache: 'no-store', signal }),
          fetch(`/api/vehicles/media/${encodeURIComponent(id)}`, {
            cache: 'no-store',
            signal,
          }),
          fetch(`/api/premium/reviews/${encodeURIComponent(id)}`, {
            cache: 'no-store',
            signal,
          }),
          fetch(`/api/premium/editorial-reviews/${encodeURIComponent(id)}`, {
            cache: 'no-store',
            signal,
          }),
          fetch('/api/auth/session', { cache: 'no-store', signal }),
        ]);

        if (!catalogResponse.ok) {
          const parsed = await readApiError(
            catalogResponse,
            'Unable to load the vehicle catalogue.',
          );
          throw new Error(parsed.message);
        }

        const catalog: VehicleItem[] = await catalogResponse.json();
        const found = catalog.find((c) => c.id === id);
        if (!found) {
          throw new Error('This vehicle is no longer in the catalogue.');
        }

        const assets: VehiclePhotos = mediaResponse.ok
          ? await mediaResponse.json()
          : emptyMedia;
        const feedback: Review[] = reviewsResponse.ok
          ? await reviewsResponse.json()
          : [];
        const editorials: EditorialReview[] = editorialResponse.ok
          ? await editorialResponse.json()
          : [];
        const sessionData: { user?: { role?: string } | null } =
          sessionResponse.ok ? await sessionResponse.json() : { user: null };

        // Jusqu'à 3 véhicules similaires (même catégorie en priorité, puis tarif proche)
        const sameCategory = catalog.filter(
          (item) => item.id !== found.id && item.categoryName === found.categoryName,
        );
        const fallbackOthers = catalog
          .filter(
            (item) => item.id !== found.id && item.categoryName !== found.categoryName,
          )
          .sort(
            (a, b) =>
              Math.abs(Number(a.dailyPrice) - Number(found.dailyPrice)) -
              Math.abs(Number(b.dailyPrice) - Number(found.dailyPrice)),
          );
        const related = [...sameCategory, ...fallbackOthers].slice(0, 3);

        if (!signal?.aborted) {
          setError('');
          setVehicle(found);
          setRelatedVehicles(related);
          setMedia(assets);
          setReviews(feedback);
          setEditorial(editorials);
          const role = sessionData.user?.role;
          setIsCustomer(role === 'customer');
          setIsAdminUser(role === 'admin' || role === 'staff');
        }
      } catch (e) {
        if (!signal?.aborted) {
          setError(
            e instanceof Error ? e.message : 'Unable to load vehicle details.',
          );
        }
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [id],
  );

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void load(controller.signal);
    }, 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [load]);

  // Charger les informations d'agence attribuée au véhicule
  useEffect(() => {
    let active = true;
    void fetchVehicleAgency(id)
      .then((loc) => {
        if (active) setAgency(loc);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [id]);

  // Charger le calendrier réel de disponibilité du mois affiché
  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function loadCalendar() {
      try {
        const data = await fetchAvailabilityCalendar(id, month, controller.signal);
        if (active) {
          setCalendarError('');
          setCalendar(data);
          setLoadedCalendarMonth(month);
        }
      } catch (err) {
        if (active && !(err instanceof DOMException && err.name === 'AbortError')) {
          setCalendarError('Live calendar temporarily unavailable.');
          setLoadedCalendarMonth(month);
        }
      }
    }

    void loadCalendar();

    return () => {
      active = false;
      controller.abort();
    };
  }, [id, month]);

  // Charger l'état favori si client connecté
  useEffect(() => {
    if (!isCustomer) return;
    let active = true;
    void fetch('/api/premium/me/favorites', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : []))
      .then((items: { vehicleId: string }[]) => {
        if (active && Array.isArray(items)) {
          setIsFavorite(items.some((item) => item.vehicleId === id));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isCustomer, id]);

  useEffect(() => {
    if (vehicle) {
      document.title = `${vehicle.brandName} ${vehicle.modelName} | Luxury Cars`;
    }
  }, [vehicle]);

  const photos = useMemo(() => {
    const all = [...media.photos];
    if (vehicle?.imageUrl && !all.some((p) => p.url === vehicle.imageUrl)) {
      all.unshift({
        id: 'primary',
        url: vehicle.imageUrl,
        alt: `${vehicle.brandName} ${vehicle.modelName}`,
      });
    }
    return all.filter((p) => !failedPhotoIds[p.id]);
  }, [media.photos, vehicle, failedPhotoIds]);

  useEffect(() => {
    if (!autoPlay || photos.length < 2) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const timer = window.setInterval(
      () => setActivePhoto((x) => (x + 1) % photos.length),
      5000,
    );
    return () => window.clearInterval(timer);
  }, [autoPlay, photos.length]);

  const safeIndex = Math.min(activePhoto, Math.max(0, photos.length - 1));
  const photo = photos[safeIndex];

  const photoLabel = (index: number) => `Photo ${index + 1}`;

  function selectPhoto(index: number, pauseAuto = true) {
    if (photos.length === 0) return;
    const wrapped = (index + photos.length) % photos.length;
    setActivePhoto(wrapped);
    if (pauseAuto) setAutoPlay(false);
  }

  async function toggleFavorite() {
    if (favoritePendingRef.current || !vehicle) return;
    favoritePendingRef.current = true;
    try {
      const response = await fetch(`/api/premium/me/favorites/${vehicle.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      if (!response.ok) throw new Error('Unable to update selection.');
      const data: { favorite: boolean } = await response.json();
      setIsFavorite(data.favorite);
      toast.success(
        data.favorite
          ? 'Added to your saved vehicles.'
          : 'Removed from your saved vehicles.',
        'Saved vehicles',
      );
    } catch {
      toast.error('Could not update your saved vehicles.', 'Saved vehicles');
    } finally {
      favoritePendingRef.current = false;
    }
  }

  async function handleShare() {
    if (typeof window === 'undefined') return;
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success('Vehicle link copied to clipboard.', 'Share');
    } catch {
      toast.info('Copy the URL from your address bar to share.', 'Share');
    }
  }

  const reserveQuery = useMemo(() => {
    if (!pickupDate && !returnDate) return '';
    const params = new URLSearchParams();
    if (pickupDate) params.set('pickupDate', pickupDate);
    if (returnDate) params.set('returnDate', returnDate);
    return `?${params.toString()}`;
  }, [pickupDate, returnDate]);

  const selectedDays = daysBetween(pickupDate, returnDate);

  const avgRating = useMemo(() => {
    if (reviews.length === 0) return null;
    const sum = reviews.reduce((acc, r) => acc + r.rating, 0);
    return (sum / reviews.length).toFixed(1);
  }, [reviews]);

  const highlightMetrics = vehicle
    ? [
        {
          label: 'Power',
          value: vehicle.powerHp ? `${vehicle.powerHp} HP` : '—',
          icon: <Zap size={16} aria-hidden="true" />,
        },
        {
          label: '0–100 km/h',
          value: vehicle.acceleration0To100
            ? `${Number(vehicle.acceleration0To100).toFixed(1)} s`
            : '—',
          icon: <Timer size={16} aria-hidden="true" />,
        },
        {
          label: 'Top speed',
          value: vehicle.topSpeedKmh ? `${vehicle.topSpeedKmh} km/h` : '—',
          icon: <Gauge size={16} aria-hidden="true" />,
        },
        {
          label: 'Seating',
          value: `${vehicle.seats} ${vehicle.seats === 1 ? 'Seat' : 'Seats'}`,
          icon: <Users size={16} aria-hidden="true" />,
        },
      ]
    : [];

  const detailSpecs = vehicle
    ? [
        {
          label: 'Model year',
          value: String(vehicle.manufactureYear),
          icon: <Calendar size={15} aria-hidden="true" />,
        },
        {
          label: 'Engine',
          value: vehicle.engine?.trim() || '—',
          icon: <Cog size={15} aria-hidden="true" />,
        },
        {
          label: 'Transmission',
          value: formatSpecValue(vehicle.transmission),
          icon: <Cog size={15} aria-hidden="true" />,
        },
        {
          label: 'Fuel type',
          value: formatSpecValue(vehicle.fuelType),
          icon: <Fuel size={15} aria-hidden="true" />,
        },
        {
          label: 'Peak torque',
          value: vehicle.torqueNm != null ? `${vehicle.torqueNm} Nm` : '—',
          icon: <Gauge size={15} aria-hidden="true" />,
        },
        {
          label: 'Exterior finish',
          value: formatLabel(vehicle.color),
          icon: <Palette size={15} aria-hidden="true" />,
        },
        ...(vehicle.consumptionL100km
          ? [
              {
                label: 'Combined consumption',
                value: `${vehicle.consumptionL100km} L/100km`,
                icon: <Fuel size={15} aria-hidden="true" />,
              },
            ]
          : []),
      ]
    : [];

  return (
    <main className={styles.page}>
      <div className={styles.wrap}>
        <div className={styles.topUtilityBar}>
          <nav className={styles.breadcrumbs} aria-label="Breadcrumb">
            <Link href="/vehicles" className={styles.back}>
              ← The collection
            </Link>
            {vehicle && (
              <>
                <span className={styles.breadcrumbSep} aria-hidden="true">
                  /
                </span>
                <Link
                  href={`/vehicles?category=${encodeURIComponent(vehicle.categoryName)}`}
                  className={styles.breadcrumbLink}
                >
                  {vehicle.categoryName}
                </Link>
                <span className={styles.breadcrumbSep} aria-hidden="true">
                  /
                </span>
                <span className={styles.breadcrumbCurrent}>
                  {vehicle.brandName} {vehicle.modelName}
                </span>
              </>
            )}
          </nav>

          {vehicle && (
            <div className={styles.utilityActions}>
              {isCustomer && (
                <button
                  type="button"
                  aria-pressed={isFavorite}
                  className={`${styles.utilityBtn} ${
                    isFavorite ? styles.utilityBtnActive : ''
                  }`}
                  onClick={() => void toggleFavorite()}
                >
                  <Heart
                    size={15}
                    fill={isFavorite ? 'currentColor' : 'none'}
                    aria-hidden="true"
                  />
                  <span>{isFavorite ? 'Saved' : 'Save'}</span>
                </button>
              )}
              <button
                type="button"
                className={styles.utilityBtn}
                onClick={() => void handleShare()}
              >
                <Share2 size={15} aria-hidden="true" />
                <span>Share</span>
              </button>
            </div>
          )}
        </div>

        {loading ? (
          <div className={styles.skeletonWrap} aria-busy="true">
            <AppSkeleton height="56px" width="55%" />
            <AppSkeleton height="440px" />
            <div className={styles.skeletonGrid}>
              <AppSkeleton height="320px" />
              <AppSkeleton height="320px" />
            </div>
          </div>
        ) : error ? (
          <AppErrorState
            title="Vehicle unavailable"
            message={error}
            onRetry={() => {
              setLoading(true);
              setError('');
              void load();
            }}
          />
        ) : (
          vehicle && (
            <>
              {/* EN-TÊTE MODÈLE & TARIF JOURNALIER */}
              <header className={styles.heading}>
                <div className={styles.headingText}>
                  <div className={styles.eyebrowRow}>
                    <p className={styles.eyebrow}>
                      THE COLLECTION · {vehicle.categoryName} · {vehicle.manufactureYear}
                    </p>
                    {(vehicle.isLimited || vehicle.isSpecial) && (
                      <span className={styles.editionPill}>
                        <Sparkles size={12} aria-hidden="true" />
                        <span>
                          {vehicle.isLimited
                            ? vehicle.editionSize
                              ? `Limited · ${vehicle.editionSize} units`
                              : 'Limited edition'
                            : 'Special edition'}
                        </span>
                      </span>
                    )}
                  </div>

                  <div className={styles.titleRow}>
                    <VehicleBrandLogo
                      brandName={vehicle.brandName}
                      brandLogoUrl={vehicle.brandLogoUrl}
                      size="lg"
                    />
                    <h1>
                      {vehicle.brandName} <em>{vehicle.modelName}</em>
                    </h1>
                  </div>

                  {vehicle.description && (
                    <p className={styles.summary}>{vehicle.description}</p>
                  )}
                </div>

                <div className={styles.dailyPrice}>
                  <span className={styles.dailyPriceEyebrow}>DAILY RATE FROM</span>
                  <div className={styles.dailyPriceValueRow}>
                    <strong>
                      <Price value={vehicle.dailyPrice} />
                    </strong>
                    <span className={styles.dailyPriceUnit}>/ day</span>
                  </div>
                  <span className={styles.dailyPriceDeposit}>
                    <Shield size={13} aria-hidden="true" />
                    <span>
                      Refundable deposit: <Price value={vehicle.securityDeposit} />
                    </span>
                  </span>
                </div>
              </header>

              {/* GALERIE SHOWROOM SANS DOUBLE EXPOSITION */}
              <section className={styles.gallery} aria-label="Vehicle photo gallery">
                {photo ? (
                  <div
                    className={styles.heroStage}
                    tabIndex={0}
                    onKeyDown={(event) => {
                      if (photos.length < 2) return;
                      if (event.key === 'ArrowLeft') {
                        event.preventDefault();
                        selectPhoto(safeIndex - 1);
                      } else if (event.key === 'ArrowRight') {
                        event.preventDefault();
                        selectPhoto(safeIndex + 1);
                      }
                    }}
                  >
                    <div className={styles.stageTopBar}>
                      <span className={styles.stageAngleBadge}>
                        {photoLabel(safeIndex)}
                      </span>

                      {photos.length > 1 && (
                        <div className={styles.stageTopControls}>
                          <span className={styles.stageCounter}>
                            {safeIndex + 1} / {photos.length}
                          </span>
                          <button
                            type="button"
                            className={styles.stageAutoToggle}
                            aria-label={
                              autoPlay
                                ? 'Pause gallery rotation'
                                : 'Play gallery rotation'
                            }
                            onClick={() => setAutoPlay((prev) => !prev)}
                          >
                            {autoPlay ? (
                              <Pause size={13} aria-hidden="true" />
                            ) : (
                              <Play size={13} aria-hidden="true" />
                            )}
                            <span>{autoPlay ? 'Auto' : 'Paused'}</span>
                          </button>
                        </div>
                      )}
                    </div>

                    <div key={photo.id} className={styles.heroSlideFrame}>
                      <Image
                        src={photo.url}
                        alt={photo.alt}
                        fill
                        unoptimized
                        sizes="(max-width: 960px) 100vw, 1280px"
                        className={styles.heroSlideImage}
                        priority
                        onError={() =>
                          setFailedPhotoIds((prev) =>
                            prev[photo.id] ? prev : { ...prev, [photo.id]: true },
                          )
                        }
                      />
                    </div>

                    {photos.length > 1 && (
                      <>
                        <button
                          type="button"
                          className={`${styles.stageArrow} ${styles.stageArrowPrev}`}
                          aria-label="Previous vehicle angle"
                          onClick={() => selectPhoto(safeIndex - 1)}
                        >
                          <ChevronLeft size={20} aria-hidden="true" />
                        </button>

                        <button
                          type="button"
                          className={`${styles.stageArrow} ${styles.stageArrowNext}`}
                          aria-label="Next vehicle angle"
                          onClick={() => selectPhoto(safeIndex + 1)}
                        >
                          <ChevronRight size={20} aria-hidden="true" />
                        </button>
                      </>
                    )}
                  </div>
                ) : (
                  <VehicleThumbnail
                    imageUrl={null}
                    brandName={vehicle.brandName}
                    modelName={vehicle.modelName}
                    variant="hero"
                  />
                )}

                {photos.length > 1 && (
                  <div className={styles.thumbs}>
                    {photos.map((item, index) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => selectPhoto(index)}
                        className={
                          safeIndex === index ? styles.thumbActive : styles.thumb
                        }
                        aria-label={`View ${photoLabel(index)}`}
                        aria-pressed={safeIndex === index}
                      >
                        <Image
                          src={item.url}
                          alt={item.alt}
                          width={150}
                          height={84}
                          unoptimized
                          loading="lazy"
                        />
                        <span>{photoLabel(index)}</span>
                      </button>
                    ))}
                  </div>
                )}
              </section>

              {/* FICHE TECHNIQUE & RÉSERVATION EN DIRECT */}
              <div className={styles.grid}>
                {/* Colonne gauche : Performances & Spécifications */}
                <section className={styles.panel}>
                  <span className={styles.eyebrow}>PERFORMANCE &amp; CRAFT</span>
                  <h2>The finer details</h2>

                  <div className={styles.telemetryStrip}>
                    {highlightMetrics.map((metric) => (
                      <div key={metric.label} className={styles.telemetryCard}>
                        <div className={styles.telemetryHead}>
                          <span className={styles.telemetryIcon}>
                            {metric.icon}
                          </span>
                          <span>{metric.label}</span>
                        </div>
                        <strong>{metric.value}</strong>
                      </div>
                    ))}
                  </div>

                  <dl className={styles.specs}>
                    {detailSpecs.map((spec) => (
                      <div key={spec.label} className={styles.specItem}>
                        <dt>
                          <span className={styles.specDtIcon}>{spec.icon}</span>
                          <span>{spec.label}</span>
                        </dt>
                        <dd>{spec.value}</dd>
                      </div>
                    ))}
                  </dl>
                </section>

                {/* Colonne droite : Expérience & Disponibilité */}
                <section className={styles.panel}>
                  <span className={styles.eyebrow}>
                    {isAdminUser
                      ? 'ADMINISTRATION · FLEET'
                      : 'PRIVATE RESERVATION'}
                  </span>
                  <h2>
                    {isAdminUser
                      ? 'Fleet management'
                      : 'Your driving experience'}
                  </h2>

                  {agency ? (
                    <div className={styles.agencyPill}>
                      <div className={styles.agencyLine}>
                        <MapPin size={15} aria-hidden="true" />
                        <span>
                          <strong>{agency.name}</strong> · {agency.address},{' '}
                          {agency.city}
                        </span>
                      </div>
                      <div className={styles.agencyLine}>
                        <Clock size={14} aria-hidden="true" />
                        <span>
                          Handover hours: {agency.opensAt} – {agency.closesAt} (
                          {agency.timezone})
                        </span>
                      </div>
                    </div>
                  ) : isAdminUser ? (
                    <p className={styles.panelLead}>
                      Live rates · Scheduling control
                    </p>
                  ) : null}

                  <div className={styles.financeTrio}>
                    <div className={styles.financeCard}>
                      <span>Daily rental</span>
                      <strong>
                        <Price value={vehicle.dailyPrice} />
                      </strong>
                    </div>
                    <div className={styles.financeCard}>
                      <span>Security deposit</span>
                      <strong>
                        <Price value={vehicle.securityDeposit} />
                      </strong>
                    </div>
                    <div className={styles.financeCard}>
                      <span>Insured value</span>
                      <strong className={styles.financeGold}>
                        <Price value={vehicle.vehicleValue} />
                      </strong>
                    </div>
                  </div>

                  {!isAdminUser && (
                    <div className={styles.liveCalendarBox}>
                      <div className={styles.liveCalendarHeader}>
                        <div>
                          <span className={styles.liveCalendarEyebrow}>
                            LIVE SHOWROOM AVAILABILITY
                          </span>
                          <p className={styles.liveCalendarHint}>
                            {pickupDate && returnDate
                              ? `Selected: ${formatDateDisplay(pickupDate)} → ${formatDateDisplay(returnDate)} (${selectedDays} ${
                                  selectedDays === 1 ? 'day' : 'days'
                                })`
                              : pickupDate
                                ? `Pick-up: ${formatDateDisplay(pickupDate)} — choose a return date`
                                : 'Tap green dates to pre-select your rental window'}
                          </p>
                        </div>

                        {(pickupDate || returnDate) && (
                          <button
                            type="button"
                            className={styles.clearDatesBtn}
                            onClick={() => {
                              setPickupDate('');
                              setReturnDate('');
                            }}
                          >
                            Clear
                          </button>
                        )}
                      </div>

                      <AvailabilityCalendar
                        month={month}
                        calendar={calendar}
                        loading={calendarLoading}
                        error={calendarError}
                        pickupDate={pickupDate}
                        returnDate={returnDate}
                        minMonth={minMonth}
                        onMonthChange={setMonth}
                        onPickup={(date) => {
                          setPickupDate(date);
                          if (!date || (returnDate && returnDate <= date)) {
                            setReturnDate('');
                          }
                        }}
                        onReturn={(date) => setReturnDate(date)}
                      />
                    </div>
                  )}

                  <div className={styles.ctaGroup}>
                    {isAdminUser ? (
                      <Link
                        href={adminVehicleUrl(vehicle.id, { action: 'inspect' })}
                        className={styles.cta}
                      >
                        <span>OPEN FLEET MANAGEMENT</span>
                        <span aria-hidden="true">→</span>
                      </Link>
                    ) : (
                      <Link
                        href={`/vehicles/${encodeURIComponent(vehicle.id)}/reserve${reserveQuery}`}
                        className={styles.cta}
                      >
                        <span>
                          {pickupDate && returnDate
                            ? 'RESERVE SELECTED DATES'
                            : 'RESERVE THIS VEHICLE'}
                        </span>
                        <span aria-hidden="true">→</span>
                      </Link>
                    )}

                    <Link href="/contact" className={styles.ctaSecondary}>
                      <span>CONTACT US</span>
                      <span aria-hidden="true">→</span>
                    </Link>
                  </div>

                  <p className={styles.finePrint}>
                    Live slot verification &amp; instant dossier confirmation
                  </p>
                </section>
              </div>

              {/* AVIS ÉDITORIAL */}
              {editorial.length > 0 && (
                <section className={styles.panel}>
                  <span className={styles.eyebrow}>THE MAISON REVIEW</span>
                  <h2>Our editorial take</h2>
                  <div className={styles.editorial}>
                    {editorial.map((er) => (
                      <article key={er.id}>
                        <h3>{er.headline}</h3>
                        <p className={styles.editorialBody}>{er.body}</p>
                        {er.verdict && (
                          <p className={styles.editorialVerdict}>{er.verdict}</p>
                        )}
                        <small>{er.source} · Editorial review</small>
                      </article>
                    ))}
                  </div>
                </section>
              )}

              {/* AVIS CLIENTS */}
              <section className={styles.panel}>
                <div className={styles.reviewsHeader}>
                  <div>
                    <span className={styles.eyebrow}>CLIENT EXPERIENCE</span>
                    <h2>Verified guest experiences</h2>
                  </div>

                  {avgRating && (
                    <div className={styles.ratingSummaryChip}>
                      <Star
                        size={15}
                        fill="currentColor"
                        aria-hidden="true"
                      />
                      <strong>{avgRating}</strong>
                      <span>
                        / 5 · {reviews.length}{' '}
                        {reviews.length === 1 ? 'review' : 'reviews'}
                      </span>
                    </div>
                  )}
                </div>

                {reviews.length === 0 ? (
                  <div className={styles.emptyReviewsBox}>
                    <Star size={18} aria-hidden="true" />
                    <div>
                      <strong>No verified guest reviews yet</strong>
                      <p>
                        Impressions appear here once clients complete their
                        handover and return inspection.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className={styles.reviews}>
                    {reviews.map((r) => (
                      <article key={r.id}>
                        <p
                          className={styles.reviewStars}
                          aria-label={`${r.rating} out of 5 stars`}
                        >
                          {'★'.repeat(r.rating)}
                          {'☆'.repeat(5 - r.rating)}
                        </p>
                        <h3>{r.title}</h3>
                        <p>{r.comment}</p>
                        {r.serviceRating != null && (
                          <div className={styles.serviceReview}>
                            <p className={styles.serviceReviewLabel}>
                              Service
                              {typeof r.serviceRating === 'number' ? (
                                <>
                                  {' '}
                                  ·{' '}
                                  <span
                                    aria-label={`${r.serviceRating} out of 5 stars`}
                                  >
                                    {'★'.repeat(r.serviceRating)}
                                    {'☆'.repeat(5 - r.serviceRating)}
                                  </span>
                                </>
                              ) : null}
                            </p>
                            {r.serviceComment && <p>{r.serviceComment}</p>}
                          </div>
                        )}
                        <small>{r.reviewer} · Verified guest</small>
                      </article>
                    ))}
                  </div>
                )}
              </section>

              {/* VÉHICULES SIMILAIRES */}
              {relatedVehicles.length > 0 && (
                <section
                  className={styles.relatedSection}
                  aria-label="Related vehicles"
                >
                  <div className={styles.relatedHeader}>
                    <div>
                      <span className={styles.eyebrow}>CURATED ALTERNATIVES</span>
                      <h2>From the same collection</h2>
                    </div>
                    <Link
                      href={`/vehicles?category=${encodeURIComponent(
                        vehicle.categoryName,
                      )}`}
                      className={styles.relatedViewAll}
                    >
                      {`Explore ${vehicle.categoryName}s →`}
                    </Link>
                  </div>

                  <div className={styles.relatedGrid}>
                    {relatedVehicles.map((item) => (
                      <Link
                        key={item.id}
                        href={`/vehicles/${encodeURIComponent(item.id)}`}
                        className={styles.relatedCard}
                      >
                        <div className={styles.relatedMedia}>
                          <VehicleThumbnail
                            imageUrl={item.imageUrl}
                            brandName={item.brandName}
                            modelName={item.modelName}
                            variant="card"
                            fillContainer
                          />
                        </div>
                        <div className={styles.relatedBody}>
                          <span className={styles.relatedBrand}>
                            <VehicleBrandLogo
                              brandName={item.brandName}
                              brandLogoUrl={item.brandLogoUrl}
                              size={16}
                            />
                            <span>{item.brandName}</span>
                          </span>
                          <h3>{item.modelName}</h3>
                          <div className={styles.relatedFooter}>
                            <span>
                              {item.powerHp} HP · {item.manufactureYear}
                            </span>
                            <strong>
                              <Price value={item.dailyPrice} />
                              <small>/day</small>
                            </strong>
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>
                </section>
              )}
            </>
          )
        )}
      </div>
    </main>
  );
}
