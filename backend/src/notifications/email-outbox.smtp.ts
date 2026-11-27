import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as net from 'node:net';
import * as path from 'node:path';
import * as tls from 'node:tls';
import {
    dotStuffBody,
    extractEnvelopeAddress,
    readOutboxEnvString,
    sanitizeHeaderValue,
} from './email-outbox.security.js';
import type {
    EmailInlineAttachment,
    EmailMessagePayload,
    EmailTransport,
    SmtpConfigSnapshot,
} from './email-outbox.types.js';

/**
 * Resolves a local vehicle asset path to an absolute frontend image URL.
 */
export function resolveVehicleImageUrl(
    storagePath?: string | null,
    configService?: ConfigService,
): string | null {
    if (!storagePath || typeof storagePath !== 'string') return null;
    const trimmed = storagePath.trim();
    if (!trimmed) return null;
    if (/^https?:\/\//i.test(trimmed)) {
        return trimmed;
    }
    const frontendBaseUrl = (
        configService?.get<string>('FRONTEND_URL') ??
        process.env.FRONTEND_URL ??
        'http://localhost:3000'
    ).replace(/\/$/, '');
    const cleanPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
    return `${frontendBaseUrl}${cleanPath}`;
}

/**
 * Embeds local vehicle photos referenced in HTML emails as MIME `cid:` attachments.
 */
export function extractLocalInlineAttachments(html?: string | null): {
    html: string | null;
    attachments: EmailInlineAttachment[];
} {
    if (!html || !html.trim()) {
        return { html: null, attachments: [] };
    }
    let processedHtml = html;
    const attachments: EmailInlineAttachment[] = [];

    const imgRegex = /src="((?:https?:\/\/[^"]+)?\/vehicles\/([a-zA-Z0-9._-]+))"/g;
    let match: RegExpExecArray | null;
    let idx = 0;

    while ((match = imgRegex.exec(html)) !== null) {
        const fullUrl = match[1];
        const filename = path.basename(match[2]);
        if (!filename || filename.includes('..')) continue;

        const candidatePaths = [
            path.resolve(process.cwd(), '../frontend/public/vehicles', filename),
            path.resolve(process.cwd(), 'frontend/public/vehicles', filename),
        ];
        if (process.env.VEHICLE_IMAGES_DIR) {
            candidatePaths.unshift(
                path.resolve(process.env.VEHICLE_IMAGES_DIR, filename),
            );
        }

        let foundPath: string | null = null;
        for (const candidate of candidatePaths) {
            try {
                if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
                    foundPath = candidate;
                    break;
                }
            } catch {
                // ignore file access error
            }
        }

        if (!foundPath) continue;

        try {
            const fileBuf = fs.readFileSync(foundPath);
            const ext = path.extname(filename).toLowerCase();
            const contentType =
                ext === '.jpg' || ext === '.jpeg'
                    ? 'image/jpeg'
                    : ext === '.webp'
                      ? 'image/webp'
                      : 'image/png';
            idx += 1;
            const cid =
                idx === 1
                    ? 'vehicle-photo@luxuar.hu'
                    : `vehicle-photo-${idx}@luxuar.hu`;
            const rawB64 = fileBuf.toString('base64');
            const wrappedB64 = rawB64.replace(/(.{76})/g, '$1\r\n');

            attachments.push({
                cid,
                filename,
                contentType,
                contentBase64: wrappedB64,
            });

            processedHtml = processedHtml
                .split(`src="${fullUrl}"`)
                .join(`src="cid:${cid}"`);
        } catch {
            // Fallback to original URL if file read fails
        }
    }

    return { html: processedHtml, attachments };
}

export function createSmtpTransport(
    snapshot: SmtpConfigSnapshot,
    configService?: ConfigService,
): EmailTransport {
    if (!snapshot.configured || !snapshot.host) {
        return {
            sendMail: async (payload: EmailMessagePayload) => {
                extractEnvelopeAddress(payload.to);
                extractEnvelopeAddress(payload.from);
                throw new Error(
                    'SMTP delivery is not configured: SMTP_HOST is unset in environment. Real email delivery requires a valid SMTP server (e.g. smtp.gmail.com).',
                );
            },
        };
    }

    const host = snapshot.host;
    const port = snapshot.port;
    const secure = snapshot.secure;
    const timeoutMs = snapshot.timeoutMs;
    const user = snapshot.authEnabled
        ? readOutboxEnvString(configService, 'SMTP_USER')
        : undefined;
    const password = snapshot.authEnabled
        ? readOutboxEnvString(configService, 'SMTP_PASSWORD')
        : undefined;

    return {
        sendMail: async (payload: EmailMessagePayload) => {
            return sendViaSmtp({
                host,
                port,
                secure,
                timeoutMs,
                user,
                password,
                payload,
            });
        },
    };
}

export async function sendViaSmtp(options: {
    host: string;
    port: number;
    secure: boolean;
    timeoutMs: number;
    user?: string;
    password?: string;
    payload: EmailMessagePayload;
}): Promise<{ messageId: string }> {
    const { host, port, secure, timeoutMs, user, password, payload } = options;
    if ((user && !password) || (!user && password)) {
        throw new Error(
            'Incomplete SMTP authentication configuration: both user and password are required',
        );
    }
    const fromEnvelope = extractEnvelopeAddress(payload.from);
    const toEnvelope = extractEnvelopeAddress(payload.to);
    const messageId = `<${payload.outboxId || randomUUID()}@luxuar.hu>`;

    let socket: net.Socket | tls.TLSSocket = secure
        ? tls.connect({ host, port, servername: host })
        : net.createConnection({ host, port });

    let isEncrypted = secure;

    const closeSocket = () => {
        try {
            socket.destroy();
        } catch {
            // ignore
        }
    };

    const readResponse = (
        sock: net.Socket | tls.TLSSocket,
    ): Promise<{ code: number; text: string }> => {
        return new Promise((resolve, reject) => {
            let buffer = '';
            const timer = setTimeout(() => {
                cleanup();
                reject(new Error(`SMTP timeout after ${timeoutMs}ms`));
            }, timeoutMs);

            const onData = (chunk: Buffer | string) => {
                buffer += chunk.toString('utf8');
                const lines = buffer.split('\r\n');
                for (let i = 0; i < lines.length - 1; i += 1) {
                    const line = lines[i];
                    if (/^\d{3} /.test(line)) {
                        const code = Number(line.slice(0, 3));
                        cleanup();
                        resolve({ code, text: buffer.trim() });
                        return;
                    }
                }
            };

            const onError = (err: Error) => {
                cleanup();
                reject(err);
            };

            const onClose = () => {
                cleanup();
                reject(
                    new Error(
                        'SMTP connection closed unexpectedly by remote host',
                    ),
                );
            };

            const cleanup = () => {
                clearTimeout(timer);
                sock.removeListener('data', onData);
                sock.removeListener('error', onError);
                sock.removeListener('close', onClose);
            };

            sock.on('data', onData);
            sock.once('error', onError);
            sock.once('close', onClose);
        });
    };

    const sendCommand = async (
        cmd: string,
        expectedCodes: number[],
    ): Promise<{ code: number; text: string }> => {
        socket.write(`${cmd}\r\n`);
        const res = await readResponse(socket);
        if (!expectedCodes.includes(res.code)) {
            throw new Error(
                `SMTP unexpected response ${res.code}: ${res.text}`,
            );
        }
        return res;
    };

    try {
        const greeting = await readResponse(socket);
        if (greeting.code !== 220) {
            throw new Error(`SMTP greeting failed: ${greeting.text}`);
        }

        let ehlo = await sendCommand('EHLO luxuar.hu', [250]);

        if (!isEncrypted && /STARTTLS/i.test(ehlo.text)) {
            await sendCommand('STARTTLS', [220]);
            socket = await new Promise<tls.TLSSocket>((resolve, reject) => {
                const tlsSocket = tls.connect(
                    { socket, servername: host },
                    () => resolve(tlsSocket),
                );
                tlsSocket.once('error', reject);
            });
            isEncrypted = true;
            ehlo = await sendCommand('EHLO luxuar.hu', [250]);
        }

        if (user && password) {
            const isLocalhost =
                host === 'localhost' ||
                host === '127.0.0.1' ||
                host === '::1';
            if (!isEncrypted && !isLocalhost) {
                throw new Error(
                    'Refusing to transmit SMTP credentials over an unencrypted connection',
                );
            }
            const hasPlain = /AUTH[^\r\n]*\bPLAIN\b/i.test(ehlo.text);
            const hasLogin = /AUTH[^\r\n]*\bLOGIN\b/i.test(ehlo.text);
            if (hasPlain || !hasLogin) {
                const authToken = Buffer.from(
                    `\u0000${user}\u0000${password}`,
                    'utf8',
                ).toString('base64');
                await sendCommand(`AUTH PLAIN ${authToken}`, [235]);
            } else {
                await sendCommand('AUTH LOGIN', [334]);
                const userB64 = Buffer.from(user, 'utf8').toString('base64');
                await sendCommand(userB64, [334]);
                const passB64 = Buffer.from(password, 'utf8').toString('base64');
                await sendCommand(passB64, [235]);
            }
        }

        await sendCommand(`MAIL FROM:<${fromEnvelope}>`, [250]);
        await sendCommand(`RCPT TO:<${toEnvelope}>`, [250, 251]);
        await sendCommand('DATA', [354]);

        let dataPayload: string;
        if (payload.html && payload.html.trim().length > 0) {
            const inlineResolved = extractLocalInlineAttachments(payload.html);
            const finalHtml = inlineResolved.html ?? payload.html;
            const allAttachments = [
                ...(payload.inlineAttachments ?? []),
                ...inlineResolved.attachments,
            ];
            const altBoundary = `----=_Part_Alt_${randomUUID().replace(/-/g, '')}`;

            if (allAttachments.length > 0) {
                const relBoundary = `----=_Part_Rel_${randomUUID().replace(/-/g, '')}`;
                const headers = [
                    `From: ${sanitizeHeaderValue(payload.from)}`,
                    `To: <${toEnvelope}>`,
                    `Subject: ${sanitizeHeaderValue(payload.subject)}`,
                    `Message-ID: ${messageId}`,
                    `Date: ${new Date().toUTCString()}`,
                    'MIME-Version: 1.0',
                    `Content-Type: multipart/related; type="multipart/alternative"; boundary="${relBoundary}"`,
                ];
                const parts: string[] = [
                    `--${relBoundary}`,
                    `Content-Type: multipart/alternative; boundary="${altBoundary}"`,
                    '',
                    `--${altBoundary}`,
                    'Content-Type: text/plain; charset=utf-8',
                    'Content-Transfer-Encoding: 8bit',
                    '',
                    dotStuffBody(payload.text),
                    `--${altBoundary}`,
                    'Content-Type: text/html; charset=utf-8',
                    'Content-Transfer-Encoding: 8bit',
                    '',
                    dotStuffBody(finalHtml),
                    `--${altBoundary}--`,
                ];
                for (const att of allAttachments) {
                    parts.push(
                        `--${relBoundary}`,
                        `Content-Type: ${att.contentType}; name="${att.filename}"`,
                        'Content-Transfer-Encoding: base64',
                        `Content-ID: <${att.cid}>`,
                        `Content-Disposition: inline; filename="${att.filename}"`,
                        '',
                        att.contentBase64,
                    );
                }
                parts.push(`--${relBoundary}--`);
                dataPayload = `${headers.join('\r\n')}\r\n\r\n${parts.join('\r\n')}\r\n.`;
            } else {
                const headers = [
                    `From: ${sanitizeHeaderValue(payload.from)}`,
                    `To: <${toEnvelope}>`,
                    `Subject: ${sanitizeHeaderValue(payload.subject)}`,
                    `Message-ID: ${messageId}`,
                    `Date: ${new Date().toUTCString()}`,
                    'MIME-Version: 1.0',
                    `Content-Type: multipart/alternative; boundary="${altBoundary}"`,
                ];
                const parts = [
                    `--${altBoundary}`,
                    'Content-Type: text/plain; charset=utf-8',
                    'Content-Transfer-Encoding: 8bit',
                    '',
                    dotStuffBody(payload.text),
                    `--${altBoundary}`,
                    'Content-Type: text/html; charset=utf-8',
                    'Content-Transfer-Encoding: 8bit',
                    '',
                    dotStuffBody(finalHtml),
                    `--${altBoundary}--`,
                ];
                dataPayload = `${headers.join('\r\n')}\r\n\r\n${parts.join('\r\n')}\r\n.`;
            }
        } else {
            const headers = [
                `From: ${sanitizeHeaderValue(payload.from)}`,
                `To: <${toEnvelope}>`,
                `Subject: ${sanitizeHeaderValue(payload.subject)}`,
                `Message-ID: ${messageId}`,
                `Date: ${new Date().toUTCString()}`,
                'MIME-Version: 1.0',
                'Content-Type: text/plain; charset=utf-8',
                'Content-Transfer-Encoding: 8bit',
            ];
            dataPayload = `${headers.join('\r\n')}\r\n\r\n${dotStuffBody(payload.text)}\r\n.`;
        }
        await sendCommand(dataPayload, [250]);

        try {
            await sendCommand('QUIT', [221]);
        } catch {
            // ignore QUIT close race
        }
        return { messageId };
    } finally {
        closeSocket();
    }
}
