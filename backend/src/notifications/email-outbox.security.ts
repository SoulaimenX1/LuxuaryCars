import { ConfigService } from '@nestjs/config';
import {
    createCipheriv,
    createDecipheriv,
    hkdfSync,
    randomBytes,
} from 'node:crypto';
import type { SmtpConfigSnapshot } from './email-outbox.types.js';

const EMAIL_REGEX = /^[^\s@<\r\n]+@[^\s@>\r\n]+\.[^\s@>\r\n]+$/;

const TEST_EMAIL_DOMAINS: ReadonlySet<string> = new Set([
    'luxuar-test.hu',
    'test.luxuar.hu',
    'example.com',
    'example.org',
    'example.net',
    'test.com',
    'localhost',
    'local',
    'test.local',
    'mailpit.local',
]);

export const OUTBOX_CIPHERTEXT_PREFIX = 'enc:v1:';
export const REDACTED_OUTBOX_MESSAGE = '[REDACTED AFTER DELIVERY]';
export const OUTBOX_DEFAULT_AAD = 'luxuar:customer_email_outbox:v1';
const EPHEMERAL_TEST_KEY = randomBytes(32);

export const SENSITIVE_OUTBOX_TEMPLATES: ReadonlySet<string> = new Set([
    'email_verification',
    'password_reset',
    'check_in_code',
]);

export function isTestRecipient(email?: string | null): boolean {
    if (!email || typeof email !== 'string') return false;
    const clean = email.trim().toLowerCase();
    const atIndex = clean.lastIndexOf('@');
    if (atIndex === -1) return false;
    const domain = clean.slice(atIndex + 1).replace(/>$/, '').trim();
    if (!domain) return false;
    if (
        domain.endsWith('.test') ||
        domain.endsWith('.example') ||
        domain.endsWith('.invalid') ||
        domain.endsWith('.localhost') ||
        domain === 'localhost'
    ) {
        return true;
    }
    for (const testDomain of TEST_EMAIL_DOMAINS) {
        if (domain === testDomain || domain.endsWith(`.${testDomain}`)) {
            return true;
        }
    }
    return false;
}

export function isEncryptedOutboxContent(value?: string | null): boolean {
    return typeof value === 'string' && value.startsWith(OUTBOX_CIPHERTEXT_PREFIX);
}

export function isSensitiveOutboxTemplate(templateType?: string | null): boolean {
    return (
        typeof templateType === 'string' &&
        SENSITIVE_OUTBOX_TEMPLATES.has(templateType.trim())
    );
}

export function containsSensitiveTokenContent(value?: string | null): boolean {
    if (!value || typeof value !== 'string') return false;
    return (
        /(?:verify-email|reset-password)\?[^\s"'<>]*\btoken=/i.test(value) ||
        /\b(?:Verification token|One-time reset token|One-Time Token):\s*\S+/i.test(
            value,
        ) ||
        /\bone-time check-in code[^:\r\n]*:\s*\S+/i.test(value)
    );
}

export function sanitizeHeaderValue(value: string): string {
    return value.replace(/[\r\n]+/g, ' ').trim();
}

export function extractEnvelopeAddress(headerAddress: string): string {
    const clean = sanitizeHeaderValue(headerAddress);
    const angleMatch = /<([^<>]+)>/.exec(clean);
    const candidate = (angleMatch ? angleMatch[1] : clean).trim();
    if (!EMAIL_REGEX.test(candidate)) {
        throw new Error(`Invalid email address format: ${candidate}`);
    }
    return candidate;
}

export function dotStuffBody(text: string): string {
    const normalized = text.replace(/\r?\n/g, '\r\n');
    return normalized
        .split('\r\n')
        .map((line) => (line.startsWith('.') ? `.${line}` : line))
        .join('\r\n');
}

export function readOutboxEnvString(
    configService: ConfigService | undefined,
    key: string,
): string | undefined {
    const val = configService?.get<string>(key) ?? process.env[key];
    if (typeof val === 'string' && val.trim().length > 0) {
        return val.trim();
    }
    return undefined;
}

export function readOutboxEnvNumber(
    configService: ConfigService | undefined,
    key: string,
    fallback: number,
): number {
    const raw =
        configService?.get<number | string>(key) ?? process.env[key];
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function readOutboxEnvBoolean(
    configService: ConfigService | undefined,
    key: string,
    fallback: boolean,
): boolean {
    const raw =
        configService?.get<boolean | string>(key) ?? process.env[key];
    if (typeof raw === 'boolean') return raw;
    if (typeof raw === 'string') {
        const norm = raw.trim().toLowerCase();
        if (norm === 'true' || norm === '1') return true;
        if (norm === 'false' || norm === '0') return false;
    }
    return fallback;
}

export function sanitizeOutboxError(
    error: unknown,
    configService?: ConfigService,
): string {
    const raw =
        error instanceof Error
            ? error.message
            : typeof error === 'string'
              ? error
              : 'Email delivery error';
    let sanitized = raw.replace(/[\r\n]+/g, ' ').trim();
    const password = readOutboxEnvString(configService, 'SMTP_PASSWORD');
    const user = readOutboxEnvString(configService, 'SMTP_USER');
    const encryptionKey = readOutboxEnvString(
        configService,
        'EMAIL_OUTBOX_ENCRYPTION_KEY',
    );
    const jwtSecret = readOutboxEnvString(configService, 'JWT_SECRET');

    for (const secret of [password, encryptionKey, jwtSecret]) {
        if (secret && secret.length > 0) {
            sanitized = sanitized.split(secret).join('[REDACTED]');
            const base64Secret = Buffer.from(secret, 'utf8').toString('base64');
            sanitized = sanitized.split(base64Secret).join('[REDACTED]');
            const base64UrlSecret = Buffer.from(secret, 'utf8').toString('base64url');
            sanitized = sanitized.split(base64UrlSecret).join('[REDACTED]');
        }
    }
    if (user && password) {
        const plainToken = Buffer.from(
            `\u0000${user}\u0000${password}`,
            'utf8',
        ).toString('base64');
        sanitized = sanitized.split(plainToken).join('[REDACTED]');
    }

    // Redact verification/reset URLs, raw tokens, check-in codes, and encrypted blobs
    sanitized = sanitized.replace(
        /((?:[?&]|\b)token=)[^&\s"'<>]+/gi,
        '$1[REDACTED]',
    );
    sanitized = sanitized.replace(
        /((?:Verification token|One-time reset token|One-Time Token|Check-In Code)\s*:\s*)\S+/gi,
        '$1[REDACTED]',
    );
    sanitized = sanitized.replace(
        /(one-time check-in code[^:\r\n]*:\s*)\S+/gi,
        '$1[REDACTED]',
    );
    sanitized = sanitized.replace(
        /enc:v1:[A-Za-z0-9_-]+:[A-Za-z0-9_-]+:[A-Za-z0-9_-]+/g,
        '[REDACTED_CIPHERTEXT]',
    );

    return sanitized.slice(0, 500);
}

export function resolveOutboxEncryptionKey(configService?: ConfigService): Buffer {
    const explicitKey = readOutboxEnvString(
        configService,
        'EMAIL_OUTBOX_ENCRYPTION_KEY',
    );
    if (explicitKey !== undefined) {
        if (explicitKey.length < 32) {
            throw new Error(
                'Invalid EMAIL_OUTBOX_ENCRYPTION_KEY: must be at least 32 characters',
            );
        }
        return Buffer.from(
            hkdfSync(
                'sha256',
                Buffer.from(explicitKey, 'utf8'),
                Buffer.from('luxuar-email-outbox-salt-v1', 'utf8'),
                Buffer.from('luxuar-email-outbox-aes-256-gcm-explicit-v1', 'utf8'),
                32,
            ),
        );
    }

    const jwtSecret = readOutboxEnvString(configService, 'JWT_SECRET');
    if (jwtSecret && jwtSecret.length >= 32) {
        return Buffer.from(
            hkdfSync(
                'sha256',
                Buffer.from(jwtSecret, 'utf8'),
                Buffer.from('luxuar-email-outbox-salt-v1', 'utf8'),
                Buffer.from('luxuar-email-outbox-aes-256-gcm-jwt-fallback-v1', 'utf8'),
                32,
            ),
        );
    }

    const nodeEnv =
        configService?.get<string>('NODE_ENV') ??
        process.env.NODE_ENV ??
        'development';
    if (nodeEnv === 'production') {
        throw new Error(
            'Outbox encryption key is not configured: set EMAIL_OUTBOX_ENCRYPTION_KEY or JWT_SECRET',
        );
    }

    return EPHEMERAL_TEST_KEY;
}

export function shouldProtectOutboxContent(
    templateType?: string | null,
    message?: string | null,
    htmlMessage?: string | null,
): boolean {
    return (
        isSensitiveOutboxTemplate(templateType) ||
        isEncryptedOutboxContent(message) ||
        isEncryptedOutboxContent(htmlMessage) ||
        containsSensitiveTokenContent(message) ||
        containsSensitiveTokenContent(htmlMessage)
    );
}

export function encryptOutboxPayload(
    plaintext: string,
    configService?: ConfigService,
    aadContext: string = OUTBOX_DEFAULT_AAD,
): string {
    if (isEncryptedOutboxContent(plaintext)) {
        return plaintext;
    }
    const key = resolveOutboxEncryptionKey(configService);
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv, {
        authTagLength: 16,
    });
    cipher.setAAD(Buffer.from(aadContext, 'utf8'));
    const encrypted = Buffer.concat([
        cipher.update(plaintext, 'utf8'),
        cipher.final(),
    ]);
    const authTag = cipher.getAuthTag();
    return `${OUTBOX_CIPHERTEXT_PREFIX}${iv.toString('base64url')}:${authTag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

export function decryptOutboxPayload(
    stored: string,
    configService?: ConfigService,
    aadContext: string = OUTBOX_DEFAULT_AAD,
): string {
    if (!isEncryptedOutboxContent(stored)) {
        // Legacy plaintext records are read safely without destructive migration
        return stored;
    }
    const body = stored.slice(OUTBOX_CIPHERTEXT_PREFIX.length);
    const parts = body.split(':');
    if (parts.length !== 3 || !parts[0] || !parts[1] || parts[2] === undefined) {
        throw new Error(
            'Outbox payload decryption failed: malformed ciphertext envelope',
        );
    }
    try {
        const iv = Buffer.from(parts[0], 'base64url');
        const authTag = Buffer.from(parts[1], 'base64url');
        const ciphertext = Buffer.from(parts[2], 'base64url');
        if (iv.length !== 12 || authTag.length !== 16) {
            throw new Error('Invalid IV or authentication tag length');
        }
        const key = resolveOutboxEncryptionKey(configService);
        const decipher = createDecipheriv('aes-256-gcm', key, iv, {
            authTagLength: 16,
        });
        decipher.setAAD(Buffer.from(aadContext, 'utf8'));
        decipher.setAuthTag(authTag);
        const decrypted = Buffer.concat([
            decipher.update(ciphertext),
            decipher.final(),
        ]);
        return decrypted.toString('utf8');
    } catch {
        throw new Error(
            'Outbox payload decryption failed: invalid key or tampered ciphertext',
        );
    }
}

export function buildSmtpConfigSnapshot(
    configService: ConfigService | undefined,
    recipientEmail?: string,
): SmtpConfigSnapshot {
    const isTest = recipientEmail ? isTestRecipient(recipientEmail) : true;
    const nodeEnv = (
        readOutboxEnvString(configService, 'NODE_ENV') ?? 'development'
    ).toLowerCase();
    const mailpitActive =
        nodeEnv !== 'production' &&
        readOutboxEnvBoolean(configService, 'MAILPIT_ENABLED', false);

    const host = readOutboxEnvString(configService, 'SMTP_HOST');
    const user = readOutboxEnvString(configService, 'SMTP_USER');
    const password = readOutboxEnvString(configService, 'SMTP_PASSWORD');
    const hasRealSmtp = Boolean(host);
    const maxAttempts = readOutboxEnvNumber(
        configService,
        'EMAIL_OUTBOX_MAX_ATTEMPTS',
        3,
    );
    const baseDelayMs = readOutboxEnvNumber(
        configService,
        'EMAIL_OUTBOX_BASE_DELAY_MS',
        30_000,
    );
    const scanIntervalMs = readOutboxEnvNumber(
        configService,
        'EMAIL_OUTBOX_SCAN_INTERVAL_MS',
        30_000,
    );

    if (mailpitActive && (isTest || !hasRealSmtp)) {
        const candidate = (
            readOutboxEnvString(configService, 'MAILPIT_SMTP_HOST') ?? '127.0.0.1'
        ).toLowerCase();
        if (
            candidate !== '127.0.0.1' &&
            candidate !== 'localhost' &&
            candidate !== '::1'
        ) {
            throw new Error(
                `Refusing non-local MAILPIT_SMTP_HOST: ${candidate}`,
            );
        }
        return {
            configured: true,
            host: candidate,
            port: readOutboxEnvNumber(configService, 'MAILPIT_SMTP_PORT', 1025),
            secure: false,
            authEnabled: false,
            user: null,
            from: sanitizeHeaderValue(
                readOutboxEnvString(configService, 'SMTP_FROM') ??
                    'LUXUAR Concierge <no-reply@luxuar.hu>',
            ),
            timeoutMs: readOutboxEnvNumber(configService, 'SMTP_TIMEOUT_MS', 10_000),
            maxAttempts,
            baseDelayMs,
            scanIntervalMs,
        };
    }

    return {
        configured: hasRealSmtp,
        host: host ?? null,
        port: readOutboxEnvNumber(configService, 'SMTP_PORT', 587),
        secure: readOutboxEnvBoolean(configService, 'SMTP_SECURE', false),
        authEnabled: Boolean(user && password),
        user: user ?? null,
        from: sanitizeHeaderValue(
            readOutboxEnvString(configService, 'SMTP_FROM') ??
                'LUXUAR Concierge <no-reply@luxuar.hu>',
        ),
        timeoutMs: readOutboxEnvNumber(configService, 'SMTP_TIMEOUT_MS', 10_000),
        maxAttempts,
        baseDelayMs,
        scanIntervalMs,
    };
}
