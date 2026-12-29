import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import argon2 from 'argon2';
import { createHash, generateKeyPairSync, sign, type KeyObject } from 'node:crypto';
import type { Client } from 'pg';
import request from 'supertest';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import dotenv from 'dotenv';

import {
  closeDisposableDatabase,
  openDisposableDatabase,
  type DisposableDatabase,
} from './support/itest-database.js';
import { MfaService } from '../src/auth/mfa/mfa.service.js';

dotenv.config();

const TEST_DB = 'luxury_car_rental_zero_trust_e2e';
process.env.DB_DATABASE = TEST_DB;
process.env.NODE_ENV = 'test';
delete process.env.ENABLE_MANDATORY_ADMIN_MFA;

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  process.env.JWT_SECRET = 'integration-test-secret-key-0123456789abcdef';
}

const PASSWORD = 'ZeroTrustAdmin!2027';

const ID = {
  adminA: '00000000-0000-4000-8000-0000000000a1',
  adminB: '00000000-0000-4000-8000-0000000000a2',
  customer: '00000000-0000-4000-8000-0000000000c1',
  agency: '11111111-1111-4000-8000-000000000001',
  brand: '22222222-2222-4000-8000-000000000001',
  category: '33333333-3333-4000-8000-000000000001',
  model: '44444444-4444-4000-8000-000000000001',
  vehicle: '55555555-5555-4000-8000-000000000001',
  reservation: '66666666-6666-4000-8000-000000000001',
  rental: '77777777-7777-4000-8000-000000000001',
  damage: '88888888-8888-4000-8000-000000000001',
  zone: '99999999-9999-4000-8000-000000000001',
  location: 'aaaaaaaa-aaaa-4000-8000-000000000001',
  media: 'bbbbbbbb-bbbb-4000-8000-000000000001',
};

const EMAIL = {
  adminA: 'zt.admin.a@luxury.test',
  adminB: 'zt.admin.b@luxury.test',
  customer: 'zt.customer@luxury.test',
};

interface VirtualPasskey {
  credentialId: string;
  privateKey: KeyObject;
  cosePublicKey: Buffer;
  counter: number;
}

function createVirtualPasskey(credentialId: string): VirtualPasskey {
  const { publicKey, privateKey } = generateKeyPairSync('ec', {
    namedCurve: 'prime256v1',
  });
  const jwk = publicKey.export({ format: 'jwk' }) as { x: string; y: string };
  const xBuf = Buffer.from(jwk.x, 'base64url');
  const yBuf = Buffer.from(jwk.y, 'base64url');

  // RFC 8152 COSE_Key ES256 (kty=2, alg=-7, crv=P-256)
  const cosePublicKey = Buffer.concat([
    Buffer.from([0xa5, 0x01, 0x02, 0x03, 0x26, 0x20, 0x01, 0x21, 0x58, 0x20]),
    xBuf,
    Buffer.from([0x22, 0x58, 0x20]),
    yBuf,
  ]);

  return {
    credentialId,
    privateKey,
    cosePublicKey,
    counter: 0,
  };
}

function signWebAuthnAssertion(
  passkey: VirtualPasskey,
  challenge: string,
  userId: string,
  rpId = 'localhost',
  origin = 'http://localhost:3000',
) {
  passkey.counter += 1;
  const clientDataJSON = Buffer.from(
    JSON.stringify({
      type: 'webauthn.get',
      challenge,
      origin,
      crossOrigin: false,
    }),
  ).toString('base64url');

  const rpIdHash = createHash('sha256').update(rpId).digest();
  const flags = Buffer.from([0x05]); // UP=1 | UV=1
  const signCount = Buffer.alloc(4);
  signCount.writeUInt32BE(passkey.counter, 0);

  const authenticatorData = Buffer.concat([rpIdHash, flags, signCount]);
  const clientDataHash = createHash('sha256')
    .update(Buffer.from(clientDataJSON, 'base64url'))
    .digest();

  const signature = sign(
    'sha256',
    Buffer.concat([authenticatorData, clientDataHash]),
    passkey.privateKey,
  );

  return {
    id: passkey.credentialId,
    rawId: passkey.credentialId,
    type: 'public-key',
    response: {
      clientDataJSON,
      authenticatorData: authenticatorData.toString('base64url'),
      signature: signature.toString('base64url'),
      userHandle: Buffer.from(userId).toString('base64url'),
    },
    clientExtensionResults: {},
  };
}

describe('LUXURYCARS — Zero-Trust Admin MFA & Step-Up Security E2E Suite', () => {
  let database: DisposableDatabase | undefined;
  let db: Client;
  let app: INestApplication;
  let mfaService: MfaService;
  let passkeyAdminA: VirtualPasskey;
  let passkeyAdminB: VirtualPasskey;

  async function seedDatabase(client: Client) {
    const hash = await argon2.hash(PASSWORD, { type: argon2.argon2id });

    await client.query(
      `INSERT INTO users (id, first_name, last_name, email, password_hash, role, status, email_verified_at)
       VALUES
         ($1, 'Primary', 'Admin', $4, $7, 'admin', 'active', now()),
         ($2, 'Secondary', 'Admin', $5, $7, 'admin', 'active', now()),
         ($3, 'Client', 'One', $6, $7, 'customer', 'active', now())
       ON CONFLICT (id) DO NOTHING`,
      [ID.adminA, ID.adminB, ID.customer, EMAIL.adminA, EMAIL.adminB, EMAIL.customer, hash],
    );

    await client.query(
      `INSERT INTO customer_profiles (user_id, date_of_birth, license_number, license_country, license_issued_on, license_expires_on)
       VALUES ($1, '1990-01-01', 'LIC-ZT-01', 'HU', '2016-01-01', '2040-01-01')
       ON CONFLICT (user_id) DO NOTHING`,
      [ID.customer],
    );

    await client.query(
      `INSERT INTO rental_locations (id, code, name, category, city, country, can_pickup, can_dropoff, enabled, address)
       VALUES ($1, 'ZT-HQ', 'Budapest Flagship', 'showroom', 'Budapest', 'Hungary', true, true, true, '{"city":"Budapest","street":"Andrassy ut 1"}')
       ON CONFLICT (id) DO NOTHING`,
      [ID.agency],
    );

    await client.query(
      `INSERT INTO brands (id, name) VALUES ($1, 'Rolls-Royce') ON CONFLICT (id) DO NOTHING`,
      [ID.brand],
    );
    await client.query(
      `INSERT INTO categories (id, name)
       VALUES ($1, 'Ultra Luxury') ON CONFLICT (id) DO NOTHING`,
      [ID.category],
    );
    await client.query(
      `INSERT INTO vehicle_models (id, brand_id, category_id, name)
       VALUES ($1, $2, $3, 'Spectre') ON CONFLICT (id) DO NOTHING`,
      [ID.model, ID.brand, ID.category],
    );
    await client.query(
      `INSERT INTO vehicles (id, model_id, manufacture_year, license_plate, vin, transmission, fuel_type, daily_price, security_deposit, vehicle_value, status, home_location_id)
       VALUES ($1, $2, 2025, 'ZT-001-HU', 'VIN0000000000ZT01', 'automatic', 'electric', 1500, 3000, 400000, 'active', $3) ON CONFLICT (id) DO NOTHING`,
      [ID.vehicle, ID.model, ID.agency],
    );
    await client.query(
      `INSERT INTO reservations (id, reservation_number, customer_id, vehicle_id, pickup_at, return_at, rental_days, daily_price, deposit_amount, total_amount, status)
       VALUES ($1, 'RES-ZT-001', $2, $3, now() + interval '2 days', now() + interval '5 days', 3, 1500, 3000, 4500, 'pending')
       ON CONFLICT (id) DO NOTHING`,
      [ID.reservation, ID.customer, ID.vehicle],
    );

    passkeyAdminA = createVirtualPasskey('cred-admin-a-primary');
    passkeyAdminB = createVirtualPasskey('cred-admin-b-other');

    await client.query(
      `INSERT INTO passkey_credentials (user_id, credential_id, public_key, counter, device_type, backed_up, transports, device_name)
       VALUES
         ($1, $2, $3, 0, 'single_device', false, ARRAY['internal'], 'Admin A Hardware Key'),
         ($4, $5, $6, 0, 'single_device', false, ARRAY['internal'], 'Admin B Hardware Key')`,
      [
        ID.adminA,
        passkeyAdminA.credentialId,
        passkeyAdminA.cosePublicKey,
        ID.adminB,
        passkeyAdminB.credentialId,
        passkeyAdminB.cosePublicKey,
      ],
    );
  }

  async function loginPasswordOnly(email: string, extra?: Record<string, unknown>) {
    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password: PASSWORD, ...extra });
    return res;
  }

  async function loginAndSkipToReadOnly(email: string) {
    const loginRes = await loginPasswordOnly(email);
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.mfaRequired).toBe(true);
    expect(loginRes.body.preAuthToken).toBeDefined();
    expect(loginRes.body.canSkip).toBe(true);

    return request(app.getHttpServer())
      .post('/auth/mfa/skip')
      .send({ preAuthToken: loginRes.body.preAuthToken });
  }

  beforeAll(async () => {
    database = await openDisposableDatabase(TEST_DB);
    db = database.db;
    await seedDatabase(db);

    const { AppModule } = await import('../src/app.module.js');
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
    mfaService = app.get(MfaService);
  }, 180_000);

  afterAll(async () => {
    await app?.close();
    if (database) {
      await closeDisposableDatabase(database);
      const adminClient = database.admin;
      await adminClient.connect().catch(() => {});
      await adminClient.query(`DROP DATABASE IF EXISTS ${TEST_DB} WITH (FORCE)`).catch(() => {});
      await adminClient.end().catch(() => {});
    }
  }, 60_000);

  it('1 & 8 & 9-12: Password+Skip Admin enters ADMIN_READ_ONLY (reads allowed, ALL admin mutations DENIED 403, Customer denied)', async () => {
    const adminLoginRes = await loginAndSkipToReadOnly(EMAIL.adminA);
    expect(adminLoginRes.status).toBe(200);
    expect(adminLoginRes.body.adminSessionState).toBe('ADMIN_READ_ONLY');
    const pwdAdminToken = adminLoginRes.body.accessToken as string;

    const custLoginRes = await loginPasswordOnly(EMAIL.customer);
    expect(custLoginRes.status).toBe(200);
    expect(custLoginRes.body.mfaRequired).toBeUndefined();
    const customerToken = custLoginRes.body.accessToken as string;

    // Read-only views remain accessible to authenticated admin
    const readRes = await request(app.getHttpServer())
      .get('/admin/security/overview')
      .set('Authorization', `Bearer ${pwdAdminToken}`);
    expect(readRes.status).toBe(200);

    // Exhaustive inventory check across EVERY discovered admin mutation controller!
    const adminMutationMatrix: Array<{
      label: string;
      method: 'post' | 'patch' | 'put' | 'delete';
      path: string;
      body?: Record<string, unknown>;
    }> = [
      { label: 'admin-customers suspend', method: 'patch', path: `/admin/customers/${ID.customer}/suspend` },
      { label: 'admin-customers reactivate', method: 'patch', path: `/admin/customers/${ID.customer}/reactivate` },
      { label: 'auth/passkeys register options (admin)', method: 'post', path: '/auth/passkeys/register/options' },
      { label: 'auth/passkeys delete (admin)', method: 'delete', path: `/auth/passkeys/${passkeyAdminA.credentialId}` },
      { label: 'auth/mfa recovery regenerate', method: 'post', path: '/auth/mfa/recovery-codes/regenerate', body: {} },
      { label: 'dashboard maintenance record', method: 'post', path: '/dashboard/admin/maintenance/records', body: {} },
      { label: 'dashboard pricing apply', method: 'post', path: '/dashboard/admin/pricing-demand/recommendations/rec-1/apply', body: {} },
      { label: 'dashboard pricing simulate', method: 'post', path: '/dashboard/admin/pricing-demand/recommendations/rec-1/simulate', body: {} },
      { label: 'dashboard pricing dismiss', method: 'post', path: '/dashboard/admin/pricing-demand/recommendations/rec-1/dismiss', body: {} },
      { label: 'dashboard pricing rollback', method: 'post', path: '/dashboard/admin/pricing-demand/rules/rule-1/rollback', body: {} },
      { label: 'dashboard risk send-reminder', method: 'post', path: '/dashboard/admin/operations-risk/actions/send-reminder', body: {} },
      { label: 'dashboard risk flag-review', method: 'post', path: '/dashboard/admin/operations-risk/actions/flag-review', body: {} },
      { label: 'dashboard risk resolve', method: 'post', path: '/dashboard/admin/operations-risk/actions/resolve', body: {} },
      { label: 'dashboard risk cancel-expired', method: 'post', path: '/dashboard/admin/operations-risk/actions/cancel-expired', body: {} },
      { label: 'finance agency approve', method: 'post', path: '/finance/admin/agency-payments/RES-ZT-001/approve', body: {} },
      { label: 'finance agency reject', method: 'post', path: '/finance/admin/agency-payments/RES-ZT-001/reject', body: { reason: 'x' } },
      { label: 'finance reservation payment', method: 'post', path: `/finance/admin/reservations/${ID.reservation}/payments`, body: {} },
      { label: 'finance deposit receipt', method: 'post', path: `/finance/admin/reservations/${ID.reservation}/deposit/receipt`, body: {} },
      { label: 'finance rental payment', method: 'post', path: `/finance/admin/${ID.rental}/payments`, body: {} },
      { label: 'finance deposit hold', method: 'post', path: `/finance/admin/${ID.rental}/deposit/hold`, body: {} },
      { label: 'finance deposit settle', method: 'post', path: `/finance/admin/${ID.rental}/deposit/settle`, body: {} },
      { label: 'finance charges', method: 'post', path: `/finance/admin/${ID.rental}/charges`, body: {} },
      { label: 'finance invoice', method: 'post', path: `/finance/admin/${ID.rental}/invoice`, body: {} },
      { label: 'finance stripe handover', method: 'post', path: '/finance/stripe/admin/handover/RES-ZT-001', body: {} },
      { label: 'finance stripe refund', method: 'post', path: '/finance/stripe/admin/return-refund/RES-ZT-001', body: {} },
      { label: 'finance stripe auto-activate', method: 'post', path: '/finance/stripe/admin/auto-activate', body: {} },
      { label: 'finance stripe check-expired', method: 'post', path: '/finance/stripe/admin/check-expired', body: {} },
      { label: 'locations assign', method: 'post', path: `/locations/admin/${ID.location}/vehicles`, body: { vehicleIds: [] } },
      { label: 'communications retry', method: 'post', path: `/admin/communications/outbox/${ID.reservation}/retry`, body: {} },
      { label: 'communications process', method: 'post', path: '/admin/communications/outbox/process', body: {} },
      { label: 'premium locations create', method: 'post', path: '/premium/admin/locations', body: {} },
      { label: 'premium locations delete', method: 'delete', path: `/premium/admin/locations/${ID.location}` },
      { label: 'premium extras create', method: 'post', path: '/premium/admin/extras', body: {} },
      { label: 'premium extras delete', method: 'delete', path: `/premium/admin/extras/${ID.location}` },
      { label: 'premium promo create', method: 'post', path: '/premium/admin/promotions', body: {} },
      { label: 'premium promo delete', method: 'delete', path: '/premium/admin/promotions/VIP10' },
      { label: 'pricing toggle', method: 'patch', path: '/admin/pricing/toggle', body: { enabled: true } },
      { label: 'pricing rules apply', method: 'post', path: '/admin/pricing/rules/apply', body: {} },
      { label: 'pricing rules rollback', method: 'post', path: '/admin/pricing/rules/r-1/rollback', body: {} },
      { label: 'rentals extend', method: 'post', path: `/rentals/admin/${ID.rental}/extend`, body: {} },
      { label: 'rentals start', method: 'post', path: '/rentals/admin/start', body: {} },
      { label: 'reservations unavailability create', method: 'post', path: '/reservations/admin/unavailability', body: {} },
      { label: 'reservations unavailability patch', method: 'patch', path: `/reservations/admin/unavailability/${ID.reservation}`, body: {} },
      { label: 'reservations unavailability delete', method: 'delete', path: `/reservations/admin/unavailability/${ID.reservation}` },
      { label: 'reservations reject', method: 'patch', path: '/reservations/admin/by-number/RES-ZT-001/reject', body: { reason: 'test' } },
      { label: 'reservations approve', method: 'patch', path: '/reservations/admin/by-number/RES-ZT-001/approve', body: {} },
      { label: 'reservations confirm', method: 'patch', path: '/reservations/admin/by-number/RES-ZT-001/confirm', body: {} },
      { label: 'reservations cancel-unpaid', method: 'patch', path: '/reservations/admin/by-number/RES-ZT-001/cancel-unpaid', body: {} },
      { label: 'reservations edit', method: 'patch', path: '/reservations/admin/by-number/RES-ZT-001/edit', body: {} },
      { label: 'reservations edit preview', method: 'post', path: '/reservations/admin/by-number/RES-ZT-001/edit/preview', body: {} },
      { label: 'reservations archive', method: 'patch', path: '/reservations/admin/by-number/RES-ZT-001/archive', body: {} },
      { label: 'reservations restore', method: 'patch', path: '/reservations/admin/by-number/RES-ZT-001/restore', body: {} },
      { label: 'reservations reconcile', method: 'post', path: '/reservations/admin/archive-reconcile', body: {} },
      { label: 'reservations delete', method: 'delete', path: '/reservations/admin/by-number/RES-ZT-001' },
      { label: 'returns policy update', method: 'put', path: '/returns/admin/policy', body: {} },
      { label: 'returns register return', method: 'post', path: `/returns/admin/${ID.rental}/return`, body: {} },
      { label: 'returns release vehicle', method: 'post', path: `/returns/admin/${ID.rental}/preparation/release`, body: {} },
      { label: 'returns close rental', method: 'post', path: `/returns/admin/${ID.rental}/close`, body: {} },
      { label: 'settings update', method: 'patch', path: '/admin/settings', body: { vatRatePercentage: 21 } },
      { label: 'vehicle-movements create', method: 'post', path: '/vehicle-movements/admin', body: {} },
      { label: 'vehicle-movements home', method: 'patch', path: `/vehicle-movements/admin/vehicles/${ID.vehicle}/home`, body: {} },
      { label: 'vehicles create brand', method: 'post', path: '/vehicles/brands', body: { name: 'Bugatti' } },
      { label: 'vehicles create category', method: 'post', path: '/vehicles/categories', body: { name: 'Hyper' } },
      { label: 'vehicles create model', method: 'post', path: '/vehicles/models', body: {} },
      { label: 'vehicles delete brand', method: 'delete', path: `/vehicles/brands/${ID.brand}` },
      { label: 'vehicles delete brand logo', method: 'delete', path: `/vehicles/brands/${ID.brand}/logo` },
      { label: 'vehicles delete category', method: 'delete', path: `/vehicles/categories/${ID.category}` },
      { label: 'vehicles delete model', method: 'delete', path: `/vehicles/models/${ID.model}` },
      { label: 'vehicles create', method: 'post', path: '/vehicles', body: {} },
      { label: 'vehicles patch', method: 'patch', path: '/vehicles/by-plate/ZT-001-HU', body: {} },
      { label: 'vehicles delete image', method: 'delete', path: '/vehicles/by-plate/ZT-001-HU/image' },
      { label: 'vehicles delete media', method: 'delete', path: `/vehicles/media/${ID.media}` },
      { label: 'vehicles primary media', method: 'patch', path: `/vehicles/media/${ID.media}/primary`, body: {} },
      { label: 'vehicles delete', method: 'delete', path: '/vehicles/by-plate/ZT-001-HU' },
      { label: 'vehicles maintenance start', method: 'post', path: `/vehicles/${ID.vehicle}/maintenance/start`, body: {} },
      { label: 'vehicles maintenance finish', method: 'post', path: `/vehicles/${ID.vehicle}/maintenance/finish`, body: {} },
    ];

    for (const item of adminMutationMatrix) {
      const req = request(app.getHttpServer())[item.method](item.path).set(
        'Authorization',
        `Bearer ${pwdAdminToken}`,
      );
      if (item.body) req.send(item.body);
      const res = await req;
      expect(res.status, `Expected 403 without MFA on ${item.label}`).toBe(403);
      expect(res.body.stepUpRequired, `Missing stepUpRequired on ${item.label}`).toBe(true);
    }

    // Multipart upload endpoints also denied with 403 before handling files
    for (const uploadCase of [
      { path: '/vehicles/by-plate/ZT-001-HU/image', field: 'image' },
      { path: '/vehicles/by-plate/ZT-001-HU/gallery', field: 'file' },
      { path: `/vehicles/brands/${ID.brand}/logo`, field: 'logo' },
      { path: `/rentals/admin/${ID.rental}/check-in-photos`, field: 'photo' },
      { path: `/returns/admin/damages/${ID.damage}/photo`, field: 'photo' },
      { path: `/returns/admin/${ID.rental}/return-photos`, field: 'photo' },
    ]) {
      const upRes = await request(app.getHttpServer())
        .post(uploadCase.path)
        .set('Authorization', `Bearer ${pwdAdminToken}`)
        .attach(uploadCase.field, Buffer.from([0x89, 0x50, 0x4e, 0x47]), 'test.png');
      expect(upRes.status, `Upload without MFA should return 403 on ${uploadCase.path}`).toBe(403);
    }

    // Normal authenticated customer denied on admin mutations
    const custTry = await request(app.getHttpServer())
      .patch('/admin/pricing/toggle')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ enabled: true });
    expect(custTry.status).toBe(403);
  });

  it('2 & 15: Admin Passkey login & cross-account Passkey attack prevention', async () => {
    // Public Passkey login (Flow B)
    const optRes = await request(app.getHttpServer())
      .post('/auth/passkeys/authenticate/options')
      .send({ email: EMAIL.adminA })
      .expect(200);

    const assertion = signWebAuthnAssertion(passkeyAdminA, optRes.body.challenge, ID.adminA);
    const loginRes = await request(app.getHttpServer())
      .post('/auth/passkeys/authenticate/verify')
      .send({ response: assertion })
      .expect(200);

    expect(loginRes.body.accessToken).toBeDefined();
    expect(loginRes.body.elevation?.elevated).toBe(true);
    expect(loginRes.body.elevation?.method).toBe('webauthn');
    expect(loginRes.body.elevation?.maxDurationSeconds).toBe(1800);
    expect(loginRes.body.elevation?.remainingSeconds).toBeGreaterThan(1780);
    expect(loginRes.body.elevation?.remainingSeconds).toBeLessThanOrEqual(1800);

    const elevatedAdminToken = loginRes.body.accessToken as string;

    // Admin mutation now succeeds cleanly with valid server-side elevation!
    const pricingRes = await request(app.getHttpServer())
      .patch('/admin/pricing/toggle')
      .set('Authorization', `Bearer ${elevatedAdminToken}`)
      .send({ enabled: true })
      .expect(200);
    expect(pricingRes.body.enabled).toBe(true);

    // Cross-account passkey attack prevention: Admin B's passkey CANNOT complete Admin A's preAuthToken!
    const preAuthRes = await loginPasswordOnly(EMAIL.adminA, { requireMfaChallenge: true });
    expect(preAuthRes.status).toBe(200);
    expect(preAuthRes.body.mfaRequired).toBe(true);
    const preAuthTokenA = preAuthRes.body.preAuthToken as string;

    const optResB = await request(app.getHttpServer())
      .post('/auth/passkeys/authenticate/options')
      .send({})
      .expect(200);
    const forgedAssertionFromB = signWebAuthnAssertion(
      passkeyAdminB,
      optResB.body.challenge,
      ID.adminB,
    );

    const crossAttempt = await request(app.getHttpServer())
      .post('/auth/mfa/verify-passkey')
      .send({ preAuthToken: preAuthTokenA, response: forgedAssertionFromB });
    expect(crossAttempt.status).toBe(401);
  });

  it('3, 4, 5, 6: Flow A (Password + Recovery Code), Invalid Code Rejection, Replay Rejection, & Atomic Concurrent Redemption', async () => {
    const recoveryCodes = await mfaService.generateRecoveryCodes(ID.adminA);
    expect(recoveryCodes).toHaveLength(10);

    // Confirm recovery codes are never stored in plaintext in PostgreSQL
    const dbHashes = await db.query<{ code_hash: string }>(
      `SELECT code_hash FROM mfa_recovery_codes WHERE user_id = $1::uuid AND used_at IS NULL AND revoked_at IS NULL`,
      [ID.adminA],
    );
    expect(dbHashes.rows).toHaveLength(10);
    for (const r of dbHashes.rows) {
      expect(r.code_hash).toMatch(/^\$argon2/);
      expect(recoveryCodes.includes(r.code_hash)).toBe(false);
    }

    // Flow A: Password + requireMfaChallenge -> preAuthToken -> verify-recovery
    const step1 = await loginPasswordOnly(EMAIL.adminA, { requireMfaChallenge: true });
    expect(step1.status).toBe(200);
    expect(step1.body.mfaRequired).toBe(true);
    const preAuthToken = step1.body.preAuthToken as string;

    // Invalid code denied + generic error + does not leak code
    const badRes = await request(app.getHttpServer())
      .post('/auth/mfa/verify-recovery')
      .send({ preAuthToken, code: 'ZZZZ-ZZZZ-ZZZZ-ZZZZ' });
    expect(badRes.status).toBe(401);
    expect(JSON.stringify(badRes.body)).not.toContain('ZZZZ-ZZZZ');

    // Valid code succeeds
    const okRes = await request(app.getHttpServer())
      .post('/auth/mfa/verify-recovery')
      .send({ preAuthToken, code: recoveryCodes[0] })
      .expect(200);
    expect(okRes.body.elevation?.elevated).toBe(true);
    expect(okRes.body.elevation?.method).toBe('recovery_code');
    expect(okRes.body.elevation?.maxDurationSeconds).toBe(1800);
    expect(okRes.body.elevation?.remainingSeconds).toBeGreaterThan(1780);
    expect(okRes.body.elevation?.remainingSeconds).toBeLessThanOrEqual(1800);

    // Consumed recovery code allows mutation within 30-min window
    await request(app.getHttpServer())
      .patch('/admin/settings')
      .set('Authorization', `Bearer ${okRes.body.accessToken}`)
      .send({ vatRatePercentage: 22 })
      .expect(200);

    // Reusing consumed recovery code MUST be denied
    const step1Again = await loginPasswordOnly(EMAIL.adminA, { requireMfaChallenge: true });
    const replayRes = await request(app.getHttpServer())
      .post('/auth/mfa/verify-recovery')
      .send({
        preAuthToken: step1Again.body.preAuthToken,
        code: recoveryCodes[0],
      });
    expect(replayRes.status).toBe(401);

    // Concurrent race test: two simultaneous requests attempting recoveryCodes[1] -> ONLY ONE succeeds!
    const concurrent1 = await loginPasswordOnly(EMAIL.adminA, { requireMfaChallenge: true });
    const concurrent2 = await loginPasswordOnly(EMAIL.adminA, { requireMfaChallenge: true });
    const [raceA, raceB] = await Promise.all([
      request(app.getHttpServer())
        .post('/auth/mfa/verify-recovery')
        .send({ preAuthToken: concurrent1.body.preAuthToken, code: recoveryCodes[1] }),
      request(app.getHttpServer())
        .post('/auth/mfa/verify-recovery')
        .send({ preAuthToken: concurrent2.body.preAuthToken, code: recoveryCodes[1] }),
    ]);

    const statuses = [raceA.status, raceB.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 401]);
  });

  it('7 & 13 & Recovery Regeneration Policy: Elevation Expiry, Refresh Does Not Extend Elevation, Logout Invalidates Elevation, Fresh Passkey Required for Code Regeneration', async () => {
    // 1. Login via password+skip read-only session on Admin B, then step-up via recovery code
    const codesB = await mfaService.generateRecoveryCodes(ID.adminB);
    const pwdLogin = await loginAndSkipToReadOnly(EMAIL.adminB);
    expect(pwdLogin.status).toBe(200);
    expect(pwdLogin.body.adminSessionState).toBe('ADMIN_READ_ONLY');
    const baseToken = pwdLogin.body.accessToken as string;
    const baseRefresh = pwdLogin.body.refreshToken as string;

    const stepUpRes = await request(app.getHttpServer())
      .post('/auth/mfa/step-up/recovery')
      .set('Authorization', `Bearer ${baseToken}`)
      .send({ code: codesB[0] })
      .expect(200);
    expect(stepUpRes.body.elevation?.maxDurationSeconds).toBe(1800);
    expect(stepUpRes.body.elevation?.remainingSeconds).toBeGreaterThan(1780);
    expect(stepUpRes.body.elevation?.remainingSeconds).toBeLessThanOrEqual(1800);
    const elevatedToken = stepUpRes.body.accessToken as string;

    // 2. Recovery-code elevation CANNOT regenerate recovery codes (requires fresh Passkey verification!)
    const regenDenied = await request(app.getHttpServer())
      .post('/auth/mfa/recovery-codes/regenerate')
      .set('Authorization', `Bearer ${elevatedToken}`)
      .send({});
    expect(regenDenied.status).toBe(403);
    expect(regenDenied.body.code).toBe('FRESH_PASSKEY_REQUIRED');

    // 2b. At 20 minutes elapsed (10 minutes left), mutations still succeed AND do NOT extend expires_at;
    //     refreshing status / tokens does NOT reset or extend the countdown.
    await db.query(
      `UPDATE admin_mfa_elevations
       SET granted_at = now() - interval '20 minutes',
           expires_at = now() + interval '10 minutes',
           last_activity_at = now() - interval '20 minutes'
       WHERE user_id = $1::uuid AND revoked_at IS NULL`,
      [ID.adminB],
    );

    const beforeMutationStatus = await request(app.getHttpServer())
      .get('/auth/mfa/status')
      .set('Authorization', `Bearer ${elevatedToken}`)
      .expect(200);
    expect(beforeMutationStatus.body.adminSessionState).toBe('ADMIN_VERIFIED');
    expect(beforeMutationStatus.body.elevation.remainingSeconds).toBeGreaterThan(580);
    expect(beforeMutationStatus.body.elevation.remainingSeconds).toBeLessThanOrEqual(600);
    const fixedExpiresAt = beforeMutationStatus.body.elevation.expiresAt;

    await request(app.getHttpServer())
      .patch(`/vehicles/by-plate/ZT-001-HU`)
      .set('Authorization', `Bearer ${elevatedToken}`)
      .send({ color: 'Obsidian Black' })
      .expect(200);

    const afterMutationStatus = await request(app.getHttpServer())
      .get('/auth/mfa/status')
      .set('Authorization', `Bearer ${elevatedToken}`)
      .expect(200);
    expect(afterMutationStatus.body.elevation.expiresAt).toBe(fixedExpiresAt);
    expect(afterMutationStatus.body.elevation.remainingSeconds).toBeLessThanOrEqual(600);

    // 3. Backdate elevation granted_at / expires_at beyond 30 min -> mutation denied EVEN after /auth/refresh!
    await db.query(
      `UPDATE admin_mfa_elevations
       SET granted_at = now() - interval '31 minutes',
           expires_at = now() - interval '1 minute'
       WHERE user_id = $1::uuid AND revoked_at IS NULL`,
      [ID.adminB],
    );

    const refreshed = await request(app.getHttpServer())
      .post('/auth/refresh')
      .send({ refreshToken: baseRefresh })
      .expect(200);

    const statusAfterExpiry = await request(app.getHttpServer())
      .get('/auth/mfa/status')
      .set('Authorization', `Bearer ${refreshed.body.accessToken}`)
      .expect(200);
    expect(statusAfterExpiry.body.adminSessionState).toBe('ADMIN_READ_ONLY');
    expect(statusAfterExpiry.body.elevation.elevated).toBe(false);
    expect(statusAfterExpiry.body.elevation.remainingSeconds).toBe(0);

    const expiredWrite = await request(app.getHttpServer())
      .patch('/admin/pricing/toggle')
      .set('Authorization', `Bearer ${refreshed.body.accessToken}`)
      .send({ enabled: false });
    expect(expiredWrite.status).toBe(403);
    expect(expiredWrite.body.stepUpRequired).toBe(true);
    expect(expiredWrite.body.elevationExpired).toBe(true);

    // 4. Fresh Passkey step-up permits regeneration and invalidates prior codes
    const optRes = await request(app.getHttpServer())
      .post('/auth/passkeys/authenticate/options')
      .send({ email: EMAIL.adminB })
      .expect(200);
    const passkeyAssertion = signWebAuthnAssertion(
      passkeyAdminB,
      optRes.body.challenge,
      ID.adminB,
    );

    const passkeyStepUp = await request(app.getHttpServer())
      .post('/auth/mfa/step-up/passkey')
      .set('Authorization', `Bearer ${refreshed.body.accessToken}`)
      .send({ response: passkeyAssertion })
      .expect(200);
    expect(passkeyStepUp.body.elevation?.maxDurationSeconds).toBe(1800);
    expect(passkeyStepUp.body.elevation?.remainingSeconds).toBeGreaterThan(1780);
    const passkeyToken = passkeyStepUp.body.accessToken as string;

    // 4b. Manual LOCK immediately revokes editing access & returns to read-only; re-verification starts a new 30-min session
    await request(app.getHttpServer())
      .post('/auth/mfa/elevation/revoke')
      .set('Authorization', `Bearer ${passkeyToken}`)
      .expect(200);

    const statusAfterManualLock = await request(app.getHttpServer())
      .get('/auth/mfa/status')
      .set('Authorization', `Bearer ${passkeyToken}`)
      .expect(200);
    expect(statusAfterManualLock.body.adminSessionState).toBe('ADMIN_READ_ONLY');
    expect(statusAfterManualLock.body.elevation.elevated).toBe(false);

    const lockedWrite = await request(app.getHttpServer())
      .patch('/vehicles/by-plate/ZT-001-HU')
      .set('Authorization', `Bearer ${passkeyToken}`)
      .send({ color: 'Midnight Silver' });
    expect(lockedWrite.status).toBe(403);
    expect(lockedWrite.body.stepUpRequired).toBe(true);

    // Re-verify via Passkey to start a fresh 30-minute session
    const reOptRes = await request(app.getHttpServer())
      .post('/auth/passkeys/authenticate/options')
      .send({ email: EMAIL.adminB })
      .expect(200);
    const rePasskeyStepUp = await request(app.getHttpServer())
      .post('/auth/mfa/step-up/passkey')
      .set('Authorization', `Bearer ${passkeyToken}`)
      .send({
        response: signWebAuthnAssertion(passkeyAdminB, reOptRes.body.challenge, ID.adminB),
      })
      .expect(200);
    expect(rePasskeyStepUp.body.elevation?.maxDurationSeconds).toBe(1800);
    expect(rePasskeyStepUp.body.elevation?.remainingSeconds).toBeGreaterThan(1780);
    const reVerifiedToken = rePasskeyStepUp.body.accessToken as string;

    const regenOk = await request(app.getHttpServer())
      .post('/auth/mfa/recovery-codes/regenerate')
      .set('Authorization', `Bearer ${reVerifiedToken}`)
      .send({})
      .expect(200);
    expect(regenOk.body.recoveryCodes).toHaveLength(10);

    // Previous unused code codesB[1] was invalidated by regeneration
    const oldCodeRejected = await request(app.getHttpServer())
      .post('/auth/mfa/step-up/recovery')
      .set('Authorization', `Bearer ${reVerifiedToken}`)
      .send({ code: codesB[1] });
    expect(oldCodeRejected.status).toBe(401);

    // 5. Logout revokes elevated session immediately
    await request(app.getHttpServer())
      .post('/auth/logout')
      .set('Authorization', `Bearer ${reVerifiedToken}`)
      .send({ refreshToken: refreshed.body.refreshToken })
      .expect(200);

    const afterLogoutWrite = await request(app.getHttpServer())
      .patch('/admin/pricing/toggle')
      .set('Authorization', `Bearer ${reVerifiedToken}`)
      .send({ enabled: false });
    expect(afterLogoutWrite.status).toBe(401);
  });

  it('14 & Security Audit Verification: Customer authentication/mutations still work cleanly, and security logs never leak secrets', async () => {
    const custLogin = await loginPasswordOnly(EMAIL.customer);
    expect(custLogin.status).toBe(200);
    expect(custLogin.body.accessToken).toBeDefined();

    // Signing out ends a customer's access at once
    const other = await loginPasswordOnly(EMAIL.customer);
    const mine = () =>
      request(app.getHttpServer())
        .get('/reservations/me')
        .set('Authorization', `Bearer ${other.body.accessToken}`);
    await mine().expect(200);
    await request(app.getHttpServer())
      .post('/auth/logout')
      .set('Authorization', `Bearer ${other.body.accessToken}`)
      .send({ refreshToken: other.body.refreshToken });
    await mine().expect(401);

    // Passkeys are reserved for the team
    await request(app.getHttpServer())
      .post('/auth/passkeys/register/options')
      .set('Authorization', `Bearer ${custLogin.body.accessToken}`)
      .expect(403);

    // Admin inspects security activity log & confirms events logged with zero secret leakage
    const optA = await request(app.getHttpServer())
      .post('/auth/passkeys/authenticate/options')
      .send({ email: EMAIL.adminA })
      .expect(200);
    const loginA = await request(app.getHttpServer())
      .post('/auth/passkeys/authenticate/verify')
      .send({
        response: signWebAuthnAssertion(passkeyAdminA, optA.body.challenge, ID.adminA),
      })
      .expect(200);

    const activityRes = await request(app.getHttpServer())
      .get('/admin/security/activity?limit=50')
      .set('Authorization', `Bearer ${loginA.body.accessToken}`)
      .expect(200);

    const actions = (activityRes.body.events as Array<{ action: string }>).map((e) => e.action);
    expect(actions).toContain('ADMIN_AUTH_SUCCESS');
    expect(actions).toContain('ADMIN_ELEVATION_GRANTED');
    expect(actions).toContain('ADMIN_MUTATION_DENIED');
    expect(actions).toContain('RECOVERY_CODE_USED');
    expect(actions).toContain('RECOVERY_CODE_FAILED');
    expect(actions).toContain('RECOVERY_CODES_REGENERATED');

    const serialized = JSON.stringify(activityRes.body);
    expect(serialized).not.toContain('ZZZZ-ZZZZ-ZZZZ-ZZZZ');
    expect(serialized).not.toContain('$argon2');
  });

  it('15-18: Conditional MFA Challenge, Idle 30-Min Expiration, Fresh Step-Up & State C Trusted Enrollment', async () => {
    // Seed an admin with NO Passkeys and NO Recovery Codes (STATE C: ADMIN_SECURITY_SETUP_REQUIRED)
    const setupAdminId = '00000000-0000-4000-8000-0000000000a3';
    const setupEmail = 'zt.admin.setup@luxury.test';
    const passwordHash = await argon2.hash(PASSWORD);
    await db.query(
      `INSERT INTO users (id, email, password_hash, first_name, last_name, phone, role, status)
       VALUES ($1, $2, $3, 'Setup', 'Admin', '+36301119999', 'admin', 'active')
       ON CONFLICT (id) DO NOTHING`,
      [setupAdminId, setupEmail, passwordHash],
    );

    // 1. Wrong password or unknown email never leaks admin status or MFA capabilities
    const badLogin = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: setupEmail, password: 'WrongPassword!123' });
    expect(badLogin.status).toBe(401);
    expect(badLogin.body.mfaRequired).toBeUndefined();
    expect(badLogin.body.availableMethods).toBeUndefined();

    // Unauthenticated challenge lookup is denied
    await request(app.getHttpServer())
      .post('/auth/mfa/challenge')
      .send({ preAuthToken: 'forged.jwt.token' })
      .expect(401);

    // 2. Conditional MFA challenge returns setupRequired for STATE C admin

    const setupLoginRes = await loginPasswordOnly(setupEmail);
    expect(setupLoginRes.status).toBe(200);
    expect(setupLoginRes.body.mfaRequired).toBe(true);
    expect(setupLoginRes.body.canSkip).toBe(true);
    expect(setupLoginRes.body.adminState).toBe('ADMIN_SECURITY_SETUP_REQUIRED');
    expect(setupLoginRes.body.availableMethods).toEqual({
      passkey: false,
      recoveryCode: false,
      setupRequired: true,
    });

    const setupChallenge = await request(app.getHttpServer())
      .post('/auth/mfa/challenge')
      .send({ preAuthToken: setupLoginRes.body.preAuthToken })
      .expect(200);
    expect(setupChallenge.body.setupRequired).toBe(true);
    expect(setupChallenge.body.unusedRecoveryCodesCount).toBe(0);

    // Skip to State C read-only session
    const skipSetupRes = await request(app.getHttpServer())
      .post('/auth/mfa/skip')
      .send({ preAuthToken: setupLoginRes.body.preAuthToken })
      .expect(200);
    expect(skipSetupRes.body.adminSessionState).toBe('ADMIN_SECURITY_SETUP_REQUIRED');
    const setupToken = skipSetupRes.body.accessToken as string;

    // Can read dashboard & MFA status
    await request(app.getHttpServer())
      .get('/admin/security/overview')
      .set('Authorization', `Bearer ${setupToken}`)
      .expect(200);

    const setupStatus = await request(app.getHttpServer())
      .get('/auth/mfa/status')
      .set('Authorization', `Bearer ${setupToken}`)
      .expect(200);
    expect(setupStatus.body.adminSessionState).toBe('ADMIN_SECURITY_SETUP_REQUIRED');

    // CANNOT self-enroll Passkey or recovery codes without independently verified identity
    await request(app.getHttpServer())
      .post('/auth/passkeys/register/options')
      .set('Authorization', `Bearer ${setupToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .post('/auth/mfa/recovery-codes/regenerate')
      .set('Authorization', `Bearer ${setupToken}`)
      .send({})
      .expect(403);

    // 3. Trusted fresh-Passkey Admin issues a single-use enrollment invitation for setupAdminId
    const optA = await request(app.getHttpServer())
      .post('/auth/passkeys/authenticate/options')
      .send({ email: EMAIL.adminA })
      .expect(200);
    const loginAdminA = await request(app.getHttpServer())
      .post('/auth/passkeys/authenticate/verify')
      .send({
        response: signWebAuthnAssertion(passkeyAdminA, optA.body.challenge, ID.adminA),
      })
      .expect(200);
    const verifiedAdminAToken = loginAdminA.body.accessToken as string;

    const issueRes = await request(app.getHttpServer())
      .post('/auth/mfa/enroll/issue')
      .set('Authorization', `Bearer ${verifiedAdminAToken}`)
      .send({
        targetUserId: setupAdminId,
        verificationNote: 'Identity verified via live onboarding desk',
        ttlMinutes: 15,
      })
      .expect(200);
    expect(issueRes.body.token).toBeDefined();

    // State C admin redeems single-use enrollment token -> gets 10 codes + ADMIN_VERIFIED
    const redeemRes = await request(app.getHttpServer())
      .post('/auth/mfa/enroll/verify')
      .set('Authorization', `Bearer ${setupToken}`)
      .send({ token: issueRes.body.token })
      .expect(200);
    expect(redeemRes.body.verified).toBe(true);
    expect(redeemRes.body.adminSessionState).toBe('ADMIN_VERIFIED');
    expect(redeemRes.body.recoveryCodes).toHaveLength(10);
    const enrolledToken = redeemRes.body.accessToken as string;

    // Single-use guarantee: reusing same enrollment token fails 401
    await request(app.getHttpServer())
      .post('/auth/mfa/enroll/verify')
      .set('Authorization', `Bearer ${setupToken}`)
      .send({ token: issueRes.body.token })
      .expect(401);

    // Now setup admin can initialize WebAuthn passkey registration
    const passkeyRegOpt = await request(app.getHttpServer())
      .post('/auth/passkeys/register/options')
      .set('Authorization', `Bearer ${enrolledToken}`)
      .expect(200);
    expect(passkeyRegOpt.body.challenge).toBeDefined();

    // Conditional challenge for setupAdmin now shows recoveryCode=true & passkey=false
    const setupAfterLogin = await loginPasswordOnly(setupEmail);
    expect(setupAfterLogin.status).toBe(200);
    expect(setupAfterLogin.body.availableMethods).toEqual({
      passkey: false,
      recoveryCode: true,
      setupRequired: false,
    });

    // 4. Fresh step-up enforcement (>120s age on sensitive settings route)
    await db.query(
      `UPDATE admin_mfa_elevations
       SET granted_at = now() - interval '150 seconds',
           expires_at = now() + interval '150 seconds',
           last_activity_at = now()
       WHERE user_id = $1::uuid AND revoked_at IS NULL`,
      [ID.adminA],
    );
    const staleSensitive = await request(app.getHttpServer())
      .patch('/admin/settings')
      .set('Authorization', `Bearer ${verifiedAdminAToken}`)
      .send({ maintenanceMode: false });
    expect(staleSensitive.status).toBe(403);
    expect(staleSensitive.body.stepUpRequired).toBe(true);

    // 5. 30-minute idle expiration (last_activity_at older than 30 min even when expires_at > now())
    await db.query(
      `UPDATE admin_mfa_elevations
       SET granted_at = now() - interval '25 minutes',
           expires_at = now() + interval '5 minutes',
           last_activity_at = now() - interval '31 minutes'
       WHERE user_id = $1::uuid AND revoked_at IS NULL`,
      [setupAdminId],
    );
    const idleExpiredWrite = await request(app.getHttpServer())
      .patch('/admin/pricing/toggle')
      .set('Authorization', `Bearer ${enrolledToken}`)
      .send({ enabled: true });
    expect(idleExpiredWrite.status).toBe(403);
    expect(idleExpiredWrite.body.adminSessionState).toBe('ADMIN_READ_ONLY');

    const statusAfterIdle = await request(app.getHttpServer())
      .get('/auth/mfa/status')
      .set('Authorization', `Bearer ${enrolledToken}`)
      .expect(200);
    expect(statusAfterIdle.body.adminSessionState).toBe('ADMIN_READ_ONLY');
    expect(statusAfterIdle.body.elevation.elevated).toBe(false);
  });
});
