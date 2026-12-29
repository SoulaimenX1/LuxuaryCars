import { describe, expect, it } from 'vitest';

import { CodeAttempts, emailCode, isEmailCode } from './email-code.js';

describe('email code', () => {
    it('is six digits, tied to the token and the secret', () => {
        const code = emailCode('hash-a', 'secret');
        expect(code).toMatch(/^\d{6}$/);
        expect(isEmailCode(code, 'hash-a', 'secret')).toBe(true);
        expect(emailCode('hash-b', 'secret')).not.toBe(code);
        expect(emailCode('hash-a', 'other')).not.toBe(code);
        expect(isEmailCode(code.slice(1), 'hash-a', 'secret')).toBe(false);
    });

    it('blocks a customer after too many wrong codes, for an hour', () => {
        const attempts = new CodeAttempts(3, 1000);
        for (let i = 0; i < 3; i += 1) attempts.add('u', 100);
        expect(attempts.blocked('u', 200)).toBe(true);
        expect(attempts.blocked('other', 200)).toBe(false);
        expect(attempts.blocked('u', 1200)).toBe(false);
    });
});
