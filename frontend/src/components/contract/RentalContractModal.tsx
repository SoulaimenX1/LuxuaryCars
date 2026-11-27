'use client';

import {
  Download,
  Calendar,
  ShieldCheck,
  Printer,
  CheckCircle,
} from 'lucide-react';
import { AppButton, AppModal } from '@/components/ui';
import { VehicleBrandLogo } from '@/components/vehicles/VehicleBrandLogo';
import { VehicleThumbnail } from '@/components/vehicles/VehicleThumbnail';
import styles from './contract-modal.module.css';
import { Price } from '@/components/currency-provider';

export interface RentalContractData {
  contractNumber: string;
  reservationNumber: string;
  rentalId?: string;
  vehicleName: string;
  brandId?: string | null;
  brandName?: string;
  modelName?: string;
  brandLogoUrl?: string | null;
  licensePlate?: string;
  imageUrl?: string | null;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  pickupAt: string;
  returnAt: string;
  pickupLocation?: string | null;
  dropoffLocation?: string | null;
  rentalDays: number;
  dailyPrice: string;
  totalAmount: string;
  depositAmount: string;
  paymentStatus?: string;
  invoiceNumber?: string | null;
}

interface RentalContractModalProps {
  isOpen: boolean;
  onClose: () => void;
  contract: RentalContractData | null;
}

function formatDate(val: string | null | undefined): string {
  if (!val) return '—';
  const d = new Date(val);
  return Number.isNaN(d.getTime())
    ? val
    : d.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
}

function formatDateTime(val: string | null | undefined): string {
  if (!val) return '—';
  const d = new Date(val);
  return Number.isNaN(d.getTime())
    ? val
    : d.toLocaleString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
}

export default function RentalContractModal({
  isOpen,
  onClose,
  contract,
}: RentalContractModalProps) {
  if (!isOpen || !contract) return null;

  const pdfUrl = contract.rentalId
    ? `/api/finance/me/${encodeURIComponent(contract.rentalId)}/documents/contract`
    : null;

  return (
    <AppModal
      open={isOpen && Boolean(contract)}
      onClose={onClose}
      size="lg"
      printable
      eyebrow="Official Rental Contract"
      title={`Agreement ${contract.contractNumber}`}
      description={`Official rental dossier for reservation ${contract.reservationNumber}`}
      footer={
        <>
          <AppButton variant="outline" onClick={() => window.print()}>
            <Printer size={15} aria-hidden="true" />
            <span>Print agreement</span>
          </AppButton>
          {pdfUrl && (
            <a
              href={pdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.pdfDownloadBtn}
              title="Download Official A4 PDF Agreement"
            >
              <Download size={14} aria-hidden="true" />
              <span>Download PDF</span>
            </a>
          )}
          <AppButton variant="primary" onClick={onClose}>
            Close
          </AppButton>
        </>
      }
    >
        {/* Clean Modern Paper Agreement Sheet */}
        <div className={styles.docBody}>
          {/* Editorial White Header with Brushed-Gold LUXUAR Emblem */}
          <div className={styles.docHeaderBand}>
            <div className={styles.brandLockup}>
              <svg
                className={styles.brandDiamond}
                viewBox="0 0 28 28"
                width="28"
                height="28"
                fill="none"
                aria-hidden="true"
              >
                <polygon
                  points="14,2 26,14 14,26 2,14"
                  stroke="#A98646"
                  strokeWidth="1.6"
                />
                <polygon
                  points="14,8 20,14 14,20 8,14"
                  stroke="#B79558"
                  strokeWidth="1.2"
                />
                <line x1="14" y1="2" x2="14" y2="26" stroke="#B79558" strokeWidth="1.2" />
                <line x1="2" y1="14" x2="26" y2="14" stroke="#B79558" strokeWidth="1.2" />
              </svg>
              <div>
                <span className={styles.brandWordmark}>L U X U A R</span>
                <span className={styles.brandTagline}>PREMIUM CAR RENTAL</span>
              </div>
            </div>

            <div className={styles.docTitleBlock}>
              <span className={styles.docKicker}>VEHICLE CUSTODY &amp; HIRE CONTRACT</span>
              <h2 id="contract-modal-title" className={styles.docTitle}>
                OFFICIAL RENTAL AGREEMENT
              </h2>
              <p className={styles.docSubtitle}>
                Budapest Flagship Showroom
              </p>
            </div>
          </div>

          {/* Reference & Status Strip */}
          <div className={styles.refStrip}>
            <div className={styles.refPair}>
              <span className={styles.refLabel}>CONTRACT</span>
              <span className={styles.refValue}>{contract.contractNumber}</span>
            </div>
            <div className={styles.refPair}>
              <span className={styles.refLabel}>DOSSIER REF</span>
              <span className={styles.refValue}>{contract.reservationNumber}</span>
            </div>
            <span className={styles.statusPill}>
              <span className={styles.statusDot} aria-hidden="true" />
              {contract.paymentStatus || 'ACTIVE & IN CUSTODY'}
            </span>
          </div>

          {/* Open White Vehicle Showcase Card (Zero Black Box) */}
          <div className={styles.vehicleShowcase}>
            <div className={styles.vehicleImageFrame}>
              <VehicleThumbnail
                imageUrl={contract.imageUrl}
                brandName={contract.brandName}
                modelName={contract.modelName ?? contract.vehicleName}
                variant="card"
                fillContainer
                priority
              />
            </div>

            <div className={styles.vehicleMeta}>
              <div className={styles.vehicleMetaTop}>
                <p className={styles.vehicleBrand}>
                  <VehicleBrandLogo
                    brandName={contract.brandName}
                    brandLogoUrl={contract.brandLogoUrl}
                    size={16}
                  />
                  <span>{(contract.brandName || 'LUXUAR FLEET').toUpperCase()}</span>
                </p>
                {contract.licensePlate && (
                  <span className={styles.platePill}>PLATE: {contract.licensePlate}</span>
                )}
              </div>

              <h3 className={styles.vehicleName}>
                {(contract.vehicleName || contract.modelName || 'Luxury Fleet Asset').toUpperCase()}
              </h3>

              <div className={styles.vehicleDatesRow}>
                <div>
                  <span className={styles.miniLabel}>PICKUP</span>
                  <span className={styles.miniValue}>{formatDateTime(contract.pickupAt)}</span>
                  <span className={styles.miniSub}>{contract.pickupLocation || 'Budapest Flagship Showroom'}</span>
                </div>
                <div>
                  <span className={styles.miniLabel}>RETURN</span>
                  <span className={styles.miniValue}>{formatDateTime(contract.returnAt)}</span>
                  <span className={styles.miniSub}>{contract.dropoffLocation || 'Budapest Flagship Showroom'}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Hirer & Logistics Cards */}
          <div className={styles.dossierGrid}>
            <div className={styles.dossierBox}>
              <div className={styles.boxHeader}>
                <Calendar size={14} style={{ color: '#9A7432' }} />
                <h4 className={styles.boxTitle}>01 · Registered Hirer &amp; Operators</h4>
              </div>

              <dl className={styles.dataList}>
                <dt className={styles.dataLabel}>Primary Hirer</dt>
                <dd className={styles.dataValue}>{contract.customerName || 'Valued Private Client'}</dd>

                {contract.customerEmail && (
                  <>
                    <dt className={styles.dataLabel}>Email</dt>
                    <dd className={styles.dataValue}>{contract.customerEmail}</dd>
                  </>
                )}

                {contract.customerPhone && (
                  <>
                    <dt className={styles.dataLabel}>Telephone</dt>
                    <dd className={styles.dataValue}>{contract.customerPhone}</dd>
                  </>
                )}

                <dt className={styles.dataLabel}>Credentials</dt>
                <dd className={styles.dataValue}>
                  <span className={styles.statusVerified}>
                    <CheckCircle size={12} aria-hidden="true" />
                    Licence Verified on File (EU/Int&apos;l)
                  </span>
                </dd>
              </dl>
            </div>

            <div className={styles.dossierBox}>
              <div className={styles.boxHeader}>
                <ShieldCheck size={14} style={{ color: '#9A7432' }} />
                <h4 className={styles.boxTitle}>02 · Financial &amp; Custody Summary</h4>
              </div>

              <dl className={styles.dataList}>
                <dt className={styles.dataLabel}>Hire Duration</dt>
                <dd className={styles.dataValue}>
                  {contract.rentalDays} {contract.rentalDays === 1 ? 'Day' : 'Days'}
                </dd>

                <dt className={styles.dataLabel}>Daily Rate</dt>
                <dd className={styles.dataValue}>
                  <Price value={contract.dailyPrice} /> / day
                </dd>

                <dt className={styles.dataLabel}>Total Hire</dt>
                <dd className={`${styles.dataValue} ${styles.dataHighlight}`}>
                  <Price value={contract.totalAmount} />
                </dd>

                <dt className={styles.dataLabel}>Security Deposit</dt>
                <dd className={styles.dataValue}>
                  <Price value={contract.depositAmount} /> (Refundable Hold)
                </dd>

                {contract.invoiceNumber && (
                  <>
                    <dt className={styles.dataLabel}>Invoice Ref</dt>
                    <dd className={styles.dataValue}>{contract.invoiceNumber}</dd>
                  </>
                )}
              </dl>
            </div>
          </div>

          {/* Concise Terms & Covenants */}
          <div className={styles.termsSection}>
            <h4 className={styles.termsTitle}>03 · Key Rental Covenants</h4>
            <ol className={styles.termsList}>
              <li>
                <strong>VEHICLE CUSTODY:</strong> Delivered in pristine condition; handover telemetry sets the return benchmark.
              </li>
              <li>
                <strong>AUTHORIZED OPERATION:</strong> Public road operation by verified drivers on file only; track use is prohibited.
              </li>
              <li>
                <strong>FUEL &amp; RETURN POLICY:</strong> Return with equivalent fuel/charge recorded at collection by the agreed time.
              </li>
              <li>
                <strong>SECURITY DEPOSIT ESCROW:</strong> Held separately from rental revenue and released after clean return inspection.
              </li>
              <li>
                <strong>TRAFFIC &amp; FINES:</strong> Registered hirer assumes full responsibility for fines, tolls, and infractions during hire.
              </li>
            </ol>
          </div>

          {/* Signatures & Showroom Seal */}
          <div className={styles.signatureSection}>
            <div className={styles.signatureBox}>
              <h5 className={styles.signTitle}>Authorized Hirer / Client</h5>
              <strong className={styles.signEntity}>{contract.customerName}</strong>
              <span className={styles.signBadge}>Electronically Signed</span>
              <div className={styles.signLine}>
                <span>Client Signature &amp; Date: {formatDate(contract.pickupAt)}</span>
              </div>
            </div>

            <div className={styles.signatureBox}>
              <h5 className={styles.signTitle}>Showroom Handover Desk</h5>
              <strong className={styles.signEntity}>Showroom Concierge Agent</strong>
              <span className={styles.signBadge}>Handover Approved</span>
              <div className={styles.signLine}>
                <span>Agent Signature &amp; Showroom Validation</span>
              </div>
            </div>

            <div className={styles.validationSeal}>
              <span className={styles.sealTop}>SHOWROOM</span>
              <strong className={styles.sealMid}>VALIDATION</strong>
              <span className={styles.sealSub}>HANDOVER DESK</span>
            </div>
          </div>

          {/* Editorial Footer */}
          <div className={styles.docFooter}>
            LUXUAR · PREMIUM CAR RENTAL · Andrassy ut 12, 1061 Budapest · luxurycarsrentcars@gmail.com
          </div>
        </div>
    </AppModal>
  );
}
