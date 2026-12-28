import { describe, expect, it, vi } from 'vitest';
import { StripePaymentService } from './stripe-payment.service.js';

function setup(over: { status?: string; intent?: string; held?: boolean } = {}) {
    const calls: { sql: string; params: any[] }[] = [];
    const query = vi.fn(async (sql: string, params: any[] = []) => {
        calls.push({ sql, params });
        if (sql.includes('SELECT * FROM reservations')) {
            return [{
                id: 'r1', reservation_number: 'RES-2026-000001', customer_id: 'c1',
                status: over.status ?? 'no_show',
                stripe_payment_intent_id: over.intent ?? 'manual-agency-1',
            }];
        }
        if (sql.includes('FROM security_deposits')) {
            return over.held === false ? [] : [{ id: 'd1', amount: '8000.00' }];
        }
        return [];
    });
    const inbox = { safelyNotifyDepositSettled: vi.fn() };
    const service = new StripePaymentService(
        { query, transaction: async (cb: any) => cb({ query }) } as any,
        { get: () => null } as any,
        inbox as any,
    );
    const find = (part: string) => calls.find((c) => c.sql.includes(part));
    return { service, find, inbox };
}

describe('settleHeldDeposit', () => {
    it('gives everything back and records the refund', async () => {
        const { service, find, inbox } = setup();
        const res = await service.settleHeldDeposit('r1', 'a1', { retainedAmount: 0, method: 'cash' });
        expect(res).toMatchObject({ refundAmount: '8000.00', retainedAmount: '0.00' });
        expect(find('INSERT INTO payments')?.params.slice(1, 3)).toEqual(['cash', '8000.00']);
        expect(find('UPDATE security_deposits')?.params[1]).toBe('released');
        expect(find('UPDATE reservations')?.params[1]).toBe('refunded');
        expect(inbox.safelyNotifyDepositSettled).toHaveBeenCalledOnce();
    });

    it('keeps a part, and records no refund when everything is kept', async () => {
        const part = setup();
        await part.service.settleHeldDeposit('r1', 'a1', { retainedAmount: 3000.5, reason: 'Did not come', method: 'cash' });
        expect(part.find('INSERT INTO payments')?.params[2]).toBe('4999.50');
        expect(part.find('UPDATE security_deposits')?.params[1]).toBe('partially_retained');

        const all = setup();
        await all.service.settleHeldDeposit('r1', 'a1', { retainedAmount: 8000, reason: 'Did not come' });
        expect(all.find('INSERT INTO payments')).toBeUndefined();
        expect(all.find('UPDATE security_deposits')?.params[1]).toBe('retained');
    });

    it('refuses invalid requests before writing anything', async () => {
        for (const [over, input] of [
            [{}, { retainedAmount: 9000, reason: 'x' }],
            [{}, { retainedAmount: 100 }],
            [{}, { retainedAmount: 0 }],
            [{ held: false }, { retainedAmount: 0, method: 'cash' }],
            [{ status: 'active_rental' }, { retainedAmount: 0, method: 'cash' }],
        ] as const) {
            const t = setup(over);
            await expect(t.service.settleHeldDeposit('r1', 'a1', input)).rejects.toThrow();
            expect(t.find('UPDATE security_deposits')).toBeUndefined();
            expect(t.find('UPDATE reservations')).toBeUndefined();
            expect(t.find('INSERT')).toBeUndefined();
        }
    });
});
