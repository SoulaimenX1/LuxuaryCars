'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
    useCallback,
    useDeferredValue,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import { createPortal } from 'react-dom';
import {
    Camera,
    ChevronDown,
    Download,
    Edit3,
    ExternalLink,
    Eye,
    EyeOff,
    LayoutGrid,
    List,
    MoreHorizontal,
    Search,
    SlidersHorizontal,
    Wrench,
    X,
} from 'lucide-react';

import { AdminSelect } from '@/components/admin-controls';
import { useToast } from '@/components/toast';
import { AppPagination, AppSkeleton } from '@/components/ui';
import {
    downloadCsv,
    formatAdminNumber,
    formatCsvAmount,
    formatEnumLabel,
    paginateItems,
} from '@/lib/admin-utils';
import { formatAmount } from '@/lib/format';
import VehicleBrandLogo from '@/components/vehicles/VehicleBrandLogo';
import VehicleThumbnail from '@/components/vehicles/VehicleThumbnail';

const CatalogManageDrawer = dynamic(() => import('./CatalogManageDrawer'), {
    ssr: false,
});
import {
    getCatalogAvailabilityNote,
    imageCountOf,
    primaryImageOf,
    type Brand,
    type Category,
    type FleetVehicleOps,
    type Vehicle,
    type VehicleMaintenanceSummary,
} from './catalog-types';
import styles from './public-catalog.module.css';

type SortOption =
    | 'default'
    | 'name-asc'
    | 'price-asc'
    | 'price-desc'
    | 'status-published'
    | 'status-unpublished';

interface MenuState {
    vehicleId: string;
    top: number;
    left: number;
    triggerEl: HTMLButtonElement;
}

interface PublicCatalogViewProps {
    vehicles: Vehicle[];
    brandsById: Map<string, Brand>;
    categoriesById: Map<string, Category>;
    categories: Category[];
    loading: boolean;
    actionLoading: boolean;
    fleetOpsByVehicleId: Map<string, FleetVehicleOps>;
    manageVehicleId: string | null;
    maintenanceSummary: VehicleMaintenanceSummary | null;
    maintenanceLoading: boolean;
    maintenanceError?: string;
    onSelectManageVehicle: (vehicleId: string | null) => void;
    onSavePricing: (
        vehicle: Vehicle,
        dailyPrice: number,
        securityDeposit: number,
    ) => Promise<boolean>;
    onTogglePublish: (vehicle: Vehicle) => Promise<void>;
    onEditVehicle: (vehicle: Vehicle) => void;
    onOpenMediaStudio: (vehicle: Vehicle) => void;
}

interface CatalogVehiclePhotoProps {
    vehicle: Vehicle;
    brandName: string;
    imgClassName: string;
    brokenSrcs: Record<string, boolean>;
    onBrokenSrc: (src: string) => void;
    showPhotoCount?: boolean;
}

function CatalogVehiclePhoto({
    vehicle,
    brandName,
    showPhotoCount = false,
}: CatalogVehiclePhotoProps) {
    const primary = primaryImageOf(vehicle);
    const totalImages = imageCountOf(vehicle);

    return (
        <VehicleThumbnail
            imageUrl={primary?.storagePath ?? null}
            alt={primary?.altText ?? `${brandName} ${vehicle.model.name}`}
            variant="table"
            size="lg"
            showUnavailableText={false}
            overlay={
                showPhotoCount && totalImages > 1 ? (
                    <span className={styles.photoCountTag}>{totalImages}</span>
                ) : undefined
            }
        />
    );
}

export default function PublicCatalogView({
    vehicles,
    brandsById,
    categoriesById,
    categories,
    loading,
    actionLoading,
    fleetOpsByVehicleId,
    manageVehicleId,
    maintenanceSummary,
    maintenanceLoading,
    maintenanceError,
    onSelectManageVehicle,
    onSavePricing,
    onTogglePublish,
    onEditVehicle,
    onOpenMediaStudio,
}: PublicCatalogViewProps) {
    const toast = useToast();
    const [searchQuery, setSearchQuery] = useState<string>('');
    const deferredSearchQuery = useDeferredValue(searchQuery);
    const [brandFilter, setBrandFilter] = useState<string>('all');
    const [categoryFilter, setCategoryFilter] = useState<string>('all');
    const [visibilityFilter, setVisibilityFilter] = useState<'all' | 'published' | 'unpublished'>('all');
    const [sortBy, setSortBy] = useState<SortOption>('default');
    const [catalogPage, setCatalogPage] = useState<number>(1);
    const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
    const [mobileFiltersOpen, setMobileFiltersOpen] = useState<boolean>(false);
    const [brokenSrcs, setBrokenSrcs] = useState<Record<string, boolean>>({});
    const [menuState, setMenuState] = useState<MenuState | null>(null);

    const menuRef = useRef<HTMLDivElement | null>(null);

    const handleBrokenSrc = useCallback((src: string) => {
        setBrokenSrcs((prev) => (prev[src] ? prev : { ...prev, [src]: true }));
    }, []);

    // Verified KPI stats derived strictly from PostgreSQL fleet data
    const stats = useMemo(() => {
        const total = vehicles.length;
        const published = vehicles.filter((v) => v.status === 'active').length;
        const unpublished = total - published;
        const validRates = vehicles
            .map((v) => Number(v.dailyPrice))
            .filter((rate) => Number.isFinite(rate) && rate > 0);
        const avgRate = validRates.length
            ? Math.round(validRates.reduce((acc, rate) => acc + rate, 0) / validRates.length)
            : 0;
        const minRate = validRates.length ? Math.min(...validRates) : 0;
        const maxRate = validRates.length ? Math.max(...validRates) : 0;

        return {
            total,
            published,
            unpublished,
            ratesCount: validRates.length,
            avgRate,
            minRate,
            maxRate,
        };
    }, [vehicles]);

    const brandsList = useMemo(
        () =>
            Array.from(brandsById.values()).sort((a, b) =>
                a.name.localeCompare(b.name),
            ),
        [brandsById],
    );

    const filteredVehicles = useMemo(() => {
        const q = deferredSearchQuery.trim().toLowerCase();

        const matches = vehicles.filter((vehicle) => {
            const brand = brandsById.get(vehicle.model.brandId)?.name ?? '';
            const category = categoriesById.get(vehicle.model.categoryId)?.name ?? '';
            const searchMatches =
                !q ||
                brand.toLowerCase().includes(q) ||
                vehicle.model.name.toLowerCase().includes(q) ||
                vehicle.licensePlate.toLowerCase().includes(q) ||
                category.toLowerCase().includes(q) ||
                String(vehicle.manufactureYear).includes(q);

            const brandMatches =
                brandFilter === 'all' || vehicle.model.brandId === brandFilter;

            const categoryMatches =
                categoryFilter === 'all' || vehicle.model.categoryId === categoryFilter;

            const isPublished = vehicle.status === 'active';
            const visibilityMatches =
                visibilityFilter === 'all' ||
                (visibilityFilter === 'published' ? isPublished : !isPublished);

            return searchMatches && brandMatches && categoryMatches && visibilityMatches;
        });

        if (sortBy === 'default') {
            return matches;
        }

        const copy = [...matches];
        copy.sort((a, b) => {
            if (sortBy === 'price-asc') {
                return Number(a.dailyPrice) - Number(b.dailyPrice);
            }
            if (sortBy === 'price-desc') {
                return Number(b.dailyPrice) - Number(a.dailyPrice);
            }
            if (sortBy === 'status-published') {
                const aLive = a.status === 'active' ? 0 : 1;
                const bLive = b.status === 'active' ? 0 : 1;
                if (aLive !== bLive) return aLive - bLive;
            }
            if (sortBy === 'status-unpublished') {
                const aLive = a.status === 'active' ? 1 : 0;
                const bLive = b.status === 'active' ? 1 : 0;
                if (aLive !== bLive) return aLive - bLive;
            }
            const nameA = `${brandsById.get(a.model.brandId)?.name ?? ''} ${a.model.name}`.toLowerCase();
            const nameB = `${brandsById.get(b.model.brandId)?.name ?? ''} ${b.model.name}`.toLowerCase();
            return nameA.localeCompare(nameB);
        });

        return copy;
    }, [
        vehicles,
        deferredSearchQuery,
        brandFilter,
        categoryFilter,
        visibilityFilter,
        sortBy,
        brandsById,
        categoriesById,
    ]);

    const pagedCatalog = useMemo(
        () => paginateItems(filteredVehicles, catalogPage, 20),
        [filteredVehicles, catalogPage],
    );

    const hasActiveFilters =
        searchQuery.trim() !== '' ||
        brandFilter !== 'all' ||
        categoryFilter !== 'all' ||
        visibilityFilter !== 'all' ||
        sortBy !== 'default';

    const activeFilterDropdownCount =
        (brandFilter !== 'all' ? 1 : 0) +
        (categoryFilter !== 'all' ? 1 : 0) +
        (visibilityFilter !== 'all' ? 1 : 0) +
        (sortBy !== 'default' ? 1 : 0);

    const resetFilters = useCallback(() => {
        setSearchQuery('');
        setBrandFilter('all');
        setCategoryFilter('all');
        setVisibilityFilter('all');
        setSortBy('default');
        setCatalogPage(1);
    }, []);

    function handleExportCatalogCsv() {
        const ok = downloadCsv(
            `luxecars-public-catalog-${new Date().toISOString().slice(0, 10)}.csv`,
            [
                'Brand',
                'Model',
                'Category',
                'Year',
                'Plate',
                'VIN',
                'Transmission',
                'Fuel Type',
                'Seats',
                'Listing Status',
                'Operational State',
                'Daily Rate (EUR)',
                'Security Deposit (EUR)',
                'Photos Count',
            ],
            filteredVehicles.map((v) => {
                const ops = fleetOpsByVehicleId.get(v.id);
                const opState = ops?.hasActiveRental
                    ? 'On Active Rental'
                    : ops?.hasActiveManualMaintenance
                        ? 'Maintenance Block'
                        : 'Available';
                return [
                    brandsById.get(v.model.brandId)?.name ?? '',
                    v.model.name,
                    categoriesById.get(v.model.categoryId)?.name ?? '',
                    v.manufactureYear,
                    v.licensePlate,
                    v.vin,
                    formatEnumLabel(v.transmission),
                    formatEnumLabel(v.fuelType),
                    v.seats,
                    v.status === 'active' ? 'Published' : `Unpublished (${formatEnumLabel(v.status)})`,
                    opState,
                    formatCsvAmount(v.dailyPrice),
                    formatCsvAmount(v.securityDeposit),
                    imageCountOf(v),
                ];
            }),
        );
        if (ok) {
            toast.success(`Exported ${filteredVehicles.length} catalogue vehicle(s).`, 'Export Complete');
        } else {
            toast.info('No matching catalogue vehicles to export.', 'Nothing to Export');
        }
    }

    const closeMenu = useCallback((restoreFocus = false) => {
        setMenuState((prev) => {
            if (restoreFocus && prev?.triggerEl) {
                window.requestAnimationFrame(() => prev.triggerEl.focus());
            }
            return null;
        });
    }, []);

    const toggleContextMenu = useCallback(
        (vehicleId: string, triggerEl: HTMLButtonElement) => {
            setMenuState((prev) => {
                if (prev?.vehicleId === vehicleId) {
                    return null;
                }

                const rect = triggerEl.getBoundingClientRect();
                const menuWidth = 232;
                const estimatedHeight = 164;
                const edgeGap = 12;

                const spaceBelow = window.innerHeight - rect.bottom - edgeGap;
                const openAbove = spaceBelow < estimatedHeight && rect.top > estimatedHeight;
                const top = openAbove
                    ? Math.max(edgeGap, rect.top - estimatedHeight - 6)
                    : Math.min(window.innerHeight - estimatedHeight - edgeGap, rect.bottom + 6);

                const left = Math.max(
                    edgeGap,
                    Math.min(window.innerWidth - menuWidth - edgeGap, rect.right - menuWidth),
                );

                return { vehicleId, top, left, triggerEl };
            });
        },
        [],
    );

    useEffect(() => {
        if (!menuState) return;

        const firstItem = menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]');
        firstItem?.focus({ preventScroll: true });

        function handlePointerDown(event: PointerEvent) {
            const target = event.target as Node | null;
            if (!target) return;
            if (menuRef.current?.contains(target)) return;
            if (menuState?.triggerEl.contains(target)) return;
            closeMenu(false);
        }

        function handleKeyDown(event: KeyboardEvent) {
            if (event.key === 'Escape') {
                event.preventDefault();
                closeMenu(true);
                return;
            }

            const items = Array.from(
                menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [],
            );
            if (items.length === 0) return;

            const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement);
            if (event.key === 'ArrowDown') {
                event.preventDefault();
                items[(currentIndex + 1) % items.length]?.focus();
            } else if (event.key === 'ArrowUp') {
                event.preventDefault();
                items[(currentIndex - 1 + items.length) % items.length]?.focus();
            } else if (event.key === 'Home') {
                event.preventDefault();
                items[0]?.focus();
            } else if (event.key === 'End') {
                event.preventDefault();
                items[items.length - 1]?.focus();
            }
        }

        function handleViewportChange() {
            closeMenu(false);
        }

        window.addEventListener('pointerdown', handlePointerDown);
        window.addEventListener('keydown', handleKeyDown);
        window.addEventListener('resize', handleViewportChange);
        window.addEventListener('scroll', handleViewportChange, true);

        return () => {
            window.removeEventListener('pointerdown', handlePointerDown);
            window.removeEventListener('keydown', handleKeyDown);
            window.removeEventListener('resize', handleViewportChange);
            window.removeEventListener('scroll', handleViewportChange, true);
        };
    }, [menuState, closeMenu]);

    const menuVehicle = useMemo(
        () =>
            menuState ? vehicles.find((item) => item.id === menuState.vehicleId) ?? null : null,
        [menuState, vehicles],
    );

    const manageVehicle = useMemo(
        () =>
            manageVehicleId ? vehicles.find((item) => item.id === manageVehicleId) ?? null : null,
        [manageVehicleId, vehicles],
    );

    function renderAvailabilityLine(vehicle: Vehicle) {
        const ops = fleetOpsByVehicleId.get(vehicle.id);
        const avail = getCatalogAvailabilityNote(vehicle, ops);

        if (avail.tone === 'rental') {
            return (
                <Link
                    href={avail.calendarHref ?? '/admin/availability'}
                    className={`${styles.availLink} ${styles.availNoteRental}`}
                >
                    {avail.shortLabel}
                </Link>
            );
        }
        if (avail.tone === 'maintenance') {
            return <span className={styles.availNoteMaint}>{avail.shortLabel}</span>;
        }
        if (avail.tone === 'calendar' && avail.calendarHref) {
            return (
                <Link href={avail.calendarHref} className={styles.availLink}>
                    {avail.shortLabel}
                </Link>
            );
        }
        return <span className={styles.availNote}>{avail.shortLabel}</span>;
    }

    return (
        <div className={styles.catalogRoot}>
            {/* A. COMPACT PAGE HEADER */}
            <div className={styles.headerBar}>
                <div className={styles.headerTitleGroup}>
                    <h2 className={styles.headerTitle}>
                        Public <em>Catalogue</em>
                    </h2>
                </div>

                <div className={styles.headerMetaActions}>
                    <span className={styles.headerCountTag}>
                        {filteredVehicles.length} / {stats.total}
                    </span>
                    <button
                        type="button"
                        className={styles.catalogExportBtn}
                        onClick={handleExportCatalogCsv}
                        disabled={loading || filteredVehicles.length === 0}
                    >
                        <Download size={14} />
                        Export CSV
                    </button>
                    <Link
                        href="/vehicles"
                        target="_blank"
                        rel="noopener noreferrer"
                        className={styles.showroomLink}
                    >
                        <ExternalLink size={14} />
                        Public Showroom ↗
                    </Link>
                </div>
            </div>

            {/* B. COMPACT KPI STRIP */}
            <div className={styles.kpiStrip} aria-label="Catalogue summary indicators">
                <button
                    type="button"
                    className={`${styles.kpiCard} ${visibilityFilter === 'all' ? styles.kpiCardActive : ''}`}
                    onClick={() => {
                        setVisibilityFilter('all');
                        setCatalogPage(1);
                    }}
                >
                    <div className={styles.kpiLabelRow}>
                        <span className={styles.kpiLabel}>Total Fleet</span>
                        <span className={styles.kpiDotNeutral} aria-hidden="true" />
                    </div>
                    <strong className={styles.kpiValue}>{stats.total}</strong>
                </button>

                <button
                    type="button"
                    className={`${styles.kpiCard} ${visibilityFilter === 'published' ? styles.kpiCardActive : ''}`}
                    onClick={() => {
                        setVisibilityFilter('published');
                        setCatalogPage(1);
                    }}
                >
                    <div className={styles.kpiLabelRow}>
                        <span className={styles.kpiLabel}>Published Vehicles</span>
                        <span className={styles.kpiDotPublished} aria-hidden="true" />
                    </div>
                    <strong className={`${styles.kpiValue} ${styles.kpiValuePublished}`}>
                        {stats.published}
                    </strong>
                </button>

                <button
                    type="button"
                    className={`${styles.kpiCard} ${visibilityFilter === 'unpublished' ? styles.kpiCardActive : ''}`}
                    onClick={() => {
                        setVisibilityFilter('unpublished');
                        setCatalogPage(1);
                    }}
                >
                    <div className={styles.kpiLabelRow}>
                        <span className={styles.kpiLabel}>Unpublished Vehicles</span>
                        <span className={styles.kpiDotUnpublished} aria-hidden="true" />
                    </div>
                    <strong className={styles.kpiValue}>{stats.unpublished}</strong>
                </button>

                <div className={styles.kpiCard}>
                    <div className={styles.kpiLabelRow}>
                        <span className={styles.kpiLabel}>Average Daily Rate</span>
                        <span className={styles.kpiDotGold} aria-hidden="true" />
                    </div>
                    <strong className={`${styles.kpiValue} ${styles.kpiValueGold}`}>
                        {stats.ratesCount > 0 ? `€${formatAdminNumber(stats.avgRate)}` : '—'}
                    </strong>
                    <span className={styles.kpiMeta}>
                        {stats.ratesCount > 0
                            ? `Range: €${formatAdminNumber(stats.minRate)} – €${formatAdminNumber(stats.maxRate)} /day`
                            : 'No daily rates recorded'}
                    </span>
                </div>
            </div>

            {/* C. UNIFIED SEARCH & FILTER TOOLBAR */}
            <div className={styles.toolbar} role="region" aria-label="Catalogue search and filters">
                <div className={styles.searchWrap}>
                    <Search size={16} className={styles.searchIcon} aria-hidden="true" />
                    <input
                        id="catalog-search-input"
                        type="search"
                        className={styles.searchInput}
                        placeholder="Search brand, model, plate or category..."
                        aria-label="Search public catalogue"
                        value={searchQuery}
                        onChange={(e) => {
                            setSearchQuery(e.target.value);
                            setCatalogPage(1);
                        }}
                    />
                    {searchQuery && (
                        <button
                            type="button"
                            className={styles.searchClearBtn}
                            onClick={() => {
                                setSearchQuery('');
                                setCatalogPage(1);
                            }}
                            aria-label="Clear search query"
                        >
                            <X size={14} />
                        </button>
                    )}
                </div>

                <button
                    type="button"
                    className={styles.mobileFiltersToggle}
                    aria-expanded={mobileFiltersOpen}
                    aria-controls="catalog-filters-panel"
                    onClick={() => setMobileFiltersOpen((prev) => !prev)}
                >
                    <span className={styles.mobileFiltersLabel}>
                        <SlidersHorizontal size={15} aria-hidden="true" />
                        <span>Filters</span>
                        {activeFilterDropdownCount > 0 && (
                            <span className={styles.mobileFiltersBadge}>
                                {activeFilterDropdownCount}
                            </span>
                        )}
                    </span>
                    <ChevronDown
                        size={16}
                        aria-hidden="true"
                        className={`${styles.mobileFiltersChevron} ${
                            mobileFiltersOpen ? styles.mobileFiltersChevronOpen : ''
                        }`}
                    />
                </button>

                <div
                    id="catalog-filters-panel"
                    className={`${styles.toolbarFilters} ${
                        mobileFiltersOpen ? styles.toolbarFiltersOpen : ''
                    }`}
                >
                    <div className={styles.filterSelectSlot}>
                        <AdminSelect
                            id="catalog-brand-filter"
                            className={styles.filterControl}
                            triggerSize="toolbar"
                            ariaLabel="Filter catalogue by brand"
                            value={brandFilter}
                            onChange={(val) => {
                                setBrandFilter(val);
                                setCatalogPage(1);
                            }}
                            options={[
                                { value: 'all', label: `All Brands (${brandsList.length})` },
                                ...brandsList.map((brand) => ({
                                    value: brand.id,
                                    label: brand.name,
                                    brandLogoUrl: brand.logoUrl ?? null,
                                    brandName: brand.name,
                                })),
                            ]}
                        />
                    </div>

                    <div className={styles.filterSelectSlot}>
                        <AdminSelect
                            id="catalog-category-filter"
                            className={styles.filterControl}
                            triggerSize="toolbar"
                            ariaLabel="Filter catalogue by category"
                            value={categoryFilter}
                            onChange={(val) => {
                                setCategoryFilter(val);
                                setCatalogPage(1);
                            }}
                            options={[
                                { value: 'all', label: `All Categories (${categories.length})` },
                                ...categories.map((cat) => ({ value: cat.id, label: cat.name })),
                            ]}
                        />
                    </div>

                    <div className={styles.filterSelectSlot}>
                        <AdminSelect
                            id="catalog-visibility-filter"
                            className={styles.filterControl}
                            triggerSize="toolbar"
                            ariaLabel="Filter catalogue by publication status"
                            value={visibilityFilter}
                            onChange={(val) => {
                                setVisibilityFilter(val as 'all' | 'published' | 'unpublished');
                                setCatalogPage(1);
                            }}
                            options={[
                                { value: 'all', label: `All Visibility (${stats.total})` },
                                { value: 'published', label: `Published (${stats.published})` },
                                { value: 'unpublished', label: `Unpublished (${stats.unpublished})` },
                            ]}
                        />
                    </div>

                    <div className={styles.filterSelectSlot}>
                        <AdminSelect
                            id="catalog-sort-select"
                            className={styles.filterControl}
                            triggerSize="toolbar"
                            ariaLabel="Sort catalogue"
                            value={sortBy}
                            onChange={(val) => {
                                setSortBy(val as SortOption);
                                setCatalogPage(1);
                            }}
                            options={[
                                { value: 'default', label: 'Sort: Default' },
                                { value: 'name-asc', label: 'Name: A → Z' },
                                { value: 'price-desc', label: 'Price: High → Low' },
                                { value: 'price-asc', label: 'Price: Low → High' },
                                { value: 'status-published', label: 'Published First' },
                                { value: 'status-unpublished', label: 'Unpublished First' },
                            ]}
                        />
                    </div>

                    <div className={styles.viewSwitch} role="group" aria-label="Catalogue layout mode">
                        <button
                            type="button"
                            className={`${styles.viewBtn} ${
                                viewMode === 'table' ? styles.viewBtnActive : ''
                            }`}
                            aria-pressed={viewMode === 'table'}
                            onClick={() => setViewMode('table')}
                        >
                            <List size={14} />
                            Table
                        </button>
                        <button
                            type="button"
                            className={`${styles.viewBtn} ${
                                viewMode === 'cards' ? styles.viewBtnActive : ''
                            }`}
                            aria-pressed={viewMode === 'cards'}
                            onClick={() => setViewMode('cards')}
                        >
                            <LayoutGrid size={14} />
                            Cards
                        </button>
                    </div>
                </div>
            </div>

            {hasActiveFilters && (
                <div className={styles.filterStatusRow}>
                    <span>
                        Filtered results: <strong>{filteredVehicles.length}</strong> of{' '}
                        {stats.total} vehicles
                    </span>
                    <button
                        type="button"
                        className={styles.resetBtn}
                        onClick={resetFilters}
                    >
                        <X size={13} />
                        Reset filters
                    </button>
                </div>
            )}

            {/* D. VEHICLE CATALOGUE (TABLE DEFAULT OR CARDS) */}
            {loading ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }} aria-label="Loading catalogue">
                    <AppSkeleton height="70px" />
                    <AppSkeleton height="70px" />
                    <AppSkeleton height="70px" />
                </div>
            ) : filteredVehicles.length === 0 ? (
                <div className={styles.emptyState}>
                    <p className={styles.emptyTitle}>No vehicles</p>
                    <p className={styles.emptyDesc}>
                        Clear filters.
                    </p>
                    {hasActiveFilters && (
                        <button
                            type="button"
                            className={styles.btnPreview}
                            onClick={resetFilters}
                        >
                            Clear All Filters
                        </button>
                    )}
                </div>
            ) : viewMode === 'table' ? (
                <div className={styles.tableShell}>
                    <table className={styles.catalogTable}>
                        <thead>
                            <tr>
                                <th scope="col">Vehicle</th>
                                <th scope="col">Pricing</th>
                                <th scope="col">Public Visibility</th>
                                <th scope="col" className={styles.thActions}>
                                    Actions
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {pagedCatalog.items.map((vehicle) => {
                                const brandRec = brandsById.get(vehicle.model.brandId);
                                const brand = brandRec?.name ?? 'Luxury';
                                const brandLogoUrl = brandRec?.logoUrl ?? null;
                                const category =
                                    categoriesById.get(vehicle.model.categoryId)?.name ?? 'Supercar';
                                const isPublished = vehicle.status === 'active';
                                const photoCount = imageCountOf(vehicle);
                                const menuOpen = menuState?.vehicleId === vehicle.id;

                                return (
                                    <tr key={vehicle.id} className={styles.row}>
                                        <td>
                                            <div className={styles.vehicleCell}>
                                                <button
                                                    type="button"
                                                    className={styles.thumbButton}
                                                    onClick={() => onSelectManageVehicle(vehicle.id)}
                                                    aria-label={`Manage ${brand} ${vehicle.model.name}`}
                                                >
                                                    <CatalogVehiclePhoto
                                                        vehicle={vehicle}
                                                        brandName={brand}
                                                        imgClassName={styles.thumbImg}
                                                        brokenSrcs={brokenSrcs}
                                                        onBrokenSrc={handleBrokenSrc}
                                                        showPhotoCount
                                                    />
                                                </button>

                                                <div className={styles.vehicleInfo}>
                                                    <button
                                                        type="button"
                                                        className={styles.vehicleTitleBtn}
                                                        onClick={() =>
                                                            onSelectManageVehicle(vehicle.id)
                                                        }
                                                        style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}
                                                    >
                                                        <VehicleBrandLogo brandName={brand} logoUrl={brandLogoUrl} size="sm" labelMode="badge-only" />
                                                        <span>{brand} {vehicle.model.name}</span>
                                                    </button>

                                                    <span className={styles.vehicleMeta}>
                                                        {vehicle.manufactureYear} · {category}
                                                    </span>

                                                    <div className={styles.plateRow}>
                                                        <span className={styles.plateBadge}>
                                                            {vehicle.licensePlate}
                                                        </span>
                                                        {photoCount === 0 && (
                                                            <span className={styles.missingPhotoHint}>
                                                                No photos
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        </td>

                                        <td>
                                            <div className={styles.pricingCell}>
                                                <div className={styles.dailyRateLine}>
                                                    <strong className={styles.dailyRate}>
                                                        €{formatAmount(vehicle.dailyPrice)}
                                                    </strong>
                                                    <span className={styles.rateUnit}>/day</span>
                                                </div>
                                                <span className={styles.depositLine}>
                                                    Deposit: €{formatAmount(vehicle.securityDeposit)}
                                                </span>
                                            </div>
                                        </td>

                                        <td>
                                            <div className={styles.visibilityCell}>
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
                                                {renderAvailabilityLine(vehicle)}
                                            </div>
                                        </td>

                                        <td className={styles.tdActions}>
                                            <div className={styles.actionsGroup}>
                                                <button
                                                    type="button"
                                                    className={styles.btnManage}
                                                    onClick={() =>
                                                        onSelectManageVehicle(vehicle.id)
                                                    }
                                                >
                                                    <SlidersHorizontal size={13} />
                                                    Manage
                                                </button>

                                                <Link
                                                    href={`/vehicles/${vehicle.id}`}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className={styles.btnPreview}
                                                >
                                                    <ExternalLink size={13} />
                                                    Preview
                                                </Link>

                                                <button
                                                    type="button"
                                                    className={`${styles.btnMore} ${
                                                        menuOpen ? styles.btnMoreOpen : ''
                                                    }`}
                                                    aria-label={`More actions for ${brand} ${vehicle.model.name}`}
                                                    aria-haspopup="menu"
                                                    aria-expanded={menuOpen}
                                                    onClick={(e) =>
                                                        toggleContextMenu(
                                                            vehicle.id,
                                                            e.currentTarget,
                                                        )
                                                    }
                                                >
                                                    <MoreHorizontal size={16} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            ) : (
                /* CARDS VIEW */
                <div className={styles.cardsGrid}>
                    {pagedCatalog.items.map((vehicle) => {
                        const brandRec = brandsById.get(vehicle.model.brandId);
                        const brand = brandRec?.name ?? 'Luxury';
                        const brandLogoUrl = brandRec?.logoUrl ?? null;
                        const category =
                            categoriesById.get(vehicle.model.categoryId)?.name ?? 'Supercar';
                        const isPublished = vehicle.status === 'active';
                        const primary = primaryImageOf(vehicle);
                        const menuOpen = menuState?.vehicleId === vehicle.id;

                        return (
                            <article key={vehicle.id} className={styles.card}>
                                <button
                                    type="button"
                                    className={styles.cardMediaBtn}
                                    onClick={() => onSelectManageVehicle(vehicle.id)}
                                    aria-label={`Manage ${brand} ${vehicle.model.name}`}
                                >
                                    <div className={styles.cardMedia}>
                                        <VehicleThumbnail
                                            imageUrl={primary?.storagePath ?? null}
                                            alt={primary?.altText ?? `${brand} ${vehicle.model.name}`}
                                            variant="card"
                                            imgClassName={styles.cardMediaImg}
                                        />

                                        <div className={styles.cardBadgesTop}>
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
                                            <span className={styles.cardYearBadge}>
                                                {vehicle.manufactureYear}
                                            </span>
                                        </div>
                                    </div>
                                </button>

                                <div className={styles.cardBody}>
                                    <div className={styles.cardHeader}>
                                        <button
                                            type="button"
                                            className={styles.vehicleTitleBtn}
                                            onClick={() => onSelectManageVehicle(vehicle.id)}
                                            style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}
                                        >
                                            <VehicleBrandLogo brandName={brand} logoUrl={brandLogoUrl} size="sm" labelMode="badge-only" />
                                            <span>{brand} {vehicle.model.name}</span>
                                        </button>

                                        <span className={styles.vehicleMeta}>
                                            {vehicle.manufactureYear} · {category}
                                        </span>

                                        <div className={styles.plateRow}>
                                            <span className={styles.plateBadge}>
                                                {vehicle.licensePlate}
                                            </span>
                                            {renderAvailabilityLine(vehicle)}
                                        </div>
                                    </div>

                                    <div className={styles.cardPricingBlock}>
                                        <div className={styles.dailyRateLine}>
                                            <strong className={styles.dailyRate}>
                                                €{formatAmount(vehicle.dailyPrice)}
                                            </strong>
                                            <span className={styles.rateUnit}>/day</span>
                                        </div>
                                        <span className={styles.depositLine}>
                                            Deposit: €{formatAmount(vehicle.securityDeposit)}
                                        </span>
                                    </div>

                                    <div className={styles.cardFooter}>
                                        <button
                                            type="button"
                                            className={styles.btnManage}
                                            onClick={() => onSelectManageVehicle(vehicle.id)}
                                        >
                                            <SlidersHorizontal size={13} />
                                            Manage
                                        </button>

                                        <Link
                                            href={`/vehicles/${vehicle.id}`}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className={styles.btnPreview}
                                        >
                                            <ExternalLink size={13} />
                                            Preview
                                        </Link>

                                        <button
                                            type="button"
                                            className={`${styles.btnMore} ${
                                                menuOpen ? styles.btnMoreOpen : ''
                                            }`}
                                            aria-label={`More actions for ${brand} ${vehicle.model.name}`}
                                            aria-haspopup="menu"
                                            aria-expanded={menuOpen}
                                            onClick={(e) =>
                                                toggleContextMenu(vehicle.id, e.currentTarget)
                                            }
                                        >
                                            <MoreHorizontal size={16} />
                                        </button>
                                    </div>
                                </div>
                            </article>
                        );
                    })}
                </div>
            )}

            {!loading && (
                <AppPagination
                    page={pagedCatalog.page}
                    totalPages={pagedCatalog.totalPages}
                    totalItems={pagedCatalog.totalItems}
                    startIndex={pagedCatalog.startIndex}
                    endIndex={pagedCatalog.endIndex}
                    itemLabel="models"
                    ariaLabel="Public catalog pagination"
                    onPageChange={setCatalogPage}
                />
            )}

            {/* CONTEXTUAL MENU PORTAL */}
            {menuState &&
                menuVehicle &&
                typeof document !== 'undefined' &&
                createPortal(
                    <div
                        ref={menuRef}
                        role="menu"
                        aria-label="Vehicle catalogue actions"
                        className={styles.contextMenu}
                        style={{ top: menuState.top, left: menuState.left }}
                    >
                        <button
                            type="button"
                            role="menuitem"
                            className={styles.contextMenuItem}
                            onClick={() => {
                                const target = menuVehicle;
                                closeMenu(false);
                                onEditVehicle(target);
                            }}
                        >
                            <Edit3 size={15} />
                            Edit vehicle information
                        </button>

                        <button
                            type="button"
                            role="menuitem"
                            className={styles.contextMenuItem}
                            onClick={() => {
                                const target = menuVehicle;
                                closeMenu(false);
                                onOpenMediaStudio(target);
                            }}
                        >
                            <Camera size={15} />
                            Open Media Studio
                        </button>

                        <div className={styles.contextMenuDivider} role="separator" />

                        {menuVehicle.status === 'maintenance' ? (
                            <button
                                type="button"
                                role="menuitem"
                                className={styles.contextMenuItem}
                                onClick={() => {
                                    const targetId = menuVehicle.id;
                                    closeMenu(false);
                                    onSelectManageVehicle(targetId);
                                }}
                            >
                                <Wrench size={15} />
                                Maintenance lock — Manage
                            </button>
                        ) : menuVehicle.status === 'active' ? (
                            <button
                                type="button"
                                role="menuitem"
                                className={`${styles.contextMenuItem} ${styles.contextMenuItemDanger}`}
                                onClick={() => {
                                    const target = menuVehicle;
                                    closeMenu(false);
                                    void onTogglePublish(target);
                                }}
                            >
                                <EyeOff size={15} />
                                Unpublish vehicle
                            </button>
                        ) : (
                            <button
                                type="button"
                                role="menuitem"
                                className={`${styles.contextMenuItem} ${styles.contextMenuItemSuccess}`}
                                onClick={() => {
                                    const target = menuVehicle;
                                    closeMenu(false);
                                    void onTogglePublish(target);
                                }}
                            >
                                <Eye size={15} />
                                Publish vehicle
                            </button>
                        )}
                    </div>,
                    document.body,
                )}

            {/* E. VEHICLE MANAGEMENT DRAWER */}
            {manageVehicle && (
                <CatalogManageDrawer
                    vehicle={manageVehicle}
                    brandName={brandsById.get(manageVehicle.model.brandId)?.name ?? 'Luxury'}
                    brandLogoUrl={brandsById.get(manageVehicle.model.brandId)?.logoUrl ?? null}
                    categoryName={categoriesById.get(manageVehicle.model.categoryId)?.name ?? 'Supercar'}
                    ops={fleetOpsByVehicleId.get(manageVehicle.id)}
                    maintenanceSummary={maintenanceSummary}
                    maintenanceLoading={maintenanceLoading}
                    maintenanceError={maintenanceError}
                    actionLoading={actionLoading}
                    onClose={() => onSelectManageVehicle(null)}
                    onSavePricing={onSavePricing}
                    onTogglePublish={onTogglePublish}
                    onEditVehicle={onEditVehicle}
                    onOpenMediaStudio={onOpenMediaStudio}
                />
            )}
        </div>
    );
}
