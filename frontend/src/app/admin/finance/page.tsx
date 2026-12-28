'use client';

import { Fragment, useCallback, useDeferredValue, useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Download, RotateCw, Search, X } from 'lucide-react';
import HeldDeposits, { type HeldDeposit } from './HeldDeposits';
import styles from './finance.module.css';
import { useToast } from '@/components/toast';
import { useAdminStepUp } from '@/components/admin/AdminStepUpProvider';
import { AdminSelect, type AdminSelectOption } from '@/components/admin-controls';
import { AppButton, AppErrorState, AppField, AppModal, AppPagination, AppSkeleton } from '@/components/ui';
import { VehicleIdentity } from '@/components/vehicles/VehicleIdentity';
import {
  downloadBlobFile,
  downloadCsv,
  formatAdminCurrency,
  formatAdminDateTime,
  formatCsvAmount,
  formatCsvDateTime,
  formatEnumLabel,
  paginateItems,
} from '@/lib/admin-utils';
import { readApiErrorMessage } from '@/lib/error-messages';
import { SearchParamsSync, useSyncedSearchQuery } from '@/components/SearchParamsSync';
import {
  adminHistoryUrl,
  adminRentalUrl,
  adminReservationUrl,
  adminVehicleUrl,
  cleanSafeId,
  replaceQueryParams,
  scrollAndHighlightElement,
} from '@/lib/deep-links';

const ATTESTED_METHOD_OPTIONS: AdminSelectOption[] = [
  { value: 'cash', label: 'Cash' },
  { value: 'card', label: 'Card Terminal' },
  { value: 'bank_transfer', label: 'Bank Transfer' },
];

// ==============================================================
// TYPES & INTERFACES
// ==============================================================

export type PaymentIntegrityStatus =
  | 'STRIPE_VERIFIED'
  | 'MANUAL_VERIFIED'
  | 'PENDING'
  | 'FAILED_REJECTED';

export interface AgencyPaymentRequest {
  id: string;
  reservationNumber: string;
  status: string;
  agencyPaymentStatus: 'none' | 'agency_payment_requested' | 'approved' | 'rejected';
  agencyPaymentRequestedAt: string | null;
  agencyPaymentAgencyName: string | null;
  agencyPaymentDecidedAt: string | null;
  agencyPaymentDecidedBy: string | null;
  agencyPaymentDecisionNotes: string | null;
  manualPaymentMethod: string | null;
  totalAmount: string;
  depositAmount: string;
  totalDue: string;
  pickupAt: string;
  returnAt: string;
  rentalDays: number;
  paymentDeadlineAt: string | null;
  createdAt: string;
  customerEmail: string;
  customerName: string;
  customerPhone: string | null;
  vehicleId?: string | null;
  brandId?: string | null;
  brandName?: string | null;
  modelName?: string | null;
  brandLogoUrl?: string | null;
  imageUrl?: string | null;
  vehicleName: string;
  licensePlate: string;
  decidedByName?: string | null;
}

export interface TransactionRecord {
  id: string;
  type: 'rental_payment' | 'deposit_payment' | 'charge_payment' | 'refund';
  method: string;
  amount: string;
  currency: string;
  paidAt: string;
  reference: string | null;
  provider: string | null;
  isSyntheticAudit?: boolean;
  notes: string | null;
  reservationId: string;
  reservationNumber: string;
  reservationStatus: string;
  agencyPaymentStatus: string;
  rentalAmount: string;
  depositAmount: string;
  depositRefundStatus?: string | null;
  customerName: string;
  customerEmail: string;
  vehicleId?: string | null;
  brandId?: string | null;
  brandName?: string | null;
  modelName?: string | null;
  brandLogoUrl?: string | null;
  imageUrl?: string | null;
  vehicleName: string;
  licensePlate: string;
  recordedByName?: string | null;
  integrityStatus: PaymentIntegrityStatus;
}

export interface FinanceDocument {
  id: string;
  documentType: 'receipt' | 'invoice';
  documentNumber: string;
  reservationNumber: string;
  customerName: string;
  vehicleId?: string | null;
  brandId?: string | null;
  brandName?: string | null;
  modelName?: string | null;
  brandLogoUrl?: string | null;
  imageUrl?: string | null;
  vehicleName?: string;
  licensePlate?: string;
  amount: string;
  currency: string;
  issuedAt: string;
  downloadUrl: string;
}

export interface PaymentHistoryEvent {
  id: string;
  timestamp: string;
  eventType: string;
  badge: 'STRIPE' | 'MANUAL' | 'PENDING' | 'REJECTED';
  title: string;
  reservationNumber: string;
  customerName: string;
  vehicleId?: string | null;
  brandId?: string | null;
  brandName?: string | null;
  modelName?: string | null;
  brandLogoUrl?: string | null;
  imageUrl?: string | null;
  vehicleName?: string;
  licensePlate?: string;
  amount: string;
  reference: string;
  actor: string;
  notes: string;
}

export interface FinanceStats {
  totalVerifiedRevenueEur: string;
  verifiedStripeCount: number;
  verifiedStripeEur: string;
  verifiedManualCount: number;
  verifiedManualEur: string;
  pendingRequestsCount: number;
}

export interface FinanceOverviewData {
  stats: FinanceStats;
  requests: AgencyPaymentRequest[];
  transactions: TransactionRecord[];
  documents: FinanceDocument[];
  history: PaymentHistoryEvent[];
  heldDeposits?: HeldDeposit[];
}

type TabKey = 'requests' | 'deposits' | 'transactions' | 'documents' | 'history';

// ==============================================================
// HELPERS
// ==============================================================

const TX_TYPE_FILTER_OPTIONS: AdminSelectOption[] = [
  { value: 'all', label: 'All Types' },
  { value: 'rental_payment', label: 'Rental Fee' },
  { value: 'deposit_payment', label: 'Security Deposit' },
  { value: 'charge_payment', label: 'Additional Charge' },
  { value: 'deposit_refund', label: 'Deposit given back' },
  { value: 'refund', label: 'Refund' },
];

const ACTIVE_RENTAL_STATUSES = new Set(['confirmed', 'converted', 'active_rental']);
const CLOSED_HISTORY_STATUSES = new Set([
  'completed',
  'cancelled',
  'cancelled_unpaid',
  'rejected',
  'expired',
  'no_show',
]);
const FINANCE_PAGE_SIZE = 20;

function isWithinDateRange(iso: string | null | undefined, from: string, to: string): boolean {
  if (!from && !to) return true;
  if (!iso) return false;
  const ms = new Date(iso).getTime();
  if (Number.isNaN(ms)) return false;
  if (from) {
    const startMs = new Date(`${from}T00:00:00`).getTime();
    if (!Number.isNaN(startMs) && ms < startMs) return false;
  }
  if (to) {
    const endMs = new Date(`${to}T23:59:59.999`).getTime();
    if (!Number.isNaN(endMs) && ms > endMs) return false;
  }
  return true;
}

const FINANCE_ERROR_FALLBACK = 'Unable to complete the financial action. Please try again.';

// ==============================================================
// MAIN COMPONENT
// ==============================================================

export default function AdminFinancePage() {
  const toast = useToast();
  const { ensureVerified } = useAdminStepUp();

  const [overview, setOverview] = useState<FinanceOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);

  // Active section tab
  const [activeTab, setActiveTab] = useState<TabKey>('requests');
  const fallbackQuery = useSyncedSearchQuery();
  const [urlQuery, setUrlQuery] = useState<string>(fallbackQuery);
  const [deepLinkNotice, setDeepLinkNotice] = useState<string | null>(null);
  const [deepLinkResAltId, setDeepLinkResAltId] = useState<string | null>(null);
  const effectiveQuery = urlQuery;

  // Filters & Search
  const [requestsFilter, setRequestsFilter] = useState<'all' | 'pending' | 'decided'>('pending');
  const [transactionsFilter, setTransactionsFilter] = useState<
    'all' | 'stripe' | 'manual' | 'rejected'
  >('all');
  const [transactionTypeFilter, setTransactionTypeFilter] = useState<string>('all');
  const [documentsFilter, setDocumentsFilter] = useState<'all' | 'receipt' | 'invoice'>('all');
  const [historyFilter, setHistoryFilter] = useState<
    'all' | 'STRIPE' | 'MANUAL' | 'PENDING' | 'REJECTED'
  >('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);

  // Modals state
  const [expandedTxId, setExpandedTxId] = useState<string | null>(null);
  const [approvingReal, setApprovingReal] = useState<AgencyPaymentRequest | null>(null);
  const [realMethod, setRealMethod] = useState<'cash' | 'card' | 'bank_transfer'>('cash');
  const [realNotes, setRealNotes] = useState('');

  const [rejectingRequest, setRejectingRequest] = useState<AgencyPaymentRequest | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  // Synchronisation depuis l'URL (?tab=..., ?filter=..., ?reservationId=..., ?transactionId=..., ?requestId=...)
  useEffect(() => {
    let highlightTimer: number | undefined;
    const syncTimer = window.setTimeout(() => {
      const params = new URLSearchParams(effectiveQuery);
      const tab = params.get('tab');
      const validTab =
        tab === 'requests' || tab === 'deposits' || tab === 'transactions' || tab === 'documents' || tab === 'history'
          ? (tab as TabKey)
          : null;

      if (validTab) {
        setActiveTab(validTab);
      }
      const filter = params.get('filter');
      if (filter === 'all' || filter === 'pending' || filter === 'decided') {
        setRequestsFilter(filter);
      }
      if (
        filter === 'all' ||
        filter === 'stripe' ||
        filter === 'manual' ||
        filter === 'rejected'
      ) {
        setTransactionsFilter(filter);
      }

      if (loading || !overview) return;

      const rawTxId = params.get('transactionId');
      const txId = cleanSafeId(rawTxId);
      const rawReqId = params.get('requestId');
      const reqId = cleanSafeId(rawReqId);
      const rawResId = params.get('reservationId');
      const resId = cleanSafeId(rawResId);

      if ((rawTxId && !txId) || (rawReqId && !reqId) || (rawResId && !resId)) {
        setDeepLinkResAltId(null);
        setDeepLinkNotice('The requested financial link identifier is invalid.');
        return;
      }

      if (txId) {
        const txIdx = overview.transactions.findIndex((item) => item.id === txId);
        const tx = txIdx >= 0 ? overview.transactions[txIdx] : null;
        if (!tx) {
          setDeepLinkResAltId(null);
          setDeepLinkNotice(`Transaction ID "${txId}" was not found in the ledger.`);
          return;
        }
        setDeepLinkNotice(null);
        setDeepLinkResAltId(null);
        setActiveTab('transactions');
        setTransactionsFilter('all');
        setTransactionTypeFilter('all');
        setDateFrom('');
        setDateTo('');
        setSearch('');
        setCurrentPage(Math.floor(txIdx / FINANCE_PAGE_SIZE) + 1);
        setExpandedTxId(tx.id);
        highlightTimer = window.setTimeout(() => {
          scrollAndHighlightElement(`tr[data-finance-tx-id="${CSS.escape(tx.id)}"]`);
        }, 140);
        return;
      }

      if (reqId) {
        const reqIdx = overview.requests.findIndex((item) => item.id === reqId);
        const req = reqIdx >= 0 ? overview.requests[reqIdx] : null;
        if (!req) {
          setDeepLinkResAltId(null);
          setDeepLinkNotice(`Agency payment request "${reqId}" was not found.`);
          return;
        }
        setDeepLinkNotice(null);
        setDeepLinkResAltId(null);
        setActiveTab('requests');
        setRequestsFilter('all');
        setDateFrom('');
        setDateTo('');
        setSearch('');
        setCurrentPage(Math.floor(reqIdx / FINANCE_PAGE_SIZE) + 1);
        highlightTimer = window.setTimeout(() => {
          scrollAndHighlightElement(`tr[data-finance-request-id="${CSS.escape(req.id)}"]`);
        }, 140);
        return;
      }

      if (resId) {
        const reqIdx = overview.requests.findIndex((item) => item.id === resId);
        const reqMatch = reqIdx >= 0 ? overview.requests[reqIdx] : null;
        const txIdx = overview.transactions.findIndex((item) => item.reservationId === resId);
        const txMatch = txIdx >= 0 ? overview.transactions[txIdx] : null;
        const targetTab = validTab ?? (reqMatch ? 'requests' : txMatch ? 'transactions' : null);

        if (targetTab === 'transactions' && txMatch) {
          setDeepLinkNotice(null);
          setDeepLinkResAltId(null);
          setActiveTab('transactions');
          setTransactionsFilter('all');
          setTransactionTypeFilter('all');
          setDateFrom('');
          setDateTo('');
          setSearch('');
          setCurrentPage(Math.floor(txIdx / FINANCE_PAGE_SIZE) + 1);
          setExpandedTxId(txMatch.id);
          highlightTimer = window.setTimeout(() => {
            scrollAndHighlightElement(`tr[data-finance-tx-id="${CSS.escape(txMatch.id)}"]`);
          }, 140);
          return;
        }

        if (reqMatch && (!validTab || validTab === 'requests')) {
          setDeepLinkNotice(null);
          setDeepLinkResAltId(null);
          setActiveTab('requests');
          setRequestsFilter('all');
          setDateFrom('');
          setDateTo('');
          setSearch('');
          setCurrentPage(Math.floor(reqIdx / FINANCE_PAGE_SIZE) + 1);
          highlightTimer = window.setTimeout(() => {
            scrollAndHighlightElement(`tr[data-finance-request-id="${CSS.escape(reqMatch.id)}"]`);
          }, 140);
          return;
        }

        if (txMatch) {
          setDeepLinkNotice(null);
          setDeepLinkResAltId(null);
          setActiveTab('transactions');
          setTransactionsFilter('all');
          setTransactionTypeFilter('all');
          setDateFrom('');
          setDateTo('');
          setSearch('');
          setCurrentPage(Math.floor(txIdx / FINANCE_PAGE_SIZE) + 1);
          setExpandedTxId(txMatch.id);
          highlightTimer = window.setTimeout(() => {
            scrollAndHighlightElement(`tr[data-finance-tx-id="${CSS.escape(txMatch.id)}"]`);
          }, 140);
          return;
        }

        setDeepLinkResAltId(resId);
        setDeepLinkNotice(
          `No counter payment request or settled transaction exists yet for reservation ID "${resId}". You can inspect its Reservation Financial Dossier directly.`,
        );
        return;
      }

      setDeepLinkNotice(null);
      setDeepLinkResAltId(null);
    }, 0);
    return () => {
      window.clearTimeout(syncTimer);
      if (highlightTimer) window.clearTimeout(highlightTimer);
    };
  }, [effectiveQuery, loading, overview]);

  useEffect(() => {
    if (!approvingReal && !rejectingRequest) return;
    function handleEscape(e: KeyboardEvent) {
      if (e.key === 'Escape' && !busy) {
        setApprovingReal(null);
        setRejectingRequest(null);
      }
    }
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [approvingReal, rejectingRequest, busy]);

  // ============================================================
  // LOAD DATA
  // ============================================================

  const loadOverview = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch('/api/admin/operations/finance/overview', { cache: 'no-store' });
      if (!res.ok) throw new Error(await readApiErrorMessage(res, FINANCE_ERROR_FALLBACK));
      const data: FinanceOverviewData = await res.json();
      setOverview(data);
      setError('');
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Unable to load finance data';
      setError(msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/admin/operations/finance/overview', { cache: 'no-store' });
        if (!res.ok) throw new Error(await readApiErrorMessage(res, FINANCE_ERROR_FALLBACK));
        const data: FinanceOverviewData = await res.json();
        if (!cancelled) {
          setOverview(data);
          setError('');
        }
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : 'Unable to load finance data');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // ============================================================
  // ACTIONS: APPROVE & REJECT
  // ============================================================

  async function submitApproveReal(e: FormEvent) {
    e.preventDefault();
    if (!approvingReal) return;
    if (!(await ensureVerified({ actionLabel: `Approve manual payment for ${approvingReal.reservationNumber}` }))) {
      return;
    }

    setBusy(true);
    setError('');
    setSuccess('');
    try {
      const res = await fetch(
        `/api/admin/agency-payments/${encodeURIComponent(approvingReal.reservationNumber)}/approve`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            method: realMethod,
            notes: realNotes.trim() || undefined,
          }),
        },
      );
      if (!res.ok) throw new Error(await readApiErrorMessage(res, FINANCE_ERROR_FALLBACK));
      const result = await res.json();
      toast.success(result.message || 'Real manual payment recorded and confirmed.', 'Manual Payment Approved');
      setSuccess(`Verified manual payment recorded for ${approvingReal.reservationNumber}.`);
      setApprovingReal(null);
      setRealNotes('');
      await loadOverview();
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to approve real payment';
      setError(msg);
      toast.error(msg, 'Approval Error');
    } finally {
      setBusy(false);
    }
  }

  async function submitReject(e: FormEvent) {
    e.preventDefault();
    if (!rejectingRequest) return;
    const reason = rejectReason.trim();
    if (!reason) {
      toast.error('A rejection reason is mandatory.', 'Validation Error');
      return;
    }
    if (!(await ensureVerified({ actionLabel: `Reject payment request for ${rejectingRequest.reservationNumber}` }))) {
      return;
    }

    setBusy(true);
    setError('');
    setSuccess('');
    try {
      const res = await fetch(
        `/api/admin/agency-payments/${encodeURIComponent(rejectingRequest.reservationNumber)}/reject`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason }),
        },
      );
      if (!res.ok) throw new Error(await readApiErrorMessage(res, FINANCE_ERROR_FALLBACK));
      const result = await res.json();
      toast.success(result.message || 'Request rejected. Customer notified.', 'Agency Payment');
      setSuccess(`Agency payment request for ${rejectingRequest.reservationNumber} rejected.`);
      setRejectingRequest(null);
      setRejectReason('');
      await loadOverview();
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to reject agency payment';
      setError(msg);
      toast.error(msg, 'Rejection Error');
    } finally {
      setBusy(false);
    }
  }

  // ============================================================
  // DOCUMENT DOWNLOAD
  // ============================================================

  async function handleDownloadDocument(url: string, filename: string) {
    const result = await downloadBlobFile(url, filename);
    if (!result.ok) {
      toast.error(result.message, result.title || 'Download Error');
    }
  }

  function switchTab(nextTab: TabKey) {
    setActiveTab(nextTab);
    setCurrentPage(1);
    replaceQueryParams({ tab: nextTab });
  }

  // ============================================================
  // FILTERED LISTS
  // ============================================================

  const query = deferredSearch.trim().toLowerCase();

  // A. Filtered Requests
  const filteredRequests = useMemo(() => {
    if (!overview?.requests) return [];
    return overview.requests.filter((r) => {
      if (requestsFilter === 'pending' && r.agencyPaymentStatus !== 'agency_payment_requested') return false;
      if (requestsFilter === 'decided' && r.agencyPaymentStatus === 'agency_payment_requested') return false;
      if (!isWithinDateRange(r.agencyPaymentRequestedAt || r.createdAt, dateFrom, dateTo)) return false;
      if (!query) return true;
      return (
        r.reservationNumber.toLowerCase().includes(query) ||
        r.customerName.toLowerCase().includes(query) ||
        r.customerEmail.toLowerCase().includes(query) ||
        r.vehicleName.toLowerCase().includes(query) ||
        (r.agencyPaymentAgencyName?.toLowerCase() || '').includes(query)
      );
    });
  }, [overview, requestsFilter, dateFrom, dateTo, query]);

  // B. Filtered Transactions
  const filteredTransactions = useMemo(() => {
    if (!overview?.transactions) return [];
    return overview.transactions.filter((tx) => {
      if (transactionsFilter === 'stripe' && tx.integrityStatus !== 'STRIPE_VERIFIED') return false;
      if (transactionsFilter === 'manual' && tx.integrityStatus !== 'MANUAL_VERIFIED') return false;
      if (transactionsFilter === 'rejected' && tx.integrityStatus !== 'FAILED_REJECTED') return false;
      if (transactionTypeFilter !== 'all' && tx.type !== transactionTypeFilter) return false;
      if (!isWithinDateRange(tx.paidAt, dateFrom, dateTo)) return false;
      if (!query) return true;
      return (
        (tx.reference?.toLowerCase() || '').includes(query) ||
        tx.reservationNumber.toLowerCase().includes(query) ||
        tx.customerName.toLowerCase().includes(query) ||
        tx.customerEmail.toLowerCase().includes(query) ||
        tx.vehicleName.toLowerCase().includes(query)
      );
    });
  }, [overview, transactionsFilter, transactionTypeFilter, dateFrom, dateTo, query]);

  // C. Filtered Documents
  const filteredDocuments = useMemo(() => {
    if (!overview?.documents) return [];
    return overview.documents.filter((doc) => {
      if (documentsFilter === 'receipt' && doc.documentType !== 'receipt') return false;
      if (documentsFilter === 'invoice' && doc.documentType !== 'invoice') return false;
      if (!isWithinDateRange(doc.issuedAt, dateFrom, dateTo)) return false;
      if (!query) return true;
      return (
        doc.documentNumber.toLowerCase().includes(query) ||
        doc.reservationNumber.toLowerCase().includes(query) ||
        doc.customerName.toLowerCase().includes(query) ||
        (doc.vehicleName?.toLowerCase() || '').includes(query) ||
        (doc.licensePlate?.toLowerCase() || '').includes(query)
      );
    });
  }, [overview, documentsFilter, dateFrom, dateTo, query]);

  // D. Filtered History
  const filteredHistory = useMemo(() => {
    if (!overview?.history) return [];
    return overview.history.filter((ev) => {
      if (historyFilter !== 'all' && ev.badge !== historyFilter) return false;
      if (!isWithinDateRange(ev.timestamp, dateFrom, dateTo)) return false;
      if (!query) return true;
      return (
        ev.title.toLowerCase().includes(query) ||
        ev.reservationNumber.toLowerCase().includes(query) ||
        ev.customerName.toLowerCase().includes(query) ||
        (ev.vehicleName?.toLowerCase() || '').includes(query) ||
        (ev.licensePlate?.toLowerCase() || '').includes(query) ||
        ev.reference.toLowerCase().includes(query) ||
        ev.actor.toLowerCase().includes(query) ||
        ev.notes.toLowerCase().includes(query)
      );
    });
  }, [overview, historyFilter, dateFrom, dateTo, query]);

  const pagedRequests = useMemo(
    () => paginateItems(filteredRequests, currentPage, FINANCE_PAGE_SIZE),
    [filteredRequests, currentPage],
  );
  const pagedTransactions = useMemo(
    () => paginateItems(filteredTransactions, currentPage, FINANCE_PAGE_SIZE),
    [filteredTransactions, currentPage],
  );
  const pagedDocuments = useMemo(
    () => paginateItems(filteredDocuments, currentPage, FINANCE_PAGE_SIZE),
    [filteredDocuments, currentPage],
  );
  const pagedHistory = useMemo(
    () => paginateItems(filteredHistory, currentPage, FINANCE_PAGE_SIZE),
    [filteredHistory, currentPage],
  );

  function handleExportCsv() {
    const today = new Date().toISOString().slice(0, 10);
    if (activeTab === 'requests') {
      const ok = downloadCsv(
        `luxecars-finance-requests-${today}.csv`,
        [
          'Reservation #',
          'Reservation Status',
          'Agency Payment Status',
          'Customer',
          'Email',
          'Vehicle',
          'Plate',
          'Agency',
          'Rental (EUR)',
          'Deposit (EUR)',
          'Total Due (EUR)',
          'Requested At',
          'Deadline',
        ],
        filteredRequests.map((r) => [
          r.reservationNumber,
          formatEnumLabel(r.status),
          formatEnumLabel(r.agencyPaymentStatus),
          r.customerName,
          r.customerEmail,
          r.vehicleName,
          r.licensePlate ?? '',
          r.agencyPaymentAgencyName ?? 'Agency Counter',
          formatCsvAmount(r.totalAmount),
          formatCsvAmount(r.depositAmount),
          formatCsvAmount(r.totalDue),
          formatCsvDateTime(r.agencyPaymentRequestedAt ?? r.createdAt),
          formatCsvDateTime(r.paymentDeadlineAt),
        ]),
      );
      if (ok) {
        toast.success(`Exported ${filteredRequests.length} agency request(s).`, 'Export Complete');
      } else {
        toast.info('No matching agency requests to export.', 'Nothing to Export');
      }
      return;
    }

    if (activeTab === 'transactions') {
      const ok = downloadCsv(
        `luxecars-finance-transactions-${today}.csv`,
        [
          'Reference',
          'Reservation #',
          'Reservation Status',
          'Type',
          'Integrity Status',
          'Method',
          'Amount (EUR)',
          'Rental (EUR)',
          'Deposit (EUR)',
          'Customer',
          'Email',
          'Vehicle',
          'Plate',
          'Paid At',
          'Recorded By',
          'Notes',
        ],
        filteredTransactions.map((tx) => [
          tx.reference ?? tx.id,
          tx.reservationNumber,
          formatEnumLabel(tx.reservationStatus),
          formatEnumLabel(tx.type),
          formatEnumLabel(tx.integrityStatus),
          formatEnumLabel(tx.method),
          formatCsvAmount(tx.amount),
          formatCsvAmount(tx.rentalAmount),
          formatCsvAmount(tx.depositAmount),
          tx.customerName,
          tx.customerEmail,
          tx.vehicleName,
          tx.licensePlate ?? '',
          formatCsvDateTime(tx.paidAt),
          tx.recordedByName ?? '',
          tx.notes ?? '',
        ]),
      );
      if (ok) {
        toast.success(`Exported ${filteredTransactions.length} transaction(s).`, 'Export Complete');
      } else {
        toast.info('No matching transactions to export.', 'Nothing to Export');
      }
      return;
    }

    if (activeTab === 'documents') {
      const ok = downloadCsv(
        `luxecars-finance-documents-${today}.csv`,
        [
          'Document #',
          'Type',
          'Reservation #',
          'Customer',
          'Vehicle',
          'Plate',
          'Currency',
          'Amount',
          'Issued At',
        ],
        filteredDocuments.map((d) => [
          d.documentNumber,
          formatEnumLabel(d.documentType),
          d.reservationNumber,
          d.customerName,
          d.vehicleName ?? '',
          d.licensePlate ?? '',
          d.currency || 'EUR',
          formatCsvAmount(d.amount),
          formatCsvDateTime(d.issuedAt),
        ]),
      );
      if (ok) {
        toast.success(`Exported ${filteredDocuments.length} document(s).`, 'Export Complete');
      } else {
        toast.info('No matching documents to export.', 'Nothing to Export');
      }
      return;
    }

    const ok = downloadCsv(
      `luxecars-finance-history-${today}.csv`,
      [
        'Timestamp',
        'Badge',
        'Title',
        'Reservation #',
        'Customer',
        'Vehicle',
        'Plate',
        'Reference',
        'Amount (EUR)',
        'Actor',
        'Notes',
      ],
      filteredHistory.map((ev) => [
        formatCsvDateTime(ev.timestamp),
        formatEnumLabel(ev.badge),
        ev.title,
        ev.reservationNumber,
        ev.customerName,
        ev.vehicleName ?? '',
        ev.licensePlate ?? '',
        ev.reference,
        formatCsvAmount(ev.amount),
        ev.actor,
        ev.notes,
      ]),
    );
    if (ok) {
      toast.success(`Exported ${filteredHistory.length} history event(s).`, 'Export Complete');
    } else {
      toast.info('No matching history events to export.', 'Nothing to Export');
    }
  }

  const stats = overview?.stats;
  const pendingCount = stats?.pendingRequestsCount ?? 0;
  const heldDeposits = overview?.heldDeposits ?? [];
  const rejectedTxCount =
    overview?.transactions?.filter((t) => t.integrityStatus === 'FAILED_REJECTED').length || 0;

  return (
    <main className={styles.page}>
      <SearchParamsSync onQueryChange={setUrlQuery} />
      {/* ========================================================
          1. HEADER & INTRO
          ======================================================== */}
      <header className={styles.hero}>
        <div>
          <h1 className={styles.title}>
            Payments
          </h1>
        </div>
        <div className={styles.heroActions}>
          <button
            type="button"
            className={styles.heroActionBtn}
            onClick={handleExportCsv}
            disabled={loading || !overview}
            title="Export CSV"
          >
            <Download size={14} />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            className={styles.heroActionBtn}
            onClick={() => void loadOverview()}
            disabled={loading || refreshing}
            title="Refresh financial ledger"
          >
            <RotateCw size={14} className={refreshing ? 'animate-spin' : ''} />
            <span>{refreshing ? 'Syncing…' : 'Refresh'}</span>
          </button>
        </div>
      </header>

      {/* ========================================================
          NOTIFICATIONS / ALERTS
          ======================================================== */}
      {deepLinkNotice && (
        <div className="luxDeepLinkBanner" role="status">
          <span>{deepLinkNotice}</span>
          <div className="luxDeepLinkBannerActions">
            {deepLinkResAltId && (
              <Link
                href={adminReservationUrl({ reservationId: deepLinkResAltId, tab: 'finance' })}
                className="luxDeepLinkResetBtn"
              >
                Open Reservation Financial Dossier →
              </Link>
            )}
            <button
              type="button"
              className="luxDeepLinkResetBtn"
              onClick={() => {
                setDeepLinkNotice(null);
                setDeepLinkResAltId(null);
                replaceQueryParams({ reservationId: null, transactionId: null, requestId: null });
              }}
            >
              Show All Records
            </button>
          </div>
        </div>
      )}
      {error && overview && (
        <div className={styles.error} role="alert">
          <span>{error}</span>
          <button type="button" className={styles.alertClose} onClick={() => setError('')} aria-label="Dismiss error">
            <X size={15} />
          </button>
        </div>
      )}

      {success && (
        <div className={styles.success} role="status">
          <span>{success}</span>
          <button type="button" className={styles.alertClose} onClick={() => setSuccess('')} aria-label="Dismiss status message">
            <X size={15} />
          </button>
        </div>
      )}

      {loading && !overview ? (
        <>
          <section className={styles.kpiRibbon} aria-label="Loading financial metrics">
            <AppSkeleton height="92px" />
            <AppSkeleton height="92px" />
            <AppSkeleton height="92px" />
            <AppSkeleton height="92px" />
          </section>
          <section className={styles.panel} aria-label="Loading financial records">
            <AppSkeleton height="36px" width="40%" />
            <AppSkeleton height="240px" />
          </section>
        </>
      ) : error && !overview ? (
        <AppErrorState
          title="Could not load financial ledger"
          message={error}
          onRetry={() => {
            setError('');
            setLoading(true);
            void loadOverview();
          }}
          retrying={loading || refreshing}
        />
      ) : (
        <>
          {/* ========================================================
              2. KPI / METRICS RIBBON
              ======================================================== */}
          <section className={styles.kpiRibbon}>
            <div className={`${styles.kpiCard} ${styles.kpiCardHighlight}`}>
              <span className={styles.kpiLabel}>Total received</span>
              <span className={`${styles.kpiValue} ${styles.kpiValueGold}`}>
                {formatAdminCurrency(stats?.totalVerifiedRevenueEur || 0)}
              </span>
              <span className={styles.kpiSub}>Card and showroom</span>
            </div>

            <div className={styles.kpiCard}>
              <span className={styles.kpiLabel}>Paid online by card</span>
              <span className={styles.kpiValue}>
                {formatAdminCurrency(stats?.verifiedStripeEur || 0)}
              </span>
              <span className={styles.kpiSub}>
                {stats?.verifiedStripeCount || 0} payments
              </span>
            </div>

            <div className={styles.kpiCard}>
              <span className={styles.kpiLabel}>Paid at the showroom</span>
              <span className={styles.kpiValue}>
                {formatAdminCurrency(stats?.verifiedManualEur || 0)}
              </span>
              <span className={styles.kpiSub}>
                {stats?.verifiedManualCount || 0} payments
              </span>
            </div>

          </section>

          {/* ========================================================
              3. TABS NAVIGATION
              ======================================================== */}
          <nav className={styles.tabsNav} aria-label="Finance sections">
            <button
              type="button"
              onClick={() => switchTab('requests')}
              className={`${styles.tabBtn} ${activeTab === 'requests' ? styles.tabBtnActive : ''}`}
            >
              <span>To confirm</span>
              {pendingCount > 0 ? (
                <span className={styles.badgePending}>{pendingCount}</span>
              ) : (
                <span className={styles.badgeCount}>0</span>
              )}
            </button>

            <button
              type="button"
              onClick={() => switchTab('deposits')}
              className={`${styles.tabBtn} ${activeTab === 'deposits' ? styles.tabBtnActive : ''}`}
            >
              <span>Deposits to settle</span>
              <span className={heldDeposits.length > 0 ? styles.badgePending : styles.badgeCount}>
                {heldDeposits.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => switchTab('transactions')}
              className={`${styles.tabBtn} ${activeTab === 'transactions' ? styles.tabBtnActive : ''}`}
            >
              <span>All payments</span>
              <span className={styles.badgeCount}>{overview?.transactions?.length || 0}</span>
            </button>

            <button
              type="button"
              onClick={() => switchTab('documents')}
              className={`${styles.tabBtn} ${activeTab === 'documents' ? styles.tabBtnActive : ''}`}
            >
              <span>Receipts &amp; Invoices</span>
              <span className={styles.badgeCount}>{overview?.documents?.length || 0}</span>
            </button>

            <button
              type="button"
              onClick={() => switchTab('history')}
              className={`${styles.tabBtn} ${activeTab === 'history' ? styles.tabBtnActive : ''}`}
            >
              <span>Activity log</span>
              <span className={styles.badgeCount}>{overview?.history?.length || 0}</span>
            </button>
          </nav>

      {activeTab === 'deposits' && (
        <HeldDeposits deposits={heldDeposits} onSettled={loadOverview} />
      )}

      {/* ========================================================
          SECTION A: PAYMENT REQUESTS
          ======================================================== */}
      {activeTab === 'requests' && (
        <section className={styles.panel}>
          <div className={styles.panelHeader}>
            <div className={styles.panelTitleGroup}>
              <h2 className={styles.panelTitle}>Showroom payments</h2>
            </div>

            <div className={styles.filterBar}>
              <div className={styles.filterRowPrimary}>
                <div className={styles.searchBox}>
                  <Search size={14} className={styles.searchIcon} aria-hidden="true" />
                  <input
                    type="text"
                    placeholder="Search by name, car or number"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setCurrentPage(1);
                    }}
                    className={styles.searchInput}
                  />
                  {search && (
                    <button
                      type="button"
                      className={styles.searchClearBtn}
                      onClick={() => {
                        setSearch('');
                        setCurrentPage(1);
                      }}
                      aria-label="Clear search"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                <div className={styles.dateRangeGroup}>
                  <input
                    type="date"
                    aria-label="Filter from date"
                    value={dateFrom}
                    onChange={(e) => {
                      setDateFrom(e.target.value);
                      setCurrentPage(1);
                    }}
                    className={styles.dateInput}
                  />
                  <span className={styles.dateSep} aria-hidden="true">–</span>
                  <input
                    type="date"
                    aria-label="Filter to date"
                    value={dateTo}
                    onChange={(e) => {
                      setDateTo(e.target.value);
                      setCurrentPage(1);
                    }}
                    className={styles.dateInput}
                  />
                </div>
              </div>

              <div className={styles.pillGroup}>
                <button
                  type="button"
                  onClick={() => {
                    setRequestsFilter('pending');
                    setCurrentPage(1);
                  }}
                  className={`${styles.pillBtn} ${requestsFilter === 'pending' ? styles.pillBtnActive : ''}`}
                >
                  To confirm ({overview?.requests?.filter((r) => r.agencyPaymentStatus === 'agency_payment_requested').length || 0})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRequestsFilter('decided');
                    setCurrentPage(1);
                  }}
                  className={`${styles.pillBtn} ${requestsFilter === 'decided' ? styles.pillBtnActive : ''}`}
                >
                  Already answered ({overview?.requests?.filter((r) => r.agencyPaymentStatus !== 'agency_payment_requested').length || 0})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRequestsFilter('all');
                    setCurrentPage(1);
                  }}
                  className={`${styles.pillBtn} ${requestsFilter === 'all' ? styles.pillBtnActive : ''}`}
                >
                  All ({overview?.requests?.length || 0})
                </button>
              </div>
            </div>
          </div>

          {/* Desktop Table View — 5 Clean Consolidated Columns */}
          <div className={`${styles.desktopTable} ${styles.tableWrapper}`}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th className={styles.thAgencyRes}>Reservation &amp; Date</th>
                  <th className={styles.thAgencyCust}>Customer &amp; Agency</th>
                  <th className={styles.thAgencyVeh}>Vehicle</th>
                  <th className={styles.thAgencyFin}>Amounts &amp; Status</th>
                  <th className={styles.thAgencyAct}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pagedRequests.items.map((req) => {
                  const isPending = req.agencyPaymentStatus === 'agency_payment_requested';
                  const isApproved = req.agencyPaymentStatus === 'approved';
                  const isRejected = req.agencyPaymentStatus === 'rejected';

                  return (
                    <tr key={req.id} data-finance-request-id={req.id}>
                      <td>
                        <Link
                          href={adminReservationUrl({ reservationId: req.id, tab: 'finance' })}
                          className={styles.inlineRefLink}
                          title={`Open ${req.reservationNumber} Financial Dossier`}
                        >
                          {req.reservationNumber}
                        </Link>
                        <div className={styles.secondaryText}>
                          {formatAdminDateTime(req.agencyPaymentRequestedAt || req.createdAt)}
                        </div>
                      </td>
                      <td>
                        <div className={styles.primaryText}>{req.customerName}</div>
                        <div className={styles.secondaryText}>{req.customerEmail}</div>
                        <div className={styles.secondaryText} style={{ marginTop: '2px', opacity: 0.85 }}>
                          📍 {req.agencyPaymentAgencyName || 'Agency Counter'}
                        </div>
                      </td>
                      <td>
                        <VehicleIdentity
                          variant="compact"
                          size="sm"
                          vehicleId={req.vehicleId}
                          brandName={req.brandName}
                          modelName={req.modelName}
                          vehicleName={req.vehicleName}
                          brandLogoUrl={req.brandLogoUrl}
                          imageUrl={req.imageUrl}
                          licensePlate={req.licensePlate}
                        />
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <span className={`${styles.amountStrong} ${styles.kpiValueGold}`}>
                            {formatAdminCurrency(req.totalDue)}
                          </span>
                          {isPending && (
                            <span className={`${styles.badge} ${styles.badgePendingState}`}>
                              Pending
                            </span>
                          )}
                          {isApproved && (
                            <span className={`${styles.badge} ${styles.badgeManual}`}>
                              Approved
                            </span>
                          )}
                          {isRejected && (
                            <span className={`${styles.badge} ${styles.badgeRejected}`}>
                              Rejected
                            </span>
                          )}
                        </div>
                        <div className={styles.secondaryText} style={{ marginTop: '3px' }}>
                          Rental: {formatAdminCurrency(req.totalAmount)} · Dep: {formatAdminCurrency(req.depositAmount)}
                        </div>
                        {req.paymentDeadlineAt && (
                          <div className={styles.secondaryText} style={{ fontSize: '11.5px', color: 'var(--admin-warning-ink)', marginTop: '1px' }}>
                            Deadline: {formatAdminDateTime(req.paymentDeadlineAt)}
                          </div>
                        )}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {isPending ? (
                          <div className={styles.actionGroup}>
                            <button
                              type="button"
                              onClick={() => {
                                setApprovingReal(req);
                                setRealMethod('cash');
                                setRealNotes('');
                              }}
                              disabled={busy}
                              className={styles.btnPrimary}
                              title="Approve with collected counter payment attestation"
                            >
                              Approve Payment
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRejectingRequest(req);
                                setRejectReason('');
                              }}
                              disabled={busy}
                              className={styles.btnDanger}
                              title="Reject request with mandatory reason"
                            >
                              Reject
                            </button>
                          </div>
                        ) : (
                          <div className={styles.secondaryText} style={{ textAlign: 'right' }}>
                            ✓ {req.agencyPaymentDecisionNotes || 'Decision recorded'}
                            {req.decidedByName && ` (${req.decidedByName})`}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}

                {filteredRequests.length === 0 && (
                  <tr>
                    <td colSpan={5}>
                      <div className={styles.emptyState}>
                        <span className={styles.emptyTitle}>No showroom payments to show</span>
                        <span>There are no requests matching the selected filter criteria.</span>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile & Tablet Responsive Cards */}
          <div className={styles.mobileCardView}>
            {pagedRequests.items.map((req) => {
              const isPending = req.agencyPaymentStatus === 'agency_payment_requested';
              const isApproved = req.agencyPaymentStatus === 'approved';
              const isRejected = req.agencyPaymentStatus === 'rejected';

              return (
                <div key={req.id} className={styles.recordCard}>
                  <div className={styles.recordCardHeader}>
                    <div className={styles.recordCardHeaderLeft}>
                      <Link
                        href={adminReservationUrl({ reservationId: req.id, tab: 'finance' })}
                        className={styles.inlineRefLink}
                      >
                        {req.reservationNumber}
                      </Link>
                      <span className={styles.secondaryText}>
                        {formatAdminDateTime(req.agencyPaymentRequestedAt || req.createdAt)}
                      </span>
                    </div>
                    <div>
                      {isPending && <span className={`${styles.badge} ${styles.badgePendingState}`}>Pending</span>}
                      {isApproved && <span className={`${styles.badge} ${styles.badgeManual}`}>Approved</span>}
                      {isRejected && <span className={`${styles.badge} ${styles.badgeRejected}`}>Rejected</span>}
                    </div>
                  </div>

                  <div className={styles.recordCardGrid}>
                    <div className={styles.recordCardItem}>
                      <span className={styles.recordCardItemLabel}>Customer</span>
                      <span className={styles.primaryText}>{req.customerName}</span>
                      <span className={styles.secondaryText}>{req.customerEmail}</span>
                    </div>
                    <div className={styles.recordCardItem}>
                      <span className={styles.recordCardItemLabel}>Vehicle</span>
                      <VehicleIdentity
                        variant="compact"
                        size="sm"
                        vehicleId={req.vehicleId}
                        brandName={req.brandName}
                        modelName={req.modelName}
                        vehicleName={req.vehicleName}
                        brandLogoUrl={req.brandLogoUrl}
                        imageUrl={req.imageUrl}
                        licensePlate={req.licensePlate}
                      />
                    </div>
                    <div className={styles.recordCardItem}>
                      <span className={styles.recordCardItemLabel}>Agency</span>
                      <span>{req.agencyPaymentAgencyName || 'Agency Counter'}</span>
                      {req.paymentDeadlineAt && (
                        <span
                          className={styles.secondaryText}
                          style={{ color: 'var(--admin-warning-ink)', marginTop: '2px' }}
                        >
                          Deadline: {formatAdminDateTime(req.paymentDeadlineAt)}
                        </span>
                      )}
                    </div>
                    <div className={styles.recordCardItem}>
                      <span className={styles.recordCardItemLabel}>Total Due</span>
                      <span className={`${styles.amountStrong} ${styles.kpiValueGold}`}>{formatAdminCurrency(req.totalDue)}</span>
                      <span className={styles.secondaryText}>Rental: {formatAdminCurrency(req.totalAmount)} · Dep: {formatAdminCurrency(req.depositAmount)}</span>
                    </div>
                  </div>

                  <div className={styles.inlineEntityLinks}>
                    {req.vehicleId && (
                      <Link href={adminVehicleUrl(req.vehicleId)} className={styles.inlineEntityLink}>
                        Vehicle Profile ↗
                      </Link>
                    )}
                    {ACTIVE_RENTAL_STATUSES.has(req.status) && (
                      <Link href={adminRentalUrl({ reservationId: req.id })} className={styles.inlineEntityLink}>
                        Active Rental →
                      </Link>
                    )}
                  </div>

                  {isPending && (
                    <div className={styles.recordCardActions}>
                      <button
                        type="button"
                        onClick={() => {
                          setApprovingReal(req);
                          setRealMethod('cash');
                          setRealNotes('');
                        }}
                        disabled={busy}
                        className={styles.btnPrimary}
                      >
                        Approve Payment
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRejectingRequest(req);
                          setRejectReason('');
                        }}
                        disabled={busy}
                        className={styles.btnDanger}
                      >
                        Reject
                      </button>
                    </div>
                  )}
                  {!isPending && (
                    <div className={`${styles.secondaryText} ${styles.noteWrapText}`}>
                      {req.agencyPaymentDecisionNotes || 'Decision recorded'}
                      {req.decidedByName ? ` · By ${req.decidedByName}` : ''}
                      {req.agencyPaymentDecidedAt ? ` · ${formatAdminDateTime(req.agencyPaymentDecidedAt)}` : ''}
                    </div>
                  )}
                </div>
              );
            })}
            {filteredRequests.length === 0 && (
              <div className={styles.emptyState}>
                <span className={styles.emptyTitle}>No showroom payments to show</span>
                <span>There are no requests matching the selected filter criteria.</span>
              </div>
            )}
          </div>

          <AppPagination
            page={pagedRequests.page}
            totalPages={pagedRequests.totalPages}
            totalItems={pagedRequests.totalItems}
            startIndex={pagedRequests.startIndex}
            endIndex={pagedRequests.endIndex}
            itemLabel="requests"
            ariaLabel="Payment requests pagination"
            onPageChange={setCurrentPage}
          />
        </section>
      )}

      {/* ========================================================
          SECTION B: TRANSACTIONS LEDGER
          ======================================================== */}
      {activeTab === 'transactions' && (
        <section className={styles.panel}>
          <div className={styles.panelHeader}>
            <div className={styles.panelTitleGroup}>
              <h2 className={styles.panelTitle}>All payments</h2>
            </div>

            <div className={styles.filterBar}>
              <div className={styles.filterRowPrimary}>
                <div className={styles.searchBox}>
                  <Search size={14} className={styles.searchIcon} aria-hidden="true" />
                  <input
                    type="text"
                    placeholder="Search reference, reservation, customer..."
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setCurrentPage(1);
                    }}
                    className={styles.searchInput}
                  />
                  {search && (
                    <button
                      type="button"
                      className={styles.searchClearBtn}
                      onClick={() => {
                        setSearch('');
                        setCurrentPage(1);
                      }}
                      aria-label="Clear search"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                <div className={styles.selectFilterWrap}>
                  <AdminSelect
                    ariaLabel="Filter by transaction type"
                    triggerSize="toolbar"
                    value={transactionTypeFilter}
                    onChange={(val) => {
                      setTransactionTypeFilter(val);
                      setCurrentPage(1);
                    }}
                    options={TX_TYPE_FILTER_OPTIONS}
                  />
                </div>

                <div className={styles.dateRangeGroup}>
                  <input
                    type="date"
                    aria-label="Filter from date"
                    value={dateFrom}
                    onChange={(e) => {
                      setDateFrom(e.target.value);
                      setCurrentPage(1);
                    }}
                    className={styles.dateInput}
                  />
                  <span className={styles.dateSep} aria-hidden="true">–</span>
                  <input
                    type="date"
                    aria-label="Filter to date"
                    value={dateTo}
                    onChange={(e) => {
                      setDateTo(e.target.value);
                      setCurrentPage(1);
                    }}
                    className={styles.dateInput}
                  />
                </div>
              </div>

              <div className={styles.pillGroup}>
                <button
                  type="button"
                  onClick={() => {
                    setTransactionsFilter('all');
                    setCurrentPage(1);
                  }}
                  className={`${styles.pillBtn} ${transactionsFilter === 'all' ? styles.pillBtnActive : ''}`}
                >
                  All ({overview?.transactions?.length || 0})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTransactionsFilter('stripe');
                    setCurrentPage(1);
                  }}
                  className={`${styles.pillBtn} ${transactionsFilter === 'stripe' ? styles.pillBtnActive : ''}`}
                >
                  Stripe Verified ({overview?.transactions?.filter((t) => t.integrityStatus === 'STRIPE_VERIFIED').length || 0})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTransactionsFilter('manual');
                    setCurrentPage(1);
                  }}
                  className={`${styles.pillBtn} ${transactionsFilter === 'manual' ? styles.pillBtnActive : ''}`}
                >
                  Manual Verified ({overview?.transactions?.filter((t) => t.integrityStatus === 'MANUAL_VERIFIED').length || 0})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTransactionsFilter('rejected');
                    setCurrentPage(1);
                  }}
                  className={`${styles.pillBtn} ${transactionsFilter === 'rejected' ? styles.pillBtnActive : ''}`}
                >
                  Rejected / Excluded ({rejectedTxCount})
                </button>
              </div>
            </div>
          </div>

          {/* Desktop Table View — Recommended 5-Group Consolidated Architecture */}
          <div className={`${styles.desktopTable} ${styles.tableWrapper}`}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th className={styles.thTxRef}>Transaction</th>
                  <th className={styles.thTxResCust}>Customer / Booking</th>
                  <th className={styles.thTxType}>Financial Details</th>
                  <th className={styles.thTxInteg}>Verification</th>
                  <th className={styles.thTxAct}>Action</th>
                </tr>
              </thead>
              <tbody>
                {pagedTransactions.items.map((tx) => {
                  const isExpanded = expandedTxId === tx.id;
                  const typeLabel = tx.type === 'rental_payment'
                    ? 'Rental Fee'
                    : tx.type === 'deposit_payment'
                    ? 'Security Deposit Hold'
                    : tx.type === 'charge_payment'
                    ? 'Additional Charge'
                    : 'Refund';

                  return (
                    <Fragment key={tx.id}>
                      <tr
                        data-finance-tx-id={tx.id}
                        style={{ cursor: 'pointer' }}
                        onClick={() => setExpandedTxId(isExpanded ? null : tx.id)}
                      >
                        {/* 1. Transaction */}
                        <td>
                          <span className={styles.monoRef} title={tx.reference || tx.id}>
                            {tx.reference || '—'}
                          </span>
                          <div className={styles.secondaryText}>{formatAdminDateTime(tx.paidAt)}</div>
                        </td>

                        {/* 2. Customer / Booking */}
                        <td>
                          <div className={styles.primaryText}>{tx.customerName}</div>
                          <Link
                            href={adminReservationUrl({ reservationId: tx.reservationId, tab: 'finance' })}
                            className={styles.inlineRefLink}
                            onClick={(e) => e.stopPropagation()}
                            title={`Open reservation ${tx.reservationNumber}`}
                          >
                            #{tx.reservationNumber}
                          </Link>
                          <div className={styles.secondaryText}>{tx.customerEmail}</div>
                          {(tx.vehicleName || tx.brandName || tx.imageUrl || tx.brandLogoUrl) && (
                            <div style={{ marginTop: '6px' }}>
                              <VehicleIdentity
                                variant="compact"
                                size="sm"
                                vehicleId={tx.vehicleId}
                                brandName={tx.brandName}
                                modelName={tx.modelName}
                                vehicleName={tx.vehicleName}
                                brandLogoUrl={tx.brandLogoUrl}
                                imageUrl={tx.imageUrl}
                                licensePlate={tx.licensePlate}
                              />
                            </div>
                          )}
                        </td>

                        {/* 3. Financial Details */}
                        <td>
                          <div className={styles.txTypeRow}>
                            <span className={styles.primaryText}>{typeLabel}</span>
                            <span className={`${styles.amountStrong} ${tx.integrityStatus !== 'FAILED_REJECTED' ? styles.kpiValueGold : ''}`}>
                              {formatAdminCurrency(tx.amount)}
                            </span>
                          </div>
                          <div className={styles.secondaryText}>
                            Rental: {formatAdminCurrency(tx.rentalAmount)} · Dep: {formatAdminCurrency(tx.depositAmount)}
                          </div>
                        </td>

                        {/* 4. Verification */}
                        <td>
                          {tx.integrityStatus === 'STRIPE_VERIFIED' && (
                            <span className={`${styles.badge} ${styles.badgeStripe}`}>
                              Stripe Verified
                            </span>
                          )}
                          {tx.integrityStatus === 'MANUAL_VERIFIED' && (
                            <span className={`${styles.badge} ${styles.badgeManual}`}>
                              Manual Verified
                            </span>
                          )}
                          {tx.integrityStatus === 'FAILED_REJECTED' && (
                            <span className={`${styles.badge} ${styles.badgeRejected}`}>
                              Rejected / Excluded
                            </span>
                          )}
                          <div className={styles.secondaryText} style={{ marginTop: '2px' }}>
                            Channel: {tx.method.toUpperCase()}
                          </div>
                        </td>

                        {/* 5. Action */}
                        <td style={{ textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => setExpandedTxId(isExpanded ? null : tx.id)}
                            className={styles.inspectBtn}
                            title="Toggle transaction dossier"
                          >
                            View Details {isExpanded ? '▲' : '▾'}
                          </button>
                        </td>
                      </tr>

                      {/* Expandable Transaction Details Panel */}
                      {isExpanded && (
                        <tr className={styles.expandedRow}>
                          <td colSpan={5} className={styles.expandedCell}>
                            <div className={styles.expandedGrid}>
                              <div className={styles.expandedItem}>
                                <span className={styles.expandedLabel}>Full Transaction Reference</span>
                                <span className={styles.monoRefFull}>{tx.reference || tx.id}</span>
                              </div>
                              <div className={styles.expandedItem}>
                                <span className={styles.expandedLabel}>Customer &amp; Booking</span>
                                <span>{tx.customerName} ({tx.customerEmail})</span>
                                {(tx.vehicleName || tx.brandName || tx.imageUrl || tx.brandLogoUrl) && (
                                  <div style={{ marginTop: '4px', marginBottom: '4px' }}>
                                    <VehicleIdentity
                                      variant="compact"
                                      size="sm"
                                      vehicleId={tx.vehicleId}
                                      brandName={tx.brandName}
                                      modelName={tx.modelName}
                                      vehicleName={tx.vehicleName}
                                      brandLogoUrl={tx.brandLogoUrl}
                                      imageUrl={tx.imageUrl}
                                      licensePlate={tx.licensePlate}
                                    />
                                  </div>
                                )}
                                <div className={styles.inlineEntityLinks}>
                                  <Link
                                    href={adminReservationUrl({ reservationId: tx.reservationId, tab: 'finance' })}
                                    className={styles.inlineRefLink}
                                  >
                                    Open Reservation #{tx.reservationNumber} →
                                  </Link>
                                  {tx.vehicleId && (
                                    <Link
                                      href={adminVehicleUrl(tx.vehicleId)}
                                      className={styles.inlineEntityLink}
                                    >
                                      Vehicle ↗
                                    </Link>
                                  )}
                                  {ACTIVE_RENTAL_STATUSES.has(tx.reservationStatus) && (
                                    <Link
                                      href={adminRentalUrl({ reservationId: tx.reservationId })}
                                      className={styles.inlineEntityLink}
                                    >
                                      Rentals →
                                    </Link>
                                  )}
                                  {CLOSED_HISTORY_STATUSES.has(tx.reservationStatus) && (
                                    <Link
                                      href={adminHistoryUrl({ reservationId: tx.reservationId })}
                                      className={styles.inlineEntityLink}
                                    >
                                      History →
                                    </Link>
                                  )}
                                </div>
                              </div>
                              {tx.notes && (
                                <div className={styles.expandedItem}>
                                  <span className={styles.expandedLabel}>Audit Notes</span>
                                  <span>{tx.notes}</span>
                                </div>
                              )}
                              <div className={styles.expandedItem}>
                                <span className={styles.expandedLabel}>Payment Method</span>
                                <span>{tx.method.toUpperCase()}</span>
                                {tx.integrityStatus !== 'FAILED_REJECTED' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleDownloadDocument(
                                        `/api/admin/operations/finance/payments/${tx.id}/receipt`,
                                        `receipt-${tx.reference || tx.id.slice(0, 8)}.pdf`,
                                      )
                                    }
                                    className={styles.tableSecondaryBtn}
                                    style={{ alignSelf: 'flex-start', marginTop: '6px' }}
                                  >
                                    Download PDF Receipt ↓
                                  </button>
                                )}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}

                {filteredTransactions.length === 0 && (
                  <tr>
                    <td colSpan={5}>
                      <div className={styles.emptyState}>
                        <span className={styles.emptyTitle}>No transactions found</span>
                        <span>There are no ledger entries matching your query.</span>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile & Tablet Responsive Cards */}
          <div className={styles.mobileCardView}>
            {pagedTransactions.items.map((tx) => {
              const typeLabel = tx.type === 'rental_payment'
                ? 'Rental Fee'
                : tx.type === 'deposit_payment'
                ? 'Security Deposit Hold'
                : tx.type === 'charge_payment'
                ? 'Additional Charge'
                : 'Refund';

              return (
                <div key={tx.id} className={styles.recordCard}>
                  <div className={styles.recordCardHeader}>
                    <div className={styles.recordCardHeaderLeft}>
                      <span className={styles.primaryText}>{typeLabel}</span>
                      <span className={styles.secondaryText}>{formatAdminDateTime(tx.paidAt)}</span>
                    </div>
                    <div>
                      {tx.integrityStatus === 'STRIPE_VERIFIED' && (
                        <span className={`${styles.badge} ${styles.badgeStripe}`}>Stripe</span>
                      )}
                      {tx.integrityStatus === 'MANUAL_VERIFIED' && (
                        <span className={`${styles.badge} ${styles.badgeManual}`}>Manual</span>
                      )}
                      {tx.integrityStatus === 'FAILED_REJECTED' && (
                        <span className={`${styles.badge} ${styles.badgeRejected}`}>Rejected</span>
                      )}
                    </div>
                  </div>

                  <div className={styles.recordCardGrid}>
                    <div className={styles.recordCardItem}>
                      <span className={styles.recordCardItemLabel}>Reference</span>
                      <span className={styles.monoRefFull}>{tx.reference || tx.id}</span>
                    </div>
                    <div className={styles.recordCardItem}>
                      <span className={styles.recordCardItemLabel}>Reservation &amp; Customer</span>
                      <Link
                        href={adminReservationUrl({ reservationId: tx.reservationId, tab: 'finance' })}
                        className={styles.inlineRefLink}
                      >
                        #{tx.reservationNumber}
                      </Link>
                      <span>{tx.customerName}</span>
                      {(tx.vehicleName || tx.brandName || tx.imageUrl || tx.brandLogoUrl) && (
                        <div style={{ marginTop: '6px' }}>
                          <VehicleIdentity
                            variant="compact"
                            size="sm"
                            vehicleId={tx.vehicleId}
                            brandName={tx.brandName}
                            modelName={tx.modelName}
                            vehicleName={tx.vehicleName}
                            brandLogoUrl={tx.brandLogoUrl}
                            imageUrl={tx.imageUrl}
                            licensePlate={tx.licensePlate}
                          />
                        </div>
                      )}
                    </div>
                    <div className={styles.recordCardItem}>
                      <span className={styles.recordCardItemLabel}>Payment Method</span>
                      <span>{tx.method.toUpperCase()}</span>
                      {tx.notes && (
                        <span className={`${styles.secondaryText} ${styles.noteWrapText}`}>
                          {tx.notes}
                        </span>
                      )}
                    </div>
                    <div className={styles.recordCardItem}>
                      <span className={styles.recordCardItemLabel}>Amount</span>
                      <span className={`${styles.amountStrong} ${styles.kpiValueGold}`}>{formatAdminCurrency(tx.amount)}</span>
                      <span className={styles.secondaryText}>Rental: {formatAdminCurrency(tx.rentalAmount)} · Dep: {formatAdminCurrency(tx.depositAmount)}</span>
                    </div>
                  </div>

                  <div className={styles.inlineEntityLinks}>
                    {tx.vehicleId && (
                      <Link href={adminVehicleUrl(tx.vehicleId)} className={styles.inlineEntityLink}>
                        Vehicle Profile ↗
                      </Link>
                    )}
                    {ACTIVE_RENTAL_STATUSES.has(tx.reservationStatus) && (
                      <Link href={adminRentalUrl({ reservationId: tx.reservationId })} className={styles.inlineEntityLink}>
                        Active Rental →
                      </Link>
                    )}
                    {CLOSED_HISTORY_STATUSES.has(tx.reservationStatus) && (
                      <Link href={adminHistoryUrl({ reservationId: tx.reservationId })} className={styles.inlineEntityLink}>
                        History →
                      </Link>
                    )}
                  </div>

                  {tx.integrityStatus !== 'FAILED_REJECTED' && (
                    <div className={styles.recordCardActions}>
                      <button
                        type="button"
                        onClick={() =>
                          handleDownloadDocument(
                            `/api/admin/operations/finance/payments/${tx.id}/receipt`,
                            `receipt-${tx.reference || tx.id.slice(0, 8)}.pdf`,
                          )
                        }
                        className={styles.tableSecondaryBtn}
                      >
                        Download PDF Receipt ↓
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
            {filteredTransactions.length === 0 && (
              <div className={styles.emptyState}>
                <span className={styles.emptyTitle}>No transactions found</span>
                <span>There are no ledger entries matching your query.</span>
              </div>
            )}
          </div>

          <AppPagination
            page={pagedTransactions.page}
            totalPages={pagedTransactions.totalPages}
            totalItems={pagedTransactions.totalItems}
            startIndex={pagedTransactions.startIndex}
            endIndex={pagedTransactions.endIndex}
            itemLabel="transactions"
            ariaLabel="Ledger transactions pagination"
            onPageChange={setCurrentPage}
          />
        </section>
      )}

      {/* ========================================================
          SECTION C: RECEIPTS & INVOICES
          ======================================================== */}
      {activeTab === 'documents' && (
        <section className={styles.panel}>
          <div className={styles.panelHeader}>
            <div className={styles.panelTitleGroup}>
              <h2 className={styles.panelTitle}>Receipts &amp; Invoices</h2>
            </div>

            <div className={styles.filterBar}>
              <div className={styles.filterRowPrimary}>
                <div className={styles.searchBox}>
                  <Search size={14} className={styles.searchIcon} aria-hidden="true" />
                  <input
                    type="text"
                    placeholder="Search document number, reservation..."
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setCurrentPage(1);
                    }}
                    className={styles.searchInput}
                  />
                  {search && (
                    <button
                      type="button"
                      className={styles.searchClearBtn}
                      onClick={() => {
                        setSearch('');
                        setCurrentPage(1);
                      }}
                      aria-label="Clear search"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                <div className={styles.dateRangeGroup}>
                  <input
                    type="date"
                    aria-label="Filter from date"
                    value={dateFrom}
                    onChange={(e) => {
                      setDateFrom(e.target.value);
                      setCurrentPage(1);
                    }}
                    className={styles.dateInput}
                  />
                  <span className={styles.dateSep} aria-hidden="true">–</span>
                  <input
                    type="date"
                    aria-label="Filter to date"
                    value={dateTo}
                    onChange={(e) => {
                      setDateTo(e.target.value);
                      setCurrentPage(1);
                    }}
                    className={styles.dateInput}
                  />
                </div>
              </div>

              <div className={styles.pillGroup}>
                <button
                  type="button"
                  onClick={() => {
                    setDocumentsFilter('all');
                    setCurrentPage(1);
                  }}
                  className={`${styles.pillBtn} ${documentsFilter === 'all' ? styles.pillBtnActive : ''}`}
                >
                  All Documents ({overview?.documents?.length || 0})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDocumentsFilter('receipt');
                    setCurrentPage(1);
                  }}
                  className={`${styles.pillBtn} ${documentsFilter === 'receipt' ? styles.pillBtnActive : ''}`}
                >
                  Receipts ({overview?.documents?.filter((d) => d.documentType === 'receipt').length || 0})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDocumentsFilter('invoice');
                    setCurrentPage(1);
                  }}
                  className={`${styles.pillBtn} ${documentsFilter === 'invoice' ? styles.pillBtnActive : ''}`}
                >
                  Invoices ({overview?.documents?.filter((d) => d.documentType === 'invoice').length || 0})
                </button>
              </div>
            </div>
          </div>

          {/* Desktop Table View */}
          <div className={`${styles.desktopTable} ${styles.tableWrapper}`}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th className={styles.thDocNum}>Document &amp; Type</th>
                  <th className={styles.thDocResCust}>Reservation &amp; Customer</th>
                  <th className={styles.thDocDate}>Issue Date</th>
                  <th className={styles.thDocAmt}>Amount</th>
                  <th className={styles.thDocAct}>Download</th>
                </tr>
              </thead>
              <tbody>
                {pagedDocuments.items.map((doc) => {
                  return (
                    <tr key={`${doc.documentType}-${doc.id}`}>
                      <td>
                        <span className={styles.monoRef} title={doc.documentNumber}>{doc.documentNumber}</span>
                        <div className={styles.primaryText}>
                          {doc.documentType === 'receipt' ? 'Payment Receipt' : 'Fiscal Invoice'}
                        </div>
                      </td>
                      <td>
                        <Link
                          href={adminReservationUrl({ focus: doc.reservationNumber, tab: 'finance' })}
                          className={styles.inlineRefLink}
                          title={`Open reservation ${doc.reservationNumber}`}
                        >
                          {doc.reservationNumber}
                        </Link>
                        <div className={styles.secondaryText}>{doc.customerName}</div>
                        {(doc.vehicleName || doc.brandName || doc.imageUrl || doc.brandLogoUrl) && (
                          <div style={{ marginTop: '6px' }}>
                            <VehicleIdentity
                              variant="compact"
                              size="sm"
                              vehicleId={doc.vehicleId}
                              brandName={doc.brandName}
                              modelName={doc.modelName}
                              vehicleName={doc.vehicleName}
                              brandLogoUrl={doc.brandLogoUrl}
                              imageUrl={doc.imageUrl}
                              licensePlate={doc.licensePlate}
                            />
                          </div>
                        )}
                      </td>
                      <td>
                        <span>{formatAdminDateTime(doc.issuedAt)}</span>
                      </td>
                      <td>
                        <span className={styles.amountStrong}>{formatAdminCurrency(doc.amount)}</span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          onClick={() =>
                            handleDownloadDocument(
                              doc.downloadUrl,
                              `${doc.documentType}-${doc.documentNumber}.pdf`,
                            )
                          }
                          className={styles.tableSecondaryBtn}
                        >
                          Download PDF ↓
                        </button>
                      </td>
                    </tr>
                  );
                })}

                {filteredDocuments.length === 0 && (
                  <tr>
                    <td colSpan={5}>
                      <div className={styles.emptyState}>
                        <span className={styles.emptyTitle}>No documents found</span>
                        <span>There are no documents matching your query.</span>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile & Tablet Responsive Cards */}
          <div className={styles.mobileCardView}>
            {pagedDocuments.items.map((doc) => {
              return (
                <div key={`${doc.documentType}-${doc.id}`} className={styles.recordCard}>
                  <div className={styles.recordCardHeader}>
                    <div className={styles.recordCardHeaderLeft}>
                      <span className={styles.primaryText}>
                        {doc.documentType === 'receipt' ? 'Payment Receipt' : 'Fiscal Invoice'}
                      </span>
                      <span className={styles.monoRef}>{doc.documentNumber}</span>
                    </div>
                    <div>
                      <span className={`${styles.amountStrong} ${styles.kpiValueGold}`}>{formatAdminCurrency(doc.amount)}</span>
                    </div>
                  </div>

                  <div className={styles.recordCardGrid}>
                    <div className={styles.recordCardItem}>
                      <span className={styles.recordCardItemLabel}>Reservation</span>
                      <Link
                        href={adminReservationUrl({ focus: doc.reservationNumber, tab: 'finance' })}
                        className={styles.inlineRefLink}
                      >
                        {doc.reservationNumber}
                      </Link>
                    </div>
                    <div className={styles.recordCardItem}>
                      <span className={styles.recordCardItemLabel}>Customer</span>
                      <span>{doc.customerName}</span>
                      {(doc.vehicleName || doc.brandName || doc.imageUrl || doc.brandLogoUrl) && (
                        <div style={{ marginTop: '6px' }}>
                          <VehicleIdentity
                            variant="compact"
                            size="sm"
                            vehicleId={doc.vehicleId}
                            brandName={doc.brandName}
                            modelName={doc.modelName}
                            vehicleName={doc.vehicleName}
                            brandLogoUrl={doc.brandLogoUrl}
                            imageUrl={doc.imageUrl}
                            licensePlate={doc.licensePlate}
                          />
                        </div>
                      )}
                    </div>
                    <div className={styles.recordCardItem}>
                      <span className={styles.recordCardItemLabel}>Issue Date</span>
                      <span>{formatAdminDateTime(doc.issuedAt)}</span>
                    </div>
                  </div>

                  <div className={styles.recordCardActions}>
                    <button
                      type="button"
                      onClick={() =>
                        handleDownloadDocument(
                          doc.downloadUrl,
                          `${doc.documentType}-${doc.documentNumber}.pdf`,
                        )
                      }
                      className={styles.tableSecondaryBtn}
                    >
                      Download PDF ↓
                    </button>
                  </div>
                </div>
              );
            })}
            {filteredDocuments.length === 0 && (
              <div className={styles.emptyState}>
                <span className={styles.emptyTitle}>No documents found</span>
                <span>There are no documents matching your query.</span>
              </div>
            )}
          </div>

          <AppPagination
            page={pagedDocuments.page}
            totalPages={pagedDocuments.totalPages}
            totalItems={pagedDocuments.totalItems}
            startIndex={pagedDocuments.startIndex}
            endIndex={pagedDocuments.endIndex}
            itemLabel="documents"
            ariaLabel="Receipts and invoices pagination"
            onPageChange={setCurrentPage}
          />
        </section>
      )}

      {/* ========================================================
          SECTION D: PAYMENT HISTORY & AUDIT TRAIL
          ======================================================== */}
      {activeTab === 'history' && (
        <section className={styles.panel}>
          <div className={styles.panelHeader}>
            <div className={styles.panelTitleGroup}>
              <h2 className={styles.panelTitle}>Activity log</h2>
            </div>

            <div className={styles.filterBar}>
              <div className={styles.filterRowPrimary}>
                <div className={styles.searchBox}>
                  <Search size={14} className={styles.searchIcon} aria-hidden="true" />
                  <input
                    type="text"
                    placeholder="Filter payment events..."
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setCurrentPage(1);
                    }}
                    className={styles.searchInput}
                  />
                  {search && (
                    <button
                      type="button"
                      className={styles.searchClearBtn}
                      onClick={() => {
                        setSearch('');
                        setCurrentPage(1);
                      }}
                      aria-label="Clear search"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                <div className={styles.dateRangeGroup}>
                  <input
                    type="date"
                    aria-label="Filter from date"
                    value={dateFrom}
                    onChange={(e) => {
                      setDateFrom(e.target.value);
                      setCurrentPage(1);
                    }}
                    className={styles.dateInput}
                  />
                  <span className={styles.dateSep} aria-hidden="true">–</span>
                  <input
                    type="date"
                    aria-label="Filter to date"
                    value={dateTo}
                    onChange={(e) => {
                      setDateTo(e.target.value);
                      setCurrentPage(1);
                    }}
                    className={styles.dateInput}
                  />
                </div>
              </div>

              <div className={styles.pillGroup}>
                <button
                  type="button"
                  onClick={() => {
                    setHistoryFilter('all');
                    setCurrentPage(1);
                  }}
                  className={`${styles.pillBtn} ${historyFilter === 'all' ? styles.pillBtnActive : ''}`}
                >
                  All ({overview?.history?.length || 0})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHistoryFilter('STRIPE');
                    setCurrentPage(1);
                  }}
                  className={`${styles.pillBtn} ${historyFilter === 'STRIPE' ? styles.pillBtnActive : ''}`}
                >
                  Stripe
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHistoryFilter('MANUAL');
                    setCurrentPage(1);
                  }}
                  className={`${styles.pillBtn} ${historyFilter === 'MANUAL' ? styles.pillBtnActive : ''}`}
                >
                  Manual
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHistoryFilter('PENDING');
                    setCurrentPage(1);
                  }}
                  className={`${styles.pillBtn} ${historyFilter === 'PENDING' ? styles.pillBtnActive : ''}`}
                >
                  Pending
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHistoryFilter('REJECTED');
                    setCurrentPage(1);
                  }}
                  className={`${styles.pillBtn} ${historyFilter === 'REJECTED' ? styles.pillBtnActive : ''}`}
                >
                  Rejected
                </button>
              </div>
            </div>
          </div>

          <div className={styles.historyList}>
            {pagedHistory.items.map((ev) => {
              let badgeClass = styles.badgeStripe;
              if (ev.badge === 'MANUAL') badgeClass = styles.badgeManual;
              if (ev.badge === 'PENDING') badgeClass = styles.badgePendingState;
              if (ev.badge === 'REJECTED') badgeClass = styles.badgeRejected;

              return (
                <div key={ev.id} className={styles.historyItem}>
                  <div className={styles.historyBadgeCell}>
                    <span className={`${styles.badge} ${badgeClass}`}>{ev.badge}</span>
                  </div>

                  <div className={styles.historyContent}>
                    <div className={styles.historyHeader}>
                      <div className={styles.historyTitle}>{ev.title}</div>
                    </div>
                    {(ev.vehicleName || ev.brandName || ev.imageUrl || ev.brandLogoUrl) && (
                      <div>
                        <VehicleIdentity
                          variant="compact"
                          size="sm"
                          vehicleId={ev.vehicleId}
                          brandName={ev.brandName}
                          modelName={ev.modelName}
                          vehicleName={ev.vehicleName}
                          brandLogoUrl={ev.brandLogoUrl}
                          imageUrl={ev.imageUrl}
                          licensePlate={ev.licensePlate}
                        />
                      </div>
                    )}
                    <div className={styles.historyMeta}>
                      <Link
                        href={adminReservationUrl({ focus: ev.reservationNumber, tab: 'finance' })}
                        className={styles.inlineRefLink}
                      >
                        {ev.reservationNumber}
                      </Link>
                      <span className={styles.historyMetaItem}>{ev.customerName}</span>
                      {ev.reference && (
                        <span className={styles.historyMetaRef} title={ev.reference}>
                          {ev.reference}
                        </span>
                      )}
                      <span className={styles.historyAmount}>{formatAdminCurrency(ev.amount)}</span>
                    </div>
                    {ev.notes && <div className={styles.historyNote}>{ev.notes}</div>}
                  </div>

                  <div className={styles.historyAside}>
                    <div className={styles.historyTime}>{formatAdminDateTime(ev.timestamp)}</div>
                    <div className={styles.historyActor}>By: {ev.actor}</div>
                  </div>
                </div>
              );
            })}

            {filteredHistory.length === 0 && (
              <div className={styles.emptyState}>
                <span className={styles.emptyTitle}>No history events found</span>
                <span>No audit events match your search.</span>
              </div>
            )}
          </div>

          <AppPagination
            page={pagedHistory.page}
            totalPages={pagedHistory.totalPages}
            totalItems={pagedHistory.totalItems}
            startIndex={pagedHistory.startIndex}
            endIndex={pagedHistory.endIndex}
            itemLabel="history events"
            ariaLabel="Payment history pagination"
            onPageChange={setCurrentPage}
          />
        </section>
      )}
        </>
      )}

      <AppModal
        open={Boolean(approvingReal)}
        onClose={() => setApprovingReal(null)}
        size="md"
        accent="gold"
        eyebrow="Counter Payment Attestation"
        title="Approve counter payment"
        description={
          approvingReal
            ? `Attestation of physical funds collected at agency counter for ${approvingReal.reservationNumber}.`
            : undefined
        }
        dismissDisabled={busy}
        footer={
          <>
            <AppButton
              variant="secondary"
              disabled={busy}
              onClick={() => setApprovingReal(null)}
            >
              Cancel
            </AppButton>
            <AppButton
              type="submit"
              form="approve-real-payment-form"
              variant="primary"
              isLoading={busy}
              loadingLabel="Recording payment…"
            >
              Confirm counter payment
            </AppButton>
          </>
        }
      >
        {approvingReal && (
          <form
            id="approve-real-payment-form"
            onSubmit={submitApproveReal}
            style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
          >
            <div className={styles.infoBox}>
              <div className={styles.infoRow}>
                <span className={styles.infoLabel}>Customer:</span>
                <span className={styles.infoVal}>{approvingReal.customerName}</span>
              </div>
              <div className={styles.infoRow} style={{ alignItems: 'center' }}>
                <span className={styles.infoLabel}>Vehicle:</span>
                <div className={styles.infoVal}>
                  <VehicleIdentity
                    variant="compact"
                    size="sm"
                    vehicleId={approvingReal.vehicleId}
                    brandName={approvingReal.brandName}
                    modelName={approvingReal.modelName}
                    vehicleName={approvingReal.vehicleName}
                    brandLogoUrl={approvingReal.brandLogoUrl}
                    imageUrl={approvingReal.imageUrl}
                    licensePlate={approvingReal.licensePlate}
                  />
                </div>
              </div>
              <div className={styles.infoRow}>
                <span className={styles.infoLabel}>Rental Fee:</span>
                <span className={styles.infoVal}>{formatAdminCurrency(approvingReal.totalAmount)}</span>
              </div>
              <div className={styles.infoRow}>
                <span className={styles.infoLabel}>Security Deposit:</span>
                <span className={styles.infoVal}>{formatAdminCurrency(approvingReal.depositAmount)}</span>
              </div>
              <div className={styles.infoRow} style={{ borderTop: '1px solid var(--line-soft)', paddingTop: 6 }}>
                <span className={styles.infoLabel}>Total Collected:</span>
                <span className={`${styles.infoVal} ${styles.kpiValueGold}`}>{formatAdminCurrency(approvingReal.totalDue)}</span>
              </div>
            </div>

            <AppField label="Payment collection method" htmlFor="attestedMethod" required>
              <AdminSelect
                id="attestedMethod"
                ariaLabel="Payment Collection Method"
                value={realMethod}
                onChange={(val) => setRealMethod(val as 'cash' | 'card' | 'bank_transfer')}
                options={ATTESTED_METHOD_OPTIONS}
              />
            </AppField>

            <AppField label="Attestation notes & counter reference" htmlFor="attestedNotes">
              <textarea
                id="attestedNotes"
                placeholder="Enter cashier receipt #, POS terminal code, or audit notes..."
                value={realNotes}
                onChange={(e) => setRealNotes(e.target.value)}
                className={styles.formTextarea}
              />
            </AppField>
          </form>
        )}
      </AppModal>

      <AppModal
        open={Boolean(rejectingRequest)}
        onClose={() => setRejectingRequest(null)}
        size="md"
        accent="danger"
        eyebrow="Payment Review"
        title="Reject agency payment request"
        description={
          rejectingRequest
            ? `Provide a clear reason for declining counter settlement on reservation ${rejectingRequest.reservationNumber}.`
            : undefined
        }
        dismissDisabled={busy}
        footer={
          <>
            <AppButton
              variant="secondary"
              disabled={busy}
              onClick={() => setRejectingRequest(null)}
            >
              Cancel
            </AppButton>
            <AppButton
              type="submit"
              form="reject-agency-payment-form"
              variant="destructive"
              isLoading={busy}
              loadingLabel="Declining request…"
            >
              Reject payment request
            </AppButton>
          </>
        }
      >
        {rejectingRequest && (
          <form
            id="reject-agency-payment-form"
            onSubmit={submitReject}
            style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
          >
            <div className={styles.infoBox}>
              <div className={styles.infoRow}>
                <span className={styles.infoLabel}>Customer:</span>
                <span className={styles.infoVal}>{rejectingRequest.customerName}</span>
              </div>
              <div className={styles.infoRow}>
                <span className={styles.infoLabel}>Amount Due:</span>
                <span className={styles.infoVal}>{formatAdminCurrency(rejectingRequest.totalDue)}</span>
              </div>
            </div>

            <AppField
              label="Rejection reason (notified to customer)"
              htmlFor="rejectReason"
              required
            >
              <textarea
                id="rejectReason"
                placeholder="e.g. Please complete settlement online using a verified payment card..."
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                className={styles.formTextarea}
                required
              />
            </AppField>
          </form>
        )}
      </AppModal>
    </main>
  );
}
