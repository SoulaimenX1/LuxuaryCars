export const ADMIN_VERIFICATION_TTL_SECONDS = 1800;
export const ADMIN_VERIFICATION_TTL_MINUTES = ADMIN_VERIFICATION_TTL_SECONDS / 60;

export function formatVerificationCountdown(remainingSeconds: number): string {
    const safe = Math.max(0, Math.floor(remainingSeconds));
    const mins = Math.floor(safe / 60);
    const secs = safe % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function resolveVerificationDeadlineMs(params: {
    expiresAtIso?: string | null;
    serverRemainingSeconds?: number | null;
    nowMs?: number;
}): number | null {
    const nowMs = params.nowMs ?? Date.now();
    const serverRemaining = Math.max(0, Number(params.serverRemainingSeconds ?? 0));
    const isoExpiresMs = params.expiresAtIso
        ? new Date(params.expiresAtIso).getTime()
        : NaN;

    if (Number.isFinite(isoExpiresMs)) {
        const isoRemainingSec = (isoExpiresMs - nowMs) / 1000;
        if (Math.abs(isoRemainingSec - serverRemaining) <= 2) {
            return isoExpiresMs;
        }
    }

    if (serverRemaining > 0) {
        return nowMs + serverRemaining * 1000 + 999;
    }

    return Number.isFinite(isoExpiresMs) ? isoExpiresMs : null;
}

export function computeVerificationRemainingSeconds(params: {
    deadlineMs: number;
    maxDurationSeconds?: number;
    idleTimeoutSeconds?: number;
    lastActivityMs?: number;
    nowMs?: number;
}): number {
    const nowMs = params.nowMs ?? Date.now();
    const maxDuration = Math.max(
        1,
        Math.floor(params.maxDurationSeconds ?? ADMIN_VERIFICATION_TTL_SECONDS),
    );
    const rawHardRemaining = Math.max(
        0,
        Math.floor((params.deadlineMs - nowMs) / 1000),
    );
    const hardRemaining =
        maxDuration > 1 && rawHardRemaining >= maxDuration
            ? maxDuration - 1
            : rawHardRemaining;

    const idleTimeoutSec = Math.max(
        1,
        Math.floor(params.idleTimeoutSeconds ?? maxDuration),
    );

    if (idleTimeoutSec < maxDuration && typeof params.lastActivityMs === 'number') {
        const idleRemaining = Math.max(
            0,
            Math.floor((params.lastActivityMs + idleTimeoutSec * 1000 - nowMs) / 1000),
        );
        return Math.min(hardRemaining, idleRemaining);
    }

    return hardRemaining;
}
