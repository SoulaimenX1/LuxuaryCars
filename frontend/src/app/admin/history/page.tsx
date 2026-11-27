'use client';

import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Download, RefreshCw, Shield, X } from 'lucide-react';
import styles from './history.module.css';
import { AdminSelect } from '@/components/admin-controls';
import { AppAlert, AppEmptyState, AppErrorState, AppPagination, AppSkeleton } from '@/components/ui';
import { VehicleIdentity } from '@/components/vehicles/VehicleIdentity';
import { buildAdminVehicleIdentityMap } from '@/lib/vehicle-identity';
import {
  downloadCsv,
  formatAdminCurrency,
  formatAdminDate,
  formatAdminDateTime,
  formatCsvAmount,
  formatCsvDate,
  formatCsvDateTime,
  formatEnumLabel,
  paginateItems,
} from '@/lib/admin-utils';
import { readApiError } from '@/lib/error-messages';
import { SearchParamsSync, useSyncedSearchQuery } from '@/components/SearchParamsSync';
import {
  adminCustomerUrl,
  adminFinanceUrl,
  adminReservationUrl,
  adminVehicleUrl,
  cleanSafeId,
  replaceQueryParams,
  scrollAndHighlightElement,
} from '@/lib/deep-links';

interface Reservation {
  id: string;
  reservationNumber: string;
  vehicleId: string;
  customerId: string;
  customerName?: string | null;
  pickupAt: string;
  returnAt: string;
  rentalDays: number;
  dailyPrice: string;
  depositAmount: string;
  totalAmount: string;
  status: string;
  createdAt: string;
  pickupLocation?: string | null;
  paymentDeadlineAt?: string | null;
  paidAt?: string | null;
  decisionReason?: string | null;
  returnConfirmedAt?: string | null;
  depositRefundStatus?: string | null;
  depositRefundedAmount?: string | null;
  depositRetainedAmount?: string | null;
  depositRetentionReason?: string | null;
  stripeRefundId?: string | null;
  vehicleName?: string | null;
  brandId?: string | null;
  brandName?: string | null;
  modelName?: string | null;
  brandLogoUrl?: string | null;
  categoryName?: string | null;
  licensePlate?: string | null;
  vehicleYear?: number | null;
  imageUrl?: string | null;
}

interface Vehicle {
  id: string;
  brandId?: string;
  brandName: string;
  modelName: string;
  brandLogoUrl?: string | null;
  licensePlate?: string;
  manufactureYear?: number;
  categoryName?: string | null;
  imageUrl?: string | null;
}

interface Customer {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
}

interface AuditLogRow {
  id: string;
  actorId: string | null;
  actorName: string | null;
  actorEmail: string | null;
  actorRole: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  ipAddress: string | null;
  createdAt: string;
  newValues: Record<string, unknown> | null;
}

type HistoryStatusFilter =
  | 'all'
  | 'completed'
  | 'cancelled_unpaid'
  | 'cancelled'
  | 'rejected'
  | 'expired'
  | 'no_show';

const PAGE_SIZE = 12;
const AUDIT_PAGE_SIZE = 25;

function formatHistoryStatus(status: string): string {
  switch (status) {
    case 'completed':
      return 'Completed';
    case 'cancelled_unpaid':
      return 'Cancelled — Unpaid';
    case 'cancelled':
      return 'Cancelled';
    case 'rejected':
      return 'Rejected';
    case 'expired':
      return 'Expired';
    case 'no_show':
      return 'No Show';
    default:
      return formatEnumLabel(status);
  }
}

function defaultReleaseNote(status: string): string {
  switch (status) {
    case 'cancelled':
      return 'Cancelled by customer or administrator';
    case 'cancelled_unpaid':
      return 'Unpaid reservation auto-cancelled after hold window';
    case 'expired':
      return 'Payment hold window expired';
    case 'no_show':
      return 'Customer did not collect vehicle within check-in window';
    default:
      return 'Reservation closed';
  }
}

export default function AdminHistoryPage() {
  const fallbackQuery = useSyncedSearchQuery();
  const [urlQuery, setUrlQuery] = useState<string>(fallbackQuery);
  const effectiveQuery = urlQuery || fallbackQuery;
  const [deepLinkNotice, setDeepLinkNotice] = useState<string | null>(null);
  const [activeReservationAltId, setActiveReservationAltId] = useState<string | null>(null);

  const [section, setSection] = useState<'reservations' | 'audit'>('reservations');
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState<HistoryStatusFilter>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'amount_desc'>('newest');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [page, setPage] = useState(1);

  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditPage, setAuditPage] = useState(0);
  const [auditSearch, setAuditSearch] = useState('');
  const [auditEntityFilter, setAuditEntityFilter] = useState('all');
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState('');
  const [auditForbidden, setAuditForbidden] = useState(false);

  const loadHistory = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const [resRes, vehRes, custRes] = await Promise.all([
        fetch('/api/admin/reservations', { cache: 'no-store' }),
        fetch('/api/admin/vehicles', { cache: 'no-store' }),
        fetch('/api/admin/customers', { cache: 'no-store' }),
      ]);

      if (!resRes.ok) {
        const parsed = await readApiError(resRes, 'Unable to load reservation history.');
        throw new Error(parsed.message);
      }
      const resData = await resRes.json();
      setReservations(Array.isArray(resData) ? resData : []);

      let vehicleList: Vehicle[] = [];
      if (vehRes.ok) {
        const vData = await vehRes.json();
        const payload = Array.isArray(vData) ? { vehicles: vData } : vData;
        const idMap = buildAdminVehicleIdentityMap(payload);
        vehicleList = Array.from(idMap.values()).map((v) => ({
          id: v.vehicleId || '',
          brandId: v.brandId ?? undefined,
          brandName: v.brandName || '',
          modelName: v.modelName || '',
          brandLogoUrl: v.brandLogoUrl ?? null,
          licensePlate: v.licensePlate ?? undefined,
          manufactureYear: v.year ?? undefined,
          categoryName: v.categoryName ?? null,
          imageUrl: v.imageUrl ?? null,
        }));
      } else if (vehRes.status === 401 || vehRes.status === 403) {
        const catRes = await fetch('/api/vehicles/catalog', { cache: 'no-store' });
        if (catRes.ok) {
          const vData = await catRes.json();
          vehicleList = Array.isArray(vData) ? vData : [];
        }
      }
      setVehicles(vehicleList);
      if (custRes.ok) {
        const cData = await custRes.json();
        setCustomers(Array.isArray(cData) ? cData : []);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to load reservation history.';
      setError(msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const loadAuditLogs = useCallback(async () => {
    setAuditLoading(true);
    setAuditError('');
    setAuditForbidden(false);
    try {
      const qs = new URLSearchParams({
        page: String(auditPage),
        limit: String(AUDIT_PAGE_SIZE),
        ...(auditEntityFilter !== 'all' ? { entityType: auditEntityFilter } : {}),
        ...(auditSearch.trim() ? { search: auditSearch.trim() } : {}),
      });
      const res = await fetch(`/api/admin/security/audit-logs?${qs.toString()}`, {
        cache: 'no-store',
      });
      if (res.status === 403) {
        setAuditForbidden(true);
        setAuditLogs([]);
        setAuditTotal(0);
        return;
      }
      if (!res.ok) {
        const parsed = await readApiError(res, 'Unable to load system audit logs.');
        throw new Error(parsed.message);
      }
      const data = (await res.json()) as { logs?: AuditLogRow[]; total?: number };
      setAuditLogs(Array.isArray(data.logs) ? data.logs : []);
      setAuditTotal(Number(data.total ?? 0));
    } catch (caught) {
      setAuditError(
        caught instanceof Error ? caught.message : 'Unable to load system audit logs.',
      );
    } finally {
      setAuditLoading(false);
    }
  }, [auditPage, auditEntityFilter, auditSearch]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadHistory(false);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadHistory]);

  useEffect(() => {
    if (section !== 'audit') return;
    const timer = window.setTimeout(() => {
      void loadAuditLogs();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [section, loadAuditLogs]);

  const vehicleMap = useMemo(() => {
    const map = new Map<string, Vehicle>();
    vehicles.forEach((v) => map.set(v.id, v));
    return map;
  }, [vehicles]);

  const customerMap = useMemo(() => {
    const map = new Map<string, Customer>();
    customers.forEach((c) => map.set(c.id, c));
    return map;
  }, [customers]);

  const historyReservations = useMemo(() => {
    return reservations.filter((r) =>
      ['completed', 'cancelled_unpaid', 'cancelled', 'rejected', 'expired', 'no_show'].includes(
        r.status,
      ),
    );
  }, [reservations]);

  const urlParams = useMemo(() => new URLSearchParams(effectiveQuery), [effectiveQuery]);
  const filterCustomerId = cleanSafeId(urlParams.get('customerId'));
  const filterVehicleId = cleanSafeId(urlParams.get('vehicleId'));

  useEffect(() => {
    if (loading || error) return;
    let frameTimer: number | undefined;
    const syncTimer = window.setTimeout(() => {
      const params = new URLSearchParams(effectiveQuery);
      const statusParam = params.get('status')?.trim();
      if (
        statusParam &&
        ['all', 'completed', 'cancelled_unpaid', 'cancelled', 'rejected', 'expired', 'no_show'].includes(
          statusParam,
        )
      ) {
        setStatusFilter(statusParam as HistoryStatusFilter);
      }

      const rawReservationId = params.get('reservationId');
      const reservationId = cleanSafeId(rawReservationId);
      const rawCustomerId = params.get('customerId');
      const customerId = cleanSafeId(rawCustomerId);
      const rawVehicleId = params.get('vehicleId');
      const vehicleId = cleanSafeId(rawVehicleId);

      if (
        (rawReservationId && !reservationId) ||
        (rawCustomerId && !customerId) ||
        (rawVehicleId && !vehicleId)
      ) {
        setActiveReservationAltId(null);
        setDeepLinkNotice('The requested history link identifier is invalid.');
        return;
      }

      if (reservationId) {
        const archived = historyReservations.find((r) => r.id === reservationId);
        if (archived) {
          setSection('reservations');
          setActiveReservationAltId(null);
          setDeepLinkNotice(null);
          setStatusFilter('all');
          setSearch('');
          frameTimer = window.setTimeout(() => {
            scrollAndHighlightElement(
              `article[data-history-reservation-id="${CSS.escape(archived.id)}"]`,
            );
          }, 120);
          return;
        }

        const activeRes = reservations.find((r) => r.id === reservationId);
        if (activeRes) {
          setActiveReservationAltId(activeRes.id);
          setDeepLinkNotice(
            `Reservation ${activeRes.reservationNumber} is currently "${formatEnumLabel(activeRes.status)}" and is not an archived terminal record.`,
          );
        } else {
          setActiveReservationAltId(null);
          setDeepLinkNotice(`Archived reservation ID "${reservationId}" was not found.`);
        }
        return;
      }

      setActiveReservationAltId(null);
      if (customerId || vehicleId) {
        const matches = historyReservations.filter(
          (r) =>
            (!customerId || r.customerId === customerId) &&
            (!vehicleId || r.vehicleId === vehicleId),
        );
        if (matches.length === 0) {
          setDeepLinkNotice('No archived terminal reservations found for this selection.');
        } else {
          setDeepLinkNotice(null);
        }
        return;
      }

      setDeepLinkNotice(null);
    }, 0);
    return () => {
      window.clearTimeout(syncTimer);
      if (frameTimer) window.clearTimeout(frameTimer);
    };
  }, [effectiveQuery, loading, error, reservations, historyReservations]);

  const stats = useMemo(() => {
    const completed = historyReservations.filter((r) => r.status === 'completed');
    const cancelledUnpaid = historyReservations.filter((r) => r.status === 'cancelled_unpaid');
    const cancelledVoluntary = historyReservations.filter((r) => r.status === 'cancelled');
    const rejected = historyReservations.filter((r) => r.status === 'rejected');
    const expired = historyReservations.filter((r) => r.status === 'expired');
    const noShow = historyReservations.filter((r) => r.status === 'no_show');
    const totalRefunded = completed.reduce(
      (sum, r) => sum + (Number(r.depositRefundedAmount) || 0),
      0,
    );
    const totalRetained = completed.reduce(
      (sum, r) => sum + (Number(r.depositRetainedAmount) || 0),
      0,
    );

    return {
      completedCount: completed.length,
      cancelledUnpaidCount: cancelledUnpaid.length,
      cancelledCount: cancelledVoluntary.length,
      rejectedCount: rejected.length,
      expiredCount: expired.length,
      noShowCount: noShow.length,
      totalRefunded,
      totalRetained,
    };
  }, [historyReservations]);

  const filtered = useMemo(() => {
    const list = historyReservations.filter((r) => {
      if (filterCustomerId && r.customerId !== filterCustomerId) return false;
      if (filterVehicleId && r.vehicleId !== filterVehicleId) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (fromDate && r.createdAt.slice(0, 10) < fromDate) return false;
      if (toDate && r.createdAt.slice(0, 10) > toDate) return false;

      if (deferredSearch.trim()) {
        const term = deferredSearch.toLowerCase().trim();
        const v = vehicleMap.get(r.vehicleId);
        const c = customerMap.get(r.customerId);
        const text = `${r.reservationNumber} ${v?.brandName ?? r.brandName ?? ''} ${v?.modelName ?? r.modelName ?? ''} ${v?.licensePlate ?? r.licensePlate ?? ''} ${r.vehicleName ?? ''} ${r.customerName ?? ''} ${c?.firstName ?? ''} ${c?.lastName ?? ''} ${c?.email ?? ''}`.toLowerCase();
        if (!text.includes(term)) return false;
      }

      return true;
    });

    return list.sort((a, b) => {
      if (sortBy === 'oldest') {
        return Date.parse(a.createdAt) - Date.parse(b.createdAt);
      }
      if (sortBy === 'amount_desc') {
        return Number(b.totalAmount) - Number(a.totalAmount);
      }
      return Date.parse(b.createdAt) - Date.parse(a.createdAt);
    });
  }, [
    filterCustomerId,
    filterVehicleId,
    historyReservations,
    statusFilter,
    fromDate,
    toDate,
    deferredSearch,
    sortBy,
    vehicleMap,
    customerMap,
  ]);

  const paged = useMemo(() => paginateItems(filtered, page, PAGE_SIZE), [filtered, page]);

  function handleExportCsv() {
    if (section === 'audit') {
      downloadCsv(
        `luxecars-audit-logs-page-${auditPage + 1}-${new Date().toISOString().slice(0, 10)}.csv`,
        ['Timestamp', 'Action', 'Entity Type', 'Entity ID', 'Actor Email', 'IP Address'],
        auditLogs.map((log) => [
          formatCsvDateTime(log.createdAt),
          formatEnumLabel(log.action),
          formatEnumLabel(log.entityType),
          log.entityId ?? '',
          log.actorEmail || log.actorName || 'System',
          log.ipAddress ?? '',
        ]),
      );
      return;
    }

    downloadCsv(
      `luxecars-reservation-history-${statusFilter}-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Reservation #',
        'Status',
        'Customer',
        'Vehicle',
        'Plate',
        'Pickup Date',
        'Return Date',
        'Days',
        'Rental Total (EUR)',
        'Deposit (EUR)',
        'Refunded (EUR)',
        'Retained (EUR)',
        'Created At',
      ],
      filtered.map((r) => {
        const v = vehicleMap.get(r.vehicleId);
        const c = customerMap.get(r.customerId);
        const cName = c
          ? `${c.firstName} ${c.lastName}`
          : r.customerName?.trim() || `Customer ${r.customerId.slice(0, 8)}`;
        return [
          r.reservationNumber,
          formatHistoryStatus(r.status),
          cName,
          [v?.brandName ?? r.brandName, v?.modelName ?? r.modelName].filter(Boolean).join(' '),
          v?.licensePlate ?? r.licensePlate ?? '',
          formatCsvDate(r.pickupAt),
          formatCsvDate(r.returnAt),
          r.rentalDays,
          formatCsvAmount(r.totalAmount),
          formatCsvAmount(r.depositAmount),
          formatCsvAmount(r.depositRefundedAmount || 0),
          formatCsvAmount(r.depositRetainedAmount || 0),
          formatCsvDateTime(r.createdAt),
        ];
      }),
    );
  }

  return (
    <main className={styles.page}>
      <SearchParamsSync onQueryChange={setUrlQuery} />

      <div className={styles.headerBlock}>
        <div>
          <span className={styles.eyebrow}>
            <Link href="/admin">Dashboard</Link> · Ledger
          </span>
          <h1 className={styles.title}>
            History &amp; <em>Logs</em>
          </h1>
        </div>

        <div className={styles.headerActions}>
          <button
            type="button"
            className={styles.headerActionBtn}
            onClick={() =>
              section === 'audit' ? void loadAuditLogs() : void loadHistory(true)
            }
            disabled={loading || refreshing || auditLoading}
          >
            <RefreshCw size={14} aria-hidden="true" />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            className={styles.headerActionBtn}
            onClick={handleExportCsv}
            disabled={section === 'audit' ? auditLogs.length === 0 : filtered.length === 0}
          >
            <Download size={14} aria-hidden="true" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      <div className={styles.sectionSwitcher} role="tablist" aria-label="History mode">
        <button
          type="button"
          role="tab"
          aria-selected={section === 'reservations'}
          className={`${styles.filterPill} ${section === 'reservations' ? styles.filterPillActive : ''}`}
          onClick={() => setSection('reservations')}
        >
          Reservation Archive ({historyReservations.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={section === 'audit'}
          className={`${styles.filterPill} ${section === 'audit' ? styles.filterPillActive : ''}`}
          onClick={() => setSection('audit')}
        >
          <Shield size={13} aria-hidden="true" />
          <span>Audit Logs</span>
        </button>
      </div>

      {section === 'reservations' ? (
        <>
          {deepLinkNotice && (
            <div className="luxDeepLinkBanner" role="status">
              <span>{deepLinkNotice}</span>
              <div className="luxDeepLinkBannerActions">
                {activeReservationAltId && (
                  <Link
                    href={adminReservationUrl({ reservationId: activeReservationAltId })}
                    className="luxDeepLinkResetBtn"
                  >
                    Open Active Reservation →
                  </Link>
                )}
                <button
                  type="button"
                  className="luxDeepLinkResetBtn"
                  onClick={() => {
                    setDeepLinkNotice(null);
                    setActiveReservationAltId(null);
                    replaceQueryParams({
                      reservationId: null,
                      customerId: null,
                      vehicleId: null,
                      status: null,
                    });
                  }}
                >
                  Show All History
                </button>
              </div>
            </div>
          )}

          {!deepLinkNotice && (filterCustomerId || filterVehicleId) && (
            <div className="luxDeepLinkBanner" role="status">
              <span>
                Scoped to archived records for{' '}
                {filterCustomerId ? 'selected customer' : 'selected vehicle'}.
              </span>
              <button
                type="button"
                className="luxDeepLinkResetBtn"
                onClick={() => replaceQueryParams({ customerId: null, vehicleId: null })}
              >
                Clear scope filter
              </button>
            </div>
          )}

          <div className={styles.statsRow}>
            <div className={styles.statCard}>
              <span className={styles.statLabel}>Completed Rentals</span>
              <span className={styles.statValue}>{stats.completedCount}</span>
            </div>
            <div className={styles.statCard}>
              <span className={styles.statLabel}>Cancelled / Expired / No-Show</span>
              <span className={styles.statValue}>
                {stats.cancelledCount + stats.cancelledUnpaidCount + stats.expiredCount + stats.noShowCount}
              </span>
            </div>
            <div className={styles.statCard}>
              <span className={styles.statLabel}>Total Deposits Refunded</span>
              <span className={styles.statValue}>{formatAdminCurrency(stats.totalRefunded)}</span>
            </div>
            <div className={styles.statCard}>
              <span className={styles.statLabel}>Total Damage Deductions</span>
              <span className={styles.statValue}>{formatAdminCurrency(stats.totalRetained)}</span>
            </div>
          </div>

          <div className={styles.controlsRow}>
            <div className={styles.filterGroup}>
              {(
                [
                  ['all', `All (${historyReservations.length})`],
                  ['completed', `Completed (${stats.completedCount})`],
                  ['cancelled_unpaid', `Unpaid (${stats.cancelledUnpaidCount})`],
                  ['cancelled', `Cancelled (${stats.cancelledCount})`],
                  ['rejected', `Rejected (${stats.rejectedCount})`],
                  ['expired', `Expired (${stats.expiredCount})`],
                  ['no_show', `No Show (${stats.noShowCount})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={`${styles.filterPill} ${statusFilter === key ? styles.filterPillActive : ''}`}
                  onClick={() => {
                    setStatusFilter(key);
                    setPage(1);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className={styles.controlsRight}>
              <input
                type="date"
                className={styles.dateInput}
                aria-label="Created from date"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setPage(1);
                }}
              />
              <input
                type="date"
                className={styles.dateInput}
                aria-label="Created to date"
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setPage(1);
                }}
              />
              <div style={{ minWidth: 170 }}>
                <AdminSelect
                  ariaLabel="Sort history"
                  triggerSize="toolbar"
                  value={sortBy}
                  onChange={(v) => setSortBy(v as 'newest' | 'oldest' | 'amount_desc')}
                  options={[
                    { value: 'newest', label: 'Newest first' },
                    { value: 'oldest', label: 'Oldest first' },
                    { value: 'amount_desc', label: 'Rental total (highest)' },
                  ]}
                />
              </div>
              <div className={styles.searchWrap}>
                <input
                  type="text"
                  className={styles.searchInput}
                  placeholder="Filter by ref, vehicle, customer..."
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
            </div>
          </div>

          {loading ? (
            <div className={styles.list}>
              <AppSkeleton height="128px" />
              <AppSkeleton height="128px" />
              <AppSkeleton height="128px" />
            </div>
          ) : error ? (
            <AppErrorState
              title="Could not load historical records"
              message={error}
              onRetry={() => void loadHistory(false)}
            />
          ) : filtered.length === 0 ? (
            <AppEmptyState
              title="No records"
              message="Clear filters."
              action={
                search || statusFilter !== 'all' || fromDate || toDate ? (
                  <button
                    type="button"
                    className={styles.filterPill}
                    onClick={() => {
                      setSearch('');
                      setStatusFilter('all');
                      setFromDate('');
                      setToDate('');
                    }}
                  >
                    Reset filters
                  </button>
                ) : undefined
              }
            />
          ) : (
            <>
              <div className={styles.historyList}>
                {paged.items.map((r) => {
                  const vehicle = vehicleMap.get(r.vehicleId);
                  const customer = customerMap.get(r.customerId);
                  const cName = customer
                    ? `${customer.firstName} ${customer.lastName}`
                    : r.customerName?.trim() || `Customer ${r.customerId.slice(0, 8)}`;

                  const isCompleted = r.status === 'completed';
                  const isCancelled =
                    r.status === 'cancelled_unpaid' ||
                    r.status === 'cancelled' ||
                    r.status === 'expired' ||
                    r.status === 'no_show';

                  return (
                    <article
                      key={r.id}
                      data-history-reservation-id={r.id}
                      className={styles.historyCard}
                    >
                      <div className={styles.cardTop}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                          <VehicleIdentity
                            variant="compact"
                            size="sm"
                            vehicleId={r.vehicleId}
                            brandName={vehicle?.brandName ?? r.brandName}
                            modelName={vehicle?.modelName ?? r.modelName}
                            vehicleName={r.vehicleName}
                            brandLogoUrl={vehicle?.brandLogoUrl ?? r.brandLogoUrl}
                            imageUrl={vehicle?.imageUrl ?? r.imageUrl}
                            year={vehicle?.manufactureYear ?? r.vehicleYear}
                            licensePlate={vehicle?.licensePlate ?? r.licensePlate}
                            href={adminVehicleUrl(r.vehicleId, { action: 'inspect' })}
                          />
                          <Link
                            href={adminReservationUrl({ reservationId: r.id })}
                            className={styles.resRef}
                            title="Open Admin Reservation Dossier"
                          >
                            {r.reservationNumber}
                          </Link>
                        </div>
                        <span
                          className={`${styles.statusPill} ${
                            isCompleted
                              ? styles.statusCompleted
                              : isCancelled
                                ? styles.statusCancelled
                                : styles.statusRejected
                          }`}
                        >
                          {formatHistoryStatus(r.status)}
                        </span>
                      </div>

                      <div className={styles.grid}>
                        <div className={styles.item}>
                          <span className={styles.itemLabel}>Customer</span>
                          <span className={styles.itemValue}>
                            <Link href={adminCustomerUrl(r.customerId)} className="luxEntityLink">
                              {cName}
                            </Link>
                          </span>
                          {customer?.email && (
                            <small style={{ color: 'var(--muted)', fontSize: '11px', overflowWrap: 'anywhere' }}>
                              {customer.email}
                            </small>
                          )}
                        </div>

                        <div className={styles.item}>
                          <span className={styles.itemLabel}>Rental Period</span>
                          <span className={styles.itemValue}>
                            {formatAdminDate(r.pickupAt)} – {formatAdminDate(r.returnAt)}
                          </span>
                          <small style={{ color: 'var(--muted)', fontSize: '11px' }}>
                            {r.rentalDays} {r.rentalDays === 1 ? 'day' : 'days'}
                          </small>
                        </div>

                        <div className={styles.item}>
                          <span className={styles.itemLabel}>Rental Total</span>
                          <span className={styles.itemValue}>{formatAdminCurrency(r.totalAmount)}</span>
                        </div>

                        <div className={styles.item}>
                          <span className={styles.itemLabel}>Security Deposit</span>
                          <span className={styles.itemValue}>{formatAdminCurrency(r.depositAmount)}</span>
                        </div>
                      </div>

                      {isCompleted && (
                        <div className={styles.refundBox}>
                          <div>
                            <span
                              style={{
                                fontSize: '11px',
                                fontWeight: 700,
                                textTransform: 'uppercase',
                                letterSpacing: '0.1em',
                                color: 'var(--admin-success-ink, var(--success-text))',
                              }}
                            >
                              ✓ Return Dossier &amp; Deposit Settlement
                            </span>
                            <div style={{ fontSize: '12.5px', marginTop: '2px', color: 'var(--ink)' }}>
                              Refunded: <strong>{formatAdminCurrency(r.depositRefundedAmount || 0)}</strong>
                              {Number(r.depositRetainedAmount) > 0 && (
                                <span
                                  style={{
                                    marginLeft: '12px',
                                    color: 'var(--admin-danger-ink, var(--danger-text))',
                                  }}
                                >
                                  Retained for Damage:{' '}
                                  <strong>{formatAdminCurrency(r.depositRetainedAmount || 0)}</strong>
                                </span>
                              )}
                            </div>
                            {r.depositRetentionReason && (
                              <p className={styles.reasonNote}>
                                Reason: <em>&ldquo;{r.depositRetentionReason}&rdquo;</em>
                              </p>
                            )}
                          </div>

                          {r.stripeRefundId && (
                            <div className={styles.refundRefWrap}>
                              <span
                                style={{
                                  fontSize: '11px',
                                  color: 'var(--muted)',
                                  textTransform: 'uppercase',
                                }}
                              >
                                Settlement Reference
                              </span>
                              <div className={styles.refundRefCode}>{r.stripeRefundId}</div>
                            </div>
                          )}
                        </div>
                      )}

                      {isCancelled && (
                        <div className={styles.releaseReasonBox}>
                          Hold released · {r.decisionReason ? r.decisionReason : defaultReleaseNote(r.status)}
                        </div>
                      )}

                      <div className={styles.cardFooter}>
                        <span>Created: {formatAdminDate(r.createdAt)}</span>
                        <div className={styles.footerLinks}>
                          <Link
                            href={adminFinanceUrl({ reservationId: r.id })}
                            className={styles.linkButton}
                          >
                            Finance Ledger →
                          </Link>
                          <Link
                            href={adminReservationUrl({ reservationId: r.id })}
                            className={styles.linkButton}
                          >
                            Admin Reservation Dossier →
                          </Link>
                        </div>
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
                itemLabel="archived records"
                ariaLabel="Archived reservations pagination"
                onPageChange={setPage}
              />
            </>
          )}
        </>
      ) : (
        <section aria-label="System Audit Logs">
          <div className={styles.controlsRow}>
            <div style={{ minWidth: 190 }}>
              <AdminSelect
                ariaLabel="Filter by entity type"
                triggerSize="toolbar"
                value={auditEntityFilter}
                onChange={(v) => {
                  setAuditEntityFilter(v);
                  setAuditPage(0);
                }}
                options={[
                  { value: 'all', label: 'All entity types' },
                  { value: 'reservation', label: 'Reservations' },
                  { value: 'rental', label: 'Rentals' },
                  { value: 'vehicle', label: 'Vehicles' },
                  { value: 'payment', label: 'Payments' },
                  { value: 'platform_settings', label: 'Platform Settings' },
                  { value: 'user', label: 'Accounts & Security' },
                ]}
              />
            </div>

            <div className={styles.searchWrap}>
              <input
                type="text"
                className={styles.searchInput}
                placeholder="Search action, actor email, entity ID..."
                value={auditSearch}
                onChange={(e) => {
                  setAuditSearch(e.target.value);
                  setAuditPage(0);
                }}
              />
              {auditSearch && (
                <button
                  type="button"
                  className={styles.searchClearBtn}
                  aria-label="Clear audit search"
                  onClick={() => {
                    setAuditSearch('');
                    setAuditPage(0);
                  }}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {auditForbidden ? (
            <AppAlert tone="info" title="Admin access required">
              Restricted to Administrators.
            </AppAlert>
          ) : auditError ? (
            <AppErrorState
              title="Audit load error"
              message={auditError}
              onRetry={() => void loadAuditLogs()}
            />
          ) : auditLoading ? (
            <div className={styles.list}>
              <AppSkeleton height="64px" />
              <AppSkeleton height="64px" />
              <AppSkeleton height="64px" />
            </div>
          ) : auditLogs.length === 0 ? (
            <AppEmptyState
              title="No audit events"
              message="Clear filters."
            />
          ) : (
            <>
              <div className={styles.auditTableWrap}>
                <table className={styles.auditTable}>
                  <thead>
                    <tr>
                      <th scope="col">Timestamp</th>
                      <th scope="col">Action</th>
                      <th scope="col">Entity</th>
                      <th scope="col">Actor</th>
                      <th scope="col">IP Address</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td>
                          <time dateTime={log.createdAt}>{formatAdminDateTime(log.createdAt)}</time>
                        </td>
                        <td>
                          <span className={styles.auditActionPill}>
                            {formatEnumLabel(log.action)}
                          </span>
                        </td>
                        <td>
                          {formatEnumLabel(log.entityType)}
                          {log.entityId ? ` · ${log.entityId.slice(0, 8)}` : ''}
                        </td>
                        <td>{log.actorEmail || log.actorName || 'System'}</td>
                        <td>{log.ipAddress || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <AppPagination
                page={auditPage + 1}
                totalPages={Math.ceil(auditTotal / AUDIT_PAGE_SIZE)}
                totalItems={auditTotal}
                startIndex={auditTotal === 0 ? 0 : auditPage * AUDIT_PAGE_SIZE + 1}
                endIndex={Math.min((auditPage + 1) * AUDIT_PAGE_SIZE, auditTotal)}
                itemLabel="audit entries"
                ariaLabel="Audit logs pagination"
                onPageChange={(next) => setAuditPage(next - 1)}
              />
            </>
          )}
        </section>
      )}
    </main>
  );
}
