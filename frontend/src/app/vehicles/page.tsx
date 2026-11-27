'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  CalendarCheck,
  ChartNoAxesColumn,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { Price } from '@/components/currency-provider';
import { useToast } from '@/components/toast';
import { AdminSelect } from '@/components/admin-controls';
import { AppSkeleton } from '@/components/ui';
import VehicleCard from '@/components/vehicles/vehicle-card';
import cardStyles from '@/components/vehicles/vehicle-card.module.css';
import { VehicleBrandLogo } from '@/components/vehicles/VehicleBrandLogo';
import { VehicleThumbnail } from '@/components/vehicles/VehicleThumbnail';
import { formatLabel } from '@/lib/format';
import type { VehicleItem } from '@/lib/catalog-types';
import VehicleCompareModal from './VehicleCompareModal';
import VehicleQuickViewModal from './VehicleQuickViewModal';
import styles from './vehicles.module.css';

// ==========================================================
// TYPES & HELPERS
// ==========================================================

type SortKey =
  | 'recommended'
  | 'popular'
  | 'price-asc'
  | 'price-desc'
  | 'power-desc'
  | 'accel-asc'
  | 'year-desc';

type SeatsFilter = '' | '2' | '4' | '5';

const BATCH_SIZE = 12;

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'recommended', label: 'Sort: Recommended' },
  { value: 'popular', label: 'Sort: Most reserved' },
  { value: 'price-asc', label: 'Daily rate: Low → High' },
  { value: 'price-desc', label: 'Daily rate: High → Low' },
  { value: 'power-desc', label: 'Power: Highest HP' },
  { value: 'accel-asc', label: '0–100 km/h: Fastest' },
  { value: 'year-desc', label: 'Model year: Newest' },
];

const SEATS_OPTIONS: { value: SeatsFilter; label: string }[] = [
  { value: '', label: 'Any seating' },
  { value: '2', label: '2-seater sports & hyper' },
  { value: '4', label: '4+ seats' },
  { value: '5', label: '5+ seats' },
];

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
    'dailyPrice' in value &&
    typeof value.dailyPrice === 'string'
  );
}

function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function formatShortDate(value: string): string {
  if (!isValidIsoDate(value)) return value;
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
  });
}

function formatFuelOption(value: string): string {
  return formatLabel(value).replace(/_/g, ' ');
}

function sortVehicles(items: VehicleItem[], sortBy: SortKey): VehicleItem[] {
  const copy = [...items];

  copy.sort((a, b) => {
    switch (sortBy) {
      case 'popular': {
        const diff = (b.reservationCount ?? 0) - (a.reservationCount ?? 0);
        return diff !== 0 ? diff : Number(b.dailyPrice) - Number(a.dailyPrice);
      }
      case 'price-asc':
        return Number(a.dailyPrice) - Number(b.dailyPrice);
      case 'price-desc':
        return Number(b.dailyPrice) - Number(a.dailyPrice);
      case 'power-desc':
        return (b.powerHp ?? 0) - (a.powerHp ?? 0);
      case 'accel-asc': {
        const aVal = a.acceleration0To100 != null ? Number(a.acceleration0To100) : Infinity;
        const bVal = b.acceleration0To100 != null ? Number(b.acceleration0To100) : Infinity;
        return aVal - bVal;
      }
      case 'year-desc':
        return (b.manufactureYear ?? 0) - (a.manufactureYear ?? 0);
      case 'recommended':
      default:
        return Number(b.dailyPrice) - Number(a.dailyPrice);
    }
  });

  return copy;
}

// ==========================================================
// PAGE DU CATALOGUE
// ==========================================================

export default function VehiclesPage() {
  const toast = useToast();

  // Données catalogue (PostgreSQL via NestJS)
  const [vehicles, setVehicles] = useState<VehicleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retryCount, setRetryCount] = useState(0);

  // Session & favoris
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [isCustomer, setIsCustomer] = useState(false);
  const [isAdminUser, setIsAdminUser] = useState(false);
  const [premiumError, setPremiumError] = useState('');

  // Comparaison & Aperçu rapide
  const [comparedIds, setComparedIds] = useState<string[]>([]);
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [quickViewId, setQuickViewId] = useState<string | null>(null);

  // Filtres & recherche
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [brandFilter, setBrandFilter] = useState('');
  const [fuelFilter, setFuelFilter] = useState('');
  const [seatsFilter, setSeatsFilter] = useState<SeatsFilter>('');
  const [editionOnly, setEditionOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortKey>('recommended');

  // Vérification de disponibilité en direct
  const [todayIso, setTodayIso] = useState('');
  const [pickupDate, setPickupDate] = useState('');
  const [returnDate, setReturnDate] = useState('');
  const [appliedDates, setAppliedDates] = useState<{ from: string; to: string } | null>(null);
  const [availableVehicleIds, setAvailableVehicleIds] = useState<Set<string> | null>(null);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [availabilityError, setAvailabilityError] = useState('');

  // Affichage progressif (évite un défilement excessif et les lignes incomplètes)
  const [visibleCount, setVisibleCount] = useState(BATCH_SIZE);
  const [hydrated, setHydrated] = useState(false);

  const checkDatesAvailability = useCallback(
    async (from: string, to: string) => {
      if (!isValidIsoDate(from) || !isValidIsoDate(to)) {
        setAvailabilityError('Select valid pick-up and return dates.');
        return;
      }
      if (to <= from) {
        setAvailabilityError('Return date must be after pick-up date.');
        return;
      }

      setAvailabilityLoading(true);
      setAvailabilityError('');

      try {
        const params = new URLSearchParams({ from, to });
        const response = await fetch(`/api/vehicles/available?${params.toString()}`, {
          cache: 'no-store',
        });

        if (!response.ok) {
          const payload = (await response.json().catch(() => null)) as {
            message?: string;
          } | null;
          throw new Error(payload?.message || 'Unable to check live availability.');
        }

        const data: unknown = await response.json();
        if (!Array.isArray(data)) {
          throw new Error('Invalid availability response.');
        }

        const ids = new Set(
          data.filter(isVehicle).map((vehicle) => vehicle.id),
        );
        setAvailableVehicleIds(ids);
        setAppliedDates({ from, to });
        setVisibleCount(BATCH_SIZE);
      } catch (err) {
        setAvailabilityError(
          err instanceof Error
            ? err.message
            : 'Unable to verify vehicle availability.',
        );
      } finally {
        setAvailabilityLoading(false);
      }
    },
    [],
  );

  // Synchronisation initiale avec l'URL après montage
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect --
       synchronisation volontaire avec l'URL après montage. */
    setTodayIso(new Date().toISOString().slice(0, 10));

    const params = new URLSearchParams(window.location.search);
    const q = params.get('q');
    const category = params.get('category');
    const brand = params.get('brand');
    const fuel = params.get('fuel');
    const seats = params.get('seats');
    const edition = params.get('edition');
    const sort = params.get('sort') as SortKey | null;
    const from = params.get('from');
    const to = params.get('to');

    if (q) setSearchQuery(q);
    if (category) setCategoryFilter(category);
    if (brand) setBrandFilter(brand);
    if (fuel) setFuelFilter(fuel);
    if (seats === '2' || seats === '4' || seats === '5') setSeatsFilter(seats);
    if (edition === 'limited') setEditionOnly(true);
    if (sort && SORT_OPTIONS.some((opt) => opt.value === sort)) {
      setSortBy(sort);
    }

    if (from && to && isValidIsoDate(from) && isValidIsoDate(to) && to > from) {
      setPickupDate(from);
      setReturnDate(to);
      void checkDatesAvailability(from, to);
    }

    setHydrated(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [checkDatesAvailability]);

  // Refléter les filtres actifs dans l'URL
  useEffect(() => {
    if (!hydrated) return;

    const params = new URLSearchParams();
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    if (categoryFilter) params.set('category', categoryFilter);
    if (brandFilter) params.set('brand', brandFilter);
    if (fuelFilter) params.set('fuel', fuelFilter);
    if (seatsFilter) params.set('seats', seatsFilter);
    if (editionOnly) params.set('edition', 'limited');
    if (sortBy !== 'recommended') params.set('sort', sortBy);
    if (appliedDates) {
      params.set('from', appliedDates.from);
      params.set('to', appliedDates.to);
    }

    const query = params.toString();
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}${query ? `?${query}` : ''}`,
    );
  }, [
    hydrated,
    searchQuery,
    categoryFilter,
    brandFilter,
    fuelFilter,
    seatsFilter,
    editionOnly,
    sortBy,
    appliedDates,
  ]);

  // Charger le catalogue public
  useEffect(() => {
    let active = true;

    async function loadVehicles() {
      setLoading(true);
      setError('');

      try {
        const response = await fetch('/api/vehicles/catalog', {
          method: 'GET',
          cache: 'no-store',
        });

        if (!response.ok) {
          throw new Error('Unable to load vehicle catalogue.');
        }

        const data: unknown = await response.json();
        if (!Array.isArray(data)) {
          throw new Error('Invalid catalogue response.');
        }

        const validVehicles = data.filter(isVehicle);
        if (validVehicles.length !== data.length) {
          throw new Error('Invalid vehicle data received.');
        }

        if (active) {
          setVehicles(validVehicles);
        }
      } catch {
        if (active) {
          setError('Unable to load vehicles. Please try again.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadVehicles();

    return () => {
      active = false;
    };
  }, [retryCount]);

  // Identifier le rôle utilisateur
  useEffect(() => {
    let active = true;
    void fetch('/api/auth/session', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { user: null }))
      .then((data: { user?: { role?: string } | null }) => {
        if (active) {
          setIsCustomer(data.user?.role === 'customer');
          setIsAdminUser(
            data.user?.role === 'admin' || data.user?.role === 'staff',
          );
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  // Favoris clients
  useEffect(() => {
    if (!isCustomer) return;
    let active = true;
    void fetch('/api/premium/me/favorites', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : []))
      .then((items: { vehicleId: string }[]) => {
        if (active && Array.isArray(items)) {
          setFavoriteIds(items.map((i) => i.vehicleId));
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [isCustomer]);

  const favoriteRequestRef = useRef<Set<string>>(new Set());

  async function toggleFavorite(vehicleId: string) {
    if (favoriteRequestRef.current.has(vehicleId)) return;
    favoriteRequestRef.current.add(vehicleId);
    setPremiumError('');

    try {
      const response = await fetch(`/api/premium/me/favorites/${vehicleId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });

      if (response.status === 401) {
        setPremiumError('Sign in as a customer to save vehicles.');
        toast.error('Sign in as a customer to save vehicles.', 'Saved vehicles');
        return;
      }

      if (!response.ok) {
        throw new Error('Unable to update favorites.');
      }

      const data: { favorite: boolean } = await response.json();
      setFavoriteIds((previous) =>
        data.favorite
          ? [...new Set([...previous, vehicleId])]
          : previous.filter((id) => id !== vehicleId),
      );
      toast.success(
        data.favorite
          ? 'Added to your saved vehicles.'
          : 'Removed from your saved vehicles.',
        'Saved vehicles',
      );
    } catch {
      setPremiumError('Could not save your selection.');
      toast.error('Could not save your selection.', 'Saved vehicles');
    } finally {
      favoriteRequestRef.current.delete(vehicleId);
    }
  }

  function toggleCompare(vehicleId: string) {
    setPremiumError('');
    setComparedIds((previous) => {
      if (previous.includes(vehicleId)) {
        return previous.filter((id) => id !== vehicleId);
      }
      if (previous.length >= 3) {
        setPremiumError('You can compare up to three vehicles at a time.');
        toast.info('You can compare up to three vehicles at a time.', 'Compare');
        return previous;
      }
      return [...previous, vehicleId];
    });
  }

  // Métriques & facettes dérivées des véhicules réels
  const brands = useMemo(() => {
    const map = new Map<
      string,
      { name: string; logoUrl: string | null; count: number }
    >();

    for (const vehicle of vehicles) {
      const current = map.get(vehicle.brandName);
      if (current) {
        current.count += 1;
        if (!current.logoUrl && vehicle.brandLogoUrl) {
          current.logoUrl = vehicle.brandLogoUrl;
        }
      } else {
        map.set(vehicle.brandName, {
          name: vehicle.brandName,
          logoUrl: vehicle.brandLogoUrl ?? null,
          count: 1,
        });
      }
    }

    return Array.from(map.values()).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
  }, [vehicles]);

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const vehicle of vehicles) {
      counts.set(
        vehicle.categoryName,
        (counts.get(vehicle.categoryName) ?? 0) + 1,
      );
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [vehicles]);

  const fuelTypes = useMemo(() => {
    return Array.from(new Set(vehicles.map((v) => v.fuelType))).sort();
  }, [vehicles]);

  const fleetSummary = useMemo(() => {
    if (vehicles.length === 0) {
      return { minDailyRate: null, limitedCount: 0, maxPowerHp: 0 };
    }
    const rates = vehicles
      .map((v) => Number(v.dailyPrice))
      .filter((r) => Number.isFinite(r) && r > 0);
    const minDailyRate = rates.length > 0 ? Math.min(...rates) : null;
    const limitedCount = vehicles.filter((v) => v.isLimited).length;
    const maxPowerHp = Math.max(...vehicles.map((v) => v.powerHp ?? 0));
    return { minDailyRate, limitedCount, maxPowerHp };
  }, [vehicles]);

  // Filtrage + tri
  const filteredVehicles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const matching = vehicles.filter((vehicle) => {
      if (availableVehicleIds && !availableVehicleIds.has(vehicle.id)) {
        return false;
      }

      if (categoryFilter && vehicle.categoryName !== categoryFilter) {
        return false;
      }

      if (brandFilter && vehicle.brandName !== brandFilter) {
        return false;
      }

      if (fuelFilter && vehicle.fuelType !== fuelFilter) {
        return false;
      }

      if (seatsFilter === '2' && vehicle.seats !== 2) {
        return false;
      }
      if (seatsFilter === '4' && vehicle.seats < 4) {
        return false;
      }
      if (seatsFilter === '5' && vehicle.seats < 5) {
        return false;
      }

      if (editionOnly && !vehicle.isLimited) {
        return false;
      }

      if (q) {
        const haystack = [
          vehicle.brandName,
          vehicle.modelName,
          vehicle.categoryName,
          vehicle.engine ?? '',
          vehicle.fuelType,
          vehicle.transmission,
          vehicle.color,
          String(vehicle.manufactureYear),
          vehicle.description ?? '',
        ]
          .join(' ')
          .toLowerCase();

        if (!haystack.includes(q)) {
          return false;
        }
      }

      return true;
    });

    return sortVehicles(matching, sortBy);
  }, [
    vehicles,
    availableVehicleIds,
    categoryFilter,
    brandFilter,
    fuelFilter,
    seatsFilter,
    editionOnly,
    searchQuery,
    sortBy,
  ]);

  const displayedVehicles = useMemo(
    () => filteredVehicles.slice(0, visibleCount),
    [filteredVehicles, visibleCount],
  );

  const comparedVehicles = useMemo(
    () =>
      comparedIds
        .map((id) => vehicles.find((item) => item.id === id))
        .filter((item): item is VehicleItem => Boolean(item)),
    [comparedIds, vehicles],
  );

  const savedVehicles = useMemo(
    () =>
      favoriteIds
        .map((id) => vehicles.find((item) => item.id === id))
        .filter((item): item is VehicleItem => Boolean(item)),
    [favoriteIds, vehicles],
  );

  const quickViewVehicle = useMemo(
    () =>
      quickViewId
        ? vehicles.find((item) => item.id === quickViewId) ?? null
        : null,
    [quickViewId, vehicles],
  );

  const dateQuerySuffix = useMemo(() => {
    if (!appliedDates) return '';
    const params = new URLSearchParams({
      pickupDate: appliedDates.from,
      returnDate: appliedDates.to,
    });
    return `?${params.toString()}`;
  }, [appliedDates]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    Boolean(categoryFilter) ||
    Boolean(brandFilter) ||
    Boolean(fuelFilter) ||
    Boolean(seatsFilter) ||
    editionOnly ||
    Boolean(appliedDates);

  function clearDateFilter() {
    setPickupDate('');
    setReturnDate('');
    setAppliedDates(null);
    setAvailableVehicleIds(null);
    setAvailabilityError('');
    setVisibleCount(BATCH_SIZE);
  }

  function clearAllFilters() {
    setSearchQuery('');
    setCategoryFilter('');
    setBrandFilter('');
    setFuelFilter('');
    setSeatsFilter('');
    setEditionOnly(false);
    setSortBy('recommended');
    clearDateFilter();
    setVisibleCount(BATCH_SIZE);
  }

  function handleAvailabilitySubmit(event: React.FormEvent) {
    event.preventDefault();
    void checkDatesAvailability(pickupDate, returnDate);
  }

  const progressRatio =
    filteredVehicles.length > 0
      ? Math.min(100, (displayedVehicles.length / filteredVehicles.length) * 100)
      : 0;

  return (
    <main className={styles.page}>
      {/* ================================================= */}
      {/* EN-TÊTE ÉDITORIAL & INDICATEURS DE LA FLOTTE      */}
      {/* ================================================= */}
      <section className={styles.hero}>
        <div className={styles.container}>
          <div className={styles.heroHeaderRow}>
            <div className={styles.heroLead}>
              <span className={styles.eyebrow}>
                BUDAPEST FLAGSHIP SHOWROOM · LIVE COLLECTION
              </span>

              <h1>
                Discover our
                <span> recommended fleet</span>
              </h1>

              <p className={styles.heroSubtitle}>
                Curated hypercars, grand tourers, and chauffeur-ready flagships
                with live date verification and direct concierge handover.
              </p>
            </div>
          </div>

          <div className={styles.heroDivider} />

          <div className={styles.heroStats}>
            <div>
              <strong>{loading ? '—' : vehicles.length}</strong>
              <span>Models in catalogue</span>
            </div>

            <div>
              <strong>{loading ? '—' : brands.length}</strong>
              <span>Prestige marques</span>
            </div>

            <div>
              <strong>
                {loading || fleetSummary.minDailyRate === null ? (
                  '—'
                ) : (
                  <Price value={fleetSummary.minDailyRate} />
                )}
              </strong>
              <span>Daily rates from</span>
            </div>

            <div>
              <strong>{loading ? '—' : fleetSummary.limitedCount}</strong>
              <span>Limited allocations</span>
            </div>
          </div>

          {!loading && !error && brands.length > 0 && (
            <div className={styles.marqueBar} aria-label="Filter by luxury marque">
              <button
                type="button"
                className={
                  brandFilter === ''
                    ? styles.marqueChipActive
                    : styles.marqueChip
                }
                onClick={() => {
                  setBrandFilter('');
                  setVisibleCount(BATCH_SIZE);
                }}
              >
                <span>All marques</span>
                <span className={styles.marqueCount}>{vehicles.length}</span>
              </button>

              {brands.map((brand) => {
                const isSelected = brandFilter === brand.name;
                return (
                  <button
                    key={brand.name}
                    type="button"
                    aria-pressed={isSelected}
                    className={
                      isSelected ? styles.marqueChipActive : styles.marqueChip
                    }
                    onClick={() => {
                      setBrandFilter(isSelected ? '' : brand.name);
                      setVisibleCount(BATCH_SIZE);
                    }}
                  >
                    <VehicleBrandLogo
                      brandName={brand.name}
                      logoUrl={brand.logoUrl}
                      size={18}
                    />
                    <span>{brand.name}</span>
                    <span className={styles.marqueCount}>{brand.count}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* ================================================= */}
      {/* CATALOGUE PRINCIPAL                               */}
      {/* ================================================= */}
      <section className={styles.catalogue}>
        <div className={styles.container}>
          {/* MA SÉLECTION (clients connectés) */}
          {isCustomer && (
            <section className={styles.savedSection} aria-label="Saved vehicles">
              <div className={styles.savedHeading}>
                <div>
                  <span className={styles.eyebrow}>MY SELECTION</span>
                  <h2>Your saved cars</h2>
                </div>

                <p>
                  {savedVehicles.length === 0
                    ? 'Tap ♡ Save on any vehicle to curate your shortlist here.'
                    : `${savedVehicles.length} saved`}
                </p>
              </div>

              {savedVehicles.length > 0 && (
                <div className={styles.savedGrid}>
                  {savedVehicles.map((vehicle) => (
                    <article key={vehicle.id} className={styles.savedCard}>
                      <div className={styles.savedMedia}>
                        <VehicleThumbnail
                          imageUrl={vehicle.imageUrl}
                          brandName={vehicle.brandName}
                          modelName={vehicle.modelName}
                          variant="card"
                          fillContainer
                        />
                      </div>

                      <div className={styles.savedBody}>
                        <span className={styles.savedBrandRow}>
                          <VehicleBrandLogo
                            brandName={vehicle.brandName}
                            brandLogoUrl={vehicle.brandLogoUrl}
                            size={16}
                          />
                          <span>{vehicle.brandName}</span>
                        </span>

                        <h3>{vehicle.modelName}</h3>

                        <strong>
                          <Price value={vehicle.dailyPrice} />
                        </strong>

                        <div className={styles.savedActions}>
                          <Link
                            href={`/vehicles/${encodeURIComponent(vehicle.id)}${dateQuerySuffix}`}
                          >
                            View
                          </Link>

                          <button
                            type="button"
                            onClick={() => toggleCompare(vehicle.id)}
                          >
                            {comparedIds.includes(vehicle.id)
                              ? 'Comparing'
                              : 'Compare'}
                          </button>

                          <button
                            type="button"
                            onClick={() => void toggleFavorite(vehicle.id)}
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* CONSOLE DE RECHERCHE, DISPONIBILITÉ & FILTRES */}
          {!loading && !error && vehicles.length > 0 && (
            <div className={styles.commandConsole}>
              {/* Ligne 1 : Recherche, Dates de disponibilité en direct, Tri */}
              <div className={styles.commandTopRow}>
                <div className={styles.searchWrap}>
                  <Search
                    size={16}
                    className={styles.searchIcon}
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    className={styles.searchInput}
                    placeholder="Search model, marque, engine, or style…"
                    aria-label="Search vehicles"
                    value={searchQuery}
                    onChange={(event) => {
                      setSearchQuery(event.target.value);
                      setVisibleCount(BATCH_SIZE);
                    }}
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      className={styles.searchClearBtn}
                      aria-label="Clear search"
                      onClick={() => {
                        setSearchQuery('');
                        setVisibleCount(BATCH_SIZE);
                      }}
                    >
                      <X size={14} aria-hidden="true" />
                    </button>
                  )}
                </div>

                <form
                  className={styles.availabilityForm}
                  onSubmit={handleAvailabilitySubmit}
                  aria-label="Check live vehicle availability for dates"
                >
                  <div className={styles.dateFieldGroup}>
                    <label htmlFor="fleet-pickup-date">Pick-up</label>
                    <input
                      id="fleet-pickup-date"
                      type="date"
                      min={todayIso || undefined}
                      value={pickupDate}
                      onChange={(event) => {
                        const next = event.target.value;
                        setPickupDate(next);
                        setAvailabilityError('');
                        if (returnDate && next >= returnDate) {
                          setReturnDate('');
                        }
                      }}
                    />
                  </div>

                  <div className={styles.dateFieldGroup}>
                    <label htmlFor="fleet-return-date">Return</label>
                    <input
                      id="fleet-return-date"
                      type="date"
                      min={pickupDate || todayIso || undefined}
                      value={returnDate}
                      onChange={(event) => {
                        setReturnDate(event.target.value);
                        setAvailabilityError('');
                      }}
                    />
                  </div>

                  <button
                    type="submit"
                    className={styles.availabilityBtn}
                    disabled={availabilityLoading || !pickupDate || !returnDate}
                  >
                    {availabilityLoading ? 'Checking…' : 'Check dates'}
                  </button>

                  {appliedDates && (
                    <button
                      type="button"
                      className={styles.availabilityClearBtn}
                      aria-label="Clear date availability filter"
                      onClick={clearDateFilter}
                    >
                      <X size={14} aria-hidden="true" />
                    </button>
                  )}
                </form>

                <div className={styles.sortSlot}>
                  <AdminSelect
                    ariaLabel="Sort vehicles"
                    triggerSize="toolbar"
                    value={sortBy}
                    onChange={(next) => {
                      setSortBy(next as SortKey);
                      setVisibleCount(BATCH_SIZE);
                    }}
                    options={SORT_OPTIONS}
                  />
                </div>
              </div>

              {availabilityError && (
                <p className={styles.availabilityError} role="alert">
                  {availabilityError}
                </p>
              )}

              {appliedDates && availableVehicleIds && (
                <div className={styles.availabilityStatus} role="status">
                  <CalendarCheck size={16} aria-hidden="true" />
                  <span>
                    Live availability confirmed for{' '}
                    <strong>
                      {formatShortDate(appliedDates.from)} –{' '}
                      {formatShortDate(appliedDates.to)}
                    </strong>{' '}
                    · {availableVehicleIds.size}{' '}
                    {availableVehicleIds.size === 1 ? 'vehicle' : 'vehicles'}{' '}
                    open in Budapest
                  </span>
                </div>
              )}

              <div className={styles.consoleDivider} />

              {/* Ligne 2 : Catégories + Filtres techniques */}
              <div className={styles.commandBottomRow}>
                <div className={styles.categorySection}>
                  <span className={styles.filterLabel}>Driving style</span>
                  <div className={styles.pills}>
                    <button
                      type="button"
                      className={
                        categoryFilter === '' ? styles.pillActive : styles.pill
                      }
                      onClick={() => {
                        setCategoryFilter('');
                        setVisibleCount(BATCH_SIZE);
                      }}
                    >
                      <span>All</span>
                      <span className={styles.pillCount}>{vehicles.length}</span>
                    </button>

                    {categories.map((category) => {
                      const active = categoryFilter === category.name;
                      return (
                        <button
                          key={category.name}
                          type="button"
                          className={active ? styles.pillActive : styles.pill}
                          onClick={() => {
                            setCategoryFilter(active ? '' : category.name);
                            setVisibleCount(BATCH_SIZE);
                          }}
                        >
                          <span>{category.name}</span>
                          <span className={styles.pillCount}>
                            {category.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className={styles.secondaryFilterRow}>
                  <div className={styles.selectField}>
                    <span className={styles.filterLabel}>Marque</span>
                    <AdminSelect
                      ariaLabel="Filter by marque"
                      triggerSize="toolbar"
                      value={brandFilter}
                      onChange={(next) => {
                        setBrandFilter(next);
                        setVisibleCount(BATCH_SIZE);
                      }}
                      options={[
                        { value: '', label: 'All marques' },
                        ...brands.map((brand) => ({
                          value: brand.name,
                          label: `${brand.name} (${brand.count})`,
                          brandName: brand.name,
                          brandLogoUrl: brand.logoUrl,
                        })),
                      ]}
                    />
                  </div>

                  <div className={styles.selectField}>
                    <span className={styles.filterLabel}>Powertrain</span>
                    <AdminSelect
                      ariaLabel="Filter by fuel type"
                      triggerSize="toolbar"
                      value={fuelFilter}
                      onChange={(next) => {
                        setFuelFilter(next);
                        setVisibleCount(BATCH_SIZE);
                      }}
                      options={[
                        { value: '', label: 'All fuels' },
                        ...fuelTypes.map((fuel) => ({
                          value: fuel,
                          label: formatFuelOption(fuel),
                        })),
                      ]}
                    />
                  </div>

                  <div className={styles.selectField}>
                    <span className={styles.filterLabel}>Seating</span>
                    <AdminSelect
                      ariaLabel="Filter by seating capacity"
                      triggerSize="toolbar"
                      value={seatsFilter}
                      onChange={(next) => {
                        setSeatsFilter(next as SeatsFilter);
                        setVisibleCount(BATCH_SIZE);
                      }}
                      options={SEATS_OPTIONS}
                    />
                  </div>

                  <div className={styles.toggleField}>
                    <span className={styles.filterLabel}>Allocation</span>
                    <button
                      type="button"
                      aria-pressed={editionOnly}
                      className={
                        editionOnly
                          ? styles.editionToggleActive
                          : styles.editionToggle
                      }
                      onClick={() => {
                        setEditionOnly((prev) => !prev);
                        setVisibleCount(BATCH_SIZE);
                      }}
                    >
                      <Sparkles size={14} aria-hidden="true" />
                      <span>
                        Limited ({fleetSummary.limitedCount})
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* BARRE DE RÉSULTATS & CHIPS ACTIFS */}
          <div className={styles.resultsBar}>
            <div className={styles.resultsHeading}>
              <h2>The fleet, curated</h2>
              <p className={styles.resultsCount}>
                {loading
                  ? 'Loading collection…'
                  : `Showing ${displayedVehicles.length} of ${filteredVehicles.length} ${
                      filteredVehicles.length === 1 ? 'vehicle' : 'vehicles'
                    }`}
              </p>
            </div>

            <div className={styles.resultsActions}>
              {comparedVehicles.length > 0 && (
                <button
                  type="button"
                  className={styles.openComparePill}
                  onClick={() => setCompareModalOpen(true)}
                >
                  <ChartNoAxesColumn size={15} aria-hidden="true" />
                  <span>Compare ({comparedVehicles.length}/3)</span>
                </button>
              )}

              {hasActiveFilters && (
                <button
                  type="button"
                  className={styles.clearButton}
                  onClick={clearAllFilters}
                >
                  <RotateCcw size={13} aria-hidden="true" />
                  <span>Reset all</span>
                </button>
              )}
            </div>
          </div>

          {hasActiveFilters && (
            <div className={styles.activeChipsRow} aria-label="Active filters">
              {searchQuery.trim() && (
                <button
                  type="button"
                  className={styles.activeChip}
                  onClick={() => setSearchQuery('')}
                >
                  <span>Search: “{searchQuery.trim()}”</span>
                  <X size={12} aria-hidden="true" />
                </button>
              )}
              {categoryFilter && (
                <button
                  type="button"
                  className={styles.activeChip}
                  onClick={() => setCategoryFilter('')}
                >
                  <span>Style: {categoryFilter}</span>
                  <X size={12} aria-hidden="true" />
                </button>
              )}
              {brandFilter && (
                <button
                  type="button"
                  className={styles.activeChip}
                  onClick={() => setBrandFilter('')}
                >
                  <span>Marque: {brandFilter}</span>
                  <X size={12} aria-hidden="true" />
                </button>
              )}
              {fuelFilter && (
                <button
                  type="button"
                  className={styles.activeChip}
                  onClick={() => setFuelFilter('')}
                >
                  <span>Fuel: {formatFuelOption(fuelFilter)}</span>
                  <X size={12} aria-hidden="true" />
                </button>
              )}
              {seatsFilter && (
                <button
                  type="button"
                  className={styles.activeChip}
                  onClick={() => setSeatsFilter('')}
                >
                  <span>
                    Seats:{' '}
                    {seatsFilter === '2' ? '2 seats' : `${seatsFilter}+ seats`}
                  </span>
                  <X size={12} aria-hidden="true" />
                </button>
              )}
              {editionOnly && (
                <button
                  type="button"
                  className={styles.activeChip}
                  onClick={() => setEditionOnly(false)}
                >
                  <span>Limited editions only</span>
                  <X size={12} aria-hidden="true" />
                </button>
              )}
              {appliedDates && (
                <button
                  type="button"
                  className={styles.activeChip}
                  onClick={clearDateFilter}
                >
                  <span>
                    Dates: {formatShortDate(appliedDates.from)} –{' '}
                    {formatShortDate(appliedDates.to)}
                  </span>
                  <X size={12} aria-hidden="true" />
                </button>
              )}
            </div>
          )}

          {premiumError && (
            <p className={styles.premiumError} role="alert">
              {premiumError}
            </p>
          )}

          {/* SQUELETTES DE CHARGEMENT */}
          {loading && (
            <div className={cardStyles.vehicleGrid} aria-busy="true">
              {Array.from({ length: 6 }).map((_, index) => (
                <div key={index} className={styles.skeletonCard}>
                  <AppSkeleton height="240px" />
                  <div className={styles.skeletonBody}>
                    <AppSkeleton height="14px" width="38%" />
                    <AppSkeleton height="26px" width="76%" />
                    <AppSkeleton height="84px" />
                    <AppSkeleton height="44px" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* ERREUR */}
          {!loading && error && (
            <div className={styles.messageBox} role="alert">
              <h3>Catalogue unavailable</h3>
              <p>{error}</p>
              <button
                type="button"
                className={styles.retryButton}
                onClick={() => setRetryCount((previous) => previous + 1)}
              >
                Try again
              </button>
            </div>
          )}

          {/* CATALOGUE VIDE */}
          {!loading && !error && vehicles.length === 0 && (
            <div className={styles.messageBox}>
              <h3>The collection is being curated</h3>
              <p>New luxury vehicles will appear here soon.</p>
            </div>
          )}

          {/* AUCUN RÉSULTAT */}
          {!loading &&
            !error &&
            vehicles.length > 0 &&
            filteredVehicles.length === 0 && (
              <div className={styles.messageBox}>
                <h3>No vehicles match your selection</h3>
                <p>
                  Try broadening your driving style, search keywords, or rental
                  dates to explore the wider Budapest fleet.
                </p>
                <button
                  type="button"
                  className={styles.retryButton}
                  onClick={clearAllFilters}
                >
                  Reset all filters
                </button>
              </div>
            )}

          {/* GRILLE DES VÉHICULES */}
          {!loading && !error && displayedVehicles.length > 0 && (
            <>
              <div className={cardStyles.vehicleGrid}>
                {displayedVehicles.map((vehicle, index) => {
                  const detailHref = `/vehicles/${encodeURIComponent(vehicle.id)}${dateQuerySuffix}`;
                  const reserveHref = isAdminUser
                    ? detailHref
                    : appliedDates
                      ? `/vehicles/${encodeURIComponent(vehicle.id)}/reserve${dateQuerySuffix}`
                      : detailHref;

                  return (
                    <VehicleCard
                      key={vehicle.id}
                      vehicle={vehicle}
                      index={index}
                      detailHref={detailHref}
                      availableLabel={
                        appliedDates ? 'Available for dates' : undefined
                      }
                      onQuickView={() => setQuickViewId(vehicle.id)}
                      premiumActions={{
                        compared: comparedIds.includes(vehicle.id),
                        favorite: favoriteIds.includes(vehicle.id),
                        canFavorite: isCustomer,
                        onCompare: () => toggleCompare(vehicle.id),
                        onFavorite: () => void toggleFavorite(vehicle.id),
                      }}
                      cta={{
                        label: isAdminUser
                          ? 'View vehicle details →'
                          : appliedDates
                            ? 'Reserve selected dates →'
                            : 'Discover & reserve →',
                        href: reserveHref,
                      }}
                    />
                  );
                })}
              </div>

              {/* PAGINATION PROGRESSIVE */}
              {filteredVehicles.length > BATCH_SIZE && (
                <div className={styles.paginationFooter}>
                  <p className={styles.paginationSummary}>
                    Viewing <strong>{displayedVehicles.length}</strong> of{' '}
                    <strong>{filteredVehicles.length}</strong> curated vehicles
                  </p>

                  <div
                    className={styles.paginationTrack}
                    aria-hidden="true"
                  >
                    <div
                      className={styles.paginationFill}
                      style={{ width: `${progressRatio}%` }}
                    />
                  </div>

                  <div className={styles.paginationActions}>
                    {displayedVehicles.length < filteredVehicles.length ? (
                      <>
                        <button
                          type="button"
                          className={styles.loadMoreBtn}
                          onClick={() =>
                            setVisibleCount((prev) =>
                              Math.min(
                                filteredVehicles.length,
                                prev + BATCH_SIZE,
                              ),
                            )
                          }
                        >
                          Show{' '}
                          {Math.min(
                            BATCH_SIZE,
                            filteredVehicles.length - displayedVehicles.length,
                          )}{' '}
                          more
                        </button>
                        <button
                          type="button"
                          className={styles.showAllBtn}
                          onClick={() =>
                            setVisibleCount(filteredVehicles.length)
                          }
                        >
                          View all {filteredVehicles.length}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className={styles.showAllBtn}
                        onClick={() => {
                          setVisibleCount(BATCH_SIZE);
                          window.scrollTo({ top: 320, behavior: 'smooth' });
                        }}
                      >
                        Collapse to {BATCH_SIZE}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </section>

      {/* DOCK FLOTTANT DE COMPARAISON */}
      {comparedVehicles.length > 0 && (
        <aside
          className={styles.compareDock}
          aria-label="Selected vehicles for comparison"
        >
          <div className={styles.compareDockItems}>
            {comparedVehicles.map((vehicle) => (
              <div key={vehicle.id} className={styles.compareDockChip}>
                <div className={styles.compareDockThumb}>
                  <VehicleThumbnail
                    imageUrl={vehicle.imageUrl}
                    brandName={vehicle.brandName}
                    modelName={vehicle.modelName}
                    variant="compact"
                    size="sm"
                    showUnavailableText={false}
                    fillContainer
                  />
                </div>
                <div className={styles.compareDockText}>
                  <small>{vehicle.brandName}</small>
                  <strong>{vehicle.modelName}</strong>
                </div>
                <button
                  type="button"
                  className={styles.compareDockRemove}
                  aria-label={`Remove ${vehicle.brandName} ${vehicle.modelName}`}
                  onClick={() => toggleCompare(vehicle.id)}
                >
                  <X size={13} aria-hidden="true" />
                </button>
              </div>
            ))}

            {comparedVehicles.length < 3 && (
              <span className={styles.compareDockHint}>
                {comparedVehicles.length === 1
                  ? 'Select 1–2 more to compare'
                  : '1 slot open'}
              </span>
            )}
          </div>

          <div className={styles.compareDockActions}>
            <button
              type="button"
              className={styles.compareDockClear}
              onClick={() => setComparedIds([])}
            >
              Clear
            </button>
            <button
              type="button"
              className={styles.compareDockLaunch}
              onClick={() => setCompareModalOpen(true)}
            >
              <ChartNoAxesColumn size={15} aria-hidden="true" />
              <span>Compare ({comparedVehicles.length})</span>
            </button>
          </div>
        </aside>
      )}

      {/* MODALE D'APERÇU RAPIDE */}
      <VehicleQuickViewModal
        vehicle={quickViewVehicle}
        onClose={() => setQuickViewId(null)}
        isCompared={
          quickViewVehicle ? comparedIds.includes(quickViewVehicle.id) : false
        }
        isFavorite={
          quickViewVehicle ? favoriteIds.includes(quickViewVehicle.id) : false
        }
        canFavorite={isCustomer}
        isAdminUser={isAdminUser}
        dateQuerySuffix={dateQuerySuffix}
        hasActiveDates={Boolean(appliedDates)}
        isAvailableForDates={
          quickViewVehicle && availableVehicleIds
            ? availableVehicleIds.has(quickViewVehicle.id)
            : false
        }
        onToggleCompare={toggleCompare}
        onToggleFavorite={(id) => void toggleFavorite(id)}
      />

      {/* STUDIO DE COMPARAISON CÔTE À CÔTE */}
      <VehicleCompareModal
        open={compareModalOpen}
        vehicles={comparedVehicles}
        isAdminUser={isAdminUser}
        dateQuerySuffix={dateQuerySuffix}
        onClose={() => setCompareModalOpen(false)}
        onRemoveVehicle={toggleCompare}
        onClearAll={() => setComparedIds([])}
      />
    </main>
  );
}
