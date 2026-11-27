'use client';

import Link from 'next/link';
import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { Download, RefreshCw, X } from 'lucide-react';
import styles from './rentals.module.css';
import { useToast } from '@/components/toast';
import { useAdminStepUp } from '@/components/admin/AdminStepUpProvider';
import { AdminSelect } from '@/components/admin-controls';
import { AppAlert, AppEmptyState, AppErrorState, AppPagination, AppSkeleton } from '@/components/ui';
import { VehicleIdentity } from '@/components/vehicles/VehicleIdentity';
import {
  downloadBlobFile,
  downloadCsv,
  formatAdminDateTime,
  formatAdminNumber,
  formatCsvDateTime,
  formatEnumLabel,
  paginateItems,
} from '@/lib/admin-utils';
import { readApiError } from '@/lib/error-messages';
import { describeActivation, requestAutoActivation } from '@/lib/auto-activate';
import { SearchParamsSync, useSyncedSearchQuery } from '@/components/SearchParamsSync';
import {
  adminCustomerUrl,
  adminFinanceUrl,
  adminHistoryUrl,
  adminReservationUrl,
  adminReturnUrl,
  adminVehicleUrl,
  cleanSafeId,
  replaceQueryParams,
  scrollAndHighlightElement,
} from '@/lib/deep-links';

interface RentalExtensionItem {
  id: string;
  oldReturnAt: string;
  newReturnAt: string;
  additionalAmount: string;
  reason: string | null;
  createdAt: string;
}

interface Rental {
  id: string;
  contractNumber: string;
  reservationId?: string;
  reservationNumber: string;
  customerId?: string;
  customerName: string;
  vehicleName: string;
  licensePlate: string;
  vehicleId?: string;
  brandId?: string | null;
  brandName?: string | null;
  modelName?: string | null;
  brandLogoUrl?: string | null;
  imageUrl?: string | null;
  vehicleYear?: number | null;
  status: 'active' | 'returned' | 'closed' | string;
  startedAt: string;
  expectedReturnAt: string;
  returnedAt?: string | null;
  pickupMileageKm?: number | null;
  pickupFuelLevelPct?: number | null;
  pickupCondition?: string | null;
  assignedAgencyName?: string | null;
  returnReference?: string | null;
  returnStatus?: string | null;
  preparationStatus?: string | null;
  operationalReady?: boolean | null;
  extensions?: RentalExtensionItem[];
  isOverdue: boolean;
  notes?: string | null;
}

interface Reservation {
  id: string;
  reservationNumber: string;
  status: string;
  pickupAt: string;
  returnAt: string;
  vehicleId: string;
  customerId: string;
  pickupLocation?: string | null;
  customerName?: string | null;
  vehicleName?: string | null;
  brandId?: string | null;
  brandName?: string | null;
  modelName?: string | null;
  brandLogoUrl?: string | null;
  imageUrl?: string | null;
  vehicleYear?: number | null;
  licensePlate?: string | null;
  depositAmount: string;
  totalAmount: string;
}

const PAGE_SIZE = 12;

export default function AdminRentalsPage() {
  const toast = useToast();
  const { ensureVerified } = useAdminStepUp();
  const initialQuery = useSyncedSearchQuery();
  const [urlQuery, setUrlQuery] = useState(initialQuery);
  const [rentals, setRentals] = useState<Rental[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [userRole, setUserRole] = useState<string>('admin');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [resWarning, setResWarning] = useState('');
  const [success, setSuccess] = useState('');
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [statusFilter, setStatusFilter] = useState<'all' | 'overdue' | 'returned' | 'closed'>('all');
  const [sortBy, setSortBy] = useState<'deadline_asc' | 'started_desc' | 'contract_asc'>('deadline_asc');
  const [page, setPage] = useState(1);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [activating, setActivating] = useState(false);
  const [downloadingContractId, setDownloadingContractId] = useState<string | null>(null);
  const [focusedRentalId, setFocusedRentalId] = useState<string | null>(null);
  const [deepLinkNotice, setDeepLinkNotice] = useState<{
    message: string;
    reservationId?: string;
    reservationStatus?: string;
    vehicleId?: string;
    customerId?: string;
  } | null>(null);

  const handleQueryChange = useCallback((next: string) => {
    setUrlQuery(next);
  }, []);

  const refresh = useCallback(async () => {
    const [rentalResult, reservationResult, meResult] = await Promise.allSettled([
      fetch('/api/admin/rentals', { cache: 'no-store' }),
      fetch('/api/admin/reservations', { cache: 'no-store' }),
      fetch('/api/auth/me', { cache: 'no-store' }),
    ]);

    if (rentalResult.status !== 'fulfilled' || !rentalResult.value.ok) {
      const failedRes = rentalResult.status === 'fulfilled' ? rentalResult.value : null;
      if (failedRes) {
        const parsed = await readApiError(failedRes, 'Unable to load active rentals.');
        throw new Error(parsed.message);
      }
      throw new Error('Unable to load active rentals.');
    }

    const rentalData = await rentalResult.value.json();
    setRentals(Array.isArray(rentalData) ? rentalData : []);

    if (reservationResult.status === 'fulfilled' && reservationResult.value.ok) {
      const reservationData = await reservationResult.value.json();
      setReservations(Array.isArray(reservationData) ? reservationData : []);
      setResWarning('');
    } else {
      setResWarning('Linked upcoming reservations could not be loaded cleanly; rental custody data remains live.');
    }

    if (meResult.status === 'fulfilled' && meResult.value.ok) {
      const me = (await meResult.value.json().catch(() => null)) as { role?: string; user?: { role?: string } } | null;
      const resolvedRole = me?.user?.role ?? me?.role;
      if (resolvedRole) setUserRole(resolvedRole);
    }
  }, []);

  const loadRentals = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      setError('');
      try {
        await refresh();
        setNowMs(Date.now());
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Unable to load active rentals.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [refresh],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadRentals(false);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadRentals]);

  const activeRentals = useMemo(() => rentals.filter((r) => r.status === 'active'), [rentals]);
  const returnedRentals = useMemo(() => rentals.filter((r) => r.status === 'returned'), [rentals]);
  const closedRentals = useMemo(() => rentals.filter((r) => r.status === 'closed'), [rentals]);

  const upcomingConfirmed = useMemo(() => {
    return reservations.filter((r) => r.status === 'confirmed');
  }, [reservations]);

  const dueSoonConfirmed = useMemo(() => {
    const horizon = nowMs + 24 * 60 * 60 * 1000;
    return upcomingConfirmed.filter((r) => Date.parse(r.pickupAt) <= horizon);
  }, [upcomingConfirmed, nowMs]);

  async function handleAutoActivate() {
    const ok = await ensureVerified({ actionLabel: 'Auto-sync active rentals' });
    if (!ok) return;
    setActivating(true);
    setError('');
    setSuccess('');
    try {
      const outcome = await requestAutoActivation((input, init) => fetch(input, init));
      if (!outcome.ok) {
        setError(outcome.message);
        toast.error(outcome.message, 'Auto-Activation Failed');
        return;
      }

      const message = describeActivation(outcome.activatedCount);
      setSuccess(message);
      if (outcome.activatedCount > 0) {
        toast.success(message, 'Auto-Activation');
      } else {
        toast.info(message, 'Auto-Activation');
      }

      try {
        await refresh();
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Unable to reload rentals');
      }
    } finally {
      setActivating(false);
    }
  }

  async function handleDownloadContract(rental: Rental) {
    setDownloadingContractId(rental.id);
    const result = await downloadBlobFile(
      `/api/admin/operations/finance/${encodeURIComponent(rental.id)}/documents/contract`,
      `${rental.contractNumber || rental.reservationNumber}-contract.pdf`,
    );
    setDownloadingContractId(null);
    if (!result.ok) {
      toast.error(result.message, result.title);
    }
  }

  const reservationByNumber = useMemo(() => {
    const map = new Map<string, Reservation>();
    reservations.forEach((res) => {
      map.set(res.reservationNumber.toUpperCase(), res);
    });
    return map;
  }, [reservations]);

  const urlParams = useMemo(() => new URLSearchParams(urlQuery), [urlQuery]);
  const rawRentalId = urlParams.get('rentalId');
  const rawReservationId = urlParams.get('reservationId');
  const rawFocus = urlParams.get('focus');
  const rawVehicleFilter = urlParams.get('vehicleId');
  const rawCustomerFilter = urlParams.get('customerId');
  const rawFilterParam = urlParams.get('filter');
  const safeVehicleFilter = cleanSafeId(rawVehicleFilter);
  const safeCustomerFilter = cleanSafeId(rawCustomerFilter);

  useEffect(() => {
    if (loading) return;
    let highlightTimer: number | undefined;
    const syncTimer = window.setTimeout(() => {
      if (rawFilterParam === 'overdue' || rawFilterParam === 'all' || rawFilterParam === 'returned' || rawFilterParam === 'closed') {
        setStatusFilter(rawFilterParam);
      }

      if (rawRentalId || rawReservationId || rawFocus) {
        let matchedRental: Rental | undefined;
        let matchedRes: Reservation | undefined;

        if (rawRentalId) {
          const safeRentalId = cleanSafeId(rawRentalId);
          if (!safeRentalId) {
            setFocusedRentalId(null);
            setDeepLinkNotice({
              message: `Invalid rental identifier "${rawRentalId}". Showing active rentals instead.`,
            });
            return;
          }
          matchedRental = rentals.find((r) => r.id === safeRentalId);
          if (!matchedRental) {
            matchedRes = reservations.find((r) => r.id === safeRentalId);
          }
        } else if (rawReservationId) {
          const safeResId = cleanSafeId(rawReservationId);
          if (!safeResId) {
            setFocusedRentalId(null);
            setDeepLinkNotice({
              message: `Invalid reservation identifier "${rawReservationId}".`,
            });
            return;
          }
          matchedRental = rentals.find((r) => r.reservationId === safeResId);
          matchedRes = reservations.find((res) => res.id === safeResId);
          if (!matchedRental && matchedRes) {
            matchedRental = rentals.find(
              (r) => r.reservationNumber.toUpperCase() === matchedRes?.reservationNumber.toUpperCase(),
            );
          }
        } else if (rawFocus) {
          const normalizedFocus = rawFocus.trim().toUpperCase();
          matchedRental = rentals.find(
            (r) => r.reservationNumber.toUpperCase() === normalizedFocus || r.contractNumber.toUpperCase() === normalizedFocus,
          );
          if (!matchedRental) {
            matchedRes = reservations.find(
              (res) => res.reservationNumber.toUpperCase() === normalizedFocus,
            );
          }
        }

        if (matchedRental) {
          setDeepLinkNotice(null);
          setSearch('');
          if (matchedRental.status === 'returned') setStatusFilter('returned');
          else if (matchedRental.status === 'closed') setStatusFilter('closed');
          else setStatusFilter('all');
          setFocusedRentalId(matchedRental.id);
          const targetId = matchedRental.id;
          highlightTimer = window.setTimeout(() => {
            scrollAndHighlightElement(`[data-rental-id="${targetId}"]`);
          }, 120);
          return;
        }

        setFocusedRentalId(null);
        if (matchedRes) {
          setDeepLinkNotice({
            message: `Reservation ${matchedRes.reservationNumber} is currently "${formatEnumLabel(matchedRes.status)}" and does not have an open rental contract yet.`,
            reservationId: matchedRes.id,
            reservationStatus: matchedRes.status,
          });
        } else {
          setDeepLinkNotice({
            message: 'The requested rental record could not be found.',
          });
        }
        return;
      }

      if (rawVehicleFilter || rawCustomerFilter) {
        if ((rawVehicleFilter && !safeVehicleFilter) || (rawCustomerFilter && !safeCustomerFilter)) {
          setFocusedRentalId(null);
          setDeepLinkNotice({ message: 'Invalid filter identifier in URL.' });
          return;
        }
        const scoped = activeRentals.filter((r) => {
          const linked = reservationByNumber.get(r.reservationNumber.toUpperCase());
          const vId = r.vehicleId ?? linked?.vehicleId;
          const cId = r.customerId ?? linked?.customerId;
          if (safeVehicleFilter && vId !== safeVehicleFilter) return false;
          if (safeCustomerFilter && cId !== safeCustomerFilter) return false;
          return true;
        });
        if (scoped.length === 0) {
          setFocusedRentalId(null);
          setDeepLinkNotice({
            message: 'No active custody rentals currently match the requested vehicle or customer.',
            vehicleId: safeVehicleFilter ?? undefined,
            customerId: safeCustomerFilter ?? undefined,
          });
        } else {
          setDeepLinkNotice(null);
          setFocusedRentalId(scoped[0].id);
          const firstId = scoped[0].id;
          highlightTimer = window.setTimeout(() => {
            scrollAndHighlightElement(`[data-rental-id="${firstId}"]`);
          }, 120);
        }
        return;
      }

      setFocusedRentalId(null);
      setDeepLinkNotice(null);
    }, 0);
    return () => {
      window.clearTimeout(syncTimer);
      if (highlightTimer) window.clearTimeout(highlightTimer);
    };
  }, [
    loading,
    activeRentals,
    rentals,
    reservations,
    reservationByNumber,
    rawRentalId,
    rawReservationId,
    rawFocus,
    rawVehicleFilter,
    rawCustomerFilter,
    rawFilterParam,
    safeVehicleFilter,
    safeCustomerFilter,
  ]);

  const filteredRentals = useMemo(() => {
    const base = rentals.filter((r) => {
      if (statusFilter === 'all' && r.status !== 'active') return false;
      if (statusFilter === 'overdue' && (r.status !== 'active' || !r.isOverdue)) return false;
      if (statusFilter === 'returned' && r.status !== 'returned') return false;
      if (statusFilter === 'closed' && r.status !== 'closed') return false;

      const linked = reservationByNumber.get(r.reservationNumber.toUpperCase());
      const vId = r.vehicleId ?? linked?.vehicleId;
      const cId = r.customerId ?? linked?.customerId;
      if (safeVehicleFilter && vId !== safeVehicleFilter) return false;
      if (safeCustomerFilter && cId !== safeCustomerFilter) return false;
      if (!deferredSearch.trim()) return true;
      const term = deferredSearch.toLowerCase().trim();
      const text = `${r.contractNumber} ${r.reservationNumber} ${r.customerName} ${r.vehicleName} ${r.licensePlate} ${r.assignedAgencyName ?? ''}`.toLowerCase();
      return text.includes(term);
    });

    return base.sort((a, b) => {
      if (sortBy === 'contract_asc') {
        return a.contractNumber.localeCompare(b.contractNumber);
      }
      if (sortBy === 'started_desc') {
        return Date.parse(b.startedAt) - Date.parse(a.startedAt);
      }
      return Date.parse(a.expectedReturnAt) - Date.parse(b.expectedReturnAt);
    });
  }, [
    rentals,
    statusFilter,
    deferredSearch,
    sortBy,
    reservationByNumber,
    safeVehicleFilter,
    safeCustomerFilter,
  ]);

  const paged = useMemo(
    () => paginateItems(filteredRentals, page, PAGE_SIZE),
    [filteredRentals, page],
  );

  const overdueCount = activeRentals.filter((r) => r.isOverdue).length;

  function handleExportCsv() {
    const today = new Date().toISOString().slice(0, 10);
    const ok = downloadCsv(
      `luxecars-rentals-${statusFilter}-${today}.csv`,
      [
        'Contract #',
        'Reservation #',
        'Status',
        'Overdue',
        'Customer',
        'Vehicle',
        'Plate',
        'Agency',
        'Started At',
        'Scheduled Return',
        'Returned At',
        'Handover Mileage (km)',
        'Pickup Fuel (%)',
        'Operational Ready',
        'Notes',
      ],
      filteredRentals.map((r) => [
        r.contractNumber,
        r.reservationNumber,
        formatEnumLabel(r.status),
        r.isOverdue,
        r.customerName,
        r.vehicleName,
        r.licensePlate,
        r.assignedAgencyName ?? '',
        formatCsvDateTime(r.startedAt),
        formatCsvDateTime(r.expectedReturnAt),
        formatCsvDateTime(r.returnedAt),
        r.pickupMileageKm ?? '',
        r.pickupFuelLevelPct ?? '',
        r.operationalReady === null || r.operationalReady === undefined ? '' : r.operationalReady,
        r.notes ?? '',
      ]),
    );
    if (ok) {
      toast.success(`Exported ${filteredRentals.length} rental contract(s).`, 'Export Complete');
    } else {
      toast.info('No matching rental contracts to export.', 'Nothing to Export');
    }
  }

  return (
    <main className={styles.page}>
      <SearchParamsSync onQueryChange={handleQueryChange} />

      <div className={styles.header}>
        <div>
          <span className={styles.eyebrow}>
            <Link href="/admin">Dashboard</Link> · Custody
          </span>
          <h1 className={styles.title}>
            Active <em>Rentals</em>
          </h1>
        </div>

        <div className={styles.headerActions}>
          <button
            type="button"
            onClick={() => void loadRentals(true)}
            disabled={loading || refreshing}
            className={styles.secondaryButton}
          >
            <RefreshCw size={14} aria-hidden="true" />
            <span>{refreshing ? 'Refreshing…' : 'Refresh'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredRentals.length === 0}
            className={styles.secondaryButton}
          >
            <Download size={14} aria-hidden="true" />
            <span>Export CSV</span>
          </button>

          {userRole === 'admin' && (
            <button
              type="button"
              onClick={() => void handleAutoActivate()}
              disabled={activating}
              className={styles.refreshButton}
              title="Synchronize confirmed reservations whose pickup time has arrived"
            >
              {activating ? 'Synchronizing...' : 'Auto-Sync Active Rentals'}
            </button>
          )}
        </div>
      </div>

      <div className={styles.summaryGrid}>
        <button
          type="button"
          className={`${styles.summaryCard} ${styles.summaryCardBtn} ${statusFilter === 'all' ? styles.summaryCardSelected : ''}`}
          onClick={() => {
            setStatusFilter('all');
            setPage(1);
          }}
        >
          <span className={styles.summaryLabel}>Active On Road</span>
          <span className={styles.summaryValue}>{activeRentals.length}</span>
        </button>
        <button
          type="button"
          className={`${styles.summaryCard} ${styles.summaryCardBtn} ${statusFilter === 'overdue' ? styles.summaryCardSelected : ''}`}
          onClick={() => {
            setStatusFilter('overdue');
            setPage(1);
          }}
        >
          <span className={styles.summaryLabel}>Overdue For Return</span>
          <span
            className={styles.summaryValue}
            style={{ color: overdueCount > 0 ? 'var(--admin-danger-ink)' : 'inherit' }}
          >
            {overdueCount}
          </span>
        </button>
        <button
          type="button"
          className={`${styles.summaryCard} ${styles.summaryCardBtn} ${statusFilter === 'returned' ? styles.summaryCardSelected : ''}`}
          onClick={() => {
            setStatusFilter('returned');
            setPage(1);
          }}
        >
          <span className={styles.summaryLabel}>Returned / Awaiting Prep</span>
          <span className={styles.summaryValue}>{returnedRentals.length}</span>
        </button>
        <Link href="/admin/reservations?status=confirmed" className={styles.summaryCard}>
          <span className={styles.summaryLabel}>Confirmed Due Within 24h</span>
          <span className={styles.summaryValue}>
            {dueSoonConfirmed.length}
            <small className={styles.summarySub}> / {upcomingConfirmed.length} total</small>
          </span>
        </Link>
      </div>

      {resWarning && (
        <div style={{ marginBottom: '14px' }}>
          <AppAlert tone="warning">{resWarning}</AppAlert>
        </div>
      )}
      {error && rentals.length > 0 && (
        <div style={{ marginBottom: '16px' }}>
          <AppAlert tone="error">{error}</AppAlert>
        </div>
      )}
      {success && (
        <div style={{ marginBottom: '16px' }}>
          <AppAlert tone="success">{success}</AppAlert>
        </div>
      )}

      {deepLinkNotice && (
        <div className="luxDeepLinkBanner" role="status">
          <span>{deepLinkNotice.message}</span>
          <div className="luxQuickLinksRow" style={{ marginTop: 0 }}>
            {deepLinkNotice.reservationId && (
              <Link
                href={adminReservationUrl({ reservationId: deepLinkNotice.reservationId })}
                className="luxQuickLinkChip"
              >
                Open Reservation Dossier →
              </Link>
            )}
            {deepLinkNotice.reservationId && deepLinkNotice.reservationStatus === 'completed' && (
              <Link
                href={adminHistoryUrl({ reservationId: deepLinkNotice.reservationId })}
                className="luxQuickLinkChip"
              >
                View History →
              </Link>
            )}
            {deepLinkNotice.vehicleId && (
              <Link
                href={adminVehicleUrl(deepLinkNotice.vehicleId, { action: 'inspect' })}
                className="luxQuickLinkChip"
              >
                Open Vehicle Dossier →
              </Link>
            )}
            {deepLinkNotice.customerId && (
              <Link
                href={adminCustomerUrl(deepLinkNotice.customerId)}
                className="luxQuickLinkChip"
              >
                Open Customer CRM →
              </Link>
            )}
            <button
              type="button"
              className="luxDeepLinkResetBtn"
              onClick={() => {
                setDeepLinkNotice(null);
                setFocusedRentalId(null);
                replaceQueryParams(
                  {
                    rentalId: null,
                    reservationId: null,
                    focus: null,
                    vehicleId: null,
                    customerId: null,
                    filter: null,
                  },
                  'replace',
                );
              }}
            >
              Show all active rentals
            </button>
          </div>
        </div>
      )}

      {!deepLinkNotice && (safeVehicleFilter || safeCustomerFilter) && (
        <div className="luxDeepLinkBanner" role="status">
          <span>
            Scoped to {safeVehicleFilter ? 'selected vehicle' : 'selected customer'} active rentals.
          </span>
          <button
            type="button"
            className="luxDeepLinkResetBtn"
            onClick={() => {
              setFocusedRentalId(null);
              replaceQueryParams({ vehicleId: null, customerId: null }, 'replace');
            }}
          >
            Clear scope filter
          </button>
        </div>
      )}

      <div className={styles.toolbar}>
        <div className={styles.searchWrap}>
          <input
            type="text"
            className={styles.searchInput}
            placeholder="Search rentals…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          {search && (
            <button
              type="button"
              className={styles.searchClearBtn}
              aria-label="Clear search"
              onClick={() => {
                setSearch('');
                setPage(1);
              }}
            >
              <X size={14} aria-hidden="true" />
            </button>
          )}
        </div>

        <div className={styles.filterPills}>
          <button
            type="button"
            className={`${styles.pill} ${statusFilter === 'all' ? styles.pillActive : ''}`}
            onClick={() => {
              setStatusFilter('all');
              setPage(1);
            }}
          >
            All Active ({activeRentals.length})
          </button>
          <button
            type="button"
            className={`${styles.pill} ${statusFilter === 'overdue' ? styles.pillActive : ''}`}
            onClick={() => {
              setStatusFilter('overdue');
              setPage(1);
            }}
          >
            Overdue ({overdueCount})
          </button>
          <button
            type="button"
            className={`${styles.pill} ${statusFilter === 'returned' ? styles.pillActive : ''}`}
            onClick={() => {
              setStatusFilter('returned');
              setPage(1);
            }}
          >
            Returned ({returnedRentals.length})
          </button>
          <button
            type="button"
            className={`${styles.pill} ${statusFilter === 'closed' ? styles.pillActive : ''}`}
            onClick={() => {
              setStatusFilter('closed');
              setPage(1);
            }}
          >
            Closed ({closedRentals.length})
          </button>
        </div>

        <div style={{ minWidth: 190 }}>
          <AdminSelect
            ariaLabel="Sort rentals"
            triggerSize="toolbar"
            value={sortBy}
            onChange={(val) =>
              setSortBy(val as 'deadline_asc' | 'started_desc' | 'contract_asc')
            }
            options={[
              { value: 'deadline_asc', label: 'Return deadline (soonest)' },
              { value: 'started_desc', label: 'Started at (newest)' },
              { value: 'contract_asc', label: 'Contract number (A–Z)' },
            ]}
          />
        </div>
      </div>

      {loading ? (
        <div style={{ display: 'grid', gap: '12px' }}>
          <AppSkeleton height="128px" />
          <AppSkeleton height="128px" />
          <AppSkeleton height="128px" />
        </div>
      ) : error && rentals.length === 0 ? (
        <AppErrorState
          title="Could not load active rentals"
          message={error}
          onRetry={() => void loadRentals(false)}
        />
      ) : filteredRentals.length === 0 ? (
        <AppEmptyState
          title="No rentals"
          message="Clear filters."
          action={
            search || statusFilter !== 'all' ? (
              <button
                type="button"
                className={styles.secondaryButton}
                onClick={() => {
                  setSearch('');
                  setStatusFilter('all');
                }}
              >
                Reset filters
              </button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className={styles.rentalList}>
            {paged.items.map((r) => {
              const matchingRes = reservationByNumber.get(r.reservationNumber.toUpperCase());
              const effectiveResId = r.reservationId ?? matchingRes?.id;
              const effectiveVehicleId = r.vehicleId ?? matchingRes?.vehicleId;
              const effectiveCustomerId = r.customerId ?? matchingRes?.customerId;

              return (
                <article
                  key={r.id}
                  data-rental-id={r.id}
                  data-deep-link-highlight={focusedRentalId === r.id ? 'true' : undefined}
                  className={styles.card}
                >
                  <div className={styles.cardHeader}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', minWidth: 0 }}>
                      <span className={styles.contractNumber}>
                        {r.contractNumber}
                        {r.assignedAgencyName ? ` · ${r.assignedAgencyName}` : ''}
                      </span>
                      <VehicleIdentity
                        variant="compact"
                        size="md"
                        vehicleId={effectiveVehicleId}
                        brandName={r.brandName ?? matchingRes?.brandName}
                        modelName={r.modelName ?? matchingRes?.modelName}
                        vehicleName={r.vehicleName}
                        brandLogoUrl={r.brandLogoUrl ?? matchingRes?.brandLogoUrl}
                        imageUrl={r.imageUrl ?? matchingRes?.imageUrl}
                        year={r.vehicleYear ?? matchingRes?.vehicleYear}
                        licensePlate={r.licensePlate ?? matchingRes?.licensePlate}
                        href={effectiveVehicleId ? adminVehicleUrl(effectiveVehicleId, { action: 'inspect' }) : undefined}
                      />
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      {effectiveResId ? (
                        <Link
                          href={adminReservationUrl({ reservationId: effectiveResId })}
                          className={`${styles.resNumber} luxEntityLink`}
                        >
                          Ref: {r.reservationNumber}
                        </Link>
                      ) : (
                        <span className={styles.resNumber}>Ref: {r.reservationNumber}</span>
                      )}
                      <span
                        className={
                          r.isOverdue
                            ? styles.badgeOverdue
                            : r.status === 'active'
                              ? styles.badgeActive
                              : styles.badgeNeutral
                        }
                      >
                        {r.isOverdue
                          ? '● Overdue Return'
                          : r.status === 'active'
                            ? '● Active Rental'
                            : `● ${formatEnumLabel(r.status)}`}
                      </span>
                    </div>
                  </div>

                  <div className={styles.grid}>
                    <div>
                      <span className={styles.label}>Customer</span>
                      <strong className={styles.val}>
                        {effectiveCustomerId ? (
                          <Link
                            href={adminCustomerUrl(effectiveCustomerId)}
                            className="luxEntityLink"
                          >
                            {r.customerName}
                          </Link>
                        ) : (
                          r.customerName
                        )}
                      </strong>
                    </div>

                    <div>
                      <span className={styles.label}>License Plate &amp; Mileage</span>
                      <strong className={styles.valMono}>
                        {r.licensePlate || '—'}
                        {r.pickupMileageKm != null ? ` · ${formatAdminNumber(r.pickupMileageKm)} km` : ''}
                      </strong>
                    </div>

                    <div>
                      <span className={styles.label}>Rental Started</span>
                      <strong className={styles.val}>{formatAdminDateTime(r.startedAt)}</strong>
                    </div>

                    <div>
                      <span className={styles.label}>Scheduled Return Deadline</span>
                      <strong className={r.isOverdue ? styles.valOverdue : styles.val}>
                        {formatAdminDateTime(r.expectedReturnAt)}
                      </strong>
                    </div>
                  </div>

                  <div className={styles.cardFooter} style={{ flexWrap: 'wrap', gap: '10px', justifyContent: 'space-between' }}>
                    <div className="luxQuickLinksRow" style={{ marginTop: 0 }}>
                      {effectiveResId && (
                        <>
                          <Link
                            href={adminReservationUrl({ reservationId: effectiveResId })}
                            className="luxQuickLinkChip"
                          >
                            Reservation Dossier →
                          </Link>
                          <Link
                            href={adminFinanceUrl({ reservationId: effectiveResId })}
                            className="luxQuickLinkChip"
                          >
                            Finance Ledger →
                          </Link>
                        </>
                      )}
                      <button
                        type="button"
                        className="luxQuickLinkChip"
                        onClick={() => void handleDownloadContract(r)}
                        disabled={downloadingContractId === r.id}
                      >
                        {downloadingContractId === r.id ? 'Downloading…' : 'Contract PDF ↓'}
                      </button>
                    </div>

                    {r.status === 'active' && (
                      <Link
                        href={
                          effectiveResId
                            ? adminReturnUrl({ reservationId: effectiveResId, action: 'settle' })
                            : `/admin/returns?focus=${encodeURIComponent(r.reservationNumber)}&action=settle`
                        }
                        className={styles.returnButton}
                      >
                        Confirm Return &amp; Settle Deposit →
                      </Link>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          <AppPagination
            page={paged.page}
            totalPages={paged.totalPages}
            totalItems={paged.totalItems}
            startIndex={paged.startIndex}
            endIndex={paged.endIndex}
            itemLabel="rentals"
            ariaLabel="Active rentals pagination"
            onPageChange={setPage}
          />
        </>
      )}
    </main>
  );
}
