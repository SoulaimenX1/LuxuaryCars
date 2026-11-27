'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  AlertCircle,
  BarChart3,
  ChevronDown,
  ChevronUp,
  Download,
  Flame,
  Power,
  RefreshCw,
  Search,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { useToast } from '@/components/toast';
import { useAdminStepUp } from '@/components/admin/AdminStepUpProvider';
import { AdminSelect } from '@/components/admin-controls';
import { AppButton, AppErrorState, AppModal, AppPagination, AppSkeleton } from '@/components/ui';
import type {
  AnalyticsData,
  PricingStatusResponse,
  Recommendation,
  ScopedPricingRule,
} from '@/lib/pricing-types';
import { VehicleBrandLogo } from '@/components/vehicles/VehicleBrandLogo';
import { VehicleThumbnail } from '@/components/vehicles/VehicleThumbnail';
import { normalizeMediaUrl } from '@/lib/vehicle-identity';
import { SearchParamsSync, useSyncedSearchQuery } from '@/components/SearchParamsSync';
import { adminVehicleUrl, cleanSafeId, replaceQueryParams } from '@/lib/deep-links';
import {
  downloadCsv,
  formatAdminCurrency,
  formatAdminDate,
  formatAdminNumber,
  formatCsvAmount,
  formatCsvDate,
  formatEnumLabel,
  formatSignedCurrency,
  paginateItems,
} from '@/lib/admin-utils';

const RecommendationDrawer = dynamic(() => import('./RecommendationDrawer'), {
  ssr: false,
});
import { readApiErrorMessage } from '@/lib/error-messages';
import styles from './pricing.module.css';

function getPrimaryTargetPrice(rec: Recommendation): number {
  if (rec.appliedPrice) return rec.appliedPrice;
  if (rec.adjustmentType === 'decrease') return rec.suggestedPriceMin;
  return rec.suggestedPriceMax;
}

const REC_PAGE_SIZE = 9;

type ParsedEndpointResult<T> =
  | { ok: true; data: T }
  | { ok: false; statusCode: number; message: string };

async function parseEndpointResult<T>(
  res: Response,
  fallbackError: string,
): Promise<ParsedEndpointResult<T>> {
  if (!res.ok) {
    const message = await readApiErrorMessage(res, fallbackError);
    return { ok: false, statusCode: res.status, message };
  }
  const data = (await res.json()) as T;
  return { ok: true, data };
}

export default function PricingIntelligenceView() {
  const toast = useToast();
  const { ensureVerified } = useAdminStepUp();
  const fallbackQuery = useSyncedSearchQuery();
  const [urlQuery, setUrlQuery] = useState<string>(fallbackQuery);
  const [deepLinkNotice, setDeepLinkNotice] = useState<string | null>(null);
  const effectiveQuery = urlQuery || fallbackQuery;

  // Primary data states
  const [status, setStatus] = useState<PricingStatusResponse | null>(null);
  const [rules, setRules] = useState<ScopedPricingRule[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [rulesError, setRulesError] = useState<string | null>(null);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);

  const isMountedRef = useRef<boolean>(false);
  const requestSeqRef = useRef<number>(0);

  // Horizon selector for demand chart (7, 14, 30 days)
  const [activeHorizon, setActiveHorizon] = useState<7 | 14 | 30>(7);
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [recSearch, setRecSearch] = useState<string>('');
  const deferredRecSearch = useDeferredValue(recSearch);
  const [recCategory, setRecCategory] = useState<string>('all');
  const [recStatusFilter, setRecStatusFilter] = useState<'all' | 'pending_review' | 'applied' | 'dismissed'>('all');
  const [recDirectionFilter, setRecDirectionFilter] = useState<'all' | 'increase' | 'decrease' | 'maintain'>('all');
  const [recSortBy, setRecSortBy] = useState<'priority' | 'rev_impact' | 'occupancy' | 'confidence' | 'price'>('priority');
  const [recPage, setRecPage] = useState<number>(1);

  // Master Switch confirmation modal
  const [toggleModalOpen, setToggleModalOpen] = useState<boolean>(false);
  const [pendingToggleState, setPendingToggleState] = useState<boolean | null>(null);
  const [isToggling, startToggleTransition] = useTransition();

  // Collapsible History state
  const [historyOpen, setHistoryOpen] = useState<boolean>(false);

  // Details Drawer state
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [selectedRecommendation, setSelectedRecommendation] = useState<Recommendation | null>(null);

  // Rollback modal state
  const [rollbackModalOpen, setRollbackModalOpen] = useState<boolean>(false);
  const [targetRollbackRule, setTargetRollbackRule] = useState<ScopedPricingRule | null>(null);
  const [rollbackReason, setRollbackReason] = useState<string>('Operational rollback');
  const [rollbackLoading, setRollbackLoading] = useState<boolean>(false);

  // ---------------------------------------------------------------------------
  // Data Fetching (Abort-safe & single-toast deduplicated)
  // ---------------------------------------------------------------------------
  const fetchAllData = useCallback(async () => {
    const requestSeq = ++requestSeqRef.current;
    const isStale = () => !isMountedRef.current || requestSeq !== requestSeqRef.current;

    try {
      const overviewQs = new URLSearchParams();
      if (fromDate) overviewQs.set('from', fromDate);
      if (toDate) overviewQs.set('to', toDate);
      const overviewUrl = overviewQs.toString()
        ? `/api/admin/dashboard/pricing-demand/overview?${overviewQs.toString()}`
        : '/api/admin/dashboard/pricing-demand/overview';

      const [statusRes, rulesRes, overviewRes] = await Promise.all([
        fetch('/api/admin/pricing/status', { cache: 'no-store' }),
        fetch('/api/admin/pricing/rules', { cache: 'no-store' }),
        fetch(overviewUrl, { cache: 'no-store' }),
      ]);

      if (isStale()) {
        return;
      }

      const [statusResult, rulesResult, overviewResult] = await Promise.all([
        parseEndpointResult<PricingStatusResponse>(
          statusRes,
          'Failed to load pricing engine status',
        ),
        parseEndpointResult<unknown>(rulesRes, 'Failed to load pricing rules'),
        parseEndpointResult<AnalyticsData>(
          overviewRes,
          'Failed to load pricing demand analytics',
        ),
      ]);

      if (isStale()) {
        return;
      }

      const errors: { statusCode: number; message: string }[] = [];

      if (statusResult.ok) {
        setStatus(statusResult.data);
        setStatusError(null);
      } else {
        setStatus(null);
        setStatusError(statusResult.message);
        errors.push({ statusCode: statusResult.statusCode, message: statusResult.message });
      }

      if (rulesResult.ok) {
        setRules(Array.isArray(rulesResult.data) ? (rulesResult.data as ScopedPricingRule[]) : []);
        setRulesError(null);
      } else {
        setRules([]);
        setRulesError(rulesResult.message);
        errors.push({ statusCode: rulesResult.statusCode, message: rulesResult.message });
      }

      if (overviewResult.ok) {
        setAnalytics(overviewResult.data);
        setAnalyticsError(null);
      } else {
        setAnalytics(null);
        setAnalyticsError(overviewResult.message);
        errors.push({ statusCode: overviewResult.statusCode, message: overviewResult.message });
      }

      if (errors.length > 0) {
        const primary = errors[0];
        const isAuthError = errors.some((e) => e.statusCode === 401 || e.statusCode === 403);
        toast.error(
          primary.message,
          isAuthError ? 'Authorization Required' : 'Pricing Data Error',
        );
      }
    } catch (err) {
      if (isStale()) {
        return;
      }
      const msg =
        err instanceof Error ? err.message : 'Unable to query pricing & intelligence services.';
      setStatus(null);
      setRules([]);
      setAnalytics(null);
      setStatusError(msg);
      setRulesError(msg);
      setAnalyticsError(msg);
      toast.error(msg, 'Pricing Data Error');
    } finally {
      if (!isStale()) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [toast, fromDate, toDate]);

  useEffect(() => {
    isMountedRef.current = true;
    const timer = window.setTimeout(() => {
      void fetchAllData();
    }, 0);
    return () => {
      window.clearTimeout(timer);
      isMountedRef.current = false;
      requestSeqRef.current += 1;
    };
  }, [fetchAllData]);

  useEffect(() => {
    if (loading || analyticsError) return;
    const params = new URLSearchParams(effectiveQuery);
    const rawRecId = params.get('recommendationId');
    const recId = cleanSafeId(rawRecId);
    const timer = window.setTimeout(() => {
      if (rawRecId && !recId) {
        setDeepLinkNotice('The requested pricing recommendation identifier is invalid.');
      } else if (!recId) {
        setDeepLinkNotice(null);
      } else {
        const found = (analytics?.recommendations ?? []).find(
          (r) => r.recommendationId === recId || r.vehicleId === recId,
        );
        if (!found) {
          setDeepLinkNotice(`Pricing recommendation "${recId}" was not found in current demand telemetry.`);
        } else {
          setDeepLinkNotice(null);
          setSelectedRecommendation(found);
          setDrawerOpen(true);
        }
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loading, analyticsError, effectiveQuery, analytics?.recommendations]);

  // Handle URL hash anchor scrolling for backward-compatible #insights
  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.hash === '#insights') {
      const el = document.getElementById('insights');
      if (el) {
        setTimeout(() => el.scrollIntoView({ behavior: 'smooth' }), 300);
      }
    }
  }, []);

  // ---------------------------------------------------------------------------
  // Master Switch Action
  // ---------------------------------------------------------------------------
  const handleOpenToggleConfirm = async (target: boolean) => {
    const ok = await ensureVerified({
      actionLabel: target ? 'Enable Dynamic Pricing' : 'Disable Dynamic Pricing',
    });
    if (!ok) return;
    setPendingToggleState(target);
    setToggleModalOpen(true);
  };

  const handleConfirmToggle = () => {
    if (pendingToggleState === null) return;
    const target = pendingToggleState;

    startToggleTransition(async () => {
      try {
        const res = await fetch('/api/admin/pricing/toggle', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ enabled: target }),
        });

        if (!res.ok) {
          const msg = await readApiErrorMessage(res, 'Toggle failed');
          toast.error(
            msg,
            res.status === 403 ? 'MFA Verification Required' : 'Toggle Failed',
          );
          return;
        }

        const result = await res.json();
        setStatus((prev) =>
          prev
            ? {
                ...prev,
                enabled: result.enabled,
                source: 'database',
                updatedAt: result.updatedAt || new Date().toISOString(),
              }
            : null,
        );

        toast.success(
          target
            ? 'Dynamic Pricing is now ACTIVE across all customer quotations.'
            : 'Dynamic Pricing turned OFF. Standard catalog rates strictly enforced.',
          'Pricing State Updated',
        );

        setToggleModalOpen(false);
        setPendingToggleState(null);
        await fetchAllData();
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : 'Unable to toggle dynamic pricing',
          'Toggle Failed',
        );
      }
    });
  };

  // ---------------------------------------------------------------------------
  // Rollback Action
  // ---------------------------------------------------------------------------
  const handleOpenRollback = async (rule: ScopedPricingRule) => {
    const ok = await ensureVerified({
      actionLabel: `Rollback price rule for ${rule.brand} ${rule.model} (${rule.licensePlate})`,
    });
    if (!ok) return;
    setTargetRollbackRule(rule);
    setRollbackReason('Operational rollback requested by admin');
    setRollbackModalOpen(true);
  };

  const handleConfirmRollback = async () => {
    if (!targetRollbackRule) return;

    try {
      setRollbackLoading(true);
      const res = await fetch(
        `/api/admin/pricing/rules/${encodeURIComponent(targetRollbackRule.ruleId)}/rollback`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason: rollbackReason }),
        },
      );

      if (!res.ok) {
        const msg = await readApiErrorMessage(res, 'Rollback failed');
        toast.error(
          msg,
          res.status === 403 ? 'MFA Verification Required' : 'Rollback Failed',
        );
        return;
      }

      toast.success(
        `Restored catalog rate €${formatAdminNumber(targetRollbackRule.originalDailyPrice)}/day for ${targetRollbackRule.brand} ${targetRollbackRule.model} (${targetRollbackRule.licensePlate}).`,
        'Rate Rolled Back',
      );

      setRollbackModalOpen(false);
      setTargetRollbackRule(null);
      await fetchAllData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Rollback failed', 'Rollback Failed');
    } finally {
      setRollbackLoading(false);
    }
  };

  // ---------------------------------------------------------------------------
  // Drawer Action
  // ---------------------------------------------------------------------------
  const handleOpenDrawer = (rec: Recommendation) => {
    setSelectedRecommendation(rec);
    setDrawerOpen(true);
  };

  const handleOpenDrawerForRule = (rule: ScopedPricingRule) => {
    const ruleAsRec: Recommendation = {
      recommendationId: rule.recommendationId || rule.ruleId,
      vehicleId: rule.vehicleId,
      licensePlate: rule.licensePlate,
      brandId: rule.brandId ?? null,
      brand: rule.brand,
      model: rule.model,
      brandLogoUrl: rule.brandLogoUrl ?? null,
      category: rule.category,
      imageUrl: rule.imageUrl,
      currentDailyPrice: rule.originalDailyPrice,
      suggestedPriceMin: rule.approvedDailyPrice,
      suggestedPriceMax: rule.approvedDailyPrice,
      suggestedAdjustmentPercent: rule.variancePercent,
      adjustmentType: rule.variancePercent >= 0 ? 'increase' : 'decrease',
      evidence: `Active rate override enforced by ${rule.approvedBy || 'revenue admin'}. Reason: ${rule.adminReason}.`,
      confidenceLevel: 'high',
      expectedBusinessImpact: 'Active rate override applied across customer quotations.',
      humanApprovalRequired: false,
      status: 'applied',
      appliedPrice: rule.approvedDailyPrice,
    };
    setSelectedRecommendation(ruleAsRec);
    setDrawerOpen(true);
  };

  // ---------------------------------------------------------------------------
  // Calculated KPIs and Filtered Data
  // ---------------------------------------------------------------------------
  const isPricingActive = Boolean(status?.enabled);

  // 1. Current forecast for selected horizon
  const forecasts = analytics?.forecasts;
  const currentForecast = useMemo(() => {
    if (!forecasts || forecasts.length === 0) return null;
    return (
      forecasts.find((f) => f.horizonDays === activeHorizon) ||
      forecasts[0]
    );
  }, [forecasts, activeHorizon]);

  // 2. Fleet Utilization (weighted average from database categories — never fabricated)
  const categories = analytics?.categories;
  const fleetUtilization = useMemo<number | null>(() => {
    if (!analytics || !categories) return null;
    const totalFleet = categories.reduce((s, c) => s + c.fleetCount, 0);
    if (totalFleet === 0) return null;
    const weightedOcc = categories.reduce((s, c) => {
      const occ = c.occupancyPercent !== undefined ? c.occupancyPercent : c.utilizationScore;
      return s + occ * c.fleetCount;
    }, 0);
    const avg = Math.round(weightedOcc / totalFleet);
    return Math.min(100, Math.max(0, avg));
  }, [analytics, categories]);

  // 3. Deduplicated recommendations
  const recommendations = analytics?.recommendations;
  const uniqueRecommendations = useMemo(() => {
    if (!recommendations) return [];
    const seen = new Set<string>();
    const list: Recommendation[] = [];
    for (const r of recommendations) {
      const key = `${r.licensePlate.toUpperCase()}`;
      if (!seen.has(key)) {
        seen.add(key);
        list.push(r);
      }
    }
    return list;
  }, [recommendations]);

  const pendingRecommendationsCount = useMemo(
    () => uniqueRecommendations.filter((r) => r.status === 'pending_review').length,
    [uniqueRecommendations],
  );

  const recCategoryOptions = useMemo(() => {
    const cats = Array.from(new Set(uniqueRecommendations.map((r) => r.category).filter(Boolean))).sort();
    return [
      { value: 'all', label: 'All categories' },
      ...cats.map((c) => ({ value: c, label: c })),
    ];
  }, [uniqueRecommendations]);

  const filteredRecommendations = useMemo(() => {
    const q = deferredRecSearch.trim().toLowerCase();
    const confidenceWeight = (c: Recommendation['confidenceLevel']) =>
      c === 'high' ? 3 : c === 'moderate' ? 2 : 1;

    const filtered = uniqueRecommendations.filter((rec) => {
      if (recStatusFilter !== 'all' && rec.status !== recStatusFilter) return false;
      if (recDirectionFilter !== 'all' && rec.adjustmentType !== recDirectionFilter) return false;
      if (recCategory !== 'all' && rec.category !== recCategory) return false;
      if (!q) return true;
      return `${rec.brand} ${rec.model} ${rec.licensePlate} ${rec.category}`.toLowerCase().includes(q);
    });

    return filtered.sort((a, b) => {
      if (recSortBy === 'rev_impact') {
        return Math.abs(b.projectedMonthlyRevenueDelta ?? 0) - Math.abs(a.projectedMonthlyRevenueDelta ?? 0);
      }
      if (recSortBy === 'occupancy') {
        return (b.telemetry?.occupancyPercent ?? 0) - (a.telemetry?.occupancyPercent ?? 0);
      }
      if (recSortBy === 'confidence') {
        return confidenceWeight(b.confidenceLevel) - confidenceWeight(a.confidenceLevel) || (b.priorityScore ?? 0) - (a.priorityScore ?? 0);
      }
      if (recSortBy === 'price') {
        return b.currentDailyPrice - a.currentDailyPrice;
      }
      return (b.priorityScore ?? 0) - (a.priorityScore ?? 0);
    });
  }, [uniqueRecommendations, deferredRecSearch, recCategory, recStatusFilter, recDirectionFilter, recSortBy]);

  const pagedRecommendations = useMemo(
    () => paginateItems(filteredRecommendations, recPage, REC_PAGE_SIZE),
    [filteredRecommendations, recPage],
  );

  function handleExportCsv() {
    const today = new Date().toISOString().slice(0, 10);
    const exportRows = [
      ...filteredRecommendations.map((r) => [
        'Recommendation',
        r.brand,
        r.model,
        r.licensePlate,
        r.category,
        formatCsvAmount(r.currentDailyPrice),
        formatCsvAmount(getPrimaryTargetPrice(r)),
        formatCsvAmount(r.suggestedAdjustmentPercent, 1),
        '',
        '',
        formatEnumLabel(r.status),
        r.evidence,
      ]),
      ...rules.map((r) => [
        'Rule',
        r.brand,
        r.model,
        r.licensePlate,
        r.category,
        formatCsvAmount(r.originalDailyPrice),
        formatCsvAmount(r.approvedDailyPrice),
        formatCsvAmount(r.variancePercent, 1),
        formatCsvDate(r.startDate),
        formatCsvDate(r.endDate),
        formatEnumLabel(r.status),
        r.adminReason,
      ]),
    ];
    const ok = downloadCsv(
      `luxecars-pricing-intelligence-${today}.csv`,
      [
        'Section',
        'Brand',
        'Model',
        'Plate',
        'Category',
        'Current Rate (EUR)',
        'Target/Applied Rate (EUR)',
        'Variance (%)',
        'Starts On',
        'Ends On',
        'Status',
        'Rationale / Evidence',
      ],
      exportRows,
    );
    if (ok) {
      toast.success(`Exported ${exportRows.length} pricing record(s) to CSV.`, 'Export Complete');
    } else {
      toast.info('No pricing recommendations or rules to export.', 'Nothing to Export');
    }
  }

  // 4. Active Rules & History Rules
  const activeRules = useMemo(() => rules.filter((r) => r.status === 'active'), [rules]);
  const historyRules = useMemo(() => rules.filter((r) => r.status !== 'active'), [rules]);

  // Forecast progress percentage
  const forecastPercent = useMemo(() => {
    if (!currentForecast) return 0;
    const { min, max } = currentForecast.predictedRange;
    const vol = currentForecast.predictedBookingVolume;
    if (max <= min) return vol > 0 ? 100 : 0;
    const pct = Math.round(((vol - min) / (max - min)) * 100);
    return Math.min(95, Math.max(15, pct));
  }, [currentForecast]);

  return (
    <div className={styles.container}>
      <SearchParamsSync onQueryChange={setUrlQuery} />
      {deepLinkNotice && (
        <div className="luxDeepLinkBanner" role="status">
          <span>{deepLinkNotice}</span>
          <div className="luxDeepLinkBannerActions">
            <button
              type="button"
              className="luxDeepLinkResetBtn"
              onClick={() => {
                setDeepLinkNotice(null);
                replaceQueryParams({ recommendationId: null });
              }}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}
      {/* ==============================================================
          A. COMPACT HEADER
          ============================================================== */}
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <div className={styles.eyebrowRow}>
            <span className={styles.eyebrow}>
              <Link href="/admin">Dashboard</Link> · Pricing
            </span>
          </div>
          <h1 id="pricing-page-title" className={styles.title}>
            Vehicle Price <em>Intelligence</em>
          </h1>
        </div>

        <div className={styles.headerActions}>
          <input
            type="date"
            aria-label="Analytics from date"
            className={styles.dateFilterInput}
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
          />
          <input
            type="date"
            aria-label="Analytics to date"
            className={styles.dateFilterInput}
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
          />
          <button
            type="button"
            className={styles.btnRefresh}
            onClick={() => {
              setRefreshing(true);
              void fetchAllData();
            }}
            disabled={refreshing || loading}
            aria-label="Refresh pricing data"
          >
            <RefreshCw size={14} className={refreshing ? styles.spinning : ''} />
            <span>{refreshing ? 'Syncing…' : 'Refresh'}</span>
          </button>
          <button
            type="button"
            className={styles.btnRefresh}
            onClick={handleExportCsv}
            disabled={uniqueRecommendations.length === 0 && rules.length === 0}
          >
            <Download size={14} aria-hidden="true" />
            <span>CSV</span>
          </button>
        </div>
      </header>

      {/* ==============================================================
          B. MASTER DYNAMIC PRICING SWITCH
          ============================================================== */}
      <section className={styles.masterCard} aria-label="Dynamic Pricing Master Switch">
        <div className={styles.masterLeft}>
          <div
            className={`${styles.masterIconRing} ${
              isPricingActive ? styles.masterIconRingActive : styles.masterIconRingInactive
            }`}
          >
            <Power size={20} />
          </div>

          <div className={styles.masterInfo}>
            <div className={styles.masterTopRow}>
              <span className={styles.masterLabel}>PRICING ENGINE</span>
              {loading && !status ? (
                <span className={styles.statusPillInactive}>
                  <span className={styles.neutralDot} /> LOADING…
                </span>
              ) : statusError && !status ? (
                <span className={styles.statusPillError}>
                  <AlertCircle size={12} /> UNAVAILABLE
                </span>
              ) : isPricingActive ? (
                <span className={styles.statusPillActive}>
                  <span className={styles.liveDot} /> LIVE
                </span>
              ) : (
                <span className={styles.statusPillInactive}>
                  <span className={styles.neutralDot} /> STANDARD
                </span>
              )}
            </div>

            {loading && !status ? (
              <p className={styles.masterExplanation}>Checking…</p>
            ) : statusError && !status ? (
              <p className={styles.masterExplanation}>{statusError}</p>
            ) : (
              <div className={styles.ruleTagsRow} aria-label="Active pricing rules">
                <span
                  className={`${styles.ruleChip} ${
                    isPricingActive && status?.activeRules?.seasonalPeak ? styles.ruleChipActive : ''
                  }`}
                >
                  Seasonal
                </span>
                <span
                  className={`${styles.ruleChip} ${
                    isPricingActive && status?.activeRules?.weekendPrime ? styles.ruleChipActive : ''
                  }`}
                >
                  Weekend
                </span>
                <span
                  className={`${styles.ruleChip} ${
                    isPricingActive && (status?.activeRules?.categoryTiers ?? 0) > 0
                      ? styles.ruleChipActive
                      : ''
                  }`}
                >
                  Tiers ({status?.activeRules?.categoryTiers ?? 0})
                </span>
                <span
                  className={`${styles.ruleChip} ${
                    isPricingActive && (status?.activeRules?.durationPrivilege ?? 0) > 0
                      ? styles.ruleChipActive
                      : ''
                  }`}
                >
                  Duration ({status?.activeRules?.durationPrivilege ?? 0})
                </span>
              </div>
            )}

            <span className={styles.masterMeta}>
              {loading && !status
                ? 'Syncing…'
                : status?.updatedAt
                  ? `Updated ${formatAdminDate(status.updatedAt)}`
                  : ''}
            </span>
          </div>
        </div>

        <div className={styles.masterRight}>
          <button
            type="button"
            className={`${styles.toggleBtn} ${
              isPricingActive ? styles.toggleBtnOff : styles.toggleBtnOn
            }`}
            onClick={() => void handleOpenToggleConfirm(!isPricingActive)}
            disabled={isToggling || loading || !status || Boolean(statusError)}
          >
            {isPricingActive ? 'DISABLE ENGINE' : 'ENABLE ENGINE'}
          </button>
        </div>
      </section>

      {/* ==============================================================
          C. THREE KPI CARDS + COMPACT DEMAND CHART (Anchor: #insights)
          ============================================================== */}
      <section id="insights" className={styles.section} aria-label="Demand & Utilization Intelligence">
        <div className={styles.sectionHeadingRow}>
          <h2 className={styles.sectionTitle}>
            <BarChart3 size={18} className={styles.kpiIcon} />
            Demand &amp; Utilization Intelligence
          </h2>
        </div>

        {/* 3 KPI Cards */}
        <div className={styles.kpiGrid}>
          {/* 1. Expected Demand */}
          <div className={styles.kpiCard}>
            <div className={styles.kpiTop}>
              <span className={styles.kpiLabel}>Expected Demand</span>
              <Flame size={16} className={styles.kpiIcon} />
            </div>
            <div className={styles.kpiValueRow}>
              <span className={styles.kpiValue}>
                {loading && !analytics
                  ? '—'
                  : analyticsError
                  ? '—'
                  : currentForecast
                  ? currentForecast.predictedBookingVolume
                  : '0'}
              </span>
              <span
                className={
                  loading && !analytics
                    ? styles.kpiTrendBadgeMuted
                    : analyticsError
                    ? styles.kpiTrendBadgeError
                    : !currentForecast
                    ? styles.kpiTrendBadgeMuted
                    : styles.kpiTrendBadge
                }
              >
                {loading && !analytics
                  ? 'Loading'
                  : analyticsError
                  ? 'N/A'
                  : !currentForecast
                  ? 'None'
                  : currentForecast.confidenceLevel === 'high'
                  ? 'High'
                  : currentForecast.confidenceLevel === 'moderate'
                  ? 'Moderate'
                  : 'Low'}
              </span>
            </div>
            <p className={styles.kpiSubtext}>
              {loading && !analytics
                ? 'Syncing…'
                : analyticsError
                ? analyticsError
                : currentForecast
                ? `${currentForecast.periodLabel} (${currentForecast.predictedRange.min}–${currentForecast.predictedRange.max})`
                : 'No forecast'}
            </p>
          </div>

          {/* 2. Fleet Utilization */}
          <div className={styles.kpiCard}>
            <div className={styles.kpiTop}>
              <span className={styles.kpiLabel}>Utilization</span>
              <TrendingUp size={16} className={styles.kpiIcon} />
            </div>
            <div className={styles.kpiValueRow}>
              <span className={styles.kpiValue}>
                {loading && !analytics
                  ? '—'
                  : analyticsError
                  ? '—'
                  : fleetUtilization !== null
                  ? `${fleetUtilization}%`
                  : '0%'}
              </span>
              <span
                className={
                  loading && !analytics
                    ? styles.kpiTrendBadgeMuted
                    : analyticsError
                    ? styles.kpiTrendBadgeError
                    : fleetUtilization === null
                    ? styles.kpiTrendBadgeMuted
                    : styles.kpiTrendBadge
                }
              >
                {loading && !analytics
                  ? 'Loading'
                  : analyticsError
                  ? 'N/A'
                  : fleetUtilization === null
                  ? 'None'
                  : fleetUtilization >= 60
                  ? 'High'
                  : fleetUtilization >= 25
                  ? 'Active'
                  : 'Low'}
              </span>
            </div>
            {analyticsError && (
              <p className={styles.kpiSubtext}>{analyticsError}</p>
            )}
          </div>

          {/* 3. Pending Recommendations */}
          <div className={styles.kpiCard}>
            <div className={styles.kpiTop}>
              <span className={styles.kpiLabel}>Recommendations</span>
              <Sparkles size={16} className={styles.kpiIcon} />
            </div>
            <div className={styles.kpiValueRow}>
              <span className={styles.kpiValue}>
                {loading && !analytics
                  ? '—'
                  : analyticsError
                  ? '—'
                  : pendingRecommendationsCount}
              </span>
              <span
                className={
                  loading && !analytics
                    ? styles.kpiTrendBadgeMuted
                    : analyticsError
                    ? styles.kpiTrendBadgeError
                    : pendingRecommendationsCount > 0
                    ? styles.kpiTrendBadge
                    : styles.kpiTrendBadgeMuted
                }
              >
                {loading && !analytics
                  ? 'Loading'
                  : analyticsError
                  ? 'N/A'
                  : pendingRecommendationsCount > 0
                  ? 'Pending'
                  : 'Clear'}
              </span>
            </div>
            {rulesError && (
              <p className={styles.kpiSubtext}>{rulesError}</p>
            )}
          </div>
        </div>

        {/* Compact Demand Forecast Chart */}
        <div className={styles.chartPanel}>
          <div className={styles.chartTopBar}>
            <div className={styles.chartTitleCol}>
              <h3 className={styles.chartTitle} style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
                <span>Demand Forecast Horizon</span>
                {currentForecast?.trendDirection && (
                  <span className={styles.trendBadge}>
                    {currentForecast.trendDirection === 'accelerating'
                      ? 'Accelerating'
                      : currentForecast.trendDirection === 'softening'
                        ? 'Softening'
                        : 'Steady'}
                    {typeof currentForecast.trendPercent === 'number' &&
                      currentForecast.trendPercent !== 0 &&
                      ` (${currentForecast.trendPercent > 0 ? '+' : ''}${currentForecast.trendPercent}%)`}
                  </span>
                )}
              </h3>
            </div>

            <div className={styles.horizonPillGroup} role="group" aria-label="Forecast horizon">
              <button
                type="button"
                className={`${styles.horizonBtn} ${
                  activeHorizon === 7 ? styles.horizonBtnActive : ''
                }`}
                onClick={() => setActiveHorizon(7)}
              >
                7 Days
              </button>
              <button
                type="button"
                className={`${styles.horizonBtn} ${
                  activeHorizon === 14 ? styles.horizonBtnActive : ''
                }`}
                onClick={() => setActiveHorizon(14)}
              >
                14 Days
              </button>
              <button
                type="button"
                className={`${styles.horizonBtn} ${
                  activeHorizon === 30 ? styles.horizonBtnActive : ''
                }`}
                onClick={() => setActiveHorizon(30)}
              >
                30 Days
              </button>
            </div>
          </div>

          {loading && !analytics ? (
            <div aria-busy="true" aria-label="Loading empirical demand forecast">
              <AppSkeleton height={240} />
            </div>
          ) : analyticsError ? (
            <AppErrorState
              title="Demand forecast unavailable"
              message={analyticsError}
              onRetry={() => {
                setRefreshing(true);
                void fetchAllData();
              }}
              retrying={refreshing}
            />
          ) : !currentForecast ? (
            <div className={styles.activeEmptyCard}>
              No forecast data available for the selected horizon.
            </div>
          ) : (
            <>
              {/* Range Track Visualizer */}
              <div className={styles.rangeTrackContainer}>
                <div
                  className={styles.rangeFill}
                  style={{
                    left: currentForecast.predictedRange.max > 0 ? '10%' : '0%',
                    width: `${forecastPercent}%`,
                  }}
                />
                <div
                  className={styles.rangeTargetLine}
                  style={{
                    left: `${Math.min(96, Math.max(4, forecastPercent))}%`,
                  }}
                />
              </div>

              <div className={styles.chartLegend}>
                <span>
                  Min: <strong>{currentForecast.predictedRange.min}</strong>
                </span>
                <span>
                  Target:{' '}
                  <strong style={{ color: 'var(--gold-text)' }}>
                    {currentForecast.predictedBookingVolume}
                  </strong>
                  {typeof currentForecast.confirmedOnBooks === 'number' &&
                    ` (${currentForecast.confirmedOnBooks} conf · ${currentForecast.pendingPipeline ?? 0} pend)`}
                </span>
                <span>
                  Max: <strong>{currentForecast.predictedRange.max}</strong>
                </span>
              </div>

              {Array.isArray(currentForecast.mainFactors) && currentForecast.mainFactors.length > 0 && (
                <div className={styles.factorsList} aria-label="Forecast demand drivers">
                  {currentForecast.mainFactors.map((factor, idx) => (
                    <div key={idx} className={styles.factorChip}>
                      {factor}
                    </div>
                  ))}
                </div>
              )}

              <div className={styles.chartAdviceRow}>
                <span>
                  <strong>Action:</strong> {currentForecast.recommendedHumanAction}
                </span>
                <span className={styles.chartReadinessPill}>
                  {analytics?.dataReadiness?.dataCompletenessPercentage ?? 0}% data
                  {analytics?.seasonality ? ` · ${analytics.seasonality.seasonalDemandIndex.toFixed(2)}×` : ''}
                </span>
              </div>
            </>
          )}
        </div>

        {!analyticsError && categories && categories.length > 0 && (
          <div className={styles.categoryTableWrap}>
            <table className={styles.categoryTable}>
              <thead>
                <tr>
                  <th scope="col">Category</th>
                  <th scope="col">Fleet</th>
                  <th scope="col">Valid Bookings</th>
                  <th scope="col">Occupancy</th>
                  <th scope="col">Conversion</th>
                  <th scope="col">Elasticity (ε)</th>
                  <th scope="col">Avg. Rate</th>
                  <th scope="col">Confirmed Revenue</th>
                </tr>
              </thead>
              <tbody>
                {categories.map((cat) => (
                  <tr key={cat.categoryId}>
                    <td><strong>{cat.categoryName}</strong></td>
                    <td>{cat.fleetCount}</td>
                    <td>{cat.bookingsCount} ({cat.demandSharePercent.toFixed(0)}%)</td>
                    <td>{Math.round(cat.occupancyPercent ?? cat.utilizationScore)}%</td>
                    <td>
                      {typeof cat.conversionRatePercent === 'number'
                        ? `${cat.conversionRatePercent.toFixed(0)}%`
                        : '—'}
                    </td>
                    <td>
                      {typeof cat.priceElasticity === 'number'
                        ? cat.priceElasticity.toFixed(2)
                        : '—'}
                    </td>
                    <td>{formatAdminCurrency(cat.avgDailyPrice, 'EUR', 0)}/d</td>
                    <td>{formatAdminCurrency(cat.confirmedRevenue, 'EUR', 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* ==============================================================
          D. VEHICLE PRICING RECOMMENDATIONS
          ============================================================== */}
      <section className={styles.section} aria-label="Vehicle Pricing Recommendations">
        <div className={styles.sectionHeadingRow}>
          <div>
            <h2 className={styles.sectionTitle}>
              Vehicle Pricing Recommendations
              <span className={styles.countPill}>
                {filteredRecommendations.length} Fleet Units ({pendingRecommendationsCount} Pending)
              </span>
            </h2>
          </div>

          <div className={styles.recFilterBar}>
            <div className={styles.recSearchWrap}>
              <Search size={14} aria-hidden="true" />
              <input
                type="search"
                value={recSearch}
                onChange={(e) => {
                  setRecSearch(e.target.value);
                  setRecPage(1);
                }}
                placeholder="Search model or plate..."
                aria-label="Search recommendations"
                className={styles.recSearchInput}
              />
            </div>
            <div style={{ minWidth: 150 }}>
              <AdminSelect
                ariaLabel="Filter category"
                triggerSize="toolbar"
                value={recCategory}
                onChange={(v) => {
                  setRecCategory(v);
                  setRecPage(1);
                }}
                options={recCategoryOptions}
              />
            </div>
            <div style={{ minWidth: 150 }}>
              <AdminSelect
                ariaLabel="Filter AI signal direction"
                triggerSize="toolbar"
                value={recDirectionFilter}
                onChange={(v) => {
                  setRecDirectionFilter(v as 'all' | 'increase' | 'decrease' | 'maintain');
                  setRecPage(1);
                }}
                options={[
                  { value: 'all', label: 'All AI signals' },
                  { value: 'increase', label: 'Raise rate (+)' },
                  { value: 'decrease', label: 'Optimize down (−)' },
                  { value: 'maintain', label: 'Hold optimal (=)' },
                ]}
              />
            </div>
            <div style={{ minWidth: 145 }}>
              <AdminSelect
                ariaLabel="Filter recommendation status"
                triggerSize="toolbar"
                value={recStatusFilter}
                onChange={(v) => {
                  setRecStatusFilter(v as 'all' | 'pending_review' | 'applied' | 'dismissed');
                  setRecPage(1);
                }}
                options={[
                  { value: 'all', label: 'All statuses' },
                  { value: 'pending_review', label: 'Pending review' },
                  { value: 'applied', label: 'Applied' },
                  { value: 'dismissed', label: 'Dismissed' },
                ]}
              />
            </div>
            <div style={{ minWidth: 155 }}>
              <AdminSelect
                ariaLabel="Sort recommendations"
                triggerSize="toolbar"
                value={recSortBy}
                onChange={(v) => {
                  setRecSortBy(v as 'priority' | 'rev_impact' | 'occupancy' | 'confidence' | 'price');
                  setRecPage(1);
                }}
                options={[
                  { value: 'priority', label: 'Sort: AI Priority' },
                  { value: 'rev_impact', label: 'Sort: RevPAM Delta' },
                  { value: 'occupancy', label: 'Sort: Occupancy %' },
                  { value: 'confidence', label: 'Sort: Confidence' },
                  { value: 'price', label: 'Sort: Daily Rate' },
                ]}
              />
            </div>
          </div>
        </div>

        <div className={styles.recGrid}>
          {loading && !analytics ? (
            <>
              <AppSkeleton height={340} />
              <AppSkeleton height={340} />
              <AppSkeleton height={340} />
            </>
          ) : analyticsError ? (
            <div className={styles.fullGridSpan}>
              <AppErrorState
                title="AI recommendations unavailable"
                message={analyticsError}
                onRetry={() => {
                  setRefreshing(true);
                  void fetchAllData();
                }}
                retrying={refreshing}
              />
            </div>
          ) : pagedRecommendations.items.length > 0 ? (
            pagedRecommendations.items.map((rec) => {
              const photoUrl = normalizeMediaUrl(rec.imageUrl);
              const isApplied = rec.status === 'applied';
              const isDismissed = rec.status === 'dismissed';
              const targetPrice = getPrimaryTargetPrice(rec);

              return (
                <div key={rec.recommendationId} className={styles.recCard}>
                  {/* Real Fleet Photo */}
                  <div className={styles.cardImageWrapper} style={{ padding: 6 }}>
                    <VehicleThumbnail
                      imageUrl={photoUrl}
                      brandName={rec.brand}
                      modelName={rec.model}
                      variant="card"
                      fillContainer
                    />
                    <span className={styles.cardBadgeTop}>{rec.category}</span>
                    <span className={styles.cardPlateBadge}>{rec.licensePlate}</span>
                    {typeof rec.priorityScore === 'number' && (
                      <span className={styles.cardScoreBadge}>
                        AI Score {rec.priorityScore}/100
                      </span>
                    )}
                  </div>

                  {/* Body */}
                  <div className={styles.cardBody}>
                    <div>
                      <h3 className={styles.cardVehicleTitle} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <VehicleBrandLogo
                          brandName={rec.brand}
                          brandLogoUrl={rec.brandLogoUrl}
                          size={20}
                        />
                        <span>
                          {rec.brand} {rec.model}
                        </span>
                      </h3>

                      {/* Pricing Comparison */}
                      <div className={styles.priceComparisonRow}>
                        <div className={styles.priceCol}>
                          <span className={styles.priceLabelSmall}>Current</span>
                          <span className={styles.currentPriceNum}>
                            {formatAdminCurrency(rec.currentDailyPrice, 'EUR', 0)}/d
                          </span>
                        </div>

                        <div className={styles.priceCol}>
                          <span className={styles.priceLabelSmall}>
                            {rec.adjustmentType === 'maintain' ? 'Equilibrium' : 'AI Target'}
                          </span>
                          <span className={styles.recommendedPriceNum}>
                            {formatAdminCurrency(targetPrice, 'EUR', 0)}/d
                          </span>
                          {rec.suggestedPriceMin < rec.suggestedPriceMax && (
                            <span className={styles.recRangeSub}>
                              Band {formatAdminCurrency(rec.suggestedPriceMin, 'EUR', 0)}–{formatAdminCurrency(rec.suggestedPriceMax, 'EUR', 0)}
                            </span>
                          )}
                        </div>

                        <div>
                          <span
                            className={`${styles.shiftPill} ${
                              rec.suggestedAdjustmentPercent > 0
                                ? styles.shiftPositive
                                : rec.suggestedAdjustmentPercent < 0
                                  ? styles.shiftNegative
                                  : styles.shiftNeutral
                            }`}
                          >
                            {rec.suggestedAdjustmentPercent > 0
                              ? `+${rec.suggestedAdjustmentPercent}%`
                              : rec.suggestedAdjustmentPercent < 0
                                ? `${rec.suggestedAdjustmentPercent}%`
                                : 'Optimal'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {rec.telemetry && (
                      <div className={styles.telemetryPillsRow} aria-label="Vehicle demand metrics">
                        <span className={styles.telemetryMiniPill}>
                          {rec.telemetry.confirmedCount}W / {rec.telemetry.lostCount}L
                        </span>
                        <span className={styles.telemetryMiniPill}>
                          {rec.telemetry.occupancyPercent}% occ
                        </span>
                        <span className={styles.telemetryMiniPill}>
                          {rec.telemetry.conversionRatePercent}% conv
                        </span>
                        {rec.estimatedElasticity !== undefined && (
                          <span className={styles.telemetryMiniPill}>
                            ε={rec.estimatedElasticity}
                          </span>
                        )}
                      </div>
                    )}

                    {rec.evidence && (
                      <p className={styles.cardRationale}>{rec.evidence}</p>
                    )}

                    <div className={styles.confidenceRow}>
                      <span>
                        Confidence:{' '}
                        <strong>
                          {rec.confidenceLevel === 'high'
                            ? 'High'
                            : rec.confidenceLevel === 'moderate'
                              ? 'Moderate'
                              : 'Low'}
                        </strong>
                      </span>
                      {rec.ruleExpiredWarning ? (
                        <span className={styles.expiredRulePill}>
                          Override Ended · Review
                        </span>
                      ) : isApplied ? (
                        <span className={styles.appliedStatusPill}>
                          ✓ Active Rate {formatAdminCurrency(rec.appliedPrice || targetPrice, 'EUR', 0)}/d
                        </span>
                      ) : isDismissed ? (
                        <span className={styles.dismissedStatusPill}>
                          Dismissed
                        </span>
                      ) : null}
                    </div>

                    <div className={styles.cardFooterBtns}>
                      <button
                        type="button"
                        className={styles.btnReviewCard}
                        onClick={() => handleOpenDrawer(rec)}
                      >
                        Review
                      </button>
                      <Link
                        href={adminVehicleUrl(rec.vehicleId, { action: 'inspect' })}
                        className={styles.btnVehicleLink}
                      >
                        Dossier →
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })
          ) : (
            <div className={styles.activeEmptyCard}>
              No fleet pricing records match the current filter selection.
            </div>
          )}
        </div>

        {!loading && !analyticsError && (
          <AppPagination
            page={pagedRecommendations.page}
            totalPages={pagedRecommendations.totalPages}
            totalItems={pagedRecommendations.totalItems}
            startIndex={pagedRecommendations.startIndex}
            endIndex={pagedRecommendations.endIndex}
            itemLabel="vehicles"
            ariaLabel="Vehicle pricing recommendations pagination"
            onPageChange={setRecPage}
          />
        )}
      </section>

      {/* ==============================================================
          E. ACTIVE PRICE ADJUSTMENTS
          ============================================================== */}
      <section className={styles.section} aria-label="Active Price Adjustments">
        <div className={styles.sectionHeadingRow}>
          <div>
            <h2 className={styles.sectionTitle}>
              Active Price Adjustments
              <span className={styles.countPill}>
                {activeRules.length} Active
              </span>
            </h2>
          </div>
        </div>

        {loading && !rulesError && rules.length === 0 ? (
          <div className={styles.adjustmentsGrid} aria-busy="true" aria-label="Loading active pricing rules">
            <AppSkeleton height={116} />
            <AppSkeleton height={116} />
          </div>
        ) : rulesError ? (
          <AppErrorState
            title="Active pricing rules unavailable"
            message={rulesError}
            onRetry={() => {
              setRefreshing(true);
              void fetchAllData();
            }}
            retrying={refreshing}
          />
        ) : activeRules.length === 0 ? (
          <div className={styles.activeEmptyCard}>
            No active vehicle overrides · Standard fleet rates active.
          </div>
        ) : (
          <div className={styles.adjustmentsGrid}>
            {activeRules.map((rule) => {
              const photo = normalizeMediaUrl(rule.imageUrl);
              const delta = rule.approvedDailyPrice - rule.originalDailyPrice;
              const isRuleWindowExpired = Boolean(
                rule.endDate && rule.endDate < new Date().toISOString().slice(0, 10),
              );

              return (
                <div key={rule.ruleId} className={styles.adjustmentCard}>
                  <div className={styles.adjustmentLeft}>
                    <VehicleThumbnail
                      imageUrl={photo}
                      brandName={rule.brand}
                      modelName={rule.model}
                      variant="compact"
                      size="md"
                    />
                    <div className={styles.adjustmentInfo}>
                      <div className={styles.adjustmentTitleRow}>
                        <VehicleBrandLogo
                          brandName={rule.brand}
                          brandLogoUrl={rule.brandLogoUrl}
                          size={18}
                        />
                        <span className={styles.adjustmentVehicleName}>
                          {rule.brand} {rule.model}
                        </span>
                        <span className={styles.adjustmentPlate}>{rule.licensePlate}</span>
                        {isRuleWindowExpired && (
                          <span className={styles.expiredRulePill}>
                            Ended {rule.endDate}
                          </span>
                        )}
                      </div>

                      <div className={styles.adjustmentRateRow}>
                        <span className={styles.adjustmentCurrentPrice}>
                          {formatAdminCurrency(rule.approvedDailyPrice, 'EUR', 0)}/day
                        </span>
                        <span className={styles.adjustmentOriginalPrice}>
                          {formatAdminCurrency(rule.originalDailyPrice, 'EUR', 0)}
                        </span>
                        <span className={styles.adjustmentVariance}>
                          ({formatSignedCurrency(delta, 'EUR', 0)}/d, {rule.variancePercent > 0 ? '+' : ''}{rule.variancePercent}%)
                        </span>
                      </div>

                      <span className={styles.adjustmentPeriod}>
                        {rule.startDate && rule.endDate
                          ? `Period: ${rule.startDate} — ${rule.endDate}`
                          : `Effective from ${formatAdminDate(rule.appliedAt)} — Ongoing`}
                      </span>
                    </div>
                  </div>

                  <div className={styles.adjustmentActions}>
                    <button
                      type="button"
                      className={styles.btnViewAction}
                      onClick={() => handleOpenDrawerForRule(rule)}
                    >
                      View Details
                    </button>
                    <button
                      type="button"
                      className={styles.btnRollbackAction}
                      onClick={() => handleOpenRollback(rule)}
                    >
                      Rollback Rate
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ==============================================================
          F. COLLAPSIBLE PRICING HISTORY
          ============================================================== */}
      {historyRules.length > 0 && (
        <section className={styles.section} aria-label="Pricing History">
          <div className={styles.historySection}>
            <button
              type="button"
              className={styles.historyToggleBtn}
              onClick={() => setHistoryOpen(!historyOpen)}
              aria-expanded={historyOpen}
            >
              <span>
                Pricing History ({historyRules.length} Past Records)
              </span>
              {historyOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
            </button>

            {historyOpen && (
              <div className={styles.historyList}>
                {historyRules.map((rule) => {
                  const photo = normalizeMediaUrl(rule.imageUrl);
                  return (
                    <div key={rule.ruleId} className={styles.historyItem}>
                      <div className={styles.historyItemLeft}>
                        <VehicleThumbnail
                          imageUrl={photo}
                          brandName={rule.brand}
                          modelName={rule.model}
                          variant="compact"
                          size="sm"
                        />
                        <VehicleBrandLogo
                          brandName={rule.brand}
                          brandLogoUrl={rule.brandLogoUrl}
                          size={16}
                        />
                        <div>
                          <span className={styles.historyVehicleName}>
                            {rule.brand} {rule.model}
                          </span>
                          <span className={styles.historyPlate}>{rule.licensePlate}</span>
                        </div>
                      </div>

                      <div className={styles.historyItemRight}>
                        <div>
                          <span
                            style={{
                              color: 'var(--muted-text)',
                              fontSize: '0.8rem',
                              textDecoration: 'line-through',
                            }}
                          >
                            {formatAdminCurrency(rule.originalDailyPrice, 'EUR', 0)}
                          </span>
                          <span className={styles.historyPriceBadge} style={{ marginLeft: '0.4rem' }}>
                            {formatAdminCurrency(rule.approvedDailyPrice, 'EUR', 0)}/d
                          </span>
                          <span
                            style={{
                              marginLeft: '0.3rem',
                              fontSize: '0.78rem',
                              color: rule.variancePercent > 0 ? 'var(--admin-success-ink)' : 'var(--admin-warning-ink)',
                            }}
                          >
                            ({rule.variancePercent > 0 ? '+' : ''}{rule.variancePercent}%)
                          </span>
                        </div>

                        <span
                          className={`${styles.historyStatusBadge} ${
                            rule.status === 'rolled_back'
                              ? styles.historyStatusRolledBack
                              : styles.historyStatusActive
                          }`}
                        >
                          {formatEnumLabel(rule.status)}
                        </span>

                        <span className={styles.historyDate}>
                          {rule.rolledBackAt
                            ? `Reverted ${formatAdminDate(rule.rolledBackAt)}`
                            : `Applied ${formatAdminDate(rule.appliedAt)}`}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* ==============================================================
          G. DETAILS DRAWER ("Review Details")
          ============================================================== */}
      {drawerOpen && selectedRecommendation && (
        <RecommendationDrawer
          open={drawerOpen}
          recommendation={selectedRecommendation}
          onClose={() => {
            setDrawerOpen(false);
            replaceQueryParams({ recommendationId: null });
          }}
          onApplySuccess={fetchAllData}
          dynamicPricingEnabled={isPricingActive}
          existingRules={rules}
        />
      )}

      {/* ==============================================================
          H. MASTER SWITCH TOGGLE CONFIRMATION MODAL
          ============================================================== */}
      <AppModal
        open={toggleModalOpen}
        onClose={() => {
          setToggleModalOpen(false);
          setPendingToggleState(null);
        }}
        title={pendingToggleState ? 'Enable Dynamic Pricing?' : 'Disable Dynamic Pricing?'}
        eyebrow="Revenue Automation"
        accent={pendingToggleState ? 'gold' : 'danger'}
        size="sm"
        dismissDisabled={isToggling}
        footer={
          <>
            <AppButton
              variant="outline"
              onClick={() => {
                setToggleModalOpen(false);
                setPendingToggleState(null);
              }}
              disabled={isToggling}
            >
              Cancel
            </AppButton>
            <AppButton
              variant={pendingToggleState ? 'primary' : 'destructive'}
              onClick={handleConfirmToggle}
              isLoading={isToggling}
              loadingLabel="Updating..."
            >
              {pendingToggleState ? 'Confirm Enable' : 'Confirm Disable'}
            </AppButton>
          </>
        }
      >
        <div style={{ display: 'grid', gap: '12px' }}>
          <p className={styles.modalText} style={{ margin: 0 }}>
            {pendingToggleState
              ? 'Applies seasonal, weekend & approved rules.'
              : 'Reverts all quotes to baseline catalog rates.'}
          </p>
        </div>
      </AppModal>

      {/* ==============================================================
          I. ROLLBACK CONFIRMATION MODAL
          ============================================================== */}
      <AppModal
        open={Boolean(rollbackModalOpen && targetRollbackRule)}
        onClose={() => {
          setRollbackModalOpen(false);
          setTargetRollbackRule(null);
        }}
        title="Rollback Price Rule"
        eyebrow={targetRollbackRule?.licensePlate}
        accent="danger"
        size="sm"
        dismissDisabled={rollbackLoading}
        footer={
          <>
            <AppButton
              variant="outline"
              onClick={() => {
                setRollbackModalOpen(false);
                setTargetRollbackRule(null);
              }}
              disabled={rollbackLoading}
            >
              Cancel
            </AppButton>
            <AppButton
              variant="destructive"
              onClick={() => void handleConfirmRollback()}
              isLoading={rollbackLoading}
              loadingLabel="Rolling back..."
            >
              Confirm Rollback
            </AppButton>
          </>
        }
      >
        {targetRollbackRule && (
          <div style={{ display: 'grid', gap: '14px' }}>
            <p className={styles.modalText} style={{ margin: 0 }}>
              Restore{' '}
              <strong>
                {targetRollbackRule.brand} {targetRollbackRule.model}
              </strong>{' '}
              to{' '}
              <strong>{formatAdminCurrency(targetRollbackRule.originalDailyPrice, 'EUR', 0)}/d</strong>?
            </p>

            <div className={styles.fieldGroup} style={{ margin: 0 }}>
              <label htmlFor="unified-rollback-reason-input" className={styles.fieldLabel}>
                Rollback Reason
              </label>
              <input
                id="unified-rollback-reason-input"
                type="text"
                className={styles.textInput}
                value={rollbackReason}
                onChange={(e) => setRollbackReason(e.target.value)}
              />
            </div>
          </div>
        )}
      </AppModal>
    </div>
  );
}
