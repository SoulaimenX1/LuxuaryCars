'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useParams } from 'next/navigation';
import { ArrowRight, ChevronLeft, ChevronRight, Heart, Share2 } from 'lucide-react';
import { Price } from '@/components/currency-provider';
import { AppErrorState, AppSkeleton } from '@/components/ui';
import { useToast } from '@/components/toast';
import AvailabilityCalendar from '@/components/booking/AvailabilityCalendar';
import { VehicleBrandLogo } from '@/components/vehicles/VehicleBrandLogo';
import { canOptimizeImage, VehicleThumbnail } from '@/components/vehicles/VehicleThumbnail';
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
        // Reviews sit lower on the page: they load on their own so that the
        // car appears without waiting for them.
        void Promise.all(
          ['reviews', 'editorial-reviews'].map((kind) =>
            fetch(`/api/premium/${kind}/${encodeURIComponent(id)}`, {
              cache: 'no-store',
              signal,
            }).then((r) => (r.ok ? r.json() : [])),
          ),
        )
          .then(([feedback, editorials]: [Review[], EditorialReview[]] | unknown[]) => {
            if (signal?.aborted) return;
            setReviews(feedback as Review[]);
            setEditorial(editorials as EditorialReview[]);
          })
          .catch(() => {});

        const [catalogResponse, mediaResponse, sessionResponse] = await Promise.all([
          fetch('/api/vehicles/catalog', { cache: 'no-store', signal }),
          fetch(`/api/vehicles/media/${encodeURIComponent(id)}`, {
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

  const safeIndex = Math.min(activePhoto, Math.max(0, photos.length - 1));
  const photo = photos[safeIndex];

  function selectPhoto(index: number) {
    if (photos.length === 0) return;
    setActivePhoto((index + photos.length) % photos.length);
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
        { label: 'Power', value: vehicle.powerHp ? `${vehicle.powerHp} hp` : null },
        {
          label: '0–100 km/h',
          value: vehicle.acceleration0To100
            ? `${Number(vehicle.acceleration0To100).toFixed(1)} s`
            : null,
        },
        { label: 'Top speed', value: vehicle.topSpeedKmh ? `${vehicle.topSpeedKmh} km/h` : null },
        { label: 'Seats', value: String(vehicle.seats) },
      ].filter((metric) => metric.value)
    : [];

  const detailSpecs = vehicle
    ? [
        { label: 'Engine', value: vehicle.engine?.trim() },
        { label: 'Peak torque', value: vehicle.torqueNm != null ? `${vehicle.torqueNm} Nm` : null },
        { label: 'Transmission', value: formatSpecValue(vehicle.transmission) },
        { label: 'Fuel', value: formatSpecValue(vehicle.fuelType) },
        {
          label: 'Consumption',
          value: vehicle.consumptionL100km ? `${vehicle.consumptionL100km} L/100 km` : null,
        },
        { label: 'Colour', value: formatLabel(vehicle.color) },
        { label: 'Model year', value: String(vehicle.manufactureYear) },
      ].filter((spec) => spec.value)
    : [];

  const edition = vehicle?.isLimited
    ? vehicle.editionSize
      ? `One of ${vehicle.editionSize}`
      : 'Limited edition'
    : vehicle?.isSpecial
      ? 'Special edition'
      : null;

  const reserveHref = vehicle
    ? `/vehicles/${encodeURIComponent(vehicle.id)}/reserve${reserveQuery}`
    : '';
  const hasDates = Boolean(pickupDate && returnDate);

  return (
    <main className={styles.page}>
      <div className={styles.wrap}>
        <div className={styles.topUtilityBar}>
          <nav className={styles.breadcrumbs} aria-label="Breadcrumb">
            <Link href="/vehicles" className={styles.back}>
              Our fleet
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
              {/* VITRINE : le nom en grand derrière la voiture */}
              <section
                className={styles.stage}
                aria-label="Vehicle photo gallery"
                style={{ '--chars': Math.max(6, vehicle.modelName.length) } as CSSProperties}
                onKeyDown={(event) => {
                  if (photos.length < 2) return;
                  if (event.key === 'ArrowLeft') selectPhoto(safeIndex - 1);
                  if (event.key === 'ArrowRight') selectPhoto(safeIndex + 1);
                }}
              >
                <div className={styles.stageTop}>
                  <span>{vehicle.categoryName}</span>
                  {edition && <span>{edition}</span>}
                </div>

                <h1 className={styles.stageName}>
                  <span className={styles.stageBrand}>
                    <VehicleBrandLogo
                      brandName={vehicle.brandName}
                      brandLogoUrl={vehicle.brandLogoUrl}
                      size={26}
                    />
                    {vehicle.brandName}
                  </span>{' '}
                  <span className={styles.stageModel}>{vehicle.modelName}</span>
                </h1>

                <div className={styles.stagePhoto}>
                  {photo ? (
                    <Image
                      key={photo.url}
                      src={photo.url}
                      alt={photo.alt}
                      fill
                      unoptimized={!canOptimizeImage(photo.url)}
                      sizes="(max-width: 760px) 100vw, 1000px"
                      className={styles.stageImage}
                      preload={safeIndex === 0}
                      onError={() =>
                        setFailedPhotoIds((prev) =>
                          prev[photo.id] ? prev : { ...prev, [photo.id]: true },
                        )
                      }
                    />
                  ) : (
                    <VehicleThumbnail
                      imageUrl={null}
                      brandName={vehicle.brandName}
                      modelName={vehicle.modelName}
                      variant="hero"
                      fillContainer
                    />
                  )}
                </div>

                {photos.length > 1 && (
                  <div className={styles.angles}>
                    <button
                      type="button"
                      className={styles.arrow}
                      aria-label="Previous photo"
                      onClick={() => selectPhoto(safeIndex - 1)}
                    >
                      <ChevronLeft size={20} strokeWidth={1.5} aria-hidden="true" />
                    </button>
                    <div className={styles.thumbs}>
                      {photos.map((item, index) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => selectPhoto(index)}
                          className={styles.thumb}
                          aria-label={`Photo ${index + 1} of ${photos.length}`}
                          aria-pressed={safeIndex === index}
                        >
                          <Image
                            src={item.url}
                            alt=""
                            width={96}
                            height={54}
                            unoptimized={!canOptimizeImage(item.url)}
                          />
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      className={styles.arrow}
                      aria-label="Next photo"
                      onClick={() => selectPhoto(safeIndex + 1)}
                    >
                      <ChevronRight size={20} strokeWidth={1.5} aria-hidden="true" />
                    </button>
                  </div>
                )}

                <div className={styles.stageFooter}>
                  <dl className={styles.metrics}>
                    {highlightMetrics.map((metric) => (
                      <div key={metric.label}>
                        <dt>{metric.label}</dt>
                        <dd>{metric.value}</dd>
                      </div>
                    ))}
                  </dl>
                  <p className={styles.price}>
                    <Price value={vehicle.dailyPrice} />
                    <small>per day</small>
                  </p>
                </div>
              </section>

              {/* FICHE TECHNIQUE & RÉSERVATION EN DIRECT */}
              <div className={styles.grid}>
                <div className={styles.story}>
                  <section>
                    <h2>The finer details</h2>
                    {vehicle.description && (
                      <p className={styles.summary}>{vehicle.description}</p>
                    )}
                    <dl className={styles.ledger}>
                      {detailSpecs.map((spec) => (
                        <div key={spec.label}>
                          <dt>{spec.label}</dt>
                          <dd>{spec.value}</dd>
                        </div>
                      ))}
                    </dl>
                  </section>

                  <section>
                    <h2>Rental conditions</h2>
                    <dl className={styles.ledger}>
                      <div>
                        <dt>Refundable deposit</dt>
                        <dd>
                          <Price value={vehicle.securityDeposit} />
                        </dd>
                      </div>
                      <div>
                        <dt>Insured value</dt>
                        <dd>
                          <Price value={vehicle.vehicleValue} />
                        </dd>
                      </div>
                      {agency && (
                        <>
                          <div>
                            <dt>Collection</dt>
                            <dd>
                              {agency.name}
                              <small>
                                {agency.address}, {agency.city}
                              </small>
                            </dd>
                          </div>
                          <div>
                            <dt>Handover hours</dt>
                            <dd>
                              {agency.opensAt} – {agency.closesAt}
                              <small>Budapest time</small>
                            </dd>
                          </div>
                        </>
                      )}
                    </dl>
                  </section>
                </div>

                <section className={styles.booking} id="booking">
                  <h2>{isAdminUser ? 'Manage this car' : 'Reserve this car'}</h2>

                  {isAdminUser ? (
                    <p className={styles.bookingHint}>
                      Change its details, photos, price or availability from the fleet.
                    </p>
                  ) : (
                    <>
                      <div className={styles.bookingHead}>
                        <p className={styles.bookingHint} aria-live="polite">
                          {hasDates
                            ? `${formatDateDisplay(pickupDate)} to ${formatDateDisplay(returnDate)}`
                            : pickupDate
                              ? `From ${formatDateDisplay(pickupDate)}. Now choose your return date.`
                              : 'Choose your collection date, then your return date.'}
                        </p>
                        {(pickupDate || returnDate) && (
                          <button
                            type="button"
                            className={styles.clearDates}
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

                      {hasDates && selectedDays > 0 && (
                        <div className={styles.estimate}>
                          <span>
                            Estimate for {selectedDays} {selectedDays === 1 ? 'day' : 'days'}
                            <small>The exact total appears at the next step</small>
                          </span>
                          <strong>
                            <Price value={Number(vehicle.dailyPrice) * selectedDays} />
                          </strong>
                        </div>
                      )}
                    </>
                  )}

                  <div className={styles.ctaGroup}>
                    <Link
                      href={
                        isAdminUser
                          ? adminVehicleUrl(vehicle.id, { action: 'inspect' })
                          : reserveHref
                      }
                      className={styles.cta}
                    >
                      <span>
                        {isAdminUser
                          ? 'Open fleet management'
                          : hasDates
                            ? 'Reserve these dates'
                            : 'Reserve this car'}
                      </span>
                      <ArrowRight size={18} strokeWidth={1.5} aria-hidden="true" />
                    </Link>
                    <Link href="/contact" className={styles.ctaSecondary}>
                      Ask us a question
                    </Link>
                  </div>
                </section>
              </div>

              {/* AVIS ÉDITORIAL */}
              {editorial.length > 0 && (
                <section className={styles.section}>
                  <h2>Our editorial take</h2>
                  <div className={styles.quotes}>
                    {editorial.map((er) => (
                      <article key={er.id}>
                        <h3>{er.headline}</h3>
                        <p>{er.body}</p>
                        {er.verdict && <p className={styles.verdict}>{er.verdict}</p>}
                        <small>{er.source}</small>
                      </article>
                    ))}
                  </div>
                </section>
              )}

              {/* AVIS CLIENTS */}
              <section className={styles.section}>
                <div className={styles.sectionHead}>
                  <h2>What our guests say</h2>
                  {avgRating && (
                    <p className={styles.rating}>
                      <strong>{avgRating}</strong> out of 5, from {reviews.length}{' '}
                      {reviews.length === 1 ? 'guest' : 'guests'}
                    </p>
                  )}
                </div>

                {reviews.length === 0 ? (
                  <p className={styles.empty}>
                    No reviews yet. Guests can share theirs after returning the car.
                  </p>
                ) : (
                  <div className={styles.quotes}>
                    {reviews.map((r) => (
                      <article key={r.id}>
                        <p
                          className={styles.stars}
                          role="img"
                          aria-label={`${r.rating} out of 5 stars`}
                        >
                          {'★'.repeat(r.rating)}
                          {'☆'.repeat(5 - r.rating)}
                        </p>
                        <h3>{r.title}</h3>
                        <p>{r.comment}</p>
                        {r.serviceRating != null && (
                          <p className={styles.service}>
                            Service: {r.serviceRating} out of 5
                            {r.serviceComment ? `. ${r.serviceComment}` : ''}
                          </p>
                        )}
                        <small>{r.reviewer}, verified guest</small>
                      </article>
                    ))}
                  </div>
                )}
              </section>

              {/* VÉHICULES SIMILAIRES */}
              {relatedVehicles.length > 0 && (
                <section className={styles.section}>
                  <div className={styles.sectionHead}>
                    <h2>You may also like</h2>
                    <Link
                      href={`/vehicles?category=${encodeURIComponent(vehicle.categoryName)}`}
                      className={styles.viewAll}
                    >
                      See every {vehicle.categoryName}
                      <ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" />
                    </Link>
                  </div>

                  <div className={styles.relatedGrid}>
                    {relatedVehicles.map((item) => (
                      <Link
                        key={item.id}
                        href={`/vehicles/${encodeURIComponent(item.id)}`}
                        className={styles.relatedCard}
                      >
                        <span className={styles.relatedBrand}>{item.brandName}</span>
                        <h3>{item.modelName}</h3>
                        <div className={styles.relatedMedia}>
                          <VehicleThumbnail
                            imageUrl={item.imageUrl}
                            brandName={item.brandName}
                            modelName={item.modelName}
                            variant="card"
                            fillContainer
                            optimized
                          />
                        </div>
                        <div className={styles.relatedFooter}>
                          <span>{item.powerHp} hp</span>
                          <span>
                            <Price value={item.dailyPrice} /> per day
                          </span>
                        </div>
                      </Link>
                    ))}
                  </div>
                </section>
              )}

              {/* MOBILE : prix et réservation toujours à portée de main */}
              {!isAdminUser && (
                <div className={styles.mobileBar} data-booking-bar>
                  <p className={styles.price}>
                    <Price value={vehicle.dailyPrice} />
                    <small>per day</small>
                  </p>
                  <Link href={hasDates ? reserveHref : '#booking'} className={styles.cta}>
                    {hasDates ? 'Reserve these dates' : 'Choose dates'}
                  </Link>
                </div>
              )}
            </>
          )
        )}
      </div>
    </main>
  );
}
