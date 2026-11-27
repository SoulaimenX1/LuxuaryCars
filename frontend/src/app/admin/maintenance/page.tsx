'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
    useCallback,
    useDeferredValue,
    useEffect,
    useMemo,
    useState,
    type FormEvent,
} from 'react';
import {
    AlertCircle,
    CheckCircle2,
    Clock,
    Download,
    ExternalLink,
    Eye,
    History as HistoryIcon,
    Plus,
    RotateCw,
    Search,
    ShieldCheck,
    Wrench,
    X,
} from 'lucide-react';

import { useToast } from '@/components/toast';
import { useAdminStepUp } from '@/components/admin/AdminStepUpProvider';
import { AppErrorState, AppPagination, AppSkeleton } from '@/components/ui';
import { downloadCsv, formatAdminDate, formatAdminDateTime, formatCsvDateTime, formatEnumLabel, paginateItems } from '@/lib/admin-utils';
import { readApiError as parseApiError } from '@/lib/error-messages';
import {
    AdminCheckbox,
    AdminSelect,
    type AdminSelectOption,
} from '@/components/admin-controls';
import VehicleBrandLogo from '@/components/vehicles/VehicleBrandLogo';
import VehicleIdentity from '@/components/vehicles/VehicleIdentity';
import VehicleThumbnail from '@/components/vehicles/VehicleThumbnail';
import { SearchParamsSync, useSyncedSearchQuery } from '@/components/SearchParamsSync';
import {
    adminAvailabilityUrl,
    adminReservationUrl,
    adminVehicleUrl,
    cleanSafeId,
    replaceQueryParams,
} from '@/lib/deep-links';
import styles from './maintenance.module.css';

// ==========================================================
// TYPES
// ==========================================================

interface ActiveMaintenanceInfo {
    id: string;
    reason: string;
    notes: string | null;
    startedAt: string;
    startedBy: string | null;
    startedByName: string;
}

interface ActiveMaintenanceVehicle {
    id: string;
    licensePlate: string;
    vin: string;
    manufactureYear: number;
    status: 'active' | 'inactive' | 'maintenance' | 'retired';
    brandId?: string;
    brandName: string;
    modelName: string;
    brandLogoUrl?: string | null;
    imageUrl: string | null;
    isManual: boolean;
    activeMaintenance: ActiveMaintenanceInfo | null;
    affectedReservationsCount: number;
    otherActiveBlocks: string[];
}

interface CompletedMaintenanceLog {
    id: string;
    vehicleId: string;
    licensePlate: string;
    manufactureYear: number;
    brandId?: string;
    brandName: string;
    modelName: string;
    brandLogoUrl?: string | null;
    imageUrl: string | null;
    reason: string;
    notes: string | null;
    completionNotes: string | null;
    startedAt: string;
    startedBy: string | null;
    startedByName: string;
    endedAt: string;
    endedBy: string | null;
    endedByName: string | null;
    repairsConfirmed: boolean;
    safetyChecksConfirmed: boolean;
}

interface FleetSelectorVehicle {
    id: string;
    licensePlate: string;
    vin: string;
    manufactureYear: number;
    status: 'active' | 'inactive' | 'maintenance' | 'retired';
    brandId?: string;
    brandName: string;
    modelName: string;
    brandLogoUrl?: string | null;
    imageUrl: string | null;
    hasActiveManualMaintenance: boolean;
    hasActiveRental: boolean;
}

interface MaintenanceOverviewResponse {
    stats: {
        inMaintenance: number;
        affectedReservations: number;
        completed: number;
        needsReview?: number;
    };
    activeVehicles: ActiveMaintenanceVehicle[];
    needsReviewVehicles?: ActiveMaintenanceVehicle[];
    history: CompletedMaintenanceLog[];
    fleetVehicles: FleetSelectorVehicle[];
}

interface AffectedReservation {
    id: string;
    pickupAt: string;
    returnAt: string;
    status: string;
    customerName: string;
    customerEmail: string | null;
}

interface VehicleMaintenanceSummary {
    vehicleId: string;
    licensePlate: string;
    status: string;
    activeMaintenance: {
        id: string;
        vehicleId: string;
        reason: string;
        notes?: string | null;
        completionNotes?: string | null;
        startedAt: string;
        startedBy: string | null;
        startedByName: string;
        endedAt: string | null;
        endedBy: string | null;
        endedByName: string | null;
        repairsConfirmed: boolean;
        safetyChecksConfirmed: boolean;
    } | null;
    affectedReservations: AffectedReservation[];
    otherActiveBlocks: string[];
    history: Array<{
        id: string;
        vehicleId: string;
        reason: string;
        notes?: string | null;
        completionNotes?: string | null;
        startedAt: string;
        startedBy: string | null;
        startedByName: string;
        endedAt: string | null;
        endedBy: string | null;
        endedByName: string | null;
        repairsConfirmed: boolean;
        safetyChecksConfirmed: boolean;
    }>;
}

const MAINTENANCE_REASONS = [
    'Periodic Service',
    'Mechanical Issue',
    'Engine',
    'Brakes',
    'Tires',
    'Accident / Damage',
    'Inspection',
    'Other',
] as const;

function formatRestrictionLabel(block: string): string {
    switch (block) {
        case 'active_return_preparation':
            return 'Return Preparation';
        case 'active_unavailability_block':
            return 'Unavailability Block';
        case 'active_rental_in_progress':
            return 'Active Rental';
        case 'active_incident_handover_block':
            return 'Safety Incident';
        default:
            return block;
    }
}

function formatMaintenanceDate(iso: string | null | undefined): string {
    if (!iso) {
        return 'Unknown';
    }
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) {
        return 'Unknown';
    }
    return formatAdminDateTime(parsed, 'Unknown');
}

function formatDurationSince(startedAt: string | null | undefined): string {
    if (!startedAt) {
        return 'Unknown';
    }
    const startMs = new Date(startedAt).getTime();
    if (Number.isNaN(startMs)) {
        return 'Unknown';
    }
    const diffMs = Math.max(0, Date.now() - startMs);
    const totalMinutes = Math.floor(diffMs / 60000);
    if (totalMinutes < 60) {
        return `${Math.max(1, totalMinutes)}m`;
    }
    const totalHours = Math.floor(totalMinutes / 60);
    const remMinutes = totalMinutes % 60;
    if (totalHours < 24) {
        return `${totalHours}h ${remMinutes}m`;
    }
    const days = Math.floor(totalHours / 24);
    const remHours = totalHours % 24;
    return `${days}d ${remHours}h`;
}

function renderStatusFlags(vehicle: ActiveMaintenanceVehicle) {
    return (
        <div className={styles.statusCell}>
            <span className={styles.statusPillMaintenance}>
                <span className={styles.statusDot} />
                Maintenance
            </span>
            {vehicle.otherActiveBlocks.map((block) => (
                <span
                    key={block}
                    className={
                        block === 'active_rental_in_progress'
                            ? styles.restrictionChip
                            : styles.flagPillPrep
                    }
                >
                    {formatRestrictionLabel(block)}
                </span>
            ))}
            {vehicle.affectedReservationsCount > 0 && (
                <span className={styles.flagPillWarning}>
                    {vehicle.affectedReservationsCount}{' '}
                    {vehicle.affectedReservationsCount === 1
                        ? 'Future Booking'
                        : 'Future Bookings'}
                </span>
            )}
        </div>
    );
}

function renderVehicleTableCell(
    vehicle: {
        brandName: string;
        modelName: string;
        brandLogoUrl?: string | null;
        licensePlate: string;
        manufactureYear?: number;
        imageUrl: string | null;
    },
    onSelect?: () => void,
) {
    return (
        <div className={styles.tdVehicle}>
            <VehicleThumbnail
                imageUrl={vehicle.imageUrl}
                alt={`${vehicle.brandName} ${vehicle.modelName}`}
                variant="table"
                size="sm"
                showUnavailableText={false}
            />
            <div className={styles.vehicleMeta}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                    <VehicleBrandLogo
                        brandName={vehicle.brandName}
                        logoUrl={vehicle.brandLogoUrl ?? null}
                        size="xs"
                        labelMode="badge-only"
                    />
                    {onSelect ? (
                        <button
                            type="button"
                            className={styles.vehicleTitleBtn}
                            onClick={onSelect}
                        >
                            {vehicle.brandName} {vehicle.modelName}
                        </button>
                    ) : (
                        <span className={styles.vehicleTitle}>
                            {vehicle.brandName} {vehicle.modelName}
                        </span>
                    )}
                </div>
                <span className={styles.plateBadge}>{vehicle.licensePlate}</span>
            </div>
        </div>
    );
}

function renderMaintenanceCard(
    vehicle: ActiveMaintenanceVehicle,
    onOpenDetails: () => void,
    onOpenFinish: (() => void) | null,
    actionLoading: boolean,
) {
    return (
        <article
            key={vehicle.id}
            data-maintenance-vehicle-id={vehicle.id}
            className={styles.mobileCard}
        >
            <div className={styles.mobileCardHeader}>
                {renderVehicleTableCell(vehicle, onOpenDetails)}
            </div>

            <div className={styles.mobileCardGrid}>
                <div className={styles.mobileCardField}>
                    <span className={styles.mobileCardMetaLabel}>Reason</span>
                    {vehicle.isManual ? (
                        <span className={styles.reasonPrimary}>
                            {vehicle.activeMaintenance?.reason ?? 'Not recorded'}
                        </span>
                    ) : (
                        <span className={styles.reasonLegacy}>
                            Legacy / Not recorded
                        </span>
                    )}
                </div>

                <div className={styles.mobileCardField}>
                    <span className={styles.mobileCardMetaLabel}>Started</span>
                    {vehicle.activeMaintenance ? (
                        <div className={styles.startedCell}>
                            <span>
                                {formatMaintenanceDate(
                                    vehicle.activeMaintenance.startedAt,
                                )}
                            </span>
                            <span className={styles.startedSub}>
                                By {vehicle.activeMaintenance.startedByName} •{' '}
                                {formatDurationSince(
                                    vehicle.activeMaintenance.startedAt,
                                )}
                            </span>
                        </div>
                    ) : (
                        <span className={styles.startedSub}>Unknown</span>
                    )}
                </div>

                <div className={styles.mobileCardField}>
                    <span className={styles.mobileCardMetaLabel}>Status / Flags</span>
                    {renderStatusFlags(vehicle)}
                </div>
            </div>

            <div className={styles.mobileCardActions}>
                <button
                    type="button"
                    className={styles.tableActionBtn}
                    onClick={onOpenDetails}
                >
                    <Eye size={14} aria-hidden="true" />
                    Details
                </button>
                {onOpenFinish && (
                    <button
                        type="button"
                        className={styles.finishRowBtn}
                        disabled={actionLoading}
                        onClick={onOpenFinish}
                    >
                        <CheckCircle2 size={14} aria-hidden="true" />
                        Finish Maintenance
                    </button>
                )}
            </div>
        </article>
    );
}

async function readApiError(response: Response): Promise<string> {
    const parsed = await parseApiError(response, 'Unable to complete this maintenance request.');
    return parsed.message;
}

// ==========================================================
// MAIN PAGE COMPONENT
// ==========================================================

export default function AdminMaintenancePage() {
    const router = useRouter();
    const toast = useToast();
    const { ensureVerified } = useAdminStepUp();

    const [overview, setOverview] = useState<MaintenanceOverviewResponse>({
        stats: {
            inMaintenance: 0,
            affectedReservations: 0,
            completed: 0,
            needsReview: 0,
        },
        activeVehicles: [],
        needsReviewVehicles: [],
        history: [],
        fleetVehicles: [],
    });

    const initialQuery = useSyncedSearchQuery();
    const [urlQuery, setUrlQuery] = useState(initialQuery);
    const [hasLoadedOverview, setHasLoadedOverview] = useState(false);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [actionLoading, setActionLoading] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const [deepLinkNotice, setDeepLinkNotice] = useState<string | null>(null);

    const handleQueryChange = useCallback((next: string) => {
        setUrlQuery(next);
    }, []);

    // Tabs & Filters
    const [activeTab, setActiveTab] = useState<'active' | 'review' | 'history'>('active');
    const [searchQuery, setSearchQuery] = useState('');
    const deferredSearchQuery = useDeferredValue(searchQuery);
    const [maintenanceFilter, setMaintenanceFilter] = useState<
        'all' | 'conflicts' | 'restricted' | 'legacy'
    >('all');
    const [historySort, setHistorySort] = useState<'newest' | 'longest' | 'vehicle_asc'>('newest');
    const [historyFromDate, setHistoryFromDate] = useState('');
    const [historyToDate, setHistoryToDate] = useState('');
    const [historyPage, setHistoryPage] = useState(1);

    const hasNeedsReview = (overview.needsReviewVehicles ?? []).length > 0;

    if (!hasNeedsReview && activeTab === 'review') {
        setActiveTab('active');
        if (maintenanceFilter === 'legacy') {
            setMaintenanceFilter('all');
        }
    }

    function handleTabChange(nextTab: 'active' | 'review' | 'history') {
        setActiveTab(nextTab);
        if (nextTab === 'active' && maintenanceFilter === 'legacy') {
            setMaintenanceFilter('all');
        }
        replaceQueryParams({ tab: nextTab }, 'replace');
    }

    function handleFilterChange(
        nextFilter: 'all' | 'conflicts' | 'restricted' | 'legacy',
    ) {
        setMaintenanceFilter(nextFilter);
        if (nextFilter === 'legacy' && hasNeedsReview) {
            setActiveTab('review');
        } else if (activeTab === 'review' && nextFilter !== 'legacy') {
            setActiveTab('active');
        }
    }

    // Details Drawer state
    const [detailsVehicle, setDetailsVehicle] = useState<ActiveMaintenanceVehicle | null>(null);
    const [detailsSummary, setDetailsSummary] = useState<VehicleMaintenanceSummary | null>(null);
    const [detailsLoading, setDetailsLoading] = useState(false);
    const [detailsError, setDetailsError] = useState('');

    // Put Vehicle in Maintenance Modal state
    const [startModalOpen, setStartModalOpen] = useState(false);
    const [vehicleSearchFilter, setVehicleSearchFilter] = useState('');
    const [selectedVehicleId, setSelectedVehicleId] = useState('');
    const [selectedReason, setSelectedReason] = useState<string>(MAINTENANCE_REASONS[0]);
    const [customReason, setCustomReason] = useState('');
    const [startNotes, setStartNotes] = useState('');
    const [selectedVehiclePreview, setSelectedVehiclePreview] = useState<VehicleMaintenanceSummary | null>(null);
    const [previewLoading, setPreviewLoading] = useState(false);
    const [previewError, setPreviewError] = useState('');
    const [acknowledgeReservations, setAcknowledgeReservations] = useState(false);
    const [startModalError, setStartModalError] = useState('');

    // Finish Maintenance Modal state
    const [finishTarget, setFinishTarget] = useState<ActiveMaintenanceVehicle | null>(null);
    const [repairsConfirmed, setRepairsConfirmed] = useState(false);
    const [safetyChecksConfirmed, setSafetyChecksConfirmed] = useState(false);
    const [completionNotes, setCompletionNotes] = useState('');
    const [finishModalError, setFinishModalError] = useState('');

    // ========================================================
    // LOAD OVERVIEW DATA
    // ========================================================

    const loadOverview = useCallback(async () => {
        setRefreshing(true);
        try {
            const response = await fetch('/api/admin/vehicles?maintenanceOverview=1', {
                method: 'GET',
                cache: 'no-store',
            });

            if (response.status === 401) {
                router.replace('/login');
                return null;
            }

            if (response.status === 403) {
                router.replace('/account');
                return null;
            }

            if (!response.ok) {
                throw new Error(await readApiError(response));
            }

            const data = (await response.json()) as MaintenanceOverviewResponse;
            setOverview(data);
            setHasLoadedOverview(true);
            setError('');
            return data;
        } catch (caught) {
            const msg =
                caught instanceof Error
                    ? caught.message
                    : 'Unable to load maintenance data.';
            setError(msg);
            return null;
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [router]);

    const highlightVisibleMaintenanceTarget = useCallback((selector: string) => {
        window.setTimeout(() => {
            if (typeof document === 'undefined') return;
            const matches = Array.from(document.querySelectorAll<HTMLElement>(selector));
            const visible = matches.find((el) => el.offsetParent !== null) ?? matches[0];
            if (!visible) return;
            visible.scrollIntoView({ behavior: 'smooth', block: 'center' });
            visible.setAttribute('data-deep-link-highlight', 'true');
            window.setTimeout(() => {
                if (document.body.contains(visible)) {
                    visible.removeAttribute('data-deep-link-highlight');
                }
            }, 2800);
        }, 120);
    }, []);

    const openDetailsDrawer = useCallback(
        (vehicle: ActiveMaintenanceVehicle, tabOverride?: 'active' | 'review') => {
            setDeepLinkNotice(null);
            setDetailsVehicle(vehicle);
            replaceQueryParams(
                {
                    vehicleId: vehicle.id,
                    recordId: vehicle.activeMaintenance?.id ?? null,
                    tab: tabOverride ?? (vehicle.isManual ? 'active' : 'review'),
                },
                'push',
            );
        },
        [],
    );

    const closeDetailsDrawer = useCallback(() => {
        setDetailsVehicle(null);
        replaceQueryParams({ vehicleId: null, recordId: null }, 'replace');
    }, []);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            void loadOverview();
        }, 0);
        return () => window.clearTimeout(timer);
    }, [loadOverview]);

    useEffect(() => {
        if (!hasLoadedOverview) return;
        const syncTimer = window.setTimeout(() => {
            const params = new URLSearchParams(urlQuery);
            const tabParam = params.get('tab');
            const rawRecordId = params.get('recordId');
            const rawVehicleId = params.get('vehicleId');
            const safeRecordId = cleanSafeId(rawRecordId);
            const safeVehicleId = cleanSafeId(rawVehicleId);

            if (rawRecordId) {
                if (!safeRecordId) {
                    setDetailsVehicle(null);
                    setDeepLinkNotice(`Invalid maintenance record identifier "${rawRecordId}".`);
                    return;
                }
                const activeRecordVehicle = overview.activeVehicles.find(
                    (v) => v.activeMaintenance?.id === safeRecordId,
                );
                if (activeRecordVehicle) {
                    setDeepLinkNotice(null);
                    setActiveTab('active');
                    setMaintenanceFilter((prev) => (prev === 'legacy' ? 'all' : prev));
                    setSearchQuery((prev) => (prev ? '' : prev));
                    setDetailsVehicle(activeRecordVehicle);
                    highlightVisibleMaintenanceTarget(
                        `[data-maintenance-vehicle-id="${activeRecordVehicle.id}"]`,
                    );
                    return;
                }
                const historyRecord = overview.history.find((h) => h.id === safeRecordId);
                if (historyRecord) {
                    setDeepLinkNotice(null);
                    setActiveTab('history');
                    setSearchQuery((prev) => (prev ? '' : prev));
                    setDetailsVehicle(null);
                    highlightVisibleMaintenanceTarget(
                        `[data-maintenance-record-id="${historyRecord.id}"]`,
                    );
                    return;
                }
                setDetailsVehicle(null);
                setDeepLinkNotice(
                    `Maintenance record "${safeRecordId}" was not found in active sessions or history.`,
                );
                return;
            }

            if (rawVehicleId) {
                if (!safeVehicleId) {
                    setDetailsVehicle(null);
                    setDeepLinkNotice(`Invalid vehicle identifier "${rawVehicleId}".`);
                    return;
                }

                if (tabParam === 'history') {
                    const histForVehicle = overview.history.find((h) => h.vehicleId === safeVehicleId);
                    if (histForVehicle) {
                        setDeepLinkNotice(null);
                        setActiveTab('history');
                        setSearchQuery((prev) => (prev ? '' : prev));
                        setDetailsVehicle(null);
                        highlightVisibleMaintenanceTarget(
                            `[data-maintenance-record-id="${histForVehicle.id}"]`,
                        );
                        return;
                    }
                }

                const activeMatch = overview.activeVehicles.find((v) => v.id === safeVehicleId);
                if (activeMatch) {
                    setDeepLinkNotice(null);
                    setActiveTab('active');
                    setMaintenanceFilter((prev) => (prev === 'legacy' ? 'all' : prev));
                    setSearchQuery((prev) => (prev ? '' : prev));
                    setDetailsVehicle(activeMatch);
                    highlightVisibleMaintenanceTarget(
                        `[data-maintenance-vehicle-id="${activeMatch.id}"]`,
                    );
                    return;
                }

                const reviewMatch = (overview.needsReviewVehicles ?? []).find(
                    (v) => v.id === safeVehicleId,
                );
                if (reviewMatch) {
                    setDeepLinkNotice(null);
                    setActiveTab('review');
                    setSearchQuery((prev) => (prev ? '' : prev));
                    setDetailsVehicle(reviewMatch);
                    highlightVisibleMaintenanceTarget(
                        `[data-maintenance-vehicle-id="${reviewMatch.id}"]`,
                    );
                    return;
                }

                const histMatch = overview.history.find((h) => h.vehicleId === safeVehicleId);
                if (histMatch && tabParam === 'history') {
                    setDeepLinkNotice(null);
                    setActiveTab('history');
                    setSearchQuery((prev) => (prev ? '' : prev));
                    setDetailsVehicle(null);
                    highlightVisibleMaintenanceTarget(
                        `[data-maintenance-record-id="${histMatch.id}"]`,
                    );
                    return;
                }

                const fleetMatch = overview.fleetVehicles.find((v) => v.id === safeVehicleId);
                if (fleetMatch && fleetMatch.status !== 'retired') {
                    setDeepLinkNotice(null);
                    setSelectedVehicleId(fleetMatch.id);
                    setStartModalOpen(true);
                    return;
                }

                if (histMatch) {
                    setDeepLinkNotice(null);
                    setActiveTab('history');
                    setSearchQuery((prev) => (prev ? '' : prev));
                    setDetailsVehicle(null);
                    highlightVisibleMaintenanceTarget(
                        `[data-maintenance-record-id="${histMatch.id}"]`,
                    );
                    return;
                }

                setDetailsVehicle(null);
                setDeepLinkNotice(
                    `Vehicle "${safeVehicleId}" could not be found in maintenance workflows or fleet inventory.`,
                );
                return;
            }

            if (tabParam === 'active' || tabParam === 'history') {
                setDeepLinkNotice(null);
                setActiveTab(tabParam);
            } else if (tabParam === 'review') {
                if ((overview.needsReviewVehicles ?? []).length > 0) {
                    setDeepLinkNotice(null);
                    setActiveTab('review');
                } else {
                    setActiveTab('active');
                    setDeepLinkNotice('No vehicles currently require legacy maintenance review.');
                }
            } else {
                setDeepLinkNotice(null);
            }
        }, 0);
        return () => window.clearTimeout(syncTimer);
    }, [hasLoadedOverview, overview, urlQuery, highlightVisibleMaintenanceTarget]);

    // ========================================================
    // LOAD VEHICLE SUMMARY FOR DRAWER OR START MODAL
    // ========================================================

    const fetchVehicleSummary = useCallback(
        async (vehicleId: string): Promise<VehicleMaintenanceSummary> => {
            const response = await fetch(
                `/api/admin/vehicles?maintenanceVehicleId=${encodeURIComponent(vehicleId)}`,
                {
                    method: 'GET',
                    cache: 'no-store',
                },
            );
            if (response.status === 401) {
                router.replace('/login');
                throw new Error('Authentication required.');
            }
            if (response.status === 403) {
                router.replace('/account');
                throw new Error('Administrator privileges required.');
            }
            if (!response.ok) {
                throw new Error(await readApiError(response));
            }
            return (await response.json()) as VehicleMaintenanceSummary;
        },
        [router],
    );

    const openHistoryRecordDrawer = useCallback(
        (item: CompletedMaintenanceLog) => {
            const activeMatch =
                overview.activeVehicles.find((v) => v.id === item.vehicleId) ??
                (overview.needsReviewVehicles ?? []).find((v) => v.id === item.vehicleId);
            if (activeMatch) {
                openDetailsDrawer(activeMatch, activeMatch.isManual ? 'active' : 'review');
                return;
            }
            const fleetMatch = overview.fleetVehicles.find((v) => v.id === item.vehicleId);
            openDetailsDrawer({
                id: item.vehicleId,
                licensePlate: item.licensePlate,
                vin: fleetMatch?.vin ?? '',
                manufactureYear: item.manufactureYear,
                status: fleetMatch?.status ?? 'active',
                brandId: item.brandId,
                brandName: item.brandName,
                modelName: item.modelName,
                brandLogoUrl: item.brandLogoUrl,
                imageUrl: item.imageUrl,
                isManual: false,
                activeMaintenance: null,
                affectedReservationsCount: 0,
                otherActiveBlocks: [],
            });
        },
        [overview.activeVehicles, overview.needsReviewVehicles, overview.fleetVehicles, openDetailsDrawer],
    );

    const currentDetailsId = detailsVehicle?.id ?? '';
    const [prevDetailsId, setPrevDetailsId] = useState('');
    if (currentDetailsId !== prevDetailsId) {
        setPrevDetailsId(currentDetailsId);
        setDetailsError('');
        if (!currentDetailsId) {
            setDetailsSummary(null);
            setDetailsLoading(false);
        } else {
            setDetailsLoading(true);
        }
    }

    useEffect(() => {
        if (!detailsVehicle) return;
        let cancelled = false;
        void (async () => {
            try {
                const summary = await fetchVehicleSummary(detailsVehicle.id);
                if (!cancelled) {
                    setDetailsSummary(summary);
                    setDetailsError('');
                }
            } catch (caught) {
                if (!cancelled) {
                    setDetailsSummary(null);
                    setDetailsError(
                        caught instanceof Error
                            ? caught.message
                            : 'Unable to load vehicle summary.',
                    );
                }
            } finally {
                if (!cancelled) {
                    setDetailsLoading(false);
                }
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [detailsVehicle, fetchVehicleSummary]);

    const currentPreviewKey = startModalOpen && selectedVehicleId ? selectedVehicleId : '';
    const [prevPreviewKey, setPrevPreviewKey] = useState('');
    if (currentPreviewKey !== prevPreviewKey) {
        setPrevPreviewKey(currentPreviewKey);
        setAcknowledgeReservations(false);
        setPreviewError('');
        if (!currentPreviewKey) {
            setSelectedVehiclePreview(null);
            setPreviewLoading(false);
        } else {
            setPreviewLoading(true);
        }
    }

    useEffect(() => {
        if (!startModalOpen || !selectedVehicleId) return;
        let cancelled = false;
        void (async () => {
            try {
                const summary = await fetchVehicleSummary(selectedVehicleId);
                if (!cancelled) {
                    setSelectedVehiclePreview(summary);
                    setPreviewError('');
                }
            } catch (caught) {
                if (!cancelled) {
                    setSelectedVehiclePreview(null);
                    setPreviewError(
                        caught instanceof Error
                            ? caught.message
                            : 'Unable to check affected reservations for this vehicle.',
                    );
                }
            } finally {
                if (!cancelled) {
                    setPreviewLoading(false);
                }
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [startModalOpen, selectedVehicleId, fetchVehicleSummary]);

    // ========================================================
    // FILTERED ACTIVE VEHICLES & HISTORY
    // ========================================================

    const filteredActiveVehicles = useMemo(() => {
        const q = deferredSearchQuery.trim().toLowerCase();
        return overview.activeVehicles.filter((v) => {
            if (maintenanceFilter === 'conflicts' && v.affectedReservationsCount === 0) {
                return false;
            }
            if (maintenanceFilter === 'restricted' && v.otherActiveBlocks.length === 0) {
                return false;
            }
            if (!q) {
                return true;
            }
            const reasonText = v.activeMaintenance?.reason ?? '';
            const haystack = `${v.brandName} ${v.modelName} ${v.licensePlate} ${v.vin} ${reasonText}`.toLowerCase();
            return haystack.includes(q);
        });
    }, [overview.activeVehicles, deferredSearchQuery, maintenanceFilter]);

    const filteredNeedsReviewVehicles = useMemo(() => {
        const list = overview.needsReviewVehicles ?? [];
        const q = deferredSearchQuery.trim().toLowerCase();
        return list.filter((v) => {
            if (!q) {
                return true;
            }
            const reasonText = 'Legacy Not recorded';
            const haystack = `${v.brandName} ${v.modelName} ${v.licensePlate} ${v.vin} ${reasonText}`.toLowerCase();
            return haystack.includes(q);
        });
    }, [overview.needsReviewVehicles, deferredSearchQuery]);

    const filteredHistory = useMemo(() => {
        const q = deferredSearchQuery.trim().toLowerCase();
        const filtered = overview.history.filter((entry) => {
            if (historyFromDate && entry.endedAt.slice(0, 10) < historyFromDate) {
                return false;
            }
            if (historyToDate && entry.endedAt.slice(0, 10) > historyToDate) {
                return false;
            }
            if (!q) {
                return true;
            }
            const haystack = `${entry.brandName} ${entry.modelName} ${entry.licensePlate} ${entry.reason} ${entry.notes ?? ''} ${entry.completionNotes ?? ''} ${entry.startedByName} ${entry.endedByName ?? ''}`.toLowerCase();
            return haystack.includes(q);
        });

        const sorted = [...filtered];
        sorted.sort((a, b) => {
            if (historySort === 'longest') {
                const durA = new Date(a.endedAt).getTime() - new Date(a.startedAt).getTime();
                const durB = new Date(b.endedAt).getTime() - new Date(b.startedAt).getTime();
                return durB - durA;
            }
            if (historySort === 'vehicle_asc') {
                return `${a.brandName} ${a.modelName} ${a.licensePlate}`.localeCompare(
                    `${b.brandName} ${b.modelName} ${b.licensePlate}`,
                );
            }
            return new Date(b.endedAt).getTime() - new Date(a.endedAt).getTime();
        });
        return sorted;
    }, [overview.history, deferredSearchQuery, historyFromDate, historyToDate, historySort]);

    const pagedHistory = useMemo(
        () => paginateItems(filteredHistory, historyPage, 20),
        [filteredHistory, historyPage],
    );

    function handleExportCsv() {
        const today = new Date().toISOString().slice(0, 10);
        if (activeTab === 'history') {
            const ok = downloadCsv(
                `luxecars-maintenance-history-${today}.csv`,
                [
                    'Vehicle',
                    'Plate',
                    'Reason',
                    'Notes',
                    'Completion Notes',
                    'Repairs Confirmed',
                    'Safety Checks Confirmed',
                    'Started At',
                    'Started By',
                    'Completed At',
                    'Completed By',
                ],
                filteredHistory.map((h) => [
                    `${h.brandName} ${h.modelName}`.trim(),
                    h.licensePlate,
                    formatEnumLabel(h.reason),
                    h.notes ?? '',
                    h.completionNotes ?? '',
                    h.repairsConfirmed,
                    h.safetyChecksConfirmed,
                    formatCsvDateTime(h.startedAt),
                    h.startedByName,
                    formatCsvDateTime(h.endedAt),
                    h.endedByName ?? 'Admin',
                ]),
            );
            if (ok) {
                toast.success(`Exported ${filteredHistory.length} completed record(s).`, 'Export Complete');
            } else {
                toast.info('No matching maintenance logs to export.', 'Nothing to Export');
            }
            return;
        }
        const rows = activeTab === 'review' ? filteredNeedsReviewVehicles : filteredActiveVehicles;
        const ok = downloadCsv(
            `luxecars-maintenance-${activeTab}-${today}.csv`,
            [
                'Vehicle',
                'Plate',
                'VIN',
                'Status',
                'Reason',
                'Notes',
                'Started At',
                'Affected Reservations',
                'Other Active Blocks',
            ],
            rows.map((v) => [
                `${v.brandName} ${v.modelName}`.trim(),
                v.licensePlate,
                v.vin,
                formatEnumLabel(v.status),
                v.activeMaintenance?.reason
                    ? formatEnumLabel(v.activeMaintenance.reason)
                    : 'Needs Review',
                v.activeMaintenance?.notes ?? '',
                formatCsvDateTime(v.activeMaintenance?.startedAt),
                v.affectedReservationsCount,
                v.otherActiveBlocks.map((b) => formatEnumLabel(b)).join('; '),
            ]),
        );
        if (ok) {
            toast.success(`Exported ${rows.length} maintenance record(s).`, 'Export Complete');
        } else {
            toast.info('No matching maintenance records to export.', 'Nothing to Export');
        }
    }

    const eligibleFleetVehicles = useMemo(() => {
        const q = vehicleSearchFilter.trim().toLowerCase();
        return overview.fleetVehicles.filter((v) => {
            if (v.status === 'retired' || v.hasActiveManualMaintenance) {
                return false;
            }
            if (!q) {
                return true;
            }
            const haystack = `${v.brandName} ${v.modelName} ${v.licensePlate} ${v.vin}`.toLowerCase();
            return haystack.includes(q);
        });
    }, [overview.fleetVehicles, vehicleSearchFilter]);

    const filterOptions = useMemo<AdminSelectOption[]>(() => {
        const base: AdminSelectOption[] = [
            { value: 'all', label: 'All records' },
            { value: 'conflicts', label: 'With future bookings' },
            { value: 'restricted', label: 'With safety / prep blocks' },
        ];
        if (hasNeedsReview) {
            base.push({
                value: 'legacy',
                label: 'Needs review',
                badge: String((overview.needsReviewVehicles ?? []).length),
                badgeTone: 'warning',
            });
        }
        return base;
    }, [hasNeedsReview, overview.needsReviewVehicles]);

    const vehicleSelectOptions = useMemo<AdminSelectOption[]>(() => {
        return eligibleFleetVehicles.map((v) => ({
            value: v.id,
            label: `${v.licensePlate} — ${v.brandName} ${v.modelName} (${v.manufactureYear})`,
            subtitle: `VIN ${v.vin}`,
            imageUrl: v.imageUrl,
            brandLogoUrl: v.brandLogoUrl ?? null,
            brandName: v.brandName,
            badge: v.hasActiveRental ? 'Active Rental' : v.status.toUpperCase(),
            badgeTone: v.hasActiveRental
                ? 'danger'
                : v.status === 'active'
                  ? 'success'
                  : v.status === 'maintenance'
                    ? 'warning'
                    : 'neutral',
        }));
    }, [eligibleFleetVehicles]);

    const reasonSelectOptions = useMemo<AdminSelectOption[]>(() => {
        return MAINTENANCE_REASONS.map((reason) => ({
            value: reason,
            label: reason,
        }));
    }, []);

    useEffect(() => {
        if (!finishTarget && !startModalOpen && !detailsVehicle) {
            return;
        }
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Escape' || event.defaultPrevented || actionLoading) {
                return;
            }
            if (finishTarget) {
                setFinishModalError('');
                setFinishTarget(null);
                return;
            }
            if (startModalOpen) {
                setStartModalError('');
                setStartModalOpen(false);
                return;
            }
            if (detailsVehicle) {
                closeDetailsDrawer();
            }
        };
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.body.style.overflow = previousOverflow;
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [finishTarget, startModalOpen, detailsVehicle, actionLoading, closeDetailsDrawer]);

    // ========================================================
    // MODAL & DRAWER HELPERS
    // ========================================================

    async function openStartModal(preselectedVehicleId = '') {
        if (!(await ensureVerified({ actionLabel: 'Start vehicle maintenance' }))) return;
        setError('');
        setStartModalError('');
        setPreviewError('');
        setVehicleSearchFilter('');
        setSelectedVehicleId(preselectedVehicleId);
        setSelectedReason(MAINTENANCE_REASONS[0]);
        setCustomReason('');
        setStartNotes('');
        setAcknowledgeReservations(false);
        setStartModalOpen(true);
    }

    async function openFinishModal(vehicle: ActiveMaintenanceVehicle) {
        if (!(await ensureVerified({ actionLabel: `Complete maintenance for ${vehicle.licensePlate}` }))) return;
        setError('');
        setFinishModalError('');
        setRepairsConfirmed(false);
        setSafetyChecksConfirmed(false);
        setCompletionNotes('');
        setFinishTarget(vehicle);
    }

    // ========================================================
    // SUBMIT: PUT VEHICLE IN MAINTENANCE
    // ========================================================

    const selectedFleetVehicle = useMemo(
        () => overview.fleetVehicles.find((v) => v.id === selectedVehicleId) ?? null,
        [overview.fleetVehicles, selectedVehicleId],
    );

    const hasActiveRentalConflict = useMemo(() => {
        if (selectedFleetVehicle?.hasActiveRental) {
            return true;
        }
        if (selectedVehiclePreview?.otherActiveBlocks.includes('active_rental_in_progress')) {
            return true;
        }
        return false;
    }, [selectedFleetVehicle, selectedVehiclePreview]);

    const previewAffectedReservations = useMemo(
        () => selectedVehiclePreview?.affectedReservations ?? [],
        [selectedVehiclePreview],
    );

    async function handleConfirmStartMaintenance(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setStartModalError('');

        if (!selectedVehicleId) {
            const msg = 'Please select a vehicle.';
            setStartModalError(msg);
            toast.error(msg, 'Maintenance');
            return;
        }

        if (previewError || !selectedVehiclePreview) {
            const msg = previewError || 'Booking conflict check could not complete. Retry before confirming.';
            setStartModalError(msg);
            toast.error(msg, 'Maintenance');
            return;
        }

        if (hasActiveRentalConflict) {
            const msg = 'Cannot put this vehicle into maintenance while it has an active rental.';
            setStartModalError(msg);
            setError(msg);
            toast.error(msg, 'Maintenance');
            return;
        }

        const resolvedReason =
            selectedReason === 'Other'
                ? customReason.trim()
                : selectedReason.trim();

        if (resolvedReason.length < 3) {
            const msg = 'Please provide a maintenance reason (at least 3 characters).';
            setStartModalError(msg);
            toast.error(msg, 'Maintenance');
            return;
        }

        if (previewAffectedReservations.length > 0 && !acknowledgeReservations) {
            const msg = 'Please acknowledge the affected reservations before confirming.';
            setStartModalError(msg);
            toast.error(msg, 'Maintenance');
            return;
        }

        setActionLoading(true);
        setError('');
        setSuccess('');

        try {
            const response = await fetch('/api/admin/vehicles', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    resource: 'maintenance-start',
                    data: {
                        vehicleId: selectedVehicleId,
                        reason: resolvedReason,
                        ...(startNotes.trim() ? { notes: startNotes.trim() } : {}),
                    },
                }),
            });

            if (!response.ok) {
                throw new Error(await readApiError(response));
            }

            const result = (await response.json()) as {
                licensePlate: string;
                warning?: string | null;
            };

            const msg = result.warning
                ? `${result.licensePlate} placed in maintenance (${resolvedReason}). ${result.warning}`
                : `${result.licensePlate} placed in maintenance (${resolvedReason}).`;

            setSuccess(msg);
            toast.success(msg, 'Maintenance');
            setStartModalOpen(false);
            setStartModalError('');

            const refreshed = await loadOverview();
            if (detailsVehicle && refreshed) {
                const updated =
                    refreshed.activeVehicles.find((v) => v.id === detailsVehicle.id) ??
                    (refreshed.needsReviewVehicles ?? []).find((v) => v.id === detailsVehicle.id) ??
                    null;
                setDetailsVehicle(updated);
                if (updated) {
                    const summary = await fetchVehicleSummary(updated.id).catch(() => null);
                    setDetailsSummary(summary);
                }
            }
        } catch (caught) {
            const failure =
                caught instanceof Error
                    ? caught.message
                    : 'Unable to start maintenance.';
            setStartModalError(failure);
            setError(failure);
            toast.error(failure, 'Maintenance');
        } finally {
            setActionLoading(false);
        }
    }

    // ========================================================
    // SUBMIT: FINISH MAINTENANCE
    // ========================================================

    async function handleConfirmFinishMaintenance(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setFinishModalError('');

        if (!finishTarget) {
            return;
        }

        if (!repairsConfirmed || !safetyChecksConfirmed) {
            const msg = 'Confirm both repairs and safety checks before completing maintenance.';
            setFinishModalError(msg);
            toast.error(msg, 'Maintenance');
            return;
        }

        setActionLoading(true);
        setError('');
        setSuccess('');

        try {
            const response = await fetch('/api/admin/vehicles', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    resource: 'maintenance-finish',
                    data: {
                        vehicleId: finishTarget.id,
                        repairsConfirmed: true,
                        safetyChecksConfirmed: true,
                        ...(completionNotes.trim() ? { completionNotes: completionNotes.trim() } : {}),
                    },
                }),
            });

            if (!response.ok) {
                throw new Error(await readApiError(response));
            }

            const result = (await response.json()) as {
                restored: boolean;
                blockingReasons?: string[];
            };

            const msg = result.restored
                ? `Maintenance completed for ${finishTarget.licensePlate}. Vehicle is active and available.`
                : `Maintenance completed for ${finishTarget.licensePlate}, but vehicle remains restricted (${(result.blockingReasons ?? []).map(formatRestrictionLabel).join(', ')}).`;

            setSuccess(msg);
            toast.success(msg, 'Maintenance');

            const completedId = finishTarget.id;
            setFinishTarget(null);
            setFinishModalError('');
            if (detailsVehicle?.id === completedId) {
                closeDetailsDrawer();
            }

            await loadOverview();
        } catch (caught) {
            const failure =
                caught instanceof Error
                    ? caught.message
                    : 'Unable to complete maintenance.';
            setFinishModalError(failure);
            setError(failure);
            toast.error(failure, 'Maintenance');
        } finally {
            setActionLoading(false);
        }
    }

    // ========================================================
    // RENDER
    // ========================================================

    return (
        <main className={styles.page}>
            <SearchParamsSync onQueryChange={handleQueryChange} />
            <div className={styles.container}>
                {/* ================================================= */}
                {/* COMPACT PAGE HEADER & 3 KPI COUNTERS              */}
                {/* ================================================= */}
                <header className={styles.header}>
                    <div className={styles.headerTop}>
                        <div className={styles.headerTitleGroup}>
                            <span className={styles.eyebrow}>
                                <Link href="/admin">Dashboard</Link> · Fleet Operations
                            </span>
                            <h1 className={styles.title}>Fleet <em>Maintenance</em></h1>
                        </div>

                        <div className={styles.headerActions}>
                            <button
                                type="button"
                                className={styles.secondaryActionBtn}
                                onClick={handleExportCsv}
                                disabled={loading || !hasLoadedOverview}
                                title="Export current maintenance view to CSV"
                            >
                                <Download size={14} aria-hidden="true" />
                                Export CSV
                            </button>

                            <button
                                type="button"
                                className={styles.secondaryActionBtn}
                                onClick={() => void loadOverview()}
                                disabled={loading || refreshing}
                                title="Refresh maintenance workspace"
                            >
                                <RotateCw size={14} className={refreshing ? 'animate-spin' : ''} aria-hidden="true" />
                                {refreshing ? 'Syncing…' : 'Refresh'}
                            </button>

                            <button
                                type="button"
                                className={styles.primaryActionBtn}
                                onClick={() => openStartModal()}
                            >
                                <Plus size={16} />
                                Add Maintenance
                            </button>
                        </div>
                    </div>

                    <div className={styles.statsGrid}>
                        <div className={styles.statCard}>
                            <span className={styles.statLabel}>IN MAINTENANCE</span>
                            <strong className={`${styles.statValue} ${styles.statValueAccent}`}>
                                {overview.stats.inMaintenance}
                            </strong>
                        </div>

                        <button
                            type="button"
                            className={styles.statCard}
                            onClick={() => {
                                if (hasNeedsReview) handleTabChange('review');
                            }}
                            disabled={!hasNeedsReview}
                        >
                            <span className={styles.statLabel}>NEEDS REVIEW</span>
                            <strong className={styles.statValue}>
                                {(overview.needsReviewVehicles ?? []).length}
                            </strong>
                        </button>

                        <div className={styles.statCard}>
                            <span className={styles.statLabel}>AFFECTED RESERVATIONS</span>
                            <strong className={styles.statValue}>
                                {overview.stats.affectedReservations}
                            </strong>
                        </div>

                        <div className={styles.statCard}>
                            <span className={styles.statLabel}>COMPLETED</span>
                            <strong className={styles.statValue}>
                                {overview.stats.completed}
                            </strong>
                        </div>
                    </div>
                </header>

                {/* ================================================= */}
                {/* ALERTS                                            */}
                {/* ================================================= */}
                {error && !hasLoadedOverview && !loading ? (
                    <div style={{ marginTop: 18 }}>
                        <AppErrorState
                            title="Could not load maintenance operations"
                            message={error}
                            onRetry={() => {
                                setError('');
                                setLoading(true);
                                void loadOverview();
                            }}
                            retrying={refreshing}
                        />
                    </div>
                ) : (
                    <>
                {error && (
                    <div className={styles.error} role="alert">
                        {error}
                    </div>
                )}

                {success && (
                    <div className={styles.success} role="status">
                        {success}
                    </div>
                )}

                {deepLinkNotice && (
                    <div className="luxDeepLinkBanner" role="status">
                        <span>{deepLinkNotice}</span>
                        <button
                            type="button"
                            className="luxDeepLinkResetBtn"
                            onClick={() => {
                                setDeepLinkNotice(null);
                                replaceQueryParams({ vehicleId: null, recordId: null, tab: null }, 'replace');
                            }}
                        >
                            Clear deep link
                        </button>
                    </div>
                )}

                {/* ================================================= */}
                {/* TABS & SEARCH / FILTER BAR                        */}
                {/* ================================================= */}
                <div className={styles.topControlsRow}>
                    <nav className={styles.tabs} role="tablist" aria-label="Maintenance views">
                        <button
                            type="button"
                            role="tab"
                            aria-selected={activeTab === 'active'}
                            className={`${styles.tabBtn} ${activeTab === 'active' ? styles.tabActive : ''}`}
                            onClick={() => handleTabChange('active')}
                        >
                            <Wrench size={14} aria-hidden="true" />
                            Active Maintenance
                            <span className={styles.tabBadge}>{overview.activeVehicles.length}</span>
                        </button>

                        {hasNeedsReview && (
                            <button
                                type="button"
                                role="tab"
                                aria-selected={activeTab === 'review'}
                                className={`${styles.tabBtn} ${activeTab === 'review' ? styles.tabActive : ''}`}
                                onClick={() => handleTabChange('review')}
                            >
                                <AlertCircle size={14} aria-hidden="true" />
                                Needs Review
                                <span className={styles.tabBadge}>
                                    {(overview.needsReviewVehicles ?? []).length}
                                </span>
                            </button>
                        )}

                        <button
                            type="button"
                            role="tab"
                            aria-selected={activeTab === 'history'}
                            className={`${styles.tabBtn} ${activeTab === 'history' ? styles.tabActive : ''}`}
                            onClick={() => handleTabChange('history')}
                        >
                            <HistoryIcon size={14} aria-hidden="true" />
                            History
                            <span className={styles.tabBadge}>{overview.history.length}</span>
                        </button>
                    </nav>
                </div>

                <div className={styles.toolbar}>
                    <div className={styles.searchBox}>
                        <Search className={styles.searchIcon} aria-hidden="true" />
                        <input
                            type="search"
                            aria-label="Search maintenance records"
                            className={styles.searchInput}
                            placeholder="Search by brand, model, license plate, or maintenance reason..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                        />
                        {searchQuery && (
                            <button
                                type="button"
                                className={styles.searchClear}
                                onClick={() => setSearchQuery('')}
                                aria-label="Clear search"
                            >
                                <X size={14} />
                            </button>
                        )}
                    </div>

                    {activeTab !== 'history' ? (
                        <div className={styles.filterSelectWrap}>
                            <AdminSelect
                                id="maint-filter-select"
                                ariaLabel="Filter maintenance view"
                                triggerSize="toolbar"
                                value={maintenanceFilter}
                                options={filterOptions}
                                onChange={(nextValue) =>
                                    handleFilterChange(
                                        nextValue as
                                            | 'all'
                                            | 'conflicts'
                                            | 'restricted'
                                            | 'legacy',
                                    )
                                }
                            />
                        </div>
                    ) : (
                        <>
                            <div className={styles.filterSelectWrap}>
                                <AdminSelect
                                    id="maint-history-sort"
                                    ariaLabel="Sort maintenance history"
                                    triggerSize="toolbar"
                                    value={historySort}
                                    options={[
                                        { value: 'newest', label: 'Sort: Newest Completed' },
                                        { value: 'longest', label: 'Sort: Longest Duration' },
                                        { value: 'vehicle_asc', label: 'Sort: Vehicle A–Z' },
                                    ]}
                                    onChange={(nextValue) => {
                                        setHistorySort(nextValue as 'newest' | 'longest' | 'vehicle_asc');
                                        setHistoryPage(1);
                                    }}
                                />
                            </div>
                            <input
                                type="date"
                                aria-label="Filter history from date"
                                className={styles.input}
                                style={{ width: 'auto', minHeight: 42 }}
                                value={historyFromDate}
                                onChange={(e) => {
                                    setHistoryFromDate(e.target.value);
                                    setHistoryPage(1);
                                }}
                            />
                            <input
                                type="date"
                                aria-label="Filter history to date"
                                className={styles.input}
                                style={{ width: 'auto', minHeight: 42 }}
                                min={historyFromDate || undefined}
                                value={historyToDate}
                                onChange={(e) => {
                                    setHistoryToDate(e.target.value);
                                    setHistoryPage(1);
                                }}
                            />
                        </>
                    )}
                </div>

                {/* ================================================= */}
                {/* TAB 1: ACTIVE MAINTENANCE LIST (DEFAULT VIEW)     */}
                {/* ================================================= */}
                {activeTab === 'active' && (
                    <section>
                        {loading ? (
                            <div className={styles.loadingStack} aria-label="Loading active maintenance">
                                <AppSkeleton height="72px" />
                                <AppSkeleton height="72px" />
                                <AppSkeleton height="72px" />
                            </div>
                        ) : overview.activeVehicles.length === 0 ? (
                            <div className={styles.emptyBox}>
                                <p className={styles.emptyTitle}>
                                    No active maintenance.
                                </p>
                                <button
                                    type="button"
                                    className={styles.primaryActionBtn}
                                    onClick={() => openStartModal()}
                                >
                                    <Plus size={15} />
                                    Add Maintenance
                                </button>
                            </div>
                        ) : filteredActiveVehicles.length === 0 ? (
                            <div className={styles.emptyBox}>
                                <p className={styles.emptyTitle}>
                                    No matches.
                                </p>
                                <button
                                    type="button"
                                    className={styles.secondaryActionBtn}
                                    onClick={() => {
                                        setSearchQuery('');
                                        setMaintenanceFilter('all');
                                    }}
                                >
                                    Reset filters
                                </button>
                            </div>
                        ) : (
                            <>
                                <div className={styles.desktopTableView}>
                                    <div className={styles.tableCard}>
                                        <div className={styles.tableWrapper}>
                                            <table className={styles.table}>
                                                <thead>
                                                    <tr>
                                                        <th className={`${styles.th} ${styles.colVehicle}`}>Vehicle</th>
                                                        <th className={`${styles.th} ${styles.colReason}`}>Reason</th>
                                                        <th className={`${styles.th} ${styles.colStarted}`}>Started</th>
                                                        <th className={`${styles.th} ${styles.colStatus}`}>Status / Flags</th>
                                                        <th className={`${styles.th} ${styles.thActions} ${styles.colActions}`}>
                                                            Actions
                                                        </th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {filteredActiveVehicles.map((vehicle) => (
                                                        <tr
                                                            key={vehicle.id}
                                                            data-maintenance-vehicle-id={vehicle.id}
                                                            className={styles.row}
                                                        >
                                                            <td>
                                                                {renderVehicleTableCell(vehicle, () =>
                                                                    openDetailsDrawer(vehicle, 'active'),
                                                                )}
                                                            </td>

                                                            <td>
                                                                <div className={styles.reasonCell}>
                                                                    <span
                                                                        className={styles.reasonPrimary}
                                                                        title={
                                                                            vehicle.activeMaintenance?.notes
                                                                                ? `${vehicle.activeMaintenance.reason} — ${vehicle.activeMaintenance.notes}`
                                                                                : vehicle.activeMaintenance?.reason ??
                                                                                  'Not recorded'
                                                                        }
                                                                    >
                                                                        {vehicle.activeMaintenance?.reason ??
                                                                            'Not recorded'}
                                                                    </span>
                                                                </div>
                                                            </td>

                                                            <td>
                                                                {vehicle.activeMaintenance ? (
                                                                    <div className={styles.startedCell}>
                                                                        <span>
                                                                            {formatMaintenanceDate(
                                                                                vehicle.activeMaintenance
                                                                                    .startedAt,
                                                                            )}
                                                                        </span>
                                                                        <span className={styles.startedSub}>
                                                                            By{' '}
                                                                            {
                                                                                vehicle.activeMaintenance
                                                                                    .startedByName
                                                                            }{' '}
                                                                            •{' '}
                                                                            {formatDurationSince(
                                                                                vehicle.activeMaintenance
                                                                                    .startedAt,
                                                                            )}
                                                                        </span>
                                                                    </div>
                                                                ) : (
                                                                    <div className={styles.startedCell}>
                                                                        <span className={styles.startedSub}>
                                                                            Unknown
                                                                        </span>
                                                                    </div>
                                                                )}
                                                            </td>

                                                            <td>{renderStatusFlags(vehicle)}</td>

                                                            <td className={styles.actionsCell}>
                                                                <div className={styles.actionGroup}>
                                                                    <button
                                                                        type="button"
                                                                        className={styles.tableActionBtn}
                                                                        onClick={() =>
                                                                            openDetailsDrawer(vehicle, 'active')
                                                                        }
                                                                    >
                                                                        <Eye size={14} aria-hidden="true" />
                                                                        Details
                                                                    </button>

                                                                    {vehicle.isManual && (
                                                                        <button
                                                                            type="button"
                                                                            className={styles.finishRowBtn}
                                                                            disabled={actionLoading}
                                                                            onClick={() =>
                                                                                openFinishModal(vehicle)
                                                                            }
                                                                        >
                                                                            <CheckCircle2 size={14} aria-hidden="true" />
                                                                            Finish Maintenance
                                                                        </button>
                                                                    )}
                                                                </div>
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                </div>

                                <div className={styles.responsiveCardList}>
                                    {filteredActiveVehicles.map((vehicle) =>
                                        renderMaintenanceCard(
                                            vehicle,
                                            () => openDetailsDrawer(vehicle, 'active'),
                                            vehicle.isManual
                                                ? () => openFinishModal(vehicle)
                                                : null,
                                            actionLoading,
                                        ),
                                    )}
                                </div>
                            </>
                        )}
                    </section>
                )}

                {/* ================================================= */}
                {/* TAB 2: NEEDS REVIEW (LEGACY MAINTENANCE STATES)   */}
                {/* ================================================= */}
                {hasNeedsReview && activeTab === 'review' && (
                    <section>
                        {loading ? (
                            <div className={styles.emptyBox}>
                                <p className={styles.emptySub}>
                                    Loading vehicles requiring review...
                                </p>
                            </div>
                        ) : (overview.needsReviewVehicles ?? []).length === 0 ? (
                            <div className={styles.emptyBox}>
                                <p className={styles.emptyTitle}>
                                    No legacy maintenance records requiring review.
                                </p>
                            </div>
                        ) : (
                            <>
                                <div className={styles.needsReviewNotice}>
                                    Marked Maintenance in Fleet without an open session. Existing holds are preserved.
                                </div>

                                {filteredNeedsReviewVehicles.length === 0 ? (
                                    <div className={styles.emptyBox}>
                                        <p className={styles.emptyTitle}>
                                            No vehicles in Needs Review match your search.
                                        </p>
                                        <button
                                            type="button"
                                            className={styles.secondaryActionBtn}
                                            onClick={() => setSearchQuery('')}
                                        >
                                            Reset search
                                        </button>
                                    </div>
                                ) : (
                                    <>
                                        <div className={styles.desktopTableView}>
                                            <div className={styles.tableCard}>
                                                <div className={styles.tableWrapper}>
                                                    <table className={styles.table}>
                                                        <thead>
                                                            <tr>
                                                                <th className={`${styles.th} ${styles.colVehicle}`}>Vehicle</th>
                                                                <th className={`${styles.th} ${styles.colReason}`}>Reason</th>
                                                                <th className={`${styles.th} ${styles.colStarted}`}>Started</th>
                                                                <th className={`${styles.th} ${styles.colStatus}`}>Status / Flags</th>
                                                                <th
                                                                    className={`${styles.th} ${styles.thActions} ${styles.colActions}`}
                                                                >
                                                                    Actions
                                                                </th>
                                                            </tr>
                                                        </thead>
                                                        <tbody>
                                                            {filteredNeedsReviewVehicles.map((vehicle) => (
                                                                <tr
                                                                    key={vehicle.id}
                                                                    data-maintenance-vehicle-id={vehicle.id}
                                                                    className={styles.row}
                                                                >
                                                                    <td>
                                                                        {renderVehicleTableCell(
                                                                            vehicle,
                                                                            () =>
                                                                                openDetailsDrawer(vehicle, 'review'),
                                                                        )}
                                                                    </td>

                                                                    <td>
                                                                        <span
                                                                            className={styles.reasonLegacy}
                                                                        >
                                                                            Legacy / Not recorded
                                                                        </span>
                                                                    </td>

                                                                    <td>
                                                                        <span className={styles.startedSub}>
                                                                            Unknown
                                                                        </span>
                                                                    </td>

                                                                    <td>{renderStatusFlags(vehicle)}</td>

                                                                    <td className={styles.actionsCell}>
                                                                        <div className={styles.actionGroup}>
                                                                            <button
                                                                                type="button"
                                                                                className={
                                                                                    styles.tableActionBtn
                                                                                }
                                                                                onClick={() =>
                                                                                    openDetailsDrawer(
                                                                                        vehicle,
                                                                                        'review',
                                                                                    )
                                                                                }
                                                                            >
                                                                                <Eye size={14} aria-hidden="true" />
                                                                                Details
                                                                            </button>
                                                                            <button
                                                                                type="button"
                                                                                className={
                                                                                    styles.finishRowBtn
                                                                                }
                                                                                disabled={actionLoading}
                                                                                onClick={() =>
                                                                                    openStartModal(vehicle.id)
                                                                                }
                                                                            >
                                                                                <Plus size={14} aria-hidden="true" />
                                                                                Assign Reason
                                                                            </button>
                                                                        </div>
                                                                    </td>
                                                                </tr>
                                                            ))}
                                                        </tbody>
                                                    </table>
                                                </div>
                                            </div>
                                        </div>

                                        <div className={styles.responsiveCardList}>
                                            {filteredNeedsReviewVehicles.map((vehicle) =>
                                                renderMaintenanceCard(
                                                    vehicle,
                                                    () => openDetailsDrawer(vehicle, 'review'),
                                                    null,
                                                    actionLoading,
                                                ),
                                            )}
                                        </div>
                                    </>
                                )}
                            </>
                        )}
                    </section>
                )}

                {/* ================================================= */}
                {/* TAB 3: COMPLETED MAINTENANCE HISTORY              */}
                {/* ================================================= */}
                {activeTab === 'history' && (
                    <section>
                        {loading ? (
                            <div className={styles.loadingStack} aria-label="Loading maintenance history">
                                <AppSkeleton height="72px" />
                                <AppSkeleton height="72px" />
                                <AppSkeleton height="72px" />
                            </div>
                        ) : overview.history.length === 0 ? (
                            <div className={styles.emptyBox}>
                                <p className={styles.emptyTitle}>
                                    No completed maintenance records yet.
                                </p>
                            </div>
                        ) : filteredHistory.length === 0 ? (
                            <div className={styles.emptyBox}>
                                <p className={styles.emptyTitle}>
                                    No completed maintenance records match your search.
                                </p>
                                <button
                                    type="button"
                                    className={styles.secondaryActionBtn}
                                    onClick={() => {
                                        setSearchQuery('');
                                        setHistoryFromDate('');
                                        setHistoryToDate('');
                                        setHistoryPage(1);
                                    }}
                                >
                                    Reset filters
                                </button>
                            </div>
                        ) : (
                            <>
                                <div className={styles.desktopTableView}>
                                    <div className={styles.tableCard}>
                                        <div className={styles.tableWrapper}>
                                            <table className={styles.table}>
                                                <thead>
                                                    <tr>
                                                        <th className={`${styles.th} ${styles.colVehicle}`}>Vehicle</th>
                                                        <th className={`${styles.th} ${styles.colReason}`}>Reason</th>
                                                        <th className={`${styles.th} ${styles.colStarted}`}>Started</th>
                                                        <th className={`${styles.th} ${styles.colStarted}`}>Completed</th>
                                                        <th className={`${styles.th} ${styles.colActions}`}>Status</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {pagedHistory.items.map((item) => (
                                                        <tr
                                                            key={item.id}
                                                            data-maintenance-record-id={item.id}
                                                            className={`${styles.row} ${styles.clickableRow}`}
                                                            onClick={() => openHistoryRecordDrawer(item)}
                                                        >
                                                            <td>
                                                                {renderVehicleTableCell(item, () =>
                                                                    openHistoryRecordDrawer(item),
                                                                )}
                                                            </td>

                                                            <td>
                                                                <div className={styles.reasonCell}>
                                                                    <span
                                                                        className={styles.reasonPrimary}
                                                                        title={
                                                                            item.completionNotes
                                                                                ? `${item.reason} — ${item.completionNotes}`
                                                                                : item.notes
                                                                                  ? `${item.reason} — ${item.notes}`
                                                                                  : item.reason
                                                                        }
                                                                    >
                                                                        {item.reason}
                                                                    </span>
                                                                    {(item.completionNotes || item.notes) && (
                                                                        <span className={styles.inlineNotesText}>
                                                                            {item.completionNotes
                                                                                ? `Completion: ${item.completionNotes}`
                                                                                : `Note: ${item.notes}`}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </td>

                                                            <td>
                                                                <div className={styles.startedCell}>
                                                                    <span>
                                                                        {formatMaintenanceDate(
                                                                            item.startedAt,
                                                                        )}
                                                                    </span>
                                                                    <span className={styles.startedSub}>
                                                                        By {item.startedByName}
                                                                    </span>
                                                                </div>
                                                            </td>

                                                            <td>
                                                                <div className={styles.startedCell}>
                                                                    <span>
                                                                        {formatMaintenanceDate(
                                                                            item.endedAt,
                                                                        )}
                                                                    </span>
                                                                    <span className={styles.startedSub}>
                                                                        By {item.endedByName ?? 'Admin'}
                                                                    </span>
                                                                </div>
                                                            </td>

                                                            <td>
                                                                <span className={styles.statusPillCompleted}>
                                                                    <span className={styles.statusDot} />
                                                                    Completed
                                                                </span>
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                </div>

                                <div className={styles.responsiveCardList}>
                                    {pagedHistory.items.map((item) => (
                                        <article
                                            key={item.id}
                                            data-maintenance-record-id={item.id}
                                            className={styles.mobileCard}
                                        >
                                            <div className={styles.mobileCardHeader}>
                                                {renderVehicleTableCell(item, () =>
                                                    openHistoryRecordDrawer(item),
                                                )}
                                            </div>
                                            <div className={styles.mobileCardGrid}>
                                                <div className={styles.mobileCardField}>
                                                    <span className={styles.mobileCardMetaLabel}>Reason</span>
                                                    <span className={styles.reasonPrimary}>{item.reason}</span>
                                                    {(item.completionNotes || item.notes) && (
                                                        <span className={styles.inlineNotesText}>
                                                            {item.completionNotes
                                                                ? `Completion: ${item.completionNotes}`
                                                                : `Note: ${item.notes}`}
                                                        </span>
                                                    )}
                                                </div>
                                                <div className={styles.mobileCardField}>
                                                    <span className={styles.mobileCardMetaLabel}>Started</span>
                                                    <div className={styles.startedCell}>
                                                        <span>{formatMaintenanceDate(item.startedAt)}</span>
                                                        <span className={styles.startedSub}>By {item.startedByName}</span>
                                                    </div>
                                                </div>
                                                <div className={styles.mobileCardField}>
                                                    <span className={styles.mobileCardMetaLabel}>Completed</span>
                                                    <div className={styles.startedCell}>
                                                        <span>{formatMaintenanceDate(item.endedAt)}</span>
                                                        <span className={styles.startedSub}>
                                                            By {item.endedByName ?? 'Admin'}
                                                        </span>
                                                    </div>
                                                </div>
                                            </div>
                                            <div className={styles.mobileCardActions}>
                                                <span className={styles.statusPillCompleted}>
                                                    <span className={styles.statusDot} />
                                                    Completed
                                                </span>
                                                <button
                                                    type="button"
                                                    className={styles.tableActionBtn}
                                                    onClick={() => openHistoryRecordDrawer(item)}
                                                >
                                                    <Eye size={14} aria-hidden="true" />
                                                    Inspect Vehicle
                                                </button>
                                            </div>
                                        </article>
                                    ))}
                                </div>

                                <AppPagination
                                    page={pagedHistory.page}
                                    totalPages={pagedHistory.totalPages}
                                    totalItems={pagedHistory.totalItems}
                                    startIndex={pagedHistory.startIndex}
                                    endIndex={pagedHistory.endIndex}
                                    itemLabel="records"
                                    ariaLabel="Maintenance history pagination"
                                    onPageChange={setHistoryPage}
                                />

                                {overview.history.length >= 100 && (
                                    <div className={styles.limitNotice} role="status">
                                        Displaying the most recent 100 completed maintenance logs returned by the server. Export CSV or inspect a specific vehicle dossier for full historical logs.
                                    </div>
                                )}
                            </>
                        )}
                    </section>
                )}
                    </>
                )}
            </div>

            {/* ===================================================== */}
            {/* SIDE DRAWER: MAINTENANCE DETAILS                      */}
            {/* ===================================================== */}
            {detailsVehicle && (
                <>
                    <div
                        className={styles.backdrop}
                        onClick={closeDetailsDrawer}
                        aria-hidden="true"
                    />
                    <aside
                        className={styles.drawer}
                        role="dialog"
                        aria-modal="true"
                        aria-label="Maintenance Details"
                    >
                        <div className={styles.overlayHeader}>
                            <div>
                                <span className={styles.eyebrow}>MAINTENANCE DETAILS</span>
                                <h2 className={styles.overlayTitle}>
                                    {detailsVehicle.brandName} {detailsVehicle.modelName} ({detailsVehicle.manufactureYear})
                                </h2>
                                <div className={styles.overlayHeaderBadges}>
                                    <span className={styles.plateBadge}>{detailsVehicle.licensePlate}</span>
                                    <span className={styles.statusPillMaintenance}>
                                        <span className={styles.statusDot} />
                                        {detailsVehicle.status}
                                    </span>
                                </div>
                            </div>

                            <button
                                type="button"
                                className={styles.closeBtn}
                                onClick={closeDetailsDrawer}
                                aria-label="Close details drawer"
                            >
                                <X size={16} />
                            </button>
                        </div>

                        <div className={styles.overlayBody}>
                            {/* VEHICLE SECTION */}
                            <div className={styles.sectionCard}>
                                <h3 className={styles.sectionTitle}>Vehicle</h3>
                                <VehicleIdentity
                                    vehicleId={detailsVehicle.id}
                                    brandName={detailsVehicle.brandName}
                                    modelName={detailsVehicle.modelName}
                                    brandLogoUrl={detailsVehicle.brandLogoUrl}
                                    imageUrl={detailsVehicle.imageUrl}
                                    licensePlate={detailsVehicle.licensePlate}
                                    year={detailsVehicle.manufactureYear}
                                    variant="drawer"
                                />
                            </div>

                            {/* MAINTENANCE SECTION */}
                            <div className={styles.sectionCard}>
                                <h3 className={styles.sectionTitle}>
                                    <Wrench size={13} /> Maintenance Session
                                </h3>
                                {detailsVehicle.isManual && detailsVehicle.activeMaintenance ? (
                                    <div className={styles.detailGrid}>
                                        <div className={styles.detailItem}>
                                            <span className={styles.detailLabel}>Reason</span>
                                            <span className={styles.detailValue}>
                                                {detailsVehicle.activeMaintenance.reason}
                                            </span>
                                        </div>
                                        <div className={styles.detailItem}>
                                            <span className={styles.detailLabel}>Duration Since Start</span>
                                            <span className={styles.detailValue}>
                                                <Clock size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                                                {formatDurationSince(detailsVehicle.activeMaintenance.startedAt)}
                                            </span>
                                        </div>
                                        <div className={styles.detailItem}>
                                            <span className={styles.detailLabel}>Started At</span>
                                            <span className={styles.detailValue}>
                                                {formatMaintenanceDate(
                                                    detailsVehicle.activeMaintenance.startedAt,
                                                )}
                                            </span>
                                        </div>
                                        <div className={styles.detailItem}>
                                            <span className={styles.detailLabel}>Responsible Admin</span>
                                            <span className={styles.detailValue}>
                                                {detailsVehicle.activeMaintenance.startedByName}
                                            </span>
                                        </div>
                                        {detailsVehicle.activeMaintenance.notes && (
                                            <div className={styles.detailItem} style={{ gridColumn: '1 / -1' }}>
                                                <span className={styles.detailLabel}>Notes</span>
                                                <span className={styles.detailValue}>
                                                    {detailsVehicle.activeMaintenance.notes}
                                                </span>
                                            </div>
                                        )}
                                    </div>
                                ) : (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                        <span className={styles.legacyTag}>
                                            Existing Maintenance — No Manual Record
                                        </span>
                                        <div className={styles.detailGrid}>
                                            <div className={styles.detailItem}>
                                                <span className={styles.detailLabel}>Reason</span>
                                                <span className={styles.detailValue}>Not recorded</span>
                                            </div>
                                            <div className={styles.detailItem}>
                                                <span className={styles.detailLabel}>Start Date/Time</span>
                                                <span className={styles.detailValue}>Unknown</span>
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            className={styles.secondaryActionBtn}
                                            style={{ alignSelf: 'flex-start', marginTop: 4 }}
                                            onClick={() => openStartModal(detailsVehicle.id)}
                                        >
                                            <Plus size={14} /> Put Vehicle in Maintenance
                                        </button>
                                    </div>
                                )}

                                {detailsVehicle.otherActiveBlocks.length > 0 && (
                                    <div className={styles.warningBox} style={{ marginTop: 6 }}>
                                        <strong>Independent Active Restrictions:</strong>
                                        <span>
                                            {detailsVehicle.otherActiveBlocks
                                                .map(formatRestrictionLabel)
                                                .join(', ')}
                                            . Finishing manual maintenance will not override independent restrictions.
                                        </span>
                                    </div>
                                )}
                            </div>

                            {/* AFFECTED RESERVATIONS SECTION */}
                            <div className={styles.sectionCard}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                    <h3 className={styles.sectionTitle}>
                                        <AlertCircle size={13} /> Affected Reservations
                                    </h3>
                                    <Link
                                        href={adminReservationUrl({ vehicleId: detailsVehicle.id })}
                                        className={styles.secondaryActionBtn}
                                    >
                                        Vehicle Reservations <ExternalLink size={12} />
                                    </Link>
                                </div>

                                {detailsLoading ? (
                                    <span className={styles.historyMeta}>Checking reservations...</span>
                                ) : detailsError ? (
                                    <div className={styles.dangerBox} role="alert">
                                        {detailsError}
                                    </div>
                                ) : detailsSummary && detailsSummary.affectedReservations.length > 0 ? (
                                    <ul className={styles.reservationList}>
                                        {detailsSummary.affectedReservations.map((res) => (
                                            <li key={res.id} className={styles.reservationItem}>
                                                <Link
                                                    href={adminReservationUrl({ reservationId: res.id })}
                                                    className="luxEntityLink"
                                                    style={{ flex: 1, minWidth: 0 }}
                                                >
                                                    <strong>#{res.id.slice(0, 8).toUpperCase()}</strong> •{' '}
                                                    {res.customerName}
                                                    <div className={styles.historyMeta}>
                                                        {formatAdminDate(res.pickupAt)} → {formatAdminDate(res.returnAt)}
                                                    </div>
                                                </Link>
                                                <span className={styles.plateBadge}>
                                                    {res.status.toUpperCase()}
                                                </span>
                                            </li>
                                        ))}
                                    </ul>
                                ) : (
                                    <span className={styles.historyMeta}>
                                        No future or current reservations affected for this vehicle.
                                    </span>
                                )}
                            </div>

                            {/* VEHICLE MAINTENANCE HISTORY */}
                            <div className={styles.sectionCard}>
                                <h3 className={styles.sectionTitle}>
                                    <HistoryIcon size={13} /> Vehicle Maintenance History
                                </h3>
                                {detailsLoading ? (
                                    <span className={styles.historyMeta}>Loading history...</span>
                                ) : detailsSummary && detailsSummary.history.length > 0 ? (
                                    <ul className={styles.historyList}>
                                        {detailsSummary.history.map((entry) => (
                                            <li key={entry.id} className={styles.historyItem}>
                                                <div className={styles.historyTop}>
                                                    <span>{entry.reason}</span>
                                                    <span>
                                                        {entry.endedAt ? 'Completed' : 'Active'}
                                                    </span>
                                                </div>
                                                {entry.notes && (
                                                    <span className={styles.historyMeta}>
                                                        Note: {entry.notes}
                                                    </span>
                                                )}
                                                {entry.completionNotes && (
                                                    <span className={styles.historyMeta}>
                                                        Completion: {entry.completionNotes}
                                                    </span>
                                                )}
                                                <span className={styles.historyMeta}>
                                                    {formatMaintenanceDate(entry.startedAt)} →{' '}
                                                    {entry.endedAt
                                                        ? formatMaintenanceDate(entry.endedAt)
                                                        : 'Ongoing'}
                                                </span>
                                                <span className={styles.historyMeta}>
                                                    Started by {entry.startedByName}
                                                    {entry.endedByName ? ` • Completed by ${entry.endedByName}` : ''}
                                                </span>
                                            </li>
                                        ))}
                                    </ul>
                                ) : (
                                    <span className={styles.historyMeta}>
                                        No recorded manual maintenance sessions for this vehicle.
                                    </span>
                                )}
                            </div>
                        </div>

                        <div className={styles.overlayFooter}>
                            <Link
                                href={`/vehicles/${detailsVehicle.id}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={styles.secondaryActionBtn}
                            >
                                Public Listing <ExternalLink size={12} />
                            </Link>
                            <Link
                                href={adminAvailabilityUrl({ vehicleId: detailsVehicle.id })}
                                className={styles.secondaryActionBtn}
                            >
                                Availability Calendar
                            </Link>
                            <Link
                                href={adminVehicleUrl(detailsVehicle.id, { action: 'inspect' })}
                                className={styles.secondaryActionBtn}
                            >
                                Open in Fleet Management
                            </Link>

                            {detailsVehicle.isManual && (
                                <button
                                    type="button"
                                    className={styles.primaryActionBtn}
                                    disabled={actionLoading}
                                    onClick={() => openFinishModal(detailsVehicle)}
                                >
                                    <CheckCircle2 size={15} />
                                    Finish Maintenance
                                </button>
                            )}
                        </div>
                    </aside>
                </>
            )}

            {/* ===================================================== */}
            {/* MODAL: PUT VEHICLE IN MAINTENANCE                     */}
            {/* ===================================================== */}
            {startModalOpen && (
                <>
                    <div
                        className={styles.modalBackdrop}
                        onClick={() => !actionLoading && setStartModalOpen(false)}
                        aria-hidden="true"
                    />
                    <div
                        className={styles.modal}
                        role="dialog"
                        aria-modal="true"
                        aria-label="Put Vehicle in Maintenance"
                    >
                        <div className={styles.overlayHeader}>
                            <div>
                                <span className={styles.eyebrow}>MANUAL MAINTENANCE CONTROL</span>
                                <h2 className={styles.overlayTitle}>Put Vehicle in Maintenance</h2>
                            </div>
                            <button
                                type="button"
                                className={styles.closeBtn}
                                disabled={actionLoading}
                                onClick={() => setStartModalOpen(false)}
                                aria-label="Close modal"
                            >
                                <X size={16} />
                            </button>
                        </div>

                        <form onSubmit={handleConfirmStartMaintenance}>
                            <div className={styles.overlayBody}>
                                {startModalError && (
                                    <div className={styles.modalErrorAlert} role="alert">
                                        {startModalError}
                                    </div>
                                )}
                                <div className={styles.field}>
                                    <label htmlFor="maint-vehicle-filter">Search Vehicle</label>
                                    <input
                                        id="maint-vehicle-filter"
                                        type="search"
                                        className={styles.input}
                                        placeholder="Filter by brand, model, or license plate..."
                                        value={vehicleSearchFilter}
                                        onChange={(e) => setVehicleSearchFilter(e.target.value)}
                                        disabled={actionLoading}
                                    />
                                </div>

                                <div className={styles.field}>
                                    <label htmlFor="maint-vehicle-select">Vehicle *</label>
                                    <AdminSelect
                                        id="maint-vehicle-select"
                                        ariaLabel="Vehicle"
                                        value={selectedVehicleId}
                                        options={vehicleSelectOptions}
                                        placeholder="Select an existing vehicle..."
                                        emptyMessage="No matching vehicles available."
                                        disabled={actionLoading}
                                        onChange={(nextId) => setSelectedVehicleId(nextId)}
                                    />
                                </div>

                                <div className={styles.field}>
                                    <label htmlFor="maint-reason-select">Reason *</label>
                                    <AdminSelect
                                        id="maint-reason-select"
                                        ariaLabel="Maintenance reason"
                                        value={selectedReason}
                                        options={reasonSelectOptions}
                                        disabled={actionLoading}
                                        onChange={(nextReason) => setSelectedReason(nextReason)}
                                    />
                                </div>

                                {selectedReason === 'Other' && (
                                    <div className={styles.field}>
                                        <label htmlFor="maint-custom-reason">Custom Reason *</label>
                                        <input
                                            id="maint-custom-reason"
                                            type="text"
                                            className={styles.input}
                                            required
                                            minLength={3}
                                            maxLength={200}
                                            placeholder="Specify maintenance reason..."
                                            value={customReason}
                                            onChange={(e) => setCustomReason(e.target.value)}
                                            disabled={actionLoading}
                                        />
                                    </div>
                                )}

                                <div className={styles.field}>
                                    <label htmlFor="maint-notes">Optional Notes</label>
                                    <textarea
                                        id="maint-notes"
                                        className={styles.textarea}
                                        maxLength={1000}
                                        placeholder="Short description or operational context (optional)..."
                                        value={startNotes}
                                        onChange={(e) => setStartNotes(e.target.value)}
                                        disabled={actionLoading}
                                    />
                                </div>

                                {previewLoading && (
                                    <span className={styles.historyMeta}>
                                        Checking active rentals and reservations...
                                    </span>
                                )}

                                {previewError && selectedVehicleId && !previewLoading && (
                                    <div className={styles.dangerBox} role="alert">
                                        <strong>Could not verify upcoming reservations:</strong>
                                        <span>{previewError}</span>
                                    </div>
                                )}

                                {hasActiveRentalConflict && (
                                    <div className={styles.dangerBox} role="alert">
                                        <strong>
                                            Active rental conflict.
                                        </strong>
                                        <span>
                                            Complete or settle the active rental in Returns before scheduling maintenance.
                                        </span>
                                    </div>
                                )}

                                {!hasActiveRentalConflict &&
                                    selectedVehiclePreview &&
                                    selectedVehiclePreview.otherActiveBlocks.length > 0 && (
                                        <div className={styles.warningBox} role="status">
                                            <strong>Independent Active Restrictions:</strong>
                                            <span>
                                                {selectedVehiclePreview.otherActiveBlocks
                                                    .map(formatRestrictionLabel)
                                                    .join(', ')}
                                                . These restrictions remain independent and will not be cleared automatically when manual maintenance finishes.
                                            </span>
                                        </div>
                                    )}

                                {!hasActiveRentalConflict && previewAffectedReservations.length > 0 && (
                                    <div className={styles.warningBox} role="status">
                                        <strong>
                                            Warning: This vehicle has existing reservations that may be affected.
                                        </strong>
                                        <ul className={styles.reservationList}>
                                            {previewAffectedReservations.map((res) => (
                                                <li key={res.id} className={styles.reservationItem}>
                                                    <Link
                                                        href={adminReservationUrl({ reservationId: res.id })}
                                                        className="luxEntityLink"
                                                        style={{ flex: 1, minWidth: 0 }}
                                                    >
                                                        <strong>#{res.id.slice(0, 8).toUpperCase()}</strong> •{' '}
                                                        {formatAdminDate(res.pickupAt)} → {formatAdminDate(res.returnAt)}
                                                    </Link>
                                                    <span className={styles.plateBadge}>
                                                        {res.status.toUpperCase()}
                                                    </span>
                                                </li>
                                            ))}
                                        </ul>
                                        <AdminCheckbox
                                            id="maint-ack-reservations"
                                            checked={acknowledgeReservations}
                                            onChange={setAcknowledgeReservations}
                                            disabled={actionLoading}
                                            tone="warning"
                                            label="I acknowledge these existing reservations (they will remain intact and will not be automatically cancelled)."
                                        />
                                    </div>
                                )}
                            </div>

                            <div className={styles.overlayFooter}>
                                <button
                                    type="button"
                                    className={styles.secondaryActionBtn}
                                    disabled={actionLoading}
                                    onClick={() => setStartModalOpen(false)}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className={styles.primaryActionBtn}
                                    disabled={
                                        actionLoading ||
                                        previewLoading ||
                                        !selectedVehicleId ||
                                        Boolean(previewError) ||
                                        !selectedVehiclePreview ||
                                        hasActiveRentalConflict ||
                                        (previewAffectedReservations.length > 0 &&
                                            !acknowledgeReservations)
                                    }
                                >
                                    <Wrench size={15} />
                                    {actionLoading ? 'Confirming...' : 'Confirm Maintenance'}
                                </button>
                            </div>
                        </form>
                    </div>
                </>
            )}

            {/* ===================================================== */}
            {/* DIALOG: FINISH MAINTENANCE                            */}
            {/* ===================================================== */}
            {finishTarget && (
                <>
                    <div
                        className={styles.modalBackdrop}
                        onClick={() => !actionLoading && setFinishTarget(null)}
                        aria-hidden="true"
                    />
                    <div
                        className={styles.modal}
                        role="dialog"
                        aria-modal="true"
                        aria-label="Finish Maintenance"
                    >
                        <div className={styles.overlayHeader}>
                            <div>
                                <span className={styles.eyebrow}>RELEASE CONFIRMATION</span>
                                <h2 className={styles.overlayTitle}>
                                    Finish Maintenance — {finishTarget.licensePlate}
                                </h2>
                            </div>
                            <button
                                type="button"
                                className={styles.closeBtn}
                                disabled={actionLoading}
                                onClick={() => setFinishTarget(null)}
                                aria-label="Close dialog"
                            >
                                <X size={16} />
                            </button>
                        </div>

                        <form onSubmit={handleConfirmFinishMaintenance}>
                            <div className={styles.overlayBody}>
                                {finishModalError && (
                                    <div className={styles.modalErrorAlert} role="alert">
                                        {finishModalError}
                                    </div>
                                )}
                                <div className={styles.sectionCard}>
                                    <VehicleIdentity
                                        vehicleId={finishTarget.id}
                                        brandName={finishTarget.brandName}
                                        modelName={finishTarget.modelName}
                                        brandLogoUrl={finishTarget.brandLogoUrl}
                                        imageUrl={finishTarget.imageUrl}
                                        licensePlate={finishTarget.licensePlate}
                                        year={finishTarget.manufactureYear}
                                        subtitle={<span>{finishTarget.activeMaintenance?.reason ?? 'Maintenance'}</span>}
                                        variant="compact"
                                        size="md"
                                    />
                                </div>

                                {finishTarget.otherActiveBlocks.length > 0 && (
                                    <div className={styles.warningBox}>
                                        <strong>Independent Restriction Active:</strong>
                                        <span>
                                            This vehicle also has:{' '}
                                            {finishTarget.otherActiveBlocks
                                                .map(formatRestrictionLabel)
                                                .join(', ')}
                                            . Completing manual maintenance will close only the manual maintenance session and preserve independent safety restrictions.
                                        </span>
                                    </div>
                                )}

                                <AdminCheckbox
                                    id="maint-repairs-confirmed"
                                    checked={repairsConfirmed}
                                    onChange={setRepairsConfirmed}
                                    disabled={actionLoading}
                                    label="Repairs/service completed."
                                />

                                <AdminCheckbox
                                    id="maint-safety-confirmed"
                                    checked={safetyChecksConfirmed}
                                    onChange={setSafetyChecksConfirmed}
                                    disabled={actionLoading}
                                    label="Vehicle safety checks passed."
                                />

                                <div className={styles.field}>
                                    <label htmlFor="maint-completion-notes">
                                        Optional Final Notes
                                    </label>
                                    <textarea
                                        id="maint-completion-notes"
                                        className={styles.textarea}
                                        maxLength={1000}
                                        placeholder="Optional completion notes..."
                                        value={completionNotes}
                                        onChange={(e) => setCompletionNotes(e.target.value)}
                                        disabled={actionLoading}
                                    />
                                </div>
                            </div>

                            <div className={styles.overlayFooter}>
                                <button
                                    type="button"
                                    className={styles.secondaryActionBtn}
                                    disabled={actionLoading}
                                    onClick={() => setFinishTarget(null)}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className={styles.primaryActionBtn}
                                    disabled={
                                        actionLoading ||
                                        !repairsConfirmed ||
                                        !safetyChecksConfirmed
                                    }
                                >
                                    <ShieldCheck size={15} />
                                    {actionLoading ? 'Completing...' : 'Confirm Completion'}
                                </button>
                            </div>
                        </form>
                    </div>
                </>
            )}
        </main>
    );
}
