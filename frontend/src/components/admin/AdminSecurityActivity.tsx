'use client';

import { useCallback, useDeferredValue, useEffect, useMemo, useState, type KeyboardEvent } from 'react';
import { Download, RefreshCw, Search, ShieldAlert } from 'lucide-react';
import { AppErrorState, AppPagination, AppSkeleton } from '@/components/ui';
import { downloadCsv, formatCsvDateTime, formatEnumLabel } from '@/lib/admin-utils';
import styles from './AdminSecurityActivity.module.css';

interface SecurityEventItem {
    id: string;
    actorEmail: string | null;
    actorName: string | null;
    action: string;
    entityType: string;
    newValues: Record<string, unknown> | null;
    ipAddress: string | null;
    createdAt: string;
}

const PAGE_LIMIT = 25;

const CATEGORIES = [
    { key: 'all', label: 'All Events' },
    { key: 'auth', label: 'Authentications' },
    { key: 'failed', label: 'Failed Verifications' },
    { key: 'elevation', label: 'Elevation Events' },
    { key: 'denied', label: 'Rejected Modifications' },
    { key: 'credentials', label: 'Passkeys & Recovery' },
] as const;

const DANGER_ACTIONS = new Set([
    'ADMIN_AUTH_FAILED',
    'ADMIN_MFA_FAILED',
    'RECOVERY_CODE_FAILED',
    'ADMIN_MUTATION_DENIED',
    'PASSKEY_REMOVED',
]);

function formatValue(value: unknown): string {
    if (value === null || value === undefined) return '—';
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
        return String(value);
    }
    try {
        return JSON.stringify(value);
    } catch {
        return '—';
    }
}

function summarizeDetails(newValues: Record<string, unknown> | null): string {
    if (!newValues) return '—';
    const entries = Object.entries(newValues)
        .filter(([, v]) => v !== null && v !== undefined)
        .map(([k, v]) => `${formatEnumLabel(k)}: ${formatValue(v)}`);
    return entries.length > 0 ? entries.join(' · ') : '—';
}

const SECURITY_TS_FMT = new Intl.DateTimeFormat('en-GB', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
});

function formatSecurityTimestamp(iso: string): string {
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return '—';
    return SECURITY_TS_FMT.format(parsed);
}

export function AdminSecurityActivity() {
    const [category, setCategory] = useState<string>('all');
    const [page, setPage] = useState<number>(0);
    const [searchQuery, setSearchQuery] = useState<string>('');
    const deferredSearchQuery = useDeferredValue(searchQuery);
    const [events, setEvents] = useState<SecurityEventItem[]>([]);
    const [total, setTotal] = useState<number>(0);
    const [loading, setLoading] = useState<boolean>(true);
    const [errorState, setErrorState] = useState<'none' | 'forbidden' | 'error'>('none');
    const [errorMessage, setErrorMessage] = useState<string>('');

    const loadActivity = useCallback(async (selectedCategory: string, pageIndex: number) => {
        setLoading(true);
        setErrorState('none');
        setErrorMessage('');
        try {
            const qs = new URLSearchParams({
                category: selectedCategory,
                page: String(pageIndex),
                limit: String(PAGE_LIMIT),
            });
            const res = await fetch(`/api/admin/security/activity?${qs.toString()}`, {
                cache: 'no-store',
            });
            if (res.status === 403) {
                setEvents([]);
                setTotal(0);
                setErrorState('forbidden');
                setErrorMessage('Full security activity telemetry is restricted to Administrator accounts.');
                return;
            }
            if (!res.ok) {
                setErrorState('error');
                setErrorMessage('Unable to load security activity telemetry right now.');
                return;
            }
            const data = (await res.json()) as {
                events?: SecurityEventItem[];
                total?: number;
            };
            setEvents(Array.isArray(data.events) ? data.events : []);
            setTotal(Number(data.total ?? 0));
        } catch {
            setErrorState('error');
            setErrorMessage('Network error while retrieving security activity.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            void loadActivity(category, page);
        }, 0);
        return () => window.clearTimeout(timer);
    }, [category, page, loadActivity]);

    useEffect(() => {
        const handler = () => {
            void loadActivity(category, page);
        };
        window.addEventListener('luxuar:admin-mfa-updated', handler);
        return () => window.removeEventListener('luxuar:admin-mfa-updated', handler);
    }, [category, page, loadActivity]);

    const filteredEvents = useMemo(() => {
        const q = deferredSearchQuery.trim().toLowerCase();
        if (!q) return events;
        return events.filter((ev) => {
            const actor = `${ev.actorEmail ?? ''} ${ev.actorName ?? ''}`.toLowerCase();
            const action = ev.action.toLowerCase();
            const ip = (ev.ipAddress ?? '').toLowerCase();
            const details = summarizeDetails(ev.newValues).toLowerCase();
            return (
                actor.includes(q) ||
                action.includes(q) ||
                ip.includes(q) ||
                details.includes(q)
            );
        });
    }, [events, deferredSearchQuery]);

    const totalPages = Math.max(1, Math.ceil(total / PAGE_LIMIT));

    function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) {
        if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
        event.preventDefault();
        const delta = event.key === 'ArrowRight' ? 1 : -1;
        const nextIndex = (currentIndex + delta + CATEGORIES.length) % CATEGORIES.length;
        const nextCat = CATEGORIES[nextIndex];
        if (nextCat) {
            setCategory(nextCat.key);
            setPage(0);
        }
    }

    function handleExportCsv() {
        downloadCsv(
            `luxecars-security-activity-${category}-page-${page + 1}-${new Date().toISOString().slice(0, 10)}.csv`,
            ['Timestamp', 'Action', 'Entity Type', 'Administrator', 'Details', 'IP Address'],
            filteredEvents.map((ev) => [
                formatCsvDateTime(ev.createdAt),
                formatEnumLabel(ev.action),
                formatEnumLabel(ev.entityType),
                ev.actorEmail || ev.actorName || 'System',
                summarizeDetails(ev.newValues),
                ev.ipAddress || '',
            ]),
        );
    }

    return (
        <div className={styles.gridWrap}>
            <section className={styles.panel} aria-label="Security Activity">
                <div className={styles.panelHeader}>
                    <div>
                        <h2 className={styles.panelTitle}>Security Log ({total})</h2>
                    </div>

                    <div className={styles.toolbarActions}>
                        <div className={styles.searchBox}>
                            <Search size={14} aria-hidden="true" />
                            <input
                                type="search"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Filter events, email or IP..."
                                aria-label="Filter security activity"
                                className={styles.searchInput}
                            />
                        </div>
                        <button
                            type="button"
                            className={styles.actionBtn}
                            onClick={() => void loadActivity(category, page)}
                            disabled={loading}
                        >
                            <RefreshCw size={14} aria-hidden="true" />
                            <span>Refresh</span>
                        </button>
                        <button
                            type="button"
                            className={styles.actionBtn}
                            onClick={handleExportCsv}
                            disabled={filteredEvents.length === 0}
                        >
                            <Download size={14} aria-hidden="true" />
                            <span>Export CSV</span>
                        </button>
                    </div>
                </div>

                <div className={styles.filterRow} role="tablist" aria-label="Filter security events">
                    {CATEGORIES.map((item, idx) => (
                        <button
                            key={item.key}
                            type="button"
                            role="tab"
                            aria-selected={category === item.key}
                            tabIndex={category === item.key ? 0 : -1}
                            className={`${styles.filterBtn} ${
                                category === item.key ? styles.filterBtnActive : ''
                            }`}
                            onClick={() => {
                                setCategory(item.key);
                                setPage(0);
                            }}
                            onKeyDown={(e) => handleTabKeyDown(e, idx)}
                        >
                            {item.label}
                        </button>
                    ))}
                </div>

                {errorState === 'forbidden' ? (
                    <div className={styles.infoBanner}>
                        <ShieldAlert size={16} aria-hidden="true" />
                        <span>{errorMessage}</span>
                    </div>
                ) : errorState === 'error' ? (
                    <AppErrorState
                        title="Unable to load security telemetry"
                        message={errorMessage}
                        onRetry={() => void loadActivity(category, page)}
                        retrying={loading}
                    />
                ) : loading ? (
                    <div
                        className={styles.skeletonStack}
                        aria-busy="true"
                        aria-label="Loading security activity"
                    >
                        <AppSkeleton height={44} />
                        <AppSkeleton height={44} />
                        <AppSkeleton height={44} />
                        <AppSkeleton height={44} />
                    </div>
                ) : (
                    <>
                        <div className={styles.tableWrap}>
                            <table className={styles.table}>
                                <thead>
                                    <tr>
                                        <th scope="col">Timestamp</th>
                                        <th scope="col">Event</th>
                                        <th scope="col">Administrator</th>
                                        <th scope="col">Details</th>
                                        <th scope="col">IP Address</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredEvents.length === 0 ? (
                                        <tr className={styles.emptyRow}>
                                            <td colSpan={5} className={styles.metaText}>
                                                {searchQuery.trim()
                                                    ? 'No loaded security events match your filter.'
                                                    : 'No matching security activity recorded yet.'}
                                            </td>
                                        </tr>
                                    ) : (
                                        filteredEvents.map((ev) => (
                                            <tr key={ev.id}>
                                                <td className={styles.metaText} data-label="Timestamp">
                                                    <time dateTime={ev.createdAt}>
                                                        {formatSecurityTimestamp(ev.createdAt)}
                                                    </time>
                                                </td>
                                                <td data-label="Event">
                                                    <span
                                                        className={`${styles.actionTag} ${
                                                            DANGER_ACTIONS.has(ev.action)
                                                                ? styles.actionTagDanger
                                                                : ''
                                                        }`}
                                                    >
                                                        {formatEnumLabel(ev.action)}
                                                    </span>
                                                </td>
                                                <td data-label="Administrator">
                                                    {ev.actorEmail || ev.actorName || 'System'}
                                                </td>
                                                <td className={styles.metaText} data-label="Details">
                                                    {summarizeDetails(ev.newValues)}
                                                </td>
                                                <td className={styles.metaText} data-label="IP Address">
                                                    {ev.ipAddress || '—'}
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>

                        <AppPagination
                            page={page + 1}
                            totalPages={totalPages}
                            totalItems={total}
                            startIndex={page * PAGE_LIMIT + 1}
                            endIndex={Math.min((page + 1) * PAGE_LIMIT, total)}
                            itemLabel="events"
                            ariaLabel="Security activity pagination"
                            onPageChange={(next) => setPage(next - 1)}
                        />
                    </>
                )}
            </section>

            <aside className={styles.recoveryPolicyBox} aria-label="Lockout recovery policy">
                <h3 className={styles.policyTitle}>Lockout Recovery</h3>
                <p className={styles.policyCopy}>
                    Web MFA bypass disabled · offline custodian reset required.
                </p>
            </aside>
        </div>
    );
}
