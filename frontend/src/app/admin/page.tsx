import { resolveAccessToken } from '@/lib/server-auth';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import {
    ArrowRight,
    ArrowUpRight,
    Car,
    CheckCircle2,
    Clock,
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
import dash from './dashboard.module.css';

export const metadata: Metadata = {
    title: 'Dashboard — LuxuryCars Admin',
    description: 'What needs attention today, and how the business is doing.',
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
    deposits?: {
        overdue: number;
        holdDays: number;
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

interface LoadedDashboardState {
    summary: BaseSummary;
    intelligence: IntelligenceReport | null;
    intelligenceDegraded: boolean;
    /** null = la liste des locations n'a pas pu être lue. */
    rentals: ActiveRental[] | null;
    /** null = les paiements au showroom n'ont pas pu être lus. */
    paymentRequests: number | null;
}

interface ActiveRental {
    status: string;
    isOverdue: boolean;
    expectedReturnAt: string;
}

async function readJson(result: PromiseSettledResult<Response>): Promise<unknown> {
    if (result.status !== 'fulfilled' || !result.value.ok) return null;
    try {
        return await result.value.json();
    } catch {
        return null;
    }
}

const SHOWROOM_DAY_FMT = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Budapest' });

function isDueToday(iso: string): boolean {
    const date = new Date(iso);
    return (
        !Number.isNaN(date.getTime()) &&
        SHOWROOM_DAY_FMT.format(date) === SHOWROOM_DAY_FMT.format(new Date())
    );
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
    return metric.deltaPercent >= 0 ? `${rounded}% more than before` : `${Math.abs(metric.deltaPercent).toFixed(1)}% less than before`;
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
            return { label: 'Needs approval', styleClass: styles.badgePending };
        case 'awaiting_payment':
            return { label: 'Waiting for payment', styleClass: styles.badgePayment };
        case 'active_rental':
            return { label: 'On the road', styleClass: styles.badgeActive };
        case 'converted':
            return { label: 'On the road', styleClass: styles.badgeActive };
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
            return { label: 'Did not come', styleClass: styles.badgeRejected };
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

    const [summaryRes, intelligenceRes, rentalsRes, financeRes] = await Promise.allSettled([
        fetch(buildApiUrl('/dashboard/admin'), { headers, cache: 'no-store' }),
        fetch(buildApiUrl(`/dashboard/admin/intelligence?${intelligenceQs}`), {
            headers,
            cache: 'no-store',
        }),
        fetch(buildApiUrl('/rentals/admin'), { headers, cache: 'no-store' }),
        fetch(buildApiUrl('/finance/admin/overview'), { headers, cache: 'no-store' }),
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

    const rentalsData = await readJson(rentalsRes);
    const rentals = Array.isArray(rentalsData) ? (rentalsData as ActiveRental[]) : null;

    const financeData = (await readJson(financeRes)) as {
        stats?: { pendingRequestsCount?: number };
    } | null;
    const paymentRequests = financeData?.stats?.pendingRequestsCount ?? null;

    return {
        summary,
        intelligence,
        intelligenceDegraded,
        rentals,
        paymentRequests,
    };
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
                    title="The dashboard could not load"
                    message={err instanceof Error ? err.message : 'Please try again in a moment.'}
                    action={
                        <Link href="/admin" className={styles.retryBtn}>
                            Refresh Console
                        </Link>
                    }
                />
            </main>
        );
    }

    const {
        summary,
        intelligence,
        intelligenceDegraded,
        rentals,
        paymentRequests,
    } = data;

    const vehiclesTotal = summary.vehicles.total;
    const vehiclesActive = summary.vehicles.byStatus.active ?? 0;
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

    const customersTotal = summary.customers.total;

    const financials = intelligence?.financials;
    const collectedRevenue = financials?.collectedRevenueEur ?? null;
    const contractedRevenue = financials?.contractedRevenueEur ?? null;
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
        { label: 'On the road', count: resActiveRental, bg: 'var(--info-text, #2563eb)' },
        { label: 'Confirmed', count: resConfirmed, bg: 'var(--gold-text)' },
        { label: 'Needs approval', count: resPending, bg: 'var(--champagne)' },
        { label: 'Waiting for payment', count: resAwaitingPayment, bg: 'var(--admin-warning-ink)' },
        { label: 'Cancelled or expired', count: resCancelled, bg: 'var(--line-strong)' },
        { label: 'Rejected', count: resRejected, bg: 'var(--admin-danger-ink, var(--danger))' },
    ].filter((s) => s.count > 0);

    const lateReturns = rentals?.filter((r) => r.status === 'active' && r.isOverdue).length ?? 0;
    const dueToday =
        rentals?.filter((r) => r.status === 'active' && !r.isOverdue && isDueToday(r.expectedReturnAt))
            .length ?? 0;

    // Du plus urgent au moins urgent ; seules les lignes utiles sont affichées.
    const tasks = [
        {
            count: lateReturns,
            urgent: true,
            title: lateReturns === 1 ? 'Car is late coming back' : 'Cars are late coming back',
            detail: 'Contact the customer and check the return.',
            action: 'See late cars',
            href: '/admin/rentals?filter=overdue',
        },
        {
            count: resPending,
            urgent: true,
            title: resPending === 1 ? 'Reservation needs your answer' : 'Reservations need your answer',
            detail: 'Approve or decline the request.',
            action: 'Review',
            href: '/admin/reservations?status=pending',
        },
        {
            count: paymentRequests ?? 0,
            urgent: true,
            title: paymentRequests === 1 ? 'Showroom payment to confirm' : 'Showroom payments to confirm',
            detail: 'Check that the money was received.',
            action: 'Confirm',
            href: '/admin/finance?tab=requests',
        },
        {
            count: summary.deposits?.overdue ?? 0,
            urgent: true,
            title:
                summary.deposits?.overdue === 1
                    ? 'Deposit is held for too long'
                    : 'Deposits are held for too long',
            detail: `The rental ended more than ${summary.deposits?.holdDays ?? 7} days ago. Decide what to give back.`,
            action: 'Settle',
            href: '/admin/finance?tab=deposits',
        },
        {
            count: dueToday,
            urgent: false,
            title: dueToday === 1 ? 'Car is due back today' : 'Cars are due back today',
            detail: 'Inspect the car and settle the deposit.',
            action: 'Open returns',
            href: '/admin/returns',
        },
        {
            count: resConfirmed,
            urgent: false,
            title: resConfirmed === 1 ? 'Confirmed reservation to hand over' : 'Confirmed reservations to hand over',
            detail: 'Prepare the car and keys before pickup.',
            action: 'See dates',
            href: '/admin/reservations?status=confirmed',
        },
        {
            count: resAwaitingPayment,
            urgent: false,
            title: resAwaitingPayment === 1 ? 'Customer has not paid yet' : 'Customers have not paid yet',
            detail: 'Nothing to do unless they need help.',
            action: 'View',
            href: '/admin/reservations?status=awaiting_payment',
        },
        {
            count: vehiclesMaintenance,
            urgent: false,
            title: vehiclesMaintenance === 1 ? 'Car is in maintenance' : 'Cars are in maintenance',
            detail: 'Bring a car back into service when its work is finished.',
            action: 'View',
            href: '/admin/maintenance',
        },
    ].filter((task) => task.count > 0);

    // Déjà présents dans la liste « à faire » ci-dessus.
    const insights = (intelligence?.operationalHighlights ?? []).filter(
        (hl) => hl.id !== 'pipeline-attention' && hl.id !== 'maintenance-fleet',
    );

    const uncheckedSources = [
        rentals === null ? 'late returns' : null,
        paymentRequests === null ? 'showroom payments' : null,
    ].filter(Boolean);

    return (
        <main className={dash.page}>
            <header className={dash.head}>
                <div>
                    <h1>What needs you today</h1>
                    <p>
                        {tasks.length > 0
                            ? 'Start at the top. Choose a line to go straight to it.'
                            : 'Nothing is waiting for you.'}
                    </p>
                </div>
            </header>

            {uncheckedSources.length > 0 && (
                <p className={dash.notice} role="status">
                    We could not check {uncheckedSources.join(' or ')} just now. Refresh the page to try again.
                </p>
            )}

            <section aria-label="To do">
                {tasks.length > 0 ? (
                    <ul className={dash.tasks}>
                        {tasks.map((task) => (
                            <li key={task.href}>
                                <Link
                                    href={task.href}
                                    className={`${dash.task} ${task.urgent ? dash.taskUrgent : ''}`}
                                >
                                    <span className={dash.taskCount}>{task.count}</span>
                                    <span className={dash.taskText}>
                                        <strong>{task.title}</strong>
                                        <span>{task.detail}</span>
                                    </span>
                                    <span className={dash.taskAction}>
                                        <span>{task.action}</span>
                                        <ArrowRight size={15} aria-hidden="true" />
                                    </span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <div className={dash.allDone}>
                        <CheckCircle2 size={22} aria-hidden="true" />
                        <span>All done. New requests will appear here.</span>
                    </div>
                )}
            </section>


            <div className={styles.actionPanel}>
                <div className={styles.actionPanelHeader}>
                    <div>
                        <h2 className={styles.panelTitle}>Coming up</h2>
                    </div>
                    <Link href="/admin/reservations" className={styles.panelHeaderLink}>
                        <span>All reservations</span>
                        <ArrowRight size={13} />
                    </Link>
                </div>

                {upcomingList.length > 0 ? (
                    <div className={styles.bookingsTableWrapper}>
                        <table className={styles.bookingsTable}>
                            <thead>
                                <tr>
                                    <th scope="col">Reservation</th>
                                    <th scope="col">Car</th>
                                    <th scope="col">Dates</th>
                                    <th scope="col" className={styles.thRight}>Price</th>
                                    <th scope="col" className={styles.thRight}>Status</th>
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
                                                    <span>Deposit {formatCurrency(booking.depositAmountEur, 0)}</span>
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
                        <p>No upcoming reservations.</p>
                    </div>
                )}
            </div>

            <section aria-label="Business numbers">
                <div className={dash.head}>
                    <h2 className={dash.sectionTitle}>How business is going</h2>
                    <DashboardHeaderControls
                        windowDays={windowDays}
                        upcomingReservations={upcomingList}
                    />
                </div>

                {intelligenceDegraded && (
                    <p className={dash.notice} role="status">
                        Some numbers are missing right now. Refresh the page to try again.
                    </p>
                )}

                <div className={dash.numbers}>
                    <Link href="/admin/finance?tab=transactions" className={dash.number}>
                        <span>Money received</span>
                        <strong>{formatCurrency(collectedRevenue)}</strong>
                        <span className={dash.numberNote}>{revenueDelta ?? `Last ${windowDays} days`}</span>
                    </Link>
                    <Link href="/admin/reservations" className={dash.number}>
                        <span>New reservations</span>
                        <strong>{periodTotalBookings ?? '—'}</strong>
                        <span className={dash.numberNote}>{bookingsDelta ?? `Last ${windowDays} days`}</span>
                    </Link>
                    <Link href="/admin/vehicles" className={dash.number}>
                        <span>Cars ready to rent</span>
                        <strong>{vehiclesActive}</strong>
                        <span className={dash.numberNote}>of {vehiclesTotal} cars</span>
                    </Link>
                    <Link href="/admin/customers" className={dash.number}>
                        <span>Customers</span>
                        <strong>{customersTotal}</strong>
                        <span className={dash.numberNote}>with an account</span>
                    </Link>
                </div>
            </section>

            <section className={styles.chartsSplitGrid} aria-label="Charts">
                <div className={styles.chartPanel}>
                    <div className={styles.chartPanelHeader}>
                        <div>
                            <h2 className={styles.panelTitle}>Reservations, last {windowDays} days</h2>
                        </div>
                        <Link
                            href="/admin/pricing#insights"
                            className={styles.chartHeaderBadgeLink}
                            title="Open Pricing & Intelligence"
                        >
                            <span>Price insights</span>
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
                                    <span className={styles.summaryLabel}>Confirmed</span>
                                    <strong className={styles.summaryVal}>
                                        {periodConfirmedBookings !== null ? periodConfirmedBookings : '—'}
                                    </strong>
                                </div>
                                <div className={styles.chartSummaryItem}>
                                    <span className={styles.summaryLabel}>Value booked</span>
                                    <strong className={styles.summaryVal}>{formatCurrency(contractedRevenue)}</strong>
                                </div>
                                <div className={styles.chartSummaryItem}>
                                    <span className={styles.summaryLabel}>Average rental</span>
                                    <strong className={styles.summaryVal}>
                                        {formatCurrency(financials?.averageRentalValueEur, 2)}
                                    </strong>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className={styles.sparseState}>
                            <Clock size={20} />
                            <span>No activity in this period yet.</span>
                        </div>
                    )}
                </div>

                <div className={styles.chartPanel}>
                    <div className={styles.chartPanelHeader}>
                        <div>
                            <h2 className={styles.panelTitle}>Where reservations stand</h2>
                        </div>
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


                        {utilizationRate !== null && (
                            <div className={styles.conversionBox}>
                                <Car size={15} className={styles.neutralIcon} />
                                <div>
                                    <span className={styles.convLabel}>Days cars were rented</span>
                                    <strong className={styles.convValue}>{formatPercent(utilizationRate)}</strong>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </section>

            {insights.length > 0 && (
                <details className={dash.more}>
                    <summary>More insights</summary>
                    <div className={dash.moreBody}>
                        {insights.map((hl) => (
                            <Link key={hl.id} href={resolveHighlightHref(hl)} className={dash.insight}>
                                <span>
                                    {hl.title}
                                    <small>{hl.detail}</small>
                                </span>
                                <b>{hl.metricValue}</b>
                            </Link>
                        ))}
                    </div>
                </details>
            )}
        </main>
    );
}
