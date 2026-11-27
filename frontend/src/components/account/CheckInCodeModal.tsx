'use client';

import { Key, Clock, MapPin, CheckCircle } from 'lucide-react';
import { AppButton, AppModal } from '@/components/ui';
import styles from './check-in-code-modal.module.css';

interface CheckInCodeModalProps {
  isOpen: boolean;
  onClose: () => void;
  reservationNumber: string;
  vehicleName: string;
  code: string;
  expiresAt: string;
  agencyName: string;
}

export default function CheckInCodeModal({
  isOpen,
  onClose,
  reservationNumber,
  vehicleName,
  code,
  expiresAt,
  agencyName,
}: CheckInCodeModalProps) {
  return (
    <AppModal
      open={isOpen}
      onClose={onClose}
      size="sm"
      eyebrow="Showroom Express Check-In"
      title="Vehicle collection pass"
      description={`Present this one-time handover PIN to your concierge upon arrival to collect your ${vehicleName}.`}
      footer={
        <AppButton variant="primary" fullWidth onClick={onClose}>
          Close pass
        </AppButton>
      }
    >
      <div className={styles.codeCard}>
        <span className={styles.codeLabel}>ONE-TIME HANDOVER PIN</span>
        <div className={styles.codeDigits}>
          {code.split('').map((char, i) => (
            <span key={i} className={styles.digitBox}>
              {char}
            </span>
          ))}
        </div>
        <span className={styles.codeRef}>Booking Ref: {reservationNumber}</span>
      </div>

      <div className={styles.metaGrid}>
        <div className={styles.metaItem}>
          <MapPin size={14} className={styles.metaIcon} aria-hidden="true" />
          <div>
            <span className={styles.metaLabel}>Showroom</span>
            <strong className={styles.metaValue}>
              {agencyName || 'Budapest Luxury Showroom'}
            </strong>
          </div>
        </div>

        <div className={styles.metaItem}>
          <Clock size={14} className={styles.metaIcon} aria-hidden="true" />
          <div>
            <span className={styles.metaLabel}>Valid Until</span>
            <strong className={styles.metaValue}>
              {expiresAt
                ? new Date(expiresAt).toLocaleTimeString('en-GB', {
                    hour: '2-digit',
                    minute: '2-digit',
                    day: '2-digit',
                    month: 'short',
                  })
                : 'Collection window'}
            </strong>
          </div>
        </div>
      </div>

      <div className={styles.footerNote} style={{ marginTop: 14 }}>
        <CheckCircle size={14} style={{ color: 'var(--success-text)', flexShrink: 0 }} aria-hidden="true" />
        <span>
          Your security deposit hold and driving licence have been verified. An agent will conduct the departure inspection with you.
        </span>
      </div>

      <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: 'var(--muted-text)' }}>
        <Key size={13} aria-hidden="true" />
        <span>Single-use concierge handover verification</span>
      </div>
    </AppModal>
  );
}
