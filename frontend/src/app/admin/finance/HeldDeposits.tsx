'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';

import { AdminSelect, type AdminSelectOption } from '@/components/admin-controls';
import { useAdminStepUp } from '@/components/admin/AdminStepUpProvider';
import { useToast } from '@/components/toast';
import { AppAlert, AppButton, AppField, AppModal } from '@/components/ui';
import { formatAdminCurrency, formatAdminDateTime } from '@/lib/admin-utils';
import { adminReservationUrl } from '@/lib/deep-links';
import { readApiErrorMessage } from '@/lib/error-messages';

import styles from './finance.module.css';

export interface HeldDeposit {
  reservationId: string;
  reservationNumber: string;
  reservationStatus: string;
  amount: string;
  endedAt: string;
  customerName: string;
  customerEmail: string;
  vehicleName: string;
  paidOnline: boolean;
}

type Choice = 'refund' | 'part' | 'keep';

const CHOICES: Array<{ value: Choice; label: string }> = [
  { value: 'refund', label: 'Give it all back' },
  { value: 'part', label: 'Keep a part' },
  { value: 'keep', label: 'Keep it all' },
];

const METHOD_OPTIONS: AdminSelectOption[] = [
  { value: 'cash', label: 'Cash' },
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'card', label: 'Card terminal' },
];

const ENDED_LABEL: Record<string, string> = {
  no_show: 'Customer did not come',
  completed: 'Rental finished',
  cancelled: 'Cancelled',
  cancelled_unpaid: 'Cancelled',
};

/** Deposits still held although the rental is over, and the form to settle them. */
export default function HeldDeposits({
  deposits,
  onSettled,
}: {
  deposits: HeldDeposit[];
  onSettled: () => Promise<void>;
}) {
  const toast = useToast();
  const { ensureVerified } = useAdminStepUp();
  const [selected, setSelected] = useState<HeldDeposit | null>(null);
  const [choice, setChoice] = useState<Choice>('refund');
  const [keepAmount, setKeepAmount] = useState('');
  const [reason, setReason] = useState('');
  const [method, setMethod] = useState('cash');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);

  const total = selected ? Number(selected.amount) : 0;
  const retained =
    choice === 'refund' ? 0 : choice === 'keep' ? total : Number(keepAmount.replace(',', '.'));
  const validPart = Number.isFinite(retained) && retained > 0 && retained < total;
  const refund = choice === 'part' && !validPart ? null : total - retained;

  function open(deposit: HeldDeposit) {
    setSelected(deposit);
    setChoice('refund');
    setKeepAmount('');
    setReason('');
    setMethod('cash');
    setProblem('');
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!selected || busy) return;
    if (choice === 'part' && !validPart) {
      setProblem(`Enter an amount between 0 and ${formatAdminCurrency(total)}.`);
      return;
    }
    if (choice !== 'refund' && !reason.trim()) {
      setProblem('Explain why you are keeping this money. The customer will see it.');
      return;
    }
    setProblem('');
    if (!(await ensureVerified({ actionLabel: `Settle the deposit of ${selected.reservationNumber}` }))) {
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(
        `/api/admin/operations/finance/reservations/${encodeURIComponent(selected.reservationId)}/deposit/settle`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            retainedAmount: Math.round(retained * 100) / 100,
            ...(choice !== 'refund' ? { reason: reason.trim() } : {}),
            ...(choice !== 'keep' && !selected.paidOnline ? { method } : {}),
          }),
        },
      );
      if (!response.ok) {
        throw new Error(await readApiErrorMessage(response, 'The deposit could not be settled.'));
      }
      toast.success(
        `Deposit of ${selected.reservationNumber} settled. The customer has been told.`,
        'Deposit settled',
      );
      setSelected(null);
      await onSettled();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'The deposit could not be settled.');
    } finally {
      setBusy(false);
    }
  }

  const settleButton = (deposit: HeldDeposit) => (
    <button type="button" className={styles.btnPrimary} onClick={() => open(deposit)}>
      Settle deposit
    </button>
  );

  return (
    <section className={styles.panel}>
      <div className={styles.panelHeader}>
        <div className={styles.panelTitleGroup}>
          <h2 className={styles.panelTitle}>Deposits to settle</h2>
          <span className={styles.secondaryText}>
            These rentals are over, but the deposit is still with you.
          </span>
        </div>
      </div>

      {deposits.length === 0 ? (
        <div className={styles.emptyState}>
          <span className={styles.emptyTitle}>All deposits are settled</span>
          <span>Deposits of cars on the road are settled on the Returns page.</span>
        </div>
      ) : (
        <>
          <div className={`${styles.desktopTable} ${styles.tableWrapper}`}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Reservation</th>
                  <th>Customer</th>
                  <th>What happened</th>
                  <th>Deposit</th>
                  <th style={{ textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {deposits.map((deposit) => (
                  <tr key={deposit.reservationId}>
                    <td>
                      <Link
                        href={adminReservationUrl({ reservationId: deposit.reservationId, tab: 'finance' })}
                        className={styles.inlineRefLink}
                      >
                        {deposit.reservationNumber}
                      </Link>
                      <div className={styles.secondaryText}>{deposit.vehicleName}</div>
                    </td>
                    <td>
                      <div className={styles.primaryText}>{deposit.customerName}</div>
                      <div className={styles.secondaryText}>{deposit.customerEmail}</div>
                    </td>
                    <td>
                      <div className={styles.primaryText}>
                        {ENDED_LABEL[deposit.reservationStatus] ?? 'Finished'}
                      </div>
                      <div className={styles.secondaryText}>{formatAdminDateTime(deposit.endedAt)}</div>
                    </td>
                    <td>
                      <span className={styles.amountStrong}>{formatAdminCurrency(deposit.amount)}</span>
                    </td>
                    <td style={{ textAlign: 'right' }}>{settleButton(deposit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className={styles.mobileCardView}>
            {deposits.map((deposit) => (
              <div key={deposit.reservationId} className={styles.recordCard}>
                <div className={styles.recordCardHeader}>
                  <div className={styles.recordCardHeaderLeft}>
                    <Link
                      href={adminReservationUrl({ reservationId: deposit.reservationId, tab: 'finance' })}
                      className={styles.inlineRefLink}
                    >
                      {deposit.reservationNumber}
                    </Link>
                    <span className={styles.secondaryText}>
                      {ENDED_LABEL[deposit.reservationStatus] ?? 'Finished'}
                    </span>
                  </div>
                  <span className={styles.amountStrong}>{formatAdminCurrency(deposit.amount)}</span>
                </div>
                <div>
                  <div className={styles.primaryText}>{deposit.customerName}</div>
                  <div className={styles.secondaryText}>{deposit.vehicleName}</div>
                </div>
                {settleButton(deposit)}
              </div>
            ))}
          </div>
        </>
      )}

      <AppModal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        size="md"
        title="Settle the deposit"
        description={
          selected
            ? `${selected.customerName} · ${selected.vehicleName} · ${selected.reservationNumber}`
            : undefined
        }
        dismissDisabled={busy}
        footer={
          <>
            <AppButton variant="secondary" disabled={busy} onClick={() => setSelected(null)}>
              Cancel
            </AppButton>
            <AppButton
              type="submit"
              form="settle-deposit-form"
              variant="primary"
              isLoading={busy}
              loadingLabel="Saving…"
            >
              {refund === null
                ? 'Confirm'
                : refund > 0
                  ? `Give back ${formatAdminCurrency(refund)}`
                  : `Keep ${formatAdminCurrency(total)}`}
            </AppButton>
          </>
        }
      >
        {selected && (
          <form
            id="settle-deposit-form"
            onSubmit={submit}
            style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
          >
            <div className={styles.pillGroup} role="group" aria-label="What to do with the deposit">
              {CHOICES.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={choice === option.value}
                  className={`${styles.pillBtn} ${choice === option.value ? styles.pillBtnActive : ''}`}
                  onClick={() => {
                    setChoice(option.value);
                    setProblem('');
                  }}
                >
                  {option.label}
                </button>
              ))}
            </div>

            {choice === 'part' && (
              <AppField label="Amount you keep (EUR)" htmlFor="deposit-keep" required>
                <input
                  id="deposit-keep"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  value={keepAmount}
                  onChange={(event) => { setKeepAmount(event.target.value); setProblem(''); }}
                  className={styles.formTextarea}
                  style={{ minHeight: 44, resize: 'none' }}
                />
              </AppField>
            )}

            {choice !== 'refund' && (
              <AppField
                label="Why are you keeping it?"
                htmlFor="deposit-reason"
                hint="The customer will see this reason."
                required
              >
                <textarea
                  id="deposit-reason"
                  maxLength={500}
                  value={reason}
                  onChange={(event) => { setReason(event.target.value); setProblem(''); }}
                  className={styles.formTextarea}
                />
              </AppField>
            )}

            {choice !== 'keep' && !selected.paidOnline && (
              <AppField
                label="How do you give the money back?"
                htmlFor="deposit-method"
                hint="It was paid at the showroom: hand it over or send it yourself."
              >
                <AdminSelect
                  id="deposit-method"
                  ariaLabel="How do you give the money back?"
                  value={method}
                  onChange={setMethod}
                  options={METHOD_OPTIONS}
                />
              </AppField>
            )}

            <div className={styles.infoBox}>
              <div className={styles.infoRow}>
                <span className={styles.infoLabel}>Deposit</span>
                <span className={styles.infoVal}>{formatAdminCurrency(total)}</span>
              </div>
              <div className={styles.infoRow}>
                <span className={styles.infoLabel}>You keep</span>
                <span className={styles.infoVal}>
                  {refund === null ? '—' : formatAdminCurrency(retained)}
                </span>
              </div>
              <div className={styles.infoRow}>
                <span className={styles.infoLabel}>Customer gets back</span>
                <span className={`${styles.infoVal} ${styles.kpiValueGold}`}>
                  {refund === null ? '—' : formatAdminCurrency(refund)}
                </span>
              </div>
            </div>

            {problem ? (
              <AppAlert tone="error" title="Please check">
                {problem}
              </AppAlert>
            ) : (
              <span className={styles.secondaryText}>
                {selected.paidOnline && refund !== null && refund > 0
                  ? 'The money goes back to the card used online. This cannot be undone.'
                  : 'This cannot be undone.'}
              </span>
            )}
          </form>
        )}
      </AppModal>
    </section>
  );
}
