import Stripe from 'stripe';
import { describe, expect, it, vi } from 'vitest';
import { StripePaymentService } from './stripe-payment.service.js';
import { cardPaymentMode, testPaymentsEnabled } from './test-payments.js';

const SECRET = 'whsec_unit_signing_secret';

function createService(webhookSecret: string | undefined, query = vi.fn(async (): Promise<unknown> => [{ id: 'evt-row' }])) {
    const config = {
        get: (key: string) => (key === 'STRIPE_WEBHOOK_SECRET' ? webhookSecret : undefined),
    };
    const dataSource = { query, transaction: vi.fn() };
    return { service: new StripePaymentService(dataSource as any, config as any), query, dataSource };
}

function signed(event: object, secret = SECRET): [string, string] {
    const payload = JSON.stringify(event);
    return [payload, Stripe.webhooks.generateTestHeaderString({ payload, secret })];
}

const paidSession = {
    id: 'evt_1',
    type: 'checkout.session.completed',
    data: { object: { client_reference_id: 'RES-2026-000001', payment_status: 'paid' } },
};

describe('StripePaymentService webhooks', () => {
    it.each([undefined, '', 'whsec_change_me', 'generated-by-docker'])('rejects every event when the secret is %j', async (secret) => {
        const { service, query } = createService(secret);
        await expect(
            service.handleWebhookEvent(...signed(paidSession, 'whsec_change_me')),
        ).rejects.toMatchObject({ status: 503 });
        expect(query).not.toHaveBeenCalled();
    });

    it('rejects missing, forged and tampered signatures without touching the database', async () => {
        const { service, query } = createService(SECRET);
        const [payload, header] = signed(paidSession);
        await expect(service.handleWebhookEvent(payload)).rejects.toMatchObject({ status: 400 });
        await expect(service.handleWebhookEvent(undefined, header)).rejects.toMatchObject({ status: 400 });
        await expect(
            service.handleWebhookEvent(...signed(paidSession, 'whsec_other')),
        ).rejects.toMatchObject({ status: 400 });
        await expect(service.handleWebhookEvent(`${payload} `, header)).rejects.toMatchObject({ status: 400 });
        expect(query).not.toHaveBeenCalled();
    });

    it('ignores an event that was already claimed', async () => {
        const { service, dataSource } = createService(SECRET, vi.fn(async () => []));
        await expect(service.handleWebhookEvent(...signed(paidSession))).resolves.toEqual({
            received: true,
            status: 'duplicate_ignored',
        });
        expect(dataSource.transaction).not.toHaveBeenCalled();
    });

    it('releases the claim when processing fails so that Stripe can retry', async () => {
        const { service, query, dataSource } = createService(SECRET);
        dataSource.transaction.mockRejectedValueOnce(new Error('database unavailable'));
        await expect(service.handleWebhookEvent(...signed(paidSession))).rejects.toThrow('database unavailable');
        expect(query).toHaveBeenLastCalledWith(
            expect.stringContaining('DELETE FROM stripe_processed_events'),
            ['evt_1'],
        );
    });
});

describe('StripePaymentService checkout', () => {
    it('keeps the original payment deadline when the customer reopens checkout', async () => {
        const { service } = createService(SECRET);
        const deadline = new Date(Date.now() + 60 * 60 * 1000);
        const result = await service.createCheckoutSession({
            id: 'res-1',
            reservationNumber: 'RES-2026-000001',
            totalAmount: '100.00',
            depositAmount: '50.00',
            paymentDeadlineAt: deadline,
        } as any);
        expect(result.paymentDeadlineAt).toEqual(deadline);
        expect(result.totalToPay).toBe('150.00');
    });
});

describe('testPaymentsEnabled', () => {
    it.each([
        [{ NODE_ENV: 'development' }, true],
        [{ NODE_ENV: 'test', STRIPE_SECRET_KEY: 'sk_test_x' }, true],
        [{ NODE_ENV: 'production' }, false],
        [{ NODE_ENV: 'development', STRIPE_SECRET_KEY: 'sk_live_x' }, false],
        [{ NODE_ENV: 'development', STRIPE_SECRET_KEY: 'rk_live_x' }, false],
        [{ NODE_ENV: 'development', STRIPE_TEST_MODE: 'false' }, false],
    ])('%j -> %s', (env, expected) => {
        expect(testPaymentsEnabled(env as NodeJS.ProcessEnv)).toBe(expected);
    });
});

describe('cardPaymentMode', () => {
    it.each([
        [{ NODE_ENV: 'production' }, 'unavailable'],
        [{ NODE_ENV: 'production', STRIPE_SECRET_KEY: 'sk_test_x' }, 'unavailable'],
        [{ NODE_ENV: 'production', STRIPE_SECRET_KEY: 'sk_test_x', STRIPE_WEBHOOK_SECRET: 'whsec_x' }, 'stripe'],
        [{ NODE_ENV: 'development', STRIPE_SECRET_KEY: 'sk_test_change_me', STRIPE_WEBHOOK_SECRET: 'whsec_change_me' }, 'test'],
    ])('%j -> %s', (env, expected) => {
        expect(cardPaymentMode(env as NodeJS.ProcessEnv)).toBe(expected);
    });
});
