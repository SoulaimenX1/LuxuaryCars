/**
 * Read-side of the admin Settings page.
 *
 * Every service that applies a business rule reads it here, so that a value
 * saved in /admin/settings takes effect immediately and in one place only.
 */
export interface PlatformRules {
    paymentHoldWindowHours: number;
    vatRatePercentage: number;
    supercarMinAge: number;
    hypercarMinAge: number;
    minLicenceYears: number;
    depositHoldDays: number;
    strictLicenceVerification: boolean;
}

interface Queryable {
    query(sql: string, parameters?: unknown[]): Promise<unknown>;
}

const DEFAULT_RULES: PlatformRules = {
    paymentHoldWindowHours: 24,
    vatRatePercentage: 20,
    supercarMinAge: 25,
    hypercarMinAge: 28,
    minLicenceYears: 2,
    depositHoldDays: 7,
    strictLicenceVerification: false,
};

const HOUR_MS = 3_600_000;

/** Call it outside a transaction: a failed read must not abort the caller's work. */
export async function loadPlatformRules(db: Queryable): Promise<PlatformRules> {
    const values = new Map<string, string>();
    try {
        const rows = await db.query(
            `SELECT key, value FROM platform_settings
             WHERE key IN ('payment_hold_window_hours', 'vat_rate_percentage',
                           'supercar_min_age', 'hypercar_min_age', 'min_licence_years',
                           'deposit_hold_days', 'strict_licence_verification')`,
        );
        if (Array.isArray(rows)) {
            for (const row of rows as { key?: string; value?: string }[]) {
                if (row?.key && typeof row.value === 'string') values.set(row.key, row.value);
            }
        }
    } catch {
        // Settings table not readable: keep the safe defaults.
    }
    const num = (key: string, fallback: number) => {
        const parsed = Number.parseFloat(values.get(key) ?? '');
        return Number.isFinite(parsed) ? parsed : fallback;
    };
    return {
        paymentHoldWindowHours: num('payment_hold_window_hours', DEFAULT_RULES.paymentHoldWindowHours),
        vatRatePercentage: num('vat_rate_percentage', DEFAULT_RULES.vatRatePercentage),
        supercarMinAge: num('supercar_min_age', DEFAULT_RULES.supercarMinAge),
        hypercarMinAge: num('hypercar_min_age', DEFAULT_RULES.hypercarMinAge),
        minLicenceYears: num('min_licence_years', DEFAULT_RULES.minLicenceYears),
        depositHoldDays: num('deposit_hold_days', DEFAULT_RULES.depositHoldDays),
        strictLicenceVerification: values.get('strict_licence_verification') === 'true',
    };
}

/** VAT already contained in a gross amount (prices are always shown VAT included). */
export function includedVatCents(grossCents: number, ratePercentage: number): number {
    return Math.round((grossCents * ratePercentage) / (100 + ratePercentage));
}

export function paymentDeadlineFrom(rules: PlatformRules, now = Date.now()): Date {
    return new Date(now + rules.paymentHoldWindowHours * HOUR_MS);
}

/** "24 hours", computed from the deadline really stored on the reservation. */
export function paymentWindowLabel(deadline: Date | string | null | undefined): string {
    const ms = deadline ? new Date(deadline).getTime() - Date.now() : Number.NaN;
    const hours = Number.isFinite(ms) && ms > 0 ? Math.max(1, Math.round(ms / HOUR_MS)) : 24;
    return `${hours} hour${hours === 1 ? '' : 's'}`;
}

function anniversary(isoDate: string, years: number): string {
    const day = String(isoDate).slice(0, 10);
    return `${String(Number(day.slice(0, 4)) + years).padStart(4, '0')}${day.slice(4)}`;
}

/** Reason why this driver may not take this category of car, or null. */
export function driverEligibilityProblem(
    driver: { dateOfBirth?: string | null; licenseIssuedOn?: string | null },
    categoryName: string | null | undefined,
    pickupAt: Date,
    rules: PlatformRules,
): string | null {
    const pickupDay = pickupAt.toISOString().slice(0, 10);
    const category = (categoryName ?? '').trim().toLowerCase();
    const minAge =
        category === 'hypercar' ? rules.hypercarMinAge
        : category === 'supercar' ? rules.supercarMinAge
        : null;
    if (minAge !== null) {
        if (!driver.dateOfBirth || anniversary(driver.dateOfBirth, minAge) > pickupDay) {
            return `The driver must be at least ${minAge} years old on the pick-up date for a ${categoryName}.`;
        }
    }
    if (driver.licenseIssuedOn && anniversary(driver.licenseIssuedOn, rules.minLicenceYears) > pickupDay) {
        const years = rules.minLicenceYears;
        return `The driver must have held their licence for at least ${years} year${years === 1 ? '' : 's'} on the pick-up date.`;
    }
    return null;
}
