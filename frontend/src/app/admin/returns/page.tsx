'use client';

import Link from 'next/link';
import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Download, RefreshCw, Search, X } from 'lucide-react';
import styles from './returns.module.css';
import { useToast } from '@/components/toast';
import { useAdminStepUp } from '@/components/admin/AdminStepUpProvider';
import { AdminSelect } from '@/components/admin-controls';
import { AppAlert, AppButton, AppEmptyState, AppErrorState, AppModal, AppPagination, AppSkeleton } from '@/components/ui';
import { VehicleIdentity } from '@/components/vehicles/VehicleIdentity';
import { buildAdminVehicleIdentityMap } from '@/lib/vehicle-identity';
import {
  downloadCsv,
  formatAdminCurrency,
  formatAdminDateTime,
  formatCsvAmount,
  formatCsvDateTime,
  formatEnumLabel,
  paginateItems,
} from '@/lib/admin-utils';
import { readApiError } from '@/lib/error-messages';
import { SearchParamsSync, useSyncedSearchQuery } from '@/components/SearchParamsSync';
import {
  adminCustomerUrl,
  adminFinanceUrl,
  adminHistoryUrl,
  adminRentalUrl,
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
  manualPaymentMethod?: string | null;
  stripePaymentIntentId?: string | null;
  paymentDeadlineAt?: string | null;
  paidAt?: string | null;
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
  phone?: string | null;
}

const PAGE_SIZE = 12;

function isManualSettlementTarget(r: Reservation): boolean {
  return Boolean(
    (r.stripePaymentIntentId && r.stripePaymentIntentId.startsWith('manual')) ||
      (r.manualPaymentMethod && r.manualPaymentMethod.length > 0),
  );
}

function formatOverdueDuration(returnAtIso: string, nowMs: number): string | null {
  const dueMs = Date.parse(returnAtIso);
  if (!Number.isFinite(dueMs) || dueMs >= nowMs) return null;
  const diffMinutes = Math.max(1, Math.floor((nowMs - dueMs) / 60_000));
  const days = Math.floor(diffMinutes / (60 * 24));
  const hours = Math.floor((diffMinutes % (60 * 24)) / 60);
  if (days > 0) {
    return hours > 0 ? `${days}d ${hours}h overdue` : `${days}d overdue`;
  }
  if (hours > 0) {
    return `${hours}h overdue`;
  }
  return `${diffMinutes}m overdue`;
}

export default function AdminReturnsPage() {
  const toast = useToast();
  const { ensureVerified } = useAdminStepUp();
  const initialQuery = useSyncedSearchQuery();
  const [urlQuery, setUrlQuery] = useState(initialQuery);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [dueFilter, setDueFilter] = useState<'all' | 'overdue' | 'due_today'>('all');
  const [sortBy, setSortBy] = useState<'return_asc' | 'deposit_desc' | 'res_desc'>('return_asc');
  const [page, setPage] = useState(1);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [focusedReservationId, setFocusedReservationId] = useState<string | null>(null);
  const [deepLinkNotice, setDeepLinkNotice] = useState<{
    message: string;
    reservationId?: string;
    reservationStatus?: string;
  } | null>(null);

  const handleQueryChange = useCallback((next: string) => {
    setUrlQuery(next);
  }, []);

  const [target, setTarget] = useState<Reservation | null>(null);
  const [mode, setMode] = useState<'full' | 'partial' | 'zero'>('full');
  const [damageAmount, setDamageAmount] = useState('0');
  const [damageReason, setDamageReason] = useState('');
  const [evidenceNotes, setEvidenceNotes] = useState('');
  const [excessDamage, setExcessDamage] = useState('0');
  const [modalValidationError, setModalValidationError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async (silent = false) => {
    try {
      if (silent) setRefreshing(true);
      else setLoading(true);
      setError('');
      const [resRes, vehRes, custRes] = await Promise.all([
        fetch('/api/admin/reservations', { cache: 'no-store' }),
        fetch('/api/admin/vehicles', { cache: 'no-store' }),
        fetch('/api/admin/customers', { cache: 'no-store' }),
      ]);

      if (!resRes.ok) {
        const parsed = await readApiError(resRes, 'Unable to load return queue.');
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
      setNowMs(Date.now());
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to load return queue.';
      setError(msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadData(false);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadData]);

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

  // Include both 'active_rental' (handover/auto-activated) and 'converted' (checked-in contract).
  const activeRentals = useMemo(() => {
    return reservations.filter((r) => r.status === 'active_rental' || r.status === 'converted');
  }, [reservations]);

  const urlParams = useMemo(() => new URLSearchParams(urlQuery), [urlQuery]);
  const rawReservationId = urlParams.get('reservationId');
  const rawFocus = urlParams.get('focus');
  const rawVehicleFilter = urlParams.get('vehicleId');
  const rawCustomerFilter = urlParams.get('customerId');
  const actionParam = urlParams.get('action');
  const safeVehicleFilter = cleanSafeId(rawVehicleFilter);
  const safeCustomerFilter = cleanSafeId(rawCustomerFilter);

  const overdueCount = useMemo(() => {
    return activeRentals.filter((r) => Date.parse(r.returnAt) < nowMs).length;
  }, [activeRentals, nowMs]);

  const dueTodayCount = useMemo(() => {
    const todayIso = new Date(nowMs).toISOString().slice(0, 10);
    return activeRentals.filter((r) => r.returnAt.slice(0, 10) === todayIso).length;
  }, [activeRentals, nowMs]);

  const filteredRentals = useMemo(() => {
    const todayIso = new Date(nowMs).toISOString().slice(0, 10);
    const list = activeRentals.filter((r) => {
      if (safeVehicleFilter && r.vehicleId !== safeVehicleFilter) return false;
      if (safeCustomerFilter && r.customerId !== safeCustomerFilter) return false;
      if (dueFilter === 'overdue' && Date.parse(r.returnAt) >= nowMs) return false;
      if (dueFilter === 'due_today' && r.returnAt.slice(0, 10) !== todayIso) return false;

      if (!deferredSearch.trim()) return true;
      const term = deferredSearch.toLowerCase().trim();
      const v = vehicleMap.get(r.vehicleId);
      const c = customerMap.get(r.customerId);
      const text = `${r.reservationNumber} ${v?.brandName ?? r.brandName ?? ''} ${v?.modelName ?? r.modelName ?? ''} ${v?.licensePlate ?? ''} ${r.customerName ?? ''} ${c?.firstName ?? ''} ${c?.lastName ?? ''} ${c?.email ?? ''}`.toLowerCase();
      return text.includes(term);
    });

    return list.sort((a, b) => {
      if (sortBy === 'deposit_desc') {
        return Number(b.depositAmount) - Number(a.depositAmount);
      }
      if (sortBy === 'res_desc') {
        return Date.parse(b.createdAt) - Date.parse(a.createdAt);
      }
      return Date.parse(a.returnAt) - Date.parse(b.returnAt);
    });
  }, [activeRentals, dueFilter, deferredSearch, sortBy, vehicleMap, customerMap, safeVehicleFilter, safeCustomerFilter, nowMs]);

  const paged = useMemo(
    () => paginateItems(filteredRentals, page, PAGE_SIZE),
    [filteredRentals, page],
  );

  const completedStats = useMemo(() => {
    const completed = reservations.filter((r) => r.status === 'completed');
    const totalRefunded = completed.reduce(
      (sum, r) => sum + (Number(r.depositRefundedAmount) || 0),
      0,
    );
    const totalRetained = completed.reduce(
      (sum, r) => sum + (Number(r.depositRetainedAmount) || 0),
      0,
    );
    const activeEscrow = activeRentals.reduce(
      (sum, r) => sum + (Number(r.depositAmount) || 0),
      0,
    );
    return {
      activeCount: activeRentals.length,
      completedCount: completed.length,
      totalRefunded,
      totalRetained,
      activeEscrow,
    };
  }, [reservations, activeRentals]);

  const applySettlementTarget = useCallback((r: Reservation) => {
    setTarget(r);
    setMode('full');
    setDamageAmount('0');
    setDamageReason('');
    setEvidenceNotes('');
    setExcessDamage('0');
    setModalValidationError('');
  }, []);

  async function openSettlement(r: Reservation) {
    if (!(await ensureVerified({ actionLabel: `Settle deposit & return for ${r.reservationNumber}` }))) return;
    applySettlementTarget(r);
    setFocusedReservationId(r.id);
    replaceQueryParams({ reservationId: r.id, action: 'settle' }, 'push');
  }

  const closeSettlement = useCallback(() => {
    setTarget(null);
    setSubmitting(false);
    setModalValidationError('');
    replaceQueryParams({ reservationId: null, action: null }, 'replace');
  }, []);

  useEffect(() => {
    if (loading) return;
    let highlightTimer: number | undefined;
    const syncTimer = window.setTimeout(() => {
      if (rawReservationId || rawFocus) {
        let matchedActive: Reservation | undefined;
        let matchedAny: Reservation | undefined;

        if (rawReservationId) {
          const safeResId = cleanSafeId(rawReservationId);
          if (!safeResId) {
            setFocusedReservationId(null);
            setDeepLinkNotice({
              message: `Invalid reservation identifier "${rawReservationId}".`,
            });
            return;
          }
          matchedActive = activeRentals.find((r) => r.id === safeResId);
          matchedAny = matchedActive ?? reservations.find((r) => r.id === safeResId);
        } else if (rawFocus) {
          const normalizedFocus = rawFocus.trim().toUpperCase();
          matchedActive = activeRentals.find(
            (r) => r.reservationNumber.toUpperCase() === normalizedFocus,
          );
          matchedAny =
            matchedActive ??
            reservations.find((r) => r.reservationNumber.toUpperCase() === normalizedFocus);
        }

        if (matchedActive) {
          setDeepLinkNotice(null);
          setSearch((prev) => (prev ? '' : prev));
          setFocusedReservationId(matchedActive.id);
          const matchId = matchedActive.id;
          highlightTimer = window.setTimeout(() => {
            scrollAndHighlightElement(`[data-return-reservation-id="${matchId}"]`);
          }, 120);
          if (actionParam === 'settle') {
            applySettlementTarget(matchedActive);
          }
          return;
        }

        setFocusedReservationId(null);
        if (matchedAny) {
          setDeepLinkNotice({
            message:
              matchedAny.status === 'completed'
                ? `Reservation ${matchedAny.reservationNumber} has already been returned and settled.`
                : `Reservation ${matchedAny.reservationNumber} is currently "${formatEnumLabel(matchedAny.status)}" and is not an active rental awaiting return.`,
            reservationId: matchedAny.id,
            reservationStatus: matchedAny.status,
          });
        } else {
          setDeepLinkNotice({
            message: 'The requested return & settlement record could not be found.',
          });
        }
        return;
      }

      if (rawVehicleFilter || rawCustomerFilter) {
        if ((rawVehicleFilter && !safeVehicleFilter) || (rawCustomerFilter && !safeCustomerFilter)) {
          setFocusedReservationId(null);
          setDeepLinkNotice({ message: 'Invalid filter identifier in URL.' });
          return;
        }
        const scoped = activeRentals.filter((r) => {
          if (safeVehicleFilter && r.vehicleId !== safeVehicleFilter) return false;
          if (safeCustomerFilter && r.customerId !== safeCustomerFilter) return false;
          return true;
        });
        if (scoped.length === 0) {
          setFocusedReservationId(null);
          setDeepLinkNotice({
            message: 'No active rental awaiting return matches the requested vehicle or customer.',
          });
        } else {
          setDeepLinkNotice(null);
          setFocusedReservationId(scoped[0].id);
          const firstId = scoped[0].id;
          highlightTimer = window.setTimeout(() => {
            scrollAndHighlightElement(`[data-return-reservation-id="${firstId}"]`);
          }, 120);
        }
        return;
      }

      setFocusedReservationId(null);
      setDeepLinkNotice(null);
    }, 0);
    return () => {
      window.clearTimeout(syncTimer);
      if (highlightTimer) window.clearTimeout(highlightTimer);
    };
  }, [
    loading,
    activeRentals,
    reservations,
    rawReservationId,
    rawFocus,
    rawVehicleFilter,
    rawCustomerFilter,
    actionParam,
    safeVehicleFilter,
    safeCustomerFilter,
    applySettlementTarget,
  ]);

  const depositTotal = Number((Number(target?.depositAmount || 0)).toFixed(2));
  const rawDamageNumber = Number(damageAmount);
  let computedRetained = 0;
  if (mode === 'full') {
    computedRetained = 0;
  } else if (mode === 'zero') {
    computedRetained = depositTotal;
  } else if (Number.isFinite(rawDamageNumber)) {
    computedRetained = Number(
      Math.min(depositTotal, Math.max(0, rawDamageNumber)).toFixed(2),
    );
  }
  const computedRefund = Number(Math.max(0, depositTotal - computedRetained).toFixed(2));
  const parsedExcessDamage = Number.isFinite(Number(excessDamage))
    ? Number(Math.max(0, Number(excessDamage)).toFixed(2))
    : 0;

  const isPartialAmountInvalid =
    mode === 'partial' &&
    (!Number.isFinite(rawDamageNumber) ||
      rawDamageNumber <= 0 ||
      rawDamageNumber >= depositTotal);

  const isSettlementFormInvalid =
    isPartialAmountInvalid || (computedRetained > 0 && !damageReason.trim());

  async function handleExecuteSettlement() {
    if (!target) return;
    setModalValidationError('');

    if (isPartialAmountInvalid) {
      setModalValidationError(
        `Partial deduction must be greater than €0.00 and less than the full deposit (${formatAdminCurrency(depositTotal)}). Choose Full or Zero Refund otherwise.`,
      );
      return;
    }

    if (computedRetained > 0 && !damageReason.trim()) {
      setModalValidationError(
        'A mandatory reason is required when retaining any part of the security deposit.',
      );
      return;
    }

    const verified = await ensureVerified({
      actionLabel: `Confirm return & settle deposit for ${target.reservationNumber}`,
    });
    if (!verified) return;

    setSubmitting(true);
    setError('');
    setSuccess('');

    try {
      const response = await fetch('/api/admin/reservations', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reservationNumber: target.reservationNumber,
          action: 'return_refund',
          refundAmount: computedRefund,
          retainedAmount: computedRetained,
          reason: damageReason.trim() || undefined,
          evidenceNotes: evidenceNotes.trim() || undefined,
          excessDamageAmount: parsedExcessDamage,
        }),
      });

      if (!response.ok) {
        const parsed = await readApiError(response, 'Unable to complete return settlement.');
        throw new Error(parsed.message);
      }

      const channelLabel = isManualSettlementTarget(target) ? 'Agency Counter' : 'Stripe Escrow';
      const msg = `Vehicle return confirmed for ${target.reservationNumber}. Deposit settled via ${channelLabel} (Refund: ${formatAdminCurrency(computedRefund)}, Retained: ${formatAdminCurrency(computedRetained)}).`;
      setSuccess(msg);
      toast.success(msg, 'Settlement Complete');
      closeSettlement();
      await loadData(true);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Return & settlement failed';
      setModalValidationError(msg);
      toast.error(msg, 'Error');
    } finally {
      setSubmitting(false);
    }
  }

  function handleExportCsv() {
    const today = new Date().toISOString().slice(0, 10);
    const ok = downloadCsv(
      `luxecars-returns-queue-${dueFilter}-${today}.csv`,
      [
        'Reservation #',
        'Status',
        'Overdue',
        'Settlement Channel',
        'Customer',
        'Vehicle',
        'Plate',
        'Pickup At',
        'Return At',
        'Agency',
        'Total (EUR)',
        'Deposit Escrow (EUR)',
      ],
      filteredRentals.map((r) => {
        const v = vehicleMap.get(r.vehicleId);
        const c = customerMap.get(r.customerId);
        const cName = c
          ? `${c.firstName} ${c.lastName}`
          : r.customerName?.trim() || `Customer ${r.customerId.slice(0, 8)}`;
        const isOverdue = Date.parse(r.returnAt) < nowMs;
        return [
          r.reservationNumber,
          formatEnumLabel(r.status),
          isOverdue,
          isManualSettlementTarget(r) ? 'Manual / Counter' : 'Stripe Escrow',
          cName,
          [v?.brandName ?? r.brandName, v?.modelName ?? r.modelName].filter(Boolean).join(' '),
          v?.licensePlate ?? r.licensePlate ?? '',
          formatCsvDateTime(r.pickupAt),
          formatCsvDateTime(r.returnAt),
          r.pickupLocation || 'Main Agency',
          formatCsvAmount(r.totalAmount),
          formatCsvAmount(r.depositAmount),
        ];
      }),
    );
    if (ok) {
      toast.success(`Exported ${filteredRentals.length} return queue record(s).`, 'Export Complete');
    } else {
      toast.info('No matching return queue records to export.', 'Nothing to Export');
    }
  }

  return (
    <main className={styles.page}>
      <SearchParamsSync onQueryChange={handleQueryChange} />

      <div className={styles.headerBlock}>
        <div>
          <span className={styles.eyebrow}>
            <Link href="/admin">Dashboard</Link> · Returns
          </span>
          <h1 className={styles.title}>
            Returns &amp; <em>Deposits</em>
          </h1>
        </div>
        <div className={styles.headerActions}>
          <Link href="/admin/rentals" className={styles.headerActionBtn}>
            Active Rentals
          </Link>
          <Link href="/admin/history?status=completed" className={styles.headerActionBtn}>
            Settled ({completedStats.completedCount})
          </Link>
          <button
            type="button"
            onClick={handleExportCsv}
            className={styles.headerActionBtn}
            disabled={filteredRentals.length === 0}
          >
            <Download size={14} aria-hidden="true" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      <div className={styles.statsRow}>
        <div className={styles.statCard}>
          <div className={styles.statHead}>
            <span className={styles.statLabel}>Active Rentals Due</span>
            <span className={overdueCount > 0 ? styles.statMetaWarn : styles.statMetaMuted}>
              {overdueCount > 0 ? `${overdueCount} overdue` : 'On schedule'}
            </span>
          </div>
          <span className={styles.statValue}>{completedStats.activeCount}</span>
        </div>
        <div className={styles.statCard}>
          <div className={styles.statHead}>
            <span className={styles.statLabel}>Active Escrow Held</span>
          </div>
          <span className={styles.statValueGold}>{formatAdminCurrency(completedStats.activeEscrow)}</span>
        </div>
        <div className={styles.statCard}>
          <div className={styles.statHead}>
            <span className={styles.statLabel}>Deposits Refunded</span>
            <span className={styles.statMetaMuted}>{completedStats.completedCount} settled</span>
          </div>
          <span className={styles.statValue}>{formatAdminCurrency(completedStats.totalRefunded)}</span>
        </div>
        <div className={styles.statCard}>
          <div className={styles.statHead}>
            <span className={styles.statLabel}>Damage Retained</span>
          </div>
          <span className={styles.statValue}>{formatAdminCurrency(completedStats.totalRetained)}</span>
        </div>
      </div>

      {error && reservations.length > 0 && (
        <div style={{ marginBottom: '16px' }}>
          <AppAlert
            tone="error"
            action={
              <button
                type="button"
                onClick={() => setError('')}
                aria-label="Dismiss error alert"
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'inherit',
                  cursor: 'pointer',
                  padding: 4,
                  display: 'inline-flex',
                  alignItems: 'center',
                }}
              >
                <X size={15} />
              </button>
            }
          >
            {error}
          </AppAlert>
        </div>
      )}
      {success && (
        <div style={{ marginBottom: '16px' }}>
          <AppAlert
            tone="success"
            action={
              <button
                type="button"
                onClick={() => setSuccess('')}
                aria-label="Dismiss success alert"
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'inherit',
                  cursor: 'pointer',
                  padding: 4,
                  display: 'inline-flex',
                  alignItems: 'center',
                }}
              >
                <X size={15} />
              </button>
            }
          >
            {success}
          </AppAlert>
        </div>
      )}

      {deepLinkNotice && (
        <div className="luxDeepLinkBanner" role="status">
          <span>{deepLinkNotice.message}</span>
          <div className="luxQuickLinksRow" style={{ marginTop: 0 }}>
            {deepLinkNotice.reservationId && (
              <>
                <Link
                  href={adminReservationUrl({ reservationId: deepLinkNotice.reservationId })}
                  className="luxQuickLinkChip"
                >
                  Open Reservation Dossier →
                </Link>
                <Link
                  href={adminRentalUrl({ reservationId: deepLinkNotice.reservationId })}
                  className="luxQuickLinkChip"
                >
                  Open Rental Contract →
                </Link>
              </>
            )}
            {deepLinkNotice.reservationId && deepLinkNotice.reservationStatus === 'completed' && (
              <Link
                href={adminHistoryUrl({ reservationId: deepLinkNotice.reservationId })}
                className="luxQuickLinkChip"
              >
                View Completed History →
              </Link>
            )}
            <button
              type="button"
              className="luxDeepLinkResetBtn"
              onClick={() => {
                setDeepLinkNotice(null);
                setFocusedReservationId(null);
                replaceQueryParams(
                  {
                    reservationId: null,
                    focus: null,
                    vehicleId: null,
                    customerId: null,
                    action: null,
                  },
                  'replace',
                );
              }}
            >
              Show pending returns
            </button>
          </div>
        </div>
      )}

      {!deepLinkNotice && (safeVehicleFilter || safeCustomerFilter) && (
        <div className="luxDeepLinkBanner" role="status">
          <span>
            Scoped to {safeVehicleFilter ? 'selected vehicle' : 'selected customer'} pending return inspections.
          </span>
          <button
            type="button"
            className="luxDeepLinkResetBtn"
            onClick={() => {
              setFocusedReservationId(null);
              replaceQueryParams({ vehicleId: null, customerId: null }, 'replace');
            }}
          >
            Clear scope filter
          </button>
        </div>
      )}

      <div className={styles.controlsRow}>
        <div className={styles.searchBox}>
          <Search size={14} className={styles.searchIcon} aria-hidden="true" />
          <input
            type="text"
            className={styles.searchInput}
            placeholder="Search by reservation #, vehicle, or customer..."
            aria-label="Search pending returns"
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

        <div className={styles.filterControls}>
          <div className={styles.filterPills} role="group" aria-label="Return schedule filter">
            <button
              type="button"
              className={`${styles.pill} ${dueFilter === 'all' ? styles.pillActive : ''}`}
              onClick={() => {
                setDueFilter('all');
                setPage(1);
              }}
            >
              All Due ({activeRentals.length})
            </button>
            <button
              type="button"
              className={`${styles.pill} ${dueFilter === 'overdue' ? styles.pillActive : ''}`}
              onClick={() => {
                setDueFilter('overdue');
                setPage(1);
              }}
            >
              Overdue ({overdueCount})
            </button>
            <button
              type="button"
              className={`${styles.pill} ${dueFilter === 'due_today' ? styles.pillActive : ''}`}
              onClick={() => {
                setDueFilter('due_today');
                setPage(1);
              }}
            >
              Due Today ({dueTodayCount})
            </button>
          </div>

          <div className={styles.sortSelectWrap}>
            <AdminSelect
              ariaLabel="Sort pending returns"
              triggerSize="toolbar"
              value={sortBy}
              onChange={(val) =>
                setSortBy(val as 'return_asc' | 'deposit_desc' | 'res_desc')
              }
              options={[
                { value: 'return_asc', label: 'Return due (soonest)' },
                { value: 'deposit_desc', label: 'Deposit held (highest)' },
                { value: 'res_desc', label: 'Booking date (newest)' },
              ]}
            />
          </div>

          <button
            type="button"
            onClick={() => void loadData(true)}
            className={styles.refreshButton}
            disabled={loading || refreshing}
          >
            <RefreshCw size={13} className={refreshing ? styles.spinIcon : undefined} aria-hidden="true" />
            <span>{refreshing ? 'Refreshing…' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div style={{ display: 'grid', gap: '12px' }}>
          <AppSkeleton height="128px" />
          <AppSkeleton height="128px" />
          <AppSkeleton height="128px" />
        </div>
      ) : error && reservations.length === 0 ? (
        <AppErrorState
          title="Could not load pending returns"
          message={error}
          onRetry={() => void loadData(false)}
        />
      ) : filteredRentals.length === 0 ? (
        <AppEmptyState
          title={
            search.trim() || dueFilter !== 'all'
              ? 'No matching returns'
              : 'No pending returns'
          }
          message={
            search.trim() || dueFilter !== 'all'
              ? 'Clear filters to view all.'
              : 'All rentals settled.'
          }
          action={
            search.trim() || dueFilter !== 'all' ? (
              <button
                type="button"
                className={styles.refreshButton}
                onClick={() => {
                  setSearch('');
                  setDueFilter('all');
                }}
              >
                Reset filters
              </button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className={styles.rentalsGrid}>
            {paged.items.map((r) => {
              const vehicle = vehicleMap.get(r.vehicleId);
              const customer = customerMap.get(r.customerId);
              const cName = customer
                ? `${customer.firstName} ${customer.lastName}`
                : r.customerName?.trim() || `Customer ${r.customerId.slice(0, 8)}`;
              const isOverdue = Date.parse(r.returnAt) < nowMs;
              const overdueDuration = isOverdue ? formatOverdueDuration(r.returnAt, nowMs) : null;
              const isManual = isManualSettlementTarget(r);

              return (
                <article
                  key={r.id}
                  data-return-reservation-id={r.id}
                  data-deep-link-highlight={focusedReservationId === r.id ? 'true' : undefined}
                  className={`${styles.rentalCard} ${isOverdue ? styles.rentalCardOverdue : ''}`}
                >
                  <div className={styles.cardHeader}>
                    <div className={styles.cardIdentityCluster}>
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
                      <span className={styles.headerSep} aria-hidden="true" />
                      <Link
                        href={adminReservationUrl({ reservationId: r.id })}
                        className={styles.resNumberPill}
                      >
                        {r.reservationNumber}
                      </Link>
                    </div>

                    <div className={styles.cardStatusCluster}>
                      <span className={isOverdue ? styles.overdueTag : styles.activeTag}>
                        <span className={styles.statusDot} aria-hidden="true" />
                        {isOverdue ? 'Return Overdue' : 'In Customer Custody'}
                      </span>
                    </div>
                  </div>

                  <div className={styles.cardBody}>
                    <div className={styles.cardDetails}>
                      <div className={styles.detailCol}>
                        <span className={styles.detailLabel}>Customer</span>
                        <span className={styles.detailValue}>
                          <Link href={adminCustomerUrl(r.customerId)} className={styles.customerLink}>
                            {cName}
                          </Link>
                        </span>
                        {customer?.email && (
                          <span className={styles.detailMeta}>{customer.email}</span>
                        )}
                      </div>

                      <div className={styles.detailCol}>
                        <span className={styles.detailLabel}>Rental Period</span>
                        <div className={styles.periodPrimaryRow}>
                          <span className={isOverdue ? styles.dueDateOverdue : styles.detailValue}>
                            Due {formatAdminDateTime(r.returnAt)}
                          </span>
                          {overdueDuration && (
                            <span className={styles.overdueDuration}>{overdueDuration}</span>
                          )}
                        </div>
                        <span className={styles.detailMeta}>
                          Pickup {formatAdminDateTime(r.pickupAt)} · {r.rentalDays}d
                        </span>
                      </div>

                      <div className={styles.detailCol}>
                        <span className={styles.detailLabel}>Return Agency</span>
                        <span className={styles.detailValue}>{r.pickupLocation || 'Main Agency'}</span>
                        <span className={styles.detailMeta}>
                          {r.status === 'converted' ? 'Checked-in contract' : 'Active rental'}
                        </span>
                      </div>

                      <div className={styles.detailCol}>
                        <span className={styles.detailLabel}>Security Deposit</span>
                        <span className={styles.depositHighlight}>{formatAdminCurrency(r.depositAmount)}</span>
                        <span className={styles.escrowStatusTag}>
                          <CheckCircle2 size={12} aria-hidden="true" />
                          <span>{isManual ? 'Agency Counter Held' : 'Stripe Escrow Held'}</span>
                        </span>
                      </div>
                    </div>

                    <div className={styles.cardActions}>
                      <button
                        type="button"
                        onClick={() => void openSettlement(r)}
                        className={styles.settleButton}
                      >
                        Confirm Return &amp; Settle
                      </button>
                      <div className={styles.secondaryActionGroup} role="group" aria-label={`Related records for ${r.reservationNumber}`}>
                        <Link
                          href={adminRentalUrl({ reservationId: r.id })}
                          className={styles.secondaryActionLink}
                        >
                          Active Rental
                        </Link>
                        <Link
                          href={adminReservationUrl({ reservationId: r.id })}
                          className={styles.secondaryActionLink}
                        >
                          Reservation
                        </Link>
                        <Link
                          href={adminFinanceUrl({ reservationId: r.id })}
                          className={styles.secondaryActionLink}
                        >
                          Finance
                        </Link>
                      </div>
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
            itemLabel="returns"
            ariaLabel="Returns pagination"
            onPageChange={setPage}
          />
        </>
      )}

      <AppModal
        open={Boolean(target)}
        onClose={closeSettlement}
        title="Confirm Return & Settle Deposit"
        eyebrow="Inspection & Settlement"
        description={
          target
            ? `Reservation ${target.reservationNumber} · Total Escrow: ${formatAdminCurrency(target.depositAmount)}`
            : undefined
        }
        size="md"
        dismissDisabled={submitting}
        footer={
          <>
            <AppButton variant="outline" onClick={closeSettlement} disabled={submitting}>
              Cancel
            </AppButton>
            <AppButton
              variant="primary"
              onClick={() => void handleExecuteSettlement()}
              isLoading={submitting}
              loadingLabel="Processing settlement..."
              disabled={isSettlementFormInvalid}
            >
              Confirm Return &amp; Execute Refund
            </AppButton>
          </>
        }
      >
        {target &&
          (() => {
            const targetVehicle = vehicleMap.get(target.vehicleId);
            const targetCustomer = customerMap.get(target.customerId);
            const targetCName = targetCustomer
              ? `${targetCustomer.firstName} ${targetCustomer.lastName}`
              : target.customerName?.trim() || `Customer ${target.customerId.slice(0, 8)}`;
            const targetIsManual = isManualSettlementTarget(target);

            return (
              <div className={styles.modalForm} style={{ padding: 0 }}>
                <div style={{ padding: '10px 12px', borderRadius: 4, border: '1px solid var(--line)' }}>
                  <VehicleIdentity
                    variant="compact"
                    size="md"
                    vehicleId={target.vehicleId}
                    brandName={targetVehicle?.brandName ?? target.brandName}
                    modelName={targetVehicle?.modelName ?? target.modelName}
                    vehicleName={target.vehicleName}
                    brandLogoUrl={targetVehicle?.brandLogoUrl ?? target.brandLogoUrl}
                    imageUrl={targetVehicle?.imageUrl ?? target.imageUrl}
                    year={targetVehicle?.manufactureYear ?? target.vehicleYear}
                    licensePlate={targetVehicle?.licensePlate ?? target.licensePlate}
                  />
                </div>

                <div className={styles.modalContextGrid}>
                  <div>
                    <span>Customer</span>
                    <strong>{targetCName}</strong>
                  </div>
                  <div>
                    <span>Return Due</span>
                    <strong>{formatAdminDateTime(target.returnAt)}</strong>
                  </div>
                  <div>
                    <span>Payment Channel</span>
                    <strong>{targetIsManual ? 'Agency Counter' : 'Stripe Card Escrow'}</strong>
                  </div>
                </div>

                {modalValidationError && (
                  <AppAlert tone="error" title="Settlement check">
                    {modalValidationError}
                  </AppAlert>
                )}

                <div className={styles.formGroup}>
                  <span className={styles.formLabel}>Deposit Settlement Mode</span>
                  <div className={styles.modeGrid} role="group" aria-label="Deposit Settlement Mode">
                    <button
                      type="button"
                      aria-pressed={mode === 'full'}
                      onClick={() => {
                        setMode('full');
                        setModalValidationError('');
                      }}
                      className={`${styles.modeOption} ${mode === 'full' ? styles.modeOptionActive : ''}`}
                    >
                      <span className={styles.modeTitle}>Full Refund</span>
                      <span className={styles.modeDesc}>100% returned.</span>
                    </button>

                    <button
                      type="button"
                      aria-pressed={mode === 'partial'}
                      onClick={() => {
                        setMode('partial');
                        setModalValidationError('');
                      }}
                      className={`${styles.modeOption} ${mode === 'partial' ? styles.modeOptionActive : ''}`}
                    >
                      <span className={styles.modeTitle}>Partial Refund</span>
                      <span className={styles.modeDesc}>Deduct damage.</span>
                    </button>

                    <button
                      type="button"
                      aria-pressed={mode === 'zero'}
                      onClick={() => {
                        setMode('zero');
                        setModalValidationError('');
                      }}
                      className={`${styles.modeOption} ${mode === 'zero' ? styles.modeOptionActive : ''}`}
                    >
                      <span className={styles.modeTitle}>Zero Refund</span>
                      <span className={styles.modeDesc}>Full retention.</span>
                    </button>
                  </div>
                </div>

                {mode !== 'full' && (
                  <>
                    {mode === 'partial' && (
                      <div className={styles.formGroup}>
                        <label htmlFor="return-damage-amount" className={styles.formLabel}>
                          Damage Deduction (€) — Max: {formatAdminCurrency(target.depositAmount)}
                        </label>
                        <input
                          id="return-damage-amount"
                          type="number"
                          min="1"
                          max={depositTotal}
                          step="0.01"
                          className={styles.inputField}
                          value={damageAmount}
                          onChange={(e) => {
                            setDamageAmount(e.target.value);
                            setModalValidationError('');
                          }}
                          placeholder="e.g. 350.00"
                        />
                        {isPartialAmountInvalid && (
                          <small style={{ color: 'var(--admin-danger-ink)', fontSize: '11.5px' }}>
                            Enter an amount strictly between €0.01 and {formatAdminCurrency(depositTotal)}.
                          </small>
                        )}
                      </div>
                    )}

                    <div className={styles.formGroup}>
                      <label htmlFor="return-damage-reason" className={styles.formLabel}>
                        Damage / Retention Reason *
                      </label>
                      <textarea
                        id="return-damage-reason"
                        rows={2}
                        className={styles.textareaField}
                        value={damageReason}
                        onChange={(e) => {
                          setDamageReason(e.target.value);
                          setModalValidationError('');
                        }}
                        placeholder="e.g. Right front wheel rim scuff & paint scratch on door"
                        required
                      />
                    </div>

                    <div className={styles.formGroup}>
                      <label htmlFor="return-evidence-notes" className={styles.formLabel}>
                        Supporting Evidence Notes / Inspection Details
                      </label>
                      <textarea
                        id="return-evidence-notes"
                        className={styles.textareaField}
                        value={evidenceNotes}
                        onChange={(e) => setEvidenceNotes(e.target.value)}
                        placeholder="Describe findings, photos taken, repair quote reference or diagnostic report details..."
                      />
                    </div>

                    <div className={styles.formGroup}>
                      <label htmlFor="return-excess-damage" className={styles.formLabel}>
                        Excess Damage Beyond Deposit (€, optional)
                      </label>
                      <input
                        id="return-excess-damage"
                        type="number"
                        min="0"
                        step="0.01"
                        className={styles.inputField}
                        value={excessDamage}
                        onChange={(e) => {
                          const n = Number(e.target.value);
                          setExcessDamage(e.target.value === '' ? '' : String(Math.max(0, Number.isFinite(n) ? n : 0)));
                        }}
                        placeholder="0.00"
                      />
                      <small style={{ color: 'var(--muted)', fontSize: '11.5px' }}>
                        If repair cost exceeds security deposit, record excess damage here for legal audit.
                      </small>
                    </div>
                  </>
                )}

                <div className={styles.summaryBox}>
                  <div className={styles.summaryRow}>
                    <span>Original Security Deposit:</span>
                    <span>{formatAdminCurrency(target.depositAmount)}</span>
                  </div>
                  <div className={styles.summaryRow}>
                    <span>Retained for Documented Damage:</span>
                    <span style={{ color: computedRetained > 0 ? 'var(--admin-danger-ink)' : 'var(--muted)' }}>
                      -{formatAdminCurrency(computedRetained)}
                    </span>
                  </div>
                  {parsedExcessDamage > 0 && (
                    <div className={styles.summaryRow}>
                      <span>Excess Damage Recorded (Uncovered):</span>
                      <span style={{ color: 'var(--admin-danger-ink)' }}>
                        {formatAdminCurrency(parsedExcessDamage)}
                      </span>
                    </div>
                  )}
                  <div className={styles.summaryRowTotal}>
                    <span>
                      {targetIsManual ? 'Agency Counter Deposit Release:' : 'Verified Stripe Refund to Card:'}
                    </span>
                    <span style={{ color: 'var(--admin-success-ink)' }}>
                      {formatAdminCurrency(computedRefund)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })()}
      </AppModal>
    </main>
  );
}
