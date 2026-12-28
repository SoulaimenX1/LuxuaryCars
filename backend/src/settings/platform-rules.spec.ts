import { describe, expect, it, vi } from 'vitest';
import {
    driverEligibilityProblem,
    includedVatCents,
    loadPlatformRules,
    paymentDeadlineFrom,
    paymentWindowLabel,
} from './platform-rules.js';

const rulesFrom = (values: Record<string, string>) =>
    loadPlatformRules({
        query: vi.fn().mockResolvedValue(Object.entries(values).map(([key, value]) => ({ key, value }))),
    });

describe('platform rules', () => {
    it('uses the saved values and keeps defaults for the rest', async () => {
        const rules = await rulesFrom({ payment_hold_window_hours: '48', vat_rate_percentage: '0' });
        expect(rules.paymentHoldWindowHours).toBe(48);
        expect(rules.vatRatePercentage).toBe(0);
        expect(rules.hypercarMinAge).toBe(28);
        expect(paymentDeadlineFrom(rules, 0).getTime()).toBe(48 * 3_600_000);
    });

    it('falls back to defaults when the table cannot be read', async () => {
        const rules = await loadPlatformRules({ query: vi.fn().mockRejectedValue(new Error('down')) });
        expect(rules.paymentHoldWindowHours).toBe(24);
    });

    it('extracts VAT from a VAT-inclusive total', () => {
        expect(includedVatCents(12_000, 20)).toBe(2_000);
        expect(includedVatCents(12_700, 27)).toBe(2_700);
        expect(includedVatCents(12_000, 0)).toBe(0);
    });

    it('checks age on the pick-up date, birthday included', async () => {
        const rules = await rulesFrom({ supercar_min_age: '25' });
        const driver = { dateOfBirth: '2002-06-10', licenseIssuedOn: '2020-01-01' };
        expect(driverEligibilityProblem(driver, 'Supercar', new Date('2027-06-09T10:00:00Z'), rules)).toMatch(/25 years/);
        expect(driverEligibilityProblem(driver, 'Supercar', new Date('2027-06-10T10:00:00Z'), rules)).toBeNull();
        expect(driverEligibilityProblem(driver, 'Luxury SUV', new Date('2027-01-01T10:00:00Z'), rules)).toBeNull();
    });

    it('checks how long the licence has been held', async () => {
        const rules = await rulesFrom({ min_licence_years: '2' });
        const driver = { dateOfBirth: '1980-01-01', licenseIssuedOn: '2026-01-01' };
        expect(driverEligibilityProblem(driver, 'Luxury SUV', new Date('2027-01-01T10:00:00Z'), rules)).toMatch(/2 years/);
        expect(driverEligibilityProblem(driver, 'Luxury SUV', new Date('2028-01-01T10:00:00Z'), rules)).toBeNull();
    });

    it('names the real payment window', () => {
        expect(paymentWindowLabel(new Date(Date.now() + 48 * 3_600_000))).toBe('48 hours');
        expect(paymentWindowLabel(null)).toBe('24 hours');
    });
});
