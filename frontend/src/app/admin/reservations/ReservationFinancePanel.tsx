'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useConfirm } from '@/components/confirm-dialog';
import { useToast } from '@/components/toast';
import { downloadBlobFile, formatAdminCurrency, formatAdminDate, formatAdminDateTime } from '@/lib/admin-utils';
import { adminFinanceUrl, adminRentalUrl, adminVehicleUrl } from '@/lib/deep-links';
import { readApiErrorMessage } from '@/lib/error-messages';
import { AdminSelect } from '@/components/admin-controls';
import VehicleIdentity from '@/components/vehicles/VehicleIdentity';
import styles from './reservation-finance.module.css';

interface Payment {
  id: string;
  type: string;
  method: string;
  amount: string;
  currency: string;
  paidAt: string;
  reference: string | null;
}

interface FinanceSummary {
  reservation: {
    id: string;
    reservationNumber: string;
    status: string;
    customerName: string;
    vehicleId?: string;
    vehicleName: string;
    vehiclePhoto?: string | null;
    brandName?: string | null;
    modelName?: string | null;
    brandLogoUrl?: string | null;
    licensePlate?: string | null;
    vehicleYear?: number | null;
    pickupAt: string;
    returnAt: string;
    totalAmount: string;
    depositAmount: string;
  };
  rental: {
    id: string;
    status: string;
    contractNumber: string;
  } | null;
  payments: Payment[];
  charges: { id: string; type: string; description: string; amount: string }[];
  deposit: {
    status: string;
    requiredAmount: string;
    receivedAmount: string;
    outstandingAmount: string;
    releasedAmount: string;
    refundedAmount: string;
    retainedAmount: string;
    retentionReason: string | null;
  };
  invoices: { id: string; invoiceNumber: string; totalAmount: string }[];
  amountPaidEur: string;
  outstandingEur: string;
  paymentStatus: string;
}

interface Props {
  reservationId: string;
  reservationStatus: string;
  onMutated?: () => void;
  refreshTrigger?: number;
}

const FINANCE_PANEL_ERROR = 'Unable to process the financial update. Please try again.';
const endpoint = (path: string) => `/api/admin/operations/${path}`;

export function ReservationFinancePanel({
  reservationId,
  reservationStatus,
  onMutated,
  refreshTrigger = 0,
}: Props) {
  const confirm = useConfirm();
  const toast = useToast();
  const [summary, setSummary] = useState<FinanceSummary | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('bank_transfer');
  const [paymentReference, setPaymentReference] = useState('');
  const [depositAmount, setDepositAmount] = useState('');
  const [depositMethod, setDepositMethod] = useState('bank_transfer');
  const [depositReference, setDepositReference] = useState('');
  const [paymentType, setPaymentType] =
    useState<'rental_payment' | 'refund'>('rental_payment');

  async function load() {
    const response = await fetch(
      endpoint(`finance/reservations/${reservationId}`),
      { cache: 'no-store' },
    );
    if (!response.ok) throw new Error(await readApiErrorMessage(response, FINANCE_PANEL_ERROR));
    setSummary(await response.json() as FinanceSummary);
  }

  useEffect(() => {
    let active = true;
    void fetch(endpoint(`finance/reservations/${reservationId}`), {
      cache: 'no-store',
    }).then(async response => {
      if (!response.ok) throw new Error(await readApiErrorMessage(response, FINANCE_PANEL_ERROR));
      return response.json() as Promise<FinanceSummary>;
    }).then(data => {
      if (active) setSummary(data);
    }).catch(caught => {
      if (active) {
        setError(caught instanceof Error
          ? caught.message
          : 'Unable to load financial dossier.');
      }
    });
    return () => { active = false; };
  }, [reservationId, refreshTrigger]);

  async function handleDownload(path: string, fallbackName: string, key: string) {
    setDownloadingKey(key);
    try {
      const result = await downloadBlobFile(endpoint(path), fallbackName);
      if (!result.ok) {
        toast.error(result.message, result.title || 'Download Error');
      }
    } finally {
      setDownloadingKey(null);
    }
  }

  async function record(
    suffix: string,
    body: Record<string, string | number>,
    confirmation: string,
    resetTarget: 'payment' | 'deposit',
  ) {
    if (busy || !(await confirm({
      title: 'Record verified funds',
      message: `${confirmation} No gateway charge will be initiated.`,
      confirmLabel: 'Record verified entry',
    }))) return;

    setBusy(true);
    setError('');
    try {
      const response = await fetch(
        endpoint(`finance/reservations/${reservationId}/${suffix}`),
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
      );
      if (!response.ok) throw new Error(await readApiErrorMessage(response, FINANCE_PANEL_ERROR));
      await load();
      if (resetTarget === 'payment') {
        setAmount('');
        setPaymentReference('');
      } else {
        setDepositAmount('');
        setDepositReference('');
      }
      onMutated?.();
      toast.success('Verified financial entry recorded.', 'Finance');
    } catch (caught) {
      const message = caught instanceof Error
        ? caught.message
        : 'Unable to record financial entry.';
      setError(message);
      toast.error(message, 'Finance');
    } finally {
      setBusy(false);
    }
  }

  function submitPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!summary) return;
    const transactionType = canCollect ? paymentType : 'refund';
    void record(
      'payments',
      {
        type: transactionType,
        method: paymentMethod,
        amount: Number(amount),
        reference: paymentReference,
      },
      `${transactionType === 'refund' ? 'Record an externally verified refund' : 'Record a verified rental payment'} of ${amount} EUR against ${summary.reservation.reservationNumber}?`,
      'payment',
    );
  }

  function submitDeposit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!summary) return;
    void record(
      'deposit/receipt',
      {
        method: depositMethod,
        amount: Number(depositAmount),
        reference: depositReference,
      },
      `Record ${depositAmount} EUR as an externally received security deposit for ${summary.reservation.reservationNumber}?`,
      'deposit',
    );
  }

  if (error && !summary) {
    return <p className={styles.error} role="alert">{error}</p>;
  }
  if (!summary) return <p className={styles.loading}>Loading financial dossier…</p>;

  const canCollect = ['confirmed', 'converted', 'active_rental'].includes(reservationStatus) &&
    summary.rental?.status !== 'closed' &&
    Number(summary.outstandingEur) > 0;
  const canRefund = Number(summary.amountPaidEur) > 0;
  const canReceiveDeposit = ['confirmed', 'converted', 'active_rental'].includes(reservationStatus) &&
    summary.rental?.status !== 'closed' &&
    Number(summary.deposit.outstandingAmount) > 0;
  const displayedPaymentType = canCollect ? paymentType : 'refund';

  return (
    <section className={styles.panel} aria-label="Reservation financial dossier">
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>FINANCIAL DOSSIER</p>
          <h3>{summary.reservation.reservationNumber}</h3>
        </div>
        <span className={styles.status}>{summary.paymentStatus.replaceAll('_', ' ')}</span>
      </header>

      {error && <p className={styles.error} role="alert">{error}</p>}

      <div style={{ marginBottom: 14 }}>
        <VehicleIdentity
          vehicleId={summary.reservation.vehicleId}
          brandName={summary.reservation.brandName}
          modelName={summary.reservation.modelName}
          vehicleName={summary.reservation.vehicleName}
          brandLogoUrl={summary.reservation.brandLogoUrl}
          imageUrl={summary.reservation.vehiclePhoto}
          licensePlate={summary.reservation.licensePlate}
          year={summary.reservation.vehicleYear}
          variant="compact"
          size="md"
        />
      </div>

      <div className={styles.details}>
        <div><span>Customer</span><strong>{summary.reservation.customerName}</strong></div>
        <div><span>Vehicle</span><strong>{summary.reservation.vehicleName}</strong></div>
        <div><span>Rental dates</span><strong>{formatAdminDate(summary.reservation.pickupAt)} – {formatAdminDate(summary.reservation.returnAt)}</strong></div>
        <div><span>Agreed rental price</span><strong>{formatAdminCurrency(summary.reservation.totalAmount)}</strong></div>
        <div><span>Amount paid</span><strong>{formatAdminCurrency(summary.amountPaidEur)}</strong></div>
        <div><span>Outstanding balance</span><strong>{formatAdminCurrency(summary.outstandingEur)}</strong></div>
        <div><span>Required deposit</span><strong>{formatAdminCurrency(summary.deposit.requiredAmount)}</strong></div>
        <div><span>Deposit received / outstanding</span><strong>{formatAdminCurrency(summary.deposit.receivedAmount)} / {formatAdminCurrency(summary.deposit.outstandingAmount)}</strong></div>
        <div><span>Deposit status</span><strong>{summary.deposit.status.replaceAll('_', ' ')}</strong></div>
        <div><span>Deposit refunded / retained</span><strong>{formatAdminCurrency(summary.deposit.refundedAmount)} / {formatAdminCurrency(summary.deposit.retainedAmount)}</strong></div>
        {summary.rental && <div><span>Rental contract</span><strong>{summary.rental.contractNumber} ({summary.rental.status})</strong></div>}
      </div>

      {summary.deposit.retentionReason && (
        <p className={styles.note}>Deposit retention reason: {summary.deposit.retentionReason}</p>
      )}

      {(canCollect || canRefund || canReceiveDeposit) && (
        <div className={styles.forms}>
          {(canCollect || canRefund) && (
            <form onSubmit={submitPayment}>
              <h4>{displayedPaymentType === 'refund' ? 'Record verified refund' : 'Record verified rental payment'}</h4>
              {(canCollect && canRefund) && (
                <div className={styles.selectField}>
                  <span>Transaction type</span>
                  <AdminSelect
                    id={`finance-tx-type-${reservationId}`}
                    triggerSize="field"
                    ariaLabel="Transaction type"
                    value={paymentType}
                    onChange={(nextValue) => {
                      setPaymentType(nextValue as 'rental_payment' | 'refund');
                      setAmount('');
                    }}
                    options={[
                      { value: 'rental_payment', label: 'Rental payment' },
                      { value: 'refund', label: 'Refund' },
                    ]}
                  />
                </div>
              )}
              <label>Amount (EUR)
                <input required type="number" min="0.01"
                max={displayedPaymentType === 'refund'
                    ? summary.amountPaidEur
                    : summary.outstandingEur}
                  step="0.01" value={amount} onChange={event => setAmount(event.target.value)} />
              </label>
              <div className={styles.selectField}>
                <span>Method</span>
                <AdminSelect
                  id={`finance-payment-method-${reservationId}`}
                  triggerSize="field"
                  ariaLabel="Payment method"
                  value={paymentMethod}
                  onChange={setPaymentMethod}
                  options={[
                    { value: 'bank_transfer', label: 'Bank transfer' },
                    { value: 'cash', label: 'Cash' },
                    { value: 'card', label: 'Externally verified card payment' },
                  ]}
                />
              </div>
              <label>External reference
                <input required maxLength={100} value={paymentReference} onChange={event => setPaymentReference(event.target.value)} />
              </label>
              <button type="submit" disabled={busy}>{displayedPaymentType === 'refund' ? 'Record refund' : 'Record payment'}</button>
            </form>
          )}
          {canReceiveDeposit && (
            <form onSubmit={submitDeposit}>
              <h4>Record deposit receipt</h4>
              <label>Amount received (EUR)
                <input required type="number" min="0.01" max={summary.deposit.outstandingAmount} step="0.01" value={depositAmount} onChange={event => setDepositAmount(event.target.value)} />
              </label>
              <div className={styles.selectField}>
                <span>Method</span>
                <AdminSelect
                  id={`finance-deposit-method-${reservationId}`}
                  triggerSize="field"
                  ariaLabel="Deposit method"
                  value={depositMethod}
                  onChange={setDepositMethod}
                  options={[
                    { value: 'bank_transfer', label: 'Bank transfer' },
                    { value: 'cash', label: 'Cash' },
                    { value: 'card', label: 'Externally verified card payment' },
                  ]}
                />
              </div>
              <label>External reference
                <input required maxLength={100} value={depositReference} onChange={event => setDepositReference(event.target.value)} />
              </label>
              <button type="submit" disabled={busy}>Record deposit</button>
            </form>
          )}
        </div>
      )}

      <div className={styles.history}>
        <h4>Transaction history</h4>
        {summary.payments.length === 0
          ? <p>No financial transactions recorded.</p>
          : summary.payments.map(payment => (
            <article key={payment.id}>
              <div>
                <strong>{payment.type.replaceAll('_', ' ')}</strong>
                <span>{formatAdminDateTime(payment.paidAt)} · {payment.method} · Ref. {payment.reference || '—'}</span>
              </div>
              <strong>{formatAdminCurrency(payment.amount)}</strong>
              <button
                type="button"
                className={styles.docActionBtn}
                disabled={downloadingKey === `receipt-${payment.id}`}
                onClick={() =>
                  void handleDownload(
                    `finance/payments/${payment.id}/receipt`,
                    `receipt-${payment.reference || payment.id.slice(0, 8)}.pdf`,
                    `receipt-${payment.id}`,
                  )
                }
              >
                {downloadingKey === `receipt-${payment.id}` ? 'Downloading…' : 'Receipt ↓'}
              </button>
            </article>
          ))}
      </div>

      {(summary.invoices.length > 0 || summary.rental || summary.reservation.vehicleId) && (
        <div className={styles.documents}>
          <h4>Documents &amp; Cross-Desk Links</h4>
          {summary.rental && (
            <button
              type="button"
              className={styles.docActionBtn}
              disabled={downloadingKey === 'contract'}
              onClick={() =>
                void handleDownload(
                  `finance/${summary.rental!.id}/documents/contract`,
                  `contract-${summary.rental!.contractNumber}.pdf`,
                  'contract',
                )
              }
            >
              {downloadingKey === 'contract' ? 'Downloading…' : 'Rental Contract PDF ↓'}
            </button>
          )}
          {summary.invoices.map(invoice => summary.rental && (
            <button
              key={invoice.id}
              type="button"
              className={styles.docActionBtn}
              disabled={downloadingKey === `invoice-${invoice.id}`}
              onClick={() =>
                void handleDownload(
                  `finance/${summary.rental!.id}/documents/invoice`,
                  `invoice-${invoice.invoiceNumber}.pdf`,
                  `invoice-${invoice.id}`,
                )
              }
            >
              {downloadingKey === `invoice-${invoice.id}`
                ? 'Downloading…'
                : `Invoice ${invoice.invoiceNumber} · ${formatAdminCurrency(invoice.totalAmount)} ↓`}
            </button>
          ))}
          <Link href={adminFinanceUrl({ reservationId })} className={styles.docActionBtn}>
            Finance Ledger →
          </Link>
          {summary.rental && (
            <Link href={adminRentalUrl({ reservationId })} className={styles.docActionBtn}>
              Rentals Desk →
            </Link>
          )}
          {summary.reservation.vehicleId && (
            <Link
              href={adminVehicleUrl(summary.reservation.vehicleId)}
              className={styles.docActionBtn}
            >
              Vehicle Profile ↗
            </Link>
          )}
        </div>
      )}
    </section>
  );
}
