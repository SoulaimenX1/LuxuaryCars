'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';

import { useConfirm } from '@/components/confirm-dialog';
import { useToast } from '@/components/toast';
import { useAdminStepUp } from '@/components/admin/AdminStepUpProvider';
import { AppErrorState, AppPagination, AppSkeleton } from '@/components/ui';
import { readApiError } from '@/lib/error-messages';
import { downloadCsv, formatAdminDateTime, formatCsvDate, formatEnumLabel, paginateItems, toLocalDateTimeInput } from '@/lib/admin-utils';
import { AdminSelect } from '@/components/admin-controls';
import VehicleIdentity from '@/components/vehicles/VehicleIdentity';
import {
  resolveVehiclePhotoUrl,
  type VehicleMediaCandidate,
} from '@/lib/vehicle-identity';
import { SearchParamsSync, useSyncedSearchQuery } from '@/components/SearchParamsSync';
import {
  adminMaintenanceUrl,
  adminReservationUrl,
  adminVehicleUrl,
  cleanSafeId,
  replaceQueryParams,
} from '@/lib/deep-links';

import styles from './calendar.module.css';

interface Vehicle {
  id: string;
  modelId: string;
  status: string;
  licensePlate: string;
  manufactureYear?: number;
  images?: VehicleMediaCandidate[];
}
interface Model {
  id: string;
  name: string;
  brandId: string;
}
interface Brand {
  id: string;
  name: string;
  logoUrl?: string | null;
}
interface Fleet {
  vehicles: Vehicle[];
  models: Model[];
  brands: Brand[];
}
interface Reservation {
  id: string;
  vehicleId: string;
  reservationNumber: string;
  pickupAt: string;
  returnAt: string;
  status: string;
  rentalStatus?: string | null;
}
interface Block {
  id: string;
  vehicleId: string;
  startsAt: string;
  endsAt: string;
  reason: string;
  notes: string | null;
}
interface AuditBlock {
  id: string;
  unavailabilityId: string;
  vehicleId: string;
  startsAt: string;
  endsAt: string;
  reason: string;
  notes: string | null;
  releasedAt: string;
  releaseReason: string | null;
  releasedByName: string | null;
}

const REASONS = ['maintenance', 'repair', 'inspection', 'other'] as const;
const MONTH_REGEX = /^\d{4}-\d{2}$/;
const dateString = (day: Date) => day.toISOString().slice(0, 10);
const monthStart = () => new Date().toISOString().slice(0, 7);

type DayStatusResult = {
  type: 'available' | 'reserved' | 'unavailable';
  description: string;
  reservationId?: string;
  blockId?: string;
};

export default function AdminAvailabilityPage() {
  const router = useRouter();
  const fallbackQuery = useSyncedSearchQuery();
  const [urlQuery, setUrlQuery] = useState<string>(fallbackQuery);
  const effectiveQuery = urlQuery || fallbackQuery;
  const formPanelRef = useRef<HTMLElement | null>(null);

  const [month, setMonth] = useState(() => {
    if (typeof window !== 'undefined') {
      const m = new URLSearchParams(window.location.search).get('month')?.trim();
      if (m && MONTH_REGEX.test(m)) return m;
    }
    return monthStart();
  });
  const [fleet, setFleet] = useState<Fleet>({ vehicles: [], models: [], brands: [] });
  const [vehicleId, setVehicleId] = useState('');
  const [deepLinkNotice, setDeepLinkNotice] = useState<string | null>(null);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [history, setHistory] = useState<AuditBlock[]>([]);
  const [historyWarning, setHistoryWarning] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [reason, setReason] = useState<string>('maintenance');
  const [blockStart, setBlockStart] = useState('');
  const [blockEnd, setBlockEnd] = useState('');
  const [blockNotes, setBlockNotes] = useState('');
  const [blockSearch, setBlockSearch] = useState('');
  const deferredBlockSearch = useDeferredValue(blockSearch);
  const [historyPage, setHistoryPage] = useState(1);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [messageTone, setMessageTone] = useState<'info' | 'error'>('info');

  const confirm = useConfirm();
  const toast = useToast();
  const { ensureVerified } = useAdminStepUp();
  const [releaseReason, setReleaseReason] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      setHistoryWarning('');
      try {
        const [v, r, b, h] = await Promise.all([
          fetch('/api/admin/vehicles', { cache: 'no-store' }),
          fetch('/api/admin/reservations', { cache: 'no-store' }),
          fetch(`/api/admin/availability?month=${encodeURIComponent(month)}`, { cache: 'no-store' }),
          fetch(`/api/admin/availability/history?month=${encodeURIComponent(month)}`, {
            cache: 'no-store',
          }),
        ]);

        const responses = [v, r, b];
        if (responses.some((res) => res.status === 401)) {
          router.replace('/login');
          return;
        }
        if (responses.some((res) => res.status === 403)) {
          router.replace('/account');
          return;
        }

        if (!v.ok || !r.ok || !b.ok) {
          const failed = !v.ok ? v : !r.ok ? r : b;
          const parsed = await readApiError(
            failed,
            'Unable to load the availability calendar right now.',
          );
          throw new Error(parsed.message);
        }

        const vehicleData: unknown = await v.json();
        const reservationData: unknown = await r.json();
        const blocksData: unknown = await b.json();
        const historyData: unknown = h.ok ? await h.json().catch(() => []) : [];
        if (!h.ok && active) {
          setHistoryWarning('Released block audit log could not be loaded cleanly for this month.');
        }

        if (
          typeof vehicleData !== 'object' ||
          vehicleData === null ||
          !('vehicles' in vehicleData) ||
          !Array.isArray((vehicleData as Fleet).vehicles) ||
          !Array.isArray(reservationData) ||
          !Array.isArray(blocksData)
        ) {
          throw new Error('Invalid calendar response.');
        }
        if (!active) return;

        const nextFleet = vehicleData as Fleet;
        setFleet(nextFleet);
        setReservations(reservationData as Reservation[]);
        setBlocks(blocksData as Block[]);
        setHistory(Array.isArray(historyData) ? (historyData as AuditBlock[]) : []);
      } catch (caught) {
        if (active) {
          setError(caught instanceof Error ? caught.message : 'Unable to load calendar.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [month, refresh, router]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams(effectiveQuery);
      const nextMonth = params.get('month')?.trim();
      if (nextMonth && MONTH_REGEX.test(nextMonth) && nextMonth !== month) {
        setMonth(nextMonth);
      }

      if (fleet.vehicles.length === 0) return;

      const rawVehicleId = params.get('vehicleId');
      const cleanId = cleanSafeId(rawVehicleId);
      if (rawVehicleId && !cleanId) {
        setDeepLinkNotice('The requested vehicle link identifier is invalid.');
        setVehicleId('');
      } else if (cleanId) {
        const exists = fleet.vehicles.some((item) => item.id === cleanId);
        if (exists) {
          setDeepLinkNotice(null);
          setVehicleId(cleanId);
        } else {
          setDeepLinkNotice(`Vehicle ID "${cleanId}" was not found in the fleet.`);
          setVehicleId('');
        }
      } else {
        setDeepLinkNotice(null);
        setVehicleId((current) =>
          fleet.vehicles.some((item) => item.id === current)
            ? current
            : (fleet.vehicles[0]?.id ?? ''),
        );
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [effectiveQuery, fleet.vehicles, month]);

  const vehicleName = (item: Vehicle) => {
    const model = fleet.models.find((m) => m.id === item.modelId);
    const brand = fleet.brands.find((b) => b.id === model?.brandId);
    return `${brand?.name ?? ''} ${model?.name ?? ''} — ${item.licensePlate}`.trim();
  };

  const vehicle = fleet.vehicles.find((item) => item.id === vehicleId);

  const vehicleBlocks = useMemo(() => {
    const q = deferredBlockSearch.trim().toLowerCase();
    return blocks
      .filter((block) => block.vehicleId === vehicleId)
      .filter((block) =>
        !q
          ? true
          : `${block.reason} ${block.notes ?? ''}`.toLowerCase().includes(q),
      );
  }, [blocks, vehicleId, deferredBlockSearch]);

  const vehicleHistory = useMemo(() => {
    const q = deferredBlockSearch.trim().toLowerCase();
    return history
      .filter((entry) => entry.vehicleId === vehicleId)
      .filter((entry) =>
        !q
          ? true
          : `${entry.reason} ${entry.notes ?? ''} ${entry.releaseReason ?? ''} ${entry.releasedByName ?? ''}`
              .toLowerCase()
              .includes(q),
      );
  }, [history, vehicleId, deferredBlockSearch]);

  const pagedHistory = useMemo(
    () => paginateItems(vehicleHistory, historyPage, 12),
    [vehicleHistory, historyPage],
  );

  const days = useMemo(() => {
    if (!MONTH_REGEX.test(month)) return [] as (Date | null)[];
    const [year, index] = month.split('-').map(Number);
    if (!year || !index) return [] as (Date | null)[];
    const count = new Date(Date.UTC(year, index, 0)).getUTCDate();
    const offset = (new Date(Date.UTC(year, index - 1, 1)).getUTCDay() + 6) % 7;
    return [
      ...Array(offset).fill(null),
      ...Array.from({ length: count }, (_, i) => new Date(Date.UTC(year, index - 1, i + 1))),
    ] as (Date | null)[];
  }, [month]);

  const todayString = new Date().toISOString().slice(0, 10);

  const getDayStatus = useCallback((date: Date): DayStatusResult => {
    if (!vehicle) return { type: 'unavailable', description: 'No vehicle selected' };
    const start = Date.parse(`${dateString(date)}T00:00:00`);
    const end = start + 86400000;

    const maintenance = blocks.find(
      (b) => b.vehicleId === vehicle.id && Date.parse(b.startsAt) < end && Date.parse(b.endsAt) > start,
    );
    if (maintenance) {
      return {
        type: 'unavailable',
        description: formatEnumLabel(maintenance.reason),
        blockId: maintenance.id,
      };
    }

    const booking = reservations.find((r) => {
      const isHoldingStatus = ['pending', 'awaiting_payment', 'confirmed', 'active_rental'].includes(r.status)
        || (r.status === 'converted' && r.rentalStatus === 'active');
      return (
        r.vehicleId === vehicle.id &&
        isHoldingStatus &&
        Date.parse(r.pickupAt) < end &&
        Date.parse(r.returnAt) > start
      );
    });
    if (booking) {
      return {
        type: 'reserved',
        description: `${booking.reservationNumber} (${formatEnumLabel(booking.status)})`,
        reservationId: booking.id,
      };
    }

    if (vehicle.status !== 'active') {
      return { type: 'unavailable', description: formatEnumLabel(vehicle.status) };
    }
    return { type: 'available', description: 'Available' };
  }, [vehicle, blocks, reservations]);

  const monthMetrics = useMemo(() => {
    let available = 0;
    let reserved = 0;
    let unavailable = 0;
    for (const d of days) {
      if (!d) continue;
      const status = getDayStatus(d).type;
      if (status === 'available') available += 1;
      else if (status === 'reserved') reserved += 1;
      else unavailable += 1;
    }
    return {
      available,
      reserved,
      unavailable,
      activeBlocks: vehicleBlocks.length,
      releasedLogs: vehicleHistory.length,
    };
  }, [days, getDayStatus, vehicleBlocks.length, vehicleHistory.length]);

  function updateMonth(nextMonth: string) {
    if (!MONTH_REGEX.test(nextMonth)) return;
    setMonth(nextMonth);
    replaceQueryParams({ month: nextMonth });
  }

  function changeMonth(delta: number) {
    if (!MONTH_REGEX.test(month)) return;
    const [y, m] = month.split('-').map(Number);
    const nextM = new Date(Date.UTC(y, m - 1 + delta, 1)).toISOString().slice(0, 7);
    updateMonth(nextM);
  }

  function resetForm() {
    setEditingId(null);
    setReason('maintenance');
    setBlockStart('');
    setBlockEnd('');
    setBlockNotes('');
  }

  function handleDayClick(date: Date, info: DayStatusResult) {
    if (info.type === 'reserved' && info.reservationId) {
      router.push(adminReservationUrl({ reservationId: info.reservationId }));
      return;
    }
    if (info.type === 'unavailable' && info.blockId) {
      const target = vehicleBlocks.find((b) => b.id === info.blockId);
      if (target) {
        void startEdit(target);
      }
      return;
    }
    if (info.type === 'available') {
      const isoDay = dateString(date);
      setEditingId(null);
      setBlockStart(`${isoDay}T08:00`);
      setBlockEnd(`${isoDay}T20:00`);
      setMessage(`Selected ${isoDay} for new availability block.`);
      setMessageTone('info');
      formPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  async function startEdit(block: Block) {
    if (!(await ensureVerified({ actionLabel: 'Edit availability block' }))) return;
    setEditingId(block.id);
    setReason(block.reason);
    setBlockStart(toLocalDateTimeInput(block.startsAt));
    setBlockEnd(toLocalDateTimeInput(block.endsAt));
    setBlockNotes(block.notes ?? '');
    setMessage('');
    formPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  async function submitBlock(event: FormEvent) {
    event.preventDefault();
    setMessage('');
    setMessageTone('info');
    if (!vehicleId) {
      setMessage('Select a vehicle first.');
      setMessageTone('error');
      return;
    }
    if (!blockStart || !blockEnd) {
      setMessage('Provide a start and end date.');
      setMessageTone('error');
      return;
    }
    const startsAt = new Date(blockStart);
    const endsAt = new Date(blockEnd);
    if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) {
      setMessage('Invalid maintenance period.');
      setMessageTone('error');
      return;
    }
    if (endsAt <= startsAt) {
      setMessage('The end must be after the start.');
      setMessageTone('error');
      return;
    }

    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        startsAt: startsAt.toISOString(),
        endsAt: endsAt.toISOString(),
        reason,
        notes: blockNotes,
      };
      const url = editingId ? `/api/admin/availability/${editingId}` : '/api/admin/availability';
      const method = editingId ? 'PATCH' : 'POST';
      if (!editingId) payload.vehicleId = vehicleId;
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        const parsed = await readApiError(response, 'Unable to save maintenance block.');
        throw new Error(parsed.message);
      }
      const successMessage = editingId
        ? 'Maintenance block updated.'
        : 'Vehicle blocked for maintenance.';
      setMessage(successMessage);
      setMessageTone('info');
      toast.success(successMessage, 'Availability');
      resetForm();
      setRefresh((value) => value + 1);
    } catch (caught) {
      const detail = caught instanceof Error ? caught.message : 'Unable to save maintenance block.';
      setMessage(detail);
      setMessageTone('error');
      toast.error(detail, 'Availability');
    } finally {
      setSaving(false);
    }
  }

  async function releaseBlock(id: string) {
    setMessage('');
    if (!(await ensureVerified({ actionLabel: 'Release maintenance block' }))) return;
    const confirmed = await confirm({
      title: 'Release maintenance block',
      message:
        'Release this maintenance block? The vehicle becomes bookable again and the record is archived in the maintenance history.',
      confirmLabel: 'Release',
      tone: 'danger',
    });
    if (!confirmed) return;

    setSaving(true);
    try {
      const note = (releaseReason[id] ?? '').trim();
      const response = await fetch(`/api/admin/availability/${id}`, {
        method: 'DELETE',
        ...(note
          ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reason: note }) }
          : {}),
      });
      if (!response.ok) {
        const parsed = await readApiError(response, 'Unable to release block.');
        throw new Error(parsed.message);
      }
      const released = 'Maintenance block released and archived in the maintenance history.';
      setMessage(released);
      setMessageTone('info');
      toast.success(released, 'Availability');
      if (editingId === id) resetForm();
      setReleaseReason((current) => {
        const next = { ...current };
        delete next[id];
        return next;
      });
      setRefresh((value) => value + 1);
    } catch (caught) {
      const detail = caught instanceof Error ? caught.message : 'Unable to release block.';
      setMessage(detail);
      setMessageTone('error');
      toast.error(detail, 'Availability');
    } finally {
      setSaving(false);
    }
  }

  function handleExportCsv() {
    if (!vehicle) return;
    const label = vehicleName(vehicle);
    const validDays = days.filter((d): d is Date => Boolean(d));
    const ok = downloadCsv(
      `luxecars-availability-${vehicle.licensePlate}-${month}`,
      ['Vehicle', 'Plate', 'Date', 'Status', 'Detail', 'Reference ID'],
      validDays.map((date) => {
        const info = getDayStatus(date);
        return [
          label,
          vehicle.licensePlate,
          formatCsvDate(dateString(date)),
          formatEnumLabel(info.type),
          info.description,
          info.reservationId ?? info.blockId ?? '',
        ];
      }),
    );
    if (ok) {
      toast.success(`Exported ${validDays.length} calendar day(s) for ${vehicle.licensePlate}.`, 'Export Complete');
    } else {
      toast.info('No calendar days available to export.', 'Nothing to Export');
    }
  }

  return (
    <main className={styles.page}>
      <SearchParamsSync onQueryChange={setUrlQuery} />

      <header className={styles.hero}>
        <div>
          <span className={styles.eyebrow}>
            <Link href="/admin">Dashboard</Link> · Schedule
          </span>
          <h1 className={styles.title}>
            Availability <em>Calendar</em>
          </h1>
        </div>
        <div className={styles.headerActions}>
          <button
            type="button"
            className={styles.headerActionBtn}
            onClick={() => setRefresh((v) => v + 1)}
            disabled={loading}
          >
            <RefreshCw size={14} aria-hidden="true" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            className={styles.headerActionBtn}
            onClick={handleExportCsv}
            disabled={!vehicle || loading}
          >
            <Download size={14} aria-hidden="true" />
            <span>Export CSV</span>
          </button>
        </div>
      </header>

      {deepLinkNotice && (
        <div className="luxDeepLinkBanner" role="status">
          <span>{deepLinkNotice}</span>
          <div className="luxDeepLinkBannerActions">
            {fleet.vehicles[0] && (
              <button
                type="button"
                className="luxDeepLinkResetBtn"
                onClick={() => {
                  const firstId = fleet.vehicles[0].id;
                  setDeepLinkNotice(null);
                  setVehicleId(firstId);
                  replaceQueryParams({ vehicleId: firstId });
                }}
              >
                Select Default Vehicle
              </button>
            )}
          </div>
        </div>
      )}

      <div className={styles.controls}>
        <div className={styles.controlField}>
          <label htmlFor="availability-vehicle">Vehicle</label>
          <div className={styles.vehicleSelectWrap}>
            <AdminSelect
              id="availability-vehicle"
              ariaLabel="Vehicle"
              value={vehicleId}
              onChange={(nextVal) => {
                setDeepLinkNotice(null);
                setVehicleId(nextVal);
                resetForm();
                replaceQueryParams({ vehicleId: nextVal }, 'push');
              }}
              options={fleet.vehicles.map((item) => {
                const model = fleet.models.find((m) => m.id === item.modelId);
                const brand = fleet.brands.find((b) => b.id === model?.brandId);
                return {
                  value: item.id,
                  label: vehicleName(item),
                  subtitle: formatEnumLabel(item.status),
                  imageUrl: resolveVehiclePhotoUrl({ images: item.images }),
                  brandLogoUrl: brand?.logoUrl ?? null,
                  brandName: brand?.name ?? null,
                };
              })}
              placeholder="Select vehicle..."
            />
          </div>
        </div>

        <label>
          Month
          <input
            type="month"
            value={month}
            onChange={(e) => {
              const nextM = e.target.value;
              if (MONTH_REGEX.test(nextM)) {
                updateMonth(nextM);
              }
            }}
          />
        </label>
        <button onClick={() => changeMonth(-1)} type="button">
          ← Previous
        </button>
        <button onClick={() => updateMonth(monthStart())} type="button">
          Today
        </button>
        <button onClick={() => changeMonth(1)} type="button">
          Next →
        </button>

        {vehicle && (
          <div className={styles.controlsLinks}>
            <Link href={adminVehicleUrl(vehicle.id, { action: 'inspect' })} className="luxQuickLinkChip">
              Dossier →
            </Link>
            <Link href={adminMaintenanceUrl({ vehicleId: vehicle.id })} className="luxQuickLinkChip">
              Maintenance →
            </Link>
            <Link href={`/vehicles/${encodeURIComponent(vehicle.id)}`} className="luxQuickLinkChip">
              Public ↗
            </Link>
          </div>
        )}
      </div>

      {!loading && !error && vehicle && (
        <section className={styles.statsStrip} aria-label="Monthly allocation metrics">
          <div className={styles.statChip}>
            <span>Available Days</span>
            <strong>{monthMetrics.available}</strong>
          </div>
          <div className={styles.statChip}>
            <span>Reserved Days</span>
            <strong>{monthMetrics.reserved}</strong>
          </div>
          <div className={styles.statChip}>
            <span>Blocked / Inactive Days</span>
            <strong>{monthMetrics.unavailable}</strong>
          </div>
          <div className={styles.statChip}>
            <span>Active Blocks</span>
            <strong>{monthMetrics.activeBlocks}</strong>
          </div>
          <div className={styles.statChip}>
            <span>Released Logs</span>
            <strong>{monthMetrics.releasedLogs}</strong>
          </div>
        </section>
      )}

      {vehicle &&
        (() => {
          const activeModel = fleet.models.find((m) => m.id === vehicle.modelId);
          const activeBrand = fleet.brands.find((b) => b.id === activeModel?.brandId);
          return (
            <div style={{ margin: '12px 0' }}>
              <VehicleIdentity
                vehicleId={vehicle.id}
                brandName={activeBrand?.name}
                modelName={activeModel?.name}
                brandLogoUrl={activeBrand?.logoUrl}
                imageUrl={resolveVehiclePhotoUrl({ images: vehicle.images })}
                licensePlate={vehicle.licensePlate}
                year={vehicle.manufactureYear}
                status={vehicle.status}
                showStatus
                variant="document"
              />
            </div>
          );
        })()}

      {error ? (
        <div style={{ marginTop: 20 }}>
          <AppErrorState
            title="Unable to load vehicle availability"
            message={error}
            onRetry={() => setRefresh((v) => v + 1)}
            retrying={loading}
          />
        </div>
      ) : loading ? (
        <div style={{ display: 'grid', gap: 12, marginTop: 24 }}>
          <AppSkeleton height={44} />
          <AppSkeleton height={340} />
        </div>
      ) : (
        <>
          <div className={styles.legend}>
            <span className={styles.available}>Available (click day to schedule block)</span>
            <span className={styles.reserved}>Reserved (click to inspect booking)</span>
            <span className={styles.unavailable}>Unavailable / Maintenance</span>
          </div>

          <div className={styles.calendarScroll}>
            <div className={styles.calendar} role="grid" aria-label={`Vehicle calendar for ${month}`}>
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => (
                <div key={day} className={styles.weekday} role="columnheader">
                  {day}
                </div>
              ))}
              {days.map((date, i) => {
                if (!date) {
                  return <div className={styles.placeholder} key={`offset-${i}`} aria-hidden="true" />;
                }
                const info = getDayStatus(date);
                const isoDay = dateString(date);
                const isToday = isoDay === todayString;
                return (
                  <button
                    key={isoDay}
                    type="button"
                    onClick={() => handleDayClick(date, info)}
                    className={`${styles.day} ${styles[info.type]} ${isToday ? styles.dayToday : ''}`}
                    role="gridcell"
                    title={`${isoDay} — ${info.description}`}
                    aria-label={`${isoDay}: ${info.description}`}
                  >
                    <strong>{date.getUTCDate()}</strong>
                    <small>{info.description}</small>
                  </button>
                );
              })}
            </div>
          </div>

          <section ref={formPanelRef} className={styles.panel} aria-label="Maintenance management">
            <div className={styles.panelHeader}>
              <div>
                <h2 className={styles.panelTitle}>
                  {editingId ? 'Edit Block' : 'Maintenance Block'}
                </h2>
              </div>
              <input
                type="search"
                className={styles.blockFilterInput}
                value={blockSearch}
                onChange={(e) => {
                  setBlockSearch(e.target.value);
                  setHistoryPage(1);
                }}
                placeholder="Filter blocks…"
                aria-label="Filter blocks"
              />
            </div>

            <form className={styles.form} onSubmit={submitBlock}>
              <label>
                Start
                <input
                  type="datetime-local"
                  value={blockStart}
                  onChange={(e) => setBlockStart(e.target.value)}
                  required
                />
              </label>
              <label>
                End
                <input
                  type="datetime-local"
                  value={blockEnd}
                  onChange={(e) => setBlockEnd(e.target.value)}
                  required
                />
              </label>
              <div className={styles.controlField}>
                <label htmlFor="availability-reason">Reason</label>
                <AdminSelect
                  id="availability-reason"
                  ariaLabel="Reason"
                  value={reason}
                  onChange={(nextVal) => setReason(nextVal)}
                  options={REASONS.map((item) => ({
                    value: item,
                    label: item.charAt(0).toUpperCase() + item.slice(1),
                  }))}
                />
              </div>
              <label className={styles.wide}>
                Notes
                <textarea
                  value={blockNotes}
                  onChange={(e) => setBlockNotes(e.target.value)}
                  rows={2}
                  maxLength={1000}
                  placeholder="Optional details for the workshop"
                />
              </label>
              <div className={styles.formActions}>
                <button type="submit" disabled={saving || !vehicleId}>
                  {saving ? 'Saving…' : editingId ? 'Save changes' : 'Block vehicle'}
                </button>
                {editingId && (
                  <button
                    type="button"
                    className={styles.secondary}
                    onClick={resetForm}
                    disabled={saving}
                  >
                    Cancel edit
                  </button>
                )}
              </div>
            </form>

            {message && (
              <p
                role="status"
                className={messageTone === 'error' ? styles.error : styles.message}
              >
                {message}
              </p>
            )}

            <h3 className={styles.listTitle}>
              Maintenance blocks this month ({vehicleBlocks.length})
              {vehicle ? ` — ${vehicleName(vehicle)}` : ''}
            </h3>
            {vehicleBlocks.length === 0 ? (
              <p className={styles.empty}>
                No maintenance block recorded for the selected vehicle in {month}.
              </p>
            ) : (
              <ul className={styles.blockList}>
                {vehicleBlocks.map((block) => (
                  <li key={block.id} className={styles.blockItem}>
                    <div className={styles.blockInfo}>
                      <strong>{formatEnumLabel(block.reason)}</strong>
                      <span>
                        {formatAdminDateTime(block.startsAt)}
                        {' → '}
                        {formatAdminDateTime(block.endsAt)}
                      </span>
                      {block.notes && <small>{block.notes}</small>}
                    </div>
                    <div className={styles.blockActions}>
                      <input
                        className={styles.releaseReason}
                        value={releaseReason[block.id] ?? ''}
                        onChange={(e) =>
                          setReleaseReason((current) => ({
                            ...current,
                            [block.id]: e.target.value,
                          }))
                        }
                        maxLength={500}
                        placeholder="Release reason (optional)"
                        aria-label={`Release reason for ${block.reason}`}
                        disabled={saving}
                      />
                      <button type="button" onClick={() => void startEdit(block)} disabled={saving}>
                        Edit
                      </button>
                      <button
                        type="button"
                        className={styles.danger}
                        onClick={() => void releaseBlock(block.id)}
                        disabled={saving}
                      >
                        Release
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={styles.panel} aria-label="Released maintenance history">
            <div className={styles.panelHeader}>
              <div>
                <h2 className={styles.panelTitle}>
                  Released maintenance history ({vehicleHistory.length})
                </h2>
                <p className={styles.panelHint}>Immutable release audit log.</p>
              </div>
            </div>
            {historyWarning && <p className={styles.error}>{historyWarning}</p>}
            {vehicleHistory.length === 0 ? (
              <p className={styles.empty}>No released blocks for {month}.</p>
            ) : (
              <>
                <ul className={styles.blockList}>
                  {pagedHistory.items.map((entry) => (
                    <li key={entry.id} className={styles.blockItem}>
                      <div className={styles.blockInfo}>
                        <strong>{formatEnumLabel(entry.reason)}</strong>
                        <span>
                          {formatAdminDateTime(entry.startsAt)}
                          {' → '}
                          {formatAdminDateTime(entry.endsAt)}
                        </span>
                        {entry.notes && <small>{entry.notes}</small>}
                        <small className={styles.historyMeta}>
                          Released {formatAdminDateTime(entry.releasedAt)}
                          {entry.releasedByName ? ` by ${entry.releasedByName}` : ''}
                          {entry.releaseReason ? ` — ${entry.releaseReason}` : ''}
                        </small>
                      </div>
                    </li>
                  ))}
                </ul>
                <AppPagination
                  page={pagedHistory.page}
                  totalPages={pagedHistory.totalPages}
                  totalItems={pagedHistory.totalItems}
                  startIndex={pagedHistory.startIndex}
                  endIndex={pagedHistory.endIndex}
                  itemLabel="releases"
                  ariaLabel="Released maintenance history pagination"
                  onPageChange={setHistoryPage}
                />
              </>
            )}
          </section>
        </>
      )}
    </main>
  );
}
