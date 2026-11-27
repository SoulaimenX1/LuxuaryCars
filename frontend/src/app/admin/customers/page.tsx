'use client';

import Link from 'next/link';
import { VehicleIdentity } from '@/components/vehicles/VehicleIdentity';
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  Ban,
  Calendar,
  Car,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  History,
  Mail,
  MapPin,
  Phone,
  RotateCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';

import { useConfirm } from '@/components/confirm-dialog';
import { useToast } from '@/components/toast';
import { useAdminStepUp } from '@/components/admin/AdminStepUpProvider';
import { AppErrorState, AppPagination, AppSkeleton } from '@/components/ui';
import { AdminSelect } from '@/components/admin-controls';
import {
  downloadCsv,
  formatAdminDate,
  formatAdminDateTime,
  formatCsvAmount,
  formatCsvDate,
  formatCsvDateTime,
  formatEnumLabel,
  paginateItems,
} from '@/lib/admin-utils';
import { formatAmount } from '@/lib/format';
import { readApiError } from '@/lib/error-messages';
import { SearchParamsSync, useSyncedSearchQuery } from '@/components/SearchParamsSync';
import {
  adminFinanceUrl,
  adminHistoryUrl,
  adminRentalUrl,
  adminReservationUrl,
  cleanSafeId,
  replaceQueryParams,
  scrollAndHighlightElement,
} from '@/lib/deep-links';

import styles from './customers.module.css';

interface Reservation {
  id: string;
  reservationNumber: string;
  status: string;
  pickupAt: string;
  returnAt: string;
  totalAmount: string;
  rentalDays?: number;
  createdAt?: string;
  decidedAt?: string | null;
  returnConfirmedAt?: string | null;
  vehicleId?: string | null;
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

interface Profile {
  licenseNumber: string;
  licenseCountry: string;
  licenseIssuedOn: string;
  licenseExpiresOn: string;
  city: string | null;
  country: string | null;
  addressLine?: string | null;
  postalCode?: string | null;
  dateOfBirth?: string | null;
}

interface Customer {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  status: string;
  createdAt: string;
  profile: Profile | null;
  reservations: Reservation[];
}

type DossierTab = 'overview' | 'licence' | 'reservations' | 'activity';

interface TimelineEntry {
  id: string;
  timestamp: string;
  sortMs: number;
  title: string;
  detail: string;
  tone: 'neutral' | 'success' | 'warning' | 'danger';
  href?: string;
  vehicle?: {
    vehicleId?: string | null;
    brandName?: string | null;
    modelName?: string | null;
    vehicleName?: string | null;
    brandLogoUrl?: string | null;
    imageUrl?: string | null;
    year?: number | null;
    licensePlate?: string | null;
  };
}

const DOSSIER_TABS: ReadonlyArray<{ id: DossierTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'licence', label: 'Driving Licence' },
  { id: 'reservations', label: 'Reservations' },
  { id: 'activity', label: 'Activity' },
];

type CustomerSortOption = 'newest' | 'spend_desc' | 'bookings_desc' | 'name_asc';

const PAID_REVENUE_STATUSES = new Set([
  'confirmed',
  'converted',
  'active_rental',
  'completed',
]);

const TERMINAL_HISTORY_STATUSES = new Set([
  'completed',
  'cancelled',
  'cancelled_unpaid',
  'rejected',
  'expired',
  'no_show',
]);

function isLicenseCredentialExpired(
  profile: Profile | null | undefined,
  nowMs: number,
): boolean {
  if (!profile?.licenseNumber?.trim() || !profile.licenseExpiresOn) return false;
  const exp = new Date(profile.licenseExpiresOn);
  return !Number.isNaN(exp.getTime()) && exp.getTime() < nowMs;
}

function getCustomerVerifiedSpend(customer: Customer): number {
  return customer.reservations.reduce((acc, res) => {
    if (!PAID_REVENUE_STATUSES.has(res.status)) return acc;
    const val = parseFloat(res.totalAmount);
    return acc + (Number.isFinite(val) ? val : 0);
  }, 0);
}

function getInitials(first: string, last: string): string {
  const f = first?.trim().charAt(0).toUpperCase() || '';
  const l = last?.trim().charAt(0).toUpperCase() || '';
  return f + l || 'LC';
}

function getAccountToneClass(status: string): string {
  if (status === 'active') return styles.badgeSuccess;
  if (status === 'suspended') return styles.badgeDanger;
  return styles.badgeWarning;
}

function getReservationToneClass(status: string): string {
  if (
    status === 'completed' ||
    status === 'confirmed' ||
    status === 'active_rental' ||
    status === 'converted'
  ) {
    return styles.badgeSuccess;
  }
  if (
    status === 'cancelled' ||
    status === 'cancelled_unpaid' ||
    status === 'rejected' ||
    status === 'expired' ||
    status === 'no_show'
  ) {
    return styles.badgeDanger;
  }
  return styles.badgeWarning;
}

function buildCustomerTimeline(customer: Customer, isLicenseExpired: boolean): TimelineEntry[] {
  const entries: TimelineEntry[] = [];

  for (const res of customer.reservations) {
    const primaryTs = res.createdAt || res.pickupAt;
    const primaryMs = new Date(primaryTs).getTime();
    const hasVehicleIdentity = Boolean(
      res.vehicleId || res.vehicleName || res.brandName || res.modelName || res.imageUrl || res.brandLogoUrl,
    );
    const vehicleMeta = hasVehicleIdentity
      ? {
          vehicleId: res.vehicleId ?? null,
          brandName: res.brandName ?? null,
          modelName: res.modelName ?? null,
          vehicleName: res.vehicleName ?? null,
          brandLogoUrl: res.brandLogoUrl ?? null,
          imageUrl: res.imageUrl ?? null,
          year: res.vehicleYear ?? null,
          licensePlate: res.licensePlate ?? null,
        }
      : undefined;
    entries.push({
      id: `res-created-${res.id}`,
      timestamp: formatAdminDateTime(primaryTs),
      sortMs: Number.isNaN(primaryMs) ? 0 : primaryMs,
      title: `Reservation ${res.reservationNumber} (${formatEnumLabel(res.status)})`,
      detail: `${formatAdminDate(res.pickupAt)} to ${formatAdminDate(res.returnAt)} · €${formatAmount(res.totalAmount)}`,
      tone:
        res.status === 'cancelled' ||
        res.status === 'cancelled_unpaid' ||
        res.status === 'rejected' ||
        res.status === 'expired' ||
        res.status === 'no_show'
          ? 'danger'
          : res.status === 'completed' ||
            res.status === 'confirmed' ||
            res.status === 'active_rental' ||
            res.status === 'converted'
          ? 'success'
          : 'warning',
      href: adminReservationUrl({ reservationId: res.id }),
      vehicle: vehicleMeta,
    });

    if (res.returnConfirmedAt) {
      const retMs = new Date(res.returnConfirmedAt).getTime();
      entries.push({
        id: `res-return-${res.id}`,
        timestamp: formatAdminDateTime(res.returnConfirmedAt),
        sortMs: Number.isNaN(retMs) ? 0 : retMs,
        title: `Vehicle return confirmed for ${res.reservationNumber}`,
        detail: `Contract closed and return inspection recorded.`,
        tone: 'success',
        href: adminReservationUrl({ reservationId: res.id }),
        vehicle: vehicleMeta,
      });
    } else if (res.decidedAt) {
      const decMs = new Date(res.decidedAt).getTime();
      entries.push({
        id: `res-decided-${res.id}`,
        timestamp: formatAdminDateTime(res.decidedAt),
        sortMs: Number.isNaN(decMs) ? 0 : decMs,
        title: `Reservation ${res.reservationNumber} decision recorded`,
        detail: `Updated to status: ${formatEnumLabel(res.status)}.`,
        tone: res.status === 'rejected' ? 'danger' : 'neutral',
        href: adminReservationUrl({ reservationId: res.id }),
        vehicle: vehicleMeta,
      });
    }
  }

  if (customer.profile?.licenseIssuedOn) {
    const issuedMs = new Date(customer.profile.licenseIssuedOn).getTime();
    entries.push({
      id: `lic-issued-${customer.id}`,
      timestamp: formatAdminDate(customer.profile.licenseIssuedOn),
      sortMs: Number.isNaN(issuedMs) ? 0 : issuedMs,
      title: 'Driving licence credential on file',
      detail: `Document ${customer.profile.licenseNumber} issued in ${customer.profile.licenseCountry}.`,
      tone: 'neutral',
    });
  }

  if (customer.profile?.licenseExpiresOn && isLicenseExpired) {
    const expMs = new Date(customer.profile.licenseExpiresOn).getTime();
    entries.push({
      id: `lic-expired-${customer.id}`,
      timestamp: formatAdminDate(customer.profile.licenseExpiresOn),
      sortMs: Number.isNaN(expMs) ? 0 : expMs,
      title: 'Driving licence expired',
      detail: `Credential ${customer.profile.licenseNumber} requires renewal prior to next handover.`,
      tone: 'danger',
    });
  }

  const createdMs = new Date(customer.createdAt).getTime();
  entries.push({
    id: `acct-created-${customer.id}`,
    timestamp: formatAdminDateTime(customer.createdAt),
    sortMs: Number.isNaN(createdMs) ? 0 : createdMs,
    title: 'Client account registered',
    detail: `Registered email ${customer.email} · current status: ${formatEnumLabel(customer.status)}.`,
    tone: customer.status === 'suspended' ? 'danger' : customer.status === 'active' ? 'success' : 'neutral',
  });

  return entries.sort((a, b) => b.sortMs - a.sortMs);
}

export default function AdminCustomersPage() {
  const fallbackQuery = useSyncedSearchQuery();
  const [urlQuery, setUrlQuery] = useState<string>(fallbackQuery);
  const effectiveQuery = urlQuery || fallbackQuery;
  const [deepLinkNotice, setDeepLinkNotice] = useState<string | null>(null);

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [statusFilter, setStatusFilter] = useState('all');
  const [verificationFilter, setVerificationFilter] = useState('all');
  const [sortBy, setSortBy] = useState<CustomerSortOption>('newest');
  const [rosterPage, setRosterPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<DossierTab>('overview');
  const [showMobileDetails, setShowMobileDetails] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const tabButtonRefs = useRef<Partial<Record<DossierTab, HTMLButtonElement | null>>>({});
  const lastDeepLinkedIdRef = useRef<string | null>(null);
  const [nowMs] = useState(() => Date.now());

  const confirm = useConfirm();
  const toast = useToast();
  const { ensureVerified } = useAdminStepUp();

  const loadCustomers = useCallback(async () => {
    setError('');
    try {
      const response = await fetch('/api/admin/customers', { cache: 'no-store' });
      if (!response.ok) {
        const parsed = await readApiError(response, 'Unable to load customer records. Please try again.');
        throw new Error(parsed.message);
      }
      const data: unknown = await response.json();
      if (!Array.isArray(data)) throw new Error('Invalid customer response.');
      setCustomers(data as Customer[]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to load customers.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadCustomers();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadCustomers]);

  const custSyncKey = loading || error ? '' : `${effectiveQuery}|${customers.length}`;
  const [prevCustSyncKey, setPrevCustSyncKey] = useState('');
  const matchedCustomerId = (() => {
    if (loading || error) return null;
    const params = new URLSearchParams(effectiveQuery);
    const customerId = cleanSafeId(params.get('customerId'));
    if (!customerId) return null;
    return customers.find((c) => c.id === customerId)?.id ?? null;
  })();

  if (custSyncKey !== prevCustSyncKey) {
    setPrevCustSyncKey(custSyncKey);
    if (!loading && !error) {
      const params = new URLSearchParams(effectiveQuery);
      const tabParam = params.get('tab')?.trim() as DossierTab | undefined;
      if (tabParam && ['overview', 'licence', 'reservations', 'activity'].includes(tabParam)) {
        setActiveTab(tabParam);
      }

      const rawCustomerId = params.get('customerId');
      const customerId = cleanSafeId(rawCustomerId);

      if (rawCustomerId && !customerId) {
        setSelectedId(null);
        setDeepLinkNotice('The requested customer link identifier is invalid.');
      } else if (!customerId) {
        setDeepLinkNotice(null);
      } else if (!matchedCustomerId) {
        setSelectedId(null);
        setDeepLinkNotice(`Customer dossier ID "${customerId}" was not found or is not eligible for CRM view.`);
      } else {
        setDeepLinkNotice(null);
        setSearch('');
        setStatusFilter('all');
        setVerificationFilter('all');
        setSortBy('newest');
        setSelectedId(matchedCustomerId);
        setShowMobileDetails(true);
      }
    }
  }

  async function changeAccountStatus(customer: Customer, action: 'suspend' | 'reactivate') {
    const fullName = `${customer.firstName} ${customer.lastName}`;
    if (
      !(await ensureVerified({
        actionLabel: `${action === 'suspend' ? 'Suspend' : 'Reactivate'} ${fullName}`,
      }))
    ) {
      return;
    }
    const confirmed = await confirm(
      action === 'suspend'
        ? {
            title: 'Suspend customer account',
            message:
              `Suspend ${fullName} (${customer.email})? The customer will no longer be able to sign in or create ` +
              'reservations. Existing bookings, payment ledgers, and contract history remain strictly preserved.',
            confirmLabel: 'Suspend Account',
            tone: 'danger' as const,
          }
        : {
            title: 'Reactivate customer account',
            message:
              `Reactivate ${fullName} (${customer.email})? The customer will regain full authorization to sign in and book ` +
              'luxury vehicles. All historical data remains intact.',
            confirmLabel: 'Reactivate Account',
            tone: 'success' as const,
          },
    );
    if (!confirmed) return;

    setError('');
    setNotice('');
    setBusyId(customer.id);
    try {
      const response = await fetch(`/api/admin/customers/${customer.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message = (result as { message?: string | string[] } | null)?.message;
        throw new Error(
          Array.isArray(message) ? message.join(' ') : (message || 'Unable to update the account.'),
        );
      }
      const nextStatus =
        (result as { status?: string } | null)?.status ??
        (action === 'suspend' ? 'suspended' : 'active');

      setCustomers((current) =>
        current.map((item) => (item.id === customer.id ? { ...item, status: nextStatus } : item)),
      );

      const successMessage =
        action === 'suspend'
          ? `${fullName}'s account has been suspended.`
          : `${fullName}'s account has been reactivated.`;
      setNotice(successMessage);
      toast.success(successMessage, 'Customer Account');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to update the customer account.';
      setError(message);
      toast.error(message, 'Customer Account');
    } finally {
      setBusyId(null);
    }
  }

  const visible = useMemo(() => {
    const term = deferredSearch.trim().toLowerCase();
    const filtered = customers.filter((customer) => {
      const matchesSearch =
        !term ||
        `${customer.firstName} ${customer.lastName}`.toLowerCase().includes(term) ||
        customer.email.toLowerCase().includes(term) ||
        (customer.phone && customer.phone.toLowerCase().includes(term)) ||
        (customer.profile?.city && customer.profile.city.toLowerCase().includes(term)) ||
        (customer.profile?.licenseNumber && customer.profile.licenseNumber.toLowerCase().includes(term)) ||
        customer.id.toLowerCase().includes(term);

      const matchesStatus = statusFilter === 'all' || customer.status === statusFilter;

      const hasLicence = Boolean(customer.profile?.licenseNumber?.trim());
      const expiredLicence = isLicenseCredentialExpired(customer.profile, nowMs);
      let matchesVerification = true;
      if (verificationFilter === 'verified') {
        matchesVerification = hasLicence && !expiredLicence;
      } else if (verificationFilter === 'expired') {
        matchesVerification = hasLicence && expiredLicence;
      } else if (verificationFilter === 'unverified') {
        matchesVerification = !hasLicence;
      }

      return matchesSearch && matchesStatus && matchesVerification;
    });

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      if (sortBy === 'spend_desc') {
        return getCustomerVerifiedSpend(b) - getCustomerVerifiedSpend(a);
      }
      if (sortBy === 'bookings_desc') {
        return b.reservations.length - a.reservations.length;
      }
      if (sortBy === 'name_asc') {
        return `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`);
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
    return sorted;
  }, [customers, deferredSearch, statusFilter, verificationFilter, sortBy, nowMs]);

  const ROSTER_PAGE_SIZE = 25;
  const pagedRoster = useMemo(
    () => paginateItems(visible, rosterPage, ROSTER_PAGE_SIZE),
    [visible, rosterPage],
  );

  useEffect(() => {
    if (!matchedCustomerId) {
      lastDeepLinkedIdRef.current = null;
      return;
    }
    if (lastDeepLinkedIdRef.current === matchedCustomerId) return;
    const idx = visible.findIndex((c) => c.id === matchedCustomerId);
    if (idx >= 0) {
      lastDeepLinkedIdRef.current = matchedCustomerId;
      const targetPage = Math.floor(idx / ROSTER_PAGE_SIZE) + 1;
      const timer = window.setTimeout(() => {
        setRosterPage(targetPage);
        window.setTimeout(() => {
          scrollAndHighlightElement(`button[data-customer-id="${CSS.escape(matchedCustomerId)}"]`);
        }, 60);
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, [matchedCustomerId, visible]);

  const activeSelectedId = deepLinkNotice
    ? null
    : visible.some((c) => c.id === selectedId)
    ? selectedId
    : (pagedRoster.items[0]?.id ?? visible[0]?.id ?? null);

  useEffect(() => {
    if (activeSelectedId) {
      const el = document.querySelector<HTMLButtonElement>(
        `button[data-customer-id="${CSS.escape(activeSelectedId)}"]`,
      );
      if (el) {
        el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    }
  }, [activeSelectedId]);

  const selected = useMemo(
    () => customers.find((customer) => customer.id === activeSelectedId) ?? null,
    [customers, activeSelectedId],
  );

  const totalCount = customers.length;
  const activeCount = customers.filter((c) => c.status === 'active').length;
  const suspendedCount = customers.filter((c) => c.status === 'suspended').length;
  const verifiedCount = customers.filter(
    (c) => Boolean(c.profile?.licenseNumber?.trim()) && !isLicenseCredentialExpired(c.profile, nowMs),
  ).length;

  const isFiltersActive =
    search.trim() !== '' ||
    statusFilter !== 'all' ||
    verificationFilter !== 'all' ||
    sortBy !== 'newest';

  function resetFilters() {
    setSearch('');
    setStatusFilter('all');
    setVerificationFilter('all');
    setSortBy('newest');
    setRosterPage(1);
  }

  function handleExportCsv() {
    const ok = downloadCsv(
      `luxecars-customers-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Customer ID',
        'Name',
        'Email',
        'Phone',
        'Account Status',
        'Licence Status',
        'Licence Number',
        'Licence Country',
        'Licence Expires',
        'City',
        'Country',
        'Reservations',
        'Verified Spend (EUR)',
        'Registered At',
      ],
      visible.map((c) => {
        const hasLicence = Boolean(c.profile?.licenseNumber?.trim());
        const expired = isLicenseCredentialExpired(c.profile, nowMs);
        const licenceStatus = !hasLicence ? 'Unverified' : expired ? 'Expired' : 'Verified';
        return [
          c.id,
          `${c.firstName} ${c.lastName}`.trim(),
          c.email,
          c.phone ?? '',
          formatEnumLabel(c.status),
          licenceStatus,
          c.profile?.licenseNumber ?? '',
          c.profile?.licenseCountry ?? '',
          formatCsvDate(c.profile?.licenseExpiresOn),
          c.profile?.city ?? '',
          c.profile?.country ?? '',
          c.reservations.length,
          formatCsvAmount(getCustomerVerifiedSpend(c)),
          formatCsvDateTime(c.createdAt),
        ];
      }),
    );
    if (ok) {
      toast.success(`Exported ${visible.length} customer record(s) to CSV.`, 'Export Complete');
    } else {
      toast.info('No matching customer records to export.', 'Nothing to Export');
    }
  }

  function handleSelectCustomer(id: string) {
    setDeepLinkNotice(null);
    setSelectedId(id);
    setShowMobileDetails(true);
    replaceQueryParams({ customerId: id }, 'push');
  }

  function handleSelectTab(tab: DossierTab) {
    setActiveTab(tab);
    replaceQueryParams({ tab, customerId: activeSelectedId ?? undefined });
  }

  const ltvAmount = useMemo(() => {
    if (!selected) return '0';
    return formatAmount(getCustomerVerifiedSpend(selected));
  }, [selected]);

  const reservationBreakdown = useMemo(() => {
    if (!selected) return { completed: 0, upcomingOrActive: 0 };
    let completed = 0;
    let upcomingOrActive = 0;
    for (const r of selected.reservations) {
      if (r.status === 'completed') completed += 1;
      else if (
        r.status === 'confirmed' ||
        r.status === 'converted' ||
        r.status === 'active_rental' ||
        r.status === 'pending' ||
        r.status === 'awaiting_payment'
      ) {
        upcomingOrActive += 1;
      }
    }
    return { completed, upcomingOrActive };
  }, [selected]);

  const isLicenseExpired = useMemo(
    () => isLicenseCredentialExpired(selected?.profile, nowMs),
    [selected, nowMs],
  );

  const timeline = useMemo(
    () => (selected ? buildCustomerTimeline(selected, isLicenseExpired) : []),
    [selected, isLicenseExpired],
  );

  function copyToClipboard(text: string, label: string) {
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(text).then(
        () => toast.success(`${label} copied to clipboard`, 'Copied'),
        () => {},
      );
    }
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % DOSSIER_TABS.length;
    else if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + DOSSIER_TABS.length) % DOSSIER_TABS.length;
    } else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = DOSSIER_TABS.length - 1;

    if (nextIndex === null) return;
    event.preventDefault();
    const targetTab = DOSSIER_TABS[nextIndex];
    handleSelectTab(targetTab.id);
    tabButtonRefs.current[targetTab.id]?.focus();
  }

  const locationSummary = selected
    ? [selected.profile?.city, selected.profile?.country].filter(Boolean).join(', ')
    : '';

  return (
    <main className={styles.workspace}>
      <SearchParamsSync onQueryChange={setUrlQuery} />
      {/* Compact Header with Inline Summary Metrics & Refresh */}
      <header className={styles.header}>
        <div className={styles.headerTitleGroup}>
          <span className={styles.eyebrow}>
            <Link href="/admin">Dashboard</Link> · Clients
          </span>
          <h1 className={styles.title}>
            Customer <em>Directory</em>
          </h1>
        </div>

        <div className={styles.headerControls}>
          <button
            type="button"
            className={styles.refreshBtn}
            onClick={handleExportCsv}
            disabled={loading || visible.length === 0}
            title="Export filtered customer roster as CSV"
          >
            <Download size={14} />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            className={styles.refreshBtn}
            onClick={() => {
              setRefreshing(true);
              void loadCustomers();
            }}
            disabled={loading || refreshing}
            title="Refresh customer database"
          >
            <RotateCw size={14} className={refreshing ? 'animate-spin' : ''} />
            <span>{refreshing ? 'Syncing…' : 'Refresh'}</span>
          </button>
        </div>
      </header>

      <div className={styles.summaryStrip} aria-label="Customer account summary">
        <div className={styles.summaryItem}>
          <span className={styles.summaryLabel}>Total</span>
          <span className={styles.summaryValue}>{totalCount}</span>
        </div>
        <span className={styles.summaryDivider} aria-hidden="true" />
        <div className={styles.summaryItem}>
          <span className={styles.summaryLabel}>Active</span>
          <span className={`${styles.summaryValue} ${styles.summaryValueSuccess}`}>
            {activeCount}
          </span>
        </div>
        <span className={styles.summaryDivider} aria-hidden="true" />
        <div className={styles.summaryItem}>
          <span className={styles.summaryLabel}>Suspended</span>
          <span
            className={`${styles.summaryValue} ${
              suspendedCount > 0 ? styles.summaryValueDanger : ''
            }`}
          >
            {suspendedCount}
          </span>
        </div>
        <span className={styles.summaryDivider} aria-hidden="true" />
        <div className={styles.summaryItem}>
          <span className={styles.summaryLabel}>Verified</span>
          <span className={styles.summaryValue}>{verifiedCount}</span>
        </div>
      </div>

      {/* Alerts */}
      {deepLinkNotice && (
        <div className="luxDeepLinkBanner" role="status">
          <span>{deepLinkNotice}</span>
          <div className="luxDeepLinkBannerActions">
            <button
              type="button"
              className="luxDeepLinkResetBtn"
              onClick={() => {
                setDeepLinkNotice(null);
                setSelectedId(customers[0]?.id ?? null);
                replaceQueryParams({ customerId: null });
              }}
            >
              Show Customer Roster
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className={styles.errorAlert} role="alert">
          <div className={styles.alertMessage}>
            <AlertTriangle size={16} />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError('')}
            className={styles.alertDismissBtn}
            aria-label="Dismiss error"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {notice && (
        <div className={styles.noticeAlert} role="status">
          <div className={styles.alertMessage}>
            <CheckCircle2 size={16} />
            <span>{notice}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice('')}
            className={styles.alertDismissBtn}
            aria-label="Dismiss notice"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <section className={styles.toolbar} aria-label="Search and filter customers">
        <div className={styles.searchWrap}>
          <Search size={15} className={styles.searchIcon} aria-hidden="true" />
          <input
            type="text"
            className={styles.searchInput}
            placeholder="Search clients…"
            aria-label="Search customers"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setRosterPage(1);
            }}
          />
          {search && (
            <button
              type="button"
              className={styles.clearSearchBtn}
              onClick={() => {
                setSearch('');
                setRosterPage(1);
              }}
              aria-label="Clear search"
              title="Clear search"
            >
              <X size={14} />
            </button>
          )}
        </div>

        <div className={styles.filtersGroup}>
          <div className={styles.filterControl}>
            <AdminSelect
              ariaLabel="Filter by account status"
              triggerSize="toolbar"
              value={statusFilter}
              onChange={(val) => {
                setStatusFilter(val);
                setRosterPage(1);
              }}
              options={[
                { value: 'all', label: 'All Account States' },
                { value: 'active', label: 'Active Only' },
                { value: 'suspended', label: 'Suspended Only' },
              ]}
            />
          </div>

          <div className={styles.filterControl}>
            <AdminSelect
              ariaLabel="Filter by license verification"
              triggerSize="toolbar"
              value={verificationFilter}
              onChange={(val) => {
                setVerificationFilter(val);
                setRosterPage(1);
              }}
              options={[
                { value: 'all', label: 'All Licences' },
                { value: 'verified', label: 'Valid Licence' },
                { value: 'expired', label: 'Expired Licence' },
                { value: 'unverified', label: 'Missing Licence' },
              ]}
            />
          </div>

          <div className={styles.filterControl}>
            <AdminSelect
              ariaLabel="Sort customers"
              triggerSize="toolbar"
              value={sortBy}
              onChange={(val) => {
                setSortBy(val as CustomerSortOption);
                setRosterPage(1);
              }}
              options={[
                { value: 'newest', label: 'Sort: Newest' },
                { value: 'spend_desc', label: 'Sort: Highest Spend' },
                { value: 'bookings_desc', label: 'Sort: Most Bookings' },
                { value: 'name_asc', label: 'Sort: Name A–Z' },
              ]}
            />
          </div>

          {isFiltersActive && (
            <button
              type="button"
              className={styles.resetFiltersBtn}
              onClick={resetFilters}
              title="Reset all search and filter criteria"
            >
              Reset
            </button>
          )}

          <span className={styles.resultCount}>
            {loading ? 'Loading…' : `${visible.length} of ${totalCount}`}
          </span>
        </div>
      </section>

      {/* Unified Master-Detail CRM Workspace */}
      <section className={styles.crmWorkspace} aria-label="Customer workspace">
        {/* LEFT RAIL: Compact Client Roster (~35%) */}
        <aside
          className={`${styles.rosterRail} ${
            showMobileDetails ? styles.rosterHiddenMobile : ''
          }`}
        >
          <div className={styles.rosterHeader}>
            <span className={styles.rosterHeaderTitle}>Clients ({visible.length})</span>
            <span className={styles.rosterHeaderMeta}>Account &amp; bookings</span>
          </div>

          <div className={styles.rosterScroll} role="listbox" aria-label="Customer list">
            {loading ? (
              <div className={styles.rosterSkeletonList} aria-label="Loading customers">
                <AppSkeleton height="68px" />
                <AppSkeleton height="68px" />
                <AppSkeleton height="68px" />
                <AppSkeleton height="68px" />
              </div>
            ) : error && customers.length === 0 ? (
              <AppErrorState
                title="Could not load clients"
                message={error}
                onRetry={() => {
                  setError('');
                  setRefreshing(true);
                  void loadCustomers();
                }}
                retrying={refreshing}
              />
            ) : visible.length === 0 ? (
              <div className={styles.rosterEmpty}>
                <Users size={22} className={styles.rosterEmptyIcon} />
                <p className={styles.rosterEmptyTitle}>No clients</p>
                <p className={styles.rosterEmptyText}>
                  Clear filters.
                </p>
                {isFiltersActive && (
                  <button
                    type="button"
                    className={styles.inlineLinkBtn}
                    onClick={resetFilters}
                  >
                    Reset filters
                  </button>
                )}
              </div>
            ) : (
              pagedRoster.items.map((customer) => {
                const isSelected = customer.id === activeSelectedId;
                const initials = getInitials(customer.firstName, customer.lastName);
                const bookingsCount = customer.reservations.length;
                const location = [customer.profile?.city, customer.profile?.country]
                  .filter(Boolean)
                  .join(', ');

                return (
                  <button
                    key={customer.id}
                    data-customer-id={customer.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    className={`${styles.rosterRow} ${
                      isSelected ? styles.rosterRowActive : ''
                    }`}
                    onClick={() => handleSelectCustomer(customer.id)}
                  >
                    <div className={styles.avatarBox}>
                      <span className={styles.avatar}>{initials}</span>
                      <span
                        className={`${styles.statusDot} ${
                          customer.status === 'active'
                            ? styles.statusDotActive
                            : customer.status === 'suspended'
                            ? styles.statusDotSuspended
                            : styles.statusDotInvited
                        }`}
                        aria-hidden="true"
                      />
                    </div>

                    <div className={styles.rosterContent}>
                      <div className={styles.rosterTopLine}>
                        <span className={styles.rosterName}>
                          {customer.firstName} {customer.lastName}
                        </span>
                        <span
                          className={`${styles.statusBadge} ${getAccountToneClass(
                            customer.status,
                          )}`}
                        >
                          {formatEnumLabel(customer.status)}
                        </span>
                      </div>

                      <div className={styles.rosterEmail} title={customer.email}>
                        {customer.email}
                      </div>

                      <div className={styles.rosterMetaLine}>
                        <span>
                          {bookingsCount} {bookingsCount === 1 ? 'booking' : 'bookings'}
                        </span>
                        {location && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className={styles.rosterLocation}>{location}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {!loading && (
            <AppPagination
              page={pagedRoster.page}
              totalPages={pagedRoster.totalPages}
              totalItems={pagedRoster.totalItems}
              startIndex={pagedRoster.startIndex}
              endIndex={pagedRoster.endIndex}
              itemLabel="clients"
              ariaLabel="Customer directory pagination"
              onPageChange={setRosterPage}
            />
          )}
        </aside>

        {/* RIGHT PANE: Unified Customer Dossier (~65%) */}
        <div
          className={`${styles.dossierPane} ${
            !showMobileDetails ? styles.dossierHiddenMobile : ''
          }`}
        >
          {showMobileDetails && (
            <div className={styles.mobileBackBar}>
              <button
                type="button"
                className={styles.mobileBackBtn}
                onClick={() => setShowMobileDetails(false)}
              >
                <ArrowLeft size={14} /> Back to Client Roster
              </button>
            </div>
          )}

          {!selected ? (
            <div className={styles.emptyState}>
              <Users size={34} className={styles.emptyIcon} />
              <h2 className={styles.emptyTitle}>Select a Client</h2>
              <p className={styles.emptyText}>
                Pick a client dossier from the roster.
              </p>
              {isFiltersActive && (
                <button type="button" className={styles.emptyAction} onClick={resetFilters}>
                  Clear Search &amp; Filters
                </button>
              )}
            </div>
          ) : (
            <div className={styles.dossierInner}>
              {/* Identity Header (single non-duplicated source of contact & standing) */}
              <div className={styles.identityHeader}>
                <div className={styles.identityMain}>
                  <div className={styles.dossierAvatar}>
                    {getInitials(selected.firstName, selected.lastName)}
                  </div>

                  <div className={styles.identityDetails}>
                    <div className={styles.identityNameRow}>
                      <h2 className={styles.dossierName}>
                        {selected.firstName} {selected.lastName}
                      </h2>
                      <span
                        className={`${styles.statusBadge} ${getAccountToneClass(
                          selected.status,
                        )}`}
                      >
                        {formatEnumLabel(selected.status)} Account
                      </span>
                    </div>

                    <div className={styles.identityMetaRow}>
                      <span className={styles.contactChip}>
                        <Mail size={13} aria-hidden="true" />
                        <a href={`mailto:${selected.email}`} className={styles.contactLink}>
                          {selected.email}
                        </a>
                        <button
                          type="button"
                          onClick={() => copyToClipboard(selected.email, 'Email address')}
                          className={styles.iconCopyBtn}
                          aria-label="Copy email address"
                          title="Copy email address"
                        >
                          <Copy size={12} />
                        </button>
                      </span>

                      {selected.phone && (
                        <span className={styles.contactChip}>
                          <Phone size={13} aria-hidden="true" />
                          <a href={`tel:${selected.phone}`} className={styles.contactLink}>
                            {selected.phone}
                          </a>
                          <button
                            type="button"
                            onClick={() => copyToClipboard(selected.phone ?? '', 'Phone number')}
                            className={styles.iconCopyBtn}
                            aria-label="Copy phone number"
                            title="Copy phone number"
                          >
                            <Copy size={12} />
                          </button>
                        </span>
                      )}

                      <span className={styles.contactText}>
                        <Clock size={13} aria-hidden="true" />
                        Member since {formatAdminDate(selected.createdAt)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className={styles.identityActions}>
                  {selected.status === 'suspended' ? (
                    <button
                      type="button"
                      className={styles.btnReactivate}
                      disabled={busyId === selected.id}
                      onClick={() => void changeAccountStatus(selected, 'reactivate')}
                      title="Reactivate this client account"
                    >
                      <CheckCircle2 size={14} />
                      {busyId === selected.id ? 'Reactivating…' : 'Reactivate Account'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={styles.btnSuspend}
                      disabled={busyId === selected.id}
                      onClick={() => void changeAccountStatus(selected, 'suspend')}
                      title="Suspend this client account"
                    >
                      <Ban size={14} />
                      {busyId === selected.id ? 'Suspending…' : 'Suspend Account'}
                    </button>
                  )}
                </div>
              </div>

              {/* Rectangular Architectural Tabs */}
              <div
                className={styles.tabList}
                role="tablist"
                aria-label="Customer dossier sections"
              >
                {DOSSIER_TABS.map((tab, index) => {
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      ref={(node) => {
                        tabButtonRefs.current[tab.id] = node;
                      }}
                      id={`customer-tab-${tab.id}`}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      aria-controls={`customer-panel-${tab.id}`}
                      tabIndex={isActive ? 0 : -1}
                      className={`${styles.tabButton} ${
                        isActive ? styles.tabButtonActive : ''
                      }`}
                      onClick={() => handleSelectTab(tab.id)}
                      onKeyDown={(event) => handleTabKeyDown(event, index)}
                    >
                      <span>{tab.label}</span>
                      {tab.id === 'reservations' && (
                        <span className={styles.tabCounter}>{selected.reservations.length}</span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Tab Content Area */}
              <div className={styles.tabBody}>
                {/* TAB 1: OVERVIEW */}
                {activeTab === 'overview' && (
                  <div
                    id="customer-panel-overview"
                    role="tabpanel"
                    aria-labelledby="customer-tab-overview"
                    className={styles.panelStack}
                  >
                    <div className={styles.metricsStrip}>
                      <div className={styles.metricCell}>
                        <span className={styles.metricLabel}>Lifetime Spend</span>
                        <span className={`${styles.metricValue} ${styles.metricValueGold}`}>
                          €{ltvAmount}
                        </span>
                        <span className={styles.metricSub}>Confirmed &amp; completed</span>
                      </div>

                      <div className={styles.metricCell}>
                        <span className={styles.metricLabel}>Total Reservations</span>
                        <span className={styles.metricValue}>
                          {selected.reservations.length}
                        </span>
                        <span className={styles.metricSub}>
                          {reservationBreakdown.completed} completed ·{' '}
                          {reservationBreakdown.upcomingOrActive} active/open
                        </span>
                      </div>

                      <div className={styles.metricCell}>
                        <span className={styles.metricLabel}>Driving Licence</span>
                        <span
                          className={`${styles.metricValue} ${
                            selected.profile?.licenseNumber
                              ? isLicenseExpired
                                ? styles.metricValueDanger
                                : styles.metricValueSuccess
                              : styles.metricValueWarning
                          }`}
                        >
                          {selected.profile?.licenseNumber
                            ? isLicenseExpired
                              ? 'Expired'
                              : 'Verified'
                            : 'Pending'}
                        </span>
                        <button
                          type="button"
                          className={styles.metricJumpBtn}
                          onClick={() => handleSelectTab('licence')}
                        >
                          Inspect licence →
                        </button>
                      </div>

                      <div className={styles.metricCell}>
                        <span className={styles.metricLabel}>Country &amp; City</span>
                        <span className={styles.metricValue}>
                          {locationSummary || 'Not specified'}
                        </span>
                        {selected.profile?.postalCode && (
                          <span className={styles.metricSub}>
                            {`Postal ${selected.profile.postalCode}`}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className={styles.sectionBlock}>
                      <div className={styles.sectionHead}>
                        <h3 className={styles.sectionTitle}>
                          <ShieldCheck size={16} className={styles.sectionIcon} />
                          Account &amp; Profile Summary
                        </h3>
                        <button
                          type="button"
                          onClick={() => copyToClipboard(selected.id, 'Customer UUID')}
                          className={styles.copyCodeBtn}
                          title="Copy full Customer UUID"
                        >
                          <span>ID: {selected.id.slice(0, 8)}…</span>
                          <Copy size={12} />
                        </button>
                      </div>

                      <dl className={styles.kvGrid}>
                        <div className={styles.kvRow}>
                          <dt className={styles.kvLabel}>Residence Address</dt>
                          <dd className={styles.kvValue}>
                            {[
                              selected.profile?.addressLine,
                              selected.profile?.postalCode,
                              selected.profile?.city,
                              selected.profile?.country,
                            ]
                              .filter(Boolean)
                              .join(', ') || 'Not provided'}
                          </dd>
                        </div>

                        <div className={styles.kvRow}>
                          <dt className={styles.kvLabel}>Date of Birth</dt>
                          <dd className={styles.kvValue}>
                            {selected.profile?.dateOfBirth
                              ? formatAdminDate(selected.profile.dateOfBirth)
                              : 'Not provided'}
                          </dd>
                        </div>

                        <div className={styles.kvRow}>
                          <dt className={styles.kvLabel}>Latest Reservation</dt>
                          <dd className={styles.kvValue}>
                            {selected.reservations[0] ? (
                              <span className={styles.inlineLinkWrap}>
                                <Link
                                  href={adminReservationUrl({ reservationId: selected.reservations[0].id })}
                                  className={`${styles.monoInline} luxEntityLink`}
                                  title={`Open ${selected.reservations[0].reservationNumber} in Reservations Desk`}
                                >
                                  {selected.reservations[0].reservationNumber}
                                </Link>{' '}
                                ({formatAdminDate(selected.reservations[0].pickupAt)} →{' '}
                                {formatAdminDate(selected.reservations[0].returnAt)})
                                <button
                                  type="button"
                                  className={styles.inlineLinkBtn}
                                  onClick={() => handleSelectTab('reservations')}
                                >
                                  Open all
                                </button>
                              </span>
                            ) : (
                              'No reservations on record'
                            )}
                          </dd>
                        </div>

                        <div className={styles.kvRow}>
                          <dt className={styles.kvLabel}>Cross-Desk Shortcuts</dt>
                          <dd className={styles.kvValue}>
                            <div className={styles.quickLinksRow}>
                              <Link
                                href={adminReservationUrl({ customerId: selected.id })}
                                className={styles.externalLink}
                              >
                                Reservations Desk
                                <ExternalLink size={13} />
                              </Link>
                              {selected.reservations[0] && (
                                <Link
                                  href={adminFinanceUrl({ reservationId: selected.reservations[0].id })}
                                  className={styles.externalLink}
                                >
                                  Finance Ledger
                                  <CreditCard size={13} />
                                </Link>
                              )}
                              {selected.reservations.some((r) => TERMINAL_HISTORY_STATUSES.has(r.status)) && (
                                <Link
                                  href={adminHistoryUrl({
                                    reservationId: selected.reservations.find((r) =>
                                      TERMINAL_HISTORY_STATUSES.has(r.status),
                                    )?.id,
                                  })}
                                  className={styles.externalLink}
                                >
                                  History &amp; Logs
                                  <History size={13} />
                                </Link>
                              )}
                            </div>
                          </dd>
                        </div>
                      </dl>
                    </div>
                  </div>
                )}

                {/* TAB 2: DRIVING LICENCE */}
                {activeTab === 'licence' && (
                  <div
                    id="customer-panel-licence"
                    role="tabpanel"
                    aria-labelledby="customer-tab-licence"
                    className={styles.panelStack}
                  >
                    <div className={styles.sectionBlock}>
                      <div className={styles.sectionHead}>
                        <h3 className={styles.sectionTitle}>
                          <Car size={16} className={styles.sectionIcon} />
                          Driving Licence &amp; Regulatory Credentials
                        </h3>
                        {selected.profile?.licenseNumber && (
                          <span
                            className={`${styles.statusBadge} ${
                              isLicenseExpired ? styles.badgeDanger : styles.badgeSuccess
                            }`}
                          >
                            {isLicenseExpired ? 'Licence Expired' : 'Valid'}
                          </span>
                        )}
                      </div>

                      {selected.profile && selected.profile.licenseNumber ? (
                        <>
                          <dl className={styles.kvGrid}>
                            <div className={styles.kvRow}>
                              <dt className={styles.kvLabel}>Licence Document Number</dt>
                              <dd className={styles.kvValueMonoRow}>
                                <span className={styles.kvValueMono}>
                                  {selected.profile.licenseNumber}
                                </span>
                                <button
                                  type="button"
                                  className={styles.iconCopyBtn}
                                  onClick={() =>
                                    copyToClipboard(
                                      selected.profile?.licenseNumber ?? '',
                                      'Licence number',
                                    )
                                  }
                                  aria-label="Copy licence number"
                                  title="Copy licence number"
                                >
                                  <Copy size={13} />
                                </button>
                              </dd>
                            </div>

                            <div className={styles.kvRow}>
                              <dt className={styles.kvLabel}>Issuing Jurisdiction</dt>
                              <dd className={styles.kvValue}>
                                {selected.profile.licenseCountry}
                              </dd>
                            </div>

                            <div className={styles.kvRow}>
                              <dt className={styles.kvLabel}>Issue Date</dt>
                              <dd className={styles.kvValue}>
                                {formatAdminDate(selected.profile.licenseIssuedOn)}
                              </dd>
                            </div>

                            <div className={styles.kvRow}>
                              <dt className={styles.kvLabel}>Expiration Date</dt>
                              <dd
                                className={`${styles.kvValue} ${
                                  isLicenseExpired ? styles.textDanger : ''
                                }`}
                              >
                                {formatAdminDate(selected.profile.licenseExpiresOn)}
                                {isLicenseExpired && ' (Expired)'}
                              </dd>
                            </div>

                            <div className={styles.kvRow}>
                              <dt className={styles.kvLabel}>Registered Locality</dt>
                              <dd className={styles.kvValue}>
                                <span className={styles.inlineIconText}>
                                  <MapPin size={13} aria-hidden="true" />
                                  {locationSummary || 'Not specified'}
                                </span>
                              </dd>
                            </div>
                          </dl>

                          {isLicenseExpired && (
                            <div className={styles.warningBanner}>
                              <ShieldAlert size={17} className={styles.bannerIconDanger} />
                              <p className={styles.bannerText}>
                                Licence expired — verify before handover.
                              </p>
                            </div>
                          )}
                        </>
                      ) : (
                        <div className={styles.warningBanner}>
                          <ShieldAlert size={18} className={styles.bannerIconWarning} />
                          <div>
                            <strong className={styles.bannerHeading}>
                              Licence Missing
                            </strong>
                            <p className={styles.bannerText}>
                              Required prior to handover.
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* TAB 3: RESERVATIONS */}
                {activeTab === 'reservations' && (
                  <div
                    id="customer-panel-reservations"
                    role="tabpanel"
                    aria-labelledby="customer-tab-reservations"
                    className={styles.panelStack}
                  >
                    <div className={styles.sectionBlock}>
                      <div className={styles.sectionHead}>
                        <h3 className={styles.sectionTitle}>
                          <Calendar size={16} className={styles.sectionIcon} />
                          Reservation &amp; Rental Records ({selected.reservations.length})
                        </h3>
                        <Link
                          href={adminReservationUrl({ customerId: selected.id })}
                          className={styles.externalLink}
                        >
                          View in Reservations Desk <ExternalLink size={13} />
                        </Link>
                      </div>

                      {selected.reservations.length === 0 ? (
                        <div className={styles.emptyPanelBox}>
                          <CreditCard size={20} className={styles.emptyIcon} />
                          <p className={styles.emptyPanelText}>
                            No past or upcoming reservations recorded for this customer.
                          </p>
                        </div>
                      ) : (
                        <div className={styles.reservationsList} role="list">
                          {selected.reservations.map((res) => (
                            <div
                              key={res.id}
                              className={styles.reservationRow}
                              role="listitem"
                            >
                              <div className={styles.reservationPrimary}>
                                <span className={styles.reservationRef}>
                                  {res.reservationNumber}
                                </span>
                                <span
                                  className={`${styles.statusBadge} ${getReservationToneClass(
                                    res.status,
                                  )}`}
                                >
                                  {formatEnumLabel(res.status)}
                                </span>
                              </div>

                              {(res.vehicleId ||
                                res.vehicleName ||
                                res.brandName ||
                                res.modelName ||
                                res.imageUrl ||
                                res.brandLogoUrl) && (
                                <VehicleIdentity
                                  variant="compact"
                                  size="sm"
                                  vehicleId={res.vehicleId}
                                  brandName={res.brandName}
                                  modelName={res.modelName}
                                  vehicleName={res.vehicleName}
                                  brandLogoUrl={res.brandLogoUrl}
                                  imageUrl={res.imageUrl}
                                  year={res.vehicleYear}
                                  licensePlate={res.licensePlate}
                                />
                              )}

                              <div className={styles.reservationDates}>
                                <span>
                                  {formatAdminDate(res.pickupAt)} → {formatAdminDate(res.returnAt)}
                                </span>
                                {typeof res.rentalDays === 'number' && res.rentalDays > 0 && (
                                  <span className={styles.reservationDays}>
                                    ({res.rentalDays} {res.rentalDays === 1 ? 'day' : 'days'})
                                  </span>
                                )}
                              </div>

                              <div className={styles.reservationAmountWrap}>
                                <span className={styles.reservationAmount}>
                                  €{formatAmount(res.totalAmount)}
                                </span>
                                <Link
                                  href={adminFinanceUrl({ reservationId: res.id })}
                                  className={styles.rowDeskLink}
                                  title={`Open financial records for ${res.reservationNumber}`}
                                  aria-label={`Open financial records for ${res.reservationNumber}`}
                                >
                                  <CreditCard size={13} />
                                </Link>
                                {['confirmed', 'active_rental', 'converted'].includes(res.status) && (
                                  <Link
                                    href={adminRentalUrl({ reservationId: res.id })}
                                    className={styles.rowDeskLink}
                                    title={`Open rental handover for ${res.reservationNumber}`}
                                    aria-label={`Open rental handover for ${res.reservationNumber}`}
                                  >
                                    <Car size={13} />
                                  </Link>
                                )}
                                {TERMINAL_HISTORY_STATUSES.has(res.status) && (
                                  <Link
                                    href={adminHistoryUrl({ reservationId: res.id })}
                                    className={styles.rowDeskLink}
                                    title={`Open closed dossier for ${res.reservationNumber} in History`}
                                    aria-label={`Open closed dossier for ${res.reservationNumber} in History`}
                                  >
                                    <History size={13} />
                                  </Link>
                                )}
                                <Link
                                  href={adminReservationUrl({ reservationId: res.id })}
                                  className={styles.rowDeskLink}
                                  title={`Open ${res.reservationNumber} in Reservations Desk`}
                                  aria-label={`Open ${res.reservationNumber} in Reservations Desk`}
                                >
                                  <ArrowUpRight size={14} />
                                </Link>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* TAB 4: ACTIVITY */}
                {activeTab === 'activity' && (
                  <div
                    id="customer-panel-activity"
                    role="tabpanel"
                    aria-labelledby="customer-tab-activity"
                    className={styles.panelStack}
                  >
                    <div className={styles.sectionBlock}>
                      <div className={styles.sectionHead}>
                        <h3 className={styles.sectionTitle}>
                          <Activity size={16} className={styles.sectionIcon} />
                          Recorded Account &amp; Booking Timeline
                        </h3>
                        <span className={styles.sectionMeta}>
                          {timeline.length} recorded {timeline.length === 1 ? 'event' : 'events'}
                        </span>
                      </div>

                      <ol className={styles.timelineList}>
                        {timeline.map((item) => (
                          <li key={item.id} className={styles.timelineItem}>
                            <span
                              className={`${styles.timelineMarker} ${
                                item.tone === 'success'
                                  ? styles.markerSuccess
                                  : item.tone === 'danger'
                                  ? styles.markerDanger
                                  : item.tone === 'warning'
                                  ? styles.markerWarning
                                  : styles.markerNeutral
                              }`}
                              aria-hidden="true"
                            />
                            <div className={styles.timelineContent}>
                              <div className={styles.timelineTop}>
                                <span className={styles.timelineTitle}>{item.title}</span>
                                <time className={styles.timelineTime}>{item.timestamp}</time>
                              </div>
                              {item.vehicle && (
                                <div style={{ marginTop: 6, marginBottom: 4 }}>
                                  <VehicleIdentity
                                    variant="compact"
                                    size="sm"
                                    vehicleId={item.vehicle.vehicleId}
                                    brandName={item.vehicle.brandName}
                                    modelName={item.vehicle.modelName}
                                    vehicleName={item.vehicle.vehicleName}
                                    brandLogoUrl={item.vehicle.brandLogoUrl}
                                    imageUrl={item.vehicle.imageUrl}
                                    year={item.vehicle.year}
                                    licensePlate={item.vehicle.licensePlate}
                                  />
                                </div>
                              )}
                              <p className={styles.timelineDetail}>
                                {item.detail}{' '}
                                {item.href && (
                                  <Link href={item.href} className={styles.inlineLink}>
                                    Inspect →
                                  </Link>
                                )}
                              </p>
                            </div>
                          </li>
                        ))}
                      </ol>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
