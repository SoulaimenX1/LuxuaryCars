import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    ADMIN_VERIFICATION_TTL_MINUTES,
    ADMIN_VERIFICATION_TTL_SECONDS,
    computeVerificationRemainingSeconds,
    formatVerificationCountdown,
    resolveVerificationDeadlineMs,
} from './admin-verification.ts';

describe('Admin verification 30-minute countdown utilities', () => {
    it('exports the shared 30-minute (1800s) TTL constant', () => {
        assert.equal(ADMIN_VERIFICATION_TTL_SECONDS, 1800);
        assert.equal(ADMIN_VERIFICATION_TTL_MINUTES, 30);
    });

    it('formats countdown as MM:SS matching 29:59 -> 15:00 -> 00:01', () => {
        assert.equal(formatVerificationCountdown(1799), '29:59');
        assert.equal(formatVerificationCountdown(900), '15:00');
        assert.equal(formatVerificationCountdown(1), '00:01');
        assert.equal(formatVerificationCountdown(0), '00:00');
        assert.equal(formatVerificationCountdown(-5), '00:00');
    });

    it('starts at 29:59 immediately after verification and counts down to 00:01 then 0', () => {
        const t0 = 1_700_000_000_000;
        const expiresAtIso = new Date(t0 + 1800 * 1000).toISOString();

        const deadlineMs = resolveVerificationDeadlineMs({
            expiresAtIso,
            serverRemainingSeconds: 1800,
            nowMs: t0,
        });
        assert.equal(deadlineMs, t0 + 1800 * 1000);

        const initial = computeVerificationRemainingSeconds({
            deadlineMs,
            maxDurationSeconds: ADMIN_VERIFICATION_TTL_SECONDS,
            nowMs: t0,
        });
        assert.equal(initial, 1799);
        assert.equal(formatVerificationCountdown(initial), '29:59');

        const mid = computeVerificationRemainingSeconds({
            deadlineMs,
            maxDurationSeconds: ADMIN_VERIFICATION_TTL_SECONDS,
            nowMs: t0 + 900 * 1000,
        });
        assert.equal(mid, 900);
        assert.equal(formatVerificationCountdown(mid), '15:00');

        const lastSecond = computeVerificationRemainingSeconds({
            deadlineMs,
            maxDurationSeconds: ADMIN_VERIFICATION_TTL_SECONDS,
            nowMs: t0 + 1799 * 1000,
        });
        assert.equal(lastSecond, 1);
        assert.equal(formatVerificationCountdown(lastSecond), '00:01');

        const expired = computeVerificationRemainingSeconds({
            deadlineMs,
            maxDurationSeconds: ADMIN_VERIFICATION_TTL_SECONDS,
            nowMs: t0 + 1800 * 1000,
        });
        assert.equal(expired, 0);
    });

    it('does not reset or extend on simulated page refresh or normal user activity', () => {
        const t0 = 1_700_000_000_000;
        const expiresAtIso = new Date(t0 + 1800 * 1000).toISOString();

        // Refresh at 20 minutes elapsed (10 minutes remaining)
        const refreshNow = t0 + 20 * 60 * 1000;
        const deadlineAfterRefresh = resolveVerificationDeadlineMs({
            expiresAtIso,
            serverRemainingSeconds: 600,
            nowMs: refreshNow,
        });
        assert.equal(deadlineAfterRefresh, t0 + 1800 * 1000);

        // Activity at 25 minutes elapsed must not extend beyond expiresAt
        const activityNow = t0 + 25 * 60 * 1000;
        const remainingAfterActivity = computeVerificationRemainingSeconds({
            deadlineMs: deadlineAfterRefresh,
            maxDurationSeconds: ADMIN_VERIFICATION_TTL_SECONDS,
            idleTimeoutSeconds: ADMIN_VERIFICATION_TTL_SECONDS,
            lastActivityMs: activityNow,
            nowMs: activityNow,
        });
        assert.equal(remainingAfterActivity, 300);
        assert.equal(formatVerificationCountdown(remainingAfterActivity), '05:00');
    });

    it('handles client/server clock skew safely using serverRemainingSeconds', () => {
        const localNow = 1_700_000_000_000;
        // Suppose client clock is 2 minutes behind server clock
        const skewedExpiresAtIso = new Date(localNow + 1920 * 1000).toISOString();
        const deadlineMs = resolveVerificationDeadlineMs({
            expiresAtIso: skewedExpiresAtIso,
            serverRemainingSeconds: 1799,
            nowMs: localNow,
        });
        const remaining = computeVerificationRemainingSeconds({
            deadlineMs,
            maxDurationSeconds: ADMIN_VERIFICATION_TTL_SECONDS,
            nowMs: localNow,
        });
        assert.equal(remaining, 1799);
        assert.equal(formatVerificationCountdown(remaining), '29:59');
    });
});
