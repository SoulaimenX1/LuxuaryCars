'use client';

import { useSiteSettings } from '@/components/site-settings-provider';
import { paymentWindow } from '@/lib/site-settings-types';
import dynamic from 'next/dynamic';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Download, X } from 'lucide-react';
import styles from './reservations.module.css';
import { formatAmount } from '@/lib/format';
import {
  downloadCsv,
  formatAdminDateTime,
  formatCsvAmount,
  formatCsvDateTime,
  formatEnumLabel,
  paginateItems,
  toLocalDateTimeInput,
} from '@/lib/admin-utils';
import { useConfirm } from '@/components/confirm-dialog';
import { useToast } from '@/components/toast';
import { useAdminStepUp } from '@/components/admin/AdminStepUpProvider';
import { readApiError } from '@/lib/error-messages';
import { AppButton, AppErrorState, AppModal, AppPagination, AppSkeleton } from '@/components/ui';
import { AdminSelect } from '@/components/admin-controls';
import VehicleBrandLogo from '@/components/vehicles/VehicleBrandLogo';
import VehicleThumbnail from '@/components/vehicles/VehicleThumbnail';
import {
  buildAdminVehicleIdentityMap,
  resolveVehicleIdentity,
  type AdminFleetPayloadLite,
  type VehicleIdentityData,
} from '@/lib/vehicle-identity';

const ReservationFinancePanel = dynamic(
  () => import('./ReservationFinancePanel').then((m) => m.ReservationFinancePanel),
  { ssr: false, loading: () => <AppSkeleton height="180px" /> },
);
import { SearchParamsSync, useSyncedSearchQuery } from '@/components/SearchParamsSync';
import {
  adminAvailabilityUrl,
  adminCustomerUrl,
  adminFinanceUrl,
  adminHistoryUrl,
  adminMaintenanceUrl,
  adminRentalUrl,
  adminReturnUrl,
  adminVehicleUrl,
  cleanSafeId,
  replaceQueryParams,
  scrollAndHighlightElement,
} from '@/lib/deep-links';

const SYNC_TIME_FMT = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

interface Reservation {
  id: string;
  reservationNumber: string;
  vehicleId: string;
  customerId: string;
  pickupAt: string;
  returnAt: string;
  rentalDays: number;
  dailyPrice: string;
  depositAmount: string;
  totalAmount: string;
  status: string;
  createdAt: string;
  customerNotes: string | null;
  decisionReason: string | null;
  noShowAt?: string | null;
  noShowReason?: string | null;
  archivedAt?: string | null;
  archivedBy?: string | null;
  pickupLocation?: string | null;
  dropoffLocation?: string | null;
  paymentDeadlineAt?: string | null;
  paidAt?: string | null;
  handoverAt?: string | null;
  handoverBy?: string | null;
  handoverInspection?: Record<string, unknown> | null;
  returnConfirmedAt?: string | null;
  returnConfirmedBy?: string | null;
  returnInspection?: Record<string, unknown> | null;
  depositRefundStatus?: string | null;
  depositRefundedAmount?: string | null;
  depositRetainedAmount?: string | null;
  depositRetentionReason?: string | null;
  brandId?: string | null;
  brandName?: string | null;
  modelName?: string | null;
  brandLogoUrl?: string | null;
  imageUrl?: string | null;
  vehicleName?: string | null;
  licensePlate?: string | null;
  vehicleYear?: number | null;
  categoryName?: string | null;
  customerName?: string | null;
  customerEmail?: string | null;
}

interface Vehicle {
  id: string;
  brandName: string;
  modelName: string;
  brandLogoUrl?: string | null;
  imageUrl?: string | null;
  licensePlate?: string | null;
}

interface Customer {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
}

interface EditForm {
  vehicleId: string;
  pickupAt: string;
  returnAt: string;
}

interface EditPreview {
  available: boolean;
  message: string | null;
  currentTotal: string;
  newTotal: string;
  priceDifference: string;
  rentalDays: number;
  pickupLocationName: string | null;
  dropoffLocationName: string | null;
}

async function errorMessage(response: Response): Promise<string> {
  const err = await readApiError(
    response,
    'Unable to complete the reservation request right now. Please try again.',
  );
  return err.message;
}

function toLocalDateKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const RESERVATION_PAGE_SIZE = 20;
const TERMINAL_HISTORY_STATUSES = new Set([
  'completed',
  'cancelled',
  'cancelled_unpaid',
  'rejected',
  'expired',
  'no_show',
]);

interface StatusMeta {
  label: string;
  badgeClass: string;
  description: string;
}

const RESERVATION_STATUS_META: Record<string, StatusMeta> = {
  pending: {
    label: 'Needs approval',
    badgeClass: 'badgePending',
    description: 'Submitted by customer; awaiting administrator review.',
  },
  awaiting_payment: {
    label: 'Awaiting Payment',
    badgeClass: 'badgeAwaiting',
    description: 'Approved by concierge; awaiting customer payment and deposit before the payment deadline.',
  },
  confirmed: {
    label: 'Confirmed',
    badgeClass: 'badgeConfirmed',
    description: 'Payment guaranteed and vehicle secured for the scheduled journey dates.',
  },
  active_rental: {
    label: 'On the road',
    badgeClass: 'badgeActive',
    description: 'Vehicle keys dispatched and currently in customer custody.',
  },
  converted: {
    label: 'Converted to Rental',
    badgeClass: 'badgeConverted',
    description: 'Reservation dispatched and converted to an active rental agreement in fleet operations.',
  },
  completed: {
    label: 'Completed',
    badgeClass: 'badgeCompleted',
    description: 'Rental lifecycle completed, vehicle inspected, and deposit settled.',
  },
  rejected: {
    label: 'Rejected',
    badgeClass: 'badgeRejected',
    description: 'Reservation declined by an authorized administrator.',
  },
  cancelled: {
    label: 'Cancelled',
    badgeClass: 'badgeCancelled',
    description: 'Reservation voluntarily cancelled prior to trip commencement.',
  },
  cancelled_unpaid: {
    label: 'Cancelled — Unpaid',
    badgeClass: 'badgeCancelledUnpaid',
    description: 'Payment was not completed within the mandatory guarantee window.',
  },
  no_show: {
    label: 'No Show',
    badgeClass: 'badgeNoShow',
    description: 'Customer did not arrive for pickup within the booking window.',
  },
  expired: {
    label: 'Expired',
    badgeClass: 'badgeExpired',
    description: 'Booking reservation or authorization expired according to business rules.',
  },
};

export default function AdminReservationsPage() {
  const confirm = useConfirm();
  const siteSettings = useSiteSettings();
  const toast = useToast();
  const { ensureVerified } = useAdminStepUp();

  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [adminIdentityMap, setAdminIdentityMap] = useState<Map<string, VehicleIdentityData>>(
    () => new Map(),
  );
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastSync, setLastSync] = useState<string>('');
  const [showFilters, setShowFilters] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Filtering states
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [status, setStatus] = useState('all');
  const [vehicleFilter, setVehicleFilter] = useState('all');
  const [customerFilter, setCustomerFilter] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [archiveFilter, setArchiveFilter] = useState<'active' | 'archived' | 'all'>('active');
  const [sortBy, setSortBy] = useState<'created_desc' | 'pickup_asc' | 'amount_desc'>('created_desc');
  const [page, setPage] = useState(1);
  const [financeRefreshNonce, setFinanceRefreshNonce] = useState(0);

  // Direct entry view

  // Inspection Drawer & Selection
  const [inspectingReservation, setInspectingReservation] = useState<Reservation | null>(null);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const fallbackQuery = useSyncedSearchQuery();
  const [urlQuery, setUrlQuery] = useState<string>(fallbackQuery);
  const [deepLinkNotice, setDeepLinkNotice] = useState<string | null>(null);
  const effectiveQuery = urlQuery;

  // Rejection Dialog State
  const [rejectModalReservation, setRejectModalReservation] = useState<Reservation | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  // Edit Modal State
  const [editing, setEditing] = useState<Reservation | null>(null);
  const [editForm, setEditForm] = useState<EditForm>({ vehicleId: '', pickupAt: '', returnAt: '' });
  const [editPreview, setEditPreview] = useState<EditPreview | null>(null);
  const [editMessage, setEditMessage] = useState('');
  const [editBusy, setEditBusy] = useState(false);
  const [editValidated, setEditValidated] = useState<string | null>(null);
  const editRequestSeq = useRef(0);

  const [processing, setProcessing] = useState<string | null>(null);

  // Current time state
  const [currentTime, setCurrentTime] = useState<number | null>(null);
  useEffect(() => {
    const update = () => setCurrentTime(Date.now());
    const start = window.setTimeout(update, 0);
    const timer = window.setInterval(update, 60000);
    return () => {
      window.clearTimeout(start);
      window.clearInterval(timer);
    };
  }, []);

  // Sync / Refresh
  async function refresh(silent = false) {
    if (!silent) setIsRefreshing(true);
    try {
      const response = await fetch('/api/admin/reservations', { cache: 'no-store' });
      if (!response.ok) throw new Error(await errorMessage(response));
      const result: unknown = await response.json();
      if (!Array.isArray(result)) throw new Error('Invalid reservations response.');
      setReservations(result as Reservation[]);
      setError('');
      setFinanceRefreshNonce((n) => n + 1);
      setLastSync(SYNC_TIME_FMT.format(new Date()));
      // If a reservation is being inspected, update its state
      setInspectingReservation((prev) => {
        if (!prev) return null;
        return (result as Reservation[]).find((r) => r.id === prev.id) || prev;
      });
    } catch (caught) {
      if (!silent) {
        const msg = caught instanceof Error ? caught.message : 'Failed to refresh data.';
        setError(msg);
      }
    } finally {
      if (!silent) setIsRefreshing(false);
    }
  }

  // Initial Load
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [r, adminVehRes, c] = await Promise.all([
          fetch('/api/admin/reservations', { cache: 'no-store' }),
          fetch('/api/admin/vehicles', { cache: 'no-store' }),
          fetch('/api/admin/customers', { cache: 'no-store' }),
        ]);
        if (!r.ok) throw new Error(await errorMessage(r));
        const resList: unknown = await r.json();
        if (!Array.isArray(resList)) throw new Error('Invalid reservation list.');
        if (!active) return;
        const typedRes = resList as Reservation[];
        setReservations(typedRes);
        setLastSync(SYNC_TIME_FMT.format(new Date()));
        if (adminVehRes.ok) {
          const payload = (await adminVehRes.json()) as AdminFleetPayloadLite;
          const idMap = buildAdminVehicleIdentityMap(payload);
          setAdminIdentityMap(idMap);
          setVehicles(
            Array.from(idMap.values()).map((item) => ({
              id: item.vehicleId!,
              brandName: item.brandName ?? 'Luxury',
              modelName: item.modelName ?? item.vehicleName,
              brandLogoUrl: item.brandLogoUrl,
              imageUrl: item.imageUrl,
              licensePlate: item.licensePlate,
            })),
          );
        } else {
          // Fallback for non-admin staff accounts: derive filter vehicles from reservation history + public catalogue
          const fallbackVehRes = await fetch('/api/vehicles/catalog', { cache: 'no-store' }).catch(() => null);
          const deduped = new Map<string, Vehicle>();
          if (fallbackVehRes && fallbackVehRes.ok) {
            const catData: unknown = await fallbackVehRes.json();
            if (Array.isArray(catData)) {
              for (const v of catData as Vehicle[]) {
                deduped.set(v.id, v);
              }
            }
          }
          for (const item of typedRes) {
            if (!deduped.has(item.vehicleId)) {
              deduped.set(item.vehicleId, {
                id: item.vehicleId,
                brandName: item.brandName ?? '',
                modelName: item.modelName ?? item.vehicleName ?? item.vehicleId.slice(0, 8),
                brandLogoUrl: item.brandLogoUrl ?? null,
                imageUrl: item.imageUrl ?? null,
                licensePlate: item.licensePlate ?? null,
              });
            }
          }
          setVehicles(Array.from(deduped.values()));
        }
        if (c.ok) {
          const data: unknown = await c.json();
          if (Array.isArray(data)) setCustomers(data as Customer[]);
        }
      } catch (caught) {
        if (active) setError(caught instanceof Error ? caught.message : 'Unable to load reservations.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  // Helper mappings
  const customerMap = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);
  const vehicleMap = useMemo(() => {
    const m = new Map<string, VehicleIdentityData>();
    for (const [k, v] of adminIdentityMap.entries()) m.set(k, v);
    for (const v of vehicles) {
      if (!m.has(v.id)) {
        m.set(v.id, resolveVehicleIdentity(v));
      }
    }
    return m;
  }, [adminIdentityMap, vehicles]);

  const customerName = (id: string, res?: Reservation) => {
    const customer = customerMap.get(id);
    if (customer) return `${customer.firstName} ${customer.lastName}`;
    if (res?.customerName?.trim()) return res.customerName.trim();
    return id.slice(0, 8);
  };

  const customerEmail = (id: string, res?: Reservation) =>
    customerMap.get(id)?.email || res?.customerEmail?.trim() || '';

  const identityOfReservation = (r: Reservation) =>
    resolveVehicleIdentity(r, vehicleMap);

  const vehicleName = (id: string, res?: Reservation) => {
    if (res) return identityOfReservation(res).vehicleName;
    return vehicleMap.get(id)?.vehicleName ?? id.slice(0, 8);
  };

  // KPIs
  const totalActiveCount = useMemo(
    () => reservations.filter((r) => !r.archivedAt).length,
    [reservations],
  );
  const archivedCount = useMemo(
    () => reservations.filter((r) => Boolean(r.archivedAt)).length,
    [reservations],
  );
  const pendingCount = useMemo(() => reservations.filter((r) => r.status === 'pending' && !r.archivedAt).length, [reservations]);
  const awaitingPaymentCount = useMemo(() => reservations.filter((r) => r.status === 'awaiting_payment' && !r.archivedAt).length, [reservations]);
  const confirmedCount = useMemo(() => reservations.filter((r) => r.status === 'confirmed' && !r.archivedAt).length, [reservations]);
  const activeRentalCount = useMemo(
    () => reservations.filter((r) => (r.status === 'active_rental' || r.status === 'converted') && !r.archivedAt).length,
    [reservations],
  );
  const completedCount = useMemo(() => reservations.filter((r) => r.status === 'completed' && !r.archivedAt).length, [reservations]);

  // Operational window for confirmed rentals

  // Archive permission
  const canArchive = (r: Reservation): boolean => {
    if (r.archivedAt) return true;
    if (['rejected', 'cancelled', 'cancelled_unpaid', 'completed', 'expired', 'no_show'].includes(r.status)) {
      return true;
    }
    if (r.status !== 'confirmed') return false;
    return currentTime !== null && new Date(r.returnAt).getTime() <= currentTime;
  };

  // A request cannot be approved once its start date has passed.
  const isPickupPast = (r: Reservation) =>
    currentTime !== null && new Date(r.pickupAt).getTime() <= currentTime;

  // The keys can be handed over from 12 hours before the booked pickup time.
  const isHandoverOpen = (r: Reservation) =>
    currentTime !== null &&
    new Date(r.pickupAt).getTime() - 12 * 60 * 60 * 1000 <= currentTime &&
    new Date(r.returnAt).getTime() > currentTime;

  // Edit permission
  const canEdit = (r: Reservation) =>
    currentTime !== null &&
    (r.status === 'pending' || r.status === 'confirmed') &&
    new Date(r.pickupAt).getTime() > currentTime;

  // Filtered & sorted reservations
  const visible = useMemo(() => {
    const filtered = reservations.filter((r) => {
      const c = customerMap.get(r.customerId);
      const cName = c ? `${c.firstName} ${c.lastName}` : (r.customerName?.trim() || r.customerId.slice(0, 8));
      const cEmail = c?.email || r.customerEmail || '';
      const vIdentity = resolveVehicleIdentity(r, vehicleMap);
      const vName = vIdentity.vehicleName;
      const searchTarget = `${r.reservationNumber} ${cName} ${cEmail} ${vName} ${vIdentity.licensePlate ?? ''}`.toLowerCase();
      const query = deferredSearch.toLowerCase().trim();
      const pickupKey = toLocalDateKey(r.pickupAt);
      const returnKey = toLocalDateKey(r.returnAt);

      return (
        searchTarget.includes(query) &&
        (status === 'all' || r.status === status) &&
        (vehicleFilter === 'all' || r.vehicleId === vehicleFilter) &&
        (customerFilter === 'all' || r.customerId === customerFilter) &&
        (archiveFilter === 'all' || (archiveFilter === 'archived') === Boolean(r.archivedAt)) &&
        (!fromDate || returnKey >= fromDate) &&
        (!toDate || pickupKey <= toDate)
      );
    });

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      if (sortBy === 'pickup_asc') {
        return new Date(a.pickupAt).getTime() - new Date(b.pickupAt).getTime();
      }
      if (sortBy === 'amount_desc') {
        return (Number(b.totalAmount) || 0) - (Number(a.totalAmount) || 0);
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
    return sorted;
  }, [reservations, deferredSearch, status, vehicleFilter, customerFilter, archiveFilter, fromDate, toDate, sortBy, customerMap, vehicleMap]);

  const pagedVisible = useMemo(
    () => paginateItems(visible, page, RESERVATION_PAGE_SIZE),
    [visible, page],
  );

  const hasActiveFilters =
    search !== '' ||
    status !== 'all' ||
    vehicleFilter !== 'all' ||
    customerFilter !== 'all' ||
    fromDate !== '' ||
    toDate !== '' ||
    archiveFilter !== 'active' ||
    sortBy !== 'created_desc';

  function resetAllFilters() {
    setSearch('');
    setStatus('all');
    setVehicleFilter('all');
    setCustomerFilter('all');
    setFromDate('');
    setToDate('');
    setArchiveFilter('active');
    setSortBy('created_desc');
    setPage(1);
    setDeepLinkNotice(null);
    replaceQueryParams({
      reservationId: null,
      focus: null,
      customerId: null,
      vehicleId: null,
      status: null,
      tab: null,
    });
  }

  function handleExportCsv() {
    const ok = downloadCsv(
      `luxecars-reservations-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Reservation #',
        'Status',
        'Vehicle',
        'Plate',
        'Customer',
        'Email',
        'Pickup Location',
        'Dropoff Location',
        'Pickup At',
        'Return At',
        'Days',
        'Daily Rate (EUR)',
        'Total (EUR)',
        'Deposit (EUR)',
        'Refunded (EUR)',
        'Retained (EUR)',
        'Created At',
        'Archived At',
      ],
      visible.map((r) => [
        r.reservationNumber,
        RESERVATION_STATUS_META[r.status]?.label ?? formatEnumLabel(r.status),
        vehicleName(r.vehicleId, r),
        vehicleMap.get(r.vehicleId)?.licensePlate ?? r.licensePlate ?? '',
        customerName(r.customerId, r),
        customerEmail(r.customerId, r),
        r.pickupLocation ?? '',
        r.dropoffLocation ?? '',
        formatCsvDateTime(r.pickupAt),
        formatCsvDateTime(r.returnAt),
        r.rentalDays,
        formatCsvAmount(r.dailyPrice),
        formatCsvAmount(r.totalAmount),
        formatCsvAmount(r.depositAmount),
        formatCsvAmount(r.depositRefundedAmount ?? 0),
        formatCsvAmount(r.depositRetainedAmount ?? 0),
        formatCsvDateTime(r.createdAt),
        formatCsvDateTime(r.archivedAt),
      ]),
    );
    if (ok) {
      toast.success(`Exported ${visible.length} reservation(s) to CSV.`, 'Export Complete');
    } else {
      toast.info('No matching reservations to export.', 'Nothing to Export');
    }
  }

  function openReservationDossier(reservation: Reservation) {
    setInspectingReservation(reservation);
    setDeepLinkNotice(null);
    replaceQueryParams({ reservationId: reservation.id }, 'push');
  }

  function closeReservationDossier() {
    setInspectingReservation(null);
    replaceQueryParams({ reservationId: null, focus: null, tab: null });
  }

  // Authoritative Deep-Link Resolver (?reservationId=..., ?focus=RES-..., ?customerId=..., ?vehicleId=..., ?status=..., ?tab=finance)
  useEffect(() => {
    let scrollTimer: number | undefined;
    let clearTimer: number | undefined;
    const syncTimer = window.setTimeout(() => {
      const params = new URLSearchParams(effectiveQuery);
      const urlStatus = params.get('status');
      const validStatuses = [
        'all',
        'pending',
        'awaiting_payment',
        'confirmed',
        'active_rental',
        'converted',
        'completed',
        'cancelled_unpaid',
        'cancelled',
        'rejected',
        'no_show',
        'expired',
      ];

      const rawReservationId = params.get('reservationId');
      const reservationId = cleanSafeId(rawReservationId);
      const focus = params.get('focus')?.trim() || '';
      const rawCustomerId = params.get('customerId');
      const customerId = cleanSafeId(rawCustomerId);
      const rawVehicleId = params.get('vehicleId');
      const vehicleId = cleanSafeId(rawVehicleId);
      const tabParam = params.get('tab')?.trim() || '';

      if (
        (rawReservationId && !reservationId) ||
        (rawCustomerId && !customerId) ||
        (rawVehicleId && !vehicleId)
      ) {
        setInspectingReservation(null);
        setDeepLinkNotice('The requested reservation link identifier is invalid.');
        return;
      }

      if (urlStatus && validStatuses.includes(urlStatus) && !reservationId && !focus) {
        setStatus(urlStatus);
      }

      if (loading || error) return;

      if (reservationId || focus) {
        const target = reservations.find(
          (r) =>
            (reservationId && r.id === reservationId) ||
            (focus && r.reservationNumber.toUpperCase() === focus.toUpperCase()),
        );

        if (!target) {
          setInspectingReservation(null);
          setDeepLinkNotice(
            `Reservation ${reservationId ? `ID "${reservationId}"` : `"${focus}"`} was not found or has been permanently removed.`,
          );
          return;
        }

        setDeepLinkNotice(null);
        setStatus('all');
        setVehicleFilter('all');
        setCustomerFilter('all');
        setArchiveFilter('all');
        setSortBy('created_desc');
        setFromDate('');
        setToDate('');
        setSearch('');
        const targetIndex = [...reservations]
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
          .findIndex((r) => r.id === target.id);
        setPage(targetIndex >= 0 ? Math.floor(targetIndex / RESERVATION_PAGE_SIZE) + 1 : 1);
        setFocusedId(target.id);
        setInspectingReservation(target);

        scrollTimer = window.setTimeout(() => {
          const isMobileView =
            typeof window !== 'undefined' && window.matchMedia('(max-width: 1260px)').matches;
          const selector = isMobileView
            ? `#reservation-card-${CSS.escape(target.id)}`
            : `#reservation-${CSS.escape(target.id)}`;
          scrollAndHighlightElement(selector);
          if (tabParam === 'finance') {
            scrollAndHighlightElement('#drawer-finance-section');
          }
        }, 180);
        clearTimer = window.setTimeout(() => setFocusedId(null), 3200);
        return;
      }

      if (customerId) {
        const existsInCustomers = customers.length === 0 || customers.some((c) => c.id === customerId) || reservations.some((r) => r.customerId === customerId);
        if (!existsInCustomers) {
          setDeepLinkNotice(`Customer ID "${customerId}" was not found.`);
        } else {
          setDeepLinkNotice(null);
          setCustomerFilter(customerId);
          setArchiveFilter('all');
        }
        return;
      }

      if (vehicleId) {
        const existsInVehicles = vehicles.length === 0 || vehicles.some((v) => v.id === vehicleId) || reservations.some((r) => r.vehicleId === vehicleId);
        if (!existsInVehicles) {
          setDeepLinkNotice(`Vehicle ID "${vehicleId}" was not found.`);
        } else {
          setDeepLinkNotice(null);
          setVehicleFilter(vehicleId);
          setArchiveFilter('all');
        }
        return;
      }

      setDeepLinkNotice(null);
    }, 0);
    return () => {
      window.clearTimeout(syncTimer);
      if (scrollTimer) window.clearTimeout(scrollTimer);
      if (clearTimer) window.clearTimeout(clearTimer);
    };
  }, [effectiveQuery, loading, error, reservations, customers, vehicles]);

  // Copy reservation number
  async function copyResNumber(num: string) {
    try {
      await navigator.clipboard.writeText(num);
      toast.success(`Copied ${num} to clipboard`, 'Copied');
    } catch {
      toast.info(num, 'Reservation Number');
    }
  }

  // Operations
  async function approveReservation(reservation: Reservation) {
    if (processing) return;
    const approved = await confirm({
      title: 'Approve reservation',
      message: `Reservation ${reservation.reservationNumber} will be approved. The customer will receive an email inviting them to pay within ${paymentWindow(siteSettings)}.`,
      confirmLabel: 'Approve & Request Payment',
      cancelLabel: 'Cancel',
      tone: 'success',
    });
    if (!approved) return;

    setProcessing(reservation.reservationNumber);
    setError('');
    setSuccess('');
    try {
      const sendApproval = (licenceChecked: boolean) =>
        fetch('/api/admin/reservations', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            reservationNumber: reservation.reservationNumber,
            action: 'approve',
            licenceChecked,
          }),
        });
      let response = await sendApproval(false);
      if (response.status === 409) {
        // Setting "licence check": the team confirms it has seen the licence.
        const refusal = (await response.clone().json().catch(() => null)) as
          | { code?: string; message?: string }
          | null;
        if (refusal?.code === 'LICENCE_CHECK_REQUIRED') {
          const licenceChecked = await confirm({
            title: 'Have you checked the licence?',
            message: refusal.message ?? "Check the customer's licence before approving.",
            confirmLabel: 'Yes, licence checked',
            cancelLabel: 'Not yet',
          });
          if (!licenceChecked) return;
          response = await sendApproval(true);
        }
      }
      if (!response.ok) throw new Error(await errorMessage(response));
      await refresh(true);
      const outcome = `Reservation ${reservation.reservationNumber} has been approved. Stripe payment window generated.`;
      setSuccess(outcome);
      toast.success(outcome, 'Reservation approved');
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Action failed.';
      setError(message);
      toast.error(message, 'Approval failed');
    } finally {
      setProcessing(null);
    }
  }

  function openRejectModal(reservation: Reservation) {
    setRejectModalReservation(reservation);
    setRejectReason('');
  }

  async function submitRejection() {
    if (!rejectModalReservation || processing) return;
    const reason = rejectReason.trim();
    if (reason.length < 5 || reason.length > 500) {
      toast.error('Rejection reason must be between 5 and 500 characters.', 'Validation');
      return;
    }

    setProcessing(rejectModalReservation.reservationNumber);
    setError('');
    setSuccess('');
    try {
      const response = await fetch('/api/admin/reservations', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reservationNumber: rejectModalReservation.reservationNumber,
          action: 'reject',
          reason,
        }),
      });
      if (!response.ok) throw new Error(await errorMessage(response));
      const payload = (await response.json().catch(() => null)) as
        | { archivedAt?: string | null; reservation?: { archivedAt?: string | null } }
        | null;
      const autoArchived = Boolean(payload?.archivedAt ?? payload?.reservation?.archivedAt);
      await refresh(true);
      const outcome = `Reservation ${rejectModalReservation.reservationNumber} has been rejected.${autoArchived ? ' Automatically moved to Archived.' : ''}`;
      setSuccess(outcome);
      toast.success(outcome, 'Reservation rejected');
      setRejectModalReservation(null);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Rejection failed.';
      setError(message);
      toast.error(message, 'Rejection failed');
    } finally {
      setProcessing(null);
    }
  }

  async function cancelUnpaid(reservation: Reservation) {
    if (processing) return;
    if (!(await ensureVerified({ actionLabel: `Cancel unpaid reservation ${reservation.reservationNumber}` }))) return;
    const approved = await confirm({
      title: 'Cancel unpaid booking',
      message: `Reservation ${reservation.reservationNumber} will be marked as CANCELLED_UNPAID and its vehicle released back to the fleet.`,
      confirmLabel: 'Cancel unpaid booking',
      cancelLabel: 'Keep booking',
      tone: 'danger',
    });
    if (!approved) return;

    setProcessing(reservation.reservationNumber);
    setError('');
    setSuccess('');
    try {
      const response = await fetch('/api/admin/reservations', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reservationNumber: reservation.reservationNumber,
          action: 'cancel_unpaid',
        }),
      });
      if (!response.ok) throw new Error(await errorMessage(response));
      const payload = (await response.json().catch(() => null)) as
        | { archivedAt?: string | null; reservation?: { archivedAt?: string | null } }
        | null;
      const autoArchived = Boolean(payload?.archivedAt ?? payload?.reservation?.archivedAt);
      await refresh(true);
      const msg = `Reservation ${reservation.reservationNumber} cancelled due to expired payment window.${autoArchived ? ' Automatically moved to Archived.' : ''}`;
      setSuccess(msg);
      toast.success(msg, 'Reservation cancelled');
    } catch (caught) {
      const msg = caught instanceof Error ? caught.message : 'Action failed';
      setError(msg);
      toast.error(msg, 'Cancellation');
    } finally {
      setProcessing(null);
    }
  }

  async function setArchive(reservation: Reservation, archive: boolean) {
    if (processing) return;
    if (
      !(await ensureVerified({
        actionLabel: `${archive ? 'Archive' : 'Restore'} reservation ${reservation.reservationNumber}`,
      }))
    ) {
      return;
    }
    const approved = await confirm({
      title: archive ? 'Archive reservation' : 'Restore reservation',
      message: archive
        ? `Reservation ${reservation.reservationNumber} will be archived and hidden from active operations.`
        : `Reservation ${reservation.reservationNumber} will be restored to active operations.`,
      confirmLabel: archive ? 'Archive reservation' : 'Restore reservation',
      cancelLabel: 'Cancel',
    });
    if (!approved) return;

    setProcessing(reservation.reservationNumber);
    setError('');
    setSuccess('');
    try {
      const response = await fetch('/api/admin/reservations', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reservationNumber: reservation.reservationNumber,
          action: archive ? 'archive' : 'restore',
        }),
      });
      if (!response.ok) throw new Error(await errorMessage(response));
      await refresh(true);
      const outcome = `Reservation ${reservation.reservationNumber} has been ${archive ? 'archived' : 'restored'}.`;
      setSuccess(outcome);
      toast.success(outcome, 'Reservation updated');
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Action failed.';
      setError(message);
      toast.error(message, 'Reservation update failed');
    } finally {
      setProcessing(null);
    }
  }

  async function handOverCar(reservation: Reservation) {
    if (processing) return;
    if (!(await ensureVerified({ actionLabel: `Hand over the car for ${reservation.reservationNumber}` }))) return;
    const approved = await confirm({
      title: 'Hand over the car?',
      message: `Check the customer's identity and original driving licence first. The rental for ${reservation.reservationNumber} starts now.`,
      confirmLabel: 'Yes, keys handed over',
      cancelLabel: 'Not yet',
    });
    if (!approved) return;

    setProcessing(reservation.reservationNumber);
    setError('');
    setSuccess('');
    try {
      const response = await fetch('/api/admin/reservations', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reservationNumber: reservation.reservationNumber, action: 'handover' }),
      });
      if (!response.ok) throw new Error(await errorMessage(response));
      await refresh(true);
      const outcome = `The car is with the customer. Rental ${reservation.reservationNumber} has started.`;
      setSuccess(outcome);
      toast.success(outcome, 'Car handed over');
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Action failed.';
      setError(message);
      toast.error(message, 'Handover failed');
    } finally {
      setProcessing(null);
    }
  }

  async function removeReservation(reservation: Reservation) {
    if (processing) return;
    if (!(await ensureVerified({ actionLabel: `Delete reservation ${reservation.reservationNumber}` }))) return;
    const approved = await confirm({
      title: 'Delete reservation',
      message: `Reservation ${reservation.reservationNumber} will be permanently deleted from the database. This action cannot be undone.`,
      confirmLabel: 'Delete reservation',
      cancelLabel: 'Cancel',
      tone: 'danger',
    });
    if (!approved) return;

    setProcessing(reservation.reservationNumber);
    setError('');
    setSuccess('');
    try {
      const response = await fetch(`/api/admin/reservations?reservationNumber=${encodeURIComponent(reservation.reservationNumber)}`, {
        method: 'DELETE',
      });
      if (!response.ok) throw new Error(await errorMessage(response));
      // Close first: this also clears the reservation from the URL, which
      // would otherwise be reported as "not found" after the refresh.
      if (inspectingReservation?.id === reservation.id) {
        closeReservationDossier();
      }
      await refresh(true);
      const outcome = `Reservation ${reservation.reservationNumber} has been permanently deleted.`;
      setSuccess(outcome);
      toast.success(outcome, 'Reservation deleted');
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Action failed.';
      setError(message);
      toast.error(message, 'Deletion failed');
    } finally {
      setProcessing(null);
    }
  }

  // Edit logic
  async function openEdit(r: Reservation) {
    if (!(await ensureVerified({ actionLabel: `Edit reservation ${r.reservationNumber}` }))) return;
    setEditing(r);
    editRequestSeq.current += 1;
    setEditPreview(null);
    setEditValidated(null);
    setEditMessage('');
    setEditForm({
      vehicleId: r.vehicleId,
      pickupAt: toLocalDateTimeInput(r.pickupAt),
      returnAt: toLocalDateTimeInput(r.returnAt),
    });
  }

  function updateEditForm(patch: Partial<EditForm>) {
    setEditForm((form) => ({ ...form, ...patch }));
    editRequestSeq.current += 1;
    setEditPreview(null);
    setEditValidated(null);
    setEditMessage('');
  }

  function closeEdit() {
    editRequestSeq.current += 1;
    setEditing(null);
    setEditPreview(null);
    setEditValidated(null);
    setEditMessage('');
  }

  function buildEditPayload(): Record<string, string> {
    if (!editing) return {};
    const payload: Record<string, string> = {};
    if (editForm.vehicleId && editForm.vehicleId !== editing.vehicleId) payload.vehicleId = editForm.vehicleId;
    if (editForm.pickupAt && editForm.pickupAt !== toLocalDateTimeInput(editing.pickupAt)) {
      payload.pickupAt = new Date(editForm.pickupAt).toISOString();
    }
    if (editForm.returnAt && editForm.returnAt !== toLocalDateTimeInput(editing.returnAt)) {
      payload.returnAt = new Date(editForm.returnAt).toISOString();
    }
    return payload;
  }

  function validateEditForm(): string | null {
    if (!editing) return null;
    const pickupIso = editForm.pickupAt ? new Date(editForm.pickupAt).toISOString() : new Date(editing.pickupAt).toISOString();
    const returnIso = editForm.returnAt ? new Date(editForm.returnAt).toISOString() : new Date(editing.returnAt).toISOString();
    if (new Date(returnIso).getTime() <= new Date(pickupIso).getTime()) {
      return 'The rental end date must be after the rental start date.';
    }
    return null;
  }

  async function previewEdit() {
    if (!editing || editBusy) return;
    const payload = buildEditPayload();
    if (Object.keys(payload).length === 0) {
      setEditPreview(null);
      setEditValidated(null);
      setEditMessage('Change at least one value to preview the impact.');
      return;
    }
    const invalid = validateEditForm();
    if (invalid) {
      setEditPreview(null);
      setEditValidated(null);
      setEditMessage(invalid);
      return;
    }
    const signature = JSON.stringify(payload);
    const seq = ++editRequestSeq.current;
    setEditBusy(true);
    setEditMessage('');
    setEditPreview(null);
    setEditValidated(null);
    try {
      const response = await fetch(`/api/admin/reservations/${encodeURIComponent(editing.reservationNumber)}/edit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!response.ok) throw new Error(await errorMessage(response));
      const data: EditPreview = await response.json();
      if (seq !== editRequestSeq.current) return;
      setEditPreview(data);
      if (data.available) {
        setEditValidated(signature);
        setEditMessage('');
      } else {
        setEditValidated(null);
        setEditMessage(data.message ?? 'The new period is unavailable.');
      }
    } catch (caught) {
      if (seq !== editRequestSeq.current) return;
      setEditValidated(null);
      setEditMessage(caught instanceof Error ? caught.message : 'Preview failed.');
    } finally {
      setEditBusy(false);
    }
  }

  async function saveEdit() {
    if (!editing || editBusy) return;
    const payload = buildEditPayload();
    if (Object.keys(payload).length === 0) {
      setEditMessage('No modification to save.');
      return;
    }
    if (editValidated !== JSON.stringify(payload)) {
      setEditMessage('Check availability & price for the current values before saving.');
      return;
    }
    const approved = await confirm({
      title: 'Update reservation',
      message: `Reservation ${editing.reservationNumber} will be updated. Availability is rechecked and prices recalculated by the server.`,
      confirmLabel: 'Save changes',
      cancelLabel: 'Cancel',
    });
    if (!approved) return;

    setEditBusy(true);
    try {
      setEditMessage('');
      const response = await fetch(`/api/admin/reservations/${encodeURIComponent(editing.reservationNumber)}/edit`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!response.ok) throw new Error(await errorMessage(response));
      const result = (await response.json()) as { priceDifference?: string };
      const number = editing.reservationNumber;
      await refresh(true);
      setFinanceRefreshNonce((n) => n + 1);
      setEditing(null);
      setEditPreview(null);
      setEditValidated(null);
      const diff = result?.priceDifference ? ` Price change: ${formatAmount(result.priceDifference)} EUR.` : '';
      const outcome = `Reservation ${number} has been updated.${diff}`;
      setSuccess(outcome);
      toast.success(outcome, 'Reservation updated');
    } catch (caught) {
      setEditValidated(null);
      const message = caught instanceof Error ? caught.message : 'Update failed.';
      setEditMessage(message);
      toast.error(message, 'Reservation update error');
    } finally {
      setEditBusy(false);
    }
  }

  // Format Status Badge
  function renderStatusBadge(statusStr: string) {
    const meta = RESERVATION_STATUS_META[statusStr] || {
      label: statusStr.replace(/_/g, ' '),
      badgeClass: 'badgePending',
      description: 'Reservation status recorded in system.',
    };

    const badgeClass = styles[meta.badgeClass as keyof typeof styles] || styles.badgePending;

    return (
      <span className={`${styles.statusBadge} ${badgeClass}`} title={meta.description}>
        <span className={styles.statusDot} />
        {meta.label}
      </span>
    );
  }

  // Handle escape to close drawer
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        if (rejectModalReservation) {
          if (!processing) setRejectModalReservation(null);
        } else if (editing) {
          if (!processing && !editBusy) closeEdit();
        } else if (inspectingReservation) {
          closeReservationDossier();
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [inspectingReservation, editing, rejectModalReservation, processing, editBusy]);

  return (
    <main className={styles.page}>
      <section className={styles.container}>
        {/* Navigation & Controls */}
        <SearchParamsSync onQueryChange={setUrlQuery} />

        {/* Editorial Executive Header */}
        <header className={styles.header}>
          <div className={styles.headerText}>
            <h1 className={styles.title}>
              Reservations
            </h1>
          </div>

          <div className={styles.lastSync}>
            {lastSync && <span>{lastSync}</span>}
            <button
              type="button"
              className={styles.refreshButton}
              onClick={handleExportCsv}
              disabled={loading || visible.length === 0}
              title="Export CSV"
            >
              <Download size={14} />
              Export CSV
            </button>
            <button
              type="button"
              className={styles.refreshButton}
              onClick={() => void refresh()}
              disabled={isRefreshing}
              title="Refresh reservations"
              aria-label="Refresh reservations"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className={isRefreshing ? styles.spin : ''}
              >
                <path d="M21 2v6h-6M3 12a9 9 0 0 1 15-6.7L21 8M3 22v-6h6M21 12a9 9 0 0 1-15 6.7L3 16" />
              </svg>
              Refresh
            </button>
          </div>
        </header>

        {/* Feedback Alerts */}
        {deepLinkNotice && (
          <div className="luxDeepLinkBanner" role="status">
            <span>{deepLinkNotice}</span>
            <div className="luxDeepLinkBannerActions">
              <button
                type="button"
                className="luxDeepLinkResetBtn"
                onClick={resetAllFilters}
              >
                Show All Reservations
              </button>
            </div>
          </div>
        )}

        {error && (
          <div role="alert" className={`${styles.feedbackAlert} ${styles.alertError}`}>
            <span>{error}</span>
            <button type="button" className={styles.alertDismiss} onClick={() => setError('')} aria-label="Dismiss error">
              ×
            </button>
          </div>
        )}
        {success && (
          <div role="status" className={`${styles.feedbackAlert} ${styles.alertSuccess}`}>
            <span>{success}</span>
            <button type="button" className={styles.alertDismiss} onClick={() => setSuccess('')} aria-label="Dismiss message">
              ×
            </button>
          </div>
        )}

        {/* Interactive KPI Quick-Filter Cards */}
        <div className={styles.kpiGrid} role="region" aria-label="Quick status filters">
          <button
            type="button"
            className={`${styles.kpiCard} ${styles.kpiTotal} ${status === 'all' && archiveFilter === 'active' ? styles.kpiCardActive : ''}`}
            onClick={() => {
              setStatus('all');
              setArchiveFilter('active');
              setPage(1);
            }}
          >
            <span className={styles.kpiLabel}>All current</span>
            <div className={styles.kpiValueRow}>
              <span className={styles.kpiValue}>{totalActiveCount}</span>
              <span className={styles.kpiIndicator} />
            </div>
          </button>

          <button
            type="button"
            className={`${styles.kpiCard} ${styles.kpiPending} ${status === 'pending' && archiveFilter === 'active' ? styles.kpiCardActive : ''}`}
            onClick={() => {
              setStatus('pending');
              setArchiveFilter('active');
              setPage(1);
            }}
          >
            <span className={styles.kpiLabel}>Needs approval</span>
            <div className={styles.kpiValueRow}>
              <span className={styles.kpiValue}>{pendingCount}</span>
              <span className={styles.kpiIndicator} />
            </div>
          </button>

          <button
            type="button"
            className={`${styles.kpiCard} ${styles.kpiAwaiting} ${status === 'awaiting_payment' && archiveFilter === 'active' ? styles.kpiCardActive : ''}`}
            onClick={() => {
              setStatus('awaiting_payment');
              setArchiveFilter('active');
              setPage(1);
            }}
          >
            <span className={styles.kpiLabel}>Unpaid</span>
            <div className={styles.kpiValueRow}>
              <span className={styles.kpiValue}>{awaitingPaymentCount}</span>
              <span className={styles.kpiIndicator} />
            </div>
          </button>

          <button
            type="button"
            className={`${styles.kpiCard} ${styles.kpiConfirmed} ${status === 'confirmed' && archiveFilter === 'active' ? styles.kpiCardActive : ''}`}
            onClick={() => {
              setStatus('confirmed');
              setArchiveFilter('active');
              setPage(1);
            }}
          >
            <span className={styles.kpiLabel}>Confirmed</span>
            <div className={styles.kpiValueRow}>
              <span className={styles.kpiValue}>{confirmedCount}</span>
              <span className={styles.kpiIndicator} />
            </div>
          </button>

          <button
            type="button"
            className={`${styles.kpiCard} ${styles.kpiActive} ${status === 'active_rental' && archiveFilter === 'active' ? styles.kpiCardActive : ''}`}
            onClick={() => {
              setStatus('active_rental');
              setArchiveFilter('active');
              setPage(1);
            }}
          >
            <span className={styles.kpiLabel}>On the road</span>
            <div className={styles.kpiValueRow}>
              <span className={styles.kpiValue}>{activeRentalCount}</span>
              <span className={styles.kpiIndicator} />
            </div>
          </button>

          <button
            type="button"
            className={`${styles.kpiCard} ${styles.kpiCompleted} ${status === 'completed' && archiveFilter === 'active' ? styles.kpiCardActive : ''}`}
            onClick={() => {
              setStatus('completed');
              setArchiveFilter('active');
              setPage(1);
            }}
          >
            <span className={styles.kpiLabel}>Completed</span>
            <div className={styles.kpiValueRow}>
              <span className={styles.kpiValue}>{completedCount}</span>
              <span className={styles.kpiIndicator} />
            </div>
          </button>

          <button
            type="button"
            className={`${styles.kpiCard} ${styles.kpiArchived} ${archiveFilter === 'archived' && status === 'all' ? styles.kpiCardActive : ''}`}
            onClick={() => {
              setStatus('all');
              setArchiveFilter('archived');
              setPage(1);
            }}
          >
            <span className={styles.kpiLabel}>Archived</span>
            <div className={styles.kpiValueRow}>
              <span className={styles.kpiValue}>{archivedCount}</span>
              <span className={styles.kpiIndicator} />
            </div>
          </button>
        </div>

        {/* Filters & Search Toolbar */}
        <div className={styles.toolbar} role="search" aria-label="Reservation search and filters">
          <div className={styles.searchRow}>
            <div className={styles.searchBox}>
              <span className={styles.searchIcon}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
              </span>
              <input
                type="text"
                className={styles.searchInput}
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search by name, car or number"
                aria-label="Search reservations"
              />
              {search && (
                <button
                  type="button"
                  className={styles.searchClear}
                  onClick={() => {
                    setSearch('');
                    setPage(1);
                  }}
                  aria-label="Clear search query"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <button
              type="button"
              className={styles.segmentButton}
              aria-expanded={showFilters}
              onClick={() => setShowFilters((open) => !open)}
            >
              {showFilters ? 'Hide filters' : 'More filters'}
            </button>
            {hasActiveFilters && !showFilters && (
              <button type="button" className={styles.resetFiltersBtn} onClick={resetAllFilters}>
                Clear filters
              </button>
            )}

            {showFilters && (
            <div className={styles.segmentedArchive} role="group" aria-label="Filter by archive state">
              <button
                type="button"
                className={`${styles.segmentButton} ${archiveFilter === 'active' ? styles.segmentButtonActive : ''}`}
                onClick={() => {
                  setArchiveFilter('active');
                  setPage(1);
                }}
              >
                Current
              </button>
              <button
                type="button"
                className={`${styles.segmentButton} ${archiveFilter === 'archived' ? styles.segmentButtonActive : ''}`}
                onClick={() => {
                  setArchiveFilter('archived');
                  setPage(1);
                }}
              >
                Archived ({archivedCount})
              </button>
              <button
                type="button"
                className={`${styles.segmentButton} ${archiveFilter === 'all' ? styles.segmentButtonActive : ''}`}
                onClick={() => {
                  setArchiveFilter('all');
                  setPage(1);
                }}
              >
                All
              </button>
            </div>
            )}
          </div>

          {showFilters && (
          <div className={styles.filterGrid}>
            <div className={styles.filterSelectGroup}>
              <AdminSelect
                id="res-filter-status"
                triggerSize="toolbar"
                ariaLabel="Filter by reservation status"
                value={status}
                onChange={(val) => {
                  setStatus(val);
                  setPage(1);
                }}
                options={[
                  { value: 'all', label: 'All statuses' },
                  { value: 'pending', label: 'Needs approval' },
                  { value: 'awaiting_payment', label: 'Awaiting Payment' },
                  { value: 'confirmed', label: 'Confirmed' },
                  { value: 'active_rental', label: 'On the road' },
                  { value: 'converted', label: 'Converted to Rental' },
                  { value: 'completed', label: 'Completed' },
                  { value: 'cancelled_unpaid', label: 'Cancelled — Unpaid' },
                  { value: 'cancelled', label: 'Cancelled' },
                  { value: 'rejected', label: 'Rejected' },
                  { value: 'no_show', label: 'No Show' },
                  { value: 'expired', label: 'Expired' },
                ]}
              />
            </div>

            <div className={styles.filterSelectGroup}>
              <AdminSelect
                id="res-filter-vehicle"
                triggerSize="toolbar"
                ariaLabel="Filter by vehicle"
                value={vehicleFilter}
                onChange={(val) => {
                  setVehicleFilter(val);
                  setPage(1);
                }}
                options={[
                  { value: 'all', label: 'All vehicles' },
                  ...vehicles.map((v) => ({
                    value: v.id,
                    label: `${v.brandName} ${v.modelName}`.trim(),
                    subtitle: v.licensePlate ?? undefined,
                    imageUrl: v.imageUrl ?? null,
                    brandLogoUrl: v.brandLogoUrl ?? null,
                    brandName: v.brandName,
                  })),
                ]}
              />
            </div>

            <div className={styles.filterSelectGroup}>
              <AdminSelect
                id="res-filter-customer"
                triggerSize="toolbar"
                ariaLabel="Filter by customer"
                value={customerFilter}
                onChange={(val) => {
                  setCustomerFilter(val);
                  setPage(1);
                }}
                options={[
                  { value: 'all', label: 'All customers' },
                  ...customers.map((c) => ({
                    value: c.id,
                    label: `${c.firstName} ${c.lastName}`,
                  })),
                ]}
              />
            </div>

            <div className={styles.filterSelectGroup}>
              <AdminSelect
                id="res-sort-by"
                triggerSize="toolbar"
                ariaLabel="Sort reservations"
                value={sortBy}
                onChange={(val) => {
                  setSortBy(val as 'created_desc' | 'pickup_asc' | 'amount_desc');
                  setPage(1);
                }}
                options={[
                  { value: 'created_desc', label: 'Sort: Newest Created' },
                  { value: 'pickup_asc', label: 'Sort: Upcoming Pickup' },
                  { value: 'amount_desc', label: 'Sort: Highest Value' },
                ]}
              />
            </div>

            <div className={styles.dateRangeGroup}>
              <input
                type="date"
                className={styles.dateInput}
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setPage(1);
                }}
                title="Show reservations overlapping on or after this date"
                aria-label="Schedule overlaps from date"
              />
              <span className={styles.dateSeparator}>→</span>
              <input
                type="date"
                className={styles.dateInput}
                min={fromDate || undefined}
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setPage(1);
                }}
                title="Show reservations overlapping on or before this date"
                aria-label="Schedule overlaps until date"
              />
            </div>

            {hasActiveFilters && (
              <button type="button" className={styles.resetFiltersBtn} onClick={resetAllFilters}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                </svg>
                Clear filters
              </button>
            )}
          </div>
          )}
        </div>

        {!loading && (
          <div className={styles.resultsCountBar}>
            <span className={styles.resultsCount}>
              Showing <strong>{visible.length}</strong> {visible.length === 1 ? 'reservation' : 'reservations'}
            </span>
          </div>
        )}

        {/* Loading Skeleton */}
        {loading && (
          <div className={styles.skeletonStack} aria-label="Loading reservations">
            <AppSkeleton height="64px" />
            <AppSkeleton height="64px" />
            <AppSkeleton height="64px" />
            <AppSkeleton height="64px" />
          </div>
        )}

        {!loading && error && reservations.length === 0 && (
          <AppErrorState
            title="Could not load reservations"
            message={error}
            onRetry={() => {
              setError('');
              void refresh();
            }}
            retrying={isRefreshing}
          />
        )}

        {!loading && !(error && reservations.length === 0) && (
          <>
            {visible.length === 0 ? (
              <div className={styles.emptyState}>
                <svg className={styles.emptyStateIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <rect x="2" y="7" width="20" height="14" rx="2" ry="2" />
                  <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
                </svg>
                <h3 className={styles.emptyStateTitle}>No reservations</h3>
                <p className={styles.emptyStateDesc}>
                  Clear filters or search.
                </p>
                {hasActiveFilters && (
                  <button type="button" className={styles.btnSecondary} onClick={resetAllFilters}>
                    Reset all filters
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* Desktop Luxury Table */}
                <div className={styles.tableContainer}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>Car</th>
                        <th>Customer</th>
                        <th>Dates</th>
                        <th>Price</th>
                        <th>Status</th>
                        <th style={{ textAlign: 'right' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagedVisible.items.map((r) => {
                        const vId = identityOfReservation(r);
                        const isFocused = focusedId === r.id;
                        const dispName = customerName(r.customerId, r);
                        const dispEmail = customerEmail(r.customerId, r);
                        return (
                          <tr
                            key={r.id}
                            id={`reservation-${r.id}`}
                            className={`${styles.tableRow} ${isFocused ? styles.tableRowFocused : ''}`}
                            onClick={() => openReservationDossier(r)}
                          >
                            {/* Vehicle & Booking */}
                            <td>
                              <div className={styles.vehicleCell}>
                                <VehicleThumbnail
                                  imageUrl={vId.imageUrl}
                                  alt={vId.vehicleName}
                                  variant="table"
                                  size="sm"
                                  showUnavailableText={false}
                                />
                                <div className={styles.vehicleInfo}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                                    <VehicleBrandLogo
                                      brandName={vId.brandName}
                                      logoUrl={vId.brandLogoUrl}
                                      size="xs"
                                      labelMode="badge-only"
                                    />
                                    <span className={styles.vehicleName}>{vId.vehicleName}</span>
                                  </div>
                                  <div className={styles.resNumberPill}>
                                    <span>{r.reservationNumber}</span>
                                  </div>
                                </div>
                              </div>
                            </td>

                            {/* Customer */}
                            <td>
                              <div className={styles.customerCell}>
                                <div className={styles.customerAvatar}>
                                  {dispName.slice(0, 2).toUpperCase()}
                                </div>
                                <div className={styles.customerInfo}>
                                  <span className={styles.customerName}>{dispName}</span>
                                  <span className={styles.customerEmail} title={dispEmail}>{dispEmail}</span>
                                </div>
                              </div>
                            </td>

                            {/* Period */}
                            <td>
                              <div className={styles.scheduleCell}>
                                <div className={styles.scheduleDates}>
                                  <span>{r.pickupAt.slice(0, 10)}</span>
                                  <span className={styles.scheduleArrow}>→</span>
                                  <span>{r.returnAt.slice(0, 10)}</span>
                                </div>
                                <span className={styles.scheduleDuration}>
                                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <circle cx="12" cy="12" r="10" />
                                    <polyline points="12 6 12 12 16 14" />
                                  </svg>
                                  {r.rentalDays} day{r.rentalDays > 1 ? 's' : ''}
                                </span>
                              </div>
                            </td>

                            {/* Financials */}
                            <td>
                              <div className={styles.financeCell}>
                                <span className={styles.totalAmount}>€{formatAmount(r.totalAmount)}</span>
                                <span className={styles.depositAmount}>€{formatAmount(r.depositAmount)} dep.</span>
                              </div>
                            </td>

                            {/* Status */}
                            <td>
                              <div className={styles.statusCell}>
                                {renderStatusBadge(r.status)}
                                {r.archivedAt && <span className={styles.archivedPill}>Archived</span>}
                              </div>
                            </td>

                            {/* Actions — Primary View Details + Clear Archive / Restore */}
                            <td className={styles.actionsCell} onClick={(e) => e.stopPropagation()}>
                              <div className={styles.reservationActions}>
                                <button
                                  type="button"
                                  className={styles.viewDetailsButton}
                                  onClick={() => openReservationDossier(r)}
                                  title={`Inspect dossier & actions for ${r.reservationNumber}`}
                                  aria-label={`View details for reservation ${r.reservationNumber}`}
                                >
                                  View Details →
                                </button>

                                {!r.archivedAt && canArchive(r) && (
                                  <button
                                    type="button"
                                    className={styles.archiveActionButton}
                                    disabled={Boolean(processing)}
                                    onClick={() => void setArchive(r, true)}
                                    title={`Archive reservation ${r.reservationNumber}`}
                                    aria-label={`Archive reservation ${r.reservationNumber}`}
                                  >
                                    <span>Archive</span>
                                  </button>
                                )}

                                {r.archivedAt && (
                                  <button
                                    type="button"
                                    className={styles.restoreActionButton}
                                    disabled={Boolean(processing)}
                                    onClick={() => void setArchive(r, false)}
                                    title={`Restore reservation ${r.reservationNumber}`}
                                    aria-label={`Restore reservation ${r.reservationNumber}`}
                                  >
                                    <span>↺</span>
                                    <span>Restore</span>
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Responsive Cards (< 1260px) */}
                <div className={styles.mobileCardsList}>
                  {pagedVisible.items.map((r) => {
                    const vId = identityOfReservation(r);
                    const dispName = customerName(r.customerId, r);
                    const dispEmail = customerEmail(r.customerId, r);
                    return (
                      <div
                        key={r.id}
                        id={`reservation-card-${r.id}`}
                        className={styles.mobileCard}
                        onClick={() => openReservationDossier(r)}
                      >
                        <div className={styles.mobileCardHeader}>
                          <div className={styles.mobileCardVehicle}>
                            <VehicleThumbnail
                              imageUrl={vId.imageUrl}
                              alt={vId.vehicleName}
                              variant="compact"
                              size="sm"
                              showUnavailableText={false}
                            />
                            <div className={styles.vehicleInfo}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                                <VehicleBrandLogo
                                  brandName={vId.brandName}
                                  logoUrl={vId.brandLogoUrl}
                                  size="xs"
                                  labelMode="badge-only"
                                />
                                <span className={styles.vehicleName}>{vId.vehicleName}</span>
                              </div>
                              <div className={styles.resNumberPill}>
                                  <span>{r.reservationNumber}</span>
                                </div>
                            </div>
                          </div>
                          <div>
                            {renderStatusBadge(r.status)}
                            {r.archivedAt && <div className={styles.archivedPill}>Archived</div>}
                          </div>
                        </div>

                        <div className={styles.mobileCardBody}>
                          <div className={styles.mobileField}>
                            <span className={styles.mobileFieldLabel}>Customer</span>
                            <span className={styles.mobileFieldValue}>{dispName}</span>
                            <span className={styles.customerEmail} title={dispEmail}>
                              {dispEmail}
                            </span>
                          </div>
                          <div className={styles.mobileField}>
                            <span className={styles.mobileFieldLabel}>Total Price</span>
                            <span className={styles.mobileFieldValue}>€{formatAmount(r.totalAmount)}</span>
                          </div>
                          <div className={styles.mobileField}>
                            <span className={styles.mobileFieldLabel}>Dates</span>
                            <span className={styles.mobileFieldValue}>
                              {r.pickupAt.slice(0, 10)} → {r.returnAt.slice(0, 10)}
                            </span>
                          </div>
                          <div className={styles.mobileField}>
                            <span className={styles.mobileFieldLabel}>Deposit</span>
                            <span className={styles.mobileFieldValue}>€{formatAmount(r.depositAmount)}</span>
                          </div>
                        </div>

                        <div className={styles.mobileCardFooter} onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            className={styles.mobileViewDetailsBtn}
                            onClick={() => openReservationDossier(r)}
                            title={`Inspect dossier & actions for ${r.reservationNumber}`}
                            aria-label={`View details for reservation ${r.reservationNumber}`}
                          >
                            View Details →
                          </button>

                          {!r.archivedAt && canArchive(r) && (
                            <button
                              type="button"
                              className={styles.mobileArchiveBtn}
                              disabled={Boolean(processing)}
                              onClick={() => void setArchive(r, true)}
                              title={`Archive reservation ${r.reservationNumber}`}
                              aria-label={`Archive reservation ${r.reservationNumber}`}
                            >
                              <span>Archive</span>
                            </button>
                          )}

                          {r.archivedAt && (
                            <button
                              type="button"
                              className={styles.mobileArchiveBtn}
                              disabled={Boolean(processing)}
                              onClick={() => void setArchive(r, false)}
                              title={`Restore reservation ${r.reservationNumber}`}
                              aria-label={`Restore reservation ${r.reservationNumber}`}
                            >
                              <span>↺ Restore</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <AppPagination
                  page={pagedVisible.page}
                  totalPages={pagedVisible.totalPages}
                  totalItems={pagedVisible.totalItems}
                  startIndex={pagedVisible.startIndex}
                  endIndex={pagedVisible.endIndex}
                  itemLabel="reservations"
                  ariaLabel="Reservations pagination"
                  onPageChange={setPage}
                />
              </>
            )}
          </>
        )}

        {/* SLIDE-OVER DETAIL DRAWER */}
        {inspectingReservation && (
          <div
            className={styles.drawerBackdrop}
            onClick={closeReservationDossier}
            role="dialog"
            aria-modal="true"
            aria-label={`Reservation dossier for ${inspectingReservation.reservationNumber}`}
          >
            <div className={styles.drawer} onClick={(e) => e.stopPropagation()}>
              {/* Header */}
              <div className={styles.drawerHeader}>
                <div className={styles.drawerHeaderInfo}>
                  <div className={styles.resNumberPill}>
                    <span>{inspectingReservation.reservationNumber}</span>
                    <button
                      type="button"
                      className={styles.copyBtn}
                      onClick={() => void copyResNumber(inspectingReservation.reservationNumber)}
                      title="Copy reservation reference"
                      aria-label="Copy reservation reference"
                    >
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                      </svg>
                    </button>
                  </div>
                  <h3 className={styles.drawerHeaderTitle}>Reservation Dossier</h3>
                </div>
                <button
                  type="button"
                  className={styles.drawerCloseBtn}
                  onClick={closeReservationDossier}
                  aria-label="Close dossier drawer"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Body */}
              <div className={styles.drawerBody}>
                {/* Vehicle Hero Banner */}
                {(() => {
                  const vId = identityOfReservation(inspectingReservation);
                  return (
                    <div className={styles.drawerVehicleBanner}>
                      <VehicleThumbnail
                        imageUrl={vId.imageUrl}
                        alt={vId.vehicleName}
                        variant="drawer"
                        priority
                        className={styles.drawerVehicleImage}
                      />
                      <div className={styles.drawerVehicleOverlay} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <VehicleBrandLogo
                          brandName={vId.brandName}
                          logoUrl={vId.brandLogoUrl}
                          size="sm"
                          labelMode="badge-only"
                        />
                        <h4>{vId.vehicleName}</h4>
                      </div>
                    </div>
                  );
                })()}

                {/* Status & Quick Action Card */}
                <div className={styles.drawerActionsCard}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className={styles.drawerSectionTitle}>STATUS &amp; ACTIONS</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      {renderStatusBadge(inspectingReservation.status)}
                      {inspectingReservation.archivedAt && (
                        <span className={styles.archivedPill}>Archived Record</span>
                      )}
                    </div>
                  </div>

                  {(inspectingReservation.archivedAt || inspectingReservation.decisionReason) && (
                    <div className={styles.statusExplainer}>
                      {inspectingReservation.archivedAt && (
                        <p className={styles.statusExplainerNote}>
                          <strong>Archive:</strong>{' '}
                          {inspectingReservation.archivedBy
                            ? 'Archived by Admin'
                            : 'Auto-archived'}
                        </p>
                      )}
                      {inspectingReservation.decisionReason && (
                        <p className={styles.statusExplainerNote}>
                          <strong>Decision Reason:</strong> {inspectingReservation.decisionReason}
                        </p>
                      )}
                    </div>
                  )}

                  {inspectingReservation.status === 'pending' && isPickupPast(inspectingReservation) && (
                    <div className={styles.statusExplainer}>
                      <p className={styles.statusExplainerNote}>
                        <strong>The start date has passed.</strong> This request can no longer be
                        approved. Reject it, and ask the customer to book new dates.
                      </p>
                    </div>
                  )}

                  <div className={styles.drawerActionsRow}>
                    {inspectingReservation.status === 'pending' && (
                      <>
                        <button
                          type="button"
                          className={styles.btnPrimary}
                          disabled={Boolean(processing) || isPickupPast(inspectingReservation)}
                          onClick={() => void approveReservation(inspectingReservation)}
                        >
                          Approve &amp; Request Payment
                        </button>
                        <button
                          type="button"
                          className={styles.btnDanger}
                          disabled={Boolean(processing)}
                          onClick={() => openRejectModal(inspectingReservation)}
                        >
                          Reject
                        </button>
                      </>
                    )}

                    {inspectingReservation.status === 'awaiting_payment' && (
                        <button
                          type="button"
                          className={styles.btnDanger}
                          disabled={Boolean(processing)}
                          onClick={() => void cancelUnpaid(inspectingReservation)}
                        >
                          Cancel Unpaid
                        </button>
                    )}

                    {inspectingReservation.status === 'confirmed' && (
                        <button
                          type="button"
                          className={styles.btnPrimary}
                          disabled={Boolean(processing) || !isHandoverOpen(inspectingReservation)}
                          title={isHandoverOpen(inspectingReservation) ? undefined : 'Available from 12 hours before pickup'}
                          onClick={() => void handOverCar(inspectingReservation)}
                        >
                          Hand over the car
                        </button>
                    )}

                    {(inspectingReservation.status === 'active_rental' ||
                      inspectingReservation.status === 'converted') && (
                      <>
                        <Link
                          href={adminRentalUrl({ reservationId: inspectingReservation.id })}
                          className={styles.btnPrimary}
                        >
                          Active Rental &amp; Contract →
                        </Link>
                        <Link
                          href={adminReturnUrl({ reservationId: inspectingReservation.id })}
                          className={styles.btnPrimary}
                        >
                          Returns &amp; Deposits →
                        </Link>
                      </>
                    )}

                    {TERMINAL_HISTORY_STATUSES.has(inspectingReservation.status) && (
                        <Link
                          href={adminHistoryUrl({ reservationId: inspectingReservation.id })}
                          className={styles.btnSecondary}
                        >
                          View in History →
                        </Link>
                    )}

                    

                    {canEdit(inspectingReservation) && (
                      <button
                        type="button"
                        className={styles.btnSecondary}
                        disabled={Boolean(processing)}
                        onClick={() => openEdit(inspectingReservation)}
                      >
                        Edit Dates / Vehicle
                      </button>
                    )}

                    {!inspectingReservation.archivedAt && canArchive(inspectingReservation) && (
                      <button
                        type="button"
                        className={styles.btnSecondary}
                        disabled={Boolean(processing)}
                        onClick={() => void setArchive(inspectingReservation, true)}
                      >
                        Archive Record
                      </button>
                    )}

                    {inspectingReservation.archivedAt && (
                      <button
                        type="button"
                        className={styles.btnSecondary}
                        disabled={Boolean(processing)}
                        onClick={() => void setArchive(inspectingReservation, false)}
                      >
                        ↺ Restore to Current
                      </button>
                    )}

                    {inspectingReservation.status === 'cancelled' && (
                      <button
                        type="button"
                        className={styles.btnDanger}
                        disabled={Boolean(processing)}
                        onClick={() => void removeReservation(inspectingReservation)}
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>

                {/* Customer Information */}
                <div className={styles.drawerSection}>
                  <span className={styles.drawerSectionTitle}>CUSTOMER INFORMATION</span>
                  <div className={styles.drawerGridCards}>
                    <div className={styles.drawerDataCard}>
                      <span className={styles.drawerDataLabel}>Full Name</span>
                      <span className={styles.drawerDataValue}>
                        <Link
                          href={adminCustomerUrl(inspectingReservation.customerId)}
                          className="luxEntityLink"
                        >
                          {customerName(inspectingReservation.customerId, inspectingReservation)}
                        </Link>
                      </span>
                    </div>
                    <div className={styles.drawerDataCard}>
                      <span className={styles.drawerDataLabel}>Email Address</span>
                      <span className={styles.drawerDataValue}>{customerEmail(inspectingReservation.customerId, inspectingReservation)}</span>
                    </div>
                    <div className={styles.drawerDataCard}>
                      <span className={styles.drawerDataLabel}>Vehicle &amp; Fleet Operations</span>
                      <div className="luxQuickLinksRow" style={{ marginTop: 0 }}>
                        <Link
                          href={adminVehicleUrl(inspectingReservation.vehicleId, { action: 'inspect' })}
                          className="luxQuickLinkChip"
                        >
                          {vehicleName(inspectingReservation.vehicleId)} →
                        </Link>
                        <Link
                          href={adminMaintenanceUrl({ vehicleId: inspectingReservation.vehicleId })}
                          className="luxQuickLinkChip"
                        >
                          Maintenance
                        </Link>
                        <Link
                          href={adminAvailabilityUrl({ vehicleId: inspectingReservation.vehicleId })}
                          className="luxQuickLinkChip"
                        >
                          Availability
                        </Link>
                      </div>
                    </div>
                    <div className={styles.drawerDataCard}>
                      <span className={styles.drawerDataLabel}>Customer Notes</span>
                      <span className={styles.drawerDataValue}>{inspectingReservation.customerNotes || 'None'}</span>
                    </div>
                  </div>
                </div>

                {/* Rental Schedule & Locations */}
                <div className={styles.drawerSection}>
                  <span className={styles.drawerSectionTitle}>SCHEDULE &amp; LOCATIONS</span>
                  <div className={styles.drawerGridCards}>
                    <div className={styles.drawerDataCard}>
                      <span className={styles.drawerDataLabel}>Pickup Date &amp; Time</span>
                      <span className={styles.drawerDataValue}>
                        {formatAdminDateTime(inspectingReservation.pickupAt)}
                      </span>
                    </div>
                    <div className={styles.drawerDataCard}>
                      <span className={styles.drawerDataLabel}>Return Date &amp; Time</span>
                      <span className={styles.drawerDataValue}>
                        {formatAdminDateTime(inspectingReservation.returnAt)}
                      </span>
                    </div>
                    <div className={styles.drawerDataCard}>
                      <span className={styles.drawerDataLabel}>Rental Duration</span>
                      <span className={styles.drawerDataValue}>{inspectingReservation.rentalDays} day(s)</span>
                    </div>
                    <div className={styles.drawerDataCard}>
                      <span className={styles.drawerDataLabel}>Pickup Location</span>
                      <span className={styles.drawerDataValue}>
                        {inspectingReservation.pickupLocation || 'Main Showroom'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Financial Summary */}
                <div className={styles.drawerSection}>
                  <span className={styles.drawerSectionTitle}>FINANCIAL SPECIFICATIONS</span>
                  <div className={styles.drawerGridCards}>
                    <div className={styles.drawerDataCard}>
                      <span className={styles.drawerDataLabel}>Total Rental Amount</span>
                      <span className={styles.drawerDataValue} style={{ color: 'var(--gold-text)' }}>
                        €{formatAmount(inspectingReservation.totalAmount)}
                      </span>
                    </div>
                    <div className={styles.drawerDataCard}>
                      <span className={styles.drawerDataLabel}>Refundable Security Deposit</span>
                      <span className={styles.drawerDataValue}>€{formatAmount(inspectingReservation.depositAmount)}</span>
                    </div>
                    <div className={styles.drawerDataCard}>
                      <span className={styles.drawerDataLabel}>Daily Rate</span>
                      <span className={styles.drawerDataValue}>€{formatAmount(inspectingReservation.dailyPrice)}</span>
                    </div>
                    <div className={styles.drawerDataCard}>
                      <span className={styles.drawerDataLabel}>Payment Deadline</span>
                      <span className={styles.drawerDataValue}>
                        {inspectingReservation.paymentDeadlineAt
                          ? formatAdminDateTime(inspectingReservation.paymentDeadlineAt)
                          : '—'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Full Financial Ledger & Management Panel */}
                {['confirmed', 'converted', 'active_rental', 'completed'].includes(inspectingReservation.status) && (
                  <div id="drawer-finance-section" className={styles.drawerSection}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                      <span className={styles.drawerSectionTitle}>FINANCIAL DOSSIER &amp; LEDGER</span>
                      <Link
                        href={adminFinanceUrl({ reservationId: inspectingReservation.id })}
                        className="luxQuickLinkChip"
                      >
                        Open in Payments &amp; Revenue →
                      </Link>
                    </div>
                    <ReservationFinancePanel
                      reservationId={inspectingReservation.id}
                      reservationStatus={inspectingReservation.status}
                      refreshTrigger={financeRefreshNonce}
                      onMutated={() => void refresh(true)}
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* REJECT MODAL */}
        <AppModal
          open={Boolean(rejectModalReservation)}
          onClose={() => setRejectModalReservation(null)}
          title="Reject Reservation"
          eyebrow={rejectModalReservation?.reservationNumber}
          accent="danger"
          size="md"
          dismissDisabled={Boolean(processing)}
          footer={
            <>
              <AppButton
                variant="outline"
                disabled={Boolean(processing)}
                onClick={() => setRejectModalReservation(null)}
              >
                Cancel
              </AppButton>
              <AppButton
                variant="destructive"
                isLoading={Boolean(processing)}
                loadingLabel="Rejecting..."
                disabled={rejectReason.trim().length < 5}
                onClick={() => void submitRejection()}
              >
                Confirm Rejection
              </AppButton>
            </>
          }
        >
          <div className={styles.modalBody} style={{ padding: 0 }}>
            <div>
              <label htmlFor="rejectReasonInput" className={styles.editField}>
                Rejection Reason (Required)
              </label>
              <textarea
                id="rejectReasonInput"
                className={styles.reasonInput}
                maxLength={500}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="e.g., Requested vehicle undergoing scheduled VIP maintenance during this period..."
                rows={4}
              />
              <div
                className={`${styles.charCounter} ${
                  rejectReason.length < 5 && rejectReason.length > 0 ? styles.charCounterError : ''
                }`}
              >
                {rejectReason.length} / 500 characters (minimum 5)
              </div>
            </div>
          </div>
        </AppModal>

        {/* EDIT MODAL */}
        <AppModal
          open={Boolean(editing)}
          onClose={closeEdit}
          title="Edit Reservation Schedule & Fleet"
          eyebrow={editing?.reservationNumber}
          size="md"
          dismissDisabled={Boolean(processing || editBusy)}
          footer={
            <>
              <AppButton variant="outline" disabled={editBusy} onClick={closeEdit}>
                Cancel
              </AppButton>
              <AppButton
                variant="secondary"
                isLoading={editBusy && editValidated !== JSON.stringify(buildEditPayload())}
                loadingLabel="Checking..."
                disabled={editBusy}
                onClick={() => void previewEdit()}
              >
                Check Availability &amp; Price
              </AppButton>
              <AppButton
                variant="primary"
                isLoading={editBusy && editValidated === JSON.stringify(buildEditPayload())}
                loadingLabel="Saving..."
                disabled={editBusy || editValidated !== JSON.stringify(buildEditPayload())}
                title={editValidated !== JSON.stringify(buildEditPayload()) ? 'Check availability first' : undefined}
                onClick={() => void saveEdit()}
              >
                Save Changes
              </AppButton>
            </>
          }
        >
          {editing && (
            <div className={styles.modalBody} style={{ padding: 0 }}>
              <div className={styles.editField}>
                <label htmlFor="edit-reservation-vehicle">Vehicle</label>
                <AdminSelect
                  id="edit-reservation-vehicle"
                  triggerSize="field"
                  ariaLabel="Vehicle"
                  value={editForm.vehicleId}
                  onChange={(val) => updateEditForm({ vehicleId: val })}
                  options={vehicles.map((v) => ({
                    value: v.id,
                    label: `${v.brandName} ${v.modelName}`.trim(),
                    subtitle: v.licensePlate ?? undefined,
                    imageUrl: v.imageUrl ?? null,
                    brandLogoUrl: v.brandLogoUrl ?? null,
                    brandName: v.brandName,
                  }))}
                />
              </div>

              <label htmlFor="edit-reservation-pickup" className={styles.editField}>
                Rental Start Date &amp; Time
                <input
                  id="edit-reservation-pickup"
                  type="datetime-local"
                  value={editForm.pickupAt}
                  onChange={(e) => updateEditForm({ pickupAt: e.target.value })}
                />
              </label>

              <label htmlFor="edit-reservation-return" className={styles.editField}>
                Rental End Date &amp; Time
                <input
                  id="edit-reservation-return"
                  type="datetime-local"
                  value={editForm.returnAt}
                  onChange={(e) => updateEditForm({ returnAt: e.target.value })}
                />
              </label>

              <p className={styles.editHint}>
                Rates &amp; availability recalculate server-side.
              </p>

              {editPreview && (
                <div className={styles.previewBox}>
                  <div className={styles.previewRow}>
                    <span>Fleet Availability</span>
                    <strong style={{ color: editPreview.available ? 'var(--admin-success-ink)' : 'var(--admin-danger-ink)' }}>
                      {editPreview.available ? '✓ Available' : '✕ Unavailable'}
                    </strong>
                  </div>
                  <div className={styles.previewRow}>
                    <span>Current Total</span>
                    <strong>{formatAmount(editPreview.currentTotal)} EUR</strong>
                  </div>
                  <div className={styles.previewRow}>
                    <span>New Total</span>
                    <strong>{formatAmount(editPreview.newTotal)} EUR</strong>
                  </div>
                  <div className={styles.previewRow}>
                    <span>Price Difference</span>
                    <strong style={{ color: 'var(--gold-text)' }}>
                      {formatAmount(editPreview.priceDifference)} EUR
                    </strong>
                  </div>
                  <div className={styles.previewRow}>
                    <span>New Duration</span>
                    <strong>{editPreview.rentalDays} day(s)</strong>
                  </div>
                  {(editPreview.pickupLocationName || editPreview.dropoffLocationName) && (
                    <div className={styles.previewRow}>
                      <span>Locations</span>
                      <strong>
                        {editPreview.pickupLocationName || 'Showroom'} →{' '}
                        {editPreview.dropoffLocationName || 'Showroom'}
                      </strong>
                    </div>
                  )}
                </div>
              )}

              {editMessage && (
                <div role="alert" className={`${styles.feedbackAlert} ${styles.alertError}`}>
                  {editMessage}
                </div>
              )}
            </div>
          )}
        </AppModal>
      </section>
    </main>
  );
}
