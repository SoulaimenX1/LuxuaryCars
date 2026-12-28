'use client';

import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Sparkles,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useToast } from '@/components/toast';
import { useAdminStepUp } from '@/components/admin/AdminStepUpProvider';
import { formatAdminCurrency, formatAdminNumber, formatEnumLabel, formatSignedCurrency } from '@/lib/admin-utils';
import { readApiError } from '@/lib/error-messages';
import { VehicleBrandLogo } from '@/components/vehicles/VehicleBrandLogo';
import { VehicleThumbnail } from '@/components/vehicles/VehicleThumbnail';
import { normalizeMediaUrl } from '@/lib/vehicle-identity';
import type {
  Recommendation,
  ScopedPricingRule,
  SimulationResult,
} from '@/lib/pricing-types';
import styles from './recommendation-drawer.module.css';

function resolvePrimarySuggestedPrice(rec: Recommendation): number {
  if (rec.appliedPrice) return rec.appliedPrice;
  if (rec.adjustmentType === 'decrease') return rec.suggestedPriceMin || rec.currentDailyPrice;
  return rec.suggestedPriceMax || rec.currentDailyPrice;
}

interface RecommendationDrawerProps {
  open: boolean;
  recommendation: Recommendation | null;
  onClose: () => void;
  onApplySuccess: () => Promise<void>;
  dynamicPricingEnabled: boolean;
  existingRules: ScopedPricingRule[];
}

export default function RecommendationDrawer({
  open,
  recommendation,
  onClose,
  onApplySuccess,
  dynamicPricingEnabled,
  existingRules,
}: RecommendationDrawerProps) {
  const toast = useToast();
  const { ensureVerified, adminSessionState } = useAdminStepUp();
  const canSimulate = adminSessionState === 'ADMIN_VERIFIED';
  const canSimulateRef = useRef<boolean>(canSimulate);
  const drawerRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const debounceTimerRef = useRef<number | null>(null);
  const isSimActiveRef = useRef<boolean>(false);
  const simSeqRef = useRef<number>(0);

  const todayIso = new Date().toISOString().slice(0, 10);
  const [customPrice, setCustomPrice] = useState<string>('');
  const [rentalDays, setRentalDays] = useState<number>(3);
  const [startDate, setStartDate] = useState<string>(todayIso);
  const [endDate, setEndDate] = useState<string>('');
  const [adminReason, setAdminReason] = useState<string>('');

  const [simResult, setSimResult] = useState<SimulationResult | null>(null);
  const [simLoading, setSimLoading] = useState<boolean>(false);
  const [applying, setApplying] = useState<boolean>(false);
  const [dismissing, setDismissing] = useState<boolean>(false);
  const [showApplyConfirm, setShowApplyConfirm] = useState<boolean>(false);

  const runSimulation = useCallback(
    async (rec: Recommendation, price: number, days: number, simDate?: string) => {
      const simSeq = ++simSeqRef.current;
      const isStale = () => !isSimActiveRef.current || simSeq !== simSeqRef.current;

      try {
        const res = await fetch(
          `/api/admin/dashboard/pricing-demand/recommendations/${encodeURIComponent(
            rec.recommendationId,
          )}/simulate`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              simulatedDailyPrice: price,
              rentalDays: days,
              licensePlate: rec.licensePlate,
              ...(simDate ? { startDate: simDate } : {}),
            }),
          },
        );

        if (isStale()) return;

        if (!res.ok) {
          const parsed = await readApiError(res, 'Unable to run pricing simulation.');
          if (isStale()) return;
          throw new Error(parsed.message);
        }

        const data: SimulationResult = await res.json();
        if (!isStale()) {
          setSimResult(data);
        }
      } catch (err) {
        if (isStale()) return;
        toast.error(
          err instanceof Error ? err.message : 'Simulation failed',
          'Simulation',
        );
      } finally {
        if (!isStale()) {
          setSimLoading(false);
        }
      }
    },
    [toast],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!recommendation) {
        setSimResult(null);
        return;
      }
      const initialPrice = resolvePrimarySuggestedPrice(recommendation);
      setCustomPrice(String(initialPrice));
      setRentalDays(3);
      setStartDate(new Date().toISOString().slice(0, 10));
      setEndDate('');
      setAdminReason(
        `Approved yield adjustment for ${recommendation.brand} ${recommendation.model} (${recommendation.licensePlate})`,
      );
      setShowApplyConfirm(false);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [recommendation]);

  useEffect(() => {
    canSimulateRef.current = canSimulate;
  }, [canSimulate]);

  useEffect(() => {
    if (!open || !recommendation) {
      isSimActiveRef.current = false;
      simSeqRef.current += 1;
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
      return;
    }
    isSimActiveRef.current = true;
    const initialPrice = resolvePrimarySuggestedPrice(recommendation);
    const defaultStart = new Date().toISOString().slice(0, 10);
    const timer = window.setTimeout(() => {
      // View-only: just show the suggestion, without asking for verification.
      if (!canSimulateRef.current) {
        setSimResult(null);
        setSimLoading(false);
        return;
      }
      setSimLoading(true);
      void runSimulation(recommendation, initialPrice, 3, defaultStart);
    }, 0);
    return () => {
      window.clearTimeout(timer);
      isSimActiveRef.current = false;
      simSeqRef.current += 1;
    };
  }, [open, recommendation, runSimulation]);

  useEffect(() => {
    if (!open) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    if (drawerRef.current) {
      drawerRef.current.focus();
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key === 'Tab' && drawerRef.current) {
        const focusables = drawerRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
      previousFocusRef.current?.focus();
    };
  }, [open, onClose]);

  if (!open || !recommendation) {
    return null;
  }

  const numericCustomPrice = parseFloat(customPrice);
  const isValidPrice =
    !Number.isNaN(numericCustomPrice) &&
    numericCustomPrice >= 50 &&
    numericCustomPrice <= 50000;

  const currentPrice = recommendation.currentDailyPrice;
  const difference = isValidPrice ? numericCustomPrice - currentPrice : 0;
  const variancePct =
    currentPrice > 0 && isValidPrice
      ? Number((((numericCustomPrice - currentPrice) / currentPrice) * 100).toFixed(1))
      : 0;

  const isGuardrailViolated = isValidPrice && Math.abs(variancePct) > 50;
  const isDateRangeInvalid = Boolean(endDate && startDate && endDate < startDate);

  const activeConflict = existingRules.find(
    (r) =>
      r.licensePlate.toUpperCase() === recommendation.licensePlate.toUpperCase() &&
      r.status === 'active',
  );

  const isAlreadyApplied = recommendation.status === 'applied';
  const isDismissed = recommendation.status === 'dismissed';

  const triggerDebouncedSimulation = (nextPrice: number, nextDays: number, simDate = startDate) => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
    }
    const pct =
      currentPrice > 0 ? Math.abs(((nextPrice - currentPrice) / currentPrice) * 100) : 0;
    if (
      Number.isNaN(nextPrice) ||
      nextPrice < 50 ||
      nextPrice > 50000 ||
      pct > 50
    ) {
      setSimLoading(false);
      return;
    }
    setSimLoading(true);
    debounceTimerRef.current = window.setTimeout(() => {
      void runSimulation(recommendation, nextPrice, nextDays, simDate);
    }, 280);
  };

  const handleApply = async () => {
    if (!isValidPrice || isGuardrailViolated || isDateRangeInvalid) {
      toast.error(
        isDateRangeInvalid
          ? 'End date cannot be earlier than start date.'
          : 'Price must be between €50 and €50,000/day and within ±50% of the baseline.',
        'Invalid Rule',
      );
      return;
    }

    const ok = await ensureVerified({
      actionLabel: `Apply pricing override for ${recommendation.brand} ${recommendation.model} (${recommendation.licensePlate})`,
    });
    if (!ok) return;

    try {
      setApplying(true);
      const res = await fetch('/api/admin/pricing/rules/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recommendationId: recommendation.recommendationId,
          licensePlate: recommendation.licensePlate,
          approvedPrice: numericCustomPrice,
          adminReason: adminReason.trim() || 'Pricing recommendation approved',
          startDate: startDate || undefined,
          endDate: endDate || undefined,
        }),
      });

      if (!res.ok) {
        const parsed = await readApiError(res, 'Unable to apply this pricing recommendation.');
        toast.error(parsed.message, parsed.title);
        return;
      }

      toast.success(
        `Price updated for ${recommendation.brand} ${recommendation.model} to ${formatAdminCurrency(numericCustomPrice, 'EUR', 0)}/day.`,
        'Price Rule Applied',
      );

      setShowApplyConfirm(false);
      onClose();
      await onApplySuccess();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Failed to apply recommendation',
        'Apply Price Rule Failed',
      );
    } finally {
      setApplying(false);
    }
  };

  const handleDismiss = async () => {
    const ok = await ensureVerified({
      actionLabel: `Dismiss pricing recommendation for ${recommendation.licensePlate}`,
    });
    if (!ok) return;
    try {
      setDismissing(true);
      const res = await fetch(
        `/api/admin/dashboard/pricing-demand/recommendations/${encodeURIComponent(
          recommendation.recommendationId,
        )}/dismiss`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          // The text field justifies an approval, so it is not a dismissal reason.
          body: JSON.stringify({ reason: 'Dismissed by administrator' }),
        },
      );

      if (!res.ok) {
        const parsed = await readApiError(res, 'Unable to dismiss this recommendation.');
        toast.error(parsed.message, parsed.title);
        return;
      }

      toast.success(
        `Recommendation dismissed for ${recommendation.licensePlate}.`,
        'Recommendation Dismissed',
      );
      onClose();
      await onApplySuccess();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Dismiss action failed',
        'Error',
      );
    } finally {
      setDismissing(false);
    }
  };

  const photoUrl = normalizeMediaUrl(recommendation.imageUrl);
  const shortExplanation = recommendation.evidence
    ? recommendation.evidence
    : 'Demand trends suggest adjusting this daily rate to optimize booking conversion and fleet revenue.';

  return (
    <div className={styles.drawerOverlay} role="presentation" onClick={onClose}>
      <div
        ref={drawerRef}
        className={styles.drawer}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
        tabIndex={-1}
      >
        <div className={styles.drawerHeader}>
          <div className={styles.drawerHeaderInfo}>
            <div className={styles.drawerTopRow}>
              <span className={styles.drawerCategoryBadge}>{recommendation.category}</span>
              <span className={styles.drawerPlatePill}>{recommendation.licensePlate}</span>
            </div>
            <h2 id="drawer-title" className={styles.drawerTitle} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <VehicleBrandLogo
                brandName={recommendation.brand}
                brandLogoUrl={recommendation.brandLogoUrl}
                size={24}
              />
              <span>
                {recommendation.brand} {recommendation.model}
              </span>
            </h2>
          </div>
          <button
            type="button"
            className={styles.drawerCloseBtn}
            onClick={onClose}
            aria-label="Close details"
          >
            <X size={18} />
          </button>
        </div>

        <div className={styles.drawerBody}>
          <div className={styles.drawerPhotoWrapper} style={{ padding: 10 }}>
            <VehicleThumbnail
              imageUrl={photoUrl}
              brandName={recommendation.brand}
              modelName={recommendation.model}
              variant="drawer"
              fillContainer
              priority
            />
            <div className={styles.drawerPhotoOverlay}>
              <span className={styles.drawerPhotoPlate}>{recommendation.licensePlate}</span>
              <span className={styles.drawerPhotoStatus}>
                {isAlreadyApplied ? 'Active Rule' : isDismissed ? 'Dismissed' : 'Pending Review'}
              </span>
            </div>
          </div>

          <div className={styles.drawerPriceComparison}>
            <div className={styles.drawerPriceCol}>
              <span className={styles.drawerPriceLabel}>Current Daily Price</span>
              <span className={styles.drawerPriceCurrent}>
                {formatAdminCurrency(currentPrice, 'EUR', 0)}/day
              </span>
            </div>

            <div className={styles.drawerPriceCol}>
              <span className={styles.drawerPriceLabel}>Suggested Target</span>
              <span className={styles.drawerPriceTarget}>
                {formatAdminCurrency(resolvePrimarySuggestedPrice(recommendation), 'EUR', 0)}/day
              </span>
              {recommendation.suggestedPriceMin < recommendation.suggestedPriceMax && (
                <span className={styles.drawerRangeSub}>
                  Band {formatAdminCurrency(recommendation.suggestedPriceMin, 'EUR', 0)}–{formatAdminCurrency(recommendation.suggestedPriceMax, 'EUR', 0)}
                </span>
              )}
            </div>

            <div className={styles.drawerPriceCol}>
              <span className={styles.drawerPriceLabel}>Adjustment</span>
              <span
                className={`${styles.drawerVariancePill} ${
                  variancePct > 0
                    ? styles.pillPositive
                    : variancePct < 0
                      ? styles.pillNegative
                      : styles.pillNeutral
                }`}
              >
                {formatSignedCurrency(difference, 'EUR', 0)} ({variancePct > 0 ? '+' : ''}
                {variancePct}%)
              </span>
            </div>
          </div>

          {!dynamicPricingEnabled && (
            <div className={styles.drawerNoticeAmber}>
              <Sparkles size={16} />
              <div>
                <strong>Dynamic Pricing OFF</strong>
                <p>Queued until engine enabled.</p>
              </div>
            </div>
          )}

          {recommendation.ruleExpiredWarning && activeConflict?.endDate && (
            <div className={styles.drawerNoticeDanger}>
              <AlertCircle size={16} />
              <div>
                <strong>Rule Ended ({activeConflict.endDate})</strong>
                <p>Extend or rollback to baseline.</p>
              </div>
            </div>
          )}

          {activeConflict && (
            <div className={styles.drawerNoticeBlue}>
              <CheckCircle2 size={16} />
              <div>
                <strong>Active Rule ({formatAdminCurrency(activeConflict.approvedDailyPrice, 'EUR', 0)}/d)</strong>
                <p>Applying replaces active rule.</p>
              </div>
            </div>
          )}

          <div className={styles.drawerCard}>
            <h3 className={styles.drawerCardTitle}>Signal Rationale</h3>
            <p className={styles.drawerExplanationText}>{shortExplanation}</p>

            {recommendation.telemetry && (
              <div className={styles.telemetryStrip} aria-label="Unit demand telemetry">
                <div className={styles.telemetryCell}>
                  <span>Confirmed / Lost</span>
                  <strong>
                    {recommendation.telemetry.confirmedCount}W / {recommendation.telemetry.lostCount}L
                  </strong>
                </div>
                <div className={styles.telemetryCell}>
                  <span>Occupancy</span>
                  <strong>{recommendation.telemetry.occupancyPercent}%</strong>
                </div>
                <div className={styles.telemetryCell}>
                  <span>Conversion</span>
                  <strong>{recommendation.telemetry.conversionRatePercent}%</strong>
                </div>
                <div className={styles.telemetryCell}>
                  <span>Cat. Avg</span>
                  <strong>{formatAdminCurrency(recommendation.telemetry.categoryAvgPrice, 'EUR', 0)}</strong>
                </div>
              </div>
            )}

            {Array.isArray(recommendation.signals) && recommendation.signals.length > 0 && (
              <div className={styles.signalMatrix} aria-label="AI signal factor attribution">
                {recommendation.signals.map((sig) => {
                  const pctWidth = Math.min(100, Math.max(8, Math.round(Math.abs(sig.normalizedScore) * 100)));
                  const fillClass =
                    sig.direction === 'up'
                      ? styles.signalBarPositive
                      : sig.direction === 'down'
                        ? styles.signalBarNegative
                        : styles.signalBarNeutral;
                  return (
                    <div key={sig.key} className={styles.signalRow}>
                      <div className={styles.signalMeta}>
                        <span>
                          <span className={styles.signalLabel}>{sig.label}</span>
                          <span className={styles.signalWeight}>({sig.weightPercent}%)</span>
                        </span>
                        <span className={styles.signalValue}>
                          {sig.rawValue} ·{' '}
                          <strong>
                            {sig.weightedContributionBps > 0 ? '+' : ''}
                            {sig.weightedContributionBps} bps
                          </strong>
                        </span>
                      </div>
                      <div className={styles.signalBarTrack}>
                        <div
                          className={`${styles.signalBarFill} ${fillClass}`}
                          style={{ width: `${pctWidth}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className={styles.drawerConfidenceRow}>
              <span className={styles.confidenceBadge}>
                Confidence: <strong>{formatEnumLabel(recommendation.confidenceLevel)}</strong>
                {recommendation.priorityScore !== undefined && (
                  <> · Score <strong>{recommendation.priorityScore}/100</strong></>
                )}
              </span>
              <span className={styles.impactBadge}>
                {recommendation.expectedBusinessImpact}
              </span>
            </div>
          </div>

          <div className={styles.drawerCard}>
            <h3 className={styles.drawerCardTitle}>Price Simulation</h3>
            <div className={styles.simInputRow}>
              <div className={styles.simInputGroup}>
                <label htmlFor="sim-price-input" className={styles.inputLabel}>
                  Test Daily Price (€)
                </label>
                <div className={styles.inputWithSymbol}>
                  <span>€</span>
                  <input
                    id="sim-price-input"
                    type="number"
                    min="50"
                    max="50000"
                    step="25"
                    className={styles.simPriceField}
                    value={customPrice}
                    onChange={(e) => {
                      setCustomPrice(e.target.value);
                      const val = parseFloat(e.target.value);
                      triggerDebouncedSimulation(val, rentalDays, startDate);
                    }}
                  />
                </div>
              </div>

              <div className={styles.simDurationGroup}>
                <label className={styles.inputLabel}>Rental Duration</label>
                <div className={styles.simDurationPills}>
                  {[3, 7, 14].map((d) => (
                    <button
                      key={d}
                      type="button"
                      className={`${styles.simDurationBtn} ${
                        rentalDays === d ? styles.simDurationBtnActive : ''
                      }`}
                      onClick={() => {
                        setRentalDays(d);
                        if (isValidPrice && !isGuardrailViolated) {
                          setSimLoading(true);
                          void runSimulation(recommendation, numericCustomPrice, d, startDate);
                        }
                      }}
                    >
                      {d} Days
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {(!isValidPrice || isGuardrailViolated) && (
              <p className={styles.validationWarnText}>
                {!isValidPrice
                  ? 'Daily price must be between €50 and €50,000.'
                  : `Adjustment (${variancePct}%) exceeds the ±50% safety guardrail around €${formatAdminNumber(currentPrice)}/day.`}
              </p>
            )}

            {!canSimulate && !simLoading && !simResult && (
              <p className={styles.simLoadingRow}>
                You are viewing only. Change the price or the duration to verify your identity and
                see the calculation.
              </p>
            )}

            {simLoading ? (
              <div className={styles.simLoadingRow}>Calculating rental scenarios…</div>
            ) : simResult ? (
              <>
                <div className={styles.simOutcomeCard}>
                  <div className={styles.simOutcomeCol}>
                    <span className={styles.simOutcomeLabel}>Current {rentalDays}-Day Total</span>
                    <span className={styles.simOutcomeValue}>
                      {formatAdminCurrency(simResult.currentGrossTotal, 'EUR', 2)}
                    </span>
                  </div>
                  <div className={styles.simOutcomeCol}>
                    <span className={styles.simOutcomeLabel}>Simulated {rentalDays}-Day Total</span>
                    <span className={styles.simOutcomeSimulated}>
                      {formatAdminCurrency(simResult.simulatedGrossTotal, 'EUR', 2)}
                    </span>
                  </div>
                  <div className={styles.simOutcomeCol}>
                    <span className={styles.simOutcomeLabel}>Expected Difference</span>
                    <span
                      className={
                        simResult.varianceTotal >= 0
                          ? styles.simDiffPositive
                          : styles.simDiffNegative
                      }
                    >
                      {formatSignedCurrency(simResult.varianceTotal, 'EUR', 2)} ({simResult.variancePercent > 0 ? '+' : ''}
                      {simResult.variancePercent}%)
                    </span>
                  </div>
                </div>

                {simResult.estimatedElasticity !== undefined && (
                  <div className={styles.simElasticityBanner} aria-label="Elasticity and RevPAM estimate">
                    <div className={styles.simElasticityCol}>
                      <span>Price Elasticity (ε)</span>
                      <strong>{simResult.estimatedElasticity}</strong>
                    </div>
                    <div className={styles.simElasticityCol}>
                      <span>Demand Response</span>
                      <strong>
                        {(simResult.projectedDemandDeltaPercent ?? 0) > 0 ? '+' : ''}
                        {simResult.projectedDemandDeltaPercent ?? 0}%
                      </strong>
                    </div>
                    <div className={styles.simElasticityCol}>
                      <span>30D RevPAM Delta (Est.)</span>
                      <strong>
                        {formatSignedCurrency(simResult.projectedMonthlyRevenueDelta ?? 0, 'EUR', 0)}/mo
                      </strong>
                    </div>
                  </div>
                )}

                {simResult.breakdown && (
                  <div className={styles.simBreakdownBox}>
                    <span>
                      Effective rate: <strong>{formatAdminCurrency(simResult.breakdown.effectiveDailyRate, 'EUR', 2)}/d</strong>
                    </span>
                    <span>
                      VAT / Taxes: <strong>{formatAdminCurrency(simResult.breakdown.taxesAmount, 'EUR', 2)}</strong>
                    </span>
                    {simResult.breakdown.durationDiscountAmount > 0 && (
                      <span>
                        Duration privilege: <strong>-{formatAdminCurrency(simResult.breakdown.durationDiscountAmount, 'EUR', 2)}</strong>
                      </span>
                    )}
                  </div>
                )}

                {simResult.breakdown?.adjustments && simResult.breakdown.adjustments.length > 0 && (
                  <div className={styles.simModifierChips} aria-label="Active calendar and tier modifiers">
                    {simResult.breakdown.adjustments.map((adj) => (
                      <span key={adj.code} className={styles.simModifierChip}>
                        {adj.label} ({adj.percentage > 0 ? '+' : ''}{adj.percentage}%)
                      </span>
                    ))}
                  </div>
                )}

                {Array.isArray(simResult.scenarios) && simResult.scenarios.length > 0 && (
                  <div className={styles.simScenariosGrid}>
                    {simResult.scenarios.map((sc) => (
                      <div key={sc.days} className={styles.simScenarioPill}>
                        <span>{sc.label || `${sc.days}D`}</span>
                        <strong>{formatAdminCurrency(sc.simulatedGrossTotal, 'EUR', 0)}</strong>
                        <small>{formatSignedCurrency(sc.difference, 'EUR', 0)}</small>
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : null}
          </div>

          <div className={styles.drawerCard}>
            <h3 className={styles.drawerCardTitle}>Schedule &amp; Governance Note</h3>
            <div className={styles.datesGrid}>
              <div className={styles.dateCol}>
                <label htmlFor="drawer-start-date" className={styles.inputLabel}>
                  <Calendar size={13} /> Start Date
                </label>
                <input
                  id="drawer-start-date"
                  type="date"
                  min={todayIso}
                  className={styles.dateField}
                  value={startDate}
                  onChange={(e) => {
                    const nextStart = e.target.value;
                    setStartDate(nextStart);
                    if (nextStart && isValidPrice && !isGuardrailViolated) {
                      triggerDebouncedSimulation(numericCustomPrice, rentalDays, nextStart);
                    }
                  }}
                />
              </div>
              <div className={styles.dateCol}>
                <label htmlFor="drawer-end-date" className={styles.inputLabel}>
                  <Clock size={13} /> End Date (Optional)
                </label>
                <input
                  id="drawer-end-date"
                  type="date"
                  min={startDate || todayIso}
                  className={styles.dateField}
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
            </div>
            {isDateRangeInvalid && (
              <p className={styles.validationWarnText}>
                End date cannot be earlier than start date.
              </p>
            )}
            <div style={{ marginTop: 12 }}>
              <label htmlFor="drawer-admin-reason" className={styles.inputLabel}>
                Audit Justification
              </label>
              <input
                id="drawer-admin-reason"
                type="text"
                maxLength={240}
                className={styles.dateField}
                style={{ width: '100%', marginTop: 6 }}
                value={adminReason}
                onChange={(e) => setAdminReason(e.target.value)}
                placeholder="Reason logged in audit trail..."
              />
            </div>
          </div>
        </div>

        <div className={styles.drawerFooter}>
          {showApplyConfirm ? (
            <div className={styles.confirmBox}>
              <p className={styles.confirmMessage}>
                Apply <strong>{formatAdminCurrency(numericCustomPrice, 'EUR', 0)}/day</strong> for {recommendation.brand} {recommendation.model}?
              </p>
              <div className={styles.confirmActionsRow}>
                <button
                  type="button"
                  className={styles.btnSecondary}
                  onClick={() => setShowApplyConfirm(false)}
                  disabled={applying}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className={styles.btnPrimaryApply}
                  onClick={() => void handleApply()}
                  disabled={applying}
                >
                  {applying ? 'Applying…' : 'Confirm & Apply'}
                </button>
              </div>
            </div>
          ) : (
            <div className={styles.drawerActionsRow}>
              <button
                type="button"
                className={styles.btnDismiss}
                onClick={() => void handleDismiss()}
                disabled={dismissing || applying || isAlreadyApplied || isDismissed}
              >
                {dismissing ? 'Dismissing…' : isDismissed ? 'Dismissed' : 'Dismiss'}
              </button>

              <button type="button" className={styles.btnSecondary} onClick={onClose}>
                Cancel
              </button>

              <button
                type="button"
                className={styles.btnPrimaryApply}
                disabled={
                  !isValidPrice ||
                  isGuardrailViolated ||
                  isDateRangeInvalid ||
                  applying ||
                  isAlreadyApplied
                }
                onClick={() => setShowApplyConfirm(true)}
              >
                {isAlreadyApplied
                  ? 'Already Applied'
                  : `Apply Recommendation (${
                      isValidPrice
                        ? formatAdminCurrency(numericCustomPrice, 'EUR', 0)
                        : '—'
                    })`}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
