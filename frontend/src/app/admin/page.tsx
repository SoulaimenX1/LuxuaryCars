import { resolveAccessToken } from '@/lib/server-auth';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import {
    AlertCircle,
    ArrowRight,
    ArrowUpRight,
    CalendarCheck,
    Car,
    CheckCircle2,
    Clock,
    CreditCard,
    TrendingUp,
    Users,
} from 'lucide-react';

import { buildApiUrl } from '@/lib/api';
import { adminReservationUrl, adminVehicleUrl } from '@/lib/deep-links';
import { formatAdminCurrency, formatEnumLabel } from '@/lib/admin-utils';
import { AppErrorState } from '@/components/ui';
import VehicleIdentity from '@/components/vehicles/VehicleIdentity';
import {
    DashboardHeaderControls,
    DashboardTelemetryChart,
} from './DashboardClientWidgets';
import styles from './admin.module.css';

export const metadata: Metadata = {
    title: 'Executive Console — LuxuryCars Admin',
    description: 'Executive luxury car rental operational control centre and telemetry dashboard.',
    robots: {
        index: false,
        follow: false,
    },
};

interface BaseSummary {
    vehicles: {
        total: number;
        byStatus: Record<string, number>;
    };
    reservations: {
        total: number;
        byStatus: Record<string, number>;
    };
    customers: {
        total: number;
    };
}

interface PeriodComparisonMetric {
    current: number;
    previous: number;
    deltaAbsolute: number;
    deltaPercent: number | null;
}

interface FinancialsData {
    currency: 'EUR';
    collectedRevenueEur: number;
    verifiedStripeRevenueEur: number;
    verifiedManualRevenueEur: number;
    contractedRevenueEur: number;
    pendingPipelineEur: number;
    refundedEur?: number;
    depositsHeldEur: number;
    averageRentalValueEur: number | null;
    averageRentalDurationDays: number | null;
    comparisons?: {
        collectedRevenue: PeriodComparisonMetric;
        contractedRevenue: PeriodComparisonMetric;
        reservationsCount: PeriodComparisonMetric;
        confirmedReservationsCount: PeriodComparisonMetric;
    };
}

interface ReservationAnalyticsData {
    totalInPeriod: number;
    byStatusInPeriod: Record<string, number>;
    confirmedOrCompletedCount: number;
    pendingCount: number;
    awaitingPaymentCount: number;
    conversionRatePercent: number | null;
    cancellationRatePercent: number | null;
}

interface TimeSeriesPoint {
    bucket: string;
    label: string;
    collectedRevenueEur: number;
    contractedRevenueEur: number;
    pendingRevenueEur: number;
    reservationsCount: number;
    confirmedCount: number;
    cancelledCount: number;
}

interface UpcomingReservation {
    reservationNumber: string;
    vehicleId?: string | null;
    brandId?: string | null;
    brandName?: string | null;
    modelName?: string | null;
    brandLogoUrl?: string | null;
    imageUrl?: string | null;
    vehicleLabel: string;
    categoryName: string;
    status: string;
    pickupAt: string;
    returnAt: string;
    rentalDays: number;
    totalAmountEur: number;
    depositAmountEur: number;
    agencyName: string | null;
}

interface OperationalHighlight {
    id: string;
    severity: 'info' | 'warning' | 'positive';
    title: string;
    detail: string;
    metricValue: string;
}

interface VehiclePerformance {
    vehicleId: string;
    brandName: string;
    modelName: string;
    brandLogoUrl?: string | null;
    imageUrl?: string | null;
    categoryName: string;
    status: string;
    totalReservations: number;
    confirmedReservations: number;
    collectedRevenueEur: number;
}

interface AgencyPerformanceItem {
    locationId: string;
    code: string;
    name: string;
    city: string;
    assignedVehiclesCount: number;
    reservationsCount: number;
    confirmedCount: number;
    collectedRevenueEur: number;
    contractedRevenueEur: number;
}

interface IntelligenceReport {
    generatedAt: string;
    period?: {
        from: string;
        to: string;
        daysCount: number;
        granularity: string;
    };
    systemSnapshot: BaseSummary;
    financials: FinancialsData;
    reservations: ReservationAnalyticsData;
    timeSeries: TimeSeriesPoint[];
    fleetUtilization: {
        activeFleetCount: number;
        maintenanceFleetCount: number;
        overallUtilizationRatePercent: number | null;
        topRevenueVehicles: VehiclePerformance[];
    };
    agencies?: AgencyPerformanceItem[];
    upcomingReservations: UpcomingReservation[];
    operationalHighlights: OperationalHighlight[];
}

interface DynamicPricingStatus {
    enabled: boolean;
    source: string;
    updatedAt: string;
    updatedBy?: string;
    activeRules?: Record<string, unknown>;
}

interface LoadedDashboardState {
    summary: BaseSummary;
    intelligence: IntelligenceReport | null;
    intelligenceDegraded: boolean;
    pricing: DynamicPricingStatus | null;
    pricingDegraded: boolean;
}

function formatCurrency(amountEur: number | null | undefined, digits = 0): string {
    if (typeof amountEur !== 'number' || !Number.isFinite(amountEur)) return '—';
    return formatAdminCurrency(amountEur, 'EUR', digits);
}

function formatPercent(val: number | null | undefined): string {
    if (typeof val !== 'number' || !Number.isFinite(val)) return '—';
    return `${val.toFixed(1)}%`;
}

function formatDeltaBadge(metric?: PeriodComparisonMetric | null): string | null {
    if (!metric || metric.deltaPercent === null || !Number.isFinite(metric.deltaPercent)) {
        return null;
    }
    const rounded = metric.deltaPercent.toFixed(1);
    return metric.deltaPercent >= 0 ? `+${rounded}% vs prior` : `${rounded}% vs prior`;
}

const SHORT_MONTH_DAY_FMT = new Intl.DateTimeFormat('en-GB', { month: 'short', day: 'numeric' });

function formatDateRange(pickupIso: string, returnIso: string): string {
    try {
        const p = new Date(pickupIso);
        const r = new Date(returnIso);
        return `${SHORT_MONTH_DAY_FMT.format(p)} – ${SHORT_MONTH_DAY_FMT.format(r)}`;
    } catch {
        return 'Dates unconfirmed';
    }
}

function formatStatusLabel(raw: string): { label: string; styleClass: string } {
    switch (raw.toLowerCase()) {
        case 'pending':
            return { label: 'Pending Review', styleClass: styles.badgePending };
        case 'awaiting_payment':
            return { label: 'Awaiting Payment', styleClass: styles.badgePayment };
        case 'active_rental':
            return { label: 'Active on Road', styleClass: styles.badgeActive };
        case 'converted':
            return { label: 'Rental Active', styleClass: styles.badgeActive };
        case 'confirmed':
            return { label: 'Confirmed', styleClass: styles.badgeConfirmed };
        case 'completed':
            return { label: 'Completed', styleClass: styles.badgeCompleted };
        case 'cancelled':
        case 'cancelled_unpaid':
            return { label: 'Cancelled', styleClass: styles.badgeCancelled };
        case 'rejected':
            return { label: 'Rejected', styleClass: styles.badgeRejected };
        case 'no_show':
            return { label: 'No Show', styleClass: styles.badgeRejected };
        default:
            return { label: formatEnumLabel(raw), styleClass: styles.badgeNeutral };
    }
}

function resolveHighlightHref(highlight: OperationalHighlight): string {
    const key = `${highlight.id} ${highlight.title}`.toLowerCase();
    if (key.includes('maintenance') || key.includes('fleet')) {
        return key.includes('maintenance') ? '/admin/maintenance' : '/admin/vehicles';
    }
    if (key.includes('payment') || key.includes('revenue') || key.includes('deposit')) {
        return '/admin/finance?tab=requests';
    }
    if (key.includes('overdue') || key.includes('return')) {
        return '/admin/rentals?filter=overdue';
    }
    if (key.includes('pending') || key.includes('approval') || key.includes('risk')) {
        return '/admin/reservations?status=pending';
    }
    return '/admin/reservations';
}

function buildIsoDateOffset(daysOffset: number): string {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() + daysOffset);
    return d.toISOString().slice(0, 10);
}

async function fetchDashboardData(windowDays: 7 | 30 | 90): Promise<LoadedDashboardState> {
    const token = await resolveAccessToken();
    if (!token) {
        redirect('/login');
    }

    const headers = {
        Authorization: `Bearer ${token}`,
        'Cache-Control': 'no-store',
    };

    const toDate = buildIsoDateOffset(0);
    const fromDate = buildIsoDateOffset(-(windowDays - 1));
    const granularity = windowDays === 90 ? 'week' : 'day';
    const intelligenceQs = new URLSearchParams({
        from: fromDate,
        to: toDate,
        granularity,
    }).toString();

    const [summaryRes, intelligenceRes, pricingRes] = await Promise.allSettled([
        fetch(buildApiUrl('/dashboard/admin'), { headers, cache: 'no-store' }),
        fetch(buildApiUrl(`/dashboard/admin/intelligence?${intelligenceQs}`), {
            headers,
            cache: 'no-store',
        }),
        fetch(buildApiUrl('/admin/pricing/status'), { headers, cache: 'no-store' }),
    ]);

    if (summaryRes.status !== 'fulfilled' || !summaryRes.value.ok) {
        if (summaryRes.status === 'fulfilled' && summaryRes.value.status === 401) {
            redirect('/login');
        }
        if (summaryRes.status === 'fulfilled' && summaryRes.value.status === 403) {
            redirect('/account');
        }
        throw new Error('Unable to load authoritative system snapshot.');
    }

    const summary: BaseSummary = await summaryRes.value.json();

    let intelligence: IntelligenceReport | null = null;
    let intelligenceDegraded = false;
    if (intelligenceRes.status === 'fulfilled' && intelligenceRes.value.ok) {
        try {
            intelligence = await intelligenceRes.value.json();
        } catch {
            intelligence = null;
            intelligenceDegraded = true;
        }
    } else {
        intelligenceDegraded = true;
    }

    let pricing: DynamicPricingStatus | null = null;
    let pricingDegraded = false;
    if (pricingRes.status === 'fulfilled' && pricingRes.value.ok) {
        try {
            pricing = await pricingRes.value.json();
        } catch {
            pricing = null;
            pricingDegraded = true;
        }
    } else {
        pricingDegraded = true;
    }

    return { summary, intelligence, intelligenceDegraded, pricing, pricingDegraded };
}

export default async function AdminDashboardPage({
    searchParams,
}: {
    searchParams?: Promise<{ days?: string }>;
}) {
    const resolvedSearch = searchParams ? await searchParams : {};
    const parsedDays = Number(resolvedSearch?.days);
    const windowDays: 7 | 30 | 90 =
        parsedDays === 7 || parsedDays === 90 ? parsedDays : 30;

    let data: LoadedDashboardState;
    try {
        data = await fetchDashboardData(windowDays);
    } catch (err: unknown) {
        return (
            <main className={styles.executiveWorkspace}>
                <AppErrorState
                    title="Executive Dashboard Unavailable"
                    message={err instanceof Error ? err.message : 'Telemetry service unavailable'}
                    action={
                        <Link href="/admin" className={styles.retryBtn}>
                            Refresh Console
                        </Link>
                    }
                />
            </main>
        );
    }

    const { summary, intelligence, intelligenceDegraded, pricing, pricingDegraded } = data;

    const vehiclesTotal = summary.vehicles.total;
    const vehiclesActive = summary.vehicles.byStatus.active ?? 0;
    const vehiclesReserve = summary.vehicles.byStatus.inactive ?? 0;
    const vehiclesMaintenance = summary.vehicles.byStatus.maintenance ?? 0;

    const resTotal = summary.reservations.total;
    const resByStatus = summary.reservations.byStatus;
    const resPending = resByStatus.pending ?? 0;
    const resAwaitingPayment = resByStatus.awaiting_payment ?? 0;
    const resActiveRental = (resByStatus.active_rental ?? 0) + (resByStatus.converted ?? 0);
    const resConfirmed = resByStatus.confirmed ?? 0;
    const resCompleted = resByStatus.completed ?? 0;
    const resCancelled =
        (resByStatus.cancelled ?? 0) +
        (resByStatus.cancelled_unpaid ?? 0) +
        (resByStatus.expired ?? 0) +
        (resByStatus.no_show ?? 0);
    const resRejected = resByStatus.rejected ?? 0;
    const urgentActionsCount = resPending + resAwaitingPayment;

    const customersTotal = summary.customers.total;

    const financials = intelligence?.financials;
    const collectedRevenue = financials?.collectedRevenueEur ?? null;
    const contractedRevenue = financials?.contractedRevenueEur ?? null;
    const pendingPipeline = financials?.pendingPipelineEur ?? null;
    const depositsHeld = financials?.depositsHeldEur ?? null;
    const conversionRate = intelligence?.reservations.conversionRatePercent ?? null;
    const utilizationRate = intelligence?.fleetUtilization?.overallUtilizationRatePercent ?? null;

    const periodTotalBookings = intelligence?.reservations.totalInPeriod ?? null;
    const periodConfirmedBookings = intelligence?.reservations.confirmedOrCompletedCount ?? null;
    const revenueDelta = formatDeltaBadge(financials?.comparisons?.collectedRevenue);
    const bookingsDelta = formatDeltaBadge(financials?.comparisons?.reservationsCount);

    const timeSeries = intelligence?.timeSeries ?? [];
    const hasTimeSeriesData = timeSeries.length > 0;
    const upcomingList = intelligence?.upcomingReservations ?? [];

    const totalStatusItems = Math.max(resTotal, 1);
    const statusSegments = [
        { label: 'Completed', count: resCompleted, bg: 'var(--admin-success-ink, var(--success))' },
        { label: 'Active Rental', count: resActiveRental, bg: 'var(--info-text, #2563eb)' },
        { label: 'Confirmed', count: resConfirmed, bg: 'var(--gold-text)' },
        { label: 'Pending Review', count: resPending, bg: 'var(--champagne)' },
        { label: 'Awaiting Payment', count: resAwaitingPayment, bg: 'var(--admin-warning-ink)' },
        { label: 'Cancelled / Expired', count: resCancelled, bg: 'var(--line-strong)' },
        { label: 'Rejected', count: resRejected, bg: 'var(--admin-danger-ink, var(--danger))' },
    ].filter((s) => s.count > 0);

    const isPricingActive = Boolean(pricing?.enabled);
    const activeRuleLabels = Object.entries(pricing?.activeRules ?? {})
        .filter(([, enabled]) => Boolean(enabled))
        .map(([key]) => formatEnumLabel(key));

    const primaryAgency = intelligence?.agencies?.[0];

    return (
        <main className={styles.executiveWorkspace}>
            <header className={styles.executiveHeader}>
                <div className={styles.headerTitleBlock}>
                    {primaryAgency && (
                        <div className={styles.headerEyebrowRow}>
                            <span className={styles.headerAgency}>{`${primaryAgency.name} · ${primaryAgency.city}`}</span>
                        </div>
                    )}

                    <h1 className={styles.executiveTitle}>
                        Executive <em>Overview</em>
                    </h1>
                </div>

                <div className={styles.headerActionPills}>
                    <DashboardHeaderControls
                        windowDays={windowDays}
                        upcomingReservations={upcomingList}
                    />
                </div>
            </header>

            {(intelligenceDegraded || pricingDegraded) && (
                <section className={styles.degradedTelemetryBanner} role="status">
                    <AlertCircle size={16} aria-hidden="true" />
                    <span>Telemetry offline · baseline counts only.</span>
                </section>
            )}

            <section className={styles.pricingBannerCard} aria-label="Dynamic Pricing Status">
                <div className={styles.pricingBannerLeft}>
                    <div className={`${styles.pricingIconRing} ${isPricingActive ? styles.ringActive : styles.ringInactive}`}>
                        <TrendingUp size={18} />
                    </div>

                    <div className={styles.pricingBannerInfo}>
                        <div className={styles.pricingBadgeRow}>
                            <span className={styles.pricingSectionLabel}>PRICING ENGINE</span>
                            {pricingDegraded ? (
                                <span className={styles.pricingPillInactive}>
                                    <span className={styles.neutralDot} /> UNAVAILABLE
                                </span>
                            ) : isPricingActive ? (
                                <span className={styles.pricingPillActive}>
                                    <span className={styles.liveStatusDot} /> LIVE
                                </span>
                            ) : (
                                <span className={styles.pricingPillInactive}>
                                    <span className={styles.neutralDot} /> STANDARD
                                </span>
                            )}
                        </div>

                        <div className={styles.pricingRuleTags}>
                            {isPricingActive && activeRuleLabels.length > 0 ? (
                                activeRuleLabels.map((ruleName) => (
                                    <span key={ruleName}>{ruleName}</span>
                                ))
                            ) : (
                                <span>Standard rates</span>
                            )}
                        </div>
                    </div>
                </div>

                <div className={styles.pricingBannerRight}>
                    <Link href="/admin/pricing" className={styles.pricingConfigureBtn}>
                        <span>Pricing</span>
                        <ArrowRight size={14} />
                    </Link>
                </div>
            </section>

            <section className={styles.metricsGrid} aria-label="Executive Key Performance Indicators">
                <Link href="/admin/vehicles" className={styles.kpiCard}>
                    <div className={styles.kpiCardHeader}>
                        <span className={styles.kpiCategory}>FLEET</span>
                        <div className={styles.kpiIconBox}>
                            <Car size={16} />
                        </div>
                    </div>
                    <div className={styles.kpiPrimaryRow}>
                        <strong className={styles.kpiValue}>{vehiclesActive}</strong>
                        <span className={styles.kpiTotal}>/ {vehiclesTotal}</span>
                    </div>
                    <div className={styles.kpiFooter}>
                        <span className={styles.kpiContext}>
                            {vehiclesReserve} res · {vehiclesMaintenance} maint
                        </span>
                        <span className={styles.kpiLinkArrow}>
                            <ArrowRight size={12} />
                        </span>
                    </div>
                </Link>

                <Link href="/admin/reservations" className={styles.kpiCard}>
                    <div className={styles.kpiCardHeader}>
                        <span className={styles.kpiCategory}>BOOKINGS</span>
                        <div className={styles.kpiIconBox}>
                            <CalendarCheck size={16} />
                        </div>
                    </div>
                    <div className={styles.kpiPrimaryRow}>
                        <strong className={styles.kpiValue}>{resTotal}</strong>
                        <span className={styles.kpiMetaLabel}>
                            {bookingsDelta ?? `${windowDays}d: ${periodTotalBookings ?? '—'}`}
                        </span>
                    </div>
                    <div className={styles.kpiFooter}>
                        <span className={styles.kpiContext}>
                            {resConfirmed + resCompleted + resActiveRental} confirmed · {formatPercent(conversionRate)}
                        </span>
                        <span className={styles.kpiLinkArrow}>
                            <ArrowRight size={12} />
                        </span>
                    </div>
                </Link>

                <Link
                    href="/admin/reservations?status=pending"
                    className={`${styles.kpiCard} ${urgentActionsCount > 0 ? styles.kpiCardAlert : ''}`}
                    title="Pending reservations"
                >
                    <div className={styles.kpiCardHeader}>
                        <span className={styles.kpiCategory}>PENDING</span>
                        <div className={`${styles.kpiIconBox} ${urgentActionsCount > 0 ? styles.kpiIconAlert : ''}`}>
                            <AlertCircle size={16} />
                        </div>
                    </div>
                    <div className={styles.kpiPrimaryRow}>
                        <strong className={styles.kpiValue}>{urgentActionsCount}</strong>
                        <span className={styles.kpiMetaLabel}>queue</span>
                    </div>
                    <div className={styles.kpiFooter}>
                        <span className={styles.kpiContext}>
                            {resPending} approval · {resAwaitingPayment} payment
                        </span>
                        <span className={styles.kpiLinkArrow}>
                            <ArrowRight size={12} />
                        </span>
                    </div>
                </Link>

                <Link
                    href="/admin/finance?tab=transactions"
                    className={styles.kpiCard}
                    title="View verified revenue and transactions in Finance"
                >
                    <div className={styles.kpiCardHeader}>
                        <span className={styles.kpiCategory}>VERIFIED REVENUE ({windowDays}D)</span>
                        <div className={styles.kpiIconBox}>
                            <CreditCard size={16} />
                        </div>
                    </div>
                    <div className={styles.kpiPrimaryRow}>
                        <strong className={styles.kpiValue}>{formatCurrency(collectedRevenue)}</strong>
                        {revenueDelta && <span className={styles.kpiMetaLabel}>{revenueDelta}</span>}
                    </div>
                    <div className={styles.kpiFooter}>
                        <span className={styles.kpiContext}>
                            Stripe: {formatCurrency(financials?.verifiedStripeRevenueEur)} · Counter: {formatCurrency(financials?.verifiedManualRevenueEur)}
                        </span>
                        <span className={styles.kpiLinkArrow}>
                            <ArrowRight size={12} />
                        </span>
                    </div>
                </Link>

                <Link href="/admin/finance" className={styles.kpiCard}>
                    <div className={styles.kpiCardHeader}>
                        <span className={styles.kpiCategory}>CONTRACTED VALUE ({windowDays}D)</span>
                        <div className={styles.kpiIconBox}>
                            <TrendingUp size={16} />
                        </div>
                    </div>
                    <div className={styles.kpiPrimaryRow}>
                        <strong className={styles.kpiValue}>{formatCurrency(contractedRevenue)}</strong>
                    </div>
                    <div className={styles.kpiFooter}>
                        <span className={styles.kpiContext}>
                            + {formatCurrency(pendingPipeline)} pipeline · {formatCurrency(depositsHeld)} deposits held
                        </span>
                        <span className={styles.kpiLinkArrow}>
                            <ArrowRight size={12} />
                        </span>
                    </div>
                </Link>

                <Link href="/admin/customers" className={styles.kpiCard}>
                    <div className={styles.kpiCardHeader}>
                        <span className={styles.kpiCategory}>CUSTOMER ACCOUNTS</span>
                        <div className={styles.kpiIconBox}>
                            <Users size={16} />
                        </div>
                    </div>
                    <div className={styles.kpiPrimaryRow}>
                        <strong className={styles.kpiValue}>{customersTotal}</strong>
                        <span className={styles.kpiMetaLabel}>registered clients</span>
                    </div>
                    <div className={styles.kpiFooter}>
                        <span className={styles.kpiContext}>
                            {periodTotalBookings !== null
                                ? `${periodTotalBookings} bookings in last ${windowDays} days`
                                : 'Inspect CRM profiles & licences'}
                        </span>
                        <span className={styles.kpiLinkArrow}>
                            <ArrowRight size={12} />
                        </span>
                    </div>
                </Link>
            </section>

            <section className={styles.chartsSplitGrid} aria-label="Authoritative Charts">
                <div className={styles.chartPanel}>
                    <div className={styles.chartPanelHeader}>
                        <div>
                            <h2 className={styles.panelTitle}>{windowDays}-Day Activity &amp; Demand Curve</h2>
                        </div>
                        <Link
                            href="/admin/pricing#insights"
                            className={styles.chartHeaderBadgeLink}
                            title="Open Pricing & Intelligence"
                        >
                            <span>{windowDays} Days Tracked</span>
                            <ArrowUpRight size={12} />
                        </Link>
                    </div>

                    {hasTimeSeriesData ? (
                        <div className={styles.svgChartContainer}>
                            <DashboardTelemetryChart
                                timeSeries={timeSeries}
                                windowDays={windowDays}
                            />

                            <div className={styles.chartDateAxis}>
                                <span>{timeSeries[0]?.label ?? 'Start'}</span>
                                <span>{timeSeries[Math.floor(timeSeries.length / 2)]?.label ?? 'Mid'}</span>
                                <span>{timeSeries[timeSeries.length - 1]?.label ?? 'Latest'}</span>
                            </div>

                            <div className={styles.chartSummaryFooter}>
                                <div className={styles.chartSummaryItem}>
                                    <span className={styles.summaryLabel}>{windowDays}-DAY BOOKINGS</span>
                                    <strong className={styles.summaryVal}>
                                        {periodTotalBookings !== null ? periodTotalBookings : '—'}
                                    </strong>
                                </div>
                                <div className={styles.chartSummaryItem}>
                                    <span className={styles.summaryLabel}>CONFIRMED ({windowDays}D)</span>
                                    <strong className={styles.summaryVal}>
                                        {periodConfirmedBookings !== null ? periodConfirmedBookings : '—'}
                                    </strong>
                                </div>
                                <div className={styles.chartSummaryItem}>
                                    <span className={styles.summaryLabel}>COLLECTED ({windowDays}D)</span>
                                    <strong className={styles.summaryVal}>{formatCurrency(collectedRevenue)}</strong>
                                </div>
                                <div className={styles.chartSummaryItem}>
                                    <span className={styles.summaryLabel}>AVG. RENTAL VALUE</span>
                                    <strong className={styles.summaryVal}>
                                        {formatCurrency(financials?.averageRentalValueEur, 2)}
                                    </strong>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className={styles.sparseState}>
                            <Clock size={20} />
                            <span>Telemetry history currently sparse. Recording live bookings.</span>
                        </div>
                    )}
                </div>

                <div className={styles.chartPanel}>
                    <div className={styles.chartPanelHeader}>
                        <div>
                            <h2 className={styles.panelTitle}>Reservation Status Distribution</h2>
                        </div>
                        <Link
                            href="/admin/reservations"
                            className={styles.chartHeaderBadgeLink}
                            title="Open All Reservations"
                        >
                            <span>{resTotal} Total Bookings</span>
                            <ArrowUpRight size={12} />
                        </Link>
                    </div>

                    <div className={styles.distributionBarContainer} role="progressbar" aria-label="Status Distribution">
                        {statusSegments.map((seg) => {
                            const pct = ((seg.count / totalStatusItems) * 100).toFixed(1);
                            return (
                                <div
                                    key={seg.label}
                                    className={styles.distributionBarSegment}
                                    style={{ width: `${pct}%`, backgroundColor: seg.bg }}
                                    title={`${seg.label}: ${seg.count} (${pct}%)`}
                                />
                            );
                        })}
                    </div>

                    <div className={styles.statusLegendRoster}>
                        {statusSegments.map((seg) => {
                            const pct = ((seg.count / totalStatusItems) * 100).toFixed(1);
                            return (
                                <div key={seg.label} className={styles.legendRow}>
                                    <div className={styles.legendRowLeft}>
                                        <span className={styles.legendDot} style={{ backgroundColor: seg.bg }} />
                                        <span className={styles.legendName}>{seg.label}</span>
                                    </div>
                                    <div className={styles.legendRowRight}>
                                        <strong className={styles.legendCount}>{seg.count}</strong>
                                        <span className={styles.legendPct}>({pct}%)</span>
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    <div className={styles.conversionFooter}>
                        <div className={styles.conversionBox}>
                            <CheckCircle2 size={15} className={styles.successIcon} />
                            <div>
                                <span className={styles.convLabel}>CONVERSION ({windowDays}D)</span>
                                <strong className={styles.convValue}>{formatPercent(conversionRate)}</strong>
                            </div>
                        </div>

                        <div className={styles.conversionBox}>
                            <AlertCircle size={15} className={styles.warningIcon} />
                            <div>
                                <span className={styles.convLabel}>CANCELLATION ({windowDays}D)</span>
                                <strong className={styles.convValue}>
                                    {formatPercent(intelligence?.reservations.cancellationRatePercent)}
                                </strong>
                            </div>
                        </div>

                        {utilizationRate !== null && (
                            <div className={styles.conversionBox}>
                                <Car size={15} className={styles.neutralIcon} />
                                <div>
                                    <span className={styles.convLabel}>UTILIZATION ({windowDays}D)</span>
                                    <strong className={styles.convValue}>{formatPercent(utilizationRate)}</strong>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </section>

            <section className={styles.operationalGrid} aria-label="Operational Actions & Roster">
                <div className={styles.actionPanel}>
                    <div className={styles.actionPanelHeader}>
                        <div>
                            <h2 className={styles.panelTitle}>Recent &amp; Upcoming Bookings</h2>
                        </div>
                        <Link href="/admin/reservations" className={styles.panelHeaderLink}>
                            <span>View All ({resTotal})</span>
                            <ArrowRight size={13} />
                        </Link>
                    </div>

                    {upcomingList.length > 0 ? (
                        <div className={styles.bookingsTableWrapper}>
                            <table className={styles.bookingsTable}>
                                <thead>
                                    <tr>
                                        <th scope="col">REFERENCE</th>
                                        <th scope="col">VEHICLE</th>
                                        <th scope="col">RENTAL DATES</th>
                                        <th scope="col" className={styles.thRight}>AMOUNT</th>
                                        <th scope="col" className={styles.thRight}>STATUS</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {upcomingList.slice(0, 8).map((booking) => {
                                        const badge = formatStatusLabel(booking.status);
                                        const inspectUrl = adminReservationUrl({
                                            focus: booking.reservationNumber,
                                        });
                                        return (
                                            <tr key={booking.reservationNumber} className={styles.bookingRow}>
                                                <td className={styles.tdRef} data-label="Reference">
                                                    <Link
                                                        href={inspectUrl}
                                                        className={styles.refLink}
                                                        title={`Inspect reservation ${booking.reservationNumber}`}
                                                    >
                                                        {booking.reservationNumber}
                                                    </Link>
                                                </td>
                                                <td data-label="Vehicle">
                                                    <div className={styles.tdVehicle}>
                                                        <VehicleIdentity
                                                            vehicleId={booking.vehicleId}
                                                            brandName={booking.brandName}
                                                            modelName={booking.modelName}
                                                            vehicleName={booking.vehicleLabel}
                                                            brandLogoUrl={booking.brandLogoUrl}
                                                            imageUrl={booking.imageUrl}
                                                            categoryName={booking.categoryName}
                                                            variant="compact"
                                                            size="sm"
                                                            href={
                                                                booking.vehicleId
                                                                    ? adminVehicleUrl(booking.vehicleId, { action: 'inspect' })
                                                                    : inspectUrl
                                                            }
                                                            showUnavailableText={false}
                                                        />
                                                    </div>
                                                </td>
                                                <td className={styles.tdDates} data-label="Rental Dates">
                                                    <span>{formatDateRange(booking.pickupAt, booking.returnAt)}</span>
                                                    <span className={styles.tdDuration}>({booking.rentalDays} days)</span>
                                                </td>
                                                <td className={styles.tdRight} data-label="Amount">
                                                    <div className={styles.tdAmount}>
                                                        <strong>{formatCurrency(booking.totalAmountEur, 2)}</strong>
                                                        <span>Dep: {formatCurrency(booking.depositAmountEur, 0)}</span>
                                                    </div>
                                                </td>
                                                <td className={`${styles.tdStatus} ${styles.thRight}`} data-label="Status">
                                                    <Link
                                                        href={inspectUrl}
                                                        className={styles.statusBadgeLink}
                                                        title={`Inspect reservation ${booking.reservationNumber}`}
                                                    >
                                                        <span className={`${styles.tableBadge} ${badge.styleClass}`}>
                                                            {badge.label}
                                                        </span>
                                                    </Link>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <div className={styles.emptyBookings}>
                            <Clock size={24} />
                            <p>No upcoming bookings.</p>
                            <Link href="/admin/reservations" className={styles.emptyLink}>
                                Reservations →
                            </Link>
                        </div>
                    )}
                </div>

                <div className={styles.actionPanel}>
                    <div className={styles.actionPanelHeader}>
                        <div>
                            <h2 className={styles.panelTitle}>Risk &amp; Actions</h2>
                        </div>
                        <Link
                            href="/admin/reservations?status=pending"
                            className={styles.panelHeaderBadgeLink}
                            title="Pending actions"
                        >
                            {urgentActionsCount} Pending
                        </Link>
                    </div>

                    <div className={styles.highlightsContainer}>
                        {intelligence?.operationalHighlights && intelligence.operationalHighlights.length > 0 ? (
                            intelligence.operationalHighlights.map((hl) => (
                                <Link
                                    key={hl.id}
                                    href={resolveHighlightHref(hl)}
                                    className={`${styles.highlightCard} ${styles.highlightCardLink} ${
                                        hl.severity === 'warning'
                                            ? styles.hlWarning
                                            : hl.severity === 'positive'
                                              ? styles.hlPositive
                                              : styles.hlInfo
                                    }`}
                                >
                                    <div className={styles.hlHeader}>
                                        <span className={styles.hlTitle}>{hl.title}</span>
                                        <span className={styles.hlMetric}>{hl.metricValue}</span>
                                    </div>
                                    <p className={styles.hlDetail}>{hl.detail}</p>
                                </Link>
                            ))
                        ) : (
                            <div className={`${styles.highlightCard} ${styles.hlInfo}`}>
                                <span className={styles.hlTitle}>No alerts</span>
                                <p className={styles.hlDetail}>No pending items.</p>
                            </div>
                        )}
                    </div>

                    <div className={styles.quickActionNav}>
                        <div className={styles.quickNavGrid}>
                            <Link
                                href="/admin/reservations?status=pending"
                                className={styles.quickNavBtn}
                            >
                                <span>Pending Approvals</span>
                                <ArrowRight size={13} />
                            </Link>
                            <Link
                                href="/admin/rentals"
                                className={styles.quickNavBtn}
                            >
                                <span>Active Rentals</span>
                                <ArrowRight size={13} />
                            </Link>
                            <Link
                                href="/admin/returns"
                                className={styles.quickNavBtn}
                            >
                                <span>Returns &amp; Deposits</span>
                                <ArrowRight size={13} />
                            </Link>
                            <Link
                                href="/admin/finance?tab=requests"
                                className={styles.quickNavBtn}
                            >
                                <span>Payment Holds Queue</span>
                                <ArrowRight size={13} />
                            </Link>
                            <Link
                                href="/admin/availability"
                                className={styles.quickNavBtn}
                            >
                                <span>Availability Grid</span>
                                <ArrowRight size={13} />
                            </Link>
                            <Link
                                href="/admin/settings"
                                className={styles.quickNavBtn}
                            >
                                <span>Settings &amp; Security</span>
                                <ArrowRight size={13} />
                            </Link>
                        </div>
                    </div>
                </div>
            </section>
        </main>
    );
}
