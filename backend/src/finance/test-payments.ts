/**
 * Test payments confirm a booking without charging anyone, so they must never
 * be reachable in production or alongside a live Stripe key.
 */
export function testPaymentsEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
    if (env.NODE_ENV === 'production') return false;
    if (env.STRIPE_TEST_MODE?.trim().toLowerCase() === 'false') return false;
    return !/^(sk|rk)_live_/.test(env.STRIPE_SECRET_KEY?.trim() ?? '');
}

/** A usable Stripe value, or null for an empty one or the public placeholder. */
export function stripeSetting(value: string | undefined, prefix: RegExp): string | null {
    const clean = value?.trim() ?? '';
    return prefix.test(clean) && !/change_me|demo_key/.test(clean) ? clean : null;
}

/** What the payment page may offer. Stripe needs both its key and its webhook secret. */
export function cardPaymentMode(
    env: NodeJS.ProcessEnv = process.env,
): 'stripe' | 'test' | 'unavailable' {
    if (
        stripeSetting(env.STRIPE_SECRET_KEY, /^(sk|rk)_/) &&
        stripeSetting(env.STRIPE_WEBHOOK_SECRET, /^whsec_/)
    ) {
        return 'stripe';
    }
    return testPaymentsEnabled(env) ? 'test' : 'unavailable';
}
