import { createHmac, timingSafeEqual } from 'node:crypto';

/** Six digits derived from the emailed token, so nothing more is stored. */
export function emailCode(tokenHash: string, secret: string): string {
    const digest = createHmac('sha256', `${secret}:email-code`).update(tokenHash).digest();
    return String(digest.readUInt32BE(0) % 1_000_000).padStart(6, '0');
}

export function isEmailCode(code: string, tokenHash: string, secret: string): boolean {
    const expected = Buffer.from(emailCode(tokenHash, secret));
    const given = Buffer.from(code);
    return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Stops guessing: a customer may enter this many wrong codes per hour. */
export class CodeAttempts {
    private readonly failures = new Map<string, number[]>();

    constructor(
        private readonly max = 10,
        private readonly windowMs = 3_600_000,
    ) {}

    blocked(userId: string, now = Date.now()): boolean {
        const recent = (this.failures.get(userId) ?? []).filter((at) => now - at < this.windowMs);
        if (recent.length) this.failures.set(userId, recent);
        else this.failures.delete(userId);
        return recent.length >= this.max;
    }

    /** Counted before the check, so parallel guesses cannot slip through. */
    add(userId: string, now = Date.now()): void {
        this.failures.set(userId, [...(this.failures.get(userId) ?? []), now]);
    }

    clear(userId: string): void {
        this.failures.delete(userId);
    }
}
