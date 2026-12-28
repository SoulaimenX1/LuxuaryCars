import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GoogleAuthService } from './google-auth.service.js';

const NONCE = 'nonce-nonce-nonce-nonce';
const dto = { code: 'google-code-1234', codeVerifier: 'v'.repeat(43), nonce: NONCE };
const good = {
    iss: 'https://accounts.google.com',
    aud: 'client-id',
    exp: Math.floor(Date.now() / 1000) + 600,
    nonce: NONCE,
    email: 'Client@gmail.com',
    email_verified: true,
    given_name: 'Test',
    family_name: 'Client',
};
const customer = { id: 'u1', role: 'customer', status: 'active', emailVerifiedAt: new Date() };

describe('GoogleAuthService', () => {
    const users = { findByEmail: vi.fn(), createCustomer: vi.fn() };
    const auth = { openCustomerSession: vi.fn().mockResolvedValue({ accessToken: 'jwt' }), sendVerificationEmail: vi.fn() };
    const query = vi.fn();
    const dataSource = { transaction: (work: (m: unknown) => unknown) => work({ query }) };
    let env: Record<string, string>;
    let service: GoogleAuthService;

    const google = (claims: object) =>
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
            ok: true,
            json: async () => ({ id_token: `h.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.s` }),
        }));

    beforeEach(() => {
        vi.clearAllMocks();
        env = { GOOGLE_CLIENT_ID: 'client-id', GOOGLE_CLIENT_SECRET: 'secret', FRONTEND_URL: 'http://localhost:3000/' };
        const config = { get: (k: string, d?: string) => env[k] ?? d, getOrThrow: (k: string) => env[k] };
        service = new GoogleAuthService(config as never, users as never, auth as never, dataSource as never);
    });
    afterEach(() => vi.unstubAllGlobals());

    it('stays off without credentials and never exposes the secret', async () => {
        expect(service.publicConfig()).toEqual({
            enabled: true,
            clientId: 'client-id',
            redirectUri: 'http://localhost:3000/api/auth/google/callback',
        });
        env = {};
        expect(service.publicConfig()).toEqual({ enabled: false });
        await expect(service.signIn(dto)).rejects.toThrow('not configured');
    });

    it('signs an existing verified customer in without touching the account', async () => {
        google(good);
        users.findByEmail.mockResolvedValue(customer);
        await expect(service.signIn(dto)).resolves.toEqual({ accessToken: 'jwt', emailVerificationRequired: false });
        expect(auth.sendVerificationEmail).not.toHaveBeenCalled();
        expect(users.findByEmail).toHaveBeenCalledWith('client@gmail.com');
        expect(query).not.toHaveBeenCalled();
    });

    it('creates a customer on the first visit and sends the verification email', async () => {
        google(good);
        users.findByEmail.mockResolvedValue(null);
        users.createCustomer.mockResolvedValue({ ...customer, emailVerifiedAt: null });
        await expect(service.signIn(dto)).resolves.toMatchObject({ emailVerificationRequired: true });
        expect(users.createCustomer).toHaveBeenCalledWith(expect.objectContaining({ email: 'client@gmail.com', firstName: 'Test', lastName: 'Client' }));
        expect(auth.sendVerificationEmail).toHaveBeenCalledTimes(1);
        expect(query).not.toHaveBeenCalled();
    });

    it('removes earlier access from an account nobody had verified', async () => {
        google(good);
        users.findByEmail.mockResolvedValue({ ...customer, emailVerifiedAt: null });
        await service.signIn(dto);
        const sql = query.mock.calls.map(([text]) => String(text)).join('\n');
        for (const part of ['password_hash = $2', 'refresh_tokens', 'one_time_tokens', 'passkey_credentials']) expect(sql).toContain(part);
        expect(sql).not.toContain('email_verified_at');
        expect(auth.sendVerificationEmail).toHaveBeenCalledTimes(1);
    });

    it.each([
        ['another application', { aud: 'someone-else' }],
        ['another issuer', { iss: 'https://evil.example' }],
        ['an expired answer', { exp: 1 }],
        ['a replayed answer', { nonce: 'another-nonce-value' }],
        ['an unverified address', { email_verified: false }],
        ['an address Google does not manage', { email: 'client@example.com' }],
    ])('refuses %s', async (_name, change) => {
        google({ ...good, ...change });
        users.findByEmail.mockResolvedValue(customer);
        await expect(service.signIn(dto)).rejects.toThrow();
        expect(auth.openCustomerSession).not.toHaveBeenCalled();
    });

    it.each([{ role: 'admin' }, { role: 'staff' }, { status: 'suspended' }])('refuses %o', async (change) => {
        google(good);
        users.findByEmail.mockResolvedValue({ ...customer, ...change, emailVerifiedAt: null });
        await expect(service.signIn(dto)).rejects.toThrow('cannot sign in with Google');
        expect(query).not.toHaveBeenCalled();
    });
});
