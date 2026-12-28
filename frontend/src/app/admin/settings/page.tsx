'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { RefreshCw, RotateCcw, Save } from 'lucide-react';
import { AdminCheckbox, AdminSelect } from '@/components/admin-controls';
import { useAdminStepUp } from '@/components/admin/AdminStepUpProvider';
import { useToast } from '@/components/toast';
import {
  AppAlert,
  AppBadge,
  AppButton,
  AppErrorState,
  AppField,
  AppSkeleton,
} from '@/components/ui';
import { formatAdminDateTime } from '@/lib/admin-utils';
import { readApiError } from '@/lib/error-messages';
import adminStyles from '../admin.module.css';
import styles from './settings.module.css';

interface PlatformSettings {
  paymentHoldWindowHours: number;
  vatRatePercentage: number;
  supercarMinAge: number;
  hypercarMinAge: number;
  minLicenceYears: number;
  depositHoldDays: number;
  showroomOpensAt: string;
  showroomClosesAt: string;
  supportPhone: string;
  supportEmail: string;
  baseCurrency: string;
  strictLicenceVerification: boolean;
  dynamicPricingEnabled?: boolean;
  predictiveAnalyticsEnabled?: boolean;
  updatedAt?: string;
}

const CURRENCY_OPTIONS = [
  { value: 'EUR', label: 'EUR (€) — Euro' },
  { value: 'USD', label: 'USD ($) — US Dollar' },
  { value: 'GBP', label: 'GBP (£) — British Pound' },
  { value: 'HUF', label: 'HUF (Ft) — Hungarian Forint' },
];

export default function AdminSettingsPage() {
  const router = useRouter();
  const toast = useToast();
  const { adminSessionState } = useAdminStepUp();
  const [savedSettings, setSavedSettings] = useState<PlatformSettings | null>(null);
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [validationError, setValidationError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    setValidationError('');
    try {
      const res = await fetch('/api/admin/settings', { cache: 'no-store' });
      if (!res.ok) {
        const parsed = await readApiError(res, 'Unable to load platform configuration.');
        throw new Error(parsed.message);
      }
      const data = (await res.json()) as PlatformSettings;
      setSavedSettings(data);
      setSettings(data);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to load platform configuration.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadSettings();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadSettings]);

  const isDirty = useMemo(() => {
    if (!settings || !savedSettings) return false;
    return JSON.stringify(settings) !== JSON.stringify(savedSettings);
  }, [settings, savedSettings]);

  function handleNumericChange(
    key:
      | 'paymentHoldWindowHours'
      | 'vatRatePercentage'
      | 'supercarMinAge'
      | 'hypercarMinAge'
      | 'minLicenceYears'
      | 'depositHoldDays',
    raw: string,
  ) {
    const parsed = raw === '' ? Number.NaN : Number(raw);
    setSettings((s) => (s ? { ...s, [key]: parsed } : s));
    setValidationError('');
  }

  async function handleSaveSettings(event: FormEvent) {
    event.preventDefault();
    if (!settings) return;
    setValidationError('');

    const checks: Array<[boolean, string]> = [
      [
        !Number.isFinite(settings.paymentHoldWindowHours) ||
          settings.paymentHoldWindowHours < 1 ||
          settings.paymentHoldWindowHours > 168,
        'Hours to pay must be between 1 and 168 hours.',
      ],
      [
        !Number.isFinite(settings.vatRatePercentage) ||
          settings.vatRatePercentage < 0 ||
          settings.vatRatePercentage > 60,
        'Standard VAT rate must be between 0% and 60%.',
      ],
      [
        !Number.isFinite(settings.depositHoldDays) ||
          settings.depositHoldDays < 1 ||
          settings.depositHoldDays > 60,
        'Days to settle a deposit must be between 1 and 60 days.',
      ],
      [
        !Number.isFinite(settings.supercarMinAge) ||
          settings.supercarMinAge < 18 ||
          settings.supercarMinAge > 50,
        'Supercar minimum age must be between 18 and 50 years.',
      ],
      [
        !Number.isFinite(settings.hypercarMinAge) ||
          settings.hypercarMinAge < 21 ||
          settings.hypercarMinAge > 65,
        'Hypercar minimum age must be between 21 and 65 years.',
      ],
      [
        settings.hypercarMinAge < settings.supercarMinAge,
        'Hypercar minimum age cannot be lower than Supercar minimum age.',
      ],
      [
        !Number.isFinite(settings.minLicenceYears) ||
          settings.minLicenceYears < 1 ||
          settings.minLicenceYears > 15,
        'Years of licence must be between 1 and 15 years.',
      ],
      [
        Boolean(settings.showroomOpensAt && settings.showroomClosesAt && settings.showroomClosesAt <= settings.showroomOpensAt),
        'Showroom closing time must be later than opening time.',
      ],
    ];

    const failed = checks.find(([cond]) => cond);
    if (failed) {
      setValidationError(failed[1]);
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paymentHoldWindowHours: Math.round(settings.paymentHoldWindowHours),
          vatRatePercentage: Number(settings.vatRatePercentage),
          supercarMinAge: Math.round(settings.supercarMinAge),
          hypercarMinAge: Math.round(settings.hypercarMinAge),
          minLicenceYears: Math.round(settings.minLicenceYears),
          depositHoldDays: Math.round(settings.depositHoldDays),
          showroomOpensAt: settings.showroomOpensAt,
          showroomClosesAt: settings.showroomClosesAt,
          supportPhone: settings.supportPhone,
          supportEmail: settings.supportEmail,
          baseCurrency: settings.baseCurrency,
          strictLicenceVerification: Boolean(settings.strictLicenceVerification),
          predictiveAnalyticsEnabled: Boolean(settings.predictiveAnalyticsEnabled),
        }),
      });
      if (!res.ok) {
        const parsed = await readApiError(res, 'Unable to update platform settings.');
        toast.error(parsed.message, parsed.title);
        return;
      }
      const updated = (await res.json()) as PlatformSettings;
      setSavedSettings(updated);
      setSettings(updated);
      // Refreshes the footer, contact details and default currency.
      router.refresh();
      toast.success(
        'Your changes are now active on the website.',
        'Settings saved',
      );
    } catch {
      toast.error(
        'Unable to save platform settings. Please try again.',
        'Save failed',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className={adminStyles.executiveWorkspace}>
      <header className={adminStyles.executiveHeader}>
        <div className={adminStyles.headerTitleBlock}>
          <h1 className={adminStyles.executiveTitle}>
            Settings
          </h1>
        </div>

        <div className={adminStyles.headerActionPills}>
          {isDirty && (
            <AppBadge tone="warning" dot>
              Unsaved
            </AppBadge>
          )}
          <AppButton
            variant="outline"
            size="sm"
            onClick={() => void loadSettings()}
            disabled={loading || saving}
          >
            <RefreshCw size={14} aria-hidden="true" />
            <span>Refresh</span>
          </AppButton>
        </div>
      </header>

      <section className={styles.configCard} aria-label="Platform policy settings">
        <div className={styles.configHeader}>
          <div>
            <h2 className={styles.configTitle}>Business rules</h2>
          </div>
          <AppBadge tone={adminSessionState === 'ADMIN_VERIFIED' ? 'success' : 'gold'} dot>
            {adminSessionState === 'ADMIN_VERIFIED' ? 'Verified' : 'Protected'}
          </AppBadge>
        </div>

        {loading ? (
          <div className={styles.skeletonGrid}>
            <AppSkeleton height={58} />
            <AppSkeleton height={58} />
            <AppSkeleton height={58} />
            <AppSkeleton height={58} />
          </div>
        ) : loadError ? (
          <AppErrorState
            title="Unable to load platform settings"
            message={loadError}
            onRetry={() => void loadSettings()}
            retrying={loading}
          />
        ) : settings ? (
          <form onSubmit={(e) => void handleSaveSettings(e)} className={styles.settingsForm}>
            {validationError && (
              <AppAlert tone="error" title="Validation error">
                {validationError}
              </AppAlert>
            )}

            <div className={styles.formGrid}>
              <AppField label="Hours to pay after approval"
                hint="After this, an unpaid reservation is cancelled. Applies to new approvals." htmlFor="set-hold-hours">
                <input
                  id="set-hold-hours"
                  type="number"
                  min={1}
                  max={168}
                  className={styles.input}
                  value={Number.isFinite(settings.paymentHoldWindowHours) ? settings.paymentHoldWindowHours : ''}
                  onChange={(e) => handleNumericChange('paymentHoldWindowHours', e.target.value)}
                />
              </AppField>

              <AppField label="VAT rate (%)"
                hint="Prices already include VAT. Shown on quotes and new invoices." htmlFor="set-vat">
                <input
                  id="set-vat"
                  type="number"
                  min={0}
                  max={60}
                  step={0.5}
                  className={styles.input}
                  value={Number.isFinite(settings.vatRatePercentage) ? settings.vatRatePercentage : ''}
                  onChange={(e) => handleNumericChange('vatRatePercentage', e.target.value)}
                />
              </AppField>

              <AppField label="Days to settle a deposit"
                hint="After this, the dashboard reminds you to give it back." htmlFor="set-deposit-days">
                <input
                  id="set-deposit-days"
                  type="number"
                  min={1}
                  max={60}
                  className={styles.input}
                  value={Number.isFinite(settings.depositHoldDays) ? settings.depositHoldDays : ''}
                  onChange={(e) => handleNumericChange('depositHoldDays', e.target.value)}
                />
              </AppField>

              <AppField label="Minimum age for a Supercar"
                hint="Younger drivers cannot book one." htmlFor="set-supercar-age">
                <input
                  id="set-supercar-age"
                  type="number"
                  min={18}
                  max={50}
                  className={styles.input}
                  value={Number.isFinite(settings.supercarMinAge) ? settings.supercarMinAge : ''}
                  onChange={(e) => handleNumericChange('supercarMinAge', e.target.value)}
                />
              </AppField>

              <AppField label="Minimum age for a Hypercar"
                hint="Younger drivers cannot book one." htmlFor="set-hypercar-age">
                <input
                  id="set-hypercar-age"
                  type="number"
                  min={21}
                  max={65}
                  className={styles.input}
                  value={Number.isFinite(settings.hypercarMinAge) ? settings.hypercarMinAge : ''}
                  onChange={(e) => handleNumericChange('hypercarMinAge', e.target.value)}
                />
              </AppField>

              <AppField label="Years of licence required"
                hint="Applies to every car." htmlFor="set-licence-years">
                <input
                  id="set-licence-years"
                  type="number"
                  min={1}
                  max={15}
                  className={styles.input}
                  value={Number.isFinite(settings.minLicenceYears) ? settings.minLicenceYears : ''}
                  onChange={(e) => handleNumericChange('minLicenceYears', e.target.value)}
                />
              </AppField>

              <AppField label="Showroom opens at"
                hint="Changes the pick-up times customers can choose." htmlFor="set-opens-at">
                <input
                  id="set-opens-at"
                  type="time"
                  className={styles.input}
                  value={settings.showroomOpensAt}
                  onChange={(e) =>
                    setSettings((s) => (s ? { ...s, showroomOpensAt: e.target.value } : s))
                  }
                />
              </AppField>

              <AppField label="Showroom closes at"
                hint="Changes the return times customers can choose." htmlFor="set-closes-at">
                <input
                  id="set-closes-at"
                  type="time"
                  className={styles.input}
                  value={settings.showroomClosesAt}
                  onChange={(e) =>
                    setSettings((s) => (s ? { ...s, showroomClosesAt: e.target.value } : s))
                  }
                />
              </AppField>

              <AppField label="Currency visitors see first"
                hint="They can change it. You are always paid in euros." htmlFor="set-base-currency">
                <AdminSelect
                  id="set-base-currency"
                  ariaLabel="Currency visitors see first"
                  value={settings.baseCurrency || 'EUR'}
                  options={CURRENCY_OPTIONS}
                  onChange={(next) =>
                    setSettings((s) => (s ? { ...s, baseCurrency: next } : s))
                  }
                />
              </AppField>

              <AppField label="Contact email"
                hint="Shown on the website." htmlFor="set-support-email">
                <input
                  id="set-support-email"
                  type="email"
                  className={styles.input}
                  value={settings.supportEmail}
                  onChange={(e) =>
                    setSettings((s) => (s ? { ...s, supportEmail: e.target.value } : s))
                  }
                />
              </AppField>

              <AppField label="Contact phone"
                hint="Shown on the website." htmlFor="set-support-phone">
                <input
                  id="set-support-phone"
                  type="text"
                  className={styles.input}
                  value={settings.supportPhone}
                  onChange={(e) =>
                    setSettings((s) => (s ? { ...s, supportPhone: e.target.value } : s))
                  }
                />
              </AppField>
            </div>

            <div className={styles.checkboxGroup}>
              <AdminCheckbox
                id="set-strict-licence"
                checked={settings.strictLicenceVerification}
                onChange={(checked) =>
                  setSettings((s) => (s ? { ...s, strictLicenceVerification: checked } : s))
                }
                label="Ask me to check the driving licence before I approve a reservation"
              />

              <AdminCheckbox
                id="set-predictive-analytics"
                checked={Boolean(settings.predictiveAnalyticsEnabled)}
                onChange={(checked) =>
                  setSettings((s) => (s ? { ...s, predictiveAnalyticsEnabled: checked } : s))
                }
                label="Show price suggestions"
              />
            </div>

            <div className={styles.configFooter}>
              <span className={styles.timestampNote}>
                {settings.updatedAt
                  ? `Updated ${formatAdminDateTime(settings.updatedAt)}`
                  : 'Default config'}
              </span>
              <div className={styles.footerActions}>
                {isDirty && savedSettings && (
                  <AppButton
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setSettings(savedSettings);
                      setValidationError('');
                    }}
                    disabled={saving}
                  >
                    <RotateCcw size={14} aria-hidden="true" />
                    <span>Discard changes</span>
                  </AppButton>
                )}
                <AppButton
                  type="submit"
                  variant="primary"
                  className={styles.primaryGoldBtn}
                  isLoading={saving}
                  loadingLabel="Saving settings…"
                >
                  <Save size={15} aria-hidden="true" />
                  <span>Save changes</span>
                </AppButton>
              </div>
            </div>
          </form>
        ) : null}
      </section>
    </main>
  );
}
