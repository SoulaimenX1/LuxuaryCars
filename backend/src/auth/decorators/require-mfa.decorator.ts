import { SetMetadata } from '@nestjs/common';

export const REQUIRE_MFA_KEY = 'require_mfa';
export const REQUIRE_FRESH_STEP_UP_KEY = 'require_fresh_step_up';

export interface FreshStepUpOptions {
    maxAgeSeconds?: number;
    passkeyOnly?: boolean;
}

/**
 * Decorator to enforce mandatory Multi-Factor Authentication (MFA)
 * on privileged Admin or Staff endpoints.
 */
export const RequireMfa = (required: boolean = true) =>
    SetMetadata(REQUIRE_MFA_KEY, required);

/**
 * Enforces recent step-up verification tailored to high-sensitivity actions
 * (security configuration, recovery codes, payment settings, passkey management).
 */
export const RequireFreshStepUp = (options: FreshStepUpOptions = {}) =>
    SetMetadata(REQUIRE_FRESH_STEP_UP_KEY, {
        maxAgeSeconds: options.maxAgeSeconds ?? 120,
        passkeyOnly: Boolean(options.passkeyOnly),
    });
