'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Download, RefreshCw } from 'lucide-react';
import { downloadCsv, formatAdminCurrency, formatCsvAmount, formatCsvDateTime, formatEnumLabel } from '@/lib/admin-utils';
import styles from './admin.module.css';

export interface DashboardTimePoint {
  bucket: string;
  label: string;
  collectedRevenueEur: number;
  contractedRevenueEur: number;
  pendingRevenueEur: number;
  reservationsCount: number;
  confirmedCount: number;
  cancelledCount: number;
}

export interface DashboardExportRow {
  reservationNumber: string;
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

export function DashboardHeaderControls({
  windowDays,
  upcomingReservations,
}: {
  windowDays: number;
  upcomingReservations: DashboardExportRow[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function selectWindow(days: 7 | 30 | 90) {
    if (days === windowDays) return;
    startTransition(() => {
      router.push(days === 30 ? '/admin' : `/admin?days=${days}`);
    });
  }

  function handleExportCsv() {
    downloadCsv(
      `luxecars-upcoming-bookings-${windowDays}d-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Reservation #',
        'Vehicle',
        'Category',
        'Status',
        'Pickup At',
        'Return At',
        'Days',
        'Total (EUR)',
        'Deposit (EUR)',
        'Agency',
      ],
      upcomingReservations.map((r) => [
        r.reservationNumber,
        r.vehicleLabel,
        r.categoryName,
        formatEnumLabel(r.status),
        formatCsvDateTime(r.pickupAt),
        formatCsvDateTime(r.returnAt),
        r.rentalDays,
        formatCsvAmount(r.totalAmountEur),
        formatCsvAmount(r.depositAmountEur),
        r.agencyName ?? 'Main Agency',
      ]),
    );
  }

  return (
    <div className={styles.dashboardControlGroup}>
      <div className={styles.periodSegmented} role="group" aria-label="Telemetry window">
        {([7, 30, 90] as const).map((days) => (
          <button
            key={days}
            type="button"
            className={`${styles.periodSegBtn} ${windowDays === days ? styles.periodSegBtnActive : ''}`}
            onClick={() => selectWindow(days)}
            disabled={isPending}
          >
            {days}D
          </button>
        ))}
      </div>

      <button
        type="button"
        className={styles.headerActionBtn}
        onClick={() => startTransition(() => router.refresh())}
        disabled={isPending}
        title="Reload live executive telemetry"
      >
        <RefreshCw size={13} aria-hidden="true" />
        <span>{isPending ? 'Refreshing…' : 'Refresh'}</span>
      </button>

      <button
        type="button"
        className={styles.headerActionBtn}
        onClick={handleExportCsv}
        disabled={upcomingReservations.length === 0}
        title="Export upcoming bookings roster to CSV"
      >
        <Download size={13} aria-hidden="true" />
        <span>Export CSV</span>
      </button>
    </div>
  );
}

export function DashboardTelemetryChart({
  timeSeries,
  windowDays,
}: {
  timeSeries: DashboardTimePoint[];
  windowDays: number;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const maxDayCount = Math.max(...timeSeries.map((t) => t.reservationsCount), 4);
  const midTick = Math.round(maxDayCount / 2);

  const chartW = 560;
  const chartH = 148;
  const padLeft = 30;
  const padRight = 14;
  const padY = 16;
  const innerW = chartW - padLeft - padRight;
  const innerH = chartH - padY * 2;

  const points = timeSeries.map((t, idx) => {
    const x = padLeft + (idx / Math.max(timeSeries.length - 1, 1)) * innerW;
    const y = chartH - padY - (t.reservationsCount / maxDayCount) * innerH;
    return { x, y, idx, ...t };
  });

  const pathD =
    points.length > 0
      ? points.reduce(
          (acc, pt, i) => `${acc} ${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`,
          '',
        )
      : '';

  const areaD =
    points.length > 0
      ? `${pathD} L ${points[points.length - 1].x.toFixed(1)} ${chartH - padY} L ${points[0].x.toFixed(1)} ${chartH - padY} Z`
      : '';

  const activePoint =
    hoveredIdx !== null
      ? points[hoveredIdx] ?? null
      : points[points.length - 1] ?? null;

  return (
    <div className={styles.svgChartWrapper}>
      {activePoint && (
        <div className={styles.chartHoverReadout}>
          <span>{activePoint.label}</span>
          <strong>
            {activePoint.reservationsCount} booking{activePoint.reservationsCount === 1 ? '' : 's'}
          </strong>
          <span>{activePoint.confirmedCount} confirmed</span>
          <strong>{formatAdminCurrency(activePoint.collectedRevenueEur, 'EUR', 0)}</strong>
        </div>
      )}

      <svg
        viewBox={`0 0 ${chartW} ${chartH}`}
        className={styles.chartSvg}
        role="img"
        aria-label={`${windowDays}-Day Booking Activity Curve`}
      >
        <defs>
          <linearGradient id="champagneGradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--champagne)" stopOpacity="0.32" />
            <stop offset="85%" stopColor="var(--champagne)" stopOpacity="0.04" />
            <stop offset="100%" stopColor="var(--champagne)" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Y-axis scale ticks */}
        <text x={padLeft - 6} y={padY + 4} textAnchor="end" className={styles.chartYAxisLabel}>
          {maxDayCount}
        </text>
        <text x={padLeft - 6} y={chartH / 2 + 4} textAnchor="end" className={styles.chartYAxisLabel}>
          {midTick}
        </text>
        <text x={padLeft - 6} y={chartH - padY + 4} textAnchor="end" className={styles.chartYAxisLabel}>
          0
        </text>

        {/* Guide horizontal lines */}
        <line
          x1={padLeft}
          y1={padY}
          x2={chartW - padRight}
          y2={padY}
          stroke="var(--line-soft)"
          strokeDasharray="3 3"
        />
        <line
          x1={padLeft}
          y1={chartH / 2}
          x2={chartW - padRight}
          y2={chartH / 2}
          stroke="var(--line-soft)"
          strokeDasharray="3 3"
        />
        <line
          x1={padLeft}
          y1={chartH - padY}
          x2={chartW - padRight}
          y2={chartH - padY}
          stroke="var(--line)"
        />

        {areaD && <path d={areaD} fill="url(#champagneGradient)" />}
        {pathD && (
          <path
            d={pathD}
            fill="none"
            stroke="var(--champagne)"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        )}

        {points.map((pt) => {
          const isHovered = hoveredIdx === pt.idx;
          const visibleDot = pt.reservationsCount > 0 || isHovered;
          return (
            <g key={`pt-${pt.idx}`}>
              {isHovered && (
                <line
                  x1={pt.x}
                  y1={padY}
                  x2={pt.x}
                  y2={chartH - padY}
                  stroke="var(--champagne-line)"
                  strokeDasharray="2 2"
                />
              )}
              {visibleDot && (
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isHovered ? 5.2 : 3.6}
                  fill="var(--white)"
                  stroke="var(--gold-text)"
                  strokeWidth="2.2"
                />
              )}
              <circle
                cx={pt.x}
                cy={pt.y}
                r={12}
                fill="transparent"
                style={{ cursor: 'pointer' }}
                tabIndex={0}
                aria-label={`${pt.label}: ${pt.reservationsCount} reservations, ${formatAdminCurrency(pt.collectedRevenueEur, 'EUR', 0)} collected`}
                onMouseEnter={() => setHoveredIdx(pt.idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onFocus={() => setHoveredIdx(pt.idx)}
                onBlur={() => setHoveredIdx(null)}
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
