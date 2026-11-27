'use client';

import Link from 'next/link';
import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { Download, RefreshCw, Search } from 'lucide-react';
import type { InboxNotice, InboxCategory, InboxPreferences } from '@/lib/inbox-types';
import { INBOX_CHANGED_EVENT, notifyInboxChanged } from '@/lib/inbox-types';
import type { NotificationItem } from '@/lib/catalog-types';
import { useToast } from '@/components/toast';
import { AppAlert, AppEmptyState, AppErrorState, AppPagination, AppSkeleton } from '@/components/ui';
import { AdminCheckbox, AdminSelect } from '@/components/admin-controls';
import { VehicleIdentity } from '@/components/vehicles/VehicleIdentity';
import { adminVehicleUrl } from '@/lib/deep-links';
import {
  downloadCsv,
  formatAdminDate,
  formatAdminDateTime,
  formatCsvDate,
  formatCsvDateTime,
  formatEnumLabel,
  paginateItems,
} from '@/lib/admin-utils';
import { readApiError } from '@/lib/error-messages';
import styles from '@/app/notifications/notifications.module.css';

type View = 'all' | 'unread' | 'announcements' | InboxCategory;
const PAGE_SIZE = 30;

const tabs: { key: View; label: string }[] = [
  { key: 'all', label: 'All' }, { key: 'unread', label: 'Unread' },
  { key: 'reservations', label: 'Bookings' }, { key: 'rentals', label: 'Rentals' },
  { key: 'payments', label: 'Payments' }, { key: 'security', label: 'Security' },
  { key: 'fleet', label: 'Fleet' }, { key: 'announcements', label: 'Fleet news archive' },
];

export default function NotificationCenter({ variant = 'default' }: { variant?: 'default' | 'admin' } = {}) {
  const isAdmin = variant === 'admin';
  const [view, setView] = useState<View>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [announcementPage, setAnnouncementPage] = useState(1);
  const [items, setItems] = useState<InboxNotice[]>([]);
  const [announcements, setAnnouncements] = useState<NotificationItem[]>([]);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [authRequired, setAuthRequired] = useState(false);
  const [preferences, setPreferences] = useState<InboxPreferences | null>(null);
  const [showPreferences, setShowPreferences] = useState(false);
  const [saving, setSaving] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const toast = useToast();

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      if (view === 'announcements') {
        const response = await fetch('/api/notifications', { cache: 'no-store' });
        if (response.status === 401) { setAuthRequired(true); return; }
        if (!response.ok) {
          const parsed = await readApiError(response, 'Unable to load announcements.');
          throw new Error(parsed.message);
        }
        setAnnouncements((await response.json()) as NotificationItem[]);
        setAuthRequired(false);
        return;
      }
      const query = new URLSearchParams({
        category: view === 'unread' ? 'all' : view,
        unread: String(view === 'unread'),
        page: String(page),
      });
      const response = await fetch(`/api/notifications/inbox?${query}`, { cache: 'no-store' });
      if (response.status === 401) { setAuthRequired(true); setItems([]); return; }
      if (!response.ok) {
        const parsed = await readApiError(response, 'Unable to load your notifications.');
        throw new Error(parsed.message);
      }
      setAuthRequired(false);
      setItems((await response.json()) as InboxNotice[]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to load your notifications.');
    } finally { setLoading(false); }
  }, [view, page]);

  useEffect(() => {
    const initialize = async () => { await load(); };
    void initialize();
  }, [load]);

  useEffect(() => {
    const onInboxChanged = () => { void load(); };
    window.addEventListener(INBOX_CHANGED_EVENT, onInboxChanged);
    let source: EventSource | null = null;
    if (typeof EventSource !== 'undefined') {
      source = new EventSource('/api/notifications/inbox/stream');
      source.onmessage = () => { void load(); };
    }
    return () => {
      window.removeEventListener(INBOX_CHANGED_EVENT, onInboxChanged);
      source?.close();
    };
  }, [load]);

  useEffect(() => {
    if (!showPreferences) return;
    void fetch('/api/notifications/inbox/preferences', { cache: 'no-store' })
      .then(async (r) => {
        if (!r.ok) {
          const parsed = await readApiError(r, 'Unable to load preferences.');
          throw new Error(parsed.message);
        }
        return (await r.json()) as InboxPreferences;
      })
      .then(setPreferences)
      .catch((caught) =>
        setError(caught instanceof Error ? caught.message : 'Unable to load preferences.'),
      );
  }, [showPreferences]);

  async function update(id: string, action: 'read' | 'archive') {
    try {
      const response = await fetch(`/api/notifications/inbox/${id}/${action}`, { method: 'PATCH' });
      if (!response.ok) {
        const parsed = await readApiError(response, 'Could not update notification.');
        throw new Error(parsed.message);
      }
      notifyInboxChanged();
      await load();
      toast.success('Notification updated.', 'Notification centre');
    } catch (caught) {
      const msg = caught instanceof Error ? caught.message : 'Could not update notification.';
      setError(msg);
      toast.error(msg, 'Notification centre');
    }
  }

  async function readAll() {
    setBulkBusy(true);
    try {
      const result = await fetch('/api/notifications/inbox/read-all', { method: 'PATCH' });
      if (!result.ok) {
        const parsed = await readApiError(result, 'Could not mark all notifications as read.');
        throw new Error(parsed.message);
      }
      notifyInboxChanged();
      await load();
      toast.success('All notifications marked as read.', 'Notification centre');
    } catch (caught) {
      const msg = caught instanceof Error ? caught.message : 'Could not mark all notifications as read.';
      setError(msg);
      toast.error(msg, 'Notification centre');
    } finally {
      setBulkBusy(false);
    }
  }

  const filteredItems = useMemo(() => {
    const q = deferredSearchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (priorityFilter !== 'all' && (item.priority || 'normal').toLowerCase() !== priorityFilter) {
        return false;
      }
      if (!q) return true;
      return `${item.title} ${item.message} ${item.category} ${item.priority}`.toLowerCase().includes(q);
    });
  }, [items, priorityFilter, deferredSearchQuery]);

  const filteredAnnouncements = useMemo(() => {
    const q = deferredSearchQuery.trim().toLowerCase();
    if (!q) return announcements;
    return announcements.filter((item) =>
      `${item.title} ${item.message} ${item.brandName ?? ''} ${item.modelName ?? ''}`
        .toLowerCase()
        .includes(q),
    );
  }, [announcements, deferredSearchQuery]);

  const pagedAnnouncements = useMemo(
    () => paginateItems(filteredAnnouncements, announcementPage, 15),
    [filteredAnnouncements, announcementPage],
  );

  const unreadVisibleCount = useMemo(
    () => items.filter((item) => !item.readAt).length,
    [items],
  );

  async function archiveReadVisible() {
    const readIds = filteredItems.filter((item) => Boolean(item.readAt)).map((item) => item.id);
    if (readIds.length === 0) return;
    setBulkBusy(true);
    try {
      await Promise.all(
        readIds.map((id) => fetch(`/api/notifications/inbox/${id}/archive`, { method: 'PATCH' })),
      );
      notifyInboxChanged();
      await load();
      toast.success(`Archived ${readIds.length} read notification(s).`, 'Notification centre');
    } catch {
      toast.error('Some notifications could not be archived.', 'Notification centre');
    } finally {
      setBulkBusy(false);
    }
  }

  async function savePreferences() {
    if (!preferences) return;
    setSaving(true);
    try {
      const result = await fetch('/api/notifications/inbox/preferences', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookingUpdates: preferences.bookingUpdates,
          rentalReminders: preferences.rentalReminders,
          fleetNews: preferences.fleetNews,
          emailEnabled: false,
        }),
      });
      if (!result.ok) {
        const parsed = await readApiError(result, 'Unable to save preferences.');
        throw new Error(parsed.message);
      }
      setShowPreferences(false);
      setError('');
      toast.success('Preferences saved.', 'Notification centre');
    } catch (caught) {
      const msg = caught instanceof Error ? caught.message : 'Unable to save preferences.';
      setError(msg);
      toast.error(msg, 'Notification centre');
    } finally {
      setSaving(false);
    }
  }

  function handleExportCsv() {
    const today = new Date().toISOString().slice(0, 10);
    if (view === 'announcements') {
      const ok = downloadCsv(
        `luxecars-fleet-announcements-${today}.csv`,
        ['Date', 'Type', 'Vehicle', 'Title', 'Message'],
        filteredAnnouncements.map((item) => [
          formatCsvDate(item.createdAt),
          formatEnumLabel(item.type),
          [item.brandName, item.modelName].filter(Boolean).join(' '),
          item.title,
          item.message,
        ]),
      );
      if (ok) {
        toast.success(`Exported ${filteredAnnouncements.length} announcement(s).`, 'Export Complete');
      } else {
        toast.info('No matching announcements to export.', 'Nothing to Export');
      }
      return;
    }
    const ok = downloadCsv(
      `luxecars-notifications-${view}-page-${page + 1}-${today}.csv`,
      ['Timestamp', 'Category', 'Priority', 'Status', 'Title', 'Message'],
      filteredItems.map((item) => [
        formatCsvDateTime(item.createdAt),
        formatEnumLabel(item.category),
        formatEnumLabel(item.priority),
        item.readAt ? 'Read' : 'Unread',
        item.title,
        item.message,
      ]),
    );
    if (ok) {
      toast.success(`Exported ${filteredItems.length} notification(s).`, 'Export Complete');
    } else {
      toast.info('No matching notifications to export.', 'Nothing to Export');
    }
  }

  return (
    <main className={styles.page} data-variant={variant}>
      <div className={styles.container}>
        <header className={styles.header}>
          <div>
            {isAdmin && (
              <p className={styles.eyebrow}>
                <Link href="/admin">Dashboard</Link> · Notifications
              </p>
            )}
            <h1>{isAdmin ? <>Notification <em>Centre</em></> : 'Notification Centre'}</h1>
          </div>

          {isAdmin && (
            <div className={styles.adminHeaderActions}>
              <button
                type="button"
                className={styles.adminHeaderBtn}
                onClick={() => void load()}
                disabled={loading}
              >
                <RefreshCw size={14} aria-hidden="true" />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                className={styles.adminHeaderBtn}
                onClick={handleExportCsv}
                disabled={view === 'announcements' ? filteredAnnouncements.length === 0 : filteredItems.length === 0}
              >
                <Download size={14} aria-hidden="true" />
                <span>Export CSV</span>
              </button>
            </div>
          )}
        </header>

        <div className={styles.toolbar}>
          <div className={styles.searchWrap}>
            <Search size={14} aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setAnnouncementPage(1);
              }}
              placeholder="Search notifications..."
              aria-label="Search notifications"
              className={styles.searchInput}
            />
          </div>

          {view !== 'announcements' && (
            <div style={{ minWidth: 165 }}>
              <AdminSelect
                ariaLabel="Filter by priority"
                triggerSize="toolbar"
                value={priorityFilter}
                onChange={setPriorityFilter}
                options={[
                  { value: 'all', label: 'All priorities' },
                  { value: 'critical', label: 'Critical' },
                  { value: 'urgent', label: 'Urgent' },
                  { value: 'high', label: 'High' },
                  { value: 'warning', label: 'Warning' },
                  { value: 'info', label: 'Info' },
                  { value: 'normal', label: 'Normal' },
                ]}
              />
            </div>
          )}

          <div className={styles.toolbarActions}>
            {!isAdmin && (
              <button type="button" onClick={() => void load()} disabled={loading}>
                <RefreshCw size={13} aria-hidden="true" />
                <span>Refresh</span>
              </button>
            )}

            {view !== 'announcements' && (
              <>
                <button
                  type="button"
                  disabled={bulkBusy || unreadVisibleCount === 0}
                  onClick={() => void readAll()}
                >
                  Mark all read
                </button>
                <button
                  type="button"
                  disabled={bulkBusy || !filteredItems.some((item) => Boolean(item.readAt))}
                  onClick={() => void archiveReadVisible()}
                >
                  Archive read
                </button>
              </>
            )}

            <button type="button" onClick={() => setShowPreferences((value) => !value)}>
              Preferences
            </button>
          </div>
        </div>

        {showPreferences && (
          <section className={styles.preferences} aria-label="Notification preferences">
            <h2>Notification preferences</h2>
            {preferences ? (
              <>
                <div className={styles.preferencesList}>
                  {([
                    ['bookingUpdates', 'Booking updates'],
                    ['rentalReminders', 'Pick-up and drop-off reminders'],
                    ['fleetNews', 'Fleet announcements'],
                  ] as const).map(([key, label]) => (
                    <AdminCheckbox
                      key={key}
                      checked={preferences[key]}
                      label={label}
                      onChange={(checked) => setPreferences({ ...preferences, [key]: checked })}
                    />
                  ))}
                  <AdminCheckbox
                    checked={Boolean(preferences.emailEnabled)}
                    disabled
                    label={
                      preferences.emailEnabled
                        ? 'Email delivery (Enabled)'
                        : 'Email digest toggle (Not configurable per user; transactional receipts sent automatically)'
                    }
                    onChange={() => undefined}
                  />
                </div>
                <p style={{ fontSize: '12px', color: 'var(--muted-text)', margin: '8px 0 14px' }}>
                  Essential transactional alerts (approvals, Stripe receipts, handover check-in, VAT invoices) are dispatched automatically.
                </p>
                <button
                  type="button"
                  data-primary="true"
                  disabled={saving}
                  onClick={() => void savePreferences()}
                >
                  {saving ? 'Saving…' : 'Save preferences'}
                </button>
              </>
            ) : (
              <p>Loading preferences…</p>
            )}
          </section>
        )}

        <div className={styles.filters} role="group" aria-label="Filter notifications">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              className={view === tab.key ? styles.selected : ''}
              onClick={() => {
                setView(tab.key);
                setPage(0);
              }}
            >
              <span>{tab.label}</span>
              {tab.key === 'unread' && view !== 'announcements' && unreadVisibleCount > 0 ? (
                <span className={styles.tabBadge}>{unreadVisibleCount}</span>
              ) : null}
            </button>
          ))}
        </div>

        {authRequired && (
          <AppAlert tone="info" title="Sign in required">
            Please <Link href="/login">sign in</Link> to view your notification centre.
          </AppAlert>
        )}
        {error && !loading && (
          <AppErrorState
            title="Could not load notifications"
            message={error}
            onRetry={() => void load()}
          />
        )}
        {loading && !authRequired && (
          <div style={{ display: 'grid', gap: '12px' }}>
            <AppSkeleton height="84px" />
            <AppSkeleton height="84px" />
            <AppSkeleton height="84px" />
          </div>
        )}
        {!loading && !error && !authRequired && view !== 'announcements' && filteredItems.length === 0 && (
          <AppEmptyState
            title="No notifications in this view"
            message={
              searchQuery.trim() || priorityFilter !== 'all'
                ? 'Try clearing your search or priority filter.'
                : 'All caught up.'
            }
          />
        )}
        {!loading && !error && !authRequired && view === 'announcements' && filteredAnnouncements.length === 0 && (
          <AppEmptyState
            title="No fleet announcements yet"
            message="New flagship arrivals appear here."
          />
        )}

        {!loading && !authRequired && view === 'announcements' && (
          <>
            <ul className={styles.list}>
              {pagedAnnouncements.items.map((item) => {
                const targetHref = isAdmin
                  ? item.vehicleId
                    ? adminVehicleUrl(item.vehicleId, { action: 'inspect' })
                    : '/admin/vehicles'
                  : item.vehicleId
                    ? `/vehicles/${encodeURIComponent(item.vehicleId)}`
                    : '/vehicles';
                return (
                  <li key={item.id} className={styles.card}>
                    <div className={styles.cardTop}>
                      <span className={styles.badge}>{formatEnumLabel(item.type)}</span>
                      <time className={styles.date}>
                        {formatAdminDate(item.createdAt)}
                      </time>
                    </div>
                    {(item.vehicleId || item.brandName || item.modelName || item.imageUrl || item.brandLogoUrl) && (
                      <div style={{ marginTop: 8, marginBottom: 8 }}>
                        <VehicleIdentity
                          variant="compact"
                          size="sm"
                          vehicleId={item.vehicleId}
                          brandName={item.brandName}
                          modelName={item.modelName}
                          brandLogoUrl={item.brandLogoUrl}
                          imageUrl={item.imageUrl}
                          href={item.vehicleId ? targetHref : undefined}
                        />
                      </div>
                    )}
                    <h2 className={styles.title}>{item.title}</h2>
                    <p className={styles.message}>{item.message}</p>
                    <Link href={targetHref} className={styles.link}>
                      {item.vehicleId
                        ? isAdmin
                          ? 'Inspect Vehicle →'
                          : 'View vehicle →'
                        : isAdmin
                          ? 'Open Fleet Management →'
                          : 'View in fleet →'}
                    </Link>
                  </li>
                );
              })}
            </ul>
            <AppPagination
              page={pagedAnnouncements.page}
              totalPages={pagedAnnouncements.totalPages}
              totalItems={pagedAnnouncements.totalItems}
              startIndex={pagedAnnouncements.startIndex}
              endIndex={pagedAnnouncements.endIndex}
              itemLabel="announcements"
              ariaLabel="Announcements pagination"
              onPageChange={setAnnouncementPage}
            />
          </>
        )}

        {!loading && !authRequired && view !== 'announcements' && (
          <ul className={styles.list}>
            {filteredItems.map((item) => {
              const priorityKey = item.priority?.toLowerCase() || 'normal';
              return (
                <li
                  key={item.id}
                  data-priority={priorityKey}
                  data-category={item.category}
                  data-unread={!item.readAt ? 'true' : 'false'}
                  className={`${styles.card} ${!item.readAt ? styles.unreadCard : ''}`}
                >
                  <div className={styles.cardTop}>
                    <span className={styles.badge} data-priority={priorityKey}>
                      {formatEnumLabel(item.category)} · {formatEnumLabel(item.priority)}
                    </span>
                    <time className={styles.date} dateTime={item.createdAt}>
                      {formatAdminDateTime(item.createdAt)}
                    </time>
                  </div>
                  <h2 className={styles.title}>{item.title}</h2>
                  <p className={styles.message}>{item.message}</p>
                  <div className={styles.noticeActions}>
                    {item.actionUrl && (
                      <Link
                        href={item.actionUrl}
                        className={styles.link}
                        onClick={() => {
                          if (!item.readAt) {
                            void fetch(`/api/notifications/inbox/${item.id}/read`, {
                              method: 'PATCH',
                            }).then(() => notifyInboxChanged());
                          }
                        }}
                      >
                        View details →
                      </Link>
                    )}
                    {!item.readAt && (
                      <button type="button" onClick={() => void update(item.id, 'read')}>
                        Mark read
                      </button>
                    )}
                    <button type="button" onClick={() => void update(item.id, 'archive')}>
                      Archive
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {!authRequired && !error && view !== 'announcements' && (page > 0 || items.length >= PAGE_SIZE) && (
          <div className={styles.pagination}>
            <button
              type="button"
              disabled={page === 0 || loading}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
            >
              ← Previous
            </button>
            <span>Page {page + 1}</span>
            <button
              type="button"
              disabled={items.length < PAGE_SIZE || loading}
              onClick={() => setPage((p) => p + 1)}
            >
              Next →
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
